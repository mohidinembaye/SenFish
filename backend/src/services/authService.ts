import {
  PRIVILEGED_ROLES,
  toUserPublicDto,
  USER_ROLES,
  type AuthenticatedUser,
  type UserPublicDto,
} from '../domain/types.js';
import { Errors } from '../domain/errors.js';
import type { IRepositoryRegistry } from '../repositories/interfaces.js';
import { hashPassword, verifyPassword } from './passwordService.js';
import type { JwtService } from './jwtService.js';
import type { AuditService } from './auditService.js';

export interface RegisterRequestContext {
  ipAddress: string | null;
  httpMethod: string;
  httpPath: string;
}

// Hash factice pré-calculé (sans secret en dur) pour éviter l'oracle temporel sur email inconnu.
let dummyHashPromise: Promise<string> | null = null;
function getDummyHash(): Promise<string> {
  if (!dummyHashPromise) {
    dummyHashPromise = hashPassword('senfish-non-existent-account-timing-guard');
  }
  return dummyHashPromise;
}

export class AuthService {
  constructor(
    private readonly repos: IRepositoryRegistry,
    private readonly jwt: JwtService,
    private readonly audit: AuditService,
  ) {}

  public async register(
    rawBody: unknown,
    ctx: RegisterRequestContext,
  ): Promise<{ token: string; expires_in: number; user: UserPublicDto }> {
    const body = (rawBody && typeof rawBody === 'object' ? rawBody : {}) as Record<string, unknown>;

    // Precedence 403 avant 400: rejet immédiat d'auto-attribution d'un rôle privilégié (RM-03 / RM-04)
    if (body.role !== undefined && body.role !== null) {
      if (typeof body.role === 'string' && PRIVILEGED_ROLES.has(body.role.trim().toUpperCase())) {
        await this.audit.record({
          actorId: null,
          actorRole: 'VISITEUR',
          action: 'AUTH_REGISTER_PRIVILEGED_DENIED',
          entityType: 'user',
          entityId: typeof body.email === 'string' ? body.email.trim().toLowerCase() : '',
          httpMethod: ctx.httpMethod,
          httpPath: ctx.httpPath,
          statusCode: 403,
          ipAddress: ctx.ipAddress,
          metadata: { attempted_role: body.role },
        });
        throw Errors.forbidden(
          'PRIVILEGED_ROLE_REGISTRATION_FORBIDDEN',
          'Auto-attribution d\'un rôle privilégié interdite à l\'inscription.',
        );
      }
    }

    // Validation stricte (400)
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    const fullName = typeof body.full_name === 'string' ? body.full_name.trim() : '';
    const phone =
      body.phone === undefined || body.phone === null
        ? null
        : typeof body.phone === 'string'
          ? body.phone.trim() || null
          : undefined;

    if (body.role !== undefined && body.role !== null) {
      if (
        typeof body.role !== 'string' ||
        !(USER_ROLES as readonly string[]).includes(body.role.trim().toUpperCase())
      ) {
        throw Errors.badRequest('VALIDATION_ERROR', 'Rôle inconnu.', { field: 'role' });
      }
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw Errors.badRequest('VALIDATION_ERROR', 'Email invalide.', { field: 'email' });
    }
    if (password.length < 8) {
      throw Errors.badRequest(
        'VALIDATION_ERROR',
        'Le mot de passe doit contenir au moins 8 caractères.',
        { field: 'password' },
      );
    }
    if (fullName.length < 2) {
      throw Errors.badRequest(
        'VALIDATION_ERROR',
        'Le nom complet doit contenir au moins 2 caractères.',
        { field: 'full_name' },
      );
    }
    if (phone === undefined) {
      throw Errors.badRequest('VALIDATION_ERROR', 'Numéro de téléphone invalide.', {
        field: 'phone',
      });
    }

    const passwordHash = await hashPassword(password);
    // Rôle forcé côté serveur à PECHEUR (RM-04)
    const user = await this.repos.createUser({
      email,
      fullName,
      phone,
      role: 'PECHEUR',
      passwordHash,
      isActive: true,
    });

    await this.audit.record({
      actorId: user.id,
      actorRole: user.role,
      action: 'AUTH_REGISTER_SUCCESS',
      entityType: 'user',
      entityId: user.id,
      httpMethod: ctx.httpMethod,
      httpPath: ctx.httpPath,
      statusCode: 201,
      ipAddress: ctx.ipAddress,
      metadata: { role: user.role },
    });

    const token = this.jwt.sign({ sub: user.id, role: user.role });
    return {
      token,
      expires_in: this.jwt.getExpiresInSec(),
      user: toUserPublicDto(user),
    };
  }

  public async login(
    rawBody: unknown,
    ctx: RegisterRequestContext,
  ): Promise<{ token: string; expires_in: number; user: UserPublicDto }> {
    const body = (rawBody && typeof rawBody === 'object' ? rawBody : {}) as Record<string, unknown>;
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body.password === 'string' ? body.password : '';

    if (!email || !password) {
      throw Errors.badRequest('VALIDATION_ERROR', 'Email et mot de passe requis.');
    }

    const user = await this.repos.findUserByEmail(email);
    const hashToCheck = user ? user.passwordHash : await getDummyHash();
    const isPasswordValid = await verifyPassword(password, hashToCheck);

    if (!user || !user.isActive || !isPasswordValid) {
      await this.audit.record({
        actorId: user?.id ?? null,
        actorRole: user?.role ?? 'VISITEUR',
        action: 'AUTH_LOGIN_FAILED',
        entityType: 'user',
        entityId: user?.id ?? email,
        httpMethod: ctx.httpMethod,
        httpPath: ctx.httpPath,
        statusCode: 401,
        ipAddress: ctx.ipAddress,
        metadata: { email },
      });
      throw Errors.unauthorized(
        'INVALID_CREDENTIALS',
        'Identifiants invalides ou compte désactivé.',
      );
    }

    await this.audit.record({
      actorId: user.id,
      actorRole: user.role,
      action: 'AUTH_LOGIN_SUCCESS',
      entityType: 'user',
      entityId: user.id,
      httpMethod: ctx.httpMethod,
      httpPath: ctx.httpPath,
      statusCode: 200,
      ipAddress: ctx.ipAddress,
      metadata: {},
    });

    const token = this.jwt.sign({ sub: user.id, role: user.role });
    return {
      token,
      expires_in: this.jwt.getExpiresInSec(),
      user: toUserPublicDto(user),
    };
  }

  public async getMe(user: AuthenticatedUser): Promise<UserPublicDto> {
    const entity = await this.repos.findUserById(user.id);
    if (!entity || !entity.isActive) {
      throw Errors.unauthorized('INVALID_TOKEN', 'Compte inexistant ou désactivé.');
    }
    return toUserPublicDto(entity);
  }
}
