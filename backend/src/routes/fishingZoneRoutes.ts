import type { FastifyInstance, preHandlerAsyncHookHandler } from 'fastify';
import { requireRoles } from '../plugins/authGuard.js';
import type { FishingZoneService } from '../services/fishingZoneService.js';

const ALL_AUTH_ROLES = [
  'ADMIN',
  'AUTORITE_MARITIME',
  'PECHEUR',
  'INSPECTEUR_HALIEUTIQUE',
] as const;

export function registerFishingZoneRoutes(
  app: FastifyInstance,
  fishingZoneService: FishingZoneService,
  requireAuth: preHandlerAsyncHookHandler,
): void {
  app.get(
    '/api/reference/species',
    { preHandler: [requireAuth, requireRoles(ALL_AUTH_ROLES)] },
    async (_request, reply) => {
      const species = await fishingZoneService.listSpecies();
      return reply.status(200).send({ species });
    },
  );

  app.get(
    '/api/reference/landing-sites',
    { preHandler: [requireAuth, requireRoles(ALL_AUTH_ROLES)] },
    async (_request, reply) => {
      const landingSites = await fishingZoneService.listLandingSites();
      return reply.status(200).send({ landing_sites: landingSites });
    },
  );

  app.get(
    '/api/fishing-zones/ocean-conditions',
    { preHandler: [requireAuth, requireRoles(ALL_AUTH_ROLES)] },
    async (request, reply) => {
      const query = (request.query ?? {}) as {
        lat?: string;
        lon?: string;
        region?: string;
      };
      const lat = query.lat !== undefined && query.lat !== '' ? Number(query.lat) : undefined;
      const lon = query.lon !== undefined && query.lon !== '' ? Number(query.lon) : undefined;
      const result = await fishingZoneService.getOceanConditions({
        lat,
        lon,
        region: query.region,
      });
      return reply.status(200).send(result);
    },
  );

  app.get(
    '/api/fishing-zones/forecast',
    { preHandler: [requireAuth, requireRoles(ALL_AUTH_ROLES)] },
    async (request, reply) => {
      const query = (request.query ?? {}) as {
        species?: string;
        region?: string;
      };
      const result = await fishingZoneService.getFishingZoneForecast({
        speciesCode: query.species,
        region: query.region,
      });
      return reply.status(200).send(result);
    },
  );
}
