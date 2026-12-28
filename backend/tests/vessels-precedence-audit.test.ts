import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createTestApp, seedUser } from './helpers.js';

describe('Lot 1 / F1.3 & F1.4 — Précédence HTTP, Flotte ABAC & Audit Immuable', () => {
  it('respecte la précédence stricte 405 -> 401 -> 403 -> 400 -> 409 sur /api/vessels', async () => {
    const senfish = await createTestApp();
    try {
      const pecheurA = await seedUser(senfish, { email: 'pa@senfish.sn', role: 'PECHEUR' });
      const autorite = await seedUser(senfish, { email: 'aut@senfish.sn', role: 'AUTORITE_MARITIME' });

      // Création initiale
      const created = await senfish.app.inject({
        method: 'POST',
        url: '/api/vessels',
        headers: { authorization: `Bearer ${pecheurA.token}` },
        payload: {
          name: 'Gaïndé Kayar',
          registration_number: 'SN-DKR-001',
          vessel_type: 'PIROGUE',
          home_port_code: 'KAYAR',
          length_m: 12.0,
          crew_capacity: 6,
          max_range_nm: 15,
        },
      });
      assert.equal(created.statusCode, 201);

      // 405 sans JWT
      const r405 = await senfish.app.inject({ method: 'DELETE', url: '/api/vessels' });
      assert.equal(r405.statusCode, 405);
      assert.ok(r405.headers.allow?.toString().includes('GET'));

      // 401 avant 400
      const r401 = await senfish.app.inject({
        method: 'POST',
        url: '/api/vessels',
        payload: { name: '' },
      });
      assert.equal(r401.statusCode, 401);

      // 403 avant 400 (AUTORITE_MARITIME ne crée pas de navire)
      const r403 = await senfish.app.inject({
        method: 'POST',
        url: '/api/vessels',
        headers: { authorization: `Bearer ${autorite.token}` },
        payload: { name: '', vessel_type: 'INCONNU' },
      });
      assert.equal(r403.statusCode, 403);

      // 400
      const r400 = await senfish.app.inject({
        method: 'POST',
        url: '/api/vessels',
        headers: { authorization: `Bearer ${pecheurA.token}` },
        payload: { name: '', registration_number: '', vessel_type: 'PIROGUE', max_range_nm: -5 },
      });
      assert.equal(r400.statusCode, 400);

      // 409 doublon immatriculation
      const r409 = await senfish.app.inject({
        method: 'POST',
        url: '/api/vessels',
        headers: { authorization: `Bearer ${pecheurA.token}` },
        payload: {
          name: 'Doublon',
          registration_number: 'SN-DKR-001',
          vessel_type: 'PIROGUE',
          home_port_code: 'SOUMBEDIOUNE',
          length_m: 11,
          crew_capacity: 6,
          max_range_nm: 15,
        },
      });
      assert.equal(r409.statusCode, 409);
    } finally {
      await senfish.app.close();
    }
  });

  it('applique l\'isolation ABAC stricte entre pêcheurs et autorise CHALUTIER uniquement à ADMIN', async () => {
    const senfish = await createTestApp();
    try {
      const admin = await seedUser(senfish, { email: 'admin@senfish.sn', role: 'ADMIN' });
      const pecheurA = await seedUser(senfish, { email: 'pa@senfish.sn', role: 'PECHEUR' });
      const pecheurB = await seedUser(senfish, { email: 'pb@senfish.sn', role: 'PECHEUR' });

      // PECHEUR ne peut pas créer un CHALUTIER
      const chalDenied = await senfish.app.inject({
        method: 'POST',
        url: '/api/vessels',
        headers: { authorization: `Bearer ${pecheurA.token}` },
        payload: {
          name: 'Chalutier Interdit',
          registration_number: 'SN-IND-999',
          vessel_type: 'CHALUTIER',
          home_port_code: 'HANN',
          length_m: 35,
          crew_capacity: 20,
        },
      });
      assert.equal(chalDenied.statusCode, 403);

      // PECHEUR ne peut pas forcer owner_id tiers
      const spoofOwner = await senfish.app.inject({
        method: 'POST',
        url: '/api/vessels',
        headers: { authorization: `Bearer ${pecheurA.token}` },
        payload: {
          name: 'Pirogue Usurpée',
          registration_number: 'SN-KYR-888',
          vessel_type: 'PIROGUE',
          home_port_code: 'KAYAR',
          length_m: 10,
          crew_capacity: 5,
          owner_id: pecheurB.user.id,
        },
      });
      assert.equal(spoofOwner.statusCode, 403);

      // ADMIN peut créer un CHALUTIER
      const chalOk = await senfish.app.inject({
        method: 'POST',
        url: '/api/vessels',
        headers: { authorization: `Bearer ${admin.token}` },
        payload: {
          name: 'Atlantic Star',
          registration_number: 'SN-IND-9001',
          vessel_type: 'CHALUTIER',
          home_port_code: 'HANN',
          length_m: 42,
          crew_capacity: 25,
          owner_id: pecheurB.user.id,
        },
      });
      assert.equal(chalOk.statusCode, 201);
      const vesselBId = (chalOk.json() as { id: string }).id;

      // PECHEUR_A ne peut pas lire ni patcher le navire de B (403 avant 400!)
      const getDenied = await senfish.app.inject({
        method: 'GET',
        url: `/api/vessels/${vesselBId}`,
        headers: { authorization: `Bearer ${pecheurA.token}` },
      });
      assert.equal(getDenied.statusCode, 403);

      const patchDenied = await senfish.app.inject({
        method: 'PATCH',
        url: `/api/vessels/${vesselBId}`,
        headers: { authorization: `Bearer ${pecheurA.token}` },
        payload: { max_range_nm: -999 },
      });
      assert.equal(patchDenied.statusCode, 403);
    } finally {
      await senfish.app.close();
    }
  });

  it('protège /api/audit-logs (ADMIN uniquement) et bloque toute mutation en 405', async () => {
    const senfish = await createTestApp();
    try {
      const admin = await seedUser(senfish, { email: 'admin@senfish.sn', role: 'ADMIN' });
      const pecheur = await seedUser(senfish, { email: 'p@senfish.sn', role: 'PECHEUR' });

      // 401 visiteur
      assert.equal((await senfish.app.inject({ method: 'GET', url: '/api/audit-logs' })).statusCode, 401);
      // 403 pêcheur
      assert.equal(
        (
          await senfish.app.inject({
            method: 'GET',
            url: '/api/audit-logs',
            headers: { authorization: `Bearer ${pecheur.token}` },
          })
        ).statusCode,
        403,
      );
      // 200 ADMIN
      const ok = await senfish.app.inject({
        method: 'GET',
        url: '/api/audit-logs',
        headers: { authorization: `Bearer ${admin.token}` },
      });
      assert.equal(ok.statusCode, 200);

      // 405 append-only
      for (const [method, url] of [
        ['POST', '/api/audit-logs'],
        ['PUT', '/api/audit-logs'],
        ['PATCH', '/api/audit-logs'],
        ['DELETE', '/api/audit-logs'],
        ['PUT', '/api/audit-logs/1'],
        ['PATCH', '/api/audit-logs/1'],
        ['DELETE', '/api/audit-logs/1'],
      ] as const) {
        const res = await senfish.app.inject({
          method,
          url,
          headers: { authorization: `Bearer ${admin.token}` },
        });
        assert.equal(res.statusCode, 405, `${method} ${url} doit retourner 405`);
        assert.equal(res.headers.allow, 'GET');
      }
    } finally {
      await senfish.app.close();
    }
  });
});
