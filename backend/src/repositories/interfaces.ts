import type {
  ActorRole,
  AuditLogEntity,
  ColdChainReadingEntity,
  ColdChainSourceType,
  ColdChainStatus,
  DeviceStatus,
  DeviceType,
  FishLotEntity,
  IotDeviceEntity,
  IuuAlertEntity,
  IuuAlertType,
  IuuSeverity,
  IuuStatus,
  LandingSiteEntity,
  LotStatus,
  MarketPriceEntity,
  MediaAssetEntity,
  MediaBucket,
  MediaMimeType,
  PreservationMode,
  ProtectedZoneEntity,
  ProtectedZoneType,
  SafetyAnomalyEntity,
  SafetyAnomalyType,
  SafetySeverity,
  SosAlertEntity,
  SosPositionSource,
  SosStatus,
  SosTrajectoryPoint,
  SosTriggerSource,
  SosVesselSnapshot,
  SourceTransport,
  SpeciesEntity,
  TelemetryPositionEntity,
  ThresholdConfig,
  ThresholdMetaEntity,
  TraceabilityEventEntity,
  UserEntity,
  UserRole,
  VesselEntity,
  VesselType,
} from '../domain/types.js';
import type { GeoJsonMultiPolygon } from '../domain/geo.js';

export interface CreateUserInput {
  email: string;
  fullName: string;
  phone: string | null;
  role: UserRole;
  passwordHash: string;
  isActive?: boolean;
}

export interface CreateVesselInput {
  ownerId: string;
  registrationNumber: string;
  name: string;
  vesselType: VesselType;
  homePortCode: string;
  lengthM: number;
  crewCapacity: number;
  maxRangeNm: number;
}

export interface UpdateVesselInput {
  name?: string;
  homePortCode?: string;
  crewCapacity?: number;
  maxRangeNm?: number;
  isActive?: boolean;
}

export interface CreateIotDeviceInput {
  deviceId: string;
  ownerId: string;
  vesselId: string | null;
  deviceType: DeviceType;
  label: string;
  secretCiphertext: string;
  secretIv: string;
  secretAuthTag: string;
  deviceSecretHash: string;
}

export interface CreateTelemetryInput {
  deviceId: string;
  vesselId: string;
  latitude: number;
  longitude: number;
  speedKnots: number;
  headingDeg: number;
  batteryPct: number | null;
  recordedAt: Date;
  receivedAt: Date;
  isBuffered: boolean;
  sourceTransport: SourceTransport;
  hmacTimestamp: number;
}

export interface CreateAuditLogInput {
  actorId: string | null;
  actorRole: ActorRole;
  action: string;
  entityType: string;
  entityId: string;
  httpMethod: string | null;
  httpPath: string | null;
  statusCode: number | null;
  ipAddress: string | null;
  metadata?: Record<string, unknown>;
}

export interface AuditLogFilter {
  actorId?: string;
  action?: string;
  entityType?: string;
  from?: Date;
  to?: Date;
  limit: number;
  offset: number;
}

export interface CreateProtectedZoneInput {
  code: string;
  name: string;
  zoneType: ProtectedZoneType;
  geometry: GeoJsonMultiPolygon;
  prohibitedVesselTypes: VesselType[];
  description: string;
  createdBy: string | null;
}

export interface UpdateProtectedZoneInput {
  name?: string;
  geometry?: GeoJsonMultiPolygon;
  prohibitedVesselTypes?: VesselType[];
  description?: string;
  isActive?: boolean;
}

export interface CreateSafetyAnomalyInput {
  vesselId: string;
  ownerId: string;
  anomalyType: SafetyAnomalyType;
  severity: SafetySeverity;
  latitude: number | null;
  longitude: number | null;
  metrics: Record<string, unknown>;
  explanation: string;
  detectedAt: Date;
}

export interface CreateSosAlertInput {
  vesselId: string;
  ownerId: string;
  triggeredByUserId: string | null;
  triggeredByDeviceId: string | null;
  triggerSource: SosTriggerSource;
  latitude: number | null;
  longitude: number | null;
  positionSource: SosPositionSource;
  lastKnownAt: Date | null;
  recentTrajectory: SosTrajectoryPoint[];
  vesselSnapshot: SosVesselSnapshot;
  urgencyLevel: 'CRITICAL' | 'MAX_CRITICAL';
  message: string;
}

export interface UpdateSosAlertInput {
  status: SosStatus;
  resolutionNote?: string | null;
  acknowledgedBy?: string | null;
  acknowledgedAt?: Date | null;
  resolvedBy?: string | null;
  resolvedAt?: Date | null;
}

export interface CreateIuuAlertInput {
  vesselId: string;
  zoneId: string | null;
  alertType: IuuAlertType;
  severity: IuuSeverity;
  suspicionScore: number;
  latitude: number | null;
  longitude: number | null;
  evidence: Record<string, unknown>;
  detectedAt: Date;
}

export interface UpdateIuuAlertInput {
  status: IuuStatus;
  investigationNote?: string | null;
  investigatedBy?: string | null;
  closedAt?: Date | null;
}

// Lot 3 inputs
export interface CreateMediaAssetInput {
  bucket: MediaBucket;
  objectKey: string;
  mimeType: MediaMimeType;
  sizeBytes: number;
  sha256Hex: string;
  uploadedBy: string;
}

export interface CreateFishLotInput {
  lotCode: string;
  vesselId: string;
  ownerId: string;
  speciesCode: string;
  weightKg: number;
  preservationMode: PreservationMode;
  captureLat: number;
  captureLon: number;
  captureZoneLabel: string;
  capturedAt: Date;
  photoMediaId: string | null;
  actorId: string;
  actorRole: UserRole;
}

export interface TransitionFishLotInput {
  lotCode: string;
  expectedStatus: LotStatus;
  expectedVersion: number;
  toStatus: LotStatus;
  actorId: string;
  actorRole: UserRole;
  locationLabel: string;
  latitude: number | null;
  longitude: number | null;
  notes: string;
  landingSiteCode?: string | null;
  certificateMediaId?: string | null;
}

export interface CreateColdChainReadingInput {
  lotId: string;
  lotCode: string;
  deviceId: string | null;
  recordedByUserId: string | null;
  sourceType: ColdChainSourceType;
  temperatureC: number;
  thresholdC: number;
  isBreach: boolean;
  isBuffered: boolean;
  locationLabel: string;
  recordedAt: Date;
  receivedAt: Date;
}

// Lot 4 inputs
export interface CreateMarketPriceInput {
  speciesCode: string;
  landingSiteCode: string;
  priceFcfaKg: number;
  volumeKg: number | null;
  demandSignal: number | null;
  observedDate: string;
  recordedBy: string;
}

export interface IRepositoryRegistry {
  // Users
  createUser(input: CreateUserInput): Promise<UserEntity>;
  findUserByEmail(email: string): Promise<UserEntity | null>;
  findUserById(id: string): Promise<UserEntity | null>;
  listUsers(): Promise<UserEntity[]>;
  countActiveAdmins(): Promise<number>;
  updateUserRole(id: string, role: UserRole): Promise<UserEntity | null>;
  updateUserStatus(id: string, isActive: boolean): Promise<UserEntity | null>;

  // Reference & Thresholds
  findLandingSiteByCode(code: string): Promise<LandingSiteEntity | null>;
  listLandingSites(): Promise<LandingSiteEntity[]>;
  getThresholds(): Promise<ThresholdConfig>;
  listThresholdDefinitions(): Promise<ThresholdMetaEntity[]>;
  getThresholdDefinition(key: string): Promise<ThresholdMetaEntity | null>;
  updateThreshold(
    key: string,
    valueNumeric: number,
    updatedBy: string,
  ): Promise<ThresholdMetaEntity | null>;

  // Vessels
  createVessel(input: CreateVesselInput): Promise<VesselEntity>;
  findVesselById(id: string): Promise<VesselEntity | null>;
  findVesselByRegistration(registrationNumber: string): Promise<VesselEntity | null>;
  listVessels(filter: { ownerId?: string; vesselType?: VesselType; homePortCode?: string }): Promise<VesselEntity[]>;
  updateVessel(id: string, input: UpdateVesselInput): Promise<VesselEntity | null>;

  // IoT Devices
  createIotDevice(input: CreateIotDeviceInput): Promise<IotDeviceEntity>;
  findIotDeviceById(id: string): Promise<IotDeviceEntity | null>;
  findIotDeviceByDeviceId(deviceId: string): Promise<IotDeviceEntity | null>;
  listIotDevices(filter: { ownerId?: string; vesselId?: string; status?: DeviceStatus }): Promise<IotDeviceEntity[]>;
  revokeIotDevice(id: string, revokedBy: string, revokedAt: Date): Promise<IotDeviceEntity | null>;
  touchIotDeviceLastSeen(deviceId: string, seenAt: Date): Promise<void>;

  // Telemetry (append-only)
  insertTelemetry(input: CreateTelemetryInput): Promise<TelemetryPositionEntity>;
  listTelemetryByVessel(
    vesselId: string,
    filter: { from?: Date; to?: Date; limit: number },
  ): Promise<TelemetryPositionEntity[]>;
  listLatestTelemetryByVessel(): Promise<Array<{ vesselId: string; position: TelemetryPositionEntity }>>;

  // Protected Zones (Lot 2)
  listProtectedZones(activeOnly?: boolean): Promise<ProtectedZoneEntity[]>;
  findProtectedZoneById(id: string): Promise<ProtectedZoneEntity | null>;
  findProtectedZoneByCode(code: string): Promise<ProtectedZoneEntity | null>;
  createProtectedZone(input: CreateProtectedZoneInput): Promise<ProtectedZoneEntity>;
  updateProtectedZone(id: string, input: UpdateProtectedZoneInput): Promise<ProtectedZoneEntity | null>;

  // Safety Anomalies (Lot 2)
  createSafetyAnomaly(input: CreateSafetyAnomalyInput): Promise<SafetyAnomalyEntity>;
  findActiveSafetyAnomaly(
    vesselId: string,
    anomalyType: SafetyAnomalyType,
  ): Promise<SafetyAnomalyEntity | null>;
  listSafetyAnomalies(filter: {
    ownerId?: string;
    vesselId?: string;
    anomalyType?: SafetyAnomalyType;
    activeOnly?: boolean;
  }): Promise<SafetyAnomalyEntity[]>;

  // SOS Alerts (Lot 2)
  createSosAlert(input: CreateSosAlertInput): Promise<SosAlertEntity>;
  findSosAlertById(id: string): Promise<SosAlertEntity | null>;
  listSosAlerts(filter: { ownerId?: string; vesselId?: string; status?: SosStatus }): Promise<SosAlertEntity[]>;
  updateSosAlert(id: string, input: UpdateSosAlertInput): Promise<SosAlertEntity | null>;

  // IUU Alerts (Lot 2)
  createIuuAlert(input: CreateIuuAlertInput): Promise<IuuAlertEntity>;
  findActiveIuuAlert(vesselId: string, alertType: IuuAlertType): Promise<IuuAlertEntity | null>;
  findIuuAlertById(id: string): Promise<IuuAlertEntity | null>;
  listIuuAlerts(filter: {
    status?: IuuStatus;
    alertType?: IuuAlertType;
    vesselId?: string;
  }): Promise<IuuAlertEntity[]>;
  updateIuuAlert(id: string, input: UpdateIuuAlertInput): Promise<IuuAlertEntity | null>;

  // Audit logs (append-only)
  insertAuditLog(input: CreateAuditLogInput): Promise<AuditLogEntity>;
  listAuditLogs(filter: AuditLogFilter): Promise<AuditLogEntity[]>;

  // Lot 3 — Species Reference, Media Assets, Lots, Traceability & Cold Chain
  findSpeciesByCode(code: string): Promise<SpeciesEntity | null>;
  listSpecies(): Promise<SpeciesEntity[]>;

  createMediaAsset(input: CreateMediaAssetInput): Promise<MediaAssetEntity>;
  findMediaAssetById(id: string): Promise<MediaAssetEntity | null>;

  createFishLot(
    input: CreateFishLotInput,
  ): Promise<{ lot: FishLotEntity; event: TraceabilityEventEntity }>;
  findFishLotByCode(lotCode: string): Promise<FishLotEntity | null>;
  listFishLots(filter: {
    ownerId?: string;
    status?: LotStatus;
    coldChainStatus?: ColdChainStatus;
    speciesCode?: string;
    vesselId?: string;
  }): Promise<FishLotEntity[]>;
  transitionFishLot(
    input: TransitionFishLotInput,
  ): Promise<{ lot: FishLotEntity; event: TraceabilityEventEntity } | null>;
  listTraceabilityEventsByLotCode(lotCode: string): Promise<TraceabilityEventEntity[]>;

  insertColdChainReading(input: CreateColdChainReadingInput): Promise<ColdChainReadingEntity>;
  listColdChainReadingsByLotCode(lotCode: string): Promise<ColdChainReadingEntity[]>;

  // Lot 4 — Market prices
  createMarketPrice(input: CreateMarketPriceInput): Promise<MarketPriceEntity>;
  listMarketPrices(filter: {
    speciesCode?: string;
    landingSiteCode?: string;
  }): Promise<MarketPriceEntity[]>;

  // Health & Lifecycle
  healthCheck(): Promise<{ database: 'ok' | 'error'; postgis: 'ok' | 'error' }>;
  close(): Promise<void>;
}
