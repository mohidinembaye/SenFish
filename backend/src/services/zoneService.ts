import {
  VESSEL_TYPES,
  toProtectedZoneDto,
  type AuthenticatedUser,
  type ProtectedZoneDto,
  type ProtectedZoneType,
  type VesselType,
} from '../domain/types.js';
import { validateAndNormalizeZoneGeometry } from '../domain/geo.js';
import { Errors } from '../domain/errors.js';
import type { IRepositoryRegistry } from '../repositories/interfaces.js';
import type { AuditService } from './auditService.js';

export class ZoneService {
  constructor(
    private readonly repos: IRepositoryRegistry,
    private readonly audit: AuditService,
  ) {}

  public async listProtectedZones(activeOnly = false): Promise<ProtectedZoneDto[]> {
    const zones = await this.repos.listProtectedZones(activeOnly);
    return zones.map(toProtectedZoneDto);
  }

  public async createProtectedZone(
    actor: AuthenticatedUser,
    rawBody: unknown,
    ipAddress: string | null,
  ): Promise<ProtectedZoneDto> {
    if (actor.role !== 'ADMIN') {
      throw Errors.forbidden(
        'FORBIDDEN_ROLE',
        'Seul un administrateur peut créer une zone protégée.',
      );
    }

    const body = (rawBody && typeof rawBody === 'object' ? rawBody : {}) as Record<string, unknown>;
    const code = typeof body.code === 'string' ? body.code.trim().toUpperCase() : '';
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const zoneType = typeof body.zone_type === 'string' ? body.zone_type.trim().toUpperCase() : '';
    const description = typeof body.description === 'string' ? body.description.trim() : '';

    if (!/^[A-Z0-9_-]{3,64}$/.test(code)) {
      throw Errors.badRequest('VALIDATION_ERROR', 'code zone invalide.', { field: 'code' });
    }
    if (name.length < 2) {
      throw Errors.badRequest('VALIDATION_ERROR', 'name zone invalide.', { field: 'name' });
    }
    if (zoneType !== 'AMP' && zoneType !== 'BAND_6NM') {
      throw Errors.badRequest('VALIDATION_ERROR', 'zone_type invalide (AMP | BAND_6NM).', {
        field: 'zone_type',
      });
    }

    const geometry = validateAndNormalizeZoneGeometry(body.geometry);
    if (!geometry) {
      throw Errors.badRequest(
        'INVALID_GEOJSON_POLYGON',
        'Géométrie GeoJSON invalide, non fermée ou auto-intersectante.',
        { field: 'geometry' },
      );
    }

    const defaultProhibited: VesselType[] =
      zoneType === 'AMP' ? ['PIROGUE', 'CHALUTIER'] : ['CHALUTIER'];
    let prohibited: VesselType[] = defaultProhibited;
    if (Array.isArray(body.prohibited_vessel_types)) {
      const parsed = body.prohibited_vessel_types.filter(
        (v): v is VesselType =>
          typeof v === 'string' && (VESSEL_TYPES as readonly string[]).includes(v),
      );
      if (parsed.length === 0) {
        throw Errors.badRequest('VALIDATION_ERROR', 'prohibited_vessel_types invalide.');
      }
      prohibited = parsed;
    }

    const created = await this.repos.createProtectedZone({
      code,
      name,
      zoneType: zoneType as ProtectedZoneType,
      geometry,
      prohibitedVesselTypes: prohibited,
      description,
      createdBy: actor.id,
    });

    await this.audit.record({
      actorId: actor.id,
      actorRole: actor.role,
      action: 'PROTECTED_ZONE_CREATED',
      entityType: 'protected_zone',
      entityId: created.id,
      httpMethod: 'POST',
      httpPath: '/api/zones/protected',
      statusCode: 201,
      ipAddress,
      metadata: { code: created.code, zone_type: created.zoneType },
    });

    return toProtectedZoneDto(created);
  }

  public async updateProtectedZone(
    actor: AuthenticatedUser,
    id: string,
    rawBody: unknown,
    ipAddress: string | null,
  ): Promise<ProtectedZoneDto> {
    if (actor.role !== 'ADMIN') {
      throw Errors.forbidden(
        'FORBIDDEN_ROLE',
        'Seul un administrateur peut modifier une zone protégée.',
      );
    }

    const existing = await this.repos.findProtectedZoneById(id);
    if (!existing) {
      throw Errors.notFound('ZONE_NOT_FOUND', 'Zone protégée introuvable.');
    }

    const body = (rawBody && typeof rawBody === 'object' ? rawBody : {}) as Record<string, unknown>;
    const patch: {
      name?: string;
      geometry?: ReturnType<typeof validateAndNormalizeZoneGeometry> extends infer G
        ? Exclude<G, null>
        : never;
      prohibitedVesselTypes?: VesselType[];
      description?: string;
      isActive?: boolean;
    } = {};

    if (body.name !== undefined) {
      if (typeof body.name !== 'string' || body.name.trim().length < 2) {
        throw Errors.badRequest('VALIDATION_ERROR', 'name invalide.', { field: 'name' });
      }
      patch.name = body.name.trim();
    }
    if (body.geometry !== undefined) {
      const normalized = validateAndNormalizeZoneGeometry(body.geometry);
      if (!normalized) {
        throw Errors.badRequest(
          'INVALID_GEOJSON_POLYGON',
          'Géométrie GeoJSON invalide, non fermée ou auto-intersectante.',
          { field: 'geometry' },
        );
      }
      patch.geometry = normalized;
    }
    if (body.prohibited_vessel_types !== undefined) {
      if (!Array.isArray(body.prohibited_vessel_types)) {
        throw Errors.badRequest('VALIDATION_ERROR', 'prohibited_vessel_types invalide.');
      }
      const parsed = body.prohibited_vessel_types.filter(
        (v): v is VesselType =>
          typeof v === 'string' && (VESSEL_TYPES as readonly string[]).includes(v),
      );
      if (parsed.length === 0) {
        throw Errors.badRequest('VALIDATION_ERROR', 'prohibited_vessel_types invalide.');
      }
      patch.prohibitedVesselTypes = parsed;
    }
    if (body.description !== undefined) {
      patch.description = typeof body.description === 'string' ? body.description.trim() : '';
    }
    if (body.is_active !== undefined) {
      if (typeof body.is_active !== 'boolean') {
        throw Errors.badRequest('VALIDATION_ERROR', 'is_active doit être un booléen.');
      }
      patch.isActive = body.is_active;
    }

    const updated = await this.repos.updateProtectedZone(id, patch);
    if (!updated) {
      throw Errors.notFound('ZONE_NOT_FOUND', 'Zone protégée introuvable.');
    }

    await this.audit.record({
      actorId: actor.id,
      actorRole: actor.role,
      action: 'PROTECTED_ZONE_UPDATED',
      entityType: 'protected_zone',
      entityId: updated.id,
      httpMethod: 'PATCH',
      httpPath: `/api/zones/protected/${id}`,
      statusCode: 200,
      ipAddress,
      metadata: { is_active: updated.isActive, code: updated.code },
    });

    return toProtectedZoneDto(updated);
  }
}
