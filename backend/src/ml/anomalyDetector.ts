import {
  distanceToClosestLandingSiteNm,
  haversineDistanceMeters,
  haversineDistanceNm,
  pointInGeometry,
} from '../domain/geo.js';
import type {
  IuuAlertType,
  IuuSeverity,
  LandingSiteEntity,
  ProtectedZoneEntity,
  SafetyAnomalyType,
  SafetySeverity,
  TelemetryPositionEntity,
  ThresholdConfig,
  VesselEntity,
} from '../domain/types.js';

export interface DetectedSafetyAnomaly {
  anomalyType: SafetyAnomalyType;
  severity: SafetySeverity;
  latitude: number;
  longitude: number;
  metrics: Record<string, unknown>;
  explanation: string;
}

export interface DetectedIuuAlert {
  alertType: IuuAlertType;
  severity: IuuSeverity;
  suspicionScore: number;
  zoneId: string | null;
  latitude: number;
  longitude: number;
  evidence: Record<string, unknown>;
}

/**
 * Détection déterministe des anomalies sécurité en mer lors de l'ingestion (RM-11, RM-12).
 */
export function evaluateSafetyOnTelemetry(params: {
  vessel: VesselEntity;
  current: TelemetryPositionEntity;
  history: TelemetryPositionEntity[]; // trié par recordedAt ASC, incluant current en dernier
  homePort: LandingSiteEntity | null;
  landingSites: LandingSiteEntity[];
  waveHeightM: number;
  thresholds: ThresholdConfig;
}): DetectedSafetyAnomaly[] {
  const { vessel, current, history, homePort, landingSites, waveHeightM, thresholds } = params;
  const results: DetectedSafetyAnomaly[] = [];
  const distCoastNm = distanceToClosestLandingSiteNm(
    current.latitude,
    current.longitude,
    landingSites,
  );

  // 1. HORS_AUTONOMIE (> max_range_nm du port d'attache)
  if (homePort) {
    const distHomeNm = haversineDistanceNm(
      current.latitude,
      current.longitude,
      homePort.latitude,
      homePort.longitude,
    );
    if (distHomeNm > vessel.maxRangeNm) {
      results.push({
        anomalyType: 'HORS_AUTONOMIE',
        severity: 'WARNING',
        latitude: current.latitude,
        longitude: current.longitude,
        metrics: {
          distance_nm: Number(distHomeNm.toFixed(2)),
          max_range_nm: vessel.maxRangeNm,
        },
        explanation: `Éloignement de ${distHomeNm.toFixed(1)} NM dépassant l'autonomie déclarée (${vessel.maxRangeNm} NM).`,
      });
    }
  }

  // 2. HOULE_DANGEREUSE (Hs >= wave_danger_m en mer > 1 NM)
  if (distCoastNm > 1.0 && waveHeightM >= thresholds.wave_danger_m) {
    results.push({
      anomalyType: 'HOULE_DANGEREUSE',
      severity: 'CRITICAL',
      latitude: current.latitude,
      longitude: current.longitude,
      metrics: {
        wave_height_m: waveHeightM,
        threshold_m: thresholds.wave_danger_m,
        distance_coast_nm: Number(distCoastNm.toFixed(2)),
      },
      explanation: `Houle dangereuse de ${waveHeightM.toFixed(1)} m détectée en mer (seuil ${thresholds.wave_danger_m} m).`,
    });
  }

  // 3. DERIVE (vitesse < drift_max_knots >= drift_min_duration_min à > 2 NM de la côte)
  if (distCoastNm > 2.0 && history.length >= 2) {
    let driftStart: TelemetryPositionEntity | null = null;
    for (let i = history.length - 1; i >= 0; i--) {
      const p = history[i]!;
      if (p.speedKnots < thresholds.drift_max_knots) {
        driftStart = p;
      } else {
        break;
      }
    }
    if (driftStart) {
      const durationMin = (current.recordedAt.getTime() - driftStart.recordedAt.getTime()) / 60_000;
      if (durationMin >= thresholds.drift_min_duration_min) {
        results.push({
          anomalyType: 'DERIVE',
          severity: 'WARNING',
          latitude: current.latitude,
          longitude: current.longitude,
          metrics: {
            duration_min: Number(durationMin.toFixed(1)),
            current_speed_knots: current.speedKnots,
            distance_coast_nm: Number(distCoastNm.toFixed(2)),
          },
          explanation: `Dérive probable détectée (${current.speedKnots} kt depuis ${durationMin.toFixed(0)} min à ${distCoastNm.toFixed(1)} NM).`,
        });
      }
    }
  }

  // 4. ARRET_BRUTAL (chute > sudden_stop_drop_pct passant sous 1.0 kt >= sudden_stop_min_min à > 3 NM)
  if (distCoastNm > 3.0 && current.speedKnots < 1.0 && history.length >= 2) {
    // Trouver le début du segment continu < 1.0 kt se terminant sur current
    let lowIdx = history.length - 1;
    while (lowIdx > 0 && history[lowIdx - 1]!.speedKnots < 1.0) {
      lowIdx--;
    }
    const lowStart = history[lowIdx]!;
    const lowDurationMin = (current.recordedAt.getTime() - lowStart.recordedAt.getTime()) / 60_000;
    if (lowDurationMin >= thresholds.sudden_stop_min_min) {
      // Chercher la vitesse de référence immédiatement avant (sur les 3 points précédents)
      let prevSpeed = 0;
      for (let i = Math.max(0, lowIdx - 3); i < lowIdx; i++) {
        if (history[i]!.speedKnots > prevSpeed) {
          prevSpeed = history[i]!.speedKnots;
        }
      }
      if (prevSpeed > 0) {
        const dropPct = ((prevSpeed - current.speedKnots) / prevSpeed) * 100;
        if (dropPct >= thresholds.sudden_stop_drop_pct) {
          results.push({
            anomalyType: 'ARRET_BRUTAL',
            severity: 'CRITICAL',
            latitude: current.latitude,
            longitude: current.longitude,
            metrics: {
              previous_speed_knots: Number(prevSpeed.toFixed(2)),
              current_speed_knots: current.speedKnots,
              drop_pct: Number(dropPct.toFixed(1)),
              duration_min: Number(lowDurationMin.toFixed(1)),
            },
            explanation: `Arrêt brutal détecté : chute de ${dropPct.toFixed(0)}% (${prevSpeed.toFixed(1)} → ${current.speedKnots.toFixed(1)} kt) depuis ${lowDurationMin.toFixed(0)} min.`,
          });
        }
      }
    }
  }

  return results;
}

/**
 * Détection déterministe des 4 signaux INN en temps réel sur ingestion télémétrique (RM-10, RM-12).
 * (DARK_VESSEL est évalué via evaluateSilence).
 */
export function evaluateIuuOnTelemetry(params: {
  vessel: VesselEntity;
  current: TelemetryPositionEntity;
  previous: TelemetryPositionEntity | null;
  history: TelemetryPositionEntity[]; // trié ASC
  otherLatestPositions: Array<{ vesselId: string; position: TelemetryPositionEntity }>;
  protectedZones: ProtectedZoneEntity[];
  landingSites: LandingSiteEntity[];
  thresholds: ThresholdConfig;
}): DetectedIuuAlert[] {
  const {
    vessel,
    current,
    previous,
    history,
    otherLatestPositions,
    protectedZones,
    landingSites,
    thresholds,
  } = params;

  const alerts: DetectedIuuAlert[] = [];

  // 1. INTRUSION_AMP & 2. CHALUTIER_ZONE_6NM
  for (const zone of protectedZones) {
    if (!zone.isActive) continue;
    const inside = pointInGeometry(current.latitude, current.longitude, zone.geometry);
    if (!inside) continue;

    if (zone.zoneType === 'AMP' && zone.prohibitedVesselTypes.includes(vessel.vesselType)) {
      alerts.push({
        alertType: 'INTRUSION_AMP',
        severity: 'CRITICAL',
        suspicionScore: 95,
        zoneId: zone.id,
        latitude: current.latitude,
        longitude: current.longitude,
        evidence: {
          zone_code: zone.code,
          zone_name: zone.name,
          vessel_type: vessel.vesselType,
          latitude: current.latitude,
          longitude: current.longitude,
        },
      });
    } else if (zone.zoneType === 'BAND_6NM' && vessel.vesselType === 'CHALUTIER') {
      alerts.push({
        alertType: 'CHALUTIER_ZONE_6NM',
        severity: 'CRITICAL',
        suspicionScore: 92,
        zoneId: zone.id,
        latitude: current.latitude,
        longitude: current.longitude,
        evidence: {
          zone_code: zone.code,
          zone_name: zone.name,
          vessel_type: vessel.vesselType,
          latitude: current.latitude,
          longitude: current.longitude,
        },
      });
    }
  }

  // 3. GPS_SPOOFING (vitesse géodésique Haversine > spoofing_max_knots)
  if (previous) {
    const dtHours = (current.recordedAt.getTime() - previous.recordedAt.getTime()) / 3_600_000;
    if (dtHours > 0) {
      const distNm = haversineDistanceNm(
        previous.latitude,
        previous.longitude,
        current.latitude,
        current.longitude,
      );
      const impliedKnots = distNm / dtHours;
      if (impliedKnots > thresholds.spoofing_max_knots && distNm > 1.0) {
        alerts.push({
          alertType: 'GPS_SPOOFING',
          severity: 'HIGH',
          suspicionScore: Math.min(100, Math.round(70 + impliedKnots / 20)),
          zoneId: null,
          latitude: current.latitude,
          longitude: current.longitude,
          evidence: {
            implied_speed_knots: Number(impliedKnots.toFixed(1)),
            distance_nm: Number(distNm.toFixed(2)),
            elapsed_seconds: Math.round(dtHours * 3600),
            threshold_knots: thresholds.spoofing_max_knots,
          },
        });
      }
    }
  }

  // 4. LOITERING_TRANSBORDEMENT (< 2 kt, >= 30 min, < 500 m d'un autre navire, hors port > 1 NM)
  const distCoastNm = distanceToClosestLandingSiteNm(
    current.latitude,
    current.longitude,
    landingSites,
  );
  if (distCoastNm > 1.0 && current.speedKnots < thresholds.loitering_max_knots && history.length >= 2) {
    let slowStart = history[history.length - 1]!;
    for (let i = history.length - 1; i >= 0; i--) {
      const p = history[i]!;
      if (p.speedKnots < thresholds.loitering_max_knots) {
        slowStart = p;
      } else {
        break;
      }
    }
    const slowDurationMin = (current.recordedAt.getTime() - slowStart.recordedAt.getTime()) / 60_000;
    if (slowDurationMin >= thresholds.loitering_min_duration_min) {
      for (const other of otherLatestPositions) {
        if (other.vesselId === vessel.id) continue;
        const distMeters = haversineDistanceMeters(
          current.latitude,
          current.longitude,
          other.position.latitude,
          other.position.longitude,
        );
        if (distMeters < thresholds.loitering_max_distance_m) {
          alerts.push({
            alertType: 'LOITERING_TRANSBORDEMENT',
            severity: 'HIGH',
            suspicionScore: 84,
            zoneId: null,
            latitude: current.latitude,
            longitude: current.longitude,
            evidence: {
              other_vessel_id: other.vesselId,
              distance_meters: Number(distMeters.toFixed(1)),
              duration_min: Number(slowDurationMin.toFixed(1)),
              speed_knots: current.speedKnots,
            },
          });
          break;
        }
      }
    }
  }

  return alerts;
}
