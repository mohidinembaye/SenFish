import type { FastifyInstance, preHandlerAsyncHookHandler } from 'fastify';
import { z } from 'zod';
import { Errors } from '../domain/errors.js';
import { requireRoles } from '../plugins/authGuard.js';
import type { MarketService } from '../services/marketService.js';

const ALL_AUTH_ROLES = [
  'ADMIN',
  'AUTORITE_MARITIME',
  'PECHEUR',
  'INSPECTEUR_HALIEUTIQUE',
] as const;

const createPriceSchema = z.object({
  species_code: z.string().trim().min(2).max(32),
  landing_site_code: z.string().trim().min(2).max(32),
  price_fcfa_kg: z.number().finite().positive().max(100000),
  volume_kg: z.number().finite().positive().max(1000000).nullable().optional(),
  demand_signal: z.number().finite().min(0).max(100).nullable().optional(),
  observed_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Format de date attendu : YYYY-MM-DD'),
});

export function registerMarketRoutes(
  app: FastifyInstance,
  marketService: MarketService,
  requireAuth: preHandlerAsyncHookHandler,
): void {
  app.post(
    '/api/market/prices',
    { preHandler: [requireAuth, requireRoles(['INSPECTEUR_HALIEUTIQUE', 'ADMIN'])] },
    async (request, reply) => {
      const parsed = createPriceSchema.safeParse(request.body);
      if (!parsed.success) {
        throw Errors.badRequest(
          'VALIDATION_ERROR',
          'Relevé de prix invalide.',
          parsed.error.flatten().fieldErrors,
        );
      }

      const created = await marketService.recordPrice(request.authUser!, parsed.data, {
        method: request.method,
        path: '/api/market/prices',
        ip: request.ip ?? null,
      });

      return reply.status(201).send(created);
    },
  );

  app.get(
    '/api/market/prices/compare',
    { preHandler: [requireAuth, requireRoles(ALL_AUTH_ROLES)] },
    async (request, reply) => {
      const query = (request.query ?? {}) as { species?: string };
      const result = await marketService.comparePrices(query.species);
      return reply.status(200).send(result);
    },
  );

  app.get(
    '/api/market/prices/forecast',
    { preHandler: [requireAuth, requireRoles(ALL_AUTH_ROLES)] },
    async (request, reply) => {
      const query = (request.query ?? {}) as {
        species?: string;
        landing_site?: string;
        horizon?: string;
      };
      const result = await marketService.forecastPrices({
        speciesCode: query.species,
        landingSiteCode: query.landing_site,
        horizonRaw: query.horizon,
      });
      return reply.status(200).send(result);
    },
  );
}
