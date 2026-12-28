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

// -----------------------------------------------------------------------------
// Lot 2 — Zones protégées, Sécurité Maritime, SOS & Pêche INN
// -----------------------------------------------------------------------------

import type { GeoJsonMultiPolygon } from './geo.js';

export type ProtectedZoneType = 'AMP' | 'BAND_6NM';

export interface ProtectedZoneEntity {
  id: string;
  code: string;
  name: string;
  zoneType: ProtectedZoneType;
  geometry: GeoJsonMultiPolygon;
  prohibitedVesselTypes: VesselType[];
  description: string;
  isActive: boolean;
  createdBy: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface ProtectedZoneDto {
  id: string;
  code: string;
  name: string;
  zone_type: ProtectedZoneType;
  geometry: GeoJsonMultiPolygon;
  prohibited_vessel_types: VesselType[];
  description: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export function toProtectedZoneDto(z: ProtectedZoneEntity): ProtectedZoneDto {
  return {
    id: z.id,
    code: z.code,
    name: z.name,
    zone_type: z.zoneType,
    geometry: z.geometry,
    prohibited_vessel_types: z.prohibitedVesselTypes,
    description: z.description,
    is_active: z.isActive,
    created_at: z.createdAt.toISOString(),
    updated_at: z.updatedAt.toISOString(),
  };
}

export const SAFETY_ANOMALY_TYPES = [
  'DERIVE',
  'ARRET_BRUTAL',
  'HORS_AUTONOMIE',
  'SILENCE_BALISE',
  'HOULE_DANGEREUSE',
] as const;
export type SafetyAnomalyType = (typeof SAFETY_ANOMALY_TYPES)[number];
export type SafetySeverity = 'WARNING' | 'CRITICAL';

export interface SafetyAnomalyEntity {
  id: string;
  vesselId: string;
  ownerId: string;
  anomalyType: SafetyAnomalyType;
  severity: SafetySeverity;
  latitude: number | null;
  longitude: number | null;
  metrics: Record<string, unknown>;
  explanation: string;
  isActive: boolean;
  detectedAt: Date;
  resolvedAt: Date | null;
}

export interface SafetyAnomalyDto {
  id: string;
  vessel_id: string;
  anomaly_type: SafetyAnomalyType;
  severity: SafetySeverity;
  latitude: number | null;
  longitude: number | null;
  metrics: Record<string, unknown>;
  explanation: string;
  is_active: boolean;
  detected_at: string;
  resolved_at: string | null;
}

export function toSafetyAnomalyDto(a: SafetyAnomalyEntity): SafetyAnomalyDto {
  return {
    id: a.id,
    vessel_id: a.vesselId,
    anomaly_type: a.anomalyType,
    severity: a.severity,
    latitude: a.latitude,
    longitude: a.longitude,
    metrics: a.metrics,
    explanation: a.explanation,
    is_active: a.isActive,
    detected_at: a.detectedAt.toISOString(),
    resolved_at: a.resolvedAt ? a.resolvedAt.toISOString() : null,
  };
}

export const SOS_STATUSES = [
  'OUVERTE',
  'ACQUITTEE',
  'SECOURS_EN_COURS',
  'RESOLUE',
  'FAUSSE_ALERTE',
] as const;
export type SosStatus = (typeof SOS_STATUSES)[number];
export type SosTriggerSource = 'MANUAL_APP' | 'IOT_HARDWARE' | 'AUTO_ANOMALY';
export type SosPositionSource = 'DEVICE' | 'LAST_KNOWN' | 'UNKNOWN';

export const SOS_ALLOWED_TRANSITIONS: Record<SosStatus, readonly SosStatus[]> = {
  OUVERTE: ['ACQUITTEE', 'FAUSSE_ALERTE'],
  ACQUITTEE: ['SECOURS_EN_COURS', 'RESOLUE', 'FAUSSE_ALERTE'],
  SECOURS_EN_COURS: ['RESOLUE', 'FAUSSE_ALERTE'],
  RESOLUE: [],
  FAUSSE_ALERTE: [],
};

export interface SosTrajectoryPoint {
  latitude: number;
  longitude: number;
  speed_knots: number;
  heading_deg: number;
  recorded_at: string;
}

export interface SosVesselSnapshot {
  id: string;
  name: string;
  registration_number: string;
  vessel_type: VesselType;
  home_port_code: string;
  crew_capacity: number;
}

export interface SosAlertEntity {
  id: string;
  vesselId: string;
  ownerId: string;
  triggeredByUserId: string | null;
  triggeredByDeviceId: string | null;
  triggerSource: SosTriggerSource;
  status: SosStatus;
  latitude: number | null;
  longitude: number | null;
  positionSource: SosPositionSource;
  lastKnownAt: Date | null;
  recentTrajectory: SosTrajectoryPoint[];
  vesselSnapshot: SosVesselSnapshot;
  urgencyLevel: 'CRITICAL' | 'MAX_CRITICAL';
  message: string;
  resolutionNote: string | null;
  acknowledgedBy: string | null;
  acknowledgedAt: Date | null;
  resolvedBy: string | null;
  resolvedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface SosAlertDto {
  id: string;
  vessel_id: string;
  triggered_by_user_id: string | null;
  triggered_by_device_id: string | null;
  trigger_source: SosTriggerSource;
  status: SosStatus;
  latitude: number | null;
  longitude: number | null;
  position_source: SosPositionSource;
  last_known_at: string | null;
  recent_trajectory: SosTrajectoryPoint[];
  vessel_snapshot: SosVesselSnapshot;
  urgency_level: 'CRITICAL' | 'MAX_CRITICAL';
  message: string;
  resolution_note: string | null;
  acknowledged_by: string | null;
  acknowledged_at: string | null;
  resolved_by: string | null;
  resolved_at: string | null;
  created_at: string;
  updated_at: string;
}

export function toSosAlertDto(s: SosAlertEntity): SosAlertDto {
  return {
    id: s.id,
    vessel_id: s.vesselId,
    triggered_by_user_id: s.triggeredByUserId,
    triggered_by_device_id: s.triggeredByDeviceId,
    trigger_source: s.triggerSource,
    status: s.status,
    latitude: s.latitude,
    longitude: s.longitude,
    position_source: s.positionSource,
    last_known_at: s.lastKnownAt ? s.lastKnownAt.toISOString() : null,
    recent_trajectory: s.recentTrajectory,
    vessel_snapshot: s.vesselSnapshot,
    urgency_level: s.urgencyLevel,
    message: s.message,
    resolution_note: s.resolutionNote,
    acknowledged_by: s.acknowledgedBy,
    acknowledged_at: s.acknowledgedAt ? s.acknowledgedAt.toISOString() : null,
    resolved_by: s.resolvedBy,
    resolved_at: s.resolvedAt ? s.resolvedAt.toISOString() : null,
    created_at: s.createdAt.toISOString(),
    updated_at: s.updatedAt.toISOString(),
  };
}

export const IUU_ALERT_TYPES = [
  'INTRUSION_AMP',
  'CHALUTIER_ZONE_6NM',
  'DARK_VESSEL',
  'GPS_SPOOFING',
  'LOITERING_TRANSBORDEMENT',
] as const;
export type IuuAlertType = (typeof IUU_ALERT_TYPES)[number];
export type IuuSeverity = 'MEDIUM' | 'HIGH' | 'CRITICAL';

export const IUU_STATUSES = [
  'DETECTEE',
  'EN_ENQUETE',
  'CONFIRMEE_INFRACTION',
  'FAUSSE_ALERTE',
] as const;
export type IuuStatus = (typeof IUU_STATUSES)[number];

export const IUU_ALLOWED_TRANSITIONS: Record<IuuStatus, readonly IuuStatus[]> = {
  DETECTEE: ['EN_ENQUETE'],
  EN_ENQUETE: ['CONFIRMEE_INFRACTION', 'FAUSSE_ALERTE'],
  CONFIRMEE_INFRACTION: [],
  FAUSSE_ALERTE: [],
};

export interface IuuAlertEntity {
  id: string;
  vesselId: string;
  zoneId: string | null;
  alertType: IuuAlertType;
  severity: IuuSeverity;
  suspicionScore: number;
  status: IuuStatus;
  latitude: number | null;
  longitude: number | null;
  evidence: Record<string, unknown>;
  investigationNote: string | null;
  investigatedBy: string | null;
  detectedAt: Date;
  closedAt: Date | null;
  updatedAt: Date;
}

export interface IuuAlertDto {
  id: string;
  vessel_id: string;
  zone_id: string | null;
  alert_type: IuuAlertType;
  severity: IuuSeverity;
  suspicion_score: number;
  status: IuuStatus;
  latitude: number | null;
  longitude: number | null;
  evidence: Record<string, unknown>;
  investigation_note: string | null;
  investigated_by: string | null;
  detected_at: string;
  closed_at: string | null;
  updated_at: string;
}

export function toIuuAlertDto(a: IuuAlertEntity): IuuAlertDto {
  return {
    id: a.id,
    vessel_id: a.vesselId,
    zone_id: a.zoneId,
    alert_type: a.alertType,
    severity: a.severity,
    suspicion_score: a.suspicionScore,
    status: a.status,
    latitude: a.latitude,
    longitude: a.longitude,
    evidence: a.evidence,
    investigation_note: a.investigationNote,
    investigated_by: a.investigatedBy,
    detected_at: a.detectedAt.toISOString(),
    closed_at: a.closedAt ? a.closedAt.toISOString() : null,
    updated_at: a.updatedAt.toISOString(),
  };
}

export interface ThresholdConfig {
  cold_chain_fresh_max_c: number;
  cold_chain_frozen_max_c: number;
  wave_caution_m: number;
  wave_danger_m: number;
  beacon_silence_safety_min: number;
  dark_vessel_silence_min: number;
  drift_max_knots: number;
  drift_min_duration_min: number;
  sudden_stop_drop_pct: number;
  sudden_stop_min_min: number;
  spoofing_max_knots: number;
  loitering_max_knots: number;
  loitering_min_duration_min: number;
  loitering_max_distance_m: number;
}

export const DEFAULT_THRESHOLDS: ThresholdConfig = {
  cold_chain_fresh_max_c: 4.0,
  cold_chain_frozen_max_c: -18.0,
  wave_caution_m: 2.0,
  wave_danger_m: 2.5,
  beacon_silence_safety_min: 30,
  dark_vessel_silence_min: 45,
  drift_max_knots: 1.5,
  drift_min_duration_min: 20,
  sudden_stop_drop_pct: 80,
  sudden_stop_min_min: 15,
  spoofing_max_knots: 45,
  loitering_max_knots: 2.0,
  loitering_min_duration_min: 30,
  loitering_max_distance_m: 500,
};

// -----------------------------------------------------------------------------
// Lot 3 — Médias MinIO, Traçabilité halieutique, Chaîne du froid & QR Public
// -----------------------------------------------------------------------------

export const MEDIA_BUCKETS = ['captures', 'certificats', 'satellites'] as const;
export type MediaBucket = (typeof MEDIA_BUCKETS)[number];

export const MEDIA_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
] as const;
export type MediaMimeType = (typeof MEDIA_MIME_TYPES)[number];

export interface MediaAssetEntity {
  id: string;
  bucket: MediaBucket;
  objectKey: string;
  mimeType: MediaMimeType;
  sizeBytes: number;
  sha256Hex: string;
  uploadedBy: string;
  createdAt: Date;
}

export interface MediaAssetDto {
  id: string;
  bucket: MediaBucket;
  object_key: string;
  mime_type: MediaMimeType;
  size_bytes: number;
  sha256_hex: string;
  uploaded_by: string;
  created_at: string;
}

export function toMediaAssetDto(m: MediaAssetEntity): MediaAssetDto {
  return {
    id: m.id,
    bucket: m.bucket,
    object_key: m.objectKey,
    mime_type: m.mimeType,
    size_bytes: m.sizeBytes,
    sha256_hex: m.sha256Hex,
    uploaded_by: m.uploadedBy,
    created_at: m.createdAt.toISOString(),
  };
}

export interface SpeciesEntity {
  code: string;
  commonNameFr: string;
  localNameWolof: string;
  scientificName: string;
  sstMinC: number;
  sstOptC: number;
  sstMaxC: number;
  chlOptMgM3: number;
  maxCurrentMs: number;
  depthZone: 'COTIER' | 'PLATEAU' | 'PELAGIQUE_LARGE';
  basePriceFcfa: number;
}

export const PRESERVATION_MODES = ['FRAIS', 'SURGELE'] as const;
export type PreservationMode = (typeof PRESERVATION_MODES)[number];

export const LOT_STATUSES = [
  'CAPTURE',
  'DEBARQUE',
  'EN_TRANSPORT',
  'EN_CHAMBRE_FROIDE',
  'EN_VENTE',
  'NON_CONFORME',
] as const;
export type LotStatus = (typeof LOT_STATUSES)[number];

export type ColdChainStatus = 'CONFORME' | 'BREACHED';

export const LOT_ALLOWED_TRANSITIONS: Record<LotStatus, readonly LotStatus[]> = {
  CAPTURE: ['DEBARQUE', 'NON_CONFORME'],
  DEBARQUE: ['EN_TRANSPORT', 'NON_CONFORME'],
  EN_TRANSPORT: ['EN_CHAMBRE_FROIDE', 'NON_CONFORME'],
  EN_CHAMBRE_FROIDE: ['EN_VENTE', 'NON_CONFORME'],
  EN_VENTE: ['NON_CONFORME'],
  NON_CONFORME: [],
};

export interface FishLotEntity {
  id: string;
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
  currentStatus: LotStatus;
  coldChainStatus: ColdChainStatus;
  photoMediaId: string | null;
  certificateMediaId: string | null;
  landingSiteCode: string | null;
  version: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface FishLotDto {
  id: string;
  lot_code: string;
  vessel_id: string;
  owner_id: string;
  species_code: string;
  weight_kg: number;
  preservation_mode: PreservationMode;
  capture_lat: number;
  capture_lon: number;
  capture_zone_label: string;
  captured_at: string;
  current_status: LotStatus;
  cold_chain_status: ColdChainStatus;
  photo_media_id: string | null;
  certificate_media_id: string | null;
  landing_site_code: string | null;
  version: number;
  created_at: string;
  updated_at: string;
}

export function toFishLotDto(l: FishLotEntity): FishLotDto {
  return {
    id: l.id,
    lot_code: l.lotCode,
    vessel_id: l.vesselId,
    owner_id: l.ownerId,
    species_code: l.speciesCode,
    weight_kg: l.weightKg,
    preservation_mode: l.preservationMode,
    capture_lat: l.captureLat,
    capture_lon: l.captureLon,
    capture_zone_label: l.captureZoneLabel,
    captured_at: l.capturedAt.toISOString(),
    current_status: l.currentStatus,
    cold_chain_status: l.coldChainStatus,
    photo_media_id: l.photoMediaId,
    certificate_media_id: l.certificateMediaId,
    landing_site_code: l.landingSiteCode,
    version: l.version,
    created_at: l.createdAt.toISOString(),
    updated_at: l.updatedAt.toISOString(),
  };
}

export interface TraceabilityEventEntity {
  id: string;
  lotId: string;
  lotCode: string;
  fromStatus: LotStatus | null;
  toStatus: LotStatus;
  actorId: string;
  actorRole: UserRole;
  locationLabel: string;
  latitude: number | null;
  longitude: number | null;
  notes: string;
  occurredAt: Date;
  createdAt: Date;
}

export interface TraceabilityEventDto {
  id: string;
  lot_id: string;
  lot_code: string;
  from_status: LotStatus | null;
  to_status: LotStatus;
  actor_id: string;
  actor_role: UserRole;
  location_label: string;
  latitude: number | null;
  longitude: number | null;
  notes: string;
  occurred_at: string;
  created_at: string;
}

export function toTraceabilityEventDto(e: TraceabilityEventEntity): TraceabilityEventDto {
  return {
    id: e.id,
    lot_id: e.lotId,
    lot_code: e.lotCode,
    from_status: e.fromStatus,
    to_status: e.toStatus,
    actor_id: e.actorId,
    actor_role: e.actorRole,
    location_label: e.locationLabel,
    latitude: e.latitude,
    longitude: e.longitude,
    notes: e.notes,
    occurred_at: e.occurredAt.toISOString(),
    created_at: e.createdAt.toISOString(),
  };
}

export type ColdChainSourceType = 'IOT_HTTP' | 'IOT_MQTT' | 'MANUAL_INSPECTOR';

export interface ColdChainReadingEntity {
  id: string;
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
  createdAt: Date;
}

export interface ColdChainReadingDto {
  id: string;
  lot_id: string;
  lot_code: string;
  device_id: string | null;
  recorded_by_user_id: string | null;
  source_type: ColdChainSourceType;
  temperature_c: number;
  threshold_c: number;
  is_breach: boolean;
  is_buffered: boolean;
  location_label: string;
  recorded_at: string;
  received_at: string;
  created_at: string;
}

export function toColdChainReadingDto(r: ColdChainReadingEntity): ColdChainReadingDto {
  return {
    id: r.id,
    lot_id: r.lotId,
    lot_code: r.lotCode,
    device_id: r.deviceId,
    recorded_by_user_id: r.recordedByUserId,
    source_type: r.sourceType,
    temperature_c: r.temperatureC,
    threshold_c: r.thresholdC,
    is_breach: r.isBreach,
    is_buffered: r.isBuffered,
    location_label: r.locationLabel,
    recorded_at: r.recordedAt.toISOString(),
    received_at: r.receivedAt.toISOString(),
    created_at: r.createdAt.toISOString(),
  };
}

export interface PublicTraceabilityDto {
  lot_code: string;
  species: {
    code: string;
    common_name_fr: string;
    local_name_wolof: string;
    scientific_name: string;
  };
  preservation_mode: PreservationMode;
  weight_kg: number;
  capture_zone_label: string;
  capture_coords: { latitude: number; longitude: number };
  captured_at: string;
  current_status: LotStatus;
  has_photo: boolean;
  photo_url: string | null;
  has_sanitary_certificate: boolean;
  cold_chain_summary: {
    status: ColdChainStatus;
    min_temp_c: number | null;
    max_temp_c: number | null;
    readings_count: number;
    breach_count: number;
  };
  timeline: Array<{
    status: LotStatus;
    location_label: string;
    notes: string;
    occurred_at: string;
  }>;
}

// -----------------------------------------------------------------------------
// Lot 4 — Référentiels DTO, Seuils dynamiques & Marché halieutique
// -----------------------------------------------------------------------------

export interface SpeciesDto {
  code: string;
  common_name_fr: string;
  local_name_wolof: string;
  scientific_name: string;
  sst_min_c: number;
  sst_opt_c: number;
  sst_max_c: number;
  chl_opt_mg_m3: number;
  max_current_ms: number;
  depth_zone: 'COTIER' | 'PLATEAU' | 'PELAGIQUE_LARGE';
  base_price_fcfa: number;
}

export function toSpeciesDto(s: SpeciesEntity): SpeciesDto {
  return {
    code: s.code,
    common_name_fr: s.commonNameFr,
    local_name_wolof: s.localNameWolof,
    scientific_name: s.scientificName,
    sst_min_c: s.sstMinC,
    sst_opt_c: s.sstOptC,
    sst_max_c: s.sstMaxC,
    chl_opt_mg_m3: s.chlOptMgM3,
    max_current_ms: s.maxCurrentMs,
    depth_zone: s.depthZone,
    base_price_fcfa: s.basePriceFcfa,
  };
}

export interface LandingSiteDto {
  code: string;
  name: string;
  region: string;
  latitude: number;
  longitude: number;
  is_active: boolean;
}

export function toLandingSiteDto(site: LandingSiteEntity): LandingSiteDto {
  return {
    code: site.code,
    name: site.name,
    region: site.region,
    latitude: site.latitude,
    longitude: site.longitude,
    is_active: site.isActive,
  };
}

export interface ThresholdMetaEntity {
  key: string;
  valueNumeric: number;
  unit: string;
  minAllowed: number;
  maxAllowed: number;
  description: string;
  updatedBy: string | null;
  updatedAt: Date;
}

export interface ThresholdMetaDto {
  key: string;
  value_numeric: number;
  value: number;
  unit: string;
  min_allowed: number;
  max_allowed: number;
  description: string;
  updated_by: string | null;
  updated_at: string;
}

export function toThresholdMetaDto(t: ThresholdMetaEntity): ThresholdMetaDto {
  return {
    key: t.key,
    value_numeric: t.valueNumeric,
    value: t.valueNumeric,
    unit: t.unit,
    min_allowed: t.minAllowed,
    max_allowed: t.maxAllowed,
    description: t.description,
    updated_by: t.updatedBy,
    updated_at: t.updatedAt.toISOString(),
  };
}

export const DEFAULT_THRESHOLD_DEFINITIONS: ReadonlyArray<
  Omit<ThresholdMetaEntity, 'updatedBy' | 'updatedAt'>
> = [
  { key: 'cold_chain_fresh_max_c', valueNumeric: 4.0, unit: 'C', minAllowed: 0.0, maxAllowed: 10.0, description: 'Température maximale conforme pour un lot FRAIS' },
  { key: 'cold_chain_frozen_max_c', valueNumeric: -18.0, unit: 'C', minAllowed: -30.0, maxAllowed: -10.0, description: 'Température maximale conforme pour un lot SURGELE' },
  { key: 'wave_caution_m', valueNumeric: 2.0, unit: 'm', minAllowed: 0.8, maxAllowed: 4.0, description: 'Seuil de vigilance houle marine' },
  { key: 'wave_danger_m', valueNumeric: 2.5, unit: 'm', minAllowed: 1.0, maxAllowed: 6.0, description: 'Seuil critique houle dangereuse (alerte sécurité mer)' },
  { key: 'beacon_silence_safety_min', valueNumeric: 30, unit: 'min', minAllowed: 5, maxAllowed: 240, description: 'Durée de silence balise en mer déclenchant SILENCE_BALISE' },
  { key: 'dark_vessel_silence_min', valueNumeric: 45, unit: 'min', minAllowed: 10, maxAllowed: 360, description: 'Durée de silence balise suspecte déclenchant DARK_VESSEL INN' },
  { key: 'drift_max_knots', valueNumeric: 1.5, unit: 'kt', minAllowed: 0.2, maxAllowed: 5.0, description: 'Vitesse maximale caractérisant une dérive en mer' },
  { key: 'drift_min_duration_min', valueNumeric: 20, unit: 'min', minAllowed: 5, maxAllowed: 180, description: 'Durée minimale de dérive avant alerte DERIVE' },
  { key: 'sudden_stop_drop_pct', valueNumeric: 80, unit: '%', minAllowed: 50, maxAllowed: 99, description: 'Chute de vitesse minimale (%) pour ARRET_BRUTAL' },
  { key: 'sudden_stop_min_min', valueNumeric: 15, unit: 'min', minAllowed: 5, maxAllowed: 120, description: 'Maintien minimal sous 1 kt au large pour ARRET_BRUTAL' },
  { key: 'spoofing_max_knots', valueNumeric: 45, unit: 'kt', minAllowed: 20, maxAllowed: 100, description: 'Vitesse géodésique physiquement impossible (GPS_SPOOFING)' },
  { key: 'loitering_max_knots', valueNumeric: 2.0, unit: 'kt', minAllowed: 0.2, maxAllowed: 5.0, description: 'Vitesse maximale de stationnement suspect' },
  { key: 'loitering_min_duration_min', valueNumeric: 30, unit: 'min', minAllowed: 5, maxAllowed: 240, description: 'Durée minimale de stationnement rapproché hors port' },
  { key: 'loitering_max_distance_m', valueNumeric: 500, unit: 'm', minAllowed: 50, maxAllowed: 3000, description: 'Distance inter-navires maximale pour transbordement suspect' },
  { key: 'artisanal_band_nm', valueNumeric: 6.0, unit: 'NM', minAllowed: 3.0, maxAllowed: 12.0, description: 'Largeur réglementaire de la bande côtière artisanale' },
];

export interface MarketPriceEntity {
  id: string;
  speciesCode: string;
  landingSiteCode: string;
  priceFcfaKg: number;
  volumeKg: number | null;
  demandSignal: number | null;
  observedDate: string; // YYYY-MM-DD
  recordedBy: string;
  createdAt: Date;
}

export interface MarketPriceDto {
  id: string;
  species_code: string;
  landing_site_code: string;
  price_fcfa_kg: number;
  volume_kg: number | null;
  demand_signal: number | null;
  observed_date: string;
  recorded_by: string;
  created_at: string;
}

export function toMarketPriceDto(p: MarketPriceEntity): MarketPriceDto {
  return {
    id: p.id,
    species_code: p.speciesCode,
    landing_site_code: p.landingSiteCode,
    price_fcfa_kg: p.priceFcfaKg,
    volume_kg: p.volumeKg,
    demand_signal: p.demandSignal,
    observed_date: p.observedDate,
    recorded_by: p.recordedBy,
    created_at: p.createdAt.toISOString(),
  };
}
