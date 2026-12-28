import type {
  IuuAlertType,
  IuuStatus,
  LotStatus,
  PreservationMode,
  SafetyAnomaly,
  SosStatus,
  UserRole,
  VesselType,
} from '../types/senfish';

export const ROLE_LABELS: Record<UserRole, string> = {
  ADMIN: 'Administrateur',
  AUTORITE_MARITIME: 'Autorité maritime',
  INSPECTEUR_HALIEUTIQUE: 'Inspecteur',
  PECHEUR: 'Pêcheur',
  VISITEUR: 'Visiteur',
};

export const VESSEL_TYPE_LABELS: Record<VesselType, string> = {
  PIROGUE: 'Pirogue',
  CHALUTIER: 'Chalutier',
};

export const VESSEL_STATUS_LABELS: Record<string, string> = {
  OK: 'En mer · Normal',
  WARNING: 'À surveiller',
  SOS: 'Détresse SOS',
  IUU: 'Alerte zone',
};

export const LOT_STATUS_LABELS: Record<LotStatus, string> = {
  CAPTURE: 'Capture',
  DEBARQUE: 'Débarqué',
  EN_TRANSPORT: 'En transport',
  EN_CHAMBRE_FROIDE: 'En chambre froide',
  EN_VENTE: 'En vente',
  NON_CONFORME: 'Non conforme',
};

export const PRESERVATION_LABELS: Record<PreservationMode, string> = {
  FRAIS: 'Frais',
  SURGELE: 'Surgelé',
};

export const COLD_CHAIN_LABELS: Record<string, string> = {
  CONFORME: 'Conforme',
  BREACHED: 'Rupture détectée',
};

export const SOS_STATUS_LABELS: Record<SosStatus, string> = {
  OUVERTE: 'Ouverte',
  ACQUITTEE: 'Prise en charge',
  SECOURS_EN_COURS: 'Secours en cours',
  RESOLUE: 'Résolue',
  FAUSSE_ALERTE: 'Fausse alerte',
};

export const IUU_STATUS_LABELS: Record<IuuStatus, string> = {
  DETECTEE: 'Détectée',
  EN_ENQUETE: 'En enquête',
  CONFIRMEE_INFRACTION: 'Infraction confirmée',
  FAUSSE_ALERTE: 'Classée sans suite',
};

export const IUU_TYPE_LABELS: Record<IuuAlertType, string> = {
  INTRUSION_AMP: 'Intrusion zone protégée',
  CHALUTIER_ZONE_6NM: 'Chalutier en bande côtière',
  DARK_VESSEL: 'Balise silencieuse',
  GPS_SPOOFING: 'Position anormale',
  LOITERING_TRANSBORDEMENT: 'Stationnement suspect',
};

export const DEVICE_TYPE_LABELS: Record<string, string> = {
  GPS_AIS: 'Suivi GPS',
  GPS_AIS_BEACON: 'Balise GPS / AIS',
  COLD_CHAIN_PROBE: 'Sonde de fraîcheur',
  SOS_BEACON: 'Balise de détresse',
};

export const ANOMALY_TYPE_LABELS: Record<SafetyAnomaly['anomaly_type'], string> = {
  DERIVE: 'Dérive inhabituelle',
  ARRET_BRUTAL: 'Arrêt soudain au large',
  HORS_AUTONOMIE: 'Sortie hors autonomie',
  SILENCE_BALISE: 'Signal perdu en mer',
  HOULE_DANGEREUSE: 'Mer agitée / Houle dangereuse',
};

export const SEA_SAFETY_LABELS: Record<string, string> = {
  SAFE: 'Favorable',
  CAUTION: 'Vigilance',
  DANGER: 'Déconseillée',
  FAVORABLE: 'Favorable',
  VIGILANCE: 'Vigilance',
  DANGEREUX: 'Déconseillée',
};
