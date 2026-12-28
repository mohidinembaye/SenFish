import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { ZoneService } from '../services/zoneService.js';

export function registerZoneRoutes(
  app: FastifyInstance,
  zoneService: ZoneService,
  requireAuth: (request: FastifyRequest, reply: FastifyReply) => Promise<void>,
): void {
  app.get('/api/zones/protected', { preHandler: [requireAuth] }, async (request, reply) => {
    const query = (request.query ?? {}) as { active_only?: string };
    const items = await zoneService.listProtectedZones(query.active_only === 'true');
    return reply.status(200).send({ items, total: items.length });
  });

  app.post('/api/zones/protected', { preHandler: [requireAuth] }, async (request, reply) => {
    const created = await zoneService.createProtectedZone(
      request.authUser!,
      request.body,
      request.ip || null,
    );
    return reply.status(201).send(created);
  });

  app.patch('/api/zones/protected/:id', { preHandler: [requireAuth] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const updated = await zoneService.updateProtectedZone(
      request.authUser!,
      id,
      request.body,
      request.ip || null,
    );
    return reply.status(200).send(updated);
  });
}
