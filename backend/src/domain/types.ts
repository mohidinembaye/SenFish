export const USER_ROLES = [
  'ADMIN',
  'AUTORITE_MARITIME',
  'PECHEUR',
  'INSPECTEUR_HALIEUTIQUE',
] as const;

export type UserRole = (typeof USER_ROLES)[number];

export type ActorRole = UserRole | 'OPERATEUR_IOT' | 'VISITEUR' | 'SYSTEM';

export const PRIVILEGED_ROLES: ReadonlySet<string> = new Set([
  'ADMIN',
  'AUTORITE_MARITIME',
  'INSPECTEUR_HALIEUTIQUE',
  'OPERATEUR_IOT',
]);

export const VESSEL_TYPES = ['PIROGUE', 'CHALUTIER'] as const;
export type VesselType = (typeof VESSEL_TYPES)[number];

export const DEVICE_TYPES = ['GPS_AIS_BEACON', 'COLD_CHAIN_PROBE'] as const;
export type DeviceType = (typeof DEVICE_TYPES)[number];

export type DeviceStatus = 'ACTIVE' | 'REVOKED';
export type SourceTransport = 'HTTP' | 'MQTT';

export interface UserEntity {
  id: string;
  email: string;
  fullName: string;
  phone: string | null;
  role: UserRole;
  passwordHash: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface UserPublicDto {
  id: string;
  email: string;
  full_name: string;
  phone: string | null;
  role: UserRole;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface LandingSiteEntity {
  code: string;
  name: string;
  region: string;
  latitude: number;
  longitude: number;
  isActive: boolean;
}

export interface VesselEntity {
  id: string;
  ownerId: string;
  registrationNumber: string;
  name: string;
  vesselType: VesselType;
  homePortCode: string;
  lengthM: number;
  crewCapacity: number;
  maxRangeNm: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface VesselDto {
  id: string;
  owner_id: string;
  registration_number: string;
  name: string;
  vessel_type: VesselType;
  home_port_code: string;
  length_m: number;
  crew_capacity: number;
  max_range_nm: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface IotDeviceEntity {
  id: string;
  deviceId: string;
  ownerId: string;
  vesselId: string | null;
  deviceType: DeviceType;
  label: string;
  secretCiphertext: string;
  secretIv: string;
  secretAuthTag: string;
  deviceSecretHash: string;
  status: DeviceStatus;
  lastSeenAt: Date | null;
  revokedAt: Date | null;
  revokedBy: string | null;
  createdAt: Date;
}

export interface IotDeviceDto {
  id: string;
  device_id: string;
  owner_id: string;
  vessel_id: string | null;
  device_type: DeviceType;
  label: string;
  status: DeviceStatus;
  last_seen_at: string | null;
  revoked_at: string | null;
  created_at: string;
}

export interface TelemetryPositionEntity {
  id: string;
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
  createdAt: Date;
}

export interface TelemetryPositionDto {
  id: string;
  device_id: string;
  vessel_id: string;
  latitude: number;
  longitude: number;
  speed_knots: number;
  heading_deg: number;
  battery_pct: number | null;
  recorded_at: string;
  received_at: string;
  is_buffered: boolean;
  source_transport: SourceTransport;
  created_at: string;
}

export interface AuditLogEntity {
  id: string;
  actorId: string | null;
  actorRole: ActorRole;
  action: string;
  entityType: string;
  entityId: string;
  httpMethod: string | null;
  httpPath: string | null;
  statusCode: number | null;
  ipAddress: string | null;
  metadata: Record<string, unknown>;
  createdAt: Date;
}

export interface AuditLogDto {
  id: string;
  actor_id: string | null;
  actor_role: ActorRole;
  action: string;
  entity_type: string;
  entity_id: string;
  http_method: string | null;
  http_path: string | null;
  status_code: number | null;
  ip_address: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface AuthenticatedUser {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  isActive: boolean;
}

export function toUserPublicDto(user: UserEntity): UserPublicDto {
  return {
    id: user.id,
    email: user.email,
    full_name: user.fullName,
    phone: user.phone,
    role: user.role,
    is_active: user.isActive,
    created_at: user.createdAt.toISOString(),
    updated_at: user.updatedAt.toISOString(),
  };
}

export function toVesselDto(vessel: VesselEntity): VesselDto {
  return {
    id: vessel.id,
    owner_id: vessel.ownerId,
    registration_number: vessel.registrationNumber,
    name: vessel.name,
    vessel_type: vessel.vesselType,
    home_port_code: vessel.homePortCode,
    length_m: vessel.lengthM,
    crew_capacity: vessel.crewCapacity,
    max_range_nm: vessel.maxRangeNm,
    is_active: vessel.isActive,
    created_at: vessel.createdAt.toISOString(),
    updated_at: vessel.updatedAt.toISOString(),
  };
}

export function toIotDeviceDto(device: IotDeviceEntity): IotDeviceDto {
  return {
    id: device.id,
    device_id: device.deviceId,
    owner_id: device.ownerId,
    vessel_id: device.vesselId,
    device_type: device.deviceType,
    label: device.label,
    status: device.status,
    last_seen_at: device.lastSeenAt ? device.lastSeenAt.toISOString() : null,
    revoked_at: device.revokedAt ? device.revokedAt.toISOString() : null,
    created_at: device.createdAt.toISOString(),
  };
}

export function toTelemetryDto(pos: TelemetryPositionEntity): TelemetryPositionDto {
  return {
    id: pos.id,
    device_id: pos.deviceId,
    vessel_id: pos.vesselId,
    latitude: pos.latitude,
    longitude: pos.longitude,
    speed_knots: pos.speedKnots,
    heading_deg: pos.headingDeg,
    battery_pct: pos.batteryPct,
    recorded_at: pos.recordedAt.toISOString(),
    received_at: pos.receivedAt.toISOString(),
    is_buffered: pos.isBuffered,
    source_transport: pos.sourceTransport,
    created_at: pos.createdAt.toISOString(),
  };
}

export function toAuditLogDto(entry: AuditLogEntity): AuditLogDto {
  return {
    id: entry.id,
    actor_id: entry.actorId,
    actor_role: entry.actorRole,
    action: entry.action,
    entity_type: entry.entityType,
    entity_id: entry.entityId,
    http_method: entry.httpMethod,
    http_path: entry.httpPath,
    status_code: entry.statusCode,
    ip_address: entry.ipAddress,
    metadata: entry.metadata,
    created_at: entry.createdAt.toISOString(),
  };
}
