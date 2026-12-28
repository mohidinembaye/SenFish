import type {
  ActorRole,
  AuditLogEntity,
  DeviceStatus,
  DeviceType,
  IotDeviceEntity,
  IuuAlertEntity,
  IuuAlertType,
  IuuSeverity,
  IuuStatus,
  LandingSiteEntity,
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
  TelemetryPositionEntity,
  ThresholdConfig,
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

export interface IRepositoryRegistry {
  // Users
  createUser(input: CreateUserInput): Promise<UserEntity>;
  findUserByEmail(email: string): Promise<UserEntity | null>;
  findUserById(id: string): Promise<UserEntity | null>;

  // Reference & Thresholds
  findLandingSiteByCode(code: string): Promise<LandingSiteEntity | null>;
  listLandingSites(): Promise<LandingSiteEntity[]>;
  getThresholds(): Promise<ThresholdConfig>;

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

  // Health & Lifecycle
  healthCheck(): Promise<{ database: 'ok' | 'error'; postgis: 'ok' | 'error' }>;
  close(): Promise<void>;
}
