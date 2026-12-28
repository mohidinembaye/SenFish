import crypto from 'node:crypto';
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

const DEFAULT_LANDING_SITES: LandingSiteEntity[] = [
  { code: 'SOUMBEDIOUNE', name: 'Soumbédioune', region: 'Dakar', latitude: 14.6775, longitude: -17.4545, isActive: true },
  { code: 'HANN', name: 'Hann', region: 'Dakar', latitude: 14.721, longitude: -17.425, isActive: true },
  { code: 'KAYAR', name: 'Kayar', region: 'Thiès', latitude: 14.9189, longitude: -17.1197, isActive: true },
  { code: 'MBOUR', name: 'Mbour', region: 'Thiès', latitude: 14.4167, longitude: -16.9667, isActive: true },
  { code: 'JOAL_FADIOUTH', name: 'Joal-Fadiouth', region: 'Thiès', latitude: 14.1667, longitude: -16.8333, isActive: true },
  { code: 'SAINT_LOUIS', name: 'Saint-Louis', region: 'Saint-Louis', latitude: 16.0179, longitude: -16.4896, isActive: true },
  { code: 'KAFOUNTINE', name: 'Kafountine', region: 'Ziguinchor', latitude: 12.9333, longitude: -16.75, isActive: true },
];

export class MemoryRepositoryRegistry implements IRepositoryRegistry {
  private readonly users = new Map<string, UserEntity>();
  private readonly landingSites = new Map<string, LandingSiteEntity>();
  private readonly vessels = new Map<string, VesselEntity>();
  private readonly devices = new Map<string, IotDeviceEntity>();
  private readonly telemetry: TelemetryPositionEntity[] = [];
  private readonly auditLogs: AuditLogEntity[] = [];

  constructor() {
    for (const site of DEFAULT_LANDING_SITES) {
      this.landingSites.set(site.code, { ...site });
    }
  }

  public async createUser(input: CreateUserInput): Promise<UserEntity> {
    const normalizedEmail = input.email.trim().toLowerCase();
    for (const existing of this.users.values()) {
      if (existing.email === normalizedEmail) {
        throw Errors.conflict('EMAIL_ALREADY_EXISTS', 'Un compte existe déjà avec cet email.');
      }
    }
    const now = new Date();
    const user: UserEntity = {
      id: crypto.randomUUID(),
      email: normalizedEmail,
      fullName: input.fullName.trim(),
      phone: input.phone,
      role: input.role,
      passwordHash: input.passwordHash,
      isActive: input.isActive ?? true,
      createdAt: now,
      updatedAt: now,
    };
    this.users.set(user.id, user);
    return { ...user };
  }

  public async findUserByEmail(email: string): Promise<UserEntity | null> {
    const normalized = email.trim().toLowerCase();
    for (const user of this.users.values()) {
      if (user.email === normalized) {
        return { ...user };
      }
    }
    return null;
  }

  public async findUserById(id: string): Promise<UserEntity | null> {
    const user = this.users.get(id);
    return user ? { ...user } : null;
  }

  public async findLandingSiteByCode(code: string): Promise<LandingSiteEntity | null> {
    const site = this.landingSites.get(code.trim().toUpperCase());
    return site ? { ...site } : null;
  }

  public async listLandingSites(): Promise<LandingSiteEntity[]> {
    return Array.from(this.landingSites.values()).map((s) => ({ ...s }));
  }

  public async createVessel(input: CreateVesselInput): Promise<VesselEntity> {
    const reg = input.registrationNumber.trim().toUpperCase();
    for (const v of this.vessels.values()) {
      if (v.registrationNumber.toUpperCase() === reg) {
        throw Errors.conflict(
          'VESSEL_REGISTRATION_EXISTS',
          'Une embarcation avec cette immatriculation existe déjà.',
        );
      }
    }
    const now = new Date();
    const vessel: VesselEntity = {
      id: crypto.randomUUID(),
      ownerId: input.ownerId,
      registrationNumber: reg,
      name: input.name.trim(),
      vesselType: input.vesselType,
      homePortCode: input.homePortCode.trim().toUpperCase(),
      lengthM: input.lengthM,
      crewCapacity: input.crewCapacity,
      maxRangeNm: input.maxRangeNm,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    };
    this.vessels.set(vessel.id, vessel);
    return { ...vessel };
  }

  public async findVesselById(id: string): Promise<VesselEntity | null> {
    const vessel = this.vessels.get(id);
    return vessel ? { ...vessel } : null;
  }

  public async findVesselByRegistration(registrationNumber: string): Promise<VesselEntity | null> {
    const reg = registrationNumber.trim().toUpperCase();
    for (const vessel of this.vessels.values()) {
      if (vessel.registrationNumber.toUpperCase() === reg) {
        return { ...vessel };
      }
    }
    return null;
  }

  public async listVessels(filter: {
    ownerId?: string;
    vesselType?: VesselType;
    homePortCode?: string;
  }): Promise<VesselEntity[]> {
    return Array.from(this.vessels.values())
      .filter((v) => {
        if (filter.ownerId && v.ownerId !== filter.ownerId) return false;
        if (filter.vesselType && v.vesselType !== filter.vesselType) return false;
        if (filter.homePortCode && v.homePortCode !== filter.homePortCode.toUpperCase()) return false;
        return true;
      })
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .map((v) => ({ ...v }));
  }

  public async updateVessel(id: string, input: UpdateVesselInput): Promise<VesselEntity | null> {
    const existing = this.vessels.get(id);
    if (!existing) return null;
    const updated: VesselEntity = {
      ...existing,
      name: input.name !== undefined ? input.name.trim() : existing.name,
      homePortCode:
        input.homePortCode !== undefined
          ? input.homePortCode.trim().toUpperCase()
          : existing.homePortCode,
      crewCapacity: input.crewCapacity !== undefined ? input.crewCapacity : existing.crewCapacity,
      maxRangeNm: input.maxRangeNm !== undefined ? input.maxRangeNm : existing.maxRangeNm,
      isActive: input.isActive !== undefined ? input.isActive : existing.isActive,
      updatedAt: new Date(),
    };
    this.vessels.set(id, updated);
    return { ...updated };
  }

  public async createIotDevice(input: CreateIotDeviceInput): Promise<IotDeviceEntity> {
    for (const d of this.devices.values()) {
      if (d.deviceId === input.deviceId) {
        throw Errors.conflict('IOT_DEVICE_ID_EXISTS', 'Un équipement IoT avec ce device_id existe déjà.');
      }
    }
    const device: IotDeviceEntity = {
      id: crypto.randomUUID(),
      deviceId: input.deviceId,
      ownerId: input.ownerId,
      vesselId: input.vesselId,
      deviceType: input.deviceType,
      label: input.label.trim(),
      secretCiphertext: input.secretCiphertext,
      secretIv: input.secretIv,
      secretAuthTag: input.secretAuthTag,
      deviceSecretHash: input.deviceSecretHash,
      status: 'ACTIVE',
      lastSeenAt: null,
      revokedAt: null,
      revokedBy: null,
      createdAt: new Date(),
    };
    this.devices.set(device.id, device);
    return { ...device };
  }

  public async findIotDeviceById(id: string): Promise<IotDeviceEntity | null> {
    const byUuid = this.devices.get(id);
    if (byUuid) return { ...byUuid };
    for (const d of this.devices.values()) {
      if (d.deviceId === id) return { ...d };
    }
    return null;
  }

  public async findIotDeviceByDeviceId(deviceId: string): Promise<IotDeviceEntity | null> {
    for (const d of this.devices.values()) {
      if (d.deviceId === deviceId) return { ...d };
    }
    return null;
  }

  public async listIotDevices(filter: {
    ownerId?: string;
    vesselId?: string;
    status?: DeviceStatus;
  }): Promise<IotDeviceEntity[]> {
    return Array.from(this.devices.values())
      .filter((d) => {
        if (filter.ownerId && d.ownerId !== filter.ownerId) return false;
        if (filter.vesselId && d.vesselId !== filter.vesselId) return false;
        if (filter.status && d.status !== filter.status) return false;
        return true;
      })
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .map((d) => ({ ...d }));
  }

  public async revokeIotDevice(
    id: string,
    revokedBy: string,
    revokedAt: Date,
  ): Promise<IotDeviceEntity | null> {
    const device = (await this.findIotDeviceById(id));
    if (!device) return null;
    const stored = this.devices.get(device.id);
    if (!stored) return null;
    const updated: IotDeviceEntity = {
      ...stored,
      status: 'REVOKED',
      revokedAt,
      revokedBy,
    };
    this.devices.set(updated.id, updated);
    return { ...updated };
  }

  public async touchIotDeviceLastSeen(deviceId: string, seenAt: Date): Promise<void> {
    for (const [key, d] of this.devices.entries()) {
      if (d.deviceId === deviceId) {
        this.devices.set(key, { ...d, lastSeenAt: seenAt });
        return;
      }
    }
  }

  public async insertTelemetry(input: CreateTelemetryInput): Promise<TelemetryPositionEntity> {
    const entity: TelemetryPositionEntity = {
      id: crypto.randomUUID(),
      deviceId: input.deviceId,
      vesselId: input.vesselId,
      latitude: input.latitude,
      longitude: input.longitude,
      speedKnots: input.speedKnots,
      headingDeg: input.headingDeg,
      batteryPct: input.batteryPct,
      recordedAt: new Date(input.recordedAt.getTime()),
      receivedAt: new Date(input.receivedAt.getTime()),
      isBuffered: input.isBuffered,
      sourceTransport: input.sourceTransport,
      hmacTimestamp: input.hmacTimestamp,
      createdAt: new Date(),
    };
    // Append-only: copie gelée
    this.telemetry.push(Object.freeze({ ...entity }));
    return { ...entity };
  }

  public async listTelemetryByVessel(
    vesselId: string,
    filter: { from?: Date; to?: Date; limit: number },
  ): Promise<TelemetryPositionEntity[]> {
    return this.telemetry
      .filter((t) => {
        if (t.vesselId !== vesselId) return false;
        if (filter.from && t.recordedAt < filter.from) return false;
        if (filter.to && t.recordedAt > filter.to) return false;
        return true;
      })
      .sort((a, b) => b.recordedAt.getTime() - a.recordedAt.getTime())
      .slice(0, filter.limit)
      .map((t) => ({ ...t }));
  }

  public async insertAuditLog(input: CreateAuditLogInput): Promise<AuditLogEntity> {
    const entity: AuditLogEntity = {
      id: crypto.randomUUID(),
      actorId: input.actorId,
      actorRole: input.actorRole,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId,
      httpMethod: input.httpMethod,
      httpPath: input.httpPath,
      statusCode: input.statusCode,
      ipAddress: input.ipAddress,
      metadata: structuredClone(input.metadata ?? {}),
      createdAt: new Date(),
    };
    this.auditLogs.push(Object.freeze({ ...entity }));
    return { ...entity };
  }

  public async listAuditLogs(filter: AuditLogFilter): Promise<AuditLogEntity[]> {
    return this.auditLogs
      .filter((a) => {
        if (filter.actorId && a.actorId !== filter.actorId) return false;
        if (filter.action && a.action !== filter.action) return false;
        if (filter.entityType && a.entityType !== filter.entityType) return false;
        if (filter.from && a.createdAt < filter.from) return false;
        if (filter.to && a.createdAt > filter.to) return false;
        return true;
      })
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .slice(filter.offset, filter.offset + filter.limit)
      .map((a) => ({ ...a }));
  }

  public async healthCheck(): Promise<{ database: 'ok' | 'error'; postgis: 'ok' | 'error' }> {
    return { database: 'ok', postgis: 'ok' };
  }

  public async close(): Promise<void> {
    // Rien à libérer en mémoire.
  }
}
