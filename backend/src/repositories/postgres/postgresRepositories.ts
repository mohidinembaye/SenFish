import pg from 'pg';
import type {
  AuditLogEntity,
  DeviceStatus,
  IotDeviceEntity,
  LandingSiteEntity,
  TelemetryPositionEntity,
  UserEntity,
  VesselEntity,
  VesselType,
} from '../../domain/types.js';
import { Errors } from '../../domain/errors.js';
import type {
  AuditLogFilter,
  CreateAuditLogInput,
  CreateIotDeviceInput,
  CreateTelemetryInput,
  CreateUserInput,
  CreateVesselInput,
  IRepositoryRegistry,
  UpdateVesselInput,
} from '../interfaces.js';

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
