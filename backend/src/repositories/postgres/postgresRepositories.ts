import pg from 'pg';
import {
  DEFAULT_THRESHOLDS,
  type AuditLogEntity,
  type ColdChainReadingEntity,
  type ColdChainSourceType,
  type ColdChainStatus,
  type DeviceStatus,
  type FishLotEntity,
  type IotDeviceEntity,
  type IuuAlertEntity,
  type IuuAlertType,
  type IuuStatus,
  type LandingSiteEntity,
  type LotStatus,
  type MarketPriceEntity,
  type MediaAssetEntity,
  type MediaBucket,
  type MediaMimeType,
  type PreservationMode,
  type ProtectedZoneEntity,
  type SafetyAnomalyEntity,
  type SafetyAnomalyType,
  type SosAlertEntity,
  type SosPositionSource,
  type SosStatus,
  type SosTrajectoryPoint,
  type SosVesselSnapshot,
  type SpeciesEntity,
  type TelemetryPositionEntity,
  type ThresholdConfig,
  type ThresholdMetaEntity,
  type TraceabilityEventEntity,
  type UserEntity,
  type UserRole,
  type VesselEntity,
  type VesselType,
} from '../../domain/types.js';
import type { GeoJsonMultiPolygon } from '../../domain/geo.js';
import { Errors } from '../../domain/errors.js';
import type {
  AuditLogFilter,
  CreateAuditLogInput,
  CreateColdChainReadingInput,
  CreateFishLotInput,
  CreateIotDeviceInput,
  CreateIuuAlertInput,
  CreateMarketPriceInput,
  CreateMediaAssetInput,
  CreateProtectedZoneInput,
  CreateSafetyAnomalyInput,
  CreateSosAlertInput,
  CreateTelemetryInput,
  CreateUserInput,
  CreateVesselInput,
  IRepositoryRegistry,
  TransitionFishLotInput,
  UpdateIuuAlertInput,
  UpdateProtectedZoneInput,
  UpdateSosAlertInput,
  UpdateVesselInput,
} from '../interfaces.js';

function toDbPositionSource(src: SosPositionSource): string {
  if (src === 'DEVICE') return 'PAYLOAD_GPS';
  if (src === 'LAST_KNOWN') return 'LAST_KNOWN_TELEMETRY';
  return 'UNKNOWN';
}

function fromDbPositionSource(src: string): SosPositionSource {
  if (src === 'PAYLOAD_GPS' || src === 'DEVICE') return 'DEVICE';
  if (src === 'LAST_KNOWN_TELEMETRY' || src === 'LAST_KNOWN') return 'LAST_KNOWN';
  return 'UNKNOWN';
}

function mapProtectedZone(row: Record<string, unknown>): ProtectedZoneEntity {
  const geomRaw = typeof row.geom_json === 'string' ? JSON.parse(row.geom_json) : row.geom_json;
  return {
    id: String(row.id),
    code: String(row.code),
    name: String(row.name),
    zoneType: String(row.zone_type) as ProtectedZoneEntity['zoneType'],
    geometry: geomRaw as GeoJsonMultiPolygon,
    prohibitedVesselTypes: Array.isArray(row.prohibited_vessel_types)
      ? (row.prohibited_vessel_types.map(String) as VesselType[])
      : [],
    description: String(row.description ?? ''),
    isActive: Boolean(row.is_active),
    createdBy: row.created_by ? String(row.created_by) : null,
    createdAt: new Date(String(row.created_at)),
    updatedAt: new Date(String(row.updated_at)),
  };
}

function mapSafetyAnomaly(row: Record<string, unknown>): SafetyAnomalyEntity {
  return {
    id: String(row.id),
    vesselId: String(row.vessel_id),
    ownerId: String(row.owner_id ?? ''),
    anomalyType: String(row.anomaly_type) as SafetyAnomalyType,
    severity: String(row.severity) as SafetyAnomalyEntity['severity'],
    latitude: row.latitude === null || row.latitude === undefined ? null : Number(row.latitude),
    longitude: row.longitude === null || row.longitude === undefined ? null : Number(row.longitude),
    metrics: (row.metrics ?? {}) as Record<string, unknown>,
    explanation: String(row.explanation),
    isActive: Boolean(row.is_active),
    detectedAt: new Date(String(row.detected_at)),
    resolvedAt: row.resolved_at ? new Date(String(row.resolved_at)) : null,
  };
}

function mapSosAlert(row: Record<string, unknown>): SosAlertEntity {
  const snapshot: SosVesselSnapshot = {
    id: String(row.vessel_id),
    name: String(row.vessel_name ?? ''),
    registration_number: String(row.vessel_reg ?? ''),
    vessel_type: (row.vessel_type ? String(row.vessel_type) : 'PIROGUE') as VesselType,
    home_port_code: String(row.home_port_code ?? ''),
    crew_capacity: Number(row.crew_capacity ?? 1),
  };
  const posSource = fromDbPositionSource(String(row.position_source));
  return {
    id: String(row.id),
    vesselId: String(row.vessel_id),
    ownerId: String(row.owner_id ?? ''),
    triggeredByUserId: row.triggered_by_user_id ? String(row.triggered_by_user_id) : null,
    triggeredByDeviceId: row.triggered_by_device_id ? String(row.triggered_by_device_id) : null,
    triggerSource: String(row.trigger_source) as SosAlertEntity['triggerSource'],
    status: String(row.status) as SosStatus,
    latitude: row.latitude === null || row.latitude === undefined ? null : Number(row.latitude),
    longitude: row.longitude === null || row.longitude === undefined ? null : Number(row.longitude),
    positionSource: posSource,
    lastKnownAt: row.last_known_at ? new Date(String(row.last_known_at)) : null,
    recentTrajectory: (Array.isArray(row.recent_trajectory)
      ? row.recent_trajectory
      : []) as SosTrajectoryPoint[],
    vesselSnapshot: snapshot,
    urgencyLevel: posSource === 'UNKNOWN' ? 'MAX_CRITICAL' : 'CRITICAL',
    message: String(row.message ?? ''),
    resolutionNote: row.resolution_note === null ? null : String(row.resolution_note),
    acknowledgedBy: row.acknowledged_by ? String(row.acknowledged_by) : null,
    acknowledgedAt: row.acknowledged_at ? new Date(String(row.acknowledged_at)) : null,
    resolvedBy: row.resolved_by ? String(row.resolved_by) : null,
    resolvedAt: row.resolved_at ? new Date(String(row.resolved_at)) : null,
    createdAt: new Date(String(row.created_at)),
    updatedAt: new Date(String(row.updated_at)),
  };
}

function mapIuuAlert(row: Record<string, unknown>): IuuAlertEntity {
  return {
    id: String(row.id),
    vesselId: String(row.vessel_id),
    zoneId: row.zone_id ? String(row.zone_id) : null,
    alertType: String(row.alert_type) as IuuAlertType,
    severity: String(row.severity) as IuuAlertEntity['severity'],
    suspicionScore: Number(row.suspicion_score),
    status: String(row.status) as IuuStatus,
    latitude: row.latitude === null || row.latitude === undefined ? null : Number(row.latitude),
    longitude: row.longitude === null || row.longitude === undefined ? null : Number(row.longitude),
    evidence: (row.evidence ?? {}) as Record<string, unknown>,
    investigationNote: row.investigation_note === null ? null : String(row.investigation_note),
    investigatedBy: row.investigated_by ? String(row.investigated_by) : null,
    detectedAt: new Date(String(row.detected_at)),
    closedAt: row.closed_at ? new Date(String(row.closed_at)) : null,
    updatedAt: new Date(String(row.updated_at)),
  };
}

function mapUser(row: Record<string, unknown>): UserEntity {
  return {
    id: String(row.id),
    email: String(row.email),
    fullName: String(row.full_name),
    phone: row.phone === null ? null : String(row.phone),
    role: String(row.role) as UserEntity['role'],
    passwordHash: String(row.password_hash),
    isActive: Boolean(row.is_active),
    createdAt: new Date(String(row.created_at)),
    updatedAt: new Date(String(row.updated_at)),
  };
}

function mapVessel(row: Record<string, unknown>): VesselEntity {
  return {
    id: String(row.id),
    ownerId: String(row.owner_id),
    registrationNumber: String(row.registration_number),
    name: String(row.name),
    vesselType: String(row.vessel_type) as VesselType,
    homePortCode: String(row.home_port_code),
    lengthM: Number(row.length_m),
    crewCapacity: Number(row.crew_capacity),
    maxRangeNm: Number(row.max_range_nm),
    isActive: Boolean(row.is_active),
    createdAt: new Date(String(row.created_at)),
    updatedAt: new Date(String(row.updated_at)),
  };
}

function mapDevice(row: Record<string, unknown>): IotDeviceEntity {
  return {
    id: String(row.id),
    deviceId: String(row.device_id),
    ownerId: String(row.owner_id),
    vesselId: row.vessel_id === null ? null : String(row.vessel_id),
    deviceType: String(row.device_type) as IotDeviceEntity['deviceType'],
    label: String(row.label),
    secretCiphertext: String(row.secret_ciphertext),
    secretIv: String(row.secret_iv),
    secretAuthTag: String(row.secret_auth_tag),
    deviceSecretHash: String(row.device_secret_hash).trim(),
    status: String(row.status) as DeviceStatus,
    lastSeenAt: row.last_seen_at ? new Date(String(row.last_seen_at)) : null,
    revokedAt: row.revoked_at ? new Date(String(row.revoked_at)) : null,
    revokedBy: row.revoked_by === null ? null : String(row.revoked_by),
    createdAt: new Date(String(row.created_at)),
  };
}

function mapTelemetry(row: Record<string, unknown>): TelemetryPositionEntity {
  return {
    id: String(row.id),
    deviceId: String(row.device_id),
    vesselId: String(row.vessel_id),
    latitude: Number(row.latitude),
    longitude: Number(row.longitude),
    speedKnots: Number(row.speed_knots),
    headingDeg: Number(row.heading_deg),
    batteryPct: row.battery_pct === null ? null : Number(row.battery_pct),
    recordedAt: new Date(String(row.recorded_at)),
    receivedAt: new Date(String(row.received_at)),
    isBuffered: Boolean(row.is_buffered),
    sourceTransport: String(row.source_transport) as TelemetryPositionEntity['sourceTransport'],
    hmacTimestamp: Number(row.hmac_timestamp),
    createdAt: new Date(String(row.created_at)),
  };
}

function mapAuditLog(row: Record<string, unknown>): AuditLogEntity {
  return {
    id: String(row.id),
    actorId: row.actor_id === null ? null : String(row.actor_id),
    actorRole: String(row.actor_role) as AuditLogEntity['actorRole'],
    action: String(row.action),
    entityType: String(row.entity_type),
    entityId: String(row.entity_id),
    httpMethod: row.http_method === null ? null : String(row.http_method),
    httpPath: row.http_path === null ? null : String(row.http_path),
    statusCode: row.status_code === null ? null : Number(row.status_code),
    ipAddress: row.ip_address === null ? null : String(row.ip_address),
    metadata: (row.metadata as Record<string, unknown>) ?? {},
    createdAt: new Date(String(row.created_at)),
  };
}

function isPgUniqueViolation(err: unknown): boolean {
  return typeof err === 'object' && err !== null && 'code' in err && err.code === '23505';
}

export class PostgresRepositoryRegistry implements IRepositoryRegistry {
  private readonly pool: pg.Pool;

  constructor(databaseUrl: string) {
    this.pool = new pg.Pool({ connectionString: databaseUrl });
  }

  public async createUser(input: CreateUserInput): Promise<UserEntity> {
    try {
      const res = await this.pool.query(
        `INSERT INTO users (email, full_name, phone, role, password_hash, is_active)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING *`,
        [
          input.email.trim().toLowerCase(),
          input.fullName.trim(),
          input.phone,
          input.role,
          input.passwordHash,
          input.isActive ?? true,
        ],
      );
      return mapUser(res.rows[0] as Record<string, unknown>);
    } catch (err) {
      if (isPgUniqueViolation(err)) {
        throw Errors.conflict('EMAIL_ALREADY_EXISTS', 'Un compte existe déjà avec cet email.');
      }
      throw err;
    }
  }

  public async findUserByEmail(email: string): Promise<UserEntity | null> {
    const res = await this.pool.query('SELECT * FROM users WHERE email = $1', [
      email.trim().toLowerCase(),
    ]);
    return res.rows[0] ? mapUser(res.rows[0] as Record<string, unknown>) : null;
  }

  public async findUserById(id: string): Promise<UserEntity | null> {
    const res = await this.pool.query('SELECT * FROM users WHERE id = $1', [id]);
    return res.rows[0] ? mapUser(res.rows[0] as Record<string, unknown>) : null;
  }

  public async listUsers(): Promise<UserEntity[]> {
    const res = await this.pool.query('SELECT * FROM users ORDER BY created_at ASC');
    return (res.rows as Record<string, unknown>[]).map(mapUser);
  }

  public async countActiveAdmins(): Promise<number> {
    const res = await this.pool.query(
      "SELECT COUNT(*)::int AS cnt FROM users WHERE role = 'ADMIN' AND is_active = TRUE",
    );
    return Number((res.rows[0] as Record<string, unknown>)?.cnt ?? 0);
  }

  public async updateUserRole(id: string, role: UserRole): Promise<UserEntity | null> {
    const res = await this.pool.query(
      'UPDATE users SET role = $2, updated_at = NOW() WHERE id = $1 RETURNING *',
      [id, role],
    );
    return res.rows[0] ? mapUser(res.rows[0] as Record<string, unknown>) : null;
  }

  public async updateUserStatus(id: string, isActive: boolean): Promise<UserEntity | null> {
    const res = await this.pool.query(
      'UPDATE users SET is_active = $2, updated_at = NOW() WHERE id = $1 RETURNING *',
      [id, isActive],
    );
    return res.rows[0] ? mapUser(res.rows[0] as Record<string, unknown>) : null;
  }

  public async listThresholdDefinitions(): Promise<ThresholdMetaEntity[]> {
    const res = await this.pool.query('SELECT * FROM config_thresholds ORDER BY key ASC');
    return (res.rows as Record<string, unknown>[]).map((r) => ({
      key: String(r.key),
      valueNumeric: Number(r.value_numeric),
      unit: String(r.unit),
      minAllowed: Number(r.min_allowed),
      maxAllowed: Number(r.max_allowed),
      description: String(r.description),
      updatedBy: r.updated_by ? String(r.updated_by) : null,
      updatedAt: new Date(String(r.updated_at)),
    }));
  }

  public async getThresholdDefinition(key: string): Promise<ThresholdMetaEntity | null> {
    const res = await this.pool.query('SELECT * FROM config_thresholds WHERE key = $1', [key]);
    const r = res.rows[0] as Record<string, unknown> | undefined;
    if (!r) return null;
    return {
      key: String(r.key),
      valueNumeric: Number(r.value_numeric),
      unit: String(r.unit),
      minAllowed: Number(r.min_allowed),
      maxAllowed: Number(r.max_allowed),
      description: String(r.description),
      updatedBy: r.updated_by ? String(r.updated_by) : null,
      updatedAt: new Date(String(r.updated_at)),
    };
  }

  public async updateThreshold(
    key: string,
    valueNumeric: number,
    updatedBy: string,
  ): Promise<ThresholdMetaEntity | null> {
    const res = await this.pool.query(
      `UPDATE config_thresholds
       SET value_numeric = $2, updated_by = $3, updated_at = NOW()
       WHERE key = $1
       RETURNING *`,
      [key, valueNumeric, updatedBy],
    );
    const r = res.rows[0] as Record<string, unknown> | undefined;
    if (!r) return null;
    return {
      key: String(r.key),
      valueNumeric: Number(r.value_numeric),
      unit: String(r.unit),
      minAllowed: Number(r.min_allowed),
      maxAllowed: Number(r.max_allowed),
      description: String(r.description),
      updatedBy: r.updated_by ? String(r.updated_by) : null,
      updatedAt: new Date(String(r.updated_at)),
    };
  }

  public async findLandingSiteByCode(code: string): Promise<LandingSiteEntity | null> {
    const res = await this.pool.query('SELECT * FROM landing_sites WHERE code = $1', [
      code.trim().toUpperCase(),
    ]);
    const row = res.rows[0] as Record<string, unknown> | undefined;
    if (!row) return null;
    return {
      code: String(row.code),
      name: String(row.name),
      region: String(row.region),
      latitude: Number(row.latitude),
      longitude: Number(row.longitude),
      isActive: Boolean(row.is_active),
    };
  }

  public async listLandingSites(): Promise<LandingSiteEntity[]> {
    const res = await this.pool.query('SELECT * FROM landing_sites ORDER BY name ASC');
    return res.rows.map((row: Record<string, unknown>) => ({
      code: String(row.code),
      name: String(row.name),
      region: String(row.region),
      latitude: Number(row.latitude),
      longitude: Number(row.longitude),
      isActive: Boolean(row.is_active),
    }));
  }

  public async createVessel(input: CreateVesselInput): Promise<VesselEntity> {
    try {
      const res = await this.pool.query(
        `INSERT INTO vessels (owner_id, registration_number, name, vessel_type, home_port_code, length_m, crew_capacity, max_range_nm)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         RETURNING *`,
        [
          input.ownerId,
          input.registrationNumber.trim().toUpperCase(),
          input.name.trim(),
          input.vesselType,
          input.homePortCode.trim().toUpperCase(),
          input.lengthM,
          input.crewCapacity,
          input.maxRangeNm,
        ],
      );
      return mapVessel(res.rows[0] as Record<string, unknown>);
    } catch (err) {
      if (isPgUniqueViolation(err)) {
        throw Errors.conflict(
          'VESSEL_REGISTRATION_EXISTS',
          'Une embarcation avec cette immatriculation existe déjà.',
        );
      }
      throw err;
    }
  }

  public async findVesselById(id: string): Promise<VesselEntity | null> {
    const res = await this.pool.query('SELECT * FROM vessels WHERE id = $1', [id]);
    return res.rows[0] ? mapVessel(res.rows[0] as Record<string, unknown>) : null;
  }

  public async findVesselByRegistration(registrationNumber: string): Promise<VesselEntity | null> {
    const res = await this.pool.query('SELECT * FROM vessels WHERE UPPER(registration_number) = $1', [
      registrationNumber.trim().toUpperCase(),
    ]);
    return res.rows[0] ? mapVessel(res.rows[0] as Record<string, unknown>) : null;
  }

  public async listVessels(filter: {
    ownerId?: string;
    vesselType?: VesselType;
    homePortCode?: string;
  }): Promise<VesselEntity[]> {
    const conditions: string[] = [];
    const params: unknown[] = [];
    if (filter.ownerId) {
      params.push(filter.ownerId);
      conditions.push(`owner_id = $${params.length}`);
    }
    if (filter.vesselType) {
      params.push(filter.vesselType);
      conditions.push(`vessel_type = $${params.length}`);
    }
    if (filter.homePortCode) {
      params.push(filter.homePortCode.toUpperCase());
      conditions.push(`home_port_code = $${params.length}`);
    }
    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const res = await this.pool.query(
      `SELECT * FROM vessels ${where} ORDER BY created_at DESC`,
      params,
    );
    return res.rows.map((r: Record<string, unknown>) => mapVessel(r));
  }

  public async updateVessel(id: string, input: UpdateVesselInput): Promise<VesselEntity | null> {
    const fields: string[] = ['updated_at = NOW()'];
    const params: unknown[] = [];
    if (input.name !== undefined) {
      params.push(input.name.trim());
      fields.push(`name = $${params.length}`);
    }
    if (input.homePortCode !== undefined) {
      params.push(input.homePortCode.trim().toUpperCase());
      fields.push(`home_port_code = $${params.length}`);
    }
    if (input.crewCapacity !== undefined) {
      params.push(input.crewCapacity);
      fields.push(`crew_capacity = $${params.length}`);
    }
    if (input.maxRangeNm !== undefined) {
      params.push(input.maxRangeNm);
      fields.push(`max_range_nm = $${params.length}`);
    }
    if (input.isActive !== undefined) {
      params.push(input.isActive);
      fields.push(`is_active = $${params.length}`);
    }
    params.push(id);
    const res = await this.pool.query(
      `UPDATE vessels SET ${fields.join(', ')} WHERE id = $${params.length} RETURNING *`,
      params,
    );
    return res.rows[0] ? mapVessel(res.rows[0] as Record<string, unknown>) : null;
  }

  public async createIotDevice(input: CreateIotDeviceInput): Promise<IotDeviceEntity> {
    try {
      const res = await this.pool.query(
        `INSERT INTO iot_devices
           (device_id, owner_id, vessel_id, device_type, label, secret_ciphertext, secret_iv, secret_auth_tag, device_secret_hash, status)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'ACTIVE')
         RETURNING *`,
        [
          input.deviceId,
          input.ownerId,
          input.vesselId,
          input.deviceType,
          input.label.trim(),
          input.secretCiphertext,
          input.secretIv,
          input.secretAuthTag,
          input.deviceSecretHash,
        ],
      );
      return mapDevice(res.rows[0] as Record<string, unknown>);
    } catch (err) {
      if (isPgUniqueViolation(err)) {
        throw Errors.conflict('IOT_DEVICE_ID_EXISTS', 'Un équipement IoT avec ce device_id existe déjà.');
      }
      throw err;
    }
  }

  public async findIotDeviceById(id: string): Promise<IotDeviceEntity | null> {
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
    const query = isUuid
      ? 'SELECT * FROM iot_devices WHERE id = $1'
      : 'SELECT * FROM iot_devices WHERE device_id = $1';
    const res = await this.pool.query(query, [id]);
    return res.rows[0] ? mapDevice(res.rows[0] as Record<string, unknown>) : null;
  }

  public async findIotDeviceByDeviceId(deviceId: string): Promise<IotDeviceEntity | null> {
    const res = await this.pool.query('SELECT * FROM iot_devices WHERE device_id = $1', [deviceId]);
    return res.rows[0] ? mapDevice(res.rows[0] as Record<string, unknown>) : null;
  }

  public async listIotDevices(filter: {
    ownerId?: string;
    vesselId?: string;
    status?: DeviceStatus;
  }): Promise<IotDeviceEntity[]> {
    const conditions: string[] = [];
    const params: unknown[] = [];
    if (filter.ownerId) {
      params.push(filter.ownerId);
      conditions.push(`owner_id = $${params.length}`);
    }
    if (filter.vesselId) {
      params.push(filter.vesselId);
      conditions.push(`vessel_id = $${params.length}`);
    }
    if (filter.status) {
      params.push(filter.status);
      conditions.push(`status = $${params.length}`);
    }
    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const res = await this.pool.query(
      `SELECT * FROM iot_devices ${where} ORDER BY created_at DESC`,
      params,
    );
    return res.rows.map((r: Record<string, unknown>) => mapDevice(r));
  }

  public async revokeIotDevice(
    id: string,
    revokedBy: string,
    revokedAt: Date,
  ): Promise<IotDeviceEntity | null> {
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
    const col = isUuid ? 'id' : 'device_id';
    const res = await this.pool.query(
      `UPDATE iot_devices SET status = 'REVOKED', revoked_by = $2, revoked_at = $3 WHERE ${col} = $1 RETURNING *`,
      [id, revokedBy, revokedAt.toISOString()],
    );
    return res.rows[0] ? mapDevice(res.rows[0] as Record<string, unknown>) : null;
  }

  public async touchIotDeviceLastSeen(deviceId: string, seenAt: Date): Promise<void> {
    await this.pool.query('UPDATE iot_devices SET last_seen_at = $2 WHERE device_id = $1', [
      deviceId,
      seenAt.toISOString(),
    ]);
  }

  public async insertTelemetry(input: CreateTelemetryInput): Promise<TelemetryPositionEntity> {
    const res = await this.pool.query(
      `INSERT INTO telemetry_positions
         (device_id, vessel_id, position, latitude, longitude, speed_knots, heading_deg, battery_pct, recorded_at, received_at, is_buffered, source_transport, hmac_timestamp)
       VALUES ($1, $2, ST_SetSRID(ST_MakePoint($4, $3), 4326)::geography, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
       RETURNING *`,
      [
        input.deviceId,
        input.vesselId,
        input.latitude,
        input.longitude,
        input.speedKnots,
        input.headingDeg,
        input.batteryPct,
        input.recordedAt.toISOString(),
        input.receivedAt.toISOString(),
        input.isBuffered,
        input.sourceTransport,
        input.hmacTimestamp,
      ],
    );
    return mapTelemetry(res.rows[0] as Record<string, unknown>);
  }

  public async listTelemetryByVessel(
    vesselId: string,
    filter: { from?: Date; to?: Date; limit: number },
  ): Promise<TelemetryPositionEntity[]> {
    const conditions = ['vessel_id = $1'];
    const params: unknown[] = [vesselId];
    if (filter.from) {
      params.push(filter.from.toISOString());
      conditions.push(`recorded_at >= $${params.length}`);
    }
    if (filter.to) {
      params.push(filter.to.toISOString());
      conditions.push(`recorded_at <= $${params.length}`);
    }
    params.push(filter.limit);
    const res = await this.pool.query(
      `SELECT * FROM telemetry_positions
       WHERE ${conditions.join(' AND ')}
       ORDER BY recorded_at DESC
       LIMIT $${params.length}`,
      params,
    );
    return res.rows.map((r: Record<string, unknown>) => mapTelemetry(r));
  }

  public async getThresholds(): Promise<ThresholdConfig> {
    const res = await this.pool.query('SELECT key, value_numeric FROM config_thresholds');
    const cfg: ThresholdConfig = { ...DEFAULT_THRESHOLDS };
    for (const row of res.rows as Array<{ key: string; value_numeric: string | number }>) {
      if (row.key in cfg) {
        (cfg as unknown as Record<string, number>)[row.key] = Number(row.value_numeric);
      }
    }
    return cfg;
  }

  public async listLatestTelemetryByVessel(): Promise<
    Array<{ vesselId: string; position: TelemetryPositionEntity }>
  > {
    const res = await this.pool.query(
      `SELECT DISTINCT ON (vessel_id) *
       FROM telemetry_positions
       ORDER BY vessel_id, recorded_at DESC`,
    );
    return (res.rows as Record<string, unknown>[]).map((r) => ({
      vesselId: String(r.vessel_id),
      position: mapTelemetry(r),
    }));
  }

  public async listProtectedZones(activeOnly = false): Promise<ProtectedZoneEntity[]> {
    const where = activeOnly ? 'WHERE is_active = TRUE' : '';
    const res = await this.pool.query(
      `SELECT id, code, name, zone_type, ST_AsGeoJSON(geom) AS geom_json,
              prohibited_vessel_types, description, is_active, created_by, created_at, updated_at
       FROM protected_zones ${where} ORDER BY zone_type ASC, code ASC`,
    );
    return (res.rows as Record<string, unknown>[]).map(mapProtectedZone);
  }

  public async findProtectedZoneById(id: string): Promise<ProtectedZoneEntity | null> {
    const res = await this.pool.query(
      `SELECT id, code, name, zone_type, ST_AsGeoJSON(geom) AS geom_json,
              prohibited_vessel_types, description, is_active, created_by, created_at, updated_at
       FROM protected_zones WHERE id = $1`,
      [id],
    );
    return res.rows[0] ? mapProtectedZone(res.rows[0] as Record<string, unknown>) : null;
  }

  public async findProtectedZoneByCode(code: string): Promise<ProtectedZoneEntity | null> {
    const res = await this.pool.query(
      `SELECT id, code, name, zone_type, ST_AsGeoJSON(geom) AS geom_json,
              prohibited_vessel_types, description, is_active, created_by, created_at, updated_at
       FROM protected_zones WHERE UPPER(code) = UPPER($1)`,
      [code],
    );
    return res.rows[0] ? mapProtectedZone(res.rows[0] as Record<string, unknown>) : null;
  }

  public async createProtectedZone(input: CreateProtectedZoneInput): Promise<ProtectedZoneEntity> {
    try {
      const res = await this.pool.query(
        `INSERT INTO protected_zones (code, name, zone_type, geom, prohibited_vessel_types, description, created_by)
         VALUES ($1, $2, $3, ST_Multi(ST_SetSRID(ST_GeomFromGeoJSON($4), 4326)), $5, $6, $7)
         RETURNING id, code, name, zone_type, ST_AsGeoJSON(geom) AS geom_json,
                   prohibited_vessel_types, description, is_active, created_by, created_at, updated_at`,
        [
          input.code.trim().toUpperCase(),
          input.name.trim(),
          input.zoneType,
          JSON.stringify(input.geometry),
          input.prohibitedVesselTypes,
          input.description,
          input.createdBy,
        ],
      );
      return mapProtectedZone(res.rows[0] as Record<string, unknown>);
    } catch (err) {
      const code = (err as { code?: string }).code;
      if (code === '23505') {
        throw Errors.conflict('ZONE_CODE_EXISTS', 'Une zone protégée existe déjà avec ce code.');
      }
      throw err;
    }
  }

  public async updateProtectedZone(
    id: string,
    input: UpdateProtectedZoneInput,
  ): Promise<ProtectedZoneEntity | null> {
    const sets: string[] = ['updated_at = NOW()'];
    const params: unknown[] = [id];
    if (input.name !== undefined) {
      params.push(input.name);
      sets.push(`name = $${params.length}`);
    }
    if (input.geometry !== undefined) {
      params.push(JSON.stringify(input.geometry));
      sets.push(`geom = ST_Multi(ST_SetSRID(ST_GeomFromGeoJSON($${params.length}), 4326))`);
    }
    if (input.prohibitedVesselTypes !== undefined) {
      params.push(input.prohibitedVesselTypes);
      sets.push(`prohibited_vessel_types = $${params.length}`);
    }
    if (input.description !== undefined) {
      params.push(input.description);
      sets.push(`description = $${params.length}`);
    }
    if (input.isActive !== undefined) {
      params.push(input.isActive);
      sets.push(`is_active = $${params.length}`);
    }
    const res = await this.pool.query(
      `UPDATE protected_zones SET ${sets.join(', ')} WHERE id = $1
       RETURNING id, code, name, zone_type, ST_AsGeoJSON(geom) AS geom_json,
                 prohibited_vessel_types, description, is_active, created_by, created_at, updated_at`,
      params,
    );
    return res.rows[0] ? mapProtectedZone(res.rows[0] as Record<string, unknown>) : null;
  }

  public async createSafetyAnomaly(input: CreateSafetyAnomalyInput): Promise<SafetyAnomalyEntity> {
    const posSql =
      input.latitude !== null && input.longitude !== null
        ? 'ST_SetSRID(ST_MakePoint($5, $4), 4326)::geography'
        : 'NULL';
    const res = await this.pool.query(
      `INSERT INTO safety_anomalies (vessel_id, anomaly_type, severity, latitude, longitude, position, metrics, explanation, detected_at)
       VALUES ($1, $2, $3, $4, $5, ${posSql}, $6::jsonb, $7, $8)
       RETURNING *, $9::uuid AS owner_id`,
      [
        input.vesselId,
        input.anomalyType,
        input.severity,
        input.latitude,
        input.longitude,
        JSON.stringify(input.metrics),
        input.explanation,
        input.detectedAt.toISOString(),
        input.ownerId,
      ],
    );
    return mapSafetyAnomaly(res.rows[0] as Record<string, unknown>);
  }

  public async findActiveSafetyAnomaly(
    vesselId: string,
    anomalyType: SafetyAnomalyType,
  ): Promise<SafetyAnomalyEntity | null> {
    const res = await this.pool.query(
      `SELECT sa.*, v.owner_id FROM safety_anomalies sa
       JOIN vessels v ON v.id = sa.vessel_id
       WHERE sa.vessel_id = $1 AND sa.anomaly_type = $2 AND sa.is_active = TRUE
       LIMIT 1`,
      [vesselId, anomalyType],
    );
    return res.rows[0] ? mapSafetyAnomaly(res.rows[0] as Record<string, unknown>) : null;
  }

  public async listSafetyAnomalies(filter: {
    ownerId?: string;
    vesselId?: string;
    anomalyType?: SafetyAnomalyType;
    activeOnly?: boolean;
  }): Promise<SafetyAnomalyEntity[]> {
    const conditions: string[] = [];
    const params: unknown[] = [];
    if (filter.ownerId) {
      params.push(filter.ownerId);
      conditions.push(`v.owner_id = $${params.length}`);
    }
    if (filter.vesselId) {
      params.push(filter.vesselId);
      conditions.push(`sa.vessel_id = $${params.length}`);
    }
    if (filter.anomalyType) {
      params.push(filter.anomalyType);
      conditions.push(`sa.anomaly_type = $${params.length}`);
    }
    if (filter.activeOnly) {
      conditions.push('sa.is_active = TRUE');
    }
    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const res = await this.pool.query(
      `SELECT sa.*, v.owner_id FROM safety_anomalies sa
       JOIN vessels v ON v.id = sa.vessel_id
       ${where} ORDER BY sa.detected_at DESC`,
      params,
    );
    return (res.rows as Record<string, unknown>[]).map(mapSafetyAnomaly);
  }

  public async createSosAlert(input: CreateSosAlertInput): Promise<SosAlertEntity> {
    const posSql =
      input.latitude !== null && input.longitude !== null
        ? 'ST_SetSRID(ST_MakePoint($7, $6), 4326)::geography'
        : 'NULL';
    const res = await this.pool.query(
      `INSERT INTO sos_alerts
         (vessel_id, triggered_by_user_id, triggered_by_device_id, trigger_source, status,
          latitude, longitude, position, position_source, last_known_at, recent_trajectory, message)
       VALUES ($1, $2, $3, $4, 'OUVERTE', $6, $7, ${posSql}, $5, $8, $9::jsonb, $10)
       RETURNING *`,
      [
        input.vesselId,
        input.triggeredByUserId,
        input.triggeredByDeviceId,
        input.triggerSource,
        toDbPositionSource(input.positionSource),
        input.latitude,
        input.longitude,
        input.lastKnownAt ? input.lastKnownAt.toISOString() : null,
        JSON.stringify(input.recentTrajectory),
        input.message,
      ],
    );
    const entity = mapSosAlert(res.rows[0] as Record<string, unknown>);
    entity.ownerId = input.ownerId;
    entity.vesselSnapshot = input.vesselSnapshot;
    entity.urgencyLevel = input.urgencyLevel;
    return entity;
  }

  public async findSosAlertById(id: string): Promise<SosAlertEntity | null> {
    const res = await this.pool.query(
      `SELECT s.*, v.owner_id, v.name AS vessel_name, v.registration_number AS vessel_reg,
              v.vessel_type, v.home_port_code, v.crew_capacity
       FROM sos_alerts s JOIN vessels v ON v.id = s.vessel_id
       WHERE s.id = $1`,
      [id],
    );
    return res.rows[0] ? mapSosAlert(res.rows[0] as Record<string, unknown>) : null;
  }

  public async listSosAlerts(filter: {
    ownerId?: string;
    vesselId?: string;
    status?: SosStatus;
  }): Promise<SosAlertEntity[]> {
    const conditions: string[] = [];
    const params: unknown[] = [];
    if (filter.ownerId) {
      params.push(filter.ownerId);
      conditions.push(`v.owner_id = $${params.length}`);
    }
    if (filter.vesselId) {
      params.push(filter.vesselId);
      conditions.push(`s.vessel_id = $${params.length}`);
    }
    if (filter.status) {
      params.push(filter.status);
      conditions.push(`s.status = $${params.length}`);
    }
    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const res = await this.pool.query(
      `SELECT s.*, v.owner_id, v.name AS vessel_name, v.registration_number AS vessel_reg,
              v.vessel_type, v.home_port_code, v.crew_capacity
       FROM sos_alerts s JOIN vessels v ON v.id = s.vessel_id
       ${where} ORDER BY s.created_at DESC`,
      params,
    );
    return (res.rows as Record<string, unknown>[]).map(mapSosAlert);
  }

  public async updateSosAlert(
    id: string,
    input: UpdateSosAlertInput,
  ): Promise<SosAlertEntity | null> {
    const sets: string[] = ['status = $2', 'updated_at = NOW()'];
    const params: unknown[] = [id, input.status];
    if (input.resolutionNote !== undefined) {
      params.push(input.resolutionNote);
      sets.push(`resolution_note = $${params.length}`);
    }
    if (input.acknowledgedBy !== undefined) {
      params.push(input.acknowledgedBy);
      sets.push(`acknowledged_by = $${params.length}`);
    }
    if (input.acknowledgedAt !== undefined) {
      params.push(input.acknowledgedAt ? input.acknowledgedAt.toISOString() : null);
      sets.push(`acknowledged_at = $${params.length}`);
    }
    if (input.resolvedBy !== undefined) {
      params.push(input.resolvedBy);
      sets.push(`resolved_by = $${params.length}`);
    }
    if (input.resolvedAt !== undefined) {
      params.push(input.resolvedAt ? input.resolvedAt.toISOString() : null);
      sets.push(`resolved_at = $${params.length}`);
    }
    const res = await this.pool.query(
      `UPDATE sos_alerts SET ${sets.join(', ')} WHERE id = $1 RETURNING id`,
      params,
    );
    if (!res.rows[0]) return null;
    return this.findSosAlertById(id);
  }

  public async createIuuAlert(input: CreateIuuAlertInput): Promise<IuuAlertEntity> {
    const posSql =
      input.latitude !== null && input.longitude !== null
        ? 'ST_SetSRID(ST_MakePoint($7, $6), 4326)::geography'
        : 'NULL';
    const res = await this.pool.query(
      `INSERT INTO iuu_alerts
         (vessel_id, zone_id, alert_type, severity, suspicion_score, status, latitude, longitude, position, evidence, detected_at)
       VALUES ($1, $2, $3, $4, $5, 'DETECTEE', $6, $7, ${posSql}, $8::jsonb, $9)
       RETURNING *`,
      [
        input.vesselId,
        input.zoneId,
        input.alertType,
        input.severity,
        input.suspicionScore,
        input.latitude,
        input.longitude,
        JSON.stringify(input.evidence),
        input.detectedAt.toISOString(),
      ],
    );
    return mapIuuAlert(res.rows[0] as Record<string, unknown>);
  }

  public async findActiveIuuAlert(
    vesselId: string,
    alertType: IuuAlertType,
  ): Promise<IuuAlertEntity | null> {
    const res = await this.pool.query(
      `SELECT * FROM iuu_alerts
       WHERE vessel_id = $1 AND alert_type = $2 AND status IN ('DETECTEE', 'EN_ENQUETE')
       LIMIT 1`,
      [vesselId, alertType],
    );
    return res.rows[0] ? mapIuuAlert(res.rows[0] as Record<string, unknown>) : null;
  }

  public async findIuuAlertById(id: string): Promise<IuuAlertEntity | null> {
    const res = await this.pool.query('SELECT * FROM iuu_alerts WHERE id = $1', [id]);
    return res.rows[0] ? mapIuuAlert(res.rows[0] as Record<string, unknown>) : null;
  }

  public async listIuuAlerts(filter: {
    status?: IuuStatus;
    alertType?: IuuAlertType;
    vesselId?: string;
  }): Promise<IuuAlertEntity[]> {
    const conditions: string[] = [];
    const params: unknown[] = [];
    if (filter.status) {
      params.push(filter.status);
      conditions.push(`status = $${params.length}`);
    }
    if (filter.alertType) {
      params.push(filter.alertType);
      conditions.push(`alert_type = $${params.length}`);
    }
    if (filter.vesselId) {
      params.push(filter.vesselId);
      conditions.push(`vessel_id = $${params.length}`);
    }
    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const res = await this.pool.query(
      `SELECT * FROM iuu_alerts ${where} ORDER BY detected_at DESC`,
      params,
    );
    return (res.rows as Record<string, unknown>[]).map(mapIuuAlert);
  }

  public async updateIuuAlert(
    id: string,
    input: UpdateIuuAlertInput,
  ): Promise<IuuAlertEntity | null> {
    const sets: string[] = ['status = $2', 'updated_at = NOW()'];
    const params: unknown[] = [id, input.status];
    if (input.investigationNote !== undefined) {
      params.push(input.investigationNote);
      sets.push(`investigation_note = $${params.length}`);
    }
    if (input.investigatedBy !== undefined) {
      params.push(input.investigatedBy);
      sets.push(`investigated_by = $${params.length}`);
    }
    if (input.closedAt !== undefined) {
      params.push(input.closedAt ? input.closedAt.toISOString() : null);
      sets.push(`closed_at = $${params.length}`);
    }
    const res = await this.pool.query(
      `UPDATE iuu_alerts SET ${sets.join(', ')} WHERE id = $1 RETURNING *`,
      params,
    );
    return res.rows[0] ? mapIuuAlert(res.rows[0] as Record<string, unknown>) : null;
  }

  public async insertAuditLog(input: CreateAuditLogInput): Promise<AuditLogEntity> {
    const res = await this.pool.query(
      `INSERT INTO audit_logs
         (actor_id, actor_role, action, entity_type, entity_id, http_method, http_path, status_code, ip_address, metadata)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb)
       RETURNING *`,
      [
        input.actorId,
        input.actorRole,
        input.action,
        input.entityType,
        input.entityId,
        input.httpMethod,
        input.httpPath,
        input.statusCode,
        input.ipAddress,
        JSON.stringify(input.metadata ?? {}),
      ],
    );
    return mapAuditLog(res.rows[0] as Record<string, unknown>);
  }

  public async listAuditLogs(filter: AuditLogFilter): Promise<AuditLogEntity[]> {
    const conditions: string[] = [];
    const params: unknown[] = [];
    if (filter.actorId) {
      params.push(filter.actorId);
      conditions.push(`actor_id = $${params.length}`);
    }
    if (filter.action) {
      params.push(filter.action);
      conditions.push(`action = $${params.length}`);
    }
    if (filter.entityType) {
      params.push(filter.entityType);
      conditions.push(`entity_type = $${params.length}`);
    }
    if (filter.from) {
      params.push(filter.from.toISOString());
      conditions.push(`created_at >= $${params.length}`);
    }
    if (filter.to) {
      params.push(filter.to.toISOString());
      conditions.push(`created_at <= $${params.length}`);
    }
    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    params.push(filter.limit, filter.offset);
    const res = await this.pool.query(
      `SELECT * FROM audit_logs ${where} ORDER BY created_at DESC LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params,
    );
    return res.rows.map((r: Record<string, unknown>) => mapAuditLog(r));
  }

  // Lot 3 — Species Reference, Media Assets, Lots, Traceability & Cold Chain
  public async findSpeciesByCode(code: string): Promise<SpeciesEntity | null> {
    const res = await this.pool.query('SELECT * FROM species_reference WHERE code = $1', [
      code.trim().toUpperCase(),
    ]);
    if (!res.rows[0]) return null;
    const r = res.rows[0] as Record<string, unknown>;
    return {
      code: String(r.code),
      commonNameFr: String(r.common_name_fr),
      localNameWolof: String(r.local_name_wolof),
      scientificName: String(r.scientific_name),
      sstMinC: Number(r.sst_min_c),
      sstOptC: Number(r.sst_opt_c),
      sstMaxC: Number(r.sst_max_c),
      chlOptMgM3: Number(r.chl_opt_mg_m3),
      maxCurrentMs: Number(r.max_current_ms),
      depthZone: r.depth_zone as SpeciesEntity['depthZone'],
      basePriceFcfa: Number(r.base_price_fcfa),
    };
  }

  public async listSpecies(): Promise<SpeciesEntity[]> {
    const res = await this.pool.query('SELECT * FROM species_reference ORDER BY code ASC');
    return (res.rows as Record<string, unknown>[]).map((r) => ({
      code: String(r.code),
      commonNameFr: String(r.common_name_fr),
      localNameWolof: String(r.local_name_wolof),
      scientificName: String(r.scientific_name),
      sstMinC: Number(r.sst_min_c),
      sstOptC: Number(r.sst_opt_c),
      sstMaxC: Number(r.sst_max_c),
      chlOptMgM3: Number(r.chl_opt_mg_m3),
      maxCurrentMs: Number(r.max_current_ms),
      depthZone: r.depth_zone as SpeciesEntity['depthZone'],
      basePriceFcfa: Number(r.base_price_fcfa),
    }));
  }

  public async createMediaAsset(input: CreateMediaAssetInput): Promise<MediaAssetEntity> {
    const res = await this.pool.query(
      `INSERT INTO media_assets (bucket, object_key, mime_type, size_bytes, sha256_hex, uploaded_by)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [
        input.bucket,
        input.objectKey,
        input.mimeType,
        input.sizeBytes,
        input.sha256Hex,
        input.uploadedBy,
      ],
    );
    const r = res.rows[0] as Record<string, unknown>;
    return {
      id: String(r.id),
      bucket: r.bucket as MediaBucket,
      objectKey: String(r.object_key),
      mimeType: r.mime_type as MediaMimeType,
      sizeBytes: Number(r.size_bytes),
      sha256Hex: String(r.sha256_hex),
      uploadedBy: String(r.uploaded_by),
      createdAt: new Date(r.created_at as string),
    };
  }

  public async findMediaAssetById(id: string): Promise<MediaAssetEntity | null> {
    const res = await this.pool.query('SELECT * FROM media_assets WHERE id = $1', [id]);
    if (!res.rows[0]) return null;
    const r = res.rows[0] as Record<string, unknown>;
    return {
      id: String(r.id),
      bucket: r.bucket as MediaBucket,
      objectKey: String(r.object_key),
      mimeType: r.mime_type as MediaMimeType,
      sizeBytes: Number(r.size_bytes),
      sha256Hex: String(r.sha256_hex),
      uploadedBy: String(r.uploaded_by),
      createdAt: new Date(r.created_at as string),
    };
  }

  public async createFishLot(
    input: CreateFishLotInput,
  ): Promise<{ lot: FishLotEntity; event: TraceabilityEventEntity }> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const lotRes = await client.query(
        `INSERT INTO fish_lots
           (lot_code, vessel_id, owner_id, species_code, weight_kg, preservation_mode,
            capture_position, capture_lat, capture_lon, capture_zone_label, captured_at,
            current_status, cold_chain_status, photo_media_id)
         VALUES
           ($1, $2, $3, $4, $5, $6,
            ST_SetSRID(ST_MakePoint($8, $7), 4326)::geography, $7, $8, $9, $10,
            'CAPTURE', 'CONFORME', $11)
         RETURNING *`,
        [
          input.lotCode,
          input.vesselId,
          input.ownerId,
          input.speciesCode,
          input.weightKg,
          input.preservationMode,
          input.captureLat,
          input.captureLon,
          input.captureZoneLabel,
          input.capturedAt.toISOString(),
          input.photoMediaId,
        ],
      );
      const lotRow = lotRes.rows[0] as Record<string, unknown>;
      const lot: FishLotEntity = {
        id: String(lotRow.id),
        lotCode: String(lotRow.lot_code),
        vesselId: String(lotRow.vessel_id),
        ownerId: String(lotRow.owner_id),
        speciesCode: String(lotRow.species_code),
        weightKg: Number(lotRow.weight_kg),
        preservationMode: lotRow.preservation_mode as PreservationMode,
        captureLat: Number(lotRow.capture_lat),
        captureLon: Number(lotRow.capture_lon),
        captureZoneLabel: String(lotRow.capture_zone_label),
        capturedAt: new Date(lotRow.captured_at as string),
        currentStatus: lotRow.current_status as LotStatus,
        coldChainStatus: lotRow.cold_chain_status as ColdChainStatus,
        photoMediaId: lotRow.photo_media_id ? String(lotRow.photo_media_id) : null,
        certificateMediaId: lotRow.certificate_media_id
          ? String(lotRow.certificate_media_id)
          : null,
        landingSiteCode: lotRow.landing_site_code ? String(lotRow.landing_site_code) : null,
        version: Number(lotRow.version),
        createdAt: new Date(lotRow.created_at as string),
        updatedAt: new Date(lotRow.updated_at as string),
      };
      const evRes = await client.query(
        `INSERT INTO traceability_events
           (lot_id, lot_code, from_status, to_status, actor_id, actor_role, location_label, position, notes, occurred_at)
         VALUES
           ($1, $2, NULL, 'CAPTURE', $3, $4, $5, ST_SetSRID(ST_MakePoint($7, $6), 4326)::geography, $8, $9)
         RETURNING *, ST_Y(position::geometry) AS lat, ST_X(position::geometry) AS lon`,
        [
          lot.id,
          lot.lotCode,
          input.actorId,
          input.actorRole,
          input.captureZoneLabel,
          input.captureLat,
          input.captureLon,
          'Déclaration initiale de capture',
          input.capturedAt.toISOString(),
        ],
      );
      const evRow = evRes.rows[0] as Record<string, unknown>;
      await client.query('COMMIT');
      return {
        lot,
        event: {
          id: String(evRow.id),
          lotId: String(evRow.lot_id),
          lotCode: String(evRow.lot_code),
          fromStatus: null,
          toStatus: evRow.to_status as LotStatus,
          actorId: String(evRow.actor_id),
          actorRole: evRow.actor_role as UserRole,
          locationLabel: String(evRow.location_label),
          latitude: evRow.lat !== null && evRow.lat !== undefined ? Number(evRow.lat) : null,
          longitude: evRow.lon !== null && evRow.lon !== undefined ? Number(evRow.lon) : null,
          notes: String(evRow.notes),
          occurredAt: new Date(evRow.occurred_at as string),
          createdAt: new Date(evRow.created_at as string),
        },
      };
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  public async findFishLotByCode(lotCode: string): Promise<FishLotEntity | null> {
    const res = await this.pool.query('SELECT * FROM fish_lots WHERE lot_code = $1', [lotCode]);
    if (!res.rows[0]) return null;
    const r = res.rows[0] as Record<string, unknown>;
    return {
      id: String(r.id),
      lotCode: String(r.lot_code),
      vesselId: String(r.vessel_id),
      ownerId: String(r.owner_id),
      speciesCode: String(r.species_code),
      weightKg: Number(r.weight_kg),
      preservationMode: r.preservation_mode as PreservationMode,
      captureLat: Number(r.capture_lat),
      captureLon: Number(r.capture_lon),
      captureZoneLabel: String(r.capture_zone_label),
      capturedAt: new Date(r.captured_at as string),
      currentStatus: r.current_status as LotStatus,
      coldChainStatus: r.cold_chain_status as ColdChainStatus,
      photoMediaId: r.photo_media_id ? String(r.photo_media_id) : null,
      certificateMediaId: r.certificate_media_id ? String(r.certificate_media_id) : null,
      landingSiteCode: r.landing_site_code ? String(r.landing_site_code) : null,
      version: Number(r.version),
      createdAt: new Date(r.created_at as string),
      updatedAt: new Date(r.updated_at as string),
    };
  }

  public async listFishLots(filter: {
    ownerId?: string;
    status?: LotStatus;
    coldChainStatus?: ColdChainStatus;
    speciesCode?: string;
    vesselId?: string;
  }): Promise<FishLotEntity[]> {
    const conditions: string[] = [];
    const params: unknown[] = [];
    if (filter.ownerId) {
      params.push(filter.ownerId);
      conditions.push(`owner_id = $${params.length}`);
    }
    if (filter.status) {
      params.push(filter.status);
      conditions.push(`current_status = $${params.length}`);
    }
    if (filter.coldChainStatus) {
      params.push(filter.coldChainStatus);
      conditions.push(`cold_chain_status = $${params.length}`);
    }
    if (filter.speciesCode) {
      params.push(filter.speciesCode);
      conditions.push(`species_code = $${params.length}`);
    }
    if (filter.vesselId) {
      params.push(filter.vesselId);
      conditions.push(`vessel_id = $${params.length}`);
    }
    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const res = await this.pool.query(
      `SELECT * FROM fish_lots ${where} ORDER BY created_at DESC`,
      params,
    );
    return (res.rows as Record<string, unknown>[]).map((r) => ({
      id: String(r.id),
      lotCode: String(r.lot_code),
      vesselId: String(r.vessel_id),
      ownerId: String(r.owner_id),
      speciesCode: String(r.species_code),
      weightKg: Number(r.weight_kg),
      preservationMode: r.preservation_mode as PreservationMode,
      captureLat: Number(r.capture_lat),
      captureLon: Number(r.capture_lon),
      captureZoneLabel: String(r.capture_zone_label),
      capturedAt: new Date(r.captured_at as string),
      currentStatus: r.current_status as LotStatus,
      coldChainStatus: r.cold_chain_status as ColdChainStatus,
      photoMediaId: r.photo_media_id ? String(r.photo_media_id) : null,
      certificateMediaId: r.certificate_media_id ? String(r.certificate_media_id) : null,
      landingSiteCode: r.landing_site_code ? String(r.landing_site_code) : null,
      version: Number(r.version),
      createdAt: new Date(r.created_at as string),
      updatedAt: new Date(r.updated_at as string),
    }));
  }

  public async transitionFishLot(
    input: TransitionFishLotInput,
  ): Promise<{ lot: FishLotEntity; event: TraceabilityEventEntity } | null> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const lockRes = await client.query(
        'SELECT * FROM fish_lots WHERE lot_code = $1 FOR UPDATE',
        [input.lotCode],
      );
      if (!lockRes.rows[0]) {
        await client.query('ROLLBACK');
        return null;
      }
      const existing = lockRes.rows[0] as Record<string, unknown>;
      if (
        String(existing.current_status) !== input.expectedStatus ||
        Number(existing.version) !== input.expectedVersion
      ) {
        await client.query('ROLLBACK');
        throw Errors.conflict(
          'LOT_TRANSITION_CONFLICT',
          'Transition concurrente détectée sur ce lot. Rechargez son état actuel.',
        );
      }
      const updRes = await client.query(
        `UPDATE fish_lots
         SET current_status = $2,
             landing_site_code = COALESCE($3, landing_site_code),
             certificate_media_id = COALESCE($4, certificate_media_id),
             version = version + 1,
             updated_at = NOW()
         WHERE id = $1
         RETURNING *`,
        [
          existing.id,
          input.toStatus,
          input.landingSiteCode ?? null,
          input.certificateMediaId ?? null,
        ],
      );
      const r = updRes.rows[0] as Record<string, unknown>;
      const posSql =
        input.latitude !== null && input.longitude !== null
          ? 'ST_SetSRID(ST_MakePoint($9, $8), 4326)::geography'
          : 'NULL';
      const evRes = await client.query(
        `INSERT INTO traceability_events
           (lot_id, lot_code, from_status, to_status, actor_id, actor_role, location_label, position, notes, occurred_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, ${posSql}, $10, NOW())
         RETURNING *, ST_Y(position::geometry) AS lat, ST_X(position::geometry) AS lon`,
        [
          r.id,
          r.lot_code,
          existing.current_status,
          input.toStatus,
          input.actorId,
          input.actorRole,
          input.locationLabel,
          input.latitude,
          input.longitude,
          input.notes,
        ],
      );
      const evRow = evRes.rows[0] as Record<string, unknown>;
      await client.query('COMMIT');
      return {
        lot: {
          id: String(r.id),
          lotCode: String(r.lot_code),
          vesselId: String(r.vessel_id),
          ownerId: String(r.owner_id),
          speciesCode: String(r.species_code),
          weightKg: Number(r.weight_kg),
          preservationMode: r.preservation_mode as PreservationMode,
          captureLat: Number(r.capture_lat),
          captureLon: Number(r.capture_lon),
          captureZoneLabel: String(r.capture_zone_label),
          capturedAt: new Date(r.captured_at as string),
          currentStatus: r.current_status as LotStatus,
          coldChainStatus: r.cold_chain_status as ColdChainStatus,
          photoMediaId: r.photo_media_id ? String(r.photo_media_id) : null,
          certificateMediaId: r.certificate_media_id ? String(r.certificate_media_id) : null,
          landingSiteCode: r.landing_site_code ? String(r.landing_site_code) : null,
          version: Number(r.version),
          createdAt: new Date(r.created_at as string),
          updatedAt: new Date(r.updated_at as string),
        },
        event: {
          id: String(evRow.id),
          lotId: String(evRow.lot_id),
          lotCode: String(evRow.lot_code),
          fromStatus: evRow.from_status ? (evRow.from_status as LotStatus) : null,
          toStatus: evRow.to_status as LotStatus,
          actorId: String(evRow.actor_id),
          actorRole: evRow.actor_role as UserRole,
          locationLabel: String(evRow.location_label),
          latitude: evRow.lat !== null && evRow.lat !== undefined ? Number(evRow.lat) : null,
          longitude: evRow.lon !== null && evRow.lon !== undefined ? Number(evRow.lon) : null,
          notes: String(evRow.notes),
          occurredAt: new Date(evRow.occurred_at as string),
          createdAt: new Date(evRow.created_at as string),
        },
      };
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  public async listTraceabilityEventsByLotCode(lotCode: string): Promise<TraceabilityEventEntity[]> {
    const res = await this.pool.query(
      `SELECT *, ST_Y(position::geometry) AS lat, ST_X(position::geometry) AS lon
       FROM traceability_events WHERE lot_code = $1 ORDER BY occurred_at ASC`,
      [lotCode],
    );
    return (res.rows as Record<string, unknown>[]).map((r) => ({
      id: String(r.id),
      lotId: String(r.lot_id),
      lotCode: String(r.lot_code),
      fromStatus: r.from_status ? (r.from_status as LotStatus) : null,
      toStatus: r.to_status as LotStatus,
      actorId: String(r.actor_id),
      actorRole: r.actor_role as UserRole,
      locationLabel: String(r.location_label),
      latitude: r.lat !== null && r.lat !== undefined ? Number(r.lat) : null,
      longitude: r.lon !== null && r.lon !== undefined ? Number(r.lon) : null,
      notes: String(r.notes),
      occurredAt: new Date(r.occurred_at as string),
      createdAt: new Date(r.created_at as string),
    }));
  }

  public async insertColdChainReading(
    input: CreateColdChainReadingInput,
  ): Promise<ColdChainReadingEntity> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const res = await client.query(
        `INSERT INTO cold_chain_readings
           (lot_id, lot_code, device_id, recorded_by_user_id, source_type,
            temperature_c, threshold_c, is_breach, is_buffered, location_label, recorded_at, received_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
         RETURNING *`,
        [
          input.lotId,
          input.lotCode,
          input.deviceId,
          input.recordedByUserId,
          input.sourceType,
          input.temperatureC,
          input.thresholdC,
          input.isBreach,
          input.isBuffered,
          input.locationLabel,
          input.recordedAt.toISOString(),
          input.receivedAt.toISOString(),
        ],
      );
      if (input.isBreach) {
        await client.query(
          `UPDATE fish_lots SET cold_chain_status = 'BREACHED', updated_at = NOW()
           WHERE lot_code = $1 AND cold_chain_status <> 'BREACHED'`,
          [input.lotCode],
        );
      }
      await client.query('COMMIT');
      const r = res.rows[0] as Record<string, unknown>;
      return {
        id: String(r.id),
        lotId: String(r.lot_id),
        lotCode: String(r.lot_code),
        deviceId: r.device_id ? String(r.device_id) : null,
        recordedByUserId: r.recorded_by_user_id ? String(r.recorded_by_user_id) : null,
        sourceType: r.source_type as ColdChainSourceType,
        temperatureC: Number(r.temperature_c),
        thresholdC: Number(r.threshold_c),
        isBreach: Boolean(r.is_breach),
        isBuffered: Boolean(r.is_buffered),
        locationLabel: String(r.location_label),
        recordedAt: new Date(r.recorded_at as string),
        receivedAt: new Date(r.received_at as string),
        createdAt: new Date(r.created_at as string),
      };
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  public async listColdChainReadingsByLotCode(lotCode: string): Promise<ColdChainReadingEntity[]> {
    const res = await this.pool.query(
      'SELECT * FROM cold_chain_readings WHERE lot_code = $1 ORDER BY recorded_at ASC',
      [lotCode],
    );
    return (res.rows as Record<string, unknown>[]).map((r) => ({
      id: String(r.id),
      lotId: String(r.lot_id),
      lotCode: String(r.lot_code),
      deviceId: r.device_id ? String(r.device_id) : null,
      recordedByUserId: r.recorded_by_user_id ? String(r.recorded_by_user_id) : null,
      sourceType: r.source_type as ColdChainSourceType,
      temperatureC: Number(r.temperature_c),
      thresholdC: Number(r.threshold_c),
      isBreach: Boolean(r.is_breach),
      isBuffered: Boolean(r.is_buffered),
      locationLabel: String(r.location_label),
      recordedAt: new Date(r.recorded_at as string),
      receivedAt: new Date(r.received_at as string),
      createdAt: new Date(r.created_at as string),
    }));
  }

  public async createMarketPrice(input: CreateMarketPriceInput): Promise<MarketPriceEntity> {
    const res = await this.pool.query(
      `INSERT INTO market_prices
         (species_code, landing_site_code, price_fcfa_kg, volume_kg, demand_signal, observed_date, recorded_by)
       VALUES ($1, $2, $3, $4, $5, $6::date, $7)
       RETURNING *`,
      [
        input.speciesCode.toUpperCase(),
        input.landingSiteCode.toUpperCase(),
        input.priceFcfaKg,
        input.volumeKg,
        input.demandSignal,
        input.observedDate,
        input.recordedBy,
      ],
    );
    const r = res.rows[0] as Record<string, unknown>;
    return {
      id: String(r.id),
      speciesCode: String(r.species_code),
      landingSiteCode: String(r.landing_site_code),
      priceFcfaKg: Number(r.price_fcfa_kg),
      volumeKg: r.volume_kg === null || r.volume_kg === undefined ? null : Number(r.volume_kg),
      demandSignal:
        r.demand_signal === null || r.demand_signal === undefined ? null : Number(r.demand_signal),
      observedDate:
        r.observed_date instanceof Date
          ? r.observed_date.toISOString().slice(0, 10)
          : String(r.observed_date).slice(0, 10),
      recordedBy: String(r.recorded_by),
      createdAt: new Date(String(r.created_at)),
    };
  }

  public async listMarketPrices(filter: {
    speciesCode?: string;
    landingSiteCode?: string;
  }): Promise<MarketPriceEntity[]> {
    const conditions: string[] = [];
    const params: unknown[] = [];
    if (filter.speciesCode) {
      params.push(filter.speciesCode.toUpperCase());
      conditions.push(`species_code = $${params.length}`);
    }
    if (filter.landingSiteCode) {
      params.push(filter.landingSiteCode.toUpperCase());
      conditions.push(`landing_site_code = $${params.length}`);
    }
    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const res = await this.pool.query(
      `SELECT * FROM market_prices ${where} ORDER BY observed_date ASC, created_at ASC`,
      params,
    );
    return (res.rows as Record<string, unknown>[]).map((r) => ({
      id: String(r.id),
      speciesCode: String(r.species_code),
      landingSiteCode: String(r.landing_site_code),
      priceFcfaKg: Number(r.price_fcfa_kg),
      volumeKg: r.volume_kg === null || r.volume_kg === undefined ? null : Number(r.volume_kg),
      demandSignal:
        r.demand_signal === null || r.demand_signal === undefined ? null : Number(r.demand_signal),
      observedDate:
        r.observed_date instanceof Date
          ? r.observed_date.toISOString().slice(0, 10)
          : String(r.observed_date).slice(0, 10),
      recordedBy: String(r.recorded_by),
      createdAt: new Date(String(r.created_at)),
    }));
  }

  public async healthCheck(): Promise<{ database: 'ok' | 'error'; postgis: 'ok' | 'error' }> {
    try {
      await this.pool.query('SELECT 1');
      try {
        await this.pool.query('SELECT PostGIS_Version()');
        return { database: 'ok', postgis: 'ok' };
      } catch {
        return { database: 'ok', postgis: 'error' };
      }
    } catch {
      return { database: 'error', postgis: 'error' };
    }
  }

  public async close(): Promise<void> {
    await this.pool.end();
  }
}
