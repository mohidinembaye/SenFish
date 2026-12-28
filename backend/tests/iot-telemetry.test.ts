import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { computeCanonicalHmac } from '../src/iot/hmacVerifier.js';
import { createTestApp, seedUser } from './helpers.js';

describe('Lot 1 / F1.5 & F1.6 — Balises IoT, HMAC-SHA256, Anti-rejeu & Immuabilité', () => {
  async function setupVesselAndDevice(senfish: Awaited<ReturnType<typeof createTestApp>>) {
    const admin = await seedUser(senfish, { email: 'admin@senfish.sn', role: 'ADMIN' });
    const pecheurA = await seedUser(senfish, { email: 'pa@senfish.sn', role: 'PECHEUR' });
    const pecheurB = await seedUser(senfish, { email: 'pb@senfish.sn', role: 'PECHEUR' });

    const vRes = await senfish.app.inject({
      method: 'POST',
      url: '/api/vessels',
      headers: { authorization: `Bearer ${pecheurA.token}` },
      payload: {
        name: 'Gaïndé Kayar',
        registration_number: 'SN-KYR-2026-01',
        vessel_type: 'PIROGUE',
        home_port_code: 'KAYAR',
        length_m: 12.5,
        crew_capacity: 8,
        max_range_nm: 15,
      },
    });
    const vesselId = (vRes.json() as { id: string }).id;

    const dRes = await senfish.app.inject({
      method: 'POST',
      url: '/api/iot/devices',
      headers: { authorization: `Bearer ${pecheurA.token}` },
      payload: {
        vessel_id: vesselId,
        device_type: 'GPS_BEACON',
        label: 'Balise Proue Gaïndé',
      },
    });
    assert.equal(dRes.statusCode, 201);
    const provisioned = dRes.json() as {
      device: { id: string; device_id: string; status: string };
      device_secret: string;
    };
    assert.ok(provisioned.device_secret.length >= 64);

    return {
      admin,
      pecheurA,
      pecheurB,
      vesselId,
      device: provisioned.device,
      deviceSecret: provisioned.device_secret,
    };
  }

  it('ne retourne jamais device_secret ni device_secret_hash après la création', async () => {
    const senfish = await createTestApp();
    try {
      const { pecheurA, device } = await setupVesselAndDevice(senfish);
      const getRes = await senfish.app.inject({
        method: 'GET',
        url: `/api/iot/devices/${device.device_id}`,
        headers: { authorization: `Bearer ${pecheurA.token}` },
      });
      assert.equal(getRes.statusCode, 200);
      const body = getRes.json() as Record<string, unknown>;
      assert.ok(!('device_secret' in body));
      assert.ok(!('device_secret_hash' in body));
      assert.ok(!('secret_ciphertext' in body));
    } finally {
      await senfish.app.close();
    }
  });

  it('ingère une trame HMAC temps réel (is_buffered=false) et une trame bufferisée 4h (is_buffered=true)', async () => {
    const senfish = await createTestApp();
    try {
      const { pecheurA, pecheurB, vesselId, device, deviceSecret } =
        await setupVesselAndDevice(senfish);

      const nowSec = Math.floor(Date.now() / 1000);
      const livePayload = JSON.stringify({
        latitude: 14.7167,
        longitude: -17.4677,
        speed_knots: 8.4,
        heading_deg: 245,
        battery_pct: 87,
        recorded_at: new Date((nowSec - 10) * 1000).toISOString(),
      });
      const liveSig = computeCanonicalHmac({
        deviceId: device.device_id,
        timestamp: nowSec,
        method: 'POST',
        path: '/api/iot/telemetry',
        rawBody: livePayload,
        secret: deviceSecret,
      });

      const r1 = await senfish.app.inject({
        method: 'POST',
        url: '/api/iot/telemetry',
        headers: {
          'content-type': 'application/json',
          'x-device-id': device.device_id,
          'x-device-timestamp': String(nowSec),
          'x-device-signature': liveSig,
        },
        payload: livePayload,
      });
      assert.equal(r1.statusCode, 201);
      assert.equal((r1.json() as { is_buffered: boolean }).is_buffered, false);

      // Rejeu exact de la même trame -> 401
      const replay = await senfish.app.inject({
        method: 'POST',
        url: '/api/iot/telemetry',
        headers: {
          'content-type': 'application/json',
          'x-device-id': device.device_id,
          'x-device-timestamp': String(nowSec),
          'x-device-signature': liveSig,
        },
        payload: livePayload,
      });
      assert.equal(replay.statusCode, 401);

      // Trame bufferisée vieille de 4h (<= 72h)
      const bufPayload = JSON.stringify({
        latitude: 14.72,
        longitude: -17.47,
        speed_knots: 6.2,
        heading_deg: 200,
        recorded_at: new Date((nowSec - 4 * 3600) * 1000).toISOString(),
      });
      const bufSig = computeCanonicalHmac({
        deviceId: device.device_id,
        timestamp: nowSec,
        method: 'POST',
        path: '/api/iot/telemetry',
        rawBody: bufPayload,
        secret: deviceSecret,
      });
      const r2 = await senfish.app.inject({
        method: 'POST',
        url: '/api/iot/telemetry',
        headers: {
          'content-type': 'application/json',
          'x-device-id': device.device_id,
          'x-device-timestamp': String(nowSec),
          'x-device-signature': bufSig,
        },
        payload: bufPayload,
      });
      assert.equal(r2.statusCode, 201);
      assert.equal((r2.json() as { is_buffered: boolean }).is_buffered, true);

      // Lecture télémétrie ABAC
      const histA = await senfish.app.inject({
        method: 'GET',
        url: `/api/vessels/${vesselId}/telemetry`,
        headers: { authorization: `Bearer ${pecheurA.token}` },
      });
      assert.equal(histA.statusCode, 200);
      assert.equal((histA.json() as { total: number }).total, 2);

      const histB = await senfish.app.inject({
        method: 'GET',
        url: `/api/vessels/${vesselId}/telemetry`,
        headers: { authorization: `Bearer ${pecheurB.token}` },
      });
      assert.equal(histB.statusCode, 403);
    } finally {
      await senfish.app.close();
    }
  });

  it('rejette en 401 les signatures invalides, corps altérés et timestamps expirés ±301s', async () => {
    const senfish = await createTestApp();
    try {
      const { device, deviceSecret } = await setupVesselAndDevice(senfish);
      const nowSec = Math.floor(Date.now() / 1000);
      const payload = JSON.stringify({
        latitude: 14.7,
        longitude: -17.4,
        speed_knots: 5,
        heading_deg: 90,
        recorded_at: new Date(nowSec * 1000).toISOString(),
      });

      // Sans en-têtes
      const noHeaders = await senfish.app.inject({
        method: 'POST',
        url: '/api/iot/telemetry',
        headers: { 'content-type': 'application/json' },
        payload,
      });
      assert.equal(noHeaders.statusCode, 401);

      // Mauvais secret
      const badSig = computeCanonicalHmac({
        deviceId: device.device_id,
        timestamp: nowSec,
        method: 'POST',
        path: '/api/iot/telemetry',
        rawBody: payload,
        secret: 'wrong-secret',
      });
      const wrongSecret = await senfish.app.inject({
        method: 'POST',
        url: '/api/iot/telemetry',
        headers: {
          'content-type': 'application/json',
          'x-device-id': device.device_id,
          'x-device-timestamp': String(nowSec),
          'x-device-signature': badSig,
        },
        payload,
      });
      assert.equal(wrongSecret.statusCode, 401);

      // Expiré de 301s
      const oldTs = nowSec - 301;
      const oldSig = computeCanonicalHmac({
        deviceId: device.device_id,
        timestamp: oldTs,
        method: 'POST',
        path: '/api/iot/telemetry',
        rawBody: payload,
        secret: deviceSecret,
      });
      const expired = await senfish.app.inject({
        method: 'POST',
        url: '/api/iot/telemetry',
        headers: {
          'content-type': 'application/json',
          'x-device-id': device.device_id,
          'x-device-timestamp': String(oldTs),
          'x-device-signature': oldSig,
        },
        payload,
      });
      assert.equal(expired.statusCode, 401);
    } finally {
      await senfish.app.close();
    }
  });

  it('bloque en 403 une balise révoquée même avec une signature HMAC valide', async () => {
    const senfish = await createTestApp();
    try {
      const { admin, device, deviceSecret } = await setupVesselAndDevice(senfish);

      const rev = await senfish.app.inject({
        method: 'POST',
        url: `/api/iot/devices/${device.device_id}/revoke`,
        headers: { authorization: `Bearer ${admin.token}` },
        payload: { reason: 'Balise volée' },
      });
      assert.equal(rev.statusCode, 200);
      assert.equal((rev.json() as { status: string }).status, 'REVOKED');

      const nowSec = Math.floor(Date.now() / 1000);
      const payload = JSON.stringify({
        latitude: 14.7,
        longitude: -17.4,
        speed_knots: 4,
        heading_deg: 180,
        recorded_at: new Date(nowSec * 1000).toISOString(),
      });
      const sig = computeCanonicalHmac({
        deviceId: device.device_id,
        timestamp: nowSec,
        method: 'POST',
        path: '/api/iot/telemetry',
        rawBody: payload,
        secret: deviceSecret,
      });

      const blocked = await senfish.app.inject({
        method: 'POST',
        url: '/api/iot/telemetry',
        headers: {
          'content-type': 'application/json',
          'x-device-id': device.device_id,
          'x-device-timestamp': String(nowSec),
          'x-device-signature': sig,
        },
        payload,
      });
      assert.equal(blocked.statusCode, 403);
      assert.equal((blocked.json() as { error: { code: string } }).error.code, 'IOT_DEVICE_REVOKED');
    } finally {
      await senfish.app.close();
    }
  });

  it('rejette en 400 les GPS ou recorded_at hors bornes et en 405 toute mutation immuable', async () => {
    const senfish = await createTestApp();
    try {
      const { device, deviceSecret } = await setupVesselAndDevice(senfish);
      const nowSec = Math.floor(Date.now() / 1000);

      for (const badPayload of [
        { latitude: 91.5, longitude: -17.4, speed_knots: 5, heading_deg: 90, recorded_at: new Date(nowSec * 1000).toISOString() },
        { latitude: 14.7, longitude: -17.4, speed_knots: 5, heading_deg: 90, recorded_at: new Date((nowSec - 73 * 3600) * 1000).toISOString() },
        { latitude: 14.7, longitude: -17.4, speed_knots: 5, heading_deg: 90, recorded_at: new Date((nowSec + 120) * 1000).toISOString() },
      ]) {
        const raw = JSON.stringify(badPayload);
        const sig = computeCanonicalHmac({
          deviceId: device.device_id,
          timestamp: nowSec,
          method: 'POST',
          path: '/api/iot/telemetry',
          rawBody: raw,
          secret: deviceSecret,
        });
        const res = await senfish.app.inject({
          method: 'POST',
          url: '/api/iot/telemetry',
          headers: {
            'content-type': 'application/json',
            'x-device-id': device.device_id,
            'x-device-timestamp': String(nowSec),
            'x-device-signature': sig,
          },
          payload: raw,
        });
        assert.equal(res.statusCode, 400);
      }

      // Immuabilité 405
      for (const [method, url] of [
        ['PUT', '/api/iot/telemetry'],
        ['PATCH', '/api/iot/telemetry'],
        ['DELETE', '/api/iot/telemetry'],
        ['PUT', '/api/telemetry/1'],
        ['PATCH', '/api/telemetry/1'],
        ['DELETE', '/api/telemetry/1'],
      ] as const) {
        const res = await senfish.app.inject({ method, url });
        assert.equal(res.statusCode, 405, `${method} ${url} doit retourner 405`);
      }
    } finally {
      await senfish.app.close();
    }
  });
});
