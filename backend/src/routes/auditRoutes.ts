import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { Errors } from '../domain/errors.js';
import { requireRoles } from '../plugins/authGuard.js';
import type { AuditService } from '../services/auditService.js';

export function registerAuditRoutes(
  app: FastifyInstance,
  auditService: AuditService,
  requireAuth: (request: FastifyRequest, reply: FastifyReply) => Promise<void>,
): void {
  app.get(
    '/api/audit-logs',
    { preHandler: [requireAuth, requireRoles(['ADMIN'])] },
    async (request, reply) => {
      const q = (request.query ?? {}) as {
        actor_id?: string;
        action?: string;
        entity_type?: string;
        from?: string;
        to?: string;
        limit?: string;
        offset?: string;
      };

      const from = q.from ? new Date(q.from) : undefined;
      const to = q.to ? new Date(q.to) : undefined;
      if (from && Number.isNaN(from.getTime())) {
        throw Errors.badRequest('VALIDATION_ERROR', 'Paramètre from invalide.');
      }
      if (to && Number.isNaN(to.getTime())) {
        throw Errors.badRequest('VALIDATION_ERROR', 'Paramètre to invalide.');
      }

      const rawLimit = q.limit ? Number(q.limit) : 50;
      const rawOffset = q.offset ? Number(q.offset) : 0;
      const limit = Number.isInteger(rawLimit) && rawLimit > 0 ? Math.min(rawLimit, 500) : 50;
      const offset = Number.isInteger(rawOffset) && rawOffset >= 0 ? rawOffset : 0;

      const items = await auditService.list({
        actorId: q.actor_id,
        action: q.action,
        entityType: q.entity_type,
        from,
        to,
        limit,
        offset,
      });

      return reply.status(200).send({ items, total: items.length, limit, offset });
    },
  );
}
