import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { LotService } from '../services/lotService.js';

export function registerLotRoutes(
  app: FastifyInstance,
  lotService: LotService,
  requireAuth: (request: FastifyRequest, reply: FastifyReply) => Promise<void>,
): void {
  app.post('/api/lots', { preHandler: [requireAuth] }, async (request, reply) => {
    const lot = await lotService.createLot(request.authUser!, request.body, request.ip || null);
    return reply.status(201).send(lot);
  });

  app.get('/api/lots', { preHandler: [requireAuth] }, async (request, reply) => {
    const query = (request.query ?? {}) as {
      status?: string;
      cold_chain_status?: string;
      species_code?: string;
      vessel_id?: string;
    };
    const items = await lotService.listLots(request.authUser!, query);
    return reply.status(200).send({ items, total: items.length });
  });

  app.get('/api/lots/:lotCode', { preHandler: [requireAuth] }, async (request, reply) => {
    const { lotCode } = request.params as { lotCode: string };
    const lot = await lotService.getLot(request.authUser!, lotCode);
    return reply.status(200).send(lot);
  });

  app.post(
    '/api/lots/:lotCode/transitions',
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const { lotCode } = request.params as { lotCode: string };
      const result = await lotService.transitionLot(
        request.authUser!,
        lotCode,
        request.body,
        request.ip || null,
      );
      return reply.status(201).send(result);
    },
  );

  // Append-only #2: traceability_events (PUT/PATCH/DELETE bloqués en 405)
  app.get('/api/lots/:lotCode/events', { preHandler: [requireAuth] }, async (request, reply) => {
    const { lotCode } = request.params as { lotCode: string };
    const items = await lotService.listLotEvents(request.authUser!, lotCode);
    return reply.status(200).send({ items, total: items.length });
  });

  // Append-only #3: cold_chain_readings (PUT/PATCH/DELETE bloqués en 405)
  app.post(
    '/api/lots/:lotCode/cold-chain',
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const { lotCode } = request.params as { lotCode: string };
      const reading = await lotService.recordColdChainManual(
        request.authUser!,
        lotCode,
        request.body,
        request.ip || null,
      );
      return reply.status(201).send(reading);
    },
  );

  app.get(
    '/api/lots/:lotCode/cold-chain',
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const { lotCode } = request.params as { lotCode: string };
      const result = await lotService.listLotColdChain(request.authUser!, lotCode);
      return reply.status(200).send(result);
    },
  );

  // Vérification publique QR Code sans PII (VISITEUR sans JWT)
  app.get('/api/public/traceability/:lotCode', async (request, reply) => {
    const { lotCode } = request.params as { lotCode: string };
    const dto = await lotService.getPublicTraceability(lotCode);
    return reply.status(200).send(dto);
  });
}
