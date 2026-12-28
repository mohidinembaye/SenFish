import {
  toVesselDto,
  VESSEL_TYPES,
  type AuthenticatedUser,
  type VesselDto,
  type VesselType,
} from '../domain/types.js';
import { Errors } from '../domain/errors.js';
import type { IRepositoryRegistry } from '../repositories/interfaces.js';
import type { AuditService } from './auditService.js';

export class VesselService {
  constructor(
    private readonly repos: IRepositoryRegistry,
    private readonly audit: AuditService,
  ) {}

  public async create(
    actor: AuthenticatedUser,
    rawBody: unknown,
    ipAddress: string | null,
  ): Promise<VesselDto> {
    // RBAC : seuls PECHEUR et ADMIN peuvent créer
    if (actor.role !== 'PECHEUR' && actor.role !== 'ADMIN') {
      throw Errors.forbidden('FORBIDDEN_ROLE', 'Rôle insuffisant pour enregistrer une embarcation.');
    }

    const body = (rawBody && typeof rawBody === 'object' ? rawBody : {}) as Record<string, unknown>;

    // ABAC / RBAC avant validation 400 (precedence 403 -> 400)
    if (actor.role === 'PECHEUR') {
      if (typeof body.vessel_type === 'string' && body.vessel_type.trim().toUpperCase() === 'CHALUTIER') {
        throw Errors.forbidden(
          'PECHEUR_CHALUTIER_FORBIDDEN',
          'Un pêcheur ne peut enregistrer que des embarcations de type PIROGUE.',
        );
      }
      if (body.owner_id !== undefined && body.owner_id !== null && body.owner_id !== actor.id) {
        throw Errors.forbidden(
          'FORBIDDEN_ABAC_VIOLATION',
          'Un pêcheur ne peut pas créer une embarcation au nom d\'un tiers.',
        );
      }
    }

    // Validation stricte (400)
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const registrationNumber =
      typeof body.registration_number === 'string' ? body.registration_number.trim().toUpperCase() : '';
    const vesselTypeRaw =
      typeof body.vessel_type === 'string' ? body.vessel_type.trim().toUpperCase() : '';
    const homePortCode =
      typeof body.home_port_code === 'string' ? body.home_port_code.trim().toUpperCase() : '';
    const lengthM = Number(body.length_m);
    const crewCapacity = Number(body.crew_capacity);
    const maxRangeNm = body.max_range_nm === undefined ? 15 : Number(body.max_range_nm);

    if (name.length < 2) {
      throw Errors.badRequest('VALIDATION_ERROR', 'Nom d\'embarcation invalide.', { field: 'name' });
    }
    if (registrationNumber.length < 3) {
      throw Errors.badRequest('VALIDATION_ERROR', 'Immatriculation invalide.', {
        field: 'registration_number',
      });
    }
    if (!(VESSEL_TYPES as readonly string[]).includes(vesselTypeRaw)) {
      throw Errors.badRequest('VALIDATION_ERROR', 'Type d\'embarcation invalide.', {
        field: 'vessel_type',
      });
    }
    if (!Number.isFinite(lengthM) || lengthM <= 0 || lengthM > 150) {
      throw Errors.badRequest('VALIDATION_ERROR', 'Longueur invalide (0 < length_m <= 150).', {
        field: 'length_m',
      });
    }
    if (!Number.isInteger(crewCapacity) || crewCapacity < 1 || crewCapacity > 200) {
      throw Errors.badRequest('VALIDATION_ERROR', 'Capacité équipage invalide (1..200).', {
        field: 'crew_capacity',
      });
    }
    if (!Number.isFinite(maxRangeNm) || maxRangeNm <= 0 || maxRangeNm > 500) {
      throw Errors.badRequest('VALIDATION_ERROR', 'Autonomie invalide (0 < max_range_nm <= 500).', {
        field: 'max_range_nm',
      });
    }

    const landingSite = await this.repos.findLandingSiteByCode(homePortCode);
    if (!landingSite) {
      throw Errors.badRequest('VALIDATION_ERROR', 'Port d\'attache inconnu.', {
        field: 'home_port_code',
      });
    }

    const ownerId =
      actor.role === 'ADMIN' && typeof body.owner_id === 'string' && body.owner_id.trim()
        ? body.owner_id.trim()
        : actor.id;

    const vessel = await this.repos.createVessel({
      ownerId,
      registrationNumber,
      name,
      vesselType: vesselTypeRaw as VesselType,
      homePortCode: landingSite.code,
      lengthM,
      crewCapacity,
      maxRangeNm,
    });

    await this.audit.record({
      actorId: actor.id,
      actorRole: actor.role,
      action: 'VESSEL_CREATED',
      entityType: 'vessel',
      entityId: vessel.id,
      httpMethod: 'POST',
      httpPath: '/api/vessels',
      statusCode: 201,
      ipAddress,
      metadata: { registration_number: vessel.registrationNumber, vessel_type: vessel.vesselType },
    });

    return toVesselDto(vessel);
  }

  public async list(
    actor: AuthenticatedUser,
    query: { vessel_type?: string; home_port_code?: string },
  ): Promise<VesselDto[]> {
    const vesselType =
      query.vessel_type && (VESSEL_TYPES as readonly string[]).includes(query.vessel_type.toUpperCase())
        ? (query.vessel_type.toUpperCase() as VesselType)
        : undefined;

    const vessels = await this.repos.listVessels({
      ownerId: actor.role === 'PECHEUR' ? actor.id : undefined,
      vesselType,
      homePortCode: query.home_port_code,
    });

    return vessels.map(toVesselDto);
  }

  public async getById(actor: AuthenticatedUser, id: string): Promise<VesselDto> {
    const vessel = await this.repos.findVesselById(id);
    if (!vessel) {
      throw Errors.notFound('VESSEL_NOT_FOUND', 'Embarcation introuvable.');
    }
    if (actor.role === 'PECHEUR' && vessel.ownerId !== actor.id) {
      throw Errors.forbidden(
        'FORBIDDEN_ABAC_VIOLATION',
        'Accès refusé : cette embarcation appartient à un autre propriétaire.',
      );
    }
    return toVesselDto(vessel);
  }

  public async update(
    actor: AuthenticatedUser,
    id: string,
    rawBody: unknown,
    ipAddress: string | null,
  ): Promise<VesselDto> {
    if (actor.role !== 'PECHEUR' && actor.role !== 'ADMIN') {
      throw Errors.forbidden('FORBIDDEN_ROLE', 'Rôle insuffisant pour modifier une embarcation.');
    }

    const vessel = await this.repos.findVesselById(id);
    if (!vessel) {
      throw Errors.notFound('VESSEL_NOT_FOUND', 'Embarcation introuvable.');
    }

    // ABAC avant validation 400 (precedence 403 -> 400)
    if (actor.role === 'PECHEUR' && vessel.ownerId !== actor.id) {
      throw Errors.forbidden(
        'FORBIDDEN_ABAC_VIOLATION',
        'Accès refusé : cette embarcation appartient à un autre propriétaire.',
      );
    }

    const body = (rawBody && typeof rawBody === 'object' ? rawBody : {}) as Record<string, unknown>;
    if (actor.role === 'PECHEUR') {
      if (body.owner_id !== undefined && body.owner_id !== actor.id) {
        throw Errors.forbidden('FORBIDDEN_ABAC_VIOLATION', 'Modification d\'owner_id interdite.');
      }
      if (body.vessel_type !== undefined && body.vessel_type !== vessel.vesselType) {
        throw Errors.forbidden('FORBIDDEN_ROLE', 'Modification de vessel_type interdite.');
      }
    }

    const updateInput: {
      name?: string;
      homePortCode?: string;
      crewCapacity?: number;
      maxRangeNm?: number;
      isActive?: boolean;
    } = {};

    if (body.name !== undefined) {
      if (typeof body.name !== 'string' || body.name.trim().length < 2) {
        throw Errors.badRequest('VALIDATION_ERROR', 'Nom invalide.', { field: 'name' });
      }
      updateInput.name = body.name;
    }
    if (body.home_port_code !== undefined) {
      if (typeof body.home_port_code !== 'string') {
        throw Errors.badRequest('VALIDATION_ERROR', 'Port invalide.', { field: 'home_port_code' });
      }
      const site = await this.repos.findLandingSiteByCode(body.home_port_code);
      if (!site) {
        throw Errors.badRequest('VALIDATION_ERROR', 'Port d\'attache inconnu.', {
          field: 'home_port_code',
        });
      }
      updateInput.homePortCode = site.code;
    }
    if (body.crew_capacity !== undefined) {
      const crew = Number(body.crew_capacity);
      if (!Number.isInteger(crew) || crew < 1 || crew > 200) {
        throw Errors.badRequest('VALIDATION_ERROR', 'Capacité équipage invalide.', {
          field: 'crew_capacity',
        });
      }
      updateInput.crewCapacity = crew;
    }
    if (body.max_range_nm !== undefined) {
      const range = Number(body.max_range_nm);
      if (!Number.isFinite(range) || range <= 0 || range > 500) {
        throw Errors.badRequest('VALIDATION_ERROR', 'Autonomie invalide.', { field: 'max_range_nm' });
      }
      updateInput.maxRangeNm = range;
    }
    if (body.is_active !== undefined) {
      if (typeof body.is_active !== 'boolean') {
        throw Errors.badRequest('VALIDATION_ERROR', 'is_active doit être booléen.', {
          field: 'is_active',
        });
      }
      updateInput.isActive = body.is_active;
    }

    const updated = await this.repos.updateVessel(id, updateInput);
    if (!updated) {
      throw Errors.notFound('VESSEL_NOT_FOUND', 'Embarcation introuvable.');
    }

    await this.audit.record({
      actorId: actor.id,
      actorRole: actor.role,
      action: 'VESSEL_UPDATED',
      entityType: 'vessel',
      entityId: updated.id,
      httpMethod: 'PATCH',
      httpPath: `/api/vessels/${id}`,
      statusCode: 200,
      ipAddress,
      metadata: { updated_fields: Object.keys(updateInput) },
    });

    return toVesselDto(updated);
  }
}
