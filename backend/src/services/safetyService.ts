import {
  SAFETY_ANOMALY_TYPES,
  toSafetyAnomalyDto,
  type AuthenticatedUser,
  type SafetyAnomalyDto,
  type SafetyAnomalyType,
  type TelemetryPositionEntity,
  type VesselEntity,
} from '../domain/types.js';
import { distanceToClosestLandingSiteNm } from '../domain/geo.js';
import { Errors } from '../domain/errors.js';
import type { IRepositoryRegistry } from '../repositories/interfaces.js';
import type { IOceanConditionProvider } from '../adapters/oceanAdapter.js';
import { evaluateSafetyOnTelemetry } from '../ml/anomalyDetector.js';
import type { SseHub } from './sseHub.js';
import type { IuuService } from './iuuService.js';
import type { AuditService } from './auditService.js';

export class SafetyService {
  constructor(
    private readonly repos: IRepositoryRegistry,
    private readonly ocean: IOceanConditionProvider,
    private readonly sseHub: SseHub,
    private readonly iuuService: IuuService,
    private readonly audit: AuditService,
  ) {}

  public async evaluateTelemetry(
    vessel: VesselEntity,
    current: TelemetryPositionEntity,
  ): Promise<SafetyAnomalyDto[]> {
    const [historyDesc, landingSites, thresholds, conditions] = await Promise.all([
      this.repos.listTelemetryByVessel(vessel.id, { limit: 30 }),
      this.repos.listLandingSites(),
      this.repos.getThresholds(),
      this.ocean.getConditions(current.latitude, current.longitude),
    ]);

    const homePort = landingSites.find((s) => s.code === vessel.homePortCode) ?? null;
    const historyAsc = [...historyDesc].sort(
      (a, b) => a.recordedAt.getTime() - b.recordedAt.getTime(),
    );

    const detected = evaluateSafetyOnTelemetry({
      vessel,
      current,
      history: historyAsc,
      homePort,
      landingSites,
      waveHeightM: conditions.wave_height_m,
      thresholds,
    });

    const created: SafetyAnomalyDto[] = [];
    for (const d of detected) {
      const existing = await this.repos.findActiveSafetyAnomaly(vessel.id, d.anomalyType);
      if (existing) continue;

      const entity = await this.repos.createSafetyAnomaly({
        vesselId: vessel.id,
        ownerId: vessel.ownerId,
        anomalyType: d.anomalyType,
        severity: d.severity,
        latitude: d.latitude,
        longitude: d.longitude,
        metrics: d.metrics,
        explanation: d.explanation,
        detectedAt: current.recordedAt,
      });

      const dto = toSafetyAnomalyDto(entity);
      created.push(dto);

      this.sseHub.publish({
        event: 'safety.anomaly',
        ownerId: vessel.ownerId,
        data: dto,
      });
    }

    return created;
  }

  public async evaluateSilence(
    actor: AuthenticatedUser,
    now: Date = new Date(),
    ipAddress: string | null = null,
  ): Promise<{ safety_anomalies_created: number; iuu_alerts_created: number }> {
    if (actor.role !== 'ADMIN' && actor.role !== 'AUTORITE_MARITIME') {
      throw Errors.forbidden(
        'FORBIDDEN_ROLE',
        "Seule l'Autorité Maritime ou un administrateur peut évaluer le silence balise.",
      );
    }

    const [latestPositions, landingSites, thresholds] = await Promise.all([
      this.repos.listLatestTelemetryByVessel(),
      this.repos.listLandingSites(),
      this.repos.getThresholds(),
    ]);

    let safetyCreated = 0;
    let iuuCreated = 0;

    for (const item of latestPositions) {
      const vessel = await this.repos.findVesselById(item.vesselId);
      if (!vessel || !vessel.isActive) continue;

      const silenceMin = (now.getTime() - item.position.recordedAt.getTime()) / 60_000;
      const distCoastNm = distanceToClosestLandingSiteNm(
        item.position.latitude,
        item.position.longitude,
        landingSites,
      );

      // Au port (< 1 NM) => zéro faux positif
      if (distCoastNm <= 1.0) continue;

      // 1. SILENCE_BALISE sécurité (>= 30 min)
      if (silenceMin >= thresholds.beacon_silence_safety_min) {
        const existing = await this.repos.findActiveSafetyAnomaly(vessel.id, 'SILENCE_BALISE');
        if (!existing) {
          const entity = await this.repos.createSafetyAnomaly({
            vesselId: vessel.id,
            ownerId: vessel.ownerId,
            anomalyType: 'SILENCE_BALISE',
            severity: 'CRITICAL',
            latitude: item.position.latitude,
            longitude: item.position.longitude,
            metrics: {
              silence_minutes: Number(silenceMin.toFixed(1)),
              distance_coast_nm: Number(distCoastNm.toFixed(2)),
            },
            explanation: `Silence balise prolongé de ${silenceMin.toFixed(0)} min à ${distCoastNm.toFixed(1)} NM au large.`,
            detectedAt: now,
          });
          safetyCreated++;
          this.sseHub.publish({
            event: 'safety.anomaly',
            ownerId: vessel.ownerId,
            data: toSafetyAnomalyDto(entity),
          });
        }
      }

      // 2. DARK_VESSEL INN (>= 45 min)
      if (silenceMin >= thresholds.dark_vessel_silence_min) {
        const darkAlert = await this.iuuService.createDarkVesselIfAbsent({
          vesselId: vessel.id,
          latitude: item.position.latitude,
          longitude: item.position.longitude,
          silenceMinutes: silenceMin,
          distanceCoastNm: distCoastNm,
          now,
        });
        if (darkAlert) iuuCreated++;
      }
    }

    await this.audit.record({
      actorId: actor.id,
      actorRole: actor.role,
      action: 'SAFETY_SILENCE_EVALUATED',
      entityType: 'safety_evaluation',
      entityId: 'batch',
      httpMethod: 'POST',
      httpPath: '/api/safety/evaluate-silence',
      statusCode: 200,
      ipAddress,
      metadata: {
        safety_anomalies_created: safetyCreated,
        iuu_alerts_created: iuuCreated,
      },
    });

    return {
      safety_anomalies_created: safetyCreated,
      iuu_alerts_created: iuuCreated,
    };
  }

  public async listAnomalies(
    actor: AuthenticatedUser,
    query: { vessel_id?: string; anomaly_type?: string; active_only?: string },
  ): Promise<SafetyAnomalyDto[]> {
    if (actor.role === 'INSPECTEUR_HALIEUTIQUE') {
      throw Errors.forbidden(
        'FORBIDDEN_ROLE',
        'Rôle insuffisant pour consulter les anomalies sécurité.',
      );
    }

    const anomalyType =
      query.anomaly_type &&
      (SAFETY_ANOMALY_TYPES as readonly string[]).includes(query.anomaly_type)
        ? (query.anomaly_type as SafetyAnomalyType)
        : undefined;

    const list = await this.repos.listSafetyAnomalies({
      ownerId: actor.role === 'PECHEUR' ? actor.id : undefined,
      vesselId: query.vessel_id,
      anomalyType,
      activeOnly: query.active_only === 'true',
    });

    return list.map(toSafetyAnomalyDto);
  }
}
