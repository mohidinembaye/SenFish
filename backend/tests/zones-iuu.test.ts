import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createTestApp, seedUser } from './helpers.js';
import { computeCanonicalHmac } from '../src/iot/hmacVerifier.js';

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

describe('Lot 2 / F2.4 — Zones protégées (5 AMP + BANDE_6NM) & validation GeoJSON', () => {
  it('retourne les 5 AMP du Sénégal et BANDE_6NM à tout rôle authentifié, ADMIN seul peut créer/modifier', async () => {
    const senfish = await createTestApp();
    const admin = await seedUser(senfish, { email: 'adm.zone@senfish.sn', role: 'ADMIN' });
    const autorite = await seedUser(senfish, { email: 'aut.zone@senfish.sn', role: 'AUTORITE_MARITIME' });
    const pecheur = await seedUser(senfish, { email: 'pec.zone@senfish.sn', role: 'PECHEUR' });

    // 401 sans JWT
    assert.equal((await senfish.app.inject({ method: 'GET', url: '/api/zones/protected' })).statusCode, 401);
    // 405 sur DELETE
    assert.equal((await senfish.app.inject({ method: 'DELETE', url: '/api/zones/protected' })).statusCode, 405);

    const listRes = await senfish.app.inject({
      method: 'GET',
      url: '/api/zones/protected',
      headers: { authorization: `Bearer ${pecheur.token}` },
    });
    assert.equal(listRes.statusCode, 200);
    const codes = new Set<string>(listRes.json().items.map((z: { code: string }) => z.code));
    assert.ok(codes.has('AMP_KAYAR'));
    assert.ok(codes.has('AMP_JOAL_FADIOUTH'));
    assert.ok(codes.has('AMP_SAINT_LOUIS'));
    assert.ok(codes.has('AMP_BAMBOUNG'));
    assert.ok(codes.has('AMP_ABENE'));
    assert.ok(codes.has('BANDE_6NM'));

    // 403 si AUTORITE_MARITIME tente de créer
    const validPolygon = {
      type: 'Polygon',
      coordinates: [
        [
          [-17.30, 14.50],
          [-17.20, 14.50],
          [-17.20, 14.60],
          [-17.30, 14.60],
          [-17.30, 14.50],
        ],
      ],
    };
    assert.equal(
      (
        await senfish.app.inject({
          method: 'POST',
          url: '/api/zones/protected',
          headers: { authorization: `Bearer ${autorite.token}` },
          payload: { code: 'AMP_TEST_AUT', name: 'Refusée', zone_type: 'AMP', geometry: validPolygon },
        })
      ).statusCode,
      403,
    );

    // 400 si polygone auto-intersectant (papillon en 8)
    const bowTie = {
      type: 'Polygon',
      coordinates: [
        [
          [-17.30, 14.50],
          [-17.20, 14.60],
          [-17.20, 14.50],
          [-17.30, 14.60],
          [-17.30, 14.50],
        ],
      ],
    };
    const badRes = await senfish.app.inject({
      method: 'POST',
      url: '/api/zones/protected',
      headers: { authorization: `Bearer ${admin.token}` },
      payload: { code: 'AMP_BOWTIE', name: 'Invalide', zone_type: 'AMP', geometry: bowTie },
    });
    assert.equal(badRes.statusCode, 400);
    assert.equal(badRes.json().error.code, 'INVALID_GEOJSON_POLYGON');

    // 201 création valide par ADMIN + 200 PATCH désactivation
    const createRes = await senfish.app.inject({
      method: 'POST',
      url: '/api/zones/protected',
      headers: { authorization: `Bearer ${admin.token}` },
      payload: {
        code: 'AMP_TEST_OK',
        name: 'AMP Test Valide',
        zone_type: 'AMP',
        geometry: validPolygon,
        prohibited_vessel_types: ['PIROGUE', 'CHALUTIER'],
      },
    });
    assert.equal(createRes.statusCode, 201);
    const createdZone = createRes.json();

    const patchRes = await senfish.app.inject({
      method: 'PATCH',
      url: `/api/zones/protected/${createdZone.id}`,
      headers: { authorization: `Bearer ${admin.token}` },
      payload: { is_active: false },
    });
    assert.equal(patchRes.statusCode, 200);
    assert.equal(patchRes.json().is_active, false);

    await senfish.app.close();
  });
});

describe('Lot 2 / F2.5 & F2.6 — Détection INN (5 typologies) & Workflow Enquête', () => {
  it('détecte les 5 typologies INN et n’alerte PAS une pirogue dans BANDE_6NM hors AMP', async () => {
    const senfish = await createTestApp();
    const admin = await seedUser(senfish, { email: 'adm.iuu@senfish.sn', role: 'ADMIN' });
    const autorite = await seedUser(senfish, { email: 'aut.iuu@senfish.sn', role: 'AUTORITE_MARITIME' });
    const pecheur = await seedUser(senfish, { email: 'pec.iuu@senfish.sn', role: 'PECHEUR' });
    const inspecteur = await seedUser(senfish, { email: 'insp.iuu@senfish.sn', role: 'INSPECTEUR_HALIEUTIQUE' });

    const pirogue = (
      await senfish.app.inject({
        method: 'POST',
        url: '/api/vessels',
        headers: { authorization: `Bearer ${pecheur.token}` },
        payload: {
          name: 'Pirogue Légale',
          registration_number: 'SN-PIR-IUU-01',
          vessel_type: 'PIROGUE',
          home_port_code: 'MBOUR',
          length_m: 11,
          crew_capacity: 5,
          max_range_nm: 15,
        },
      })
    ).json();
    const devPirogue = (
      await senfish.app.inject({
        method: 'POST',
        url: '/api/iot/devices',
        headers: { authorization: `Bearer ${pecheur.token}` },
        payload: { vessel_id: pirogue.id, device_type: 'GPS_BEACON', label: 'Balise Pirogue' },
      })
    ).json();

    const chalutier = (
      await senfish.app.inject({
        method: 'POST',
        url: '/api/vessels',
        headers: { authorization: `Bearer ${admin.token}` },
        payload: {
          name: 'Chalutier Suspect',
          registration_number: 'SN-CHL-IUU-01',
          vessel_type: 'CHALUTIER',
          home_port_code: 'SOUMBEDIOUNE',
          owner_id: admin.user.id,
          length_m: 38,
          crew_capacity: 22,
          max_range_nm: 200,
        },
      })
    ).json();
    const devChal = (
      await senfish.app.inject({
        method: 'POST',
        url: '/api/iot/devices',
        headers: { authorization: `Bearer ${admin.token}` },
        payload: { vessel_id: chalutier.id, device_type: 'GPS_BEACON', label: 'Balise Chalutier' },
      })
    ).json();

    const navire2 = (
      await senfish.app.inject({
        method: 'POST',
        url: '/api/vessels',
        headers: { authorization: `Bearer ${admin.token}` },
        payload: {
          name: 'Cargo Transbordement',
          registration_number: 'SN-CHL-IUU-02',
          vessel_type: 'CHALUTIER',
          home_port_code: 'SOUMBEDIOUNE',
          owner_id: admin.user.id,
          length_m: 50,
          crew_capacity: 25,
          max_range_nm: 250,
        },
      })
    ).json();
    const devNav2 = (
      await senfish.app.inject({
        method: 'POST',
        url: '/api/iot/devices',
        headers: { authorization: `Bearer ${admin.token}` },
        payload: { vessel_id: navire2.id, device_type: 'GPS_BEACON', label: 'Balise Cargo' },
      })
    ).json();

    const now = Date.now();

    // 1. Pirogue dans BANDE_6NM hors AMP => ZERO alerte !
    const pBandBody = JSON.stringify({
      latitude: 14.35,
      longitude: -17.01,
      speed_knots: 4.5,
      heading_deg: 180,
      battery_pct: 90,
      recorded_at: new Date(now - 60_000).toISOString(),
    });
    assert.equal(
      (
        await senfish.app.inject({
          method: 'POST',
          url: '/api/iot/telemetry',
          headers: signIot(devPirogue.device.device_id, devPirogue.device_secret, '/api/iot/telemetry', pBandBody),
          payload: pBandBody,
        })
      ).statusCode,
      201,
    );

    const checkPirogue = await senfish.app.inject({
      method: 'GET',
      url: '/api/iuu/alerts',
      headers: { authorization: `Bearer ${autorite.token}` },
    });
    assert.equal(checkPirogue.json().items.length, 0);

    // 2. Pirogue dans AMP_KAYAR => INTRUSION_AMP
    const pAmpBody = JSON.stringify({
      latitude: 14.94,
      longitude: -17.18,
      speed_knots: 4.0,
      heading_deg: 180,
      battery_pct: 88,
      recorded_at: new Date(now - 50_000).toISOString(),
    });
    await senfish.app.inject({
      method: 'POST',
      url: '/api/iot/telemetry',
      headers: signIot(devPirogue.device.device_id, devPirogue.device_secret, '/api/iot/telemetry', pAmpBody),
      payload: pAmpBody,
    });

    // 3. Chalutier dans BANDE_6NM => CHALUTIER_ZONE_6NM
    const cBandBody = JSON.stringify({
      latitude: 14.35,
      longitude: -17.01,
      speed_knots: 6.0,
      heading_deg: 180,
      battery_pct: 92,
      recorded_at: new Date(now - 60 * 60_000).toISOString(),
    });
    await senfish.app.inject({
      method: 'POST',
      url: '/api/iot/telemetry',
      headers: signIot(devChal.device.device_id, devChal.device_secret, '/api/iot/telemetry', cBandBody),
      payload: cBandBody,
    });

    // 4. DARK_VESSEL (chalutier silencieux depuis 60 min à > 1 NM au large)
    const evalDark = await senfish.app.inject({
      method: 'POST',
      url: '/api/safety/evaluate-silence',
      headers: { authorization: `Bearer ${autorite.token}` },
    });
    assert.equal(evalDark.statusCode, 200);
    assert.ok(evalDark.json().iuu_alerts_created >= 1);

    // 5. GPS_SPOOFING (saut > 45 kt)
    const spoofBody = JSON.stringify({
      latitude: 14.80,
      longitude: -17.80,
      speed_knots: 8.0,
      heading_deg: 270,
      battery_pct: 91,
      recorded_at: new Date(now - 58 * 60_000).toISOString(),
    });
    await senfish.app.inject({
      method: 'POST',
      url: '/api/iot/telemetry',
      headers: signIot(devChal.device.device_id, devChal.device_secret, '/api/iot/telemetry', spoofBody),
      payload: spoofBody,
    });

    // 6. LOITERING_TRANSBORDEMENT (2 navires à ~200m, < 2 kt, >= 30 min, hors port)
    const n2Body = JSON.stringify({
      latitude: 14.6015,
      longitude: -17.8500,
      speed_knots: 0.5,
      heading_deg: 90,
      battery_pct: 90,
      recorded_at: new Date(now - 2 * 60_000).toISOString(),
    });
    await senfish.app.inject({
      method: 'POST',
      url: '/api/iot/telemetry',
      headers: signIot(devNav2.device.device_id, devNav2.device_secret, '/api/iot/telemetry', n2Body),
      payload: n2Body,
    });
    for (const offsetMin of [-40, -5]) {
      const lBody = JSON.stringify({
        latitude: 14.6000,
        longitude: -17.8500,
        speed_knots: 0.8,
        heading_deg: 90,
        battery_pct: 90,
        recorded_at: new Date(now + offsetMin * 60_000).toISOString(),
      });
      await senfish.app.inject({
        method: 'POST',
        url: '/api/iot/telemetry',
        headers: signIot(devChal.device.device_id, devChal.device_secret, '/api/iot/telemetry', lBody),
        payload: lBody,
      });
    }

    // RBAC négatif sur GET /api/iuu/alerts
    assert.equal((await senfish.app.inject({ method: 'GET', url: '/api/iuu/alerts' })).statusCode, 401);
    assert.equal(
      (
        await senfish.app.inject({
          method: 'GET',
          url: '/api/iuu/alerts',
          headers: { authorization: `Bearer ${pecheur.token}` },
        })
      ).statusCode,
      403,
    );
    assert.equal(
      (
        await senfish.app.inject({
          method: 'GET',
          url: '/api/iuu/alerts',
          headers: { authorization: `Bearer ${inspecteur.token}` },
        })
      ).statusCode,
      403,
    );

    const allAlerts = await senfish.app.inject({
      method: 'GET',
      url: '/api/iuu/alerts',
      headers: { authorization: `Bearer ${autorite.token}` },
    });
    assert.equal(allAlerts.statusCode, 200);
    const items = allAlerts.json().items as Array<{ id: string; alert_type: string; status: string }>;
    const types = new Set(items.map((a) => a.alert_type));
    assert.ok(types.has('INTRUSION_AMP'), `Expected INTRUSION_AMP in ${[...types]}`);
    assert.ok(types.has('CHALUTIER_ZONE_6NM'), `Expected CHALUTIER_ZONE_6NM in ${[...types]}`);
    assert.ok(types.has('DARK_VESSEL'), `Expected DARK_VESSEL in ${[...types]}`);
    assert.ok(types.has('GPS_SPOOFING'), `Expected GPS_SPOOFING in ${[...types]}`);
    assert.ok(types.has('LOITERING_TRANSBORDEMENT'), `Expected LOITERING_TRANSBORDEMENT in ${[...types]}`);

    // Workflow d'enquête strict (F2.6)
    const target = items.find((a) => a.alert_type === 'CHALUTIER_ZONE_6NM')!;
    // 403 PECHEUR sur PATCH
    assert.equal(
      (
        await senfish.app.inject({
          method: 'PATCH',
          url: `/api/iuu/alerts/${target.id}/status`,
          headers: { authorization: `Bearer ${pecheur.token}` },
          payload: { status: 'FAUSSE_ALERTE', investigation_note: 'Non' },
        })
      ).statusCode,
      403,
    );
    // 409 raccourci DETECTEE -> CONFIRMEE_INFRACTION
    assert.equal(
      (
        await senfish.app.inject({
          method: 'PATCH',
          url: `/api/iuu/alerts/${target.id}/status`,
          headers: { authorization: `Bearer ${autorite.token}` },
          payload: { status: 'CONFIRMEE_INFRACTION', investigation_note: 'Raccourci' },
        })
      ).statusCode,
      409,
    );
    // Nominal DETECTEE -> EN_ENQUETE
    const step1 = await senfish.app.inject({
      method: 'PATCH',
      url: `/api/iuu/alerts/${target.id}/status`,
      headers: { authorization: `Bearer ${autorite.token}` },
      payload: { status: 'EN_ENQUETE', investigation_note: 'Patrouilleur DPSP envoyé' },
    });
    assert.equal(step1.statusCode, 200);
    assert.equal(step1.json().status, 'EN_ENQUETE');
    // 400 si clôture sans investigation_note
    assert.equal(
      (
        await senfish.app.inject({
          method: 'PATCH',
          url: `/api/iuu/alerts/${target.id}/status`,
          headers: { authorization: `Bearer ${autorite.token}` },
          payload: { status: 'CONFIRMEE_INFRACTION', investigation_note: '' },
        })
      ).statusCode,
      400,
    );
    // Nominal EN_ENQUETE -> CONFIRMEE_INFRACTION
    const step2 = await senfish.app.inject({
      method: 'PATCH',
      url: `/api/iuu/alerts/${target.id}/status`,
      headers: { authorization: `Bearer ${autorite.token}` },
      payload: { status: 'CONFIRMEE_INFRACTION', investigation_note: 'PV n°2026-44' },
    });
    assert.equal(step2.statusCode, 200);
    assert.equal(step2.json().status, 'CONFIRMEE_INFRACTION');
    assert.ok(step2.json().closed_at);
    // 409 réouverture depuis CONFIRMEE_INFRACTION
    assert.equal(
      (
        await senfish.app.inject({
          method: 'PATCH',
          url: `/api/iuu/alerts/${target.id}/status`,
          headers: { authorization: `Bearer ${autorite.token}` },
          payload: { status: 'EN_ENQUETE', investigation_note: 'Réouverture' },
        })
      ).statusCode,
      409,
    );

    await senfish.app.close();
  });
});
