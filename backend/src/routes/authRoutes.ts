import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { AuthService } from '../services/authService.js';

export function registerAuthRoutes(
  app: FastifyInstance,
  authService: AuthService,
  requireAuth: (request: FastifyRequest, reply: FastifyReply) => Promise<void>,
): void {
  app.post('/api/auth/register', async (request, reply) => {
    const result = await authService.register(request.body, {
      ipAddress: request.ip || null,
      httpMethod: 'POST',
      httpPath: '/api/auth/register',
    });
    return reply.status(201).send(result);
  });

  app.post('/api/auth/login', async (request, reply) => {
    const result = await authService.login(request.body, {
      ipAddress: request.ip || null,
      httpMethod: 'POST',
      httpPath: '/api/auth/login',
    });
    return reply.status(200).send(result);
  });

  app.get('/api/auth/me', { preHandler: [requireAuth] }, async (request, reply) => {
    const user = await authService.getMe(request.authUser!);
    return reply.status(200).send(user);
  });
}
