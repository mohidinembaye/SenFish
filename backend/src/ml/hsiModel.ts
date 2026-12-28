import type { OceanConditions } from '../adapters/oceanAdapter.js';
import { pointInGeometry } from '../domain/geo.js';
import type { ProtectedZoneEntity, SpeciesEntity, ThresholdConfig } from '../domain/types.js';

export type SeaSafetyStatus = 'SAFE' | 'CAUTION' | 'DANGER';

export interface SpeciesConservationAdvisory {
  status: 'CRITIQUE' | 'SURVEILLANCE' | 'STABLE';
  min_size_cm: number;
  biological_rest_months: number[];
  warning_fr: string | null;
}

export const SENEGAL_CONSERVATION_ADVISORIES: Readonly<Record<string, SpeciesConservationAdvisory>> = {
  THIOF: {
    status: 'CRITIQUE',
    min_size_cm: 30,
    biological_rest_months: [7, 8, 9],
    warning_fr: 'Espèce emblématique fortement surexploitée : respecter impérativement la taille minimale (30 cm) et le repos biologique.',
  },
  POULPE: {
    status: 'SURVEILLANCE',
    min_size_cm: 22,
    biological_rest_months: [9, 10],
    warning_fr: 'Repos biologique saisonnier recommandé (sept.–oct.) pour préserver le recrutement.',
  },
  CREVETTE: {
    status: 'SURVEILLANCE',
    min_size_cm: 12,
    biological_rest_months: [8, 9],
    warning_fr: 'Éviter les zones de nurserie estuariennes et respecter les mailles réglementaires.',
  },
  SARDINELLE: {
    status: 'SURVEILLANCE',
    min_size_cm: 18,
    biological_rest_months: [],
    warning_fr: 'Privilégier la pêche artisanale sélective et éviter les juvéniles (< 18 cm).',
  },
  DORADE: {
    status: 'STABLE',
    min_size_cm: 20,
    biological_rest_months: [],
    warning_fr: null,
  },
  THON: {
    status: 'SURVEILLANCE',
    min_size_cm: 55,
    biological_rest_months: [],
    warning_fr: 'Respecter les recommandations régionales ICCAT sur les captures de juvéniles.',
  },
};

export interface FishingZoneCell {
  zone_code: string;
  name: string;
  region: string;
  latitude: number;
  longitude: number;
}

export const SENEGAL_FISHING_ZONES: ReadonlyArray<FishingZoneCell> = [
  { zone_code: 'GRANDE_COTE_OFFSHORE', name: 'Grande-Côte Large (Saint-Louis)', region: 'GRANDE_COTE', latitude: 15.65, longitude: -16.82 },
  { zone_code: 'SAINT_LOUIS_AMP_CELL', name: 'Zone AMP Saint-Louis', region: 'GRANDE_COTE', latitude: 15.89, longitude: -16.56 },
  { zone_code: 'KAYAR_FOSSE', name: 'Fosse de Kayar (Hors AMP)', region: 'KAYAR', latitude: 14.95, longitude: -17.32 },
  { zone_code: 'KAYAR_AMP_CELL', name: 'Zone AMP Kayar', region: 'KAYAR', latitude: 14.94, longitude: -17.18 },
  { zone_code: 'DAKAR_OUEST', name: 'Large Presqu’île du Cap-Vert', region: 'DAKAR', latitude: 14.70, longitude: -17.62 },
  { zone_code: 'PETITE_COTE_MBOUR', name: 'Petite-Côte Large (Mbour)', region: 'PETITE_COTE', latitude: 14.38, longitude: -17.16 },
  { zone_code: 'JOAL_LARGE', name: 'Large Joal-Fadiouth', region: 'PETITE_COTE', latitude: 14.12, longitude: -17.08 },
  { zone_code: 'JOAL_AMP_CELL', name: 'Zone AMP Joal-Fadiouth', region: 'PETITE_COTE', latitude: 14.15, longitude: -16.88 },
  { zone_code: 'SALOUM_LARGE', name: 'Large Sine-Saloum', region: 'SALOUM', latitude: 13.76, longitude: -16.92 },
  { zone_code: 'CASAMANCE_KAFOUNTINE', name: 'Large Kafountine (Casamance)', region: 'CASAMANCE', latitude: 12.88, longitude: -17.02 },
];

export interface HsiContributions {
  sst: number;
  chlorophyll: number;
  current: number;
}

export interface HsiZoneForecast {
  zone_code: string;
  name: string;
  region: string;
  latitude: number;
  longitude: number;
  hsi_score: number;
  sea_safety_status: SeaSafetyStatus;
  in_protected_amp: boolean;
  protected_amp_code: string | null;
  recommended: boolean;
  factors: {
    sst_c: number;
    chlorophyll_mg_m3: number;
    current_speed_ms: number;
    wave_height_m: number;
    wave_period_s: number;
    contributions: HsiContributions;
  };
  data_source: 'live' | 'cache' | 'fallback';
  observed_at: string;
}

function clamp(v: number, min: number, max: number): number {
  if (!Number.isFinite(v)) return min;
  return Math.max(min, Math.min(max, v));
}

function round1(v: number): number {
  return Number(v.toFixed(1));
}

function round3(v: number): number {
  return Number(v.toFixed(3));
}

export function classifySeaSafety(
  waveHeightM: number,
  waveCautionM: number,
  waveDangerM: number,
): SeaSafetyStatus {
  if (waveHeightM >= waveDangerM) return 'DANGER';
  if (waveHeightM >= waveCautionM) return 'CAUTION';
  return 'SAFE';
}

/**
 * Calcule le score HSI déterministe (0..100) et les contributions explicatives
 * pour une espèce sénégalaise et des conditions océanographiques données (RM-12).
 */
export function computeHsiScore(
  species: SpeciesEntity,
  conditions: OceanConditions,
  thresholds: Pick<ThresholdConfig, 'wave_caution_m' | 'wave_danger_m'>,
): {
  hsi_score: number;
  sea_safety_status: SeaSafetyStatus;
  contributions: HsiContributions;
} {
  // 1. Affinité thermique (gaussienne asymétrique autour de sstOptC)
  const sstSpan = Math.max(
    1.0,
    conditions.sst_c <= species.sstOptC
      ? species.sstOptC - species.sstMinC
      : species.sstMaxC - species.sstOptC,
  );
  const sstZ = (conditions.sst_c - species.sstOptC) / sstSpan;
  const sstAffinity = clamp(Math.exp(-0.5 * sstZ * sstZ * 1.4), 0.01, 1.0);

  // 2. Affinité trophique chlorophylle-a (upwelling côtier)
  const chlRatio = conditions.chlorophyll_mg_m3 / Math.max(0.1, species.chlOptMgM3);
  const chlDiff = Math.log(Math.max(0.05, chlRatio));
  const chlAffinity = clamp(Math.exp(-0.6 * chlDiff * chlDiff), 0.01, 1.0);

  // 3. Affinité hydrodynamique (courants marins)
  const maxCurr = Math.max(0.2, species.maxCurrentMs);
  const currAffinity =
    conditions.current_speed_ms <= maxCurr
      ? clamp(0.85 + 0.15 * (1 - conditions.current_speed_ms / maxCurr), 0.01, 1.0)
      : clamp(Math.exp(-1.5 * Math.pow((conditions.current_speed_ms - maxCurr) / maxCurr, 2)), 0.01, 1.0);

  // Moyenne géométrique pondérée : SST 45 %, Chlorophylle 35 %, Courant 20 %
  const wSst = 0.45;
  const wChl = 0.35;
  const wCur = 0.2;
  const geoMean = Math.exp(
    wSst * Math.log(sstAffinity) +
      wChl * Math.log(chlAffinity) +
      wCur * Math.log(currAffinity),
  );

  const seaSafetyStatus = classifySeaSafety(
    conditions.wave_height_m,
    thresholds.wave_caution_m,
    thresholds.wave_danger_m,
  );

  const hsiScore = round1(clamp(geoMean * 100, 0, 100));

  return {
    hsi_score: hsiScore,
    sea_safety_status: seaSafetyStatus,
    contributions: {
      sst: round3(sstAffinity),
      chlorophyll: round3(chlAffinity),
      current: round3(currAffinity),
    },
  };
}

/**
 * Classe les zones de pêche par hsi_score décroissant en excluant toute
 * recommandation à l'intérieur d'une Aire Marine Protégée (AMP) active.
 */
export function buildRankedHsiForecasts(
  species: SpeciesEntity,
  entries: ReadonlyArray<{ cell: FishingZoneCell; conditions: OceanConditions }>,
  protectedZones: ReadonlyArray<ProtectedZoneEntity>,
  thresholds: Pick<ThresholdConfig, 'wave_caution_m' | 'wave_danger_m'>,
): HsiZoneForecast[] {
  const activeAmps = protectedZones.filter((z) => z.isActive && z.zoneType === 'AMP');

  const results: HsiZoneForecast[] = entries.map(({ cell, conditions }) => {
    const scored = computeHsiScore(species, conditions, thresholds);
    const matchingAmp = activeAmps.find((amp) =>
      pointInGeometry(cell.latitude, cell.longitude, amp.geometry),
    );
    const inProtectedAmp = Boolean(matchingAmp);
    const recommended =
      !inProtectedAmp && scored.sea_safety_status !== 'DANGER' && scored.hsi_score >= 40;

    return {
      zone_code: cell.zone_code,
      name: cell.name,
      region: cell.region,
      latitude: cell.latitude,
      longitude: cell.longitude,
      hsi_score: scored.hsi_score,
      sea_safety_status: scored.sea_safety_status,
      in_protected_amp: inProtectedAmp,
      protected_amp_code: matchingAmp?.code ?? null,
      recommended,
      factors: {
        sst_c: conditions.sst_c,
        chlorophyll_mg_m3: conditions.chlorophyll_mg_m3,
        current_speed_ms: conditions.current_speed_ms,
        wave_height_m: conditions.wave_height_m,
        wave_period_s: conditions.wave_period_s,
        contributions: scored.contributions,
      },
      data_source: conditions.data_source,
      observed_at: conditions.observed_at,
    };
  });

  results.sort((a, b) => {
    if (b.hsi_score !== a.hsi_score) return b.hsi_score - a.hsi_score;
    return a.zone_code.localeCompare(b.zone_code);
  });

  return results;
}
