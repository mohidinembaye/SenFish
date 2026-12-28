import {
  IUU_ALERT_TYPES,
  IUU_ALLOWED_TRANSITIONS,
  IUU_STATUSES,
  toIuuAlertDto,
  type AuthenticatedUser,
  type IuuAlertDto,
  type IuuAlertType,
  type IuuStatus,
  type TelemetryPositionEntity,
  type VesselEntity,
} from '../domain/types.js';
import { Errors } from '../domain/errors.js';
import type { IRepositoryRegistry } from '../repositories/interfaces.js';
import { evaluateIuuOnTelemetry } from '../ml/anomalyDetector.js';
import type { AuditService } from './auditService.js';
import type { SseHub } from './sseHub.js';

export class IuuService {
  constructor(
    private readonly repos: IRepositoryRegistry,
    private readonly audit: AuditService,
    private readonly sseHub: SseHub,
  ) {}

  public async evaluateTelemetry(
    vessel: VesselEntity,
    current: TelemetryPositionEntity,
  ): Promise<IuuAlertDto[]> {
    const [historyDesc, otherLatest, protectedZones, landingSites, thresholds] = await Promise.all([
      this.repos.listTelemetryByVessel(vessel.id, { limit: 30 }),
      this.repos.listLatestTelemetryByVessel(),
      this.repos.listProtectedZones(true),
      this.repos.listLandingSites(),
      this.repos.getThresholds(),
    ]);

    const historyAsc = [...historyDesc].sort(
      (a, b) => a.recordedAt.getTime() - b.recordedAt.getTime(),
    );
    const currentIdx = historyAsc.findIndex((p) => p.id === current.id);
    const previous = currentIdx > 0 ? historyAsc[currentIdx - 1]! : null;

    const detected = evaluateIuuOnTelemetry({
      vessel,
      current,
      previous,
      history: currentIdx >= 0 ? historyAsc.slice(0, currentIdx + 1) : historyAsc,
      otherLatestPositions: otherLatest,
      protectedZones,
      landingSites,
      thresholds,
    });

    const created: IuuAlertDto[] = [];
    for (const d of detected) {
      const existing = await this.repos.findActiveIuuAlert(vessel.id, d.alertType);
      if (existing) continue;

      const entity = await this.repos.createIuuAlert({
        vesselId: vessel.id,
        zoneId: d.zoneId,
        alertType: d.alertType,
        severity: d.severity,
        suspicionScore: d.suspicionScore,
        latitude: d.latitude,
        longitude: d.longitude,
        evidence: d.evidence,
        detectedAt: current.recordedAt,
      });

      const dto = toIuuAlertDto(entity);
      created.push(dto);

      await this.audit.record({
        actorId: null,
        actorRole: 'SYSTEM',
        action: 'IUU_ALERT_DETECTED',
        entityType: 'iuu_alert',
        entityId: entity.id,
        httpMethod: null,
        httpPath: null,
        statusCode: null,
        ipAddress: null,
        metadata: { alert_type: entity.alertType, vessel_id: entity.vesselId },
      });

      // Jamais exposé à PECHEUR (filtré par SseHub)
      this.sseHub.publish({
        event: 'iuu.detected',
        ownerId: null,
        data: dto,
      });
    }

    return created;
  }

  public async createDarkVesselIfAbsent(params: {
    vesselId: string;
    latitude: number;
    longitude: number;
    silenceMinutes: number;
    distanceCoastNm: number;
    now: Date;
  }): Promise<IuuAlertDto | null> {
    const existing = await this.repos.findActiveIuuAlert(params.vesselId, 'DARK_VESSEL');
    if (existing) return null;

    const entity = await this.repos.createIuuAlert({
      vesselId: params.vesselId,
      zoneId: null,
      alertType: 'DARK_VESSEL',
      severity: 'HIGH',
      suspicionScore: 88,
      latitude: params.latitude,
      longitude: params.longitude,
      evidence: {
        silence_minutes: Number(params.silenceMinutes.toFixed(1)),
        distance_coast_nm: Number(params.distanceCoastNm.toFixed(2)),
      },
      detectedAt: params.now,
    });

    const dto = toIuuAlertDto(entity);
    this.sseHub.publish({ event: 'iuu.detected', ownerId: null, data: dto });
    return dto;
  }

  public async listAlerts(
    actor: AuthenticatedUser,
    query: { status?: string; alert_type?: string; vessel_id?: string },
  ): Promise<IuuAlertDto[]> {
    if (actor.role !== 'AUTORITE_MARITIME' && actor.role !== 'ADMIN') {
      throw Errors.forbidden(
        'FORBIDDEN_ROLE',
        "Seule l'Autorité Maritime ou un administrateur peut consulter les alertes INN.",
      );
    }

    const status =
      query.status && (IUU_STATUSES as readonly string[]).includes(query.status)
        ? (query.status as IuuStatus)
        : undefined;
    const alertType =
      query.alert_type && (IUU_ALERT_TYPES as readonly string[]).includes(query.alert_type)
        ? (query.alert_type as IuuAlertType)
        : undefined;

    const alerts = await this.repos.listIuuAlerts({
      status,
      alertType,
      vesselId: query.vessel_id,
    });
    return alerts.map(toIuuAlertDto);
  }

  public async getAlertById(actor: AuthenticatedUser, id: string): Promise<IuuAlertDto> {
    if (actor.role !== 'AUTORITE_MARITIME' && actor.role !== 'ADMIN') {
      throw Errors.forbidden(
        'FORBIDDEN_ROLE',
        "Seule l'Autorité Maritime ou un administrateur peut consulter cette alerte INN.",
      );
    }
    const alert = await this.repos.findIuuAlertById(id);
    if (!alert) {
      throw Errors.notFound('IUU_ALERT_NOT_FOUND', 'Alerte INN introuvable.');
    }
    return toIuuAlertDto(alert);
  }

  public async updateAlertStatus(
    actor: AuthenticatedUser,
    id: string,
    rawBody: unknown,
    ipAddress: string | null,
  ): Promise<IuuAlertDto> {
    if (actor.role !== 'AUTORITE_MARITIME' && actor.role !== 'ADMIN') {
      throw Errors.forbidden(
        'FORBIDDEN_ROLE',
        "Seule l'Autorité Maritime ou un administrateur peut qualifier une alerte INN.",
      );
    }

    const alert = await this.repos.findIuuAlertById(id);
    if (!alert) {
      throw Errors.notFound('IUU_ALERT_NOT_FOUND', 'Alerte INN introuvable.');
    }

    const body = (rawBody && typeof rawBody === 'object' ? rawBody : {}) as Record<string, unknown>;
    const targetStatus = typeof body.status === 'string' ? body.status.trim().toUpperCase() : '';
    if (!(IUU_STATUSES as readonly string[]).includes(targetStatus)) {
      throw Errors.badRequest('VALIDATION_ERROR', 'Statut INN invalide.', { field: 'status' });
    }
    const note =
      typeof body.investigation_note === 'string' ? body.investigation_note.trim().slice(0, 1500) : '';

    const isClosing =
      targetStatus === 'CONFIRMEE_INFRACTION' || targetStatus === 'FAUSSE_ALERTE';
    if (isClosing && note.length === 0) {
      throw Errors.badRequest(
        'VALIDATION_ERROR',
        'investigation_note est obligatoire pour clôturer une alerte INN.',
        { field: 'investigation_note' },
      );
    }

    const allowed = IUU_ALLOWED_TRANSITIONS[alert.status];
    if (!allowed.includes(targetStatus as IuuStatus)) {
      throw Errors.conflict(
        'INVALID_IUU_TRANSITION',
        `Transition INN illégale : ${alert.status} -> ${targetStatus}.`,
      );
    }

    const updated = await this.repos.updateIuuAlert(id, {
      status: targetStatus as IuuStatus,
      investigationNote: note || alert.investigationNote,
      investigatedBy: actor.id,
      closedAt: isClosing ? new Date() : null,
    });
    if (!updated) {
      throw Errors.notFound('IUU_ALERT_NOT_FOUND', 'Alerte INN introuvable.');
    }

    await this.audit.record({
      actorId: actor.id,
      actorRole: actor.role,
      action: 'IUU_ALERT_STATUS_UPDATED',
      entityType: 'iuu_alert',
      entityId: updated.id,
      httpMethod: 'PATCH',
      httpPath: `/api/iuu/alerts/${id}/status`,
      statusCode: 200,
      ipAddress,
      metadata: { from: alert.status, to: updated.status },
    });

    return toIuuAlertDto(updated);
  }
}
