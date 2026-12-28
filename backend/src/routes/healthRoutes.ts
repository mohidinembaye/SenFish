import type { FastifyInstance } from 'fastify';
import type { IRepositoryRegistry } from '../repositories/interfaces.js';
import type { AppConfig } from '../config/env.js';

export function registerHealthRoutes(
  app: FastifyInstance,
  repos: IRepositoryRegistry,
  config: AppConfig,
): void {
  app.get('/api/health', async (_request, reply) => {
    const dbHealth = await repos.healthCheck();
    const isOk = dbHealth.database === 'ok';
    return reply.status(isOk ? 200 : 503).send({
      status: isOk ? 'ok' : 'degraded',
      storage_mode: config.dbMode,
      database: dbHealth.database,
      postgis: dbHealth.postgis,
      minio: 'configured',
      mqtt: 'configured',
      timestamp: new Date().toISOString(),
    });
  });
}
