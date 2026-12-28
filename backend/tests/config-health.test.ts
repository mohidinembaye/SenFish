import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { loadEnv } from '../src/config/env.js';
import { createTestApp, TEST_JWT_SECRET } from './helpers.js';

describe('Lot 1 / F1.1 — Santé & Configuration Fail-Fast (RM-01)', () => {
  it('refuse de démarrer si JWT_SECRET est absent ou trop court (< 32 chars)', () => {
    assert.throws(() => loadEnv({ DB_MODE: 'memory' }), /JWT_SECRET/);
    assert.throws(() => loadEnv({ DB_MODE: 'memory', JWT_SECRET: 'trop-court-12345' }), /JWT_SECRET/);
  });

  it('refuse de démarrer si DB_MODE=postgres sans DATABASE_URL', () => {
    assert.throws(
      () => loadEnv({ DB_MODE: 'postgres', JWT_SECRET: TEST_JWT_SECRET }),
      /DATABASE_URL/,
    );
  });

  it('refuse de démarrer en production sans IOT_MASTER_KEY', () => {
    assert.throws(
      () =>
        loadEnv({
          NODE_ENV: 'production',
          DB_MODE: 'memory',
          JWT_SECRET: TEST_JWT_SECRET,
        }),
      /IOT_MASTER_KEY/,
    );
  });

  it('GET /api/health retourne 200 publiquement sans aucun secret', async () => {
    const { app } = await createTestApp();
    try {
      const res = await app.inject({ method: 'GET', url: '/api/health' });
      assert.equal(res.statusCode, 200);
      const body = res.json() as Record<string, unknown>;
      assert.equal(body.status, 'ok');
      assert.equal(body.database, 'ok');
      assert.equal(body.postgis, 'ok');
      assert.ok(typeof body.timestamp === 'string');
      assert.ok(!res.body.includes(TEST_JWT_SECRET));
      assert.equal(res.headers['x-content-type-options'], 'nosniff');
    } finally {
      await app.close();
    }
  });

  it('rejette POST/PUT/PATCH/DELETE sur /api/health en 405 avec Allow: GET', async () => {
    const { app } = await createTestApp();
    try {
      for (const method of ['POST', 'PUT', 'PATCH', 'DELETE'] as const) {
        const res = await app.inject({ method, url: '/api/health' });
        assert.equal(res.statusCode, 405, `${method} /api/health doit retourner 405`);
        assert.equal(res.headers.allow, 'GET');
      }
    } finally {
      await app.close();
    }
  });
});
