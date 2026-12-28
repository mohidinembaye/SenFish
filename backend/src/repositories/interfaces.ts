import type {
  ActorRole,
  AuditLogEntity,
  DeviceStatus,
  DeviceType,
  IotDeviceEntity,
  LandingSiteEntity,
  SourceTransport,
  TelemetryPositionEntity,
  UserEntity,
  UserRole,
  VesselEntity,
  VesselType,
} from '../domain/types.js';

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

export interface IRepositoryRegistry {
  // Users
  createUser(input: CreateUserInput): Promise<UserEntity>;
  findUserByEmail(email: string): Promise<UserEntity | null>;
  findUserById(id: string): Promise<UserEntity | null>;

  // Reference
  findLandingSiteByCode(code: string): Promise<LandingSiteEntity | null>;
  listLandingSites(): Promise<LandingSiteEntity[]>;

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

  // Audit logs (append-only)
  insertAuditLog(input: CreateAuditLogInput): Promise<AuditLogEntity>;
  listAuditLogs(filter: AuditLogFilter): Promise<AuditLogEntity[]>;

  // Health & Lifecycle
  healthCheck(): Promise<{ database: 'ok' | 'error'; postgis: 'ok' | 'error' }>;
  close(): Promise<void>;
}
