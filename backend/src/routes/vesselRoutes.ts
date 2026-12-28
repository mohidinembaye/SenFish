import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { VesselService } from '../services/vesselService.js';
import type { IotService } from '../services/iotService.js';

export function registerVesselRoutes(
  app: FastifyInstance,
  vesselService: VesselService,
  iotService: IotService,
  requireAuth: (request: FastifyRequest, reply: FastifyReply) => Promise<void>,
): void {
  app.post('/api/vessels', { preHandler: [requireAuth] }, async (request, reply) => {
    const vessel = await vesselService.create(request.authUser!, request.body, request.ip || null);
    return reply.status(201).send(vessel);
  });

  app.get('/api/vessels', { preHandler: [requireAuth] }, async (request, reply) => {
    const query = (request.query ?? {}) as { vessel_type?: string; home_port_code?: string };
    const vessels = await vesselService.list(request.authUser!, query);
    return reply.status(200).send({ items: vessels, total: vessels.length });
  });

  app.get('/api/vessels/:id', { preHandler: [requireAuth] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const vessel = await vesselService.getById(request.authUser!, id);
    return reply.status(200).send(vessel);
  });

  app.patch('/api/vessels/:id', { preHandler: [requireAuth] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const vessel = await vesselService.update(request.authUser!, id, request.body, request.ip || null);
    return reply.status(200).send(vessel);
  });

  app.get('/api/vessels/:id/telemetry', { preHandler: [requireAuth] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const query = (request.query ?? {}) as { from?: string; to?: string; limit?: string };
    const positions = await iotService.listVesselTelemetry(request.authUser!, id, query);
    return reply.status(200).send({ items: positions, total: positions.length });
  });
}
