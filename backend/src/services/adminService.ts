import { Errors } from '../domain/errors.js';
import {
  toThresholdMetaDto,
  toUserPublicDto,
  type AuthenticatedUser,
  type ThresholdMetaDto,
  type UserPublicDto,
  type UserRole,
} from '../domain/types.js';
import type { IRepositoryRegistry } from '../repositories/interfaces.js';
import type { AuditService } from './auditService.js';

export interface AdminRequestMeta {
  method: string;
  path: string;
  ip: string | null;
}

export class AdminService {
  constructor(
    private readonly repos: IRepositoryRegistry,
    private readonly auditService: AuditService,
  ) {}

  public async listUsers(): Promise<UserPublicDto[]> {
    const users = await this.repos.listUsers();
    return users.map(toUserPublicDto);
  }

  public async updateUserRole(
    actor: AuthenticatedUser,
    targetUserId: string,
    newRole: UserRole,
    ctx: AdminRequestMeta,
  ): Promise<UserPublicDto> {
    const target = await this.repos.findUserById(targetUserId);
    if (!target) {
      throw Errors.notFound('USER_NOT_FOUND', 'Utilisateur introuvable.');
    }

    if (target.role === 'ADMIN' && target.isActive && newRole !== 'ADMIN') {
      const activeAdmins = await this.repos.countActiveAdmins();
      if (activeAdmins <= 1) {
        throw Errors.conflict(
          'LAST_ACTIVE_ADMIN_PROTECTED',
          'Impossible de rétrograder le dernier compte ADMIN actif.',
        );
      }
    }

    const updated = await this.repos.updateUserRole(target.id, newRole);
    if (!updated) {
      throw Errors.notFound('USER_NOT_FOUND', 'Utilisateur introuvable.');
    }

    await this.auditService.record({
      actorId: actor.id,
      actorRole: actor.role,
      action: 'ADMIN_USER_ROLE_UPDATED',
      entityType: 'user',
      entityId: updated.id,
      httpMethod: ctx.method,
      httpPath: ctx.path,
      statusCode: 200,
      ipAddress: ctx.ip,
      metadata: {
        previous_role: target.role,
        new_role: updated.role,
      },
    });

    return toUserPublicDto(updated);
  }

  public async updateUserStatus(
    actor: AuthenticatedUser,
    targetUserId: string,
    isActive: boolean,
    ctx: AdminRequestMeta,
  ): Promise<UserPublicDto> {
    const target = await this.repos.findUserById(targetUserId);
    if (!target) {
      throw Errors.notFound('USER_NOT_FOUND', 'Utilisateur introuvable.');
    }

    if (target.role === 'ADMIN' && target.isActive && !isActive) {
      const activeAdmins = await this.repos.countActiveAdmins();
      if (activeAdmins <= 1) {
        throw Errors.conflict(
          'LAST_ACTIVE_ADMIN_PROTECTED',
          'Impossible de désactiver le dernier compte ADMIN actif.',
        );
      }
    }

    const updated = await this.repos.updateUserStatus(target.id, isActive);
    if (!updated) {
      throw Errors.notFound('USER_NOT_FOUND', 'Utilisateur introuvable.');
    }

    await this.auditService.record({
      actorId: actor.id,
      actorRole: actor.role,
      action: 'ADMIN_USER_STATUS_UPDATED',
      entityType: 'user',
      entityId: updated.id,
      httpMethod: ctx.method,
      httpPath: ctx.path,
      statusCode: 200,
      ipAddress: ctx.ip,
      metadata: {
        previous_is_active: target.isActive,
        new_is_active: updated.isActive,
      },
    });

    return toUserPublicDto(updated);
  }

  public async listThresholds(): Promise<ThresholdMetaDto[]> {
    const defs = await this.repos.listThresholdDefinitions();
    return defs.map(toThresholdMetaDto);
  }

  public async updateThreshold(
    actor: AuthenticatedUser,
    key: string,
    newValue: number,
    ctx: AdminRequestMeta,
  ): Promise<ThresholdMetaDto> {
    const existing = await this.repos.getThresholdDefinition(key);
    if (!existing) {
      throw Errors.notFound('THRESHOLD_NOT_FOUND', `Seuil métier inconnu : "${key}".`);
    }

    if (!Number.isFinite(newValue) || newValue < existing.minAllowed || newValue > existing.maxAllowed) {
      throw Errors.badRequest(
        'THRESHOLD_OUT_OF_BOUNDS',
        `La valeur du seuil "${key}" doit être comprise entre ${existing.minAllowed} et ${existing.maxAllowed} ${existing.unit}.`,
        {
          min_allowed: existing.minAllowed,
          max_allowed: existing.maxAllowed,
          unit: existing.unit,
        },
      );
    }

    const updated = await this.repos.updateThreshold(key, newValue, actor.id);
    if (!updated) {
      throw Errors.notFound('THRESHOLD_NOT_FOUND', `Seuil métier inconnu : "${key}".`);
    }

    await this.auditService.record({
      actorId: actor.id,
      actorRole: actor.role,
      action: 'THRESHOLD_UPDATED',
      entityType: 'config_threshold',
      entityId: key,
      httpMethod: ctx.method,
      httpPath: ctx.path,
      statusCode: 200,
      ipAddress: ctx.ip,
      metadata: {
        old_value: existing.valueNumeric,
        new_value: updated.valueNumeric,
        unit: updated.unit,
      },
    });

    return toThresholdMetaDto(updated);
  }
}
