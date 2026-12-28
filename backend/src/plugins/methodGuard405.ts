import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { Errors } from '../domain/errors.js';

interface RouteMethodRule {
  pattern: RegExp;
  allowed: string[];
}

/**
 * Registre canonique des méthodes HTTP autorisées (RM-03 / RM-09).
 * Évalué en tout premier (`onRequest`), AVANT l'authentification JWT/HMAC.
 */
const ROUTE_METHOD_RULES: RouteMethodRule[] = [
  { pattern: /^\/api\/health$/, allowed: ['GET'] },
  { pattern: /^\/api\/auth\/register$/, allowed: ['POST'] },
  { pattern: /^\/api\/auth\/login$/, allowed: ['POST'] },
  { pattern: /^\/api\/auth\/me$/, allowed: ['GET'] },
  { pattern: /^\/api\/vessels$/, allowed: ['GET', 'POST'] },
  { pattern: /^\/api\/vessels\/[^/]+$/, allowed: ['GET', 'PATCH'] },
  { pattern: /^\/api\/vessels\/[^/]+\/telemetry$/, allowed: ['GET'] },
  { pattern: /^\/api\/iot\/devices$/, allowed: ['GET', 'POST'] },
  { pattern: /^\/api\/iot\/devices\/[^/]+$/, allowed: ['GET'] },
  { pattern: /^\/api\/iot\/devices\/[^/]+\/revoke$/, allowed: ['POST'] },
  // Append-only #1: telemetry_positions (RM-09)
  { pattern: /^\/api\/iot\/telemetry$/, allowed: ['POST'] },
  { pattern: /^\/api\/telemetry\/[^/]+$/, allowed: ['GET'] },
  // Append-only #2 & #3: traceability_events & cold_chain_readings (RM-09)
  { pattern: /^\/api\/lots\/[^/]+\/events$/, allowed: ['GET'] },
  { pattern: /^\/api\/traceability-events\/[^/]+$/, allowed: ['GET'] },
  { pattern: /^\/api\/lots\/[^/]+\/cold-chain$/, allowed: ['GET', 'POST'] },
  { pattern: /^\/api\/cold-chain\/[^/]+$/, allowed: ['GET'] },
  // Append-only #4: audit_logs (RM-09)
  { pattern: /^\/api\/audit-logs$/, allowed: ['GET'] },
  { pattern: /^\/api\/audit-logs\/[^/]+$/, allowed: ['GET'] },
  // Lot 2 — SSE, Sécurité, SOS, Zones protégées & INN
  { pattern: /^\/api\/events\/stream$/, allowed: ['GET'] },
  { pattern: /^\/api\/safety\/anomalies$/, allowed: ['GET'] },
  { pattern: /^\/api\/safety\/evaluate-silence$/, allowed: ['POST'] },
  { pattern: /^\/api\/sos$/, allowed: ['GET', 'POST'] },
  { pattern: /^\/api\/sos\/[^/]+$/, allowed: ['GET'] },
  { pattern: /^\/api\/sos\/[^/]+\/status$/, allowed: ['PATCH'] },
  { pattern: /^\/api\/iot\/sos$/, allowed: ['POST'] },
  { pattern: /^\/api\/zones\/protected$/, allowed: ['GET', 'POST'] },
  { pattern: /^\/api\/zones\/protected\/[^/]+$/, allowed: ['PATCH'] },
  { pattern: /^\/api\/iuu\/alerts$/, allowed: ['GET'] },
  { pattern: /^\/api\/iuu\/alerts\/[^/]+$/, allowed: ['GET'] },
  { pattern: /^\/api\/iuu\/alerts\/[^/]+\/status$/, allowed: ['PATCH'] },
  // Lot 3 — Médias MinIO, Traçabilité, Chaîne du froid & QR Public
  { pattern: /^\/api\/media\/upload$/, allowed: ['POST'] },
  { pattern: /^\/api\/media\/[^/]+$/, allowed: ['GET'] },
  { pattern: /^\/api\/public\/media\/[^/]+\/photo$/, allowed: ['GET'] },
  { pattern: /^\/api\/lots$/, allowed: ['GET', 'POST'] },
  { pattern: /^\/api\/lots\/[^/]+$/, allowed: ['GET'] },
  { pattern: /^\/api\/lots\/[^/]+\/transitions$/, allowed: ['POST'] },
  { pattern: /^\/api\/iot\/cold-chain$/, allowed: ['POST'] },
  { pattern: /^\/api\/public\/traceability\/[^/]+$/, allowed: ['GET'] },
  // Lot 4 — Zones HSI, Océan, Référentiels, Marché & Administration
  { pattern: /^\/api\/fishing-zones\/forecast$/, allowed: ['GET'] },
  { pattern: /^\/api\/fishing-zones\/ocean-conditions$/, allowed: ['GET'] },
  { pattern: /^\/api\/reference\/species$/, allowed: ['GET'] },
  { pattern: /^\/api\/reference\/landing-sites$/, allowed: ['GET'] },
  { pattern: /^\/api\/market\/prices$/, allowed: ['POST'] },
  { pattern: /^\/api\/market\/prices\/compare$/, allowed: ['GET'] },
  { pattern: /^\/api\/market\/prices\/forecast$/, allowed: ['GET'] },
  { pattern: /^\/api\/admin\/users$/, allowed: ['GET'] },
  { pattern: /^\/api\/admin\/users\/[^/]+\/role$/, allowed: ['PATCH'] },
  { pattern: /^\/api\/admin\/users\/[^/]+\/status$/, allowed: ['PATCH'] },
  { pattern: /^\/api\/admin\/thresholds$/, allowed: ['GET'] },
  { pattern: /^\/api\/admin\/thresholds\/[^/]+$/, allowed: ['PUT'] },
];

export function registerMethodGuard405(app: FastifyInstance): void {
  app.addHook('onRequest', async (request: FastifyRequest, reply: FastifyReply) => {
    const method = request.method.toUpperCase();
    if (method === 'OPTIONS') {
      return;
    }
    const pathOnly = request.url.split('?')[0] ?? '/';
    const normalizedPath = pathOnly.length > 1 ? pathOnly.replace(/\/+$/, '') : pathOnly;

    for (const rule of ROUTE_METHOD_RULES) {
      if (rule.pattern.test(normalizedPath)) {
        if (!rule.allowed.includes(method)) {
          const err = Errors.methodNotAllowed(rule.allowed);
          reply.header('Allow', rule.allowed.join(', '));
          throw err;
        }
        return;
      }
    }
  });
}
