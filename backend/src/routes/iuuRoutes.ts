import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { IuuService } from '../services/iuuService.js';

export function registerIuuRoutes(
  app: FastifyInstance,
  iuuService: IuuService,
  requireAuth: (request: FastifyRequest, reply: FastifyReply) => Promise<void>,
): void {
  app.get('/api/iuu/alerts', { preHandler: [requireAuth] }, async (request, reply) => {
    const query = (request.query ?? {}) as {
      status?: string;
      alert_type?: string;
      vessel_id?: string;
    };
    const items = await iuuService.listAlerts(request.authUser!, query);
    return reply.status(200).send({ items, total: items.length });
  });

  app.get('/api/iuu/alerts/:id', { preHandler: [requireAuth] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const alert = await iuuService.getAlertById(request.authUser!, id);
    return reply.status(200).send(alert);
  });

  app.patch('/api/iuu/alerts/:id/status', { preHandler: [requireAuth] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const alert = await iuuService.updateAlertStatus(
      request.authUser!,
      id,
      request.body,
      request.ip || null,
    );
    return reply.status(200).send(alert);
  });
}
