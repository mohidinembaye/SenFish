import crypto from 'node:crypto';
import {
  DEFAULT_THRESHOLDS,
  DEFAULT_THRESHOLD_DEFINITIONS,
  type AuditLogEntity,
  type ColdChainReadingEntity,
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
  type ProtectedZoneEntity,
  type SafetyAnomalyEntity,
  type SafetyAnomalyType,
  type SosAlertEntity,
  type SosStatus,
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

const DEFAULT_SPECIES_SEED: SpeciesEntity[] = [
  { code: 'SARDINELLE', commonNameFr: 'Sardinelle ronde', localNameWolof: 'Yaboy', scientificName: 'Sardinella aurita', sstMinC: 17.0, sstOptC: 21.0, sstMaxC: 26.0, chlOptMgM3: 2.5, maxCurrentMs: 0.8, depthZone: 'COTIER', basePriceFcfa: 800 },
  { code: 'THIOF', commonNameFr: 'Mérou blanc', localNameWolof: 'Thiof', scientificName: 'Epinephelus aeneus', sstMinC: 18.0, sstOptC: 22.5, sstMaxC: 27.5, chlOptMgM3: 1.4, maxCurrentMs: 0.6, depthZone: 'PLATEAU', basePriceFcfa: 5500 },
  { code: 'DORADE', commonNameFr: 'Dorade rose', localNameWolof: 'Pageot/Dorade', scientificName: 'Pagellus bellottii', sstMinC: 18.5, sstOptC: 23.0, sstMaxC: 28.0, chlOptMgM3: 1.6, maxCurrentMs: 0.65, depthZone: 'PLATEAU', basePriceFcfa: 3200 },
  { code: 'THON_ALBACORE', commonNameFr: 'Thon albacore', localNameWolof: 'Thon', scientificName: 'Thunnus albacares', sstMinC: 21.0, sstOptC: 25.5, sstMaxC: 29.5, chlOptMgM3: 0.9, maxCurrentMs: 1.2, depthZone: 'PELAGIQUE_LARGE', basePriceFcfa: 4200 },
  { code: 'POULPE', commonNameFr: 'Poulpe commun', localNameWolof: 'Yeur', scientificName: 'Octopus vulgaris', sstMinC: 17.5, sstOptC: 21.5, sstMaxC: 26.5, chlOptMgM3: 1.8, maxCurrentMs: 0.5, depthZone: 'COTIER', basePriceFcfa: 3800 },
  { code: 'CREVETTE', commonNameFr: 'Crevette côtière', localNameWolof: 'Sipa-sipa', scientificName: 'Penaeus notialis', sstMinC: 20.0, sstOptC: 24.5, sstMaxC: 29.0, chlOptMgM3: 2.1, maxCurrentMs: 0.45, depthZone: 'COTIER', basePriceFcfa: 6500 },
];

const DEFAULT_PROTECTED_ZONES_SEED: Array<Omit<ProtectedZoneEntity, 'id' | 'createdAt' | 'updatedAt'>> = [
  {
    code: 'AMP_SAINT_LOUIS',
    name: 'Aire Marine Protégée de Saint-Louis',
    zoneType: 'AMP',
    geometry: {
      type: 'MultiPolygon',
      coordinates: [[[[-16.62, 15.8], [-16.51, 15.8], [-16.51, 15.98], [-16.62, 15.98], [-16.62, 15.8]]]],
    },
    prohibitedVesselTypes: ['PIROGUE', 'CHALUTIER'],
    description: 'AMP côtière au large de la Langue de Barbarie (Saint-Louis)',
    isActive: true,
    createdBy: null,
  },
  {
    code: 'AMP_KAYAR',
    name: 'Aire Marine Protégée de Kayar',
    zoneType: 'AMP',
    geometry: {
      type: 'MultiPolygon',
      coordinates: [[[[-17.24, 14.88], [-17.13, 14.88], [-17.13, 15.0], [-17.24, 15.0], [-17.24, 14.88]]]],
    },
    prohibitedVesselTypes: ['PIROGUE', 'CHALUTIER'],
    description: 'AMP de la fosse de Kayar — zone de frai et nurserie',
    isActive: true,
    createdBy: null,
  },
  {
    code: 'AMP_JOAL_FADIOUTH',
    name: 'Aire Marine Protégée de Joal-Fadiouth',
    zoneType: 'AMP',
    geometry: {
      type: 'MultiPolygon',
      coordinates: [[[[-16.95, 14.08], [-16.82, 14.08], [-16.82, 14.22], [-16.95, 14.22], [-16.95, 14.08]]]],
    },
    prohibitedVesselTypes: ['PIROGUE', 'CHALUTIER'],
    description: 'AMP de Joal-Fadiouth — herbiers marins et mangroves',
    isActive: true,
    createdBy: null,
  },
  {
    code: 'AMP_BAMBOUNG',
    name: 'Aire Marine Protégée de Bamboung',
    zoneType: 'AMP',
    geometry: {
      type: 'MultiPolygon',
      coordinates: [[[[-16.62, 13.78], [-16.5, 13.78], [-16.5, 13.88], [-16.62, 13.88], [-16.62, 13.78]]]],
    },
    prohibitedVesselTypes: ['PIROGUE', 'CHALUTIER'],
    description: 'AMP communautaire du bolong de Bamboung (Sine-Saloum)',
    isActive: true,
    createdBy: null,
  },
  {
    code: 'AMP_ABENE',
    name: "Aire Marine Protégée d'Abéné",
    zoneType: 'AMP',
    geometry: {
      type: 'MultiPolygon',
      coordinates: [[[[-16.88, 12.96], [-16.74, 12.96], [-16.74, 13.08], [-16.88, 13.08], [-16.88, 12.96]]]],
    },
    prohibitedVesselTypes: ['PIROGUE', 'CHALUTIER'],
    description: "AMP d'Abéné en Basse-Casamance",
    isActive: true,
    createdBy: null,
  },
  {
    code: 'BANDE_6NM',
    name: 'Bande Côtière Artisanale des 6 Milles Nautiques',
    zoneType: 'BAND_6NM',
    geometry: {
      type: 'MultiPolygon',
      coordinates: [
        [
          [
            [-16.48, 16.05], [-16.58, 15.5], [-17.1, 14.92], [-17.46, 14.72], [-17.44, 14.65],
            [-17.08, 14.48], [-16.96, 14.4], [-16.83, 14.16], [-16.72, 13.7], [-16.74, 13.0],
            [-16.74, 12.35], [-16.85, 12.35], [-16.85, 13.0], [-16.83, 13.7], [-16.94, 14.16],
            [-17.07, 14.4], [-17.19, 14.48], [-17.55, 14.65], [-17.57, 14.72], [-17.21, 14.92],
            [-16.69, 15.5], [-16.59, 16.05], [-16.48, 16.05],
          ],
        ],
      ],
    },
    prohibitedVesselTypes: ['CHALUTIER'],
    description: 'Zone côtière réservée exclusivement à la pêche artisanale (interdite aux chalutiers industriels)',
    isActive: true,
    createdBy: null,
  },
];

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
  private readonly protectedZones = new Map<string, ProtectedZoneEntity>();
  private readonly safetyAnomalies = new Map<string, SafetyAnomalyEntity>();
  private readonly sosAlerts = new Map<string, SosAlertEntity>();
  private readonly iuuAlerts = new Map<string, IuuAlertEntity>();
  private readonly auditLogs: AuditLogEntity[] = [];
  private readonly thresholds: ThresholdConfig = { ...DEFAULT_THRESHOLDS };
  private readonly thresholdDefs = new Map<string, ThresholdMetaEntity>();
  private readonly marketPrices: MarketPriceEntity[] = [];
  private readonly species = new Map<string, SpeciesEntity>();
  private readonly mediaAssets = new Map<string, MediaAssetEntity>();
  private readonly fishLots = new Map<string, FishLotEntity>();
  private readonly traceabilityEvents: TraceabilityEventEntity[] = [];
  private readonly coldChainReadings: ColdChainReadingEntity[] = [];

  constructor() {
    for (const site of DEFAULT_LANDING_SITES) {
      this.landingSites.set(site.code, { ...site });
    }
    for (const sp of DEFAULT_SPECIES_SEED) {
      this.species.set(sp.code, { ...sp });
    }
    const now = new Date();
    for (const def of DEFAULT_THRESHOLD_DEFINITIONS) {
      this.thresholdDefs.set(def.key, {
        ...def,
        updatedBy: null,
        updatedAt: now,
      });
    }
    for (const z of DEFAULT_PROTECTED_ZONES_SEED) {
      const entity: ProtectedZoneEntity = {
        ...z,
        id: crypto.randomUUID(),
        createdAt: now,
        updatedAt: now,
      };
      this.protectedZones.set(entity.id, entity);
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

  public async listUsers(): Promise<UserEntity[]> {
    return Array.from(this.users.values())
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
      .map((u) => ({ ...u }));
  }

  public async countActiveAdmins(): Promise<number> {
    let count = 0;
    for (const u of this.users.values()) {
      if (u.role === 'ADMIN' && u.isActive) count++;
    }
    return count;
  }

  public async updateUserRole(id: string, role: UserRole): Promise<UserEntity | null> {
    const existing = this.users.get(id);
    if (!existing) return null;
    const updated: UserEntity = { ...existing, role, updatedAt: new Date() };
    this.users.set(id, updated);
    return { ...updated };
  }

  public async updateUserStatus(id: string, isActive: boolean): Promise<UserEntity | null> {
    const existing = this.users.get(id);
    if (!existing) return null;
    const updated: UserEntity = { ...existing, isActive, updatedAt: new Date() };
    this.users.set(id, updated);
    return { ...updated };
  }

  public async findLandingSiteByCode(code: string): Promise<LandingSiteEntity | null> {
    const site = this.landingSites.get(code.trim().toUpperCase());
    return site ? { ...site } : null;
  }

  public async listLandingSites(): Promise<LandingSiteEntity[]> {
    return Array.from(this.landingSites.values()).map((s) => ({ ...s }));
  }

  public async getThresholds(): Promise<ThresholdConfig> {
    const result: ThresholdConfig = { ...this.thresholds };
    for (const [key, meta] of this.thresholdDefs.entries()) {
      if (key in result) {
        (result as unknown as Record<string, number>)[key] = meta.valueNumeric;
      }
    }
    return result;
  }

  public async listThresholdDefinitions(): Promise<ThresholdMetaEntity[]> {
    return Array.from(this.thresholdDefs.values())
      .sort((a, b) => a.key.localeCompare(b.key))
      .map((t) => ({ ...t }));
  }

  public async getThresholdDefinition(key: string): Promise<ThresholdMetaEntity | null> {
    const def = this.thresholdDefs.get(key);
    return def ? { ...def } : null;
  }

  public async updateThreshold(
    key: string,
    valueNumeric: number,
    updatedBy: string,
  ): Promise<ThresholdMetaEntity | null> {
    const existing = this.thresholdDefs.get(key);
    if (!existing) return null;
    const updated: ThresholdMetaEntity = {
      ...existing,
      valueNumeric,
      updatedBy,
      updatedAt: new Date(),
    };
    this.thresholdDefs.set(key, updated);
    if (key in this.thresholds) {
      (this.thresholds as unknown as Record<string, number>)[key] = valueNumeric;
    }
    return { ...updated };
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

  public async listLatestTelemetryByVessel(): Promise<
    Array<{ vesselId: string; position: TelemetryPositionEntity }>
  > {
    const latest = new Map<string, TelemetryPositionEntity>();
    for (const t of this.telemetry) {
      const prev = latest.get(t.vesselId);
      if (!prev || t.recordedAt.getTime() > prev.recordedAt.getTime()) {
        latest.set(t.vesselId, t);
      }
    }
    return Array.from(latest.entries()).map(([vesselId, position]) => ({
      vesselId,
      position: { ...position },
    }));
  }

  // Protected Zones
  public async listProtectedZones(activeOnly = false): Promise<ProtectedZoneEntity[]> {
    return Array.from(this.protectedZones.values())
      .filter((z) => !activeOnly || z.isActive)
      .map((z) => ({ ...z }));
  }

  public async findProtectedZoneById(id: string): Promise<ProtectedZoneEntity | null> {
    const z = this.protectedZones.get(id);
    return z ? { ...z } : null;
  }

  public async findProtectedZoneByCode(code: string): Promise<ProtectedZoneEntity | null> {
    const upper = code.trim().toUpperCase();
    for (const z of this.protectedZones.values()) {
      if (z.code.toUpperCase() === upper) return { ...z };
    }
    return null;
  }

  public async createProtectedZone(input: CreateProtectedZoneInput): Promise<ProtectedZoneEntity> {
    const existing = await this.findProtectedZoneByCode(input.code);
    if (existing) {
      throw Errors.conflict('ZONE_CODE_EXISTS', 'Une zone protégée existe déjà avec ce code.');
    }
    const now = new Date();
    const entity: ProtectedZoneEntity = {
      id: crypto.randomUUID(),
      code: input.code.trim().toUpperCase(),
      name: input.name.trim(),
      zoneType: input.zoneType,
      geometry: input.geometry,
      prohibitedVesselTypes: [...input.prohibitedVesselTypes],
      description: input.description,
      isActive: true,
      createdBy: input.createdBy,
      createdAt: now,
      updatedAt: now,
    };
    this.protectedZones.set(entity.id, entity);
    return { ...entity };
  }

  public async updateProtectedZone(
    id: string,
    input: UpdateProtectedZoneInput,
  ): Promise<ProtectedZoneEntity | null> {
    const existing = this.protectedZones.get(id);
    if (!existing) return null;
    const updated: ProtectedZoneEntity = {
      ...existing,
      name: input.name ?? existing.name,
      geometry: input.geometry ?? existing.geometry,
      prohibitedVesselTypes: input.prohibitedVesselTypes
        ? [...input.prohibitedVesselTypes]
        : existing.prohibitedVesselTypes,
      description: input.description ?? existing.description,
      isActive: input.isActive ?? existing.isActive,
      updatedAt: new Date(),
    };
    this.protectedZones.set(id, updated);
    return { ...updated };
  }

  // Safety Anomalies
  public async createSafetyAnomaly(input: CreateSafetyAnomalyInput): Promise<SafetyAnomalyEntity> {
    const entity: SafetyAnomalyEntity = {
      id: crypto.randomUUID(),
      vesselId: input.vesselId,
      ownerId: input.ownerId,
      anomalyType: input.anomalyType,
      severity: input.severity,
      latitude: input.latitude,
      longitude: input.longitude,
      metrics: { ...input.metrics },
      explanation: input.explanation,
      isActive: true,
      detectedAt: new Date(input.detectedAt.getTime()),
      resolvedAt: null,
    };
    this.safetyAnomalies.set(entity.id, entity);
    return { ...entity };
  }

  public async findActiveSafetyAnomaly(
    vesselId: string,
    anomalyType: SafetyAnomalyType,
  ): Promise<SafetyAnomalyEntity | null> {
    for (const a of this.safetyAnomalies.values()) {
      if (a.vesselId === vesselId && a.anomalyType === anomalyType && a.isActive) {
        return { ...a };
      }
    }
    return null;
  }

  public async listSafetyAnomalies(filter: {
    ownerId?: string;
    vesselId?: string;
    anomalyType?: SafetyAnomalyType;
    activeOnly?: boolean;
  }): Promise<SafetyAnomalyEntity[]> {
    return Array.from(this.safetyAnomalies.values())
      .filter((a) => {
        if (filter.ownerId && a.ownerId !== filter.ownerId) return false;
        if (filter.vesselId && a.vesselId !== filter.vesselId) return false;
        if (filter.anomalyType && a.anomalyType !== filter.anomalyType) return false;
        if (filter.activeOnly && !a.isActive) return false;
        return true;
      })
      .sort((a, b) => b.detectedAt.getTime() - a.detectedAt.getTime())
      .map((a) => ({ ...a }));
  }

  // SOS Alerts
  public async createSosAlert(input: CreateSosAlertInput): Promise<SosAlertEntity> {
    const now = new Date();
    const entity: SosAlertEntity = {
      id: crypto.randomUUID(),
      vesselId: input.vesselId,
      ownerId: input.ownerId,
      triggeredByUserId: input.triggeredByUserId,
      triggeredByDeviceId: input.triggeredByDeviceId,
      triggerSource: input.triggerSource,
      status: 'OUVERTE',
      latitude: input.latitude,
      longitude: input.longitude,
      positionSource: input.positionSource,
      lastKnownAt: input.lastKnownAt ? new Date(input.lastKnownAt.getTime()) : null,
      recentTrajectory: [...input.recentTrajectory],
      vesselSnapshot: { ...input.vesselSnapshot },
      urgencyLevel: input.urgencyLevel,
      message: input.message,
      resolutionNote: null,
      acknowledgedBy: null,
      acknowledgedAt: null,
      resolvedBy: null,
      resolvedAt: null,
      createdAt: now,
      updatedAt: now,
    };
    this.sosAlerts.set(entity.id, entity);
    return { ...entity };
  }

  public async findSosAlertById(id: string): Promise<SosAlertEntity | null> {
    const s = this.sosAlerts.get(id);
    return s ? { ...s } : null;
  }

  public async listSosAlerts(filter: {
    ownerId?: string;
    vesselId?: string;
    status?: SosStatus;
  }): Promise<SosAlertEntity[]> {
    return Array.from(this.sosAlerts.values())
      .filter((s) => {
        if (filter.ownerId && s.ownerId !== filter.ownerId) return false;
        if (filter.vesselId && s.vesselId !== filter.vesselId) return false;
        if (filter.status && s.status !== filter.status) return false;
        return true;
      })
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .map((s) => ({ ...s }));
  }

  public async updateSosAlert(
    id: string,
    input: UpdateSosAlertInput,
  ): Promise<SosAlertEntity | null> {
    const existing = this.sosAlerts.get(id);
    if (!existing) return null;
    const updated: SosAlertEntity = {
      ...existing,
      status: input.status,
      resolutionNote:
        input.resolutionNote !== undefined ? input.resolutionNote : existing.resolutionNote,
      acknowledgedBy:
        input.acknowledgedBy !== undefined ? input.acknowledgedBy : existing.acknowledgedBy,
      acknowledgedAt:
        input.acknowledgedAt !== undefined ? input.acknowledgedAt : existing.acknowledgedAt,
      resolvedBy: input.resolvedBy !== undefined ? input.resolvedBy : existing.resolvedBy,
      resolvedAt: input.resolvedAt !== undefined ? input.resolvedAt : existing.resolvedAt,
      updatedAt: new Date(),
    };
    this.sosAlerts.set(id, updated);
    return { ...updated };
  }

  // IUU Alerts
  public async createIuuAlert(input: CreateIuuAlertInput): Promise<IuuAlertEntity> {
    const now = new Date();
    const entity: IuuAlertEntity = {
      id: crypto.randomUUID(),
      vesselId: input.vesselId,
      zoneId: input.zoneId,
      alertType: input.alertType,
      severity: input.severity,
      suspicionScore: input.suspicionScore,
      status: 'DETECTEE',
      latitude: input.latitude,
      longitude: input.longitude,
      evidence: { ...input.evidence },
      investigationNote: null,
      investigatedBy: null,
      detectedAt: new Date(input.detectedAt.getTime()),
      closedAt: null,
      updatedAt: now,
    };
    this.iuuAlerts.set(entity.id, entity);
    return { ...entity };
  }

  public async findActiveIuuAlert(
    vesselId: string,
    alertType: IuuAlertType,
  ): Promise<IuuAlertEntity | null> {
    for (const a of this.iuuAlerts.values()) {
      if (
        a.vesselId === vesselId &&
        a.alertType === alertType &&
        (a.status === 'DETECTEE' || a.status === 'EN_ENQUETE')
      ) {
        return { ...a };
      }
    }
    return null;
  }

  public async findIuuAlertById(id: string): Promise<IuuAlertEntity | null> {
    const a = this.iuuAlerts.get(id);
    return a ? { ...a } : null;
  }

  public async listIuuAlerts(filter: {
    status?: IuuStatus;
    alertType?: IuuAlertType;
    vesselId?: string;
  }): Promise<IuuAlertEntity[]> {
    return Array.from(this.iuuAlerts.values())
      .filter((a) => {
        if (filter.status && a.status !== filter.status) return false;
        if (filter.alertType && a.alertType !== filter.alertType) return false;
        if (filter.vesselId && a.vesselId !== filter.vesselId) return false;
        return true;
      })
      .sort((a, b) => b.detectedAt.getTime() - a.detectedAt.getTime())
      .map((a) => ({ ...a }));
  }

  public async updateIuuAlert(
    id: string,
    input: UpdateIuuAlertInput,
  ): Promise<IuuAlertEntity | null> {
    const existing = this.iuuAlerts.get(id);
    if (!existing) return null;
    const updated: IuuAlertEntity = {
      ...existing,
      status: input.status,
      investigationNote:
        input.investigationNote !== undefined
          ? input.investigationNote
          : existing.investigationNote,
      investigatedBy:
        input.investigatedBy !== undefined ? input.investigatedBy : existing.investigatedBy,
      closedAt: input.closedAt !== undefined ? input.closedAt : existing.closedAt,
      updatedAt: new Date(),
    };
    this.iuuAlerts.set(id, updated);
    return { ...updated };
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

  // Lot 3 — Species Reference, Media Assets, Lots, Traceability & Cold Chain
  public async findSpeciesByCode(code: string): Promise<SpeciesEntity | null> {
    const sp = this.species.get(code.trim().toUpperCase());
    return sp ? { ...sp } : null;
  }

  public async listSpecies(): Promise<SpeciesEntity[]> {
    return Array.from(this.species.values()).map((s) => ({ ...s }));
  }

  public async createMediaAsset(input: CreateMediaAssetInput): Promise<MediaAssetEntity> {
    const entity: MediaAssetEntity = {
      id: crypto.randomUUID(),
      bucket: input.bucket,
      objectKey: input.objectKey,
      mimeType: input.mimeType,
      sizeBytes: input.sizeBytes,
      sha256Hex: input.sha256Hex,
      uploadedBy: input.uploadedBy,
      createdAt: new Date(),
    };
    this.mediaAssets.set(entity.id, entity);
    return { ...entity };
  }

  public async findMediaAssetById(id: string): Promise<MediaAssetEntity | null> {
    const m = this.mediaAssets.get(id);
    return m ? { ...m } : null;
  }

  public async createFishLot(
    input: CreateFishLotInput,
  ): Promise<{ lot: FishLotEntity; event: TraceabilityEventEntity }> {
    if (this.fishLots.has(input.lotCode)) {
      throw Errors.conflict('LOT_CODE_EXISTS', 'Un lot existe déjà avec ce code.');
    }
    const now = new Date();
    const lot: FishLotEntity = {
      id: crypto.randomUUID(),
      lotCode: input.lotCode,
      vesselId: input.vesselId,
      ownerId: input.ownerId,
      speciesCode: input.speciesCode,
      weightKg: input.weightKg,
      preservationMode: input.preservationMode,
      captureLat: input.captureLat,
      captureLon: input.captureLon,
      captureZoneLabel: input.captureZoneLabel,
      capturedAt: input.capturedAt,
      currentStatus: 'CAPTURE',
      coldChainStatus: 'CONFORME',
      photoMediaId: input.photoMediaId,
      certificateMediaId: null,
      landingSiteCode: null,
      version: 1,
      createdAt: now,
      updatedAt: now,
    };
    const event: TraceabilityEventEntity = {
      id: crypto.randomUUID(),
      lotId: lot.id,
      lotCode: lot.lotCode,
      fromStatus: null,
      toStatus: 'CAPTURE',
      actorId: input.actorId,
      actorRole: input.actorRole,
      locationLabel: input.captureZoneLabel,
      latitude: input.captureLat,
      longitude: input.captureLon,
      notes: 'Déclaration initiale de capture',
      occurredAt: input.capturedAt,
      createdAt: now,
    };
    this.fishLots.set(lot.lotCode, lot);
    this.traceabilityEvents.push(Object.freeze({ ...event }));
    return { lot: { ...lot }, event: { ...event } };
  }

  public async findFishLotByCode(lotCode: string): Promise<FishLotEntity | null> {
    const l = this.fishLots.get(lotCode);
    return l ? { ...l } : null;
  }

  public async listFishLots(filter: {
    ownerId?: string;
    status?: LotStatus;
    coldChainStatus?: ColdChainStatus;
    speciesCode?: string;
    vesselId?: string;
  }): Promise<FishLotEntity[]> {
    return Array.from(this.fishLots.values())
      .filter((l) => {
        if (filter.ownerId && l.ownerId !== filter.ownerId) return false;
        if (filter.status && l.currentStatus !== filter.status) return false;
        if (filter.coldChainStatus && l.coldChainStatus !== filter.coldChainStatus) return false;
        if (filter.speciesCode && l.speciesCode !== filter.speciesCode) return false;
        if (filter.vesselId && l.vesselId !== filter.vesselId) return false;
        return true;
      })
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .map((l) => ({ ...l }));
  }

  public async transitionFishLot(
    input: TransitionFishLotInput,
  ): Promise<{ lot: FishLotEntity; event: TraceabilityEventEntity } | null> {
    const existing = this.fishLots.get(input.lotCode);
    if (!existing) return null;
    // Verrou optimiste synchrone (miroir de SELECT ... FOR UPDATE)
    if (
      existing.currentStatus !== input.expectedStatus ||
      existing.version !== input.expectedVersion
    ) {
      throw Errors.conflict(
        'LOT_TRANSITION_CONFLICT',
        'Transition concurrente détectée sur ce lot. Rechargez son état actuel.',
      );
    }
    const now = new Date();
    const updated: FishLotEntity = {
      ...existing,
      currentStatus: input.toStatus,
      landingSiteCode:
        input.landingSiteCode !== undefined ? input.landingSiteCode : existing.landingSiteCode,
      certificateMediaId:
        input.certificateMediaId !== undefined
          ? input.certificateMediaId
          : existing.certificateMediaId,
      version: existing.version + 1,
      updatedAt: now,
    };
    const event: TraceabilityEventEntity = {
      id: crypto.randomUUID(),
      lotId: updated.id,
      lotCode: updated.lotCode,
      fromStatus: existing.currentStatus,
      toStatus: input.toStatus,
      actorId: input.actorId,
      actorRole: input.actorRole,
      locationLabel: input.locationLabel,
      latitude: input.latitude,
      longitude: input.longitude,
      notes: input.notes,
      occurredAt: now,
      createdAt: now,
    };
    this.fishLots.set(updated.lotCode, updated);
    this.traceabilityEvents.push(Object.freeze({ ...event }));
    return { lot: { ...updated }, event: { ...event } };
  }

  public async listTraceabilityEventsByLotCode(lotCode: string): Promise<TraceabilityEventEntity[]> {
    return this.traceabilityEvents
      .filter((e) => e.lotCode === lotCode)
      .sort((a, b) => a.occurredAt.getTime() - b.occurredAt.getTime())
      .map((e) => ({ ...e }));
  }

  public async insertColdChainReading(
    input: CreateColdChainReadingInput,
  ): Promise<ColdChainReadingEntity> {
    const entity: ColdChainReadingEntity = {
      id: crypto.randomUUID(),
      lotId: input.lotId,
      lotCode: input.lotCode,
      deviceId: input.deviceId,
      recordedByUserId: input.recordedByUserId,
      sourceType: input.sourceType,
      temperatureC: input.temperatureC,
      thresholdC: input.thresholdC,
      isBreach: input.isBreach,
      isBuffered: input.isBuffered,
      locationLabel: input.locationLabel,
      recordedAt: input.recordedAt,
      receivedAt: input.receivedAt,
      createdAt: new Date(),
    };
    this.coldChainReadings.push(Object.freeze({ ...entity }));
    if (input.isBreach) {
      const lot = this.fishLots.get(input.lotCode);
      if (lot && lot.coldChainStatus !== 'BREACHED') {
        this.fishLots.set(input.lotCode, {
          ...lot,
          coldChainStatus: 'BREACHED',
          updatedAt: new Date(),
        });
      }
    }
    return { ...entity };
  }

  public async listColdChainReadingsByLotCode(lotCode: string): Promise<ColdChainReadingEntity[]> {
    return this.coldChainReadings
      .filter((r) => r.lotCode === lotCode)
      .sort((a, b) => a.recordedAt.getTime() - b.recordedAt.getTime())
      .map((r) => ({ ...r }));
  }

  // Lot 4 — Market prices
  public async createMarketPrice(input: CreateMarketPriceInput): Promise<MarketPriceEntity> {
    const entity: MarketPriceEntity = {
      id: crypto.randomUUID(),
      speciesCode: input.speciesCode.toUpperCase(),
      landingSiteCode: input.landingSiteCode.toUpperCase(),
      priceFcfaKg: input.priceFcfaKg,
      volumeKg: input.volumeKg,
      demandSignal: input.demandSignal,
      observedDate: input.observedDate,
      recordedBy: input.recordedBy,
      createdAt: new Date(),
    };
    this.marketPrices.push(entity);
    return { ...entity };
  }

  public async listMarketPrices(filter: {
    speciesCode?: string;
    landingSiteCode?: string;
  }): Promise<MarketPriceEntity[]> {
    const sp = filter.speciesCode?.toUpperCase();
    const site = filter.landingSiteCode?.toUpperCase();
    return this.marketPrices
      .filter((p) => {
        if (sp && p.speciesCode !== sp) return false;
        if (site && p.landingSiteCode !== site) return false;
        return true;
      })
      .sort((a, b) => {
        const cmp = a.observedDate.localeCompare(b.observedDate);
        if (cmp !== 0) return cmp;
        return a.createdAt.getTime() - b.createdAt.getTime();
      })
      .map((p) => ({ ...p }));
  }

  public async healthCheck(): Promise<{ database: 'ok' | 'error'; postgis: 'ok' | 'error' }> {
    return { database: 'ok', postgis: 'ok' };
  }

  public async close(): Promise<void> {
    // Rien à libérer en mémoire.
  }
}
