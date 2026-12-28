import {
  SOS_ALLOWED_TRANSITIONS,
  SOS_STATUSES,
  toSosAlertDto,
  type AuthenticatedUser,
  type IotDeviceEntity,
  type SosAlertDto,
  type SosPositionSource,
  type SosStatus,
  type SosTrajectoryPoint,
  type VesselEntity,
} from '../domain/types.js';
import { Errors } from '../domain/errors.js';
import type { IRepositoryRegistry } from '../repositories/interfaces.js';
import type { AuditService } from './auditService.js';
import type { SseHub } from './sseHub.js';

function buildTrajectoryPoints(
  rows: Array<{
    latitude: number;
    longitude: number;
    speedKnots: number;
    headingDeg: number;
    recordedAt: Date;
  }>,
): SosTrajectoryPoint[] {
  return rows.slice(0, 10).map((r) => ({
    latitude: r.latitude,
    longitude: r.longitude,
    speed_knots: r.speedKnots,
    heading_deg: r.headingDeg,
    recorded_at: r.recordedAt.toISOString(),
  }));
}

export class SosService {
  constructor(
    private readonly repos: IRepositoryRegistry,
    private readonly audit: AuditService,
    private readonly sseHub: SseHub,
  ) {}

  public async createManualSos(
    actor: AuthenticatedUser,
    rawBody: unknown,
    ipAddress: string | null,
  ): Promise<SosAlertDto> {
    if (actor.role !== 'PECHEUR' && actor.role !== 'ADMIN') {
      throw Errors.forbidden(
        'FORBIDDEN_ROLE',
        'Seul un pêcheur propriétaire ou un administrateur peut déclencher un SOS manuel.',
      );
    }

    const body = (rawBody && typeof rawBody === 'object' ? rawBody : {}) as Record<string, unknown>;
    const vesselId = typeof body.vessel_id === 'string' ? body.vessel_id.trim() : '';
    if (!vesselId) {
      throw Errors.badRequest('VALIDATION_ERROR', 'vessel_id requis.', { field: 'vessel_id' });
    }

    const vessel = await this.repos.findVesselById(vesselId);
    if (!vessel) {
      throw Errors.notFound('VESSEL_NOT_FOUND', 'Embarcation introuvable.');
    }
    if (actor.role === 'PECHEUR' && vessel.ownerId !== actor.id) {
      throw Errors.forbidden(
        'FORBIDDEN_ABAC_VIOLATION',
        'Accès refusé : cette embarcation appartient à un autre propriétaire.',
      );
    }

    return this.createSosInternal({
      vessel,
      triggeredByUserId: actor.id,
      triggeredByDeviceId: null,
      triggerSource: 'MANUAL_APP',
      actorRole: actor.role,
      httpPath: '/api/sos',
      ipAddress,
      body,
    });
  }

  public async createIotSos(
    device: IotDeviceEntity,
    rawBody: unknown,
    ipAddress: string | null,
  ): Promise<SosAlertDto> {
    if (!device.vesselId) {
      throw Errors.badRequest(
        'IOT_DEVICE_NO_VESSEL',
        "Cette balise n'est associée à aucune embarcation.",
      );
    }
    const vessel = await this.repos.findVesselById(device.vesselId);
    if (!vessel) {
      throw Errors.notFound('VESSEL_NOT_FOUND', 'Embarcation introuvable.');
    }

    const body = (rawBody && typeof rawBody === 'object' ? rawBody : {}) as Record<string, unknown>;
    return this.createSosInternal({
      vessel,
      triggeredByUserId: null,
      triggeredByDeviceId: device.deviceId,
      triggerSource: 'IOT_HARDWARE',
      actorRole: 'OPERATEUR_IOT',
      httpPath: '/api/iot/sos',
      ipAddress,
      body,
    });
  }

  private async createSosInternal(params: {
    vessel: VesselEntity;
    triggeredByUserId: string | null;
    triggeredByDeviceId: string | null;
    triggerSource: 'MANUAL_APP' | 'IOT_HARDWARE';
    actorRole: AuthenticatedUser['role'] | 'OPERATEUR_IOT';
    httpPath: string;
    ipAddress: string | null;
    body: Record<string, unknown>;
  }): Promise<SosAlertDto> {
    const { vessel, body } = params;
    const message = typeof body.message === 'string' ? body.message.trim().slice(0, 500) : '';

    const hasLat = typeof body.latitude === 'number' && Number.isFinite(body.latitude);
    const hasLon = typeof body.longitude === 'number' && Number.isFinite(body.longitude);

    if (hasLat && (body.latitude as number < -90 || (body.latitude as number) > 90)) {
      throw Errors.badRequest('VALIDATION_ERROR', 'latitude invalide (-90..90).');
    }
    if (hasLon && (body.longitude as number < -180 || (body.longitude as number) > 180)) {
      throw Errors.badRequest('VALIDATION_ERROR', 'longitude invalide (-180..180).');
    }

    const recentRows = await this.repos.listTelemetryByVessel(vessel.id, { limit: 10 });
    const latest = recentRows[0] ?? null;

    let latitude: number | null = null;
    let longitude: number | null = null;
    let positionSource: SosPositionSource = 'UNKNOWN';
    let lastKnownAt: Date | null = null;

    if (hasLat && hasLon) {
      latitude = body.latitude as number;
      longitude = body.longitude as number;
      positionSource = 'DEVICE';
      lastKnownAt = new Date();
    } else if (latest) {
      latitude = latest.latitude;
      longitude = latest.longitude;
      positionSource = 'LAST_KNOWN';
      lastKnownAt = latest.recordedAt;
    }

    const created = await this.repos.createSosAlert({
      vesselId: vessel.id,
      ownerId: vessel.ownerId,
      triggeredByUserId: params.triggeredByUserId,
      triggeredByDeviceId: params.triggeredByDeviceId,
      triggerSource: params.triggerSource,
      latitude,
      longitude,
      positionSource,
      lastKnownAt,
      recentTrajectory: buildTrajectoryPoints(recentRows),
      vesselSnapshot: {
        id: vessel.id,
        name: vessel.name,
        registration_number: vessel.registrationNumber,
        vessel_type: vessel.vesselType,
        home_port_code: vessel.homePortCode,
        crew_capacity: vessel.crewCapacity,
      },
      urgencyLevel: positionSource === 'UNKNOWN' ? 'MAX_CRITICAL' : 'CRITICAL',
      message,
    });

    const dto = toSosAlertDto(created);

    await this.audit.record({
      actorId: params.triggeredByUserId,
      actorRole: params.actorRole,
      action: 'SOS_CREATED',
      entityType: 'sos_alert',
      entityId: created.id,
      httpMethod: 'POST',
      httpPath: params.httpPath,
      statusCode: 201,
      ipAddress: params.ipAddress,
      metadata: {
        vessel_id: vessel.id,
        trigger_source: params.triggerSource,
        position_source: positionSource,
      },
    });

    this.sseHub.publish({
      event: 'sos.created',
      ownerId: vessel.ownerId,
      data: dto,
    });

    return dto;
  }

  public async listSos(
    actor: AuthenticatedUser,
    query: { status?: string; vessel_id?: string },
  ): Promise<SosAlertDto[]> {
    if (actor.role === 'INSPECTEUR_HALIEUTIQUE') {
      throw Errors.forbidden('FORBIDDEN_ROLE', 'Rôle insuffisant pour consulter les alertes SOS.');
    }
    const status =
      query.status && (SOS_STATUSES as readonly string[]).includes(query.status)
        ? (query.status as SosStatus)
        : undefined;

    const list = await this.repos.listSosAlerts({
      ownerId: actor.role === 'PECHEUR' ? actor.id : undefined,
      vesselId: query.vessel_id,
      status,
    });
    return list.map(toSosAlertDto);
  }

  public async getSosById(actor: AuthenticatedUser, id: string): Promise<SosAlertDto> {
    if (actor.role === 'INSPECTEUR_HALIEUTIQUE') {
      throw Errors.forbidden('FORBIDDEN_ROLE', 'Rôle insuffisant pour consulter cette alerte SOS.');
    }
    const alert = await this.repos.findSosAlertById(id);
    if (!alert) {
      throw Errors.notFound('SOS_NOT_FOUND', 'Alerte SOS introuvable.');
    }
    if (actor.role === 'PECHEUR' && alert.ownerId !== actor.id) {
      throw Errors.forbidden(
        'FORBIDDEN_ABAC_VIOLATION',
        'Accès refusé : cette alerte SOS appartient à un autre propriétaire.',
      );
    }
    return toSosAlertDto(alert);
  }

  public async updateSosStatus(
    actor: AuthenticatedUser,
    id: string,
    rawBody: unknown,
    ipAddress: string | null,
  ): Promise<SosAlertDto> {
    if (actor.role !== 'AUTORITE_MARITIME' && actor.role !== 'ADMIN') {
      throw Errors.forbidden(
        'FORBIDDEN_ROLE',
        "Seule l'Autorité Maritime ou un administrateur peut mettre à jour une alerte SOS.",
      );
    }

    const alert = await this.repos.findSosAlertById(id);
    if (!alert) {
      throw Errors.notFound('SOS_NOT_FOUND', 'Alerte SOS introuvable.');
    }

    const body = (rawBody && typeof rawBody === 'object' ? rawBody : {}) as Record<string, unknown>;
    const targetStatus = typeof body.status === 'string' ? body.status.trim().toUpperCase() : '';
    if (!(SOS_STATUSES as readonly string[]).includes(targetStatus)) {
      throw Errors.badRequest('VALIDATION_ERROR', 'Statut SOS invalide.', { field: 'status' });
    }
    const note =
      typeof body.resolution_note === 'string' ? body.resolution_note.trim().slice(0, 1000) : '';

    if (targetStatus === 'FAUSSE_ALERTE' && note.length === 0) {
      throw Errors.badRequest(
        'VALIDATION_ERROR',
        'resolution_note est obligatoire pour classer un SOS en FAUSSE_ALERTE.',
        { field: 'resolution_note' },
      );
    }

    const allowed = SOS_ALLOWED_TRANSITIONS[alert.status];
    if (!allowed.includes(targetStatus as SosStatus)) {
      throw Errors.conflict(
        'INVALID_SOS_TRANSITION',
        `Transition SOS illégale : ${alert.status} -> ${targetStatus}.`,
      );
    }

    const now = new Date();
    const updated = await this.repos.updateSosAlert(id, {
      status: targetStatus as SosStatus,
      resolutionNote: note || alert.resolutionNote,
      acknowledgedBy: targetStatus === 'ACQUITTEE' ? actor.id : alert.acknowledgedBy,
      acknowledgedAt: targetStatus === 'ACQUITTEE' ? now : alert.acknowledgedAt,
      resolvedBy:
        targetStatus === 'RESOLUE' || targetStatus === 'FAUSSE_ALERTE' ? actor.id : alert.resolvedBy,
      resolvedAt:
        targetStatus === 'RESOLUE' || targetStatus === 'FAUSSE_ALERTE' ? now : alert.resolvedAt,
    });
    if (!updated) {
      throw Errors.notFound('SOS_NOT_FOUND', 'Alerte SOS introuvable.');
    }

    const dto = toSosAlertDto(updated);

    await this.audit.record({
      actorId: actor.id,
      actorRole: actor.role,
      action: 'SOS_STATUS_UPDATED',
      entityType: 'sos_alert',
      entityId: updated.id,
      httpMethod: 'PATCH',
      httpPath: `/api/sos/${id}/status`,
      statusCode: 200,
      ipAddress,
      metadata: { from: alert.status, to: updated.status },
    });

    this.sseHub.publish({
      event: 'sos.updated',
      ownerId: updated.ownerId,
      data: dto,
    });

    return dto;
  }
}
