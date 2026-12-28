import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { SseHub } from '../services/sseHub.js';

export function registerSseRoutes(
  app: FastifyInstance,
  sseHub: SseHub,
  requireSseAuth: (request: FastifyRequest, reply: FastifyReply) => Promise<void>,
): void {
  app.get('/api/events/stream', { preHandler: [requireSseAuth] }, async (request, reply) => {
    const user = request.authUser!;

    reply.hijack();
    const res = reply.raw;
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
      'X-Content-Type-Options': 'nosniff',
    });
    res.flushHeaders?.();

    const clientId = sseHub.addClient(user.id, user.role, res);

    request.raw.on('close', () => {
      sseHub.removeClient(clientId);
    });
  });
}
