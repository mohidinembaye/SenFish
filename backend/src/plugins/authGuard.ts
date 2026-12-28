import type { FastifyReply, FastifyRequest } from 'fastify';
import type { AuthenticatedUser, UserRole } from '../domain/types.js';
import { Errors } from '../domain/errors.js';
import type { JwtService } from '../services/jwtService.js';
import type { IRepositoryRegistry } from '../repositories/interfaces.js';

declare module 'fastify' {
  interface FastifyRequest {
    authUser?: AuthenticatedUser;
    rawBody?: Buffer;
  }
}

export function createAuthPreHandler(jwt: JwtService, repos: IRepositoryRegistry) {
  return async function requireAuth(
    request: FastifyRequest,
    _reply: FastifyReply,
  ): Promise<void> {
    const authHeader = request.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw Errors.unauthorized('AUTH_HEADER_MISSING', 'Authentification Bearer JWT requise.');
    }
    const token = authHeader.slice('Bearer '.length).trim();
    if (!token) {
      throw Errors.unauthorized('INVALID_TOKEN', 'Jeton JWT manquant.');
    }

    const claims = jwt.verify(token);
    const user = await repos.findUserById(claims.sub);
    if (!user || !user.isActive) {
      throw Errors.unauthorized('INVALID_TOKEN', 'Compte inexistant ou désactivé.');
    }

    request.authUser = {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
      isActive: user.isActive,
    };
  };
}

/**
 * Auth SSE supportant Authorization: Bearer ET ?token= pour EventSource navigateur.
 */
export function createSseAuthPreHandler(jwt: JwtService, repos: IRepositoryRegistry) {
  return async function requireSseAuth(
    request: FastifyRequest,
    _reply: FastifyReply,
  ): Promise<void> {
    let token: string | null = null;
    const authHeader = request.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      token = authHeader.slice('Bearer '.length).trim() || null;
    }
    if (!token) {
      const q = (request.query ?? {}) as { token?: unknown };
      if (typeof q.token === 'string' && q.token.trim().length > 0) {
        token = q.token.trim();
      }
    }
    if (!token) {
      throw Errors.unauthorized('AUTH_HEADER_MISSING', 'Authentification JWT requise pour SSE.');
    }

    const claims = jwt.verify(token);
    const user = await repos.findUserById(claims.sub);
    if (!user || !user.isActive) {
      throw Errors.unauthorized('INVALID_TOKEN', 'Compte inexistant ou désactivé.');
    }

    request.authUser = {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
      isActive: user.isActive,
    };
  };
}

export function requireRoles(allowed: readonly UserRole[]) {
  return async function checkRoles(
    request: FastifyRequest,
    _reply: FastifyReply,
  ): Promise<void> {
    const user = request.authUser;
    if (!user) {
      throw Errors.unauthorized();
    }
    if (!allowed.includes(user.role)) {
      throw Errors.forbidden('FORBIDDEN_ROLE', 'Privilèges insuffisants pour cette ressource.');
    }
  };
}
