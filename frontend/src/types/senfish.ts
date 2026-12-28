export type UserRole =
  | 'VISITEUR'
  | 'PECHEUR'
  | 'INSPECTEUR_HALIEUTIQUE'
  | 'AUTORITE_MARITIME'
  | 'ADMIN';

export type ApiMode = 'live' | 'demo';

export type VesselType = 'PIROGUE' | 'CHALUTIER';

export type SosStatus =
  | 'OUVERTE'
  | 'ACQUITTEE'
  | 'SECOURS_EN_COURS'
  | 'RESOLUE'
  | 'FAUSSE_ALERTE';

export type IuuAlertType =
  | 'INTRUSION_AMP'
  | 'CHALUTIER_ZONE_6NM'
  | 'DARK_VESSEL'
  | 'GPS_SPOOFING'
  | 'LOITERING_TRANSBORDEMENT';

export type IuuStatus =
  | 'DETECTEE'
  | 'EN_ENQUETE'
  | 'CONFIRMEE_INFRACTION'
  | 'FAUSSE_ALERTE';

export type LotStatus =
  | 'CAPTURE'
  | 'DEBARQUE'
  | 'EN_TRANSPORT'
  | 'EN_CHAMBRE_FROIDE'
  | 'EN_VENTE'
  | 'NON_CONFORME';

export type PreservationMode = 'FRAIS' | 'SURGELE';

export type ColdChainStatus = 'CONFORME' | 'BREACHED';

export type SafetyAnomalyType =
  | 'DERIVE'
  | 'ARRET_BRUTAL'
  | 'HORS_AUTONOMIE'
  | 'SILENCE_BALISE'
  | 'HOULE_DANGEREUSE';

export interface UserProfile {
  id: string;
  email: string;
  full_name: string;
  phone?: string | null;
  role: UserRole;
  is_active: boolean;
}

export interface LandingSite {
  code: string;
  name: string;
  region: string;
  latitude: number;
  longitude: number;
}

export interface SpeciesInfo {
  code: string;
  common_name_fr: string;
  local_name_wolof: string;
  scientific_name: string;
  sst_min_c: number;
  sst_opt_c: number;
  sst_max_c: number;
  chl_opt_mg_m3: number;
  max_current_ms: number;
  depth_zone: string;
  base_price_fcfa: number;
}

export interface ProtectedZone {
  id: string;
  code: string;
  name: string;
  zone_type: 'AMP' | 'BAND_6NM';
  prohibited_vessel_types: VesselType[];
  description: string;
  coordinates: [number, number][]; // [lat, lon]
}

export interface Vessel {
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
  last_position?: {
    latitude: number;
    longitude: number;
    speed_knots: number;
    heading_deg: number;
    battery_pct?: number;
    recorded_at: string;
  };
  status_flag?: 'OK' | 'SOS' | 'IUU' | 'WARNING';
}

export interface SosAlert {
  id: string;
  vessel_id: string;
  vessel_name: string;
  vessel_registration: string;
  vessel_type: VesselType;
  trigger_source: 'IOT_HARDWARE' | 'MANUAL_APP';
  status: SosStatus;
  latitude: number | null;
  longitude: number | null;
  position_source: 'GPS_FIX' | 'LAST_KNOWN' | 'UNKNOWN';
  message: string;
  resolution_note?: string;
  created_at: string;
  updated_at: string;
}

export interface SafetyAnomaly {
  id: string;
  vessel_id: string;
  vessel_name: string;
  anomaly_type: SafetyAnomalyType;
  severity: 'WARNING' | 'CRITICAL';
  latitude: number;
  longitude: number;
  explanation: string;
  is_active: boolean;
  detected_at: string;
}

export interface IuuAlert {
  id: string;
  vessel_id: string;
  vessel_name: string;
  vessel_registration: string;
  vessel_type: VesselType;
  zone_name?: string;
  alert_type: IuuAlertType;
  severity: 'MEDIUM' | 'HIGH' | 'CRITICAL';
  suspicion_score: number;
  status: IuuStatus;
  latitude: number;
  longitude: number;
  evidence: Record<string, string | number>;
  investigation_note?: string;
  detected_at: string;
}

export interface TraceabilityEvent {
  id: string;
  lot_code: string;
  from_status: LotStatus | null;
  to_status: LotStatus;
  actor_role: string;
  location_label: string;
  notes: string;
  occurred_at: string;
}

export interface ColdChainReading {
  id: string;
  lot_code: string;
  source_type: 'IOT_HTTP' | 'IOT_MQTT' | 'MANUAL_INSPECTOR';
  temperature_c: number;
  threshold_c: number;
  is_breach: boolean;
  is_buffered: boolean;
  location_label: string;
  recorded_at: string;
}

export interface FishLot {
  id: string;
  lot_code: string;
  vessel_id: string;
  vessel_name: string;
  species_code: string;
  species_name: string;
  weight_kg: number;
  preservation_mode: PreservationMode;
  capture_lat: number;
  capture_lon: number;
  capture_zone_label: string;
  captured_at: string;
  current_status: LotStatus;
  cold_chain_status: ColdChainStatus;
  landing_site_code: string;
  has_photo: boolean;
  has_sanitary_certificate: boolean;
  outside_amp_verified: boolean;
  events: TraceabilityEvent[];
  cold_chain_readings: ColdChainReading[];
}

export interface HsiZoneForecast {
  zone_id: string;
  zone_name: string;
  region: string;
  species_code: string;
  hsi_score: number;
  latitude: number;
  longitude: number;
  sst_c: number;
  chlorophyll_mg_m3: number;
  current_speed_ms: number;
  wave_height_m: number;
  sea_safety_status: 'FAVORABLE' | 'VIGILANCE' | 'DANGEREUSE';
  in_protected_amp: boolean;
  data_source: 'live' | 'cache' | 'fallback';
  observed_at: string;
}

export interface MarketPriceComparison {
  species_code: string;
  landing_site_code: string;
  landing_site_name: string;
  region: string;
  price_fcfa_kg: number;
  national_avg_fcfa: number;
  delta_fcfa: number;
  delta_pct: number;
  demand_index: number;
  is_recommended: boolean;
}

export interface MarketForecastPoint {
  date: string;
  label: string;
  predicted_price_fcfa: number;
  confidence_lower_fcfa: number;
  confidence_upper_fcfa: number;
  demand_index: number;
}

export interface IotDevice {
  id: string;
  device_id: string;
  vessel_id: string | null;
  vessel_name: string;
  device_type: 'GPS_AIS' | 'COLD_CHAIN_PROBE' | 'SOS_BEACON';
  label: string;
  status: 'ACTIVE' | 'REVOKED';
  last_seen_at: string | null;
  created_at: string;
}

export interface ConfigThreshold {
  key: string;
  value_numeric: number;
  unit: string;
  min_allowed: number;
  max_allowed: number;
  description: string;
}

export interface AuditLogEntry {
  id: string;
  actor_role: string;
  action: string;
  entity_type: string;
  entity_id: string;
  http_method: string;
  http_path: string;
  status_code: number;
  created_at: string;
}

export interface LiveEventNotification {
  id: string;
  type: 'sos.created' | 'iuu.detected' | 'coldchain.breach' | 'telemetry.update' | 'safety.anomaly';
  severity: 'info' | 'warning' | 'danger' | 'success';
  title: string;
  message: string;
  timestamp: string;
}

export type AppView =
  | 'map'
  | 'sos-iuu'
  | 'traceability'
  | 'public-qr'
  | 'fishing-market'
  | 'auth-admin';
