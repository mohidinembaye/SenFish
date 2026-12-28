import crypto from 'node:crypto';
import { sha256Hex } from './secretCrypto.js';

export interface CanonicalHmacParams {
  deviceId: string;
  timestamp: number;
  method: string;
  path: string;
  rawBody: string | Buffer;
  secret: string;
}

/**
 * Chaîne canonique SenFish (HTTP & MQTT 5) :
 * "${deviceId}.${timestamp}.${method}.${path}.${sha256Hex(rawBody)}"
 */
export function buildCanonicalString(params: Omit<CanonicalHmacParams, 'secret'>): string {
  const bodyHash = sha256Hex(params.rawBody);
  return `${params.deviceId}.${params.timestamp}.${params.method.toUpperCase()}.${params.path}.${bodyHash}`;
}

export function computeCanonicalHmac(params: CanonicalHmacParams): string {
  const canonical = buildCanonicalString(params);
  return crypto.createHmac('sha256', params.secret).update(canonical, 'utf8').digest('hex');
}

export function verifyHmacTimingSafe(expectedHex: string, providedHex: string): boolean {
  if (!/^[0-9a-f]{64}$/i.test(providedHex) || !/^[0-9a-f]{64}$/i.test(expectedHex)) {
    return false;
  }
  const expected = Buffer.from(expectedHex.toLowerCase(), 'hex');
  const provided = Buffer.from(providedHex.toLowerCase(), 'hex');
  if (expected.length !== provided.length) {
    return false;
  }
  return crypto.timingSafeEqual(expected, provided);
}

export function isTimestampWithinWindow(
  timestampSec: number,
  windowSec: number,
  nowEpochSec: number = Math.floor(Date.now() / 1000),
): boolean {
  if (!Number.isInteger(timestampSec) || timestampSec <= 0) {
    return false;
  }
  return Math.abs(nowEpochSec - timestampSec) <= windowSec;
}
