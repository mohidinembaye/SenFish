import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createTestApp, seedUser } from './helpers.js';
import { computeCanonicalHmac } from '../src/iot/hmacVerifier.js';
import type { IOceanConditionProvider } from '../src/adapters/oceanAdapter.js';

function signIot(
  deviceId: string,
  secret: string,
  path: string,
  rawBody: string,
  ts: number = Math.floor(Date.now() / 1000),
) {
  return {
    'x-device-id': deviceId,
    'x-device-timestamp': String(ts),
    'x-device-signature': computeCanonicalHmac({
      deviceId,
      timestamp: ts,
      method: 'POST',
      path,
      rawBody: Buffer.from(rawBody, 'utf8'),
      secret,
    }),
    'content-type': 'application/json',
  };
}

describe('Lot 2 / F2.1 — Détection des 5 anomalies sécurité (RM-11)', () => {
  it('détecte DERIVE, ARRET_BRUTAL, HORS_AUTONOMIE, SILENCE_BALISE et HOULE_DANGEREUSE sans doublon', async () => {
    const mockOcean: IOceanConditionProvider = {
      async getConditions(_lat: number, _lon: number) {
        return {
          sst_c: 22.0,
          chlorophyll_mg_m3: 1.5,
          current_speed_ms: 0.4,
          current_dir_deg: 180,
          wave_height_m: 2.8, // > 2.5m => HOULE_DANGEREUSE
          wave_period_s: 12,
          data_source: 'fallback',
          observed_at: new Date().toISOString(),
        };
      },
    };

    const senfish = await createTestApp({ oceanProvider: mockOcean });
    const pecheurA = await seedUser(senfish, { email: 'pa.sec@senfish.sn', role: 'PECHEUR' });
    const pecheurB = await seedUser(senfish, { email: 'pb.sec@senfish.sn', role: 'PECHEUR' });
    const autorite = await seedUser(senfish, { email: 'aut.sec@senfish.sn', role: 'AUTORITE_MARITIME' });
    const inspecteur = await seedUser(senfish, { email: 'insp.sec@senfish.sn', role: 'INSPECTEUR_HALIEUTIQUE' });

    const vesselRes = await senfish.app.inject({
      method: 'POST',
      url: '/api/vessels',
      headers: { authorization: `Bearer ${pecheurA.token}` },
      payload: {
        name: 'Gaïndé Kayar',
        registration_number: 'SN-KYR-SEC-01',
        vessel_type: 'PIROGUE',
        home_port_code: 'KAYAR',
        length_m: 12,
        crew_capacity: 6,
        max_range_nm: 15,
      },
    });
    assert.equal(vesselRes.statusCode, 201);
    const vessel = vesselRes.json();

    const devRes = await senfish.app.inject({
      method: 'POST',
      url: '/api/iot/devices',
      headers: { authorization: `Bearer ${pecheurA.token}` },
      payload: { vessel_id: vessel.id, device_type: 'GPS_BEACON', label: 'Balise Kayar' },
    });
    assert.equal(devRes.statusCode, 201);
    const { device, device_secret: secret } = devRes.json();

    // Navigation normale 10 kt à ~5 NM au large de Kayar (14.9189, -17.1197)
    const now = Date.now();
    const points = [
      { lat: 14.9189, lon: -17.2100, speed: 10.0, offsetMin: -40 },
      { lat: 14.9189, lon: -17.2120, speed: 0.9, offsetMin: -25 },
      { lat: 14.9189, lon: -17.2140, speed: 0.6, offsetMin: -12 },
      { lat: 14.9189, lon: -17.2160, speed: 0.4, offsetMin: 0 },
    ];

    for (const p of points) {
      const body = JSON.stringify({
        latitude: p.lat,
        longitude: p.lon,
        speed_knots: p.speed,
        heading_deg: 270,
        battery_pct: 90,
        recorded_at: new Date(now + p.offsetMin * 60_000).toISOString(),
      });
      const res = await senfish.app.inject({
        method: 'POST',
        url: '/api/iot/telemetry',
        headers: signIot(device.device_id, secret, '/api/iot/telemetry', body),
        payload: body,
      });
      assert.equal(res.statusCode, 201);
    }

    // Position HORS_AUTONOMIE (> 15 NM du port de Kayar)
    const farBody = JSON.stringify({
      latitude: 14.9189,
      longitude: -17.4600, // ~19.7 NM west of Kayar
      speed_knots: 6.0,
      heading_deg: 270,
      battery_pct: 85,
      recorded_at: new Date(now + 1000).toISOString(),
    });
    const farRes = await senfish.app.inject({
      method: 'POST',
      url: '/api/iot/telemetry',
      headers: signIot(device.device_id, secret, '/api/iot/telemetry', farBody),
      payload: farBody,
    });
    assert.equal(farRes.statusCode, 201);

    // Vérifier anomalies détectées
    const listAut = await senfish.app.inject({
      method: 'GET',
      url: '/api/safety/anomalies',
      headers: { authorization: `Bearer ${autorite.token}` },
    });
    assert.equal(listAut.statusCode, 200);
    const types = new Set<string>(listAut.json().items.map((a: { anomaly_type: string }) => a.anomaly_type));
    assert.ok(types.has('DERIVE'), `Expected DERIVE in ${[...types]}`);
    assert.ok(types.has('ARRET_BRUTAL'), `Expected ARRET_BRUTAL in ${[...types]}`);
    assert.ok(types.has('HORS_AUTONOMIE'), `Expected HORS_AUTONOMIE in ${[...types]}`);
    assert.ok(types.has('HOULE_DANGEREUSE'), `Expected HOULE_DANGEREUSE in ${[...types]}`);

    // Test SILENCE_BALISE sur une 2e pirogue silencieuse depuis 35 min à 4 NM au large
    const v2Res = await senfish.app.inject({
      method: 'POST',
      url: '/api/vessels',
      headers: { authorization: `Bearer ${pecheurA.token}` },
      payload: {
        name: 'Silencieuse',
        registration_number: 'SN-KYR-SIL-02',
        vessel_type: 'PIROGUE',
        home_port_code: 'KAYAR',
        length_m: 11,
        crew_capacity: 5,
        max_range_nm: 15,
      },
    });
    const v2 = v2Res.json();
    const d2Res = await senfish.app.inject({
      method: 'POST',
      url: '/api/iot/devices',
      headers: { authorization: `Bearer ${pecheurA.token}` },
      payload: { vessel_id: v2.id, device_type: 'GPS_BEACON', label: 'Balise Silencieuse' },
    });
    const d2 = d2Res.json();
    const silBody = JSON.stringify({
      latitude: 14.9189,
      longitude: -17.1900, // ~4 NM au large
      speed_knots: 5.0,
      heading_deg: 270,
      battery_pct: 60,
      recorded_at: new Date(now - 35 * 60_000).toISOString(),
    });
    await senfish.app.inject({
      method: 'POST',
      url: '/api/iot/telemetry',
      headers: signIot(d2.device.device_id, d2.device_secret, '/api/iot/telemetry', silBody),
      payload: silBody,
    });

    const eval1 = await senfish.app.inject({
      method: 'POST',
      url: '/api/safety/evaluate-silence',
      headers: { authorization: `Bearer ${autorite.token}` },
    });
    assert.equal(eval1.statusCode, 200);
    assert.ok(eval1.json().safety_anomalies_created >= 1);

    // 2e appel immédiat => zéro doublon
    const eval2 = await senfish.app.inject({
      method: 'POST',
      url: '/api/safety/evaluate-silence',
      headers: { authorization: `Bearer ${autorite.token}` },
    });
    assert.equal(eval2.statusCode, 200);
    assert.equal(eval2.json().safety_anomalies_created, 0);

    // RBAC & ABAC négatifs
    assert.equal(
      (
        await senfish.app.inject({
          method: 'POST',
          url: '/api/safety/evaluate-silence',
          headers: { authorization: `Bearer ${pecheurA.token}` },
        })
      ).statusCode,
      403,
    );
    assert.equal(
      (
        await senfish.app.inject({
          method: 'GET',
          url: '/api/safety/anomalies',
          headers: { authorization: `Bearer ${inspecteur.token}` },
        })
      ).statusCode,
      403,
    );
    const listB = await senfish.app.inject({
      method: 'GET',
      url: '/api/safety/anomalies',
      headers: { authorization: `Bearer ${pecheurB.token}` },
    });
    assert.equal(listB.statusCode, 200);
    assert.equal(listB.json().items.length, 0);

    await senfish.app.close();
  });

  it('zéro faux positif lorsque la pirogue est au mouillage au port (< 1 NM)', async () => {
    const senfish = await createTestApp();
    const pecheur = await seedUser(senfish, { email: 'port.sec@senfish.sn', role: 'PECHEUR' });
    const autorite = await seedUser(senfish, { email: 'aut.port@senfish.sn', role: 'AUTORITE_MARITIME' });

    const vesselRes = await senfish.app.inject({
      method: 'POST',
      url: '/api/vessels',
      headers: { authorization: `Bearer ${pecheur.token}` },
      payload: {
        name: 'Au Quai',
        registration_number: 'SN-KYR-QUAI-01',
        vessel_type: 'PIROGUE',
        home_port_code: 'KAYAR',
        length_m: 10,
        crew_capacity: 4,
        max_range_nm: 15,
      },
    });
    const vessel = vesselRes.json();
    const devRes = await senfish.app.inject({
      method: 'POST',
      url: '/api/iot/devices',
      headers: { authorization: `Bearer ${pecheur.token}` },
      payload: { vessel_id: vessel.id, device_type: 'GPS_BEACON', label: 'Balise Quai' },
    });
    const { device, device_secret: secret } = devRes.json();

    const now = Date.now();
    for (const offsetMin of [-60, -40, -35]) {
      const body = JSON.stringify({
        latitude: 14.9189,
        longitude: -17.1205, // ~0.05 NM du port de Kayar
        speed_knots: 0.2,
        heading_deg: 0,
        battery_pct: 95,
        recorded_at: new Date(now + offsetMin * 60_000).toISOString(),
      });
      await senfish.app.inject({
        method: 'POST',
        url: '/api/iot/telemetry',
        headers: signIot(device.device_id, secret, '/api/iot/telemetry', body),
        payload: body,
      });
    }

    await senfish.app.inject({
      method: 'POST',
      url: '/api/safety/evaluate-silence',
      headers: { authorization: `Bearer ${autorite.token}` },
    });

    const anomalies = await senfish.app.inject({
      method: 'GET',
      url: '/api/safety/anomalies',
      headers: { authorization: `Bearer ${autorite.token}` },
    });
    assert.equal(anomalies.json().items.length, 0);

    await senfish.app.close();
  });
});

describe('Lot 2 / F2.2 & F2.3 — SOS, Dernière Position Connue, Machine à États & SSE RBAC/ABAC', () => {
  it('injecte LAST_KNOWN + 10 derniers points, force OUVERTE, gère UNKNOWN et IoT HMAC', async () => {
    const senfish = await createTestApp();
    const pecheurA = await seedUser(senfish, { email: 'pa.sos@senfish.sn', role: 'PECHEUR' });
    const pecheurB = await seedUser(senfish, { email: 'pb.sos@senfish.sn', role: 'PECHEUR' });
    const autorite = await seedUser(senfish, { email: 'aut.sos@senfish.sn', role: 'AUTORITE_MARITIME' });
    const inspecteur = await seedUser(senfish, { email: 'insp.sos@senfish.sn', role: 'INSPECTEUR_HALIEUTIQUE' });

    const v1 = (
      await senfish.app.inject({
        method: 'POST',
        url: '/api/vessels',
        headers: { authorization: `Bearer ${pecheurA.token}` },
        payload: {
          name: 'Espoir',
          registration_number: 'SN-SOS-01',
          vessel_type: 'PIROGUE',
          home_port_code: 'KAYAR',
          length_m: 12,
          crew_capacity: 6,
          max_range_nm: 15,
        },
      })
    ).json();

    const dev = (
      await senfish.app.inject({
        method: 'POST',
        url: '/api/iot/devices',
        headers: { authorization: `Bearer ${pecheurA.token}` },
        payload: { vessel_id: v1.id, device_type: 'GPS_BEACON', label: 'Balise SOS' },
      })
    ).json();

    const baseTime = Date.now() - 12 * 60_000;
    for (let i = 0; i < 12; i++) {
      const body = JSON.stringify({
        latitude: 14.88 + i * 0.001,
        longitude: -17.16 - i * 0.001,
        speed_knots: 6,
        heading_deg: 260,
        battery_pct: 80,
        recorded_at: new Date(baseTime + i * 60_000).toISOString(),
      });
      const r = await senfish.app.inject({
        method: 'POST',
        url: '/api/iot/telemetry',
        headers: signIot(dev.device.device_id, dev.device_secret, '/api/iot/telemetry', body),
        payload: body,
      });
      assert.equal(r.statusCode, 201);
    }

    // SOS manuel sans coordonnées => LAST_KNOWN + status forcé à OUVERTE
    const sosRes = await senfish.app.inject({
      method: 'POST',
      url: '/api/sos',
      headers: { authorization: `Bearer ${pecheurA.token}` },
      payload: {
        vessel_id: v1.id,
        message: 'Panne moteur',
        status: 'RESOLUE', // doit être ignoré !
      },
    });
    assert.equal(sosRes.statusCode, 201);
    const sos = sosRes.json();
    assert.equal(sos.status, 'OUVERTE');
    assert.equal(sos.position_source, 'LAST_KNOWN');
    assert.equal(sos.recent_trajectory.length, 10);
    assert.equal(sos.vessel_snapshot.crew_capacity, 6);
    assert.ok(Math.abs(sos.latitude - (14.88 + 11 * 0.001)) < 0.0001);

    // SOS matériel IoT signé HMAC avec GPS
    const iotSosBody = JSON.stringify({
      latitude: 14.89,
      longitude: -17.17,
      message: 'Bouton SOS matériel',
    });
    const iotSosRes = await senfish.app.inject({
      method: 'POST',
      url: '/api/iot/sos',
      headers: signIot(dev.device.device_id, dev.device_secret, '/api/iot/sos', iotSosBody),
      payload: iotSosBody,
    });
    assert.equal(iotSosRes.statusCode, 201);
    assert.equal(iotSosRes.json().trigger_source, 'IOT_HARDWARE');
    assert.equal(iotSosRes.json().position_source, 'DEVICE');

    // SOS IoT altéré => 401
    const badIotSos = await senfish.app.inject({
      method: 'POST',
      url: '/api/iot/sos',
      headers: {
        'x-device-id': dev.device.device_id,
        'x-device-timestamp': String(Math.floor(Date.now() / 1000)),
        'x-device-signature': '0'.repeat(64),
        'content-type': 'application/json',
      },
      payload: iotSosBody,
    });
    assert.equal(badIotSos.statusCode, 401);

    // SOS sur navire sans aucune télémétrie ni GPS => UNKNOWN (jamais bloqué !)
    const vNoGps = (
      await senfish.app.inject({
        method: 'POST',
        url: '/api/vessels',
        headers: { authorization: `Bearer ${pecheurA.token}` },
        payload: {
          name: 'Sans GPS',
          registration_number: 'SN-SOS-NOGPS',
          vessel_type: 'PIROGUE',
          home_port_code: 'KAYAR',
          length_m: 9,
          crew_capacity: 3,
          max_range_nm: 10,
        },
      })
    ).json();
    const unknownSos = await senfish.app.inject({
      method: 'POST',
      url: '/api/sos',
      headers: { authorization: `Bearer ${pecheurA.token}` },
      payload: { vessel_id: vNoGps.id, message: 'Aide' },
    });
    assert.equal(unknownSos.statusCode, 201);
    assert.equal(unknownSos.json().position_source, 'UNKNOWN');

    // ABAC / RBAC négatifs
    assert.equal(
      (
        await senfish.app.inject({
          method: 'POST',
          url: '/api/sos',
          headers: { authorization: `Bearer ${pecheurB.token}` },
          payload: { vessel_id: v1.id, message: 'Usurpation' },
        })
      ).statusCode,
      403,
    );
    assert.equal(
      (
        await senfish.app.inject({
          method: 'POST',
          url: '/api/sos',
          headers: { authorization: `Bearer ${inspecteur.token}` },
          payload: { vessel_id: v1.id, message: 'Interdit' },
        })
      ).statusCode,
      403,
    );

    // Machine à états SOS stricte
    // 403 pour PECHEUR et INSPECTEUR
    assert.equal(
      (
        await senfish.app.inject({
          method: 'PATCH',
          url: `/api/sos/${sos.id}/status`,
          headers: { authorization: `Bearer ${pecheurA.token}` },
          payload: { status: 'ACQUITTEE' },
        })
      ).statusCode,
      403,
    );
    assert.equal(
      (
        await senfish.app.inject({
          method: 'PATCH',
          url: `/api/sos/${sos.id}/status`,
          headers: { authorization: `Bearer ${inspecteur.token}` },
          payload: { status: 'ACQUITTEE' },
        })
      ).statusCode,
      403,
    );
    // 400 si FAUSSE_ALERTE sans resolution_note
    assert.equal(
      (
        await senfish.app.inject({
          method: 'PATCH',
          url: `/api/sos/${sos.id}/status`,
          headers: { authorization: `Bearer ${autorite.token}` },
          payload: { status: 'FAUSSE_ALERTE' },
        })
      ).statusCode,
      400,
    );
    // 409 raccourci OUVERTE -> RESOLUE
    assert.equal(
      (
        await senfish.app.inject({
          method: 'PATCH',
          url: `/api/sos/${sos.id}/status`,
          headers: { authorization: `Bearer ${autorite.token}` },
          payload: { status: 'RESOLUE', resolution_note: 'Raccourci' },
        })
      ).statusCode,
      409,
    );
    // Parcours nominal OUVERTE -> ACQUITTEE -> SECOURS_EN_COURS -> RESOLUE
    const t1 = await senfish.app.inject({
      method: 'PATCH',
      url: `/api/sos/${sos.id}/status`,
      headers: { authorization: `Bearer ${autorite.token}` },
      payload: { status: 'ACQUITTEE', resolution_note: 'Vedette alertée' },
    });
    assert.equal(t1.statusCode, 200);
    assert.ok(t1.json().acknowledged_at);

    const t2 = await senfish.app.inject({
      method: 'PATCH',
      url: `/api/sos/${sos.id}/status`,
      headers: { authorization: `Bearer ${autorite.token}` },
      payload: { status: 'SECOURS_EN_COURS', resolution_note: 'En approche' },
    });
    assert.equal(t2.statusCode, 200);
    assert.equal(t2.json().status, 'SECOURS_EN_COURS');

    const t3 = await senfish.app.inject({
      method: 'PATCH',
      url: `/api/sos/${sos.id}/status`,
      headers: { authorization: `Bearer ${autorite.token}` },
      payload: { status: 'RESOLUE', resolution_note: 'Équipage sauvé' },
    });
    assert.equal(t3.statusCode, 200);
    assert.ok(t3.json().resolved_at);

    // 409 réouverture depuis RESOLUE
    assert.equal(
      (
        await senfish.app.inject({
          method: 'PATCH',
          url: `/api/sos/${sos.id}/status`,
          headers: { authorization: `Bearer ${autorite.token}` },
          payload: { status: 'OUVERTE' },
        })
      ).statusCode,
      409,
    );

    await senfish.app.close();
  });

  it('filtre le flux SSE GET /api/events/stream (401/405, Bearer & ?token=, RBAC/ABAC)', async () => {
    const senfish = await createTestApp();
    const pecheurA = await seedUser(senfish, { email: 'pa.sse@senfish.sn', role: 'PECHEUR' });
    const pecheurB = await seedUser(senfish, { email: 'pb.sse@senfish.sn', role: 'PECHEUR' });
    const autorite = await seedUser(senfish, { email: 'aut.sse@senfish.sn', role: 'AUTORITE_MARITIME' });
    const inspecteur = await seedUser(senfish, { email: 'insp.sse@senfish.sn', role: 'INSPECTEUR_HALIEUTIQUE' });

    // 401 sans token, 405 en POST
    assert.equal((await senfish.app.inject({ method: 'GET', url: '/api/events/stream' })).statusCode, 401);
    assert.equal((await senfish.app.inject({ method: 'POST', url: '/api/events/stream' })).statusCode, 405);

    const vA = (
      await senfish.app.inject({
        method: 'POST',
        url: '/api/vessels',
        headers: { authorization: `Bearer ${pecheurA.token}` },
        payload: {
          name: 'SSE Vessel',
          registration_number: 'SN-SSE-01',
          vessel_type: 'PIROGUE',
          home_port_code: 'KAYAR',
          length_m: 11,
          crew_capacity: 5,
          max_range_nm: 15,
        },
      })
    ).json();

    await senfish.app.listen({ port: 0, host: '127.0.0.1' });
    const addr = senfish.app.server.address();
    const port = typeof addr === 'object' && addr ? addr.port : 0;

    function openSse(path: string, headers: Record<string, string> = {}) {
      const received: string[] = [];
      let reqRef: http.ClientRequest | null = null;
      const connected = new Promise<void>((resolve, reject) => {
        reqRef = http.get(
          { hostname: '127.0.0.1', port, path, headers },
          (res) => {
            if (res.statusCode !== 200) {
              reject(new Error(`SSE status ${res.statusCode}`));
              return;
            }
            res.setEncoding('utf8');
            res.on('data', (chunk: string) => {
              received.push(chunk);
              if (chunk.includes('event: connected')) {
                resolve();
              }
            });
          },
        );
        reqRef.on('error', reject);
      });
      return {
        connected,
        getData: () => received.join(''),
        close: () => reqRef?.destroy(),
      };
    }

    const sAut = openSse('/api/events/stream', { authorization: `Bearer ${autorite.token}` });
    const sPA = openSse(`/api/events/stream?token=${encodeURIComponent(pecheurA.token)}`);
    const sPB = openSse(`/api/events/stream?token=${encodeURIComponent(pecheurB.token)}`);
    const sInsp = openSse(`/api/events/stream?token=${encodeURIComponent(inspecteur.token)}`);

    await Promise.all([sAut.connected, sPA.connected, sPB.connected, sInsp.connected]);

    const sosRes = await senfish.app.inject({
      method: 'POST',
      url: '/api/sos',
      headers: { authorization: `Bearer ${pecheurA.token}` },
      payload: { vessel_id: vA.id, message: 'Alerte SSE' },
    });
    assert.equal(sosRes.statusCode, 201);

    await new Promise((r) => setTimeout(r, 120));

    assert.ok(sAut.getData().includes('event: sos.created'));
    assert.ok(sPA.getData().includes('event: sos.created'));
    assert.ok(!sPB.getData().includes('event: sos.created'));
    assert.ok(!sInsp.getData().includes('event: sos.created'));

    sAut.close();
    sPA.close();
    sPB.close();
    sInsp.close();
    await senfish.app.close();
  });
});
