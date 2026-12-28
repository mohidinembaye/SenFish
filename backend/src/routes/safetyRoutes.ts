import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { SafetyService } from '../services/safetyService.js';

export function registerSafetyRoutes(
  app: FastifyInstance,
  safetyService: SafetyService,
  requireAuth: (request: FastifyRequest, reply: FastifyReply) => Promise<void>,
): void {
  app.get('/api/safety/anomalies', { preHandler: [requireAuth] }, async (request, reply) => {
    const query = (request.query ?? {}) as {
      vessel_id?: string;
      anomaly_type?: string;
      active_only?: string;
    };
    const items = await safetyService.listAnomalies(request.authUser!, query);
    return reply.status(200).send({ items, total: items.length });
  });

  app.post(
    '/api/safety/evaluate-silence',
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const result = await safetyService.evaluateSilence(
        request.authUser!,
        new Date(),
        request.ip || null,
      );
      return reply.status(200).send(result);
    },
  );
}
