import crypto from 'node:crypto';

export type DbMode = 'memory' | 'postgres';

export interface AppConfig {
  nodeEnv: string;
  port: number;
  host: string;
  dbMode: DbMode;
  databaseUrl?: string;
  jwtSecret: string;
  jwtExpiresInSec: number;
  iotMasterKey: Buffer;
  enableDemoSeed: boolean;
  corsOrigins: string[];
  replayWindowSec: number;
  replayCacheTtlSec: number;
  maxTelemetryBufferSec: number;
  futureClockSkewSec: number;
}

function parseDurationToSeconds(raw: string | undefined, fallbackSec: number): number {
  if (!raw || raw.trim() === '') return fallbackSec;
  const trimmed = raw.trim();
  if (/^\d+$/.test(trimmed)) {
    const val = Number(trimmed);
    return Number.isFinite(val) && val > 0 ? val : fallbackSec;
  }
  const match = /^(\d+)([smhd])$/i.exec(trimmed);
  if (!match) return fallbackSec;
  const amount = Number(match[1]);
  const unit = match[2]!.toLowerCase();
  const multiplier = unit === 's' ? 1 : unit === 'm' ? 60 : unit === 'h' ? 3600 : 86400;
  return amount * multiplier;
}

function deriveIotMasterKey(raw: string | undefined, nodeEnv: string, jwtSecret: string): Buffer {
  if (raw && raw.trim() !== '') {
    const trimmed = raw.trim();
    if (/^[0-9a-fA-F]{64}$/.test(trimmed)) {
      return Buffer.from(trimmed, 'hex');
    }
    if (trimmed.length >= 32) {
      return crypto.createHash('sha256').update(trimmed, 'utf8').digest();
    }
    throw new Error('Configuration invalide : IOT_MASTER_KEY doit contenir au moins 32 caractères (ou 64 hex).');
  }
  if (nodeEnv === 'production') {
    throw new Error('Configuration invalide : IOT_MASTER_KEY est obligatoire en production.');
  }
  // En test/dev uniquement, dérivation déterministe locale depuis JWT_SECRET (sans aucun secret en dur).
  return crypto.createHash('sha256').update(`senfish-iot-master:${jwtSecret}`, 'utf8').digest();
}

/**
 * Charge et valide strictement les variables d'environnement (fail-fast RM-01).
 * N'imprime jamais la valeur brute d'un secret dans les messages d'erreur.
 */
export function loadEnv(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const nodeEnv = env.NODE_ENV ?? 'development';
  const rawJwtSecret = env.JWT_SECRET?.trim() ?? '';

  if (rawJwtSecret.length < 32) {
    throw new Error(
      'Configuration invalide : JWT_SECRET est obligatoire et doit contenir au moins 32 caractères.',
    );
  }

  const rawDbMode = (env.DB_MODE ?? env.STORAGE_MODE ?? 'memory').trim().toLowerCase();
  if (rawDbMode !== 'memory' && rawDbMode !== 'postgres') {
    throw new Error('Configuration invalide : DB_MODE doit être "memory" ou "postgres".');
  }
  const dbMode: DbMode = rawDbMode;

  const databaseUrl = env.DATABASE_URL?.trim() || undefined;
  if (dbMode === 'postgres' && !databaseUrl) {
    throw new Error('Configuration invalide : DATABASE_URL est obligatoire lorsque DB_MODE=postgres.');
  }

  const portRaw = env.PORT ? Number(env.PORT) : 3000;
  if (!Number.isInteger(portRaw) || portRaw < 1 || portRaw > 65535) {
    throw new Error('Configuration invalide : PORT doit être un entier entre 1 et 65535.');
  }

  const iotMasterKey = deriveIotMasterKey(env.IOT_MASTER_KEY, nodeEnv, rawJwtSecret);
  const corsOrigins = (env.CORS_ORIGINS ?? '')
    .split(',')
    .map((o) => o.trim())
    .filter((o) => o.length > 0);

  return {
    nodeEnv,
    port: portRaw,
    host: env.HOST?.trim() || '0.0.0.0',
    dbMode,
    databaseUrl,
    jwtSecret: rawJwtSecret,
    jwtExpiresInSec: parseDurationToSeconds(env.JWT_EXPIRES_IN, 8 * 3600),
    iotMasterKey,
    enableDemoSeed: env.ENABLE_DEMO_SEED === 'true',
    corsOrigins,
    replayWindowSec: 300,
    replayCacheTtlSec: 600,
    maxTelemetryBufferSec: 72 * 3600,
    futureClockSkewSec: 60,
  };
}
