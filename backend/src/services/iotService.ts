import crypto from 'node:crypto';
import type { AppConfig } from '../config/env.js';
import {
  DEVICE_TYPES,
  toIotDeviceDto,
  toTelemetryDto,
  type AuthenticatedUser,
  type DeviceStatus,
  type DeviceType,
  type IotDeviceDto,
  type IotDeviceEntity,
  type SourceTransport,
  type TelemetryPositionDto,
} from '../domain/types.js';
import { Errors } from '../domain/errors.js';
import type { IRepositoryRegistry } from '../repositories/interfaces.js';
import {
  decryptDeviceSecret,
  encryptDeviceSecret,
  generateDeviceSecret,
} from '../iot/secretCrypto.js';
import {
  computeCanonicalHmac,
  isTimestampWithinWindow,
  verifyHmacTimingSafe,
} from '../iot/hmacVerifier.js';
import type { IReplayCache } from '../iot/replayCache.js';
import type { AuditService } from './auditService.js';
import type { SafetyService } from './safetyService.js';
import type { IuuService } from './iuuService.js';
import type { SseHub } from './sseHub.js';

export interface TelemetryHooks {
  safetyService?: SafetyService;
  iuuService?: IuuService;
  sseHub?: SseHub;
}

export interface IotAuthInput {
  deviceId: string | undefined;
  timestampHeader: string | undefined;
  signatureHeader: string | undefined;
  method: string;
  path: string;
  rawBody: Buffer;
}

export class IotService {
  constructor(
    private readonly repos: IRepositoryRegistry,
    private readonly config: AppConfig,
    private readonly replayCache: IReplayCache,
    private readonly audit: AuditService,
    private readonly hooks: TelemetryHooks = {},
  ) {}

  public async provisionDevice(
    actor: AuthenticatedUser,
    rawBody: unknown,
    ipAddress: string | null,
  ): Promise<{ device: IotDeviceDto; device_secret: string }> {
    if (actor.role !== 'ADMIN' && actor.role !== 'PECHEUR') {
      throw Errors.forbidden('FORBIDDEN_ROLE', 'Rôle insuffisant pour provisionner une balise IoT.');
    }

    const body = (rawBody && typeof rawBody === 'object' ? rawBody : {}) as Record<string, unknown>;
    const vesselId = typeof body.vessel_id === 'string' && body.vessel_id.trim() ? body.vessel_id.trim() : null;

    // Si vessel_id est fourni, contrôle ABAC avant 400
    let ownerId = actor.id;
    if (vesselId) {
      const vessel = await this.repos.findVesselById(vesselId);
      if (!vessel) {
        throw Errors.notFound('VESSEL_NOT_FOUND', 'Embarcation introuvable.');
      }
      if (actor.role === 'PECHEUR' && vessel.ownerId !== actor.id) {
        throw Errors.forbidden(
          'FORBIDDEN_ABAC_VIOLATION',
          'Impossible de provisionner une balise sur une embarcation appartenant à un tiers.',
        );
      }
      ownerId = vessel.ownerId;
    }

    // Normalisation alias Gherkin (GPS_BEACON -> GPS_AIS_BEACON)
    const rawType = typeof body.device_type === 'string' ? body.device_type.trim().toUpperCase() : '';
    const deviceType = rawType === 'GPS_BEACON' ? 'GPS_AIS_BEACON' : rawType;
    if (!(DEVICE_TYPES as readonly string[]).includes(deviceType)) {
      throw Errors.badRequest('VALIDATION_ERROR', 'device_type invalide.', { field: 'device_type' });
    }
    if (deviceType === 'GPS_AIS_BEACON' && !vesselId) {
      throw Errors.badRequest('VALIDATION_ERROR', 'vessel_id requis pour une balise GPS/AIS.', {
        field: 'vessel_id',
      });
    }

    const label = typeof body.label === 'string' ? body.label.trim() : '';
    if (label.length < 2) {
      throw Errors.badRequest('VALIDATION_ERROR', 'label invalide.', { field: 'label' });
    }

    const generatedDeviceId = `dev-${crypto.randomBytes(6).toString('hex')}`;
    const deviceId =
      typeof body.device_id === 'string' && body.device_id.trim()
        ? body.device_id.trim()
        : generatedDeviceId;

    if (!/^[A-Za-z0-9_-]{4,64}$/.test(deviceId)) {
      throw Errors.badRequest('VALIDATION_ERROR', 'device_id invalide.', { field: 'device_id' });
    }

    const plaintextSecret = generateDeviceSecret();
    const encrypted = encryptDeviceSecret(plaintextSecret, this.config.iotMasterKey);

    const entity = await this.repos.createIotDevice({
      deviceId,
      ownerId,
      vesselId,
      deviceType: deviceType as DeviceType,
      label,
      secretCiphertext: encrypted.ciphertext,
      secretIv: encrypted.iv,
      secretAuthTag: encrypted.authTag,
      deviceSecretHash: encrypted.secretHash,
    });

    await this.audit.record({
      actorId: actor.id,
      actorRole: actor.role,
      action: 'IOT_DEVICE_PROVISIONED',
      entityType: 'iot_device',
      entityId: entity.deviceId,
      httpMethod: 'POST',
      httpPath: '/api/iot/devices',
      statusCode: 201,
      ipAddress,
      metadata: { device_type: entity.deviceType, vessel_id: entity.vesselId },
    });

    // Unique restitution du secret brut à la création (RM-02 / RM-05)
    return {
      device: toIotDeviceDto(entity),
      device_secret: plaintextSecret,
    };
  }

  public async listDevices(
    actor: AuthenticatedUser,
    query: { vessel_id?: string; status?: string },
  ): Promise<IotDeviceDto[]> {
    const status =
      query.status === 'ACTIVE' || query.status === 'REVOKED'
        ? (query.status as DeviceStatus)
        : undefined;
    const devices = await this.repos.listIotDevices({
      ownerId: actor.role === 'PECHEUR' ? actor.id : undefined,
      vesselId: query.vessel_id,
      status,
    });
    return devices.map(toIotDeviceDto);
  }

  public async getDevice(actor: AuthenticatedUser, id: string): Promise<IotDeviceDto> {
    if (actor.role === 'INSPECTEUR_HALIEUTIQUE') {
      throw Errors.forbidden('FORBIDDEN_ROLE', 'Rôle insuffisant pour consulter cette balise.');
    }
    const device = await this.repos.findIotDeviceById(id);
    if (!device) {
      throw Errors.notFound('IOT_DEVICE_NOT_FOUND', 'Balise IoT introuvable.');
    }
    if (actor.role === 'PECHEUR' && device.ownerId !== actor.id) {
      throw Errors.forbidden(
        'FORBIDDEN_ABAC_VIOLATION',
        'Accès refusé : cette balise appartient à un autre propriétaire.',
      );
    }
    return toIotDeviceDto(device);
  }

  public async revokeDevice(
    actor: AuthenticatedUser,
    id: string,
    rawBody: unknown,
    ipAddress: string | null,
  ): Promise<IotDeviceDto> {
    if (actor.role !== 'ADMIN' && actor.role !== 'PECHEUR') {
      throw Errors.forbidden('FORBIDDEN_ROLE', 'Rôle insuffisant pour révoquer une balise IoT.');
    }
    const device = await this.repos.findIotDeviceById(id);
    if (!device) {
      throw Errors.notFound('IOT_DEVICE_NOT_FOUND', 'Balise IoT introuvable.');
    }
    if (actor.role === 'PECHEUR' && device.ownerId !== actor.id) {
      throw Errors.forbidden(
        'FORBIDDEN_ABAC_VIOLATION',
        'Accès refusé : cette balise appartient à un autre propriétaire.',
      );
    }
    if (device.status === 'REVOKED') {
      throw Errors.conflict('IOT_DEVICE_ALREADY_REVOKED', 'Cette balise est déjà révoquée.');
    }

    const body = (rawBody && typeof rawBody === 'object' ? rawBody : {}) as Record<string, unknown>;
    const reason = typeof body.reason === 'string' ? body.reason.trim().slice(0, 200) : '';

    const revoked = await this.repos.revokeIotDevice(device.id, actor.id, new Date());
    if (!revoked) {
      throw Errors.notFound('IOT_DEVICE_NOT_FOUND', 'Balise IoT introuvable.');
    }

    await this.audit.record({
      actorId: actor.id,
      actorRole: actor.role,
      action: 'IOT_DEVICE_REVOKED',
      entityType: 'iot_device',
      entityId: revoked.deviceId,
      httpMethod: 'POST',
      httpPath: `/api/iot/devices/${id}/revoke`,
      statusCode: 200,
      ipAddress,
      metadata: reason ? { reason } : {},
    });

    return toIotDeviceDto(revoked);
  }

  /**
   * Vérification cryptographique canonique HMAC-SHA256 + fenêtre anti-rejeu ±300s + cache anti-rejeu.
   * Precedence: 401 (auth/HMAC/expiré/rejeu) -> 403 (balise révoquée).
   */
  public async verifyHmacRequest(
    input: IotAuthInput,
    nowEpochSec: number = Math.floor(Date.now() / 1000),
  ): Promise<{ device: IotDeviceEntity; timestamp: number }> {
    const { deviceId, timestampHeader, signatureHeader, method, path, rawBody } = input;
    if (!deviceId || !timestampHeader || !signatureHeader) {
      throw Errors.unauthorized(
        'IOT_HMAC_HEADERS_MISSING',
        'En-têtes X-Device-Id, X-Device-Timestamp et X-Device-Signature requis.',
      );
    }

    if (!/^\d+$/.test(timestampHeader.trim())) {
      throw Errors.unauthorized('IOT_TIMESTAMP_INVALID', 'Horodatage IoT invalide.');
    }
    const timestamp = Number(timestampHeader.trim());
    if (!isTimestampWithinWindow(timestamp, this.config.replayWindowSec, nowEpochSec)) {
      throw Errors.unauthorized(
        'IOT_TIMESTAMP_EXPIRED',
        'Horodatage IoT hors fenêtre anti-rejeu (±300s).',
      );
    }

    const device = await this.repos.findIotDeviceByDeviceId(deviceId.trim());
    if (!device) {
      throw Errors.unauthorized('IOT_DEVICE_UNKNOWN', 'Balise IoT inconnue.');
    }

    const secret = decryptDeviceSecret(
      {
        ciphertext: device.secretCiphertext,
        iv: device.secretIv,
        authTag: device.secretAuthTag,
      },
      this.config.iotMasterKey,
    );

    const expectedSig = computeCanonicalHmac({
      deviceId: device.deviceId,
      timestamp,
      method,
      path,
      rawBody,
      secret,
    });

    if (!verifyHmacTimingSafe(expectedSig, signatureHeader.trim())) {
      throw Errors.unauthorized('IOT_SIGNATURE_INVALID', 'Signature HMAC-SHA256 invalide.');
    }

    const replayKey = `${device.deviceId}:${signatureHeader.trim().toLowerCase()}`;
    if (!this.replayCache.checkAndStore(replayKey, this.config.replayCacheTtlSec, nowEpochSec)) {
      throw Errors.unauthorized('IOT_REPLAY_DETECTED', 'Trame IoT rejouée rejetée.');
    }

    // Precedence 403 après 401
    if (device.status === 'REVOKED') {
      throw Errors.forbidden('IOT_DEVICE_REVOKED', 'Balise IoT révoquée.');
    }

    return { device, timestamp };
  }

  public async ingestTelemetry(
    device: IotDeviceEntity,
    hmacTimestamp: number,
    rawBody: unknown,
    sourceTransport: SourceTransport = 'HTTP',
    now: Date = new Date(),
  ): Promise<TelemetryPositionDto> {
    if (!device.vesselId) {
      throw Errors.badRequest(
        'IOT_DEVICE_NO_VESSEL',
        'Cette balise n\'est associée à aucune embarcation.',
      );
    }

    const body = (rawBody && typeof rawBody === 'object' ? rawBody : {}) as Record<string, unknown>;
    const latitude = Number(body.latitude);
    const longitude = Number(body.longitude);
    const speedKnots = Number(body.speed_knots);
    const headingDeg = Number(body.heading_deg);
    const batteryPct = body.battery_pct === undefined || body.battery_pct === null ? null : Number(body.battery_pct);
    const recordedAtRaw = typeof body.recorded_at === 'string' ? body.recorded_at : '';

    if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90) {
      throw Errors.badRequest('VALIDATION_ERROR', 'latitude invalide (-90..90).', {
        field: 'latitude',
      });
    }
    if (!Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
      throw Errors.badRequest('VALIDATION_ERROR', 'longitude invalide (-180..180).', {
        field: 'longitude',
      });
    }
    if (!Number.isFinite(speedKnots) || speedKnots < 0 || speedKnots > 200) {
      throw Errors.badRequest('VALIDATION_ERROR', 'speed_knots invalide (0..200).', {
        field: 'speed_knots',
      });
    }
    if (!Number.isFinite(headingDeg) || headingDeg < 0 || headingDeg > 360) {
      throw Errors.badRequest('VALIDATION_ERROR', 'heading_deg invalide (0..360).', {
        field: 'heading_deg',
      });
    }
    if (batteryPct !== null && (!Number.isFinite(batteryPct) || batteryPct < 0 || batteryPct > 100)) {
      throw Errors.badRequest('VALIDATION_ERROR', 'battery_pct invalide (0..100).', {
        field: 'battery_pct',
      });
    }

    const recordedAt = new Date(recordedAtRaw);
    if (!recordedAtRaw || Number.isNaN(recordedAt.getTime())) {
      throw Errors.badRequest('VALIDATION_ERROR', 'recorded_at ISO-8601 invalide.', {
        field: 'recorded_at',
      });
    }

    const ageSec = (now.getTime() - recordedAt.getTime()) / 1000;
    if (ageSec < -this.config.futureClockSkewSec) {
      throw Errors.badRequest('VALIDATION_ERROR', 'recorded_at ne peut pas être dans le futur.', {
        field: 'recorded_at',
      });
    }
    if (ageSec > this.config.maxTelemetryBufferSec) {
      throw Errors.badRequest(
        'VALIDATION_ERROR',
        'recorded_at dépasse la fenêtre maximale de buffering de 72 heures.',
        { field: 'recorded_at' },
      );
    }

    const isBuffered = ageSec > this.config.replayWindowSec;

    const stored = await this.repos.insertTelemetry({
      deviceId: device.deviceId,
      vesselId: device.vesselId,
      latitude,
      longitude,
      speedKnots,
      headingDeg,
      batteryPct,
      recordedAt,
      receivedAt: now,
      isBuffered,
      sourceTransport,
      hmacTimestamp,
    });

    await this.repos.touchIotDeviceLastSeen(device.deviceId, now);

    const dto = toTelemetryDto(stored);

    // Détection sécurité + INN + diffusion SSE côté serveur (Lot 2)
    const vessel = await this.repos.findVesselById(device.vesselId);
    if (vessel) {
      if (this.hooks.sseHub) {
        this.hooks.sseHub.publish({
          event: 'telemetry.update',
          ownerId: vessel.ownerId,
          data: dto,
        });
      }
      if (this.hooks.safetyService) {
        await this.hooks.safetyService.evaluateTelemetry(vessel, stored);
      }
      if (this.hooks.iuuService) {
        await this.hooks.iuuService.evaluateTelemetry(vessel, stored);
      }
    }

    return dto;
  }

  public async listVesselTelemetry(
    actor: AuthenticatedUser,
    vesselId: string,
    query: { from?: string; to?: string; limit?: string },
  ): Promise<TelemetryPositionDto[]> {
    if (actor.role === 'INSPECTEUR_HALIEUTIQUE') {
      throw Errors.forbidden('FORBIDDEN_ROLE', 'Rôle insuffisant pour consulter la télémétrie.');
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

    const from = query.from ? new Date(query.from) : undefined;
    const to = query.to ? new Date(query.to) : undefined;
    if (from && Number.isNaN(from.getTime())) {
      throw Errors.badRequest('VALIDATION_ERROR', 'Paramètre from invalide.');
    }
    if (to && Number.isNaN(to.getTime())) {
      throw Errors.badRequest('VALIDATION_ERROR', 'Paramètre to invalide.');
    }
    const rawLimit = query.limit ? Number(query.limit) : 200;
    const limit = Number.isInteger(rawLimit) && rawLimit > 0 ? Math.min(rawLimit, 1000) : 200;

    const rows = await this.repos.listTelemetryByVessel(vesselId, { from, to, limit });
    return rows.map(toTelemetryDto);
  }
}
