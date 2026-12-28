import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { createTestApp, seedUser } from './helpers.js';

describe('Lot 1 / F1.2 — Auth scrypt + JWT HS256 (RM-02, RM-03, RM-04)', () => {
  it('inscription pêcheur force le rôle PECHEUR et ne retourne jamais password_hash', async () => {
    const { app, repos } = await createTestApp();
    try {
      const res = await app.inject({
        method: 'POST',
        url: '/api/auth/register',
        payload: {
          email: 'moussa.diop@senfish.sn',
          password: 'Pirogue#2026!',
          full_name: 'Moussa Diop',
          phone: '+221770001122',
        },
      });
      assert.equal(res.statusCode, 201);
      const body = res.json() as { token: string; user: Record<string, unknown> };
      assert.equal(body.user.role, 'PECHEUR');
      assert.equal(body.user.email, 'moussa.diop@senfish.sn');
      assert.ok(typeof body.token === 'string' && body.token.split('.').length === 3);
      assert.ok(!('password' in body.user));
      assert.ok(!('password_hash' in body.user));

      const stored = await repos.findUserByEmail('moussa.diop@senfish.sn');
      assert.ok(stored?.passwordHash.startsWith('scrypt$16384$8$1$'));
    } finally {
      await app.close();
    }
  });

  it('rejette en 403 toute tentative d\'auto-attribution de rôle privilégié à l\'inscription', async () => {
    const { app, repos } = await createTestApp();
    try {
      for (const role of ['ADMIN', 'AUTORITE_MARITIME', 'INSPECTEUR_HALIEUTIQUE', 'OPERATEUR_IOT']) {
        const res = await app.inject({
          method: 'POST',
          url: '/api/auth/register',
          payload: {
            email: `atk-${role.toLowerCase()}@senfish.sn`,
            password: 'Attaque#2026!',
            full_name: 'Attaquant',
            role,
          },
        });
        assert.equal(res.statusCode, 403, `role=${role} doit retourner 403`);
        const body = res.json() as { error: { code: string } };
        assert.equal(body.error.code, 'PRIVILEGED_ROLE_REGISTRATION_FORBIDDEN');
        assert.equal(await repos.findUserByEmail(`atk-${role.toLowerCase()}@senfish.sn`), null);
      }
    } finally {
      await app.close();
    }
  });

  it('rejette en 400 un mot de passe trop court et en 409 un email déjà utilisé', async () => {
    const { app } = await createTestApp();
    try {
      const bad = await app.inject({
        method: 'POST',
        url: '/api/auth/register',
        payload: { email: 'court@senfish.sn', password: '1234567', full_name: 'Test Court' },
      });
      assert.equal(bad.statusCode, 400);

      const first = await app.inject({
        method: 'POST',
        url: '/api/auth/register',
        payload: { email: 'dup@senfish.sn', password: 'Pirogue#2026!', full_name: 'Premier' },
      });
      assert.equal(first.statusCode, 201);

      const second = await app.inject({
        method: 'POST',
        url: '/api/auth/register',
        payload: { email: 'dup@senfish.sn', password: 'AutrePass#2026!', full_name: 'Second' },
      });
      assert.equal(second.statusCode, 409);
      assert.equal((second.json() as { error: { code: string } }).error.code, 'EMAIL_ALREADY_EXISTS');
    } finally {
      await app.close();
    }
  });

  it('login réussi, consultation /api/auth/me et rejet uniforme 401 sur échecs', async () => {
    const senfish = await createTestApp();
    try {
      await seedUser(senfish, {
        email: 'moussa@senfish.sn',
        password: 'Pirogue#2026!',
        role: 'PECHEUR',
      });
      await seedUser(senfish, {
        email: 'bloque@senfish.sn',
        password: 'Pirogue#2026!',
        role: 'PECHEUR',
        isActive: false,
      });

      const ok = await senfish.app.inject({
        method: 'POST',
        url: '/api/auth/login',
        payload: { email: 'moussa@senfish.sn', password: 'Pirogue#2026!' },
      });
      assert.equal(ok.statusCode, 200);
      const { token } = ok.json() as { token: string; user: Record<string, unknown> };

      const me = await senfish.app.inject({
        method: 'GET',
        url: '/api/auth/me',
        headers: { authorization: `Bearer ${token}` },
      });
      assert.equal(me.statusCode, 200);
      const meBody = me.json() as Record<string, unknown>;
      assert.equal(meBody.email, 'moussa@senfish.sn');
      assert.ok(!('password_hash' in meBody));

      const messages = new Set<string>();
      for (const creds of [
        { email: 'moussa@senfish.sn', password: 'WrongPassword#1' },
        { email: 'inconnu@senfish.sn', password: 'Pirogue#2026!' },
        { email: 'bloque@senfish.sn', password: 'Pirogue#2026!' },
      ]) {
        const fail = await senfish.app.inject({
          method: 'POST',
          url: '/api/auth/login',
          payload: creds,
        });
        assert.equal(fail.statusCode, 401);
        messages.add((fail.json() as { error: { message: string } }).error.message);
      }
      assert.equal(messages.size, 1, 'Le message 401 doit être identique (anti-énumération)');
    } finally {
      await senfish.app.close();
    }
  });

  it('rejette en 401 tout JWT absent, malformé, alg:none, mauvaise signature ou expiré', async () => {
    const senfish = await createTestApp();
    try {
      const { user } = await seedUser(senfish, { email: 'a@senfish.sn', role: 'PECHEUR' });

      const algNoneHeader = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
      const algNonePayload = Buffer.from(
        JSON.stringify({
          sub: user.id,
          role: 'ADMIN',
          iat: Math.floor(Date.now() / 1000),
          exp: Math.floor(Date.now() / 1000) + 3600,
          jti: crypto.randomUUID(),
        }),
      ).toString('base64url');
      const algNoneToken = `${algNoneHeader}.${algNonePayload}.sig`;

      const expiredToken = senfish.jwt.sign(
        { sub: user.id, role: user.role },
        Math.floor(Date.now() / 1000) - 40_000,
      );

      for (const header of [
        undefined,
        'Bearer invalid.token.here',
        `Bearer ${algNoneToken}`,
        `Bearer ${expiredToken}`,
      ]) {
        const res = await senfish.app.inject({
          method: 'GET',
          url: '/api/auth/me',
          headers: header ? { authorization: header } : {},
        });
        assert.equal(res.statusCode, 401);
      }
    } finally {
      await senfish.app.close();
    }
  });
});
