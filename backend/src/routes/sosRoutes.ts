import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { SosService } from '../services/sosService.js';

export function registerSosRoutes(
  app: FastifyInstance,
  sosService: SosService,
  requireAuth: (request: FastifyRequest, reply: FastifyReply) => Promise<void>,
): void {
  app.post('/api/sos', { preHandler: [requireAuth] }, async (request, reply) => {
    const sos = await sosService.createManualSos(
      request.authUser!,
      request.body,
      request.ip || null,
    );
    return reply.status(201).send(sos);
  });

  app.get('/api/sos', { preHandler: [requireAuth] }, async (request, reply) => {
    const query = (request.query ?? {}) as { status?: string; vessel_id?: string };
    const items = await sosService.listSos(request.authUser!, query);
    return reply.status(200).send({ items, total: items.length });
  });

  app.get('/api/sos/:id', { preHandler: [requireAuth] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const sos = await sosService.getSosById(request.authUser!, id);
    return reply.status(200).send(sos);
  });

  app.patch('/api/sos/:id/status', { preHandler: [requireAuth] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const sos = await sosService.updateSosStatus(
      request.authUser!,
      id,
      request.body,
      request.ip || null,
    );
    return reply.status(200).send(sos);
  });
}
