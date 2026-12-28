import crypto from 'node:crypto';
import { z } from 'zod';
import type { IRepositoryRegistry } from '../repositories/interfaces.js';
import { Errors } from '../domain/errors.js';
import {
  LOT_ALLOWED_TRANSITIONS,
  LOT_STATUSES,
  PRESERVATION_MODES,
  toColdChainReadingDto,
  toFishLotDto,
  toTraceabilityEventDto,
  type AuthenticatedUser,
  type ColdChainReadingDto,
  type ColdChainSourceType,
  type ColdChainStatus,
  type FishLotDto,
  type FishLotEntity,
  type IotDeviceEntity,
  type LotStatus,
  type PublicTraceabilityDto,
  type SourceTransport,
  type TraceabilityEventDto,
} from '../domain/types.js';
import type { AuditService } from './auditService.js';
import type { SseHub } from './sseHub.js';

const LOT_CODE_REGEX = /^SNF-[0-9]{8}-[A-Z0-9]{4}$/;
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function generateLotCode(date = new Date()): string {
  const yyyy = String(date.getUTCFullYear());
  const mm = String(date.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(date.getUTCDate()).padStart(2, '0');
  const bytes = crypto.randomBytes(4);
  let suffix = '';
  for (let i = 0; i < 4; i++) {
    suffix += CODE_ALPHABET[bytes[i]! % CODE_ALPHABET.length];
  }
  return `SNF-${yyyy}${mm}${dd}-${suffix}`;
}

const createLotSchema = z.object({
  vessel_id: z.string().uuid(),
  species_code: z.string().min(2).max(32),
  weight_kg: z.number().finite().positive().max(50_000),
  preservation_mode: z.enum(PRESERVATION_MODES),
  capture_lat: z.number().finite().min(-90).max(90),
  capture_lon: z.number().finite().min(-180).max(180),
  capture_zone_label: z.string().min(2).max(120).optional(),
  photo_media_id: z.string().uuid().optional().nullable(),
});

const transitionLotSchema = z.object({
  to_status: z.enum(LOT_STATUSES),
  location_label: z.string().min(1).max(160),
  latitude: z.number().finite().min(-90).max(90).optional().nullable(),
  longitude: z.number().finite().min(-180).max(180).optional().nullable(),
  notes: z.string().max(1000).optional(),
  landing_site_code: z.string().min(2).max(32).optional().nullable(),
  certificate_media_id: z.string().uuid().optional().nullable(),
});

const manualColdChainSchema = z.object({
  temperature_c: z.number().finite().min(-60).max(80),
  location_label: z.string().max(160).optional(),
  recorded_at: z.string().datetime().optional(),
});

const iotColdChainSchema = z.object({
  lot_code: z.string().regex(LOT_CODE_REGEX),
  temperature_c: z.number().finite().min(-60).max(80),
  location_label: z.string().max(160).optional(),
  recorded_at: z.string().datetime().optional(),
});

const MAX_BUFFER_AGE_MS = 72 * 60 * 60 * 1000;
const MAX_FUTURE_SKEW_MS = 60 * 1000;

export class LotService {
  constructor(
    private readonly repos: IRepositoryRegistry,
    private readonly auditService: AuditService,
    private readonly sseHub: SseHub,
  ) {}

  private assertLotCodeFormat(lotCode: string): void {
    if (!LOT_CODE_REGEX.test(lotCode)) {
      throw Errors.badRequest(
        'INVALID_LOT_CODE',
        'Format de code lot invalide (attendu : SNF-YYYYMMDD-XXXX).',
      );
    }
  }

  private assertCanReadLot(actor: AuthenticatedUser, lot: FishLotEntity): void {
    if (actor.role === 'PECHEUR' && lot.ownerId !== actor.id) {
      throw Errors.forbidden(
        'FORBIDDEN_ABAC_VIOLATION',
        'Accès refusé : ce lot appartient à un autre pêcheur.',
      );
    }
  }

  public async createLot(
    actor: AuthenticatedUser,
    rawBody: unknown,
    ipAddress: string | null,
  ): Promise<FishLotDto> {
    // RBAC avant validation payload (403 avant 400)
    if (actor.role !== 'PECHEUR' && actor.role !== 'ADMIN') {
      throw Errors.forbidden(
        'FORBIDDEN_LOT_CREATE',
        'Seuls un pêcheur propriétaire ou un administrateur peuvent déclarer une capture.',
      );
    }

    const parsed = createLotSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw Errors.badRequest('INVALID_LOT_PAYLOAD', 'Données de capture invalides.', {
        issues: parsed.error.issues,
      });
    }
    const input = parsed.data;

    const vessel = await this.repos.findVesselById(input.vessel_id);
    if (!vessel) {
      throw Errors.notFound('VESSEL_NOT_FOUND', 'Embarcation introuvable.');
    }
    if (actor.role === 'PECHEUR' && vessel.ownerId !== actor.id) {
      throw Errors.forbidden(
        'FORBIDDEN_ABAC_VIOLATION',
        'Accès refusé : cette embarcation appartient à un autre pêcheur.',
      );
    }

    const species = await this.repos.findSpeciesByCode(input.species_code);
    if (!species) {
      throw Errors.badRequest(
        'UNKNOWN_SPECIES_CODE',
        `Espèce halieutique inconnue : "${input.species_code}".`,
      );
    }

    let photoMediaId: string | null = null;
    if (input.photo_media_id) {
      const media = await this.repos.findMediaAssetById(input.photo_media_id);
      if (!media) {
        throw Errors.notFound('MEDIA_NOT_FOUND', 'Photo de capture introuvable.');
      }
      if (actor.role === 'PECHEUR' && media.uploadedBy !== actor.id) {
        throw Errors.forbidden(
          'FORBIDDEN_ABAC_VIOLATION',
          'Accès refusé : cette photo appartient à un autre utilisateur.',
        );
      }
      if (media.bucket !== 'captures') {
        throw Errors.badRequest(
          'INVALID_PHOTO_BUCKET',
          'La photo d’un lot doit provenir du bucket "captures".',
        );
      }
      photoMediaId = media.id;
    }

    // Génération serveur unique du code SNF-YYYYMMDD-XXXX (ignore tout lot_code/status client)
    const now = new Date();
    let lotCode = generateLotCode(now);
    for (let attempt = 0; attempt < 5; attempt++) {
      const clash = await this.repos.findFishLotByCode(lotCode);
      if (!clash) break;
      lotCode = generateLotCode(now);
    }

    const { lot } = await this.repos.createFishLot({
      lotCode,
      vesselId: vessel.id,
      ownerId: vessel.ownerId,
      speciesCode: species.code,
      weightKg: input.weight_kg,
      preservationMode: input.preservation_mode,
      captureLat: input.capture_lat,
      captureLon: input.capture_lon,
      captureZoneLabel: input.capture_zone_label?.trim() || `Zone ${vessel.homePortCode}`,
      capturedAt: now,
      photoMediaId,
      actorId: actor.id,
      actorRole: actor.role,
    });

    await this.auditService.record({
      actorId: actor.id,
      actorRole: actor.role,
      action: 'LOT_CREATED',
      entityType: 'fish_lot',
      entityId: lot.lotCode,
      httpMethod: 'POST',
      httpPath: '/api/lots',
      statusCode: 201,
      ipAddress,
      metadata: {
        vessel_id: lot.vesselId,
        species_code: lot.speciesCode,
        weight_kg: lot.weightKg,
        preservation_mode: lot.preservationMode,
      },
    });

    const dto = toFishLotDto(lot);
    this.sseHub.publish({
      event: 'traceability.updated',
      ownerId: lot.ownerId,
      data: { lot_code: lot.lotCode, status: lot.currentStatus, timestamp: now.toISOString() },
    });
    return dto;
  }

  public async listLots(
    actor: AuthenticatedUser,
    query: {
      status?: string;
      cold_chain_status?: string;
      species_code?: string;
      vessel_id?: string;
    },
  ): Promise<FishLotDto[]> {
    const lots = await this.repos.listFishLots({
      ownerId: actor.role === 'PECHEUR' ? actor.id : undefined,
      status: query.status as LotStatus | undefined,
      coldChainStatus: query.cold_chain_status as ColdChainStatus | undefined,
      speciesCode: query.species_code?.toUpperCase(),
      vesselId: query.vessel_id,
    });
    return lots.map(toFishLotDto);
  }

  public async getLot(actor: AuthenticatedUser, lotCode: string): Promise<FishLotDto> {
    this.assertLotCodeFormat(lotCode);
    const lot = await this.repos.findFishLotByCode(lotCode);
    if (!lot) {
      throw Errors.notFound('LOT_NOT_FOUND', 'Lot halieutique introuvable.');
    }
    this.assertCanReadLot(actor, lot);
    return toFishLotDto(lot);
  }

  public async transitionLot(
    actor: AuthenticatedUser,
    lotCode: string,
    rawBody: unknown,
    ipAddress: string | null,
  ): Promise<{ lot: FishLotDto; event: TraceabilityEventDto }> {
    // RBAC avant validation payload (403 avant 400)
    if (actor.role !== 'INSPECTEUR_HALIEUTIQUE' && actor.role !== 'ADMIN') {
      throw Errors.forbidden(
        'FORBIDDEN_LOT_TRANSITION',
        'Seuls un inspecteur halieutique ou un administrateur peuvent enregistrer une transition de traçabilité.',
      );
    }

    this.assertLotCodeFormat(lotCode);
    const parsed = transitionLotSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw Errors.badRequest('INVALID_TRANSITION_PAYLOAD', 'Données de transition invalides.', {
        issues: parsed.error.issues,
      });
    }
    const input = parsed.data;

    if (input.to_status === 'NON_CONFORME' && (!input.notes || input.notes.trim().length === 0)) {
      throw Errors.badRequest(
        'NON_CONFORME_NOTES_REQUIRED',
        'Un motif explicite (champ "notes") est obligatoire pour marquer un lot NON_CONFORME.',
      );
    }

    const existing = await this.repos.findFishLotByCode(lotCode);
    if (!existing) {
      throw Errors.notFound('LOT_NOT_FOUND', 'Lot halieutique introuvable.');
    }

    const allowed = LOT_ALLOWED_TRANSITIONS[existing.currentStatus];
    if (!allowed.includes(input.to_status)) {
      throw Errors.conflict(
        'ILLEGAL_LOT_TRANSITION',
        `Transition interdite : ${existing.currentStatus} -> ${input.to_status}.`,
      );
    }

    if (input.certificate_media_id) {
      const cert = await this.repos.findMediaAssetById(input.certificate_media_id);
      if (!cert) {
        throw Errors.notFound('CERTIFICATE_MEDIA_NOT_FOUND', 'Certificat sanitaire introuvable.');
      }
      if (cert.bucket !== 'certificats') {
        throw Errors.badRequest(
          'INVALID_CERTIFICATE_BUCKET',
          'Un certificat sanitaire doit provenir du bucket "certificats".',
        );
      }
    }

    if (input.landing_site_code) {
      const site = await this.repos.findLandingSiteByCode(input.landing_site_code.toUpperCase());
      if (!site) {
        throw Errors.badRequest(
          'UNKNOWN_LANDING_SITE',
          `Débarcadère inconnu : "${input.landing_site_code}".`,
        );
      }
    }

    const result = await this.repos.transitionFishLot({
      lotCode,
      expectedStatus: existing.currentStatus,
      expectedVersion: existing.version,
      toStatus: input.to_status,
      actorId: actor.id,
      actorRole: actor.role,
      locationLabel: input.location_label.trim(),
      latitude: input.latitude ?? null,
      longitude: input.longitude ?? null,
      notes: input.notes?.trim() ?? '',
      landingSiteCode: input.landing_site_code ? input.landing_site_code.toUpperCase() : undefined,
      certificateMediaId: input.certificate_media_id ?? undefined,
    });

    if (!result) {
      throw Errors.notFound('LOT_NOT_FOUND', 'Lot halieutique introuvable.');
    }

    await this.auditService.record({
      actorId: actor.id,
      actorRole: actor.role,
      action: 'LOT_TRANSITIONED',
      entityType: 'fish_lot',
      entityId: result.lot.lotCode,
      httpMethod: 'POST',
      httpPath: `/api/lots/${result.lot.lotCode}/transitions`,
      statusCode: 201,
      ipAddress,
      metadata: {
        from_status: existing.currentStatus,
        to_status: result.lot.currentStatus,
        location_label: input.location_label.trim(),
      },
    });

    this.sseHub.publish({
      event: 'traceability.updated',
      ownerId: result.lot.ownerId,
      data: {
        lot_code: result.lot.lotCode,
        from_status: existing.currentStatus,
        to_status: result.lot.currentStatus,
        location_label: input.location_label.trim(),
        timestamp: result.event.occurredAt.toISOString(),
      },
    });

    return {
      lot: toFishLotDto(result.lot),
      event: toTraceabilityEventDto(result.event),
    };
  }

  public async listLotEvents(
    actor: AuthenticatedUser,
    lotCode: string,
  ): Promise<TraceabilityEventDto[]> {
    this.assertLotCodeFormat(lotCode);
    const lot = await this.repos.findFishLotByCode(lotCode);
    if (!lot) {
      throw Errors.notFound('LOT_NOT_FOUND', 'Lot halieutique introuvable.');
    }
    this.assertCanReadLot(actor, lot);
    const events = await this.repos.listTraceabilityEventsByLotCode(lotCode);
    return events.map(toTraceabilityEventDto);
  }

  private async persistColdChainReading(params: {
    lot: FishLotEntity;
    temperatureC: number;
    locationLabel: string;
    recordedAt: Date;
    sourceType: ColdChainSourceType;
    deviceId: string | null;
    recordedByUserId: string | null;
    actorRole: AuthenticatedUser['role'] | 'OPERATEUR_IOT';
    httpPath: string;
    ipAddress: string | null;
  }): Promise<ColdChainReadingDto> {
    const receivedAt = new Date();
    const ageMs = receivedAt.getTime() - params.recordedAt.getTime();
    if (ageMs < -MAX_FUTURE_SKEW_MS || ageMs > MAX_BUFFER_AGE_MS) {
      throw Errors.badRequest(
        'INVALID_RECORDED_AT',
        'Horodatage recorded_at hors fenêtre autorisée ([-72h, +60s]).',
      );
    }
    const isBuffered = ageMs > 5 * 60 * 1000;

    const thresholds = await this.repos.getThresholds();
    const thresholdC =
      params.lot.preservationMode === 'FRAIS'
        ? thresholds.cold_chain_fresh_max_c
        : thresholds.cold_chain_frozen_max_c;

    // Détection serveur stricte (ignore tout champ client is_breach)
    const isBreach = params.temperatureC > thresholdC;

    const reading = await this.repos.insertColdChainReading({
      lotId: params.lot.id,
      lotCode: params.lot.lotCode,
      deviceId: params.deviceId,
      recordedByUserId: params.recordedByUserId,
      sourceType: params.sourceType,
      temperatureC: params.temperatureC,
      thresholdC,
      isBreach,
      isBuffered,
      locationLabel: params.locationLabel,
      recordedAt: params.recordedAt,
      receivedAt,
    });

    if (isBreach) {
      await this.auditService.record({
        actorId: params.recordedByUserId,
        actorRole: params.actorRole,
        action: 'COLD_CHAIN_BREACH',
        entityType: 'fish_lot',
        entityId: params.lot.lotCode,
        httpMethod: 'POST',
        httpPath: params.httpPath,
        statusCode: 201,
        ipAddress: params.ipAddress,
        metadata: {
          temperature_c: params.temperatureC,
          threshold_c: thresholdC,
          preservation_mode: params.lot.preservationMode,
          source_type: params.sourceType,
          device_id: params.deviceId,
        },
      });

      this.sseHub.publish({
        event: 'coldchain.breach',
        ownerId: params.lot.ownerId,
        data: {
          lot_code: params.lot.lotCode,
          temperature_c: params.temperatureC,
          threshold_c: thresholdC,
          preservation_mode: params.lot.preservationMode,
          location_label: params.locationLabel,
          recorded_at: params.recordedAt.toISOString(),
        },
      });
    }

    return toColdChainReadingDto(reading);
  }

  public async recordColdChainManual(
    actor: AuthenticatedUser,
    lotCode: string,
    rawBody: unknown,
    ipAddress: string | null,
  ): Promise<ColdChainReadingDto> {
    if (actor.role !== 'INSPECTEUR_HALIEUTIQUE' && actor.role !== 'ADMIN') {
      throw Errors.forbidden(
        'FORBIDDEN_COLD_CHAIN_WRITE',
        'Seuls un inspecteur halieutique ou un administrateur peuvent enregistrer un relevé thermique manuel.',
      );
    }

    this.assertLotCodeFormat(lotCode);
    const parsed = manualColdChainSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw Errors.badRequest(
        'INVALID_COLD_CHAIN_PAYLOAD',
        'Relevé thermique invalide (température attendue entre -60 °C et +80 °C).',
        { issues: parsed.error.issues },
      );
    }

    const lot = await this.repos.findFishLotByCode(lotCode);
    if (!lot) {
      throw Errors.notFound('LOT_NOT_FOUND', 'Lot halieutique introuvable.');
    }

    return this.persistColdChainReading({
      lot,
      temperatureC: parsed.data.temperature_c,
      locationLabel: parsed.data.location_label?.trim() ?? '',
      recordedAt: parsed.data.recorded_at ? new Date(parsed.data.recorded_at) : new Date(),
      sourceType: 'MANUAL_INSPECTOR',
      deviceId: null,
      recordedByUserId: actor.id,
      actorRole: actor.role,
      httpPath: `/api/lots/${lotCode}/cold-chain`,
      ipAddress,
    });
  }

  public async recordColdChainIot(
    device: IotDeviceEntity,
    rawBody: unknown,
    transport: SourceTransport,
    ipAddress: string | null,
  ): Promise<ColdChainReadingDto> {
    const parsed = iotColdChainSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw Errors.badRequest(
        'INVALID_COLD_CHAIN_PAYLOAD',
        'Trame thermique IoT invalide (lot_code SNF-... et température entre -60 °C et +80 °C requis).',
        { issues: parsed.error.issues },
      );
    }

    const lot = await this.repos.findFishLotByCode(parsed.data.lot_code);
    if (!lot) {
      throw Errors.notFound('LOT_NOT_FOUND', 'Lot halieutique introuvable.');
    }

    await this.repos.touchIotDeviceLastSeen(device.deviceId, new Date());

    return this.persistColdChainReading({
      lot,
      temperatureC: parsed.data.temperature_c,
      locationLabel: parsed.data.location_label?.trim() ?? '',
      recordedAt: parsed.data.recorded_at ? new Date(parsed.data.recorded_at) : new Date(),
      sourceType: transport === 'MQTT' ? 'IOT_MQTT' : 'IOT_HTTP',
      deviceId: device.deviceId,
      recordedByUserId: null,
      actorRole: 'OPERATEUR_IOT',
      httpPath: '/api/iot/cold-chain',
      ipAddress,
    });
  }

  public async listLotColdChain(
    actor: AuthenticatedUser,
    lotCode: string,
  ): Promise<{
    items: ColdChainReadingDto[];
    summary: {
      status: ColdChainStatus;
      min_temp_c: number | null;
      max_temp_c: number | null;
      readings_count: number;
      breach_count: number;
    };
  }> {
    this.assertLotCodeFormat(lotCode);
    const lot = await this.repos.findFishLotByCode(lotCode);
    if (!lot) {
      throw Errors.notFound('LOT_NOT_FOUND', 'Lot halieutique introuvable.');
    }
    this.assertCanReadLot(actor, lot);
    const readings = await this.repos.listColdChainReadingsByLotCode(lotCode);
    const temps = readings.map((r) => r.temperatureC);
    const breachCount = readings.filter((r) => r.isBreach).length;
    return {
      items: readings.map(toColdChainReadingDto),
      summary: {
        status: lot.coldChainStatus,
        min_temp_c: temps.length > 0 ? Math.min(...temps) : null,
        max_temp_c: temps.length > 0 ? Math.max(...temps) : null,
        readings_count: readings.length,
        breach_count: breachCount,
      },
    };
  }

  /**
   * Projection publique QR Code STRICTEMENT SANS PII (RM-02 / RM-07 / F3.5).
   * Jamais d'owner_id, email, phone, full_name, actor_id, device_id ni hash.
   */
  public async getPublicTraceability(lotCode: string): Promise<PublicTraceabilityDto> {
    this.assertLotCodeFormat(lotCode);
    const lot = await this.repos.findFishLotByCode(lotCode);
    if (!lot) {
      throw Errors.notFound('LOT_NOT_FOUND', 'Lot halieutique introuvable.');
    }

    const [species, events, readings] = await Promise.all([
      this.repos.findSpeciesByCode(lot.speciesCode),
      this.repos.listTraceabilityEventsByLotCode(lotCode),
      this.repos.listColdChainReadingsByLotCode(lotCode),
    ]);

    const temps = readings.map((r) => r.temperatureC);
    const breachCount = readings.filter((r) => r.isBreach).length;

    return {
      lot_code: lot.lotCode,
      species: {
        code: species?.code ?? lot.speciesCode,
        common_name_fr: species?.commonNameFr ?? lot.speciesCode,
        local_name_wolof: species?.localNameWolof ?? lot.speciesCode,
        scientific_name: species?.scientificName ?? '',
      },
      preservation_mode: lot.preservationMode,
      weight_kg: lot.weightKg,
      capture_zone_label: lot.captureZoneLabel,
      capture_coords: {
        latitude: lot.captureLat,
        longitude: lot.captureLon,
      },
      captured_at: lot.capturedAt.toISOString(),
      current_status: lot.currentStatus,
      has_photo: Boolean(lot.photoMediaId),
      photo_url: lot.photoMediaId ? `/api/public/media/${lot.lotCode}/photo` : null,
      has_sanitary_certificate: Boolean(lot.certificateMediaId),
      cold_chain_summary: {
        status: lot.coldChainStatus,
        min_temp_c: temps.length > 0 ? Math.min(...temps) : null,
        max_temp_c: temps.length > 0 ? Math.max(...temps) : null,
        readings_count: readings.length,
        breach_count: breachCount,
      },
      timeline: events.map((e) => ({
        status: e.toStatus,
        location_label: e.locationLabel,
        notes: e.notes,
        occurred_at: e.occurredAt.toISOString(),
      })),
    };
  }
}
