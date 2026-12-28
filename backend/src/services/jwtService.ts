import crypto from 'node:crypto';
import type { UserRole } from '../domain/types.js';
import { Errors } from '../domain/errors.js';

export interface JwtClaims {
  sub: string;
  role: UserRole;
  iat: number;
  exp: number;
  jti: string;
}

function base64UrlEncode(input: Buffer | string): string {
  return Buffer.from(input).toString('base64url');
}

function base64UrlDecode(input: string): Buffer {
  return Buffer.from(input, 'base64url');
}

export class JwtService {
  private readonly secret: string;
  private readonly expiresInSec: number;

  constructor(secret: string, expiresInSec: number) {
    this.secret = secret;
    this.expiresInSec = expiresInSec;
  }

  public sign(payload: { sub: string; role: UserRole }, nowEpochSec = Math.floor(Date.now() / 1000)): string {
    const header = { alg: 'HS256', typ: 'JWT' };
    const claims: JwtClaims = {
      sub: payload.sub,
      role: payload.role,
      iat: nowEpochSec,
      exp: nowEpochSec + this.expiresInSec,
      jti: crypto.randomUUID(),
    };
    const encodedHeader = base64UrlEncode(JSON.stringify(header));
    const encodedPayload = base64UrlEncode(JSON.stringify(claims));
    const signingInput = `${encodedHeader}.${encodedPayload}`;
    const signature = crypto
      .createHmac('sha256', this.secret)
      .update(signingInput, 'utf8')
      .digest('base64url');
    return `${signingInput}.${signature}`;
  }

  public verify(token: string, nowEpochSec = Math.floor(Date.now() / 1000)): JwtClaims {
    const parts = token.split('.');
    if (parts.length !== 3) {
      throw Errors.unauthorized('INVALID_TOKEN', 'Jeton JWT malformé.');
    }
    const [encodedHeader, encodedPayload, providedSig] = parts as [string, string, string];
    if (!encodedHeader || !encodedPayload || !providedSig) {
      throw Errors.unauthorized('INVALID_TOKEN', 'Jeton JWT malformé.');
    }

    let header: { alg?: string; typ?: string };
    try {
      header = JSON.parse(base64UrlDecode(encodedHeader).toString('utf8')) as {
        alg?: string;
        typ?: string;
      };
    } catch {
      throw Errors.unauthorized('INVALID_TOKEN', 'En-tête JWT illisible.');
    }

    // Rejet strict de alg: "none" ou tout algorithme différent de HS256
    if (header.alg !== 'HS256') {
      throw Errors.unauthorized('INVALID_TOKEN_ALG', 'Algorithme JWT non autorisé.');
    }

    const signingInput = `${encodedHeader}.${encodedPayload}`;
    const expectedSig = crypto
      .createHmac('sha256', this.secret)
      .update(signingInput, 'utf8')
      .digest();
    const providedSigBuf = base64UrlDecode(providedSig);

    if (
      expectedSig.length !== providedSigBuf.length ||
      !crypto.timingSafeEqual(expectedSig, providedSigBuf)
    ) {
      throw Errors.unauthorized('INVALID_TOKEN_SIGNATURE', 'Signature JWT invalide.');
    }

    let claims: Partial<JwtClaims>;
    try {
      claims = JSON.parse(base64UrlDecode(encodedPayload).toString('utf8')) as Partial<JwtClaims>;
    } catch {
      throw Errors.unauthorized('INVALID_TOKEN', 'Corps JWT illisible.');
    }

    if (
      typeof claims.sub !== 'string' ||
      typeof claims.role !== 'string' ||
      typeof claims.exp !== 'number' ||
      typeof claims.iat !== 'number'
    ) {
      throw Errors.unauthorized('INVALID_TOKEN_CLAIMS', 'Claims JWT invalides.');
    }

    if (claims.exp <= nowEpochSec) {
      throw Errors.unauthorized('TOKEN_EXPIRED', 'Jeton JWT expiré.');
    }

    return claims as JwtClaims;
  }

  public getExpiresInSec(): number {
    return this.expiresInSec;
  }
}
