import Fastify, { type FastifyInstance } from 'fastify';
import cors from '@fastify/cors';
import type { AppConfig } from './config/env.js';
import type { IRepositoryRegistry } from './repositories/interfaces.js';
import { MemoryRepositoryRegistry } from './repositories/memory/memoryRepositories.js';
import { PostgresRepositoryRegistry } from './repositories/postgres/postgresRepositories.js';
import { InMemoryReplayCache } from './iot/replayCache.js';
import { JwtService } from './services/jwtService.js';
import { AuditService } from './services/auditService.js';
import { AuthService } from './services/authService.js';
import { VesselService } from './services/vesselService.js';
import { IotService } from './services/iotService.js';
import { SseHub } from './services/sseHub.js';
import { ZoneService } from './services/zoneService.js';
import { IuuService } from './services/iuuService.js';
import { SafetyService } from './services/safetyService.js';
import { SosService } from './services/sosService.js';
import {
  DeterministicOceanAdapter,
  type IOceanConditionProvider,
} from './adapters/oceanAdapter.js';
import {
  createMediaStorageFromEnv,
  MemoryMediaStorage,
  type IMediaStorage,
} from './adapters/mediaStorage.js';
import { MediaService } from './services/mediaService.js';
import { LotService } from './services/lotService.js';
import { FishingZoneService } from './services/fishingZoneService.js';
import { MarketService } from './services/marketService.js';
import { AdminService } from './services/adminService.js';
import { registerMethodGuard405 } from './plugins/methodGuard405.js';
import { createAuthPreHandler, createSseAuthPreHandler } from './plugins/authGuard.js';
import { registerErrorHandler } from './plugins/errorHandler.js';
import { registerHealthRoutes } from './routes/healthRoutes.js';
import { registerAuthRoutes } from './routes/authRoutes.js';
import { registerVesselRoutes } from './routes/vesselRoutes.js';
import { registerIotRoutes } from './routes/iotRoutes.js';
import { registerAuditRoutes } from './routes/auditRoutes.js';
import { registerSseRoutes } from './routes/sseRoutes.js';
import { registerSafetyRoutes } from './routes/safetyRoutes.js';
import { registerSosRoutes } from './routes/sosRoutes.js';
import { registerZoneRoutes } from './routes/zoneRoutes.js';
import { registerIuuRoutes } from './routes/iuuRoutes.js';
import { registerMediaRoutes } from './routes/mediaRoutes.js';
import { registerLotRoutes } from './routes/lotRoutes.js';
import { registerFishingZoneRoutes } from './routes/fishingZoneRoutes.js';
import { registerMarketRoutes } from './routes/marketRoutes.js';
import { registerAdminRoutes } from './routes/adminRoutes.js';

export interface BuildAppOptions {
  config: AppConfig;
  repos?: IRepositoryRegistry;
  oceanProvider?: IOceanConditionProvider;
  mediaStorage?: IMediaStorage;
  logger?: boolean;
}

export interface SenFishApp {
  app: FastifyInstance;
  repos: IRepositoryRegistry;
  jwt: JwtService;
  sseHub: SseHub;
}

export async function buildApp(options: BuildAppOptions): Promise<SenFishApp> {
  const { config } = options;

  const repos: IRepositoryRegistry =
    options.repos ??
    (config.dbMode === 'postgres'
      ? new PostgresRepositoryRegistry(config.databaseUrl!)
      : new MemoryRepositoryRegistry());

  const app = Fastify({
    logger: options.logger ?? false,
    bodyLimit: 10 * 1024 * 1024, // marge pour permettre la validation RBAC avant 413 (> 5 Mo)
  });

  // Redaction sécurisée et en-têtes défensifs OWASP
  app.addHook('onSend', async (_request, reply, payload) => {
    reply.header('X-Content-Type-Options', 'nosniff');
    reply.header('X-Frame-Options', 'DENY');
    reply.header('Referrer-Policy', 'strict-origin-when-cross-origin');
    return payload;
  });

  await app.register(cors, {
    origin: config.corsOrigins.length > 0 ? config.corsOrigins : true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  });

  // Capture exacte du corps brut UTF-8 pour la vérification HMAC-SHA256 IoT
  app.removeContentTypeParser('application/json');
  app.addContentTypeParser('application/json', { parseAs: 'buffer' }, (req, body, done) => {
    const buf = Buffer.isBuffer(body) ? body : Buffer.from(body ?? '', 'utf8');
    req.rawBody = buf;
    if (buf.length === 0) {
      done(null, {});
      return;
    }
    try {
      const parsed: unknown = JSON.parse(buf.toString('utf8'));
      done(null, parsed);
    } catch {
      const err = new Error('JSON invalide.') as Error & { statusCode?: number };
      err.statusCode = 400;
      done(err, undefined);
    }
  });

  // Parseur brut pour multipart/form-data (upload médias MinIO sans dépendance externe)
  app.addContentTypeParser('multipart/form-data', { parseAs: 'buffer' }, (req, body, done) => {
    const buf = Buffer.isBuffer(body) ? body : Buffer.from(body ?? '');
    req.rawBody = buf;
    done(null, buf);
  });

  // 1. Garde 405 Method Not Allowed AVANT toute authentification (RM-03 / RM-09)
  registerMethodGuard405(app);

  // 2. Gestionnaire d'erreurs canonique
  registerErrorHandler(app);

  // 3. Instanciation des services
  const jwt = new JwtService(config.jwtSecret, config.jwtExpiresInSec);
  const replayCache = new InMemoryReplayCache();
  const sseHub = new SseHub();
  const oceanProvider = options.oceanProvider ?? new DeterministicOceanAdapter();
  const auditService = new AuditService(repos);
  const authService = new AuthService(repos, jwt, auditService);
  const vesselService = new VesselService(repos, auditService);
  const zoneService = new ZoneService(repos, auditService);
  const iuuService = new IuuService(repos, auditService, sseHub);
  const safetyService = new SafetyService(repos, oceanProvider, sseHub, iuuService, auditService);
  const sosService = new SosService(repos, auditService, sseHub);
  const iotService = new IotService(repos, config, replayCache, auditService, {
    safetyService,
    iuuService,
    sseHub,
  });
  const requireAuth = createAuthPreHandler(jwt, repos);
  const requireSseAuth = createSseAuthPreHandler(jwt, repos);

  const mediaStorage: IMediaStorage =
    options.mediaStorage ??
    (config.dbMode === 'postgres' ? createMediaStorageFromEnv() : new MemoryMediaStorage());
  const mediaService = new MediaService(repos, mediaStorage, auditService);
  const lotService = new LotService(repos, auditService, sseHub);
  const fishingZoneService = new FishingZoneService(repos, oceanProvider);
  const marketService = new MarketService(repos, auditService);
  const adminService = new AdminService(repos, auditService);

  // 4. Enregistrement des routes Lot 1, Lot 2, Lot 3 & Lot 4
  registerHealthRoutes(app, repos, config);
  registerAuthRoutes(app, authService, requireAuth);
  registerVesselRoutes(app, vesselService, iotService, requireAuth);
  registerIotRoutes(app, iotService, requireAuth, sosService, lotService);
  registerAuditRoutes(app, auditService, requireAuth);
  registerSseRoutes(app, sseHub, requireSseAuth);
  registerSafetyRoutes(app, safetyService, requireAuth);
  registerSosRoutes(app, sosService, requireAuth);
  registerZoneRoutes(app, zoneService, requireAuth);
  registerIuuRoutes(app, iuuService, requireAuth);
  registerMediaRoutes(app, mediaService, requireAuth);
  registerLotRoutes(app, lotService, requireAuth);
  registerFishingZoneRoutes(app, fishingZoneService, requireAuth);
  registerMarketRoutes(app, marketService, requireAuth);
  registerAdminRoutes(app, adminService, requireAuth);

  app.addHook('onClose', async () => {
    sseHub.closeAll();
    await repos.close();
  });

  return { app, repos, jwt, sseHub };
}
