import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createTestApp, seedUser } from './helpers.js';
import {
  ResilientOceanAdapter,
  type IOceanConditionProvider,
  type OceanConditions,
} from '../src/adapters/oceanAdapter.js';

describe('Lot 4 — Zones HSI, Océan résilient, Prix Holt-Winters & Admin', () => {
  it('F4.1 : Référentiels officiels (6 espèces & 7 débarcadères) + 401 sans JWT', async () => {
    const senfish = await createTestApp();
    try {
      const pecheur = await seedUser(senfish, { email: 'pec.ref@senfish.sn', role: 'PECHEUR' });

      const unauth = await senfish.app.inject({ method: 'GET', url: '/api/reference/species' });
      assert.equal(unauth.statusCode, 401);

      const spRes = await senfish.app.inject({
        method: 'GET',
        url: '/api/reference/species',
        headers: { authorization: `Bearer ${pecheur.token}` },
      });
      assert.equal(spRes.statusCode, 200);
      const spCodes = (spRes.json().species as Array<{ code: string }>).map((s) => s.code);
      assert.equal(spCodes.length, 6);
      for (const expected of ['SARDINELLE', 'THIOF', 'DORADE', 'THON_ALBACORE', 'POULPE', 'CREVETTE']) {
        assert.ok(spCodes.includes(expected), `Espèce manquante : ${expected}`);
      }

      const siteRes = await senfish.app.inject({
        method: 'GET',
        url: '/api/reference/landing-sites',
        headers: { authorization: `Bearer ${pecheur.token}` },
      });
      assert.equal(siteRes.statusCode, 200);
      const siteNames = (siteRes.json().landing_sites as Array<{ name: string }>).map((s) => s.name);
      assert.equal(siteNames.length, 7);
      for (const expected of [
        'Soumbédioune',
        'Hann',
        'Kayar',
        'Mbour',
        'Joal-Fadiouth',
        'Saint-Louis',
        'Kafountine',
      ]) {
        assert.ok(siteNames.includes(expected), `Débarcadère manquant : ${expected}`);
      }
    } finally {
      await senfish.app.close();
    }
  });

  it('F4.1 : ResilientOceanAdapter — mode live, cache TTL 30 min, expiration et chlorophylle injectable', async () => {
    let nowMs = Date.parse('2026-12-28T08:00:00Z');
    let openMeteoCalls = 0;

    const adapter = new ResilientOceanAdapter({
      nowFn: () => nowMs,
      cacheTtlMs: 30 * 60 * 1000,
      timeoutMs: 3000,
      offlineMode: false,
      chlorophyllProvider: {
        fetchChlorophyllMgM3: async () => 2.85,
      },
      fetchImpl: async () => {
        openMeteoCalls += 1;
        return new Response(
          JSON.stringify({
            current: {
              sea_surface_temperature: 21.5,
              wave_height: 1.4,
              wave_period: 11.2,
              ocean_current_velocity: 0.6,
              ocean_current_direction: 190,
            },
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      },
    });

    const senfish = await createTestApp({ oceanProvider: adapter });
    try {
      const pecheur = await seedUser(senfish, { email: 'pec.ocean@senfish.sn', role: 'PECHEUR' });

      const first = await senfish.app.inject({
        method: 'GET',
        url: '/api/fishing-zones/ocean-conditions?region=DAKAR',
        headers: { authorization: `Bearer ${pecheur.token}` },
      });
      assert.equal(first.statusCode, 200);
      assert.equal(first.json().data_source, 'live');
      assert.equal(first.json().sst_c, 21.5);
      assert.equal(first.json().wave_height_m, 1.4);
      assert.equal(first.json().chlorophyll_mg_m3, 2.85);
      assert.equal(first.json().sea_safety_status, 'SAFE');
      assert.equal(openMeteoCalls, 1);

      // 5 minutes plus tard : cache hit
      nowMs += 5 * 60 * 1000;
      const second = await senfish.app.inject({
        method: 'GET',
        url: '/api/fishing-zones/ocean-conditions?region=DAKAR',
        headers: { authorization: `Bearer ${pecheur.token}` },
      });
      assert.equal(second.statusCode, 200);
      assert.equal(second.json().data_source, 'cache');
      assert.equal(openMeteoCalls, 1);

      // 31 minutes après le 1er appel : expiration TTL -> nouveau live
      nowMs += 26 * 60 * 1000;
      const third = await senfish.app.inject({
        method: 'GET',
        url: '/api/fishing-zones/ocean-conditions?region=DAKAR',
        headers: { authorization: `Bearer ${pecheur.token}` },
      });
      assert.equal(third.statusCode, 200);
      assert.equal(third.json().data_source, 'live');
      assert.equal(openMeteoCalls, 2);

      // Région ou coordonnées invalides -> 400
      const badRegion = await senfish.app.inject({
        method: 'GET',
        url: '/api/fishing-zones/ocean-conditions?region=MARS',
        headers: { authorization: `Bearer ${pecheur.token}` },
      });
      assert.equal(badRegion.statusCode, 400);

      const badLat = await senfish.app.inject({
        method: 'GET',
        url: '/api/fishing-zones/ocean-conditions?lat=99&lon=-17.5',
        headers: { authorization: `Bearer ${pecheur.token}` },
      });
      assert.equal(badLat.statusCode, 400);
    } finally {
      await senfish.app.close();
    }
  });

  it('F4.1 : ResilientOceanAdapter — fallback déterministe sur HTTP 503 et timeout réseau strict', async () => {
    const adapter503 = new ResilientOceanAdapter({
      offlineMode: false,
      timeoutMs: 3000,
      fetchImpl: async () => new Response('Unavailable', { status: 503 }),
    });
    const r503 = await adapter503.getConditions(14.32, -17.15);
    assert.equal(r503.data_source, 'fallback');
    assert.ok(Number.isFinite(r503.sst_c) && Number.isFinite(r503.wave_height_m));

    const start = Date.now();
    const adapterTimeout = new ResilientOceanAdapter({
      offlineMode: false,
      timeoutMs: 120,
      fetchImpl: async (_url, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            reject(new DOMException('Aborted', 'AbortError'));
          });
        }),
    });
    const rTimeout = await adapterTimeout.getConditions(14.32, -17.15);
    const elapsed = Date.now() - start;
    assert.equal(rTimeout.data_source, 'fallback');
    assert.ok(elapsed < 1000, `Timeout trop lent : ${elapsed} ms`);
    assert.equal(rTimeout.sst_c, r503.sst_c);
    assert.equal(rTimeout.chlorophyll_mg_m3, r503.chlorophyll_mg_m3);
  });

  it('F4.2 : Prévision HSI déterministe, tri décroissant, exclusion stricte AMP & validation 400/401', async () => {
    const highWaveProvider: IOceanConditionProvider = {
      async getConditions(lat: number): Promise<OceanConditions> {
        // Houle dangereuse au sud (< 14.0), calme ailleurs
        const wave = lat < 14.0 ? 2.9 : lat > 15.5 ? 2.1 : 1.3;
        return {
          sst_c: 21.0,
          chlorophyll_mg_m3: 2.5,
          current_speed_ms: 0.4,
          current_dir_deg: 190,
          wave_height_m: wave,
          wave_period_s: 11.0,
          data_source: 'fallback',
          observed_at: '2026-12-28T08:00:00Z',
        };
      },
    };

    const senfish = await createTestApp({ oceanProvider: highWaveProvider });
    try {
      const pecheur = await seedUser(senfish, { email: 'pec.hsi@senfish.sn', role: 'PECHEUR' });

      const unauth = await senfish.app.inject({
        method: 'GET',
        url: '/api/fishing-zones/forecast?species=SARDINELLE',
      });
      assert.equal(unauth.statusCode, 401);

      const missingSp = await senfish.app.inject({
        method: 'GET',
        url: '/api/fishing-zones/forecast',
        headers: { authorization: `Bearer ${pecheur.token}` },
      });
      assert.equal(missingSp.statusCode, 400);

      const badSp = await senfish.app.inject({
        method: 'GET',
        url: '/api/fishing-zones/forecast?species=SAUMON_NORVEGIEN',
        headers: { authorization: `Bearer ${pecheur.token}` },
      });
      assert.equal(badSp.statusCode, 400);

      const badRegion = await senfish.app.inject({
        method: 'GET',
        url: '/api/fishing-zones/forecast?species=THIOF&region=MARS',
        headers: { authorization: `Bearer ${pecheur.token}` },
      });
      assert.equal(badRegion.statusCode, 400);

      const res1 = await senfish.app.inject({
        method: 'GET',
        url: '/api/fishing-zones/forecast?species=SARDINELLE',
        headers: { authorization: `Bearer ${pecheur.token}` },
      });
      const res2 = await senfish.app.inject({
        method: 'GET',
        url: '/api/fishing-zones/forecast?species=SARDINELLE',
        headers: { authorization: `Bearer ${pecheur.token}` },
      });
      assert.equal(res1.statusCode, 200);
      assert.deepEqual(res1.json().zones, res2.json().zones);

      const zones = res1.json().zones as Array<{
        zone_code: string;
        hsi_score: number;
        sea_safety_status: string;
        in_protected_amp: boolean;
        recommended: boolean;
        factors: { wave_height_m: number; contributions: { sst: number; chlorophyll: number; current: number } };
      }>;
      assert.ok(zones.length >= 6);

      for (let i = 0; i < zones.length; i++) {
        const z = zones[i]!;
        assert.ok(Number.isFinite(z.hsi_score) && z.hsi_score >= 0 && z.hsi_score <= 100);
        assert.ok(['SAFE', 'CAUTION', 'DANGER'].includes(z.sea_safety_status));
        assert.ok(Number.isFinite(z.factors.contributions.sst));
        if (z.in_protected_amp) {
          assert.equal(z.recommended, false, `La zone AMP ${z.zone_code} ne doit jamais être recommandée`);
        }
        if (z.factors.wave_height_m >= 2.5) {
          assert.equal(z.sea_safety_status, 'DANGER');
          assert.equal(z.recommended, false);
        }
        if (i > 0) {
          assert.ok(zones[i - 1]!.hsi_score >= z.hsi_score, 'Les zones doivent être triées par hsi_score DESC');
        }
      }
      assert.ok(zones.some((z) => z.in_protected_amp), 'Au moins une cellule AMP doit être évaluée');
      assert.ok(zones.some((z) => z.recommended), 'Au moins une zone hors AMP SAFE doit être recommandée');
    } finally {
      await senfish.app.close();
    }
  });

  it('F4.3 : Prix des marchés, comparateur 7 débarcadères & prévisions Holt-Winters 7j/14j + mode dégradé', async () => {
    const senfish = await createTestApp();
    try {
      const inspecteur = await seedUser(senfish, {
        email: 'insp.mkt@senfish.sn',
        role: 'INSPECTEUR_HALIEUTIQUE',
      });
      const pecheur = await seedUser(senfish, { email: 'pec.mkt@senfish.sn', role: 'PECHEUR' });
      const autorite = await seedUser(senfish, {
        email: 'aut.mkt@senfish.sn',
        role: 'AUTORITE_MARITIME',
      });

      // Précédence RBAC : PECHEUR et AUTORITE_MARITIME -> 403
      for (const actor of [pecheur, autorite]) {
        const forbidden = await senfish.app.inject({
          method: 'POST',
          url: '/api/market/prices',
          headers: { authorization: `Bearer ${actor.token}` },
          payload: {
            species_code: 'THIOF',
            landing_site_code: 'KAYAR',
            price_fcfa_kg: 4500,
            observed_date: '2026-12-26',
          },
        });
        assert.equal(forbidden.statusCode, 403);
      }

      // Validations 400
      const badSite = await senfish.app.inject({
        method: 'POST',
        url: '/api/market/prices',
        headers: { authorization: `Bearer ${inspecteur.token}` },
        payload: {
          species_code: 'THIOF',
          landing_site_code: 'PORT_INCONNU',
          price_fcfa_kg: 4500,
          observed_date: '2026-12-26',
        },
      });
      assert.equal(badSite.statusCode, 400);

      const badPrice = await senfish.app.inject({
        method: 'POST',
        url: '/api/market/prices',
        headers: { authorization: `Bearer ${inspecteur.token}` },
        payload: {
          species_code: 'THIOF',
          landing_site_code: 'KAYAR',
          price_fcfa_kg: -100,
          observed_date: '2026-12-26',
        },
      });
      assert.equal(badPrice.statusCode, 400);

      // Saisie THIOF sur 3 débarcadères
      for (const row of [
        { site: 'SOUMBEDIOUNE', price: 5400 },
        { site: 'KAYAR', price: 4800 },
        { site: 'MBOUR', price: 5100 },
      ]) {
        const res = await senfish.app.inject({
          method: 'POST',
          url: '/api/market/prices',
          headers: { authorization: `Bearer ${inspecteur.token}` },
          payload: {
            species_code: 'THIOF',
            landing_site_code: row.site,
            price_fcfa_kg: row.price,
            volume_kg: 450,
            observed_date: '2026-12-26',
          },
        });
        assert.equal(res.statusCode, 201);
      }

      const compareRes = await senfish.app.inject({
        method: 'GET',
        url: '/api/market/prices/compare?species=THIOF',
        headers: { authorization: `Bearer ${pecheur.token}` },
      });
      assert.equal(compareRes.statusCode, 200);
      const cmp = compareRes.json();
      assert.equal(cmp.sites.length, 7);
      assert.equal(cmp.sites_with_data, 3);
      assert.equal(cmp.national_avg_fcfa, 5100);
      assert.equal(cmp.recommended_site.landing_site_code, 'SOUMBEDIOUNE');

      // Audit présent
      const audits = await senfish.repos.listAuditLogs({
        action: 'MARKET_PRICE_RECORDED',
        limit: 10,
        offset: 0,
      });
      assert.ok(audits.length >= 3);

      // Injection de 28 jours pour SARDINELLE à KAYAR
      for (let i = 0; i < 28; i++) {
        const d = new Date('2026-11-29T00:00:00Z');
        d.setUTCDate(d.getUTCDate() + i);
        const price = 780 + (i % 7) * 20 + i * 3;
        await senfish.repos.createMarketPrice({
          speciesCode: 'SARDINELLE',
          landingSiteCode: 'KAYAR',
          priceFcfaKg: price,
          volumeKg: 600 + (i % 5) * 80,
          demandSignal: null,
          observedDate: d.toISOString().slice(0, 10),
          recordedBy: inspecteur.user.id,
        });
      }

      for (const horizon of [7, 14]) {
        const f1 = await senfish.app.inject({
          method: 'GET',
          url: `/api/market/prices/forecast?species=SARDINELLE&landing_site=KAYAR&horizon=${horizon}`,
          headers: { authorization: `Bearer ${pecheur.token}` },
        });
        const f2 = await senfish.app.inject({
          method: 'GET',
          url: `/api/market/prices/forecast?species=SARDINELLE&landing_site=KAYAR&horizon=${horizon}`,
          headers: { authorization: `Bearer ${pecheur.token}` },
        });
        assert.equal(f1.statusCode, 200);
        assert.deepEqual(f1.json(), f2.json());
        const body = f1.json();
        assert.equal(body.model, 'HOLT_WINTERS_ADDITIVE');
        assert.equal(body.sample_size, 28);
        assert.equal(body.forecasts.length, horizon);
        assert.ok(['HAUSSE', 'STABLE', 'BAISSE'].includes(body.trend_direction));
        for (const day of body.forecasts) {
          assert.ok(day.confidence_lower_fcfa > 0);
          assert.ok(day.confidence_lower_fcfa <= day.predicted_price_fcfa);
          assert.ok(day.predicted_price_fcfa <= day.confidence_upper_fcfa);
          assert.ok(day.demand_index >= 0 && day.demand_index <= 100);
        }
      }

      // Mode dégradé (< 7 points) : POULPE à KAFOUNTINE (3 points)
      for (const day of ['2026-12-24', '2026-12-25', '2026-12-26']) {
        await senfish.repos.createMarketPrice({
          speciesCode: 'POULPE',
          landingSiteCode: 'KAFOUNTINE',
          priceFcfaKg: 3800,
          volumeKg: 120,
          demandSignal: null,
          observedDate: day,
          recordedBy: inspecteur.user.id,
        });
      }
      const degraded = await senfish.app.inject({
        method: 'GET',
        url: '/api/market/prices/forecast?species=POULPE&landing_site=KAFOUNTINE&horizon=7',
        headers: { authorization: `Bearer ${pecheur.token}` },
      });
      assert.equal(degraded.statusCode, 200);
      assert.equal(degraded.json().confidence_level, 'LOW');
      assert.equal(degraded.json().model, 'DEGRADED_BASELINE');
      for (const day of degraded.json().forecasts) {
        assert.ok(day.confidence_lower_fcfa > 0);
        assert.ok(day.confidence_lower_fcfa <= day.predicted_price_fcfa);
        assert.ok(day.predicted_price_fcfa <= day.confidence_upper_fcfa);
      }

      // Horizon invalide -> 400
      const badHorizon = await senfish.app.inject({
        method: 'GET',
        url: '/api/market/prices/forecast?species=THIOF&landing_site=KAYAR&horizon=30',
        headers: { authorization: `Bearer ${pecheur.token}` },
      });
      assert.equal(badHorizon.statusCode, 400);
    } finally {
      await senfish.app.close();
    }
  });

  it('F4.4 : Admin — gestion utilisateurs, protection dernier ADMIN 409 & effet immédiat des seuils dynamiques', async () => {
    const senfish = await createTestApp();
    try {
      const admin = await seedUser(senfish, { email: 'admin.unique@senfish.sn', role: 'ADMIN' });
      const pecheur = await seedUser(senfish, { email: 'pec.admin@senfish.sn', role: 'PECHEUR' });
      const inspecteur = await seedUser(senfish, {
        email: 'insp.admin@senfish.sn',
        role: 'INSPECTEUR_HALIEUTIQUE',
      });
      const autorite = await seedUser(senfish, {
        email: 'aut.admin@senfish.sn',
        role: 'AUTORITE_MARITIME',
      });

      // Précédence 405 avant 401
      const wrongMethod = await senfish.app.inject({ method: 'DELETE', url: '/api/admin/users' });
      assert.equal(wrongMethod.statusCode, 405);

      // 401 sans JWT, 403 pour non-ADMIN
      assert.equal(
        (await senfish.app.inject({ method: 'GET', url: '/api/admin/users' })).statusCode,
        401,
      );
      for (const nonAdmin of [pecheur, inspecteur, autorite]) {
        assert.equal(
          (
            await senfish.app.inject({
              method: 'GET',
              url: '/api/admin/users',
              headers: { authorization: `Bearer ${nonAdmin.token}` },
            })
          ).statusCode,
          403,
        );
        assert.equal(
          (
            await senfish.app.inject({
              method: 'PUT',
              url: '/api/admin/thresholds/cold_chain_fresh_max_c',
              headers: { authorization: `Bearer ${nonAdmin.token}` },
              payload: { value: 3.5 },
            })
          ).statusCode,
          403,
        );
      }

      // Liste utilisateurs sans password_hash
      const listUsers = await senfish.app.inject({
        method: 'GET',
        url: '/api/admin/users',
        headers: { authorization: `Bearer ${admin.token}` },
      });
      assert.equal(listUsers.statusCode, 200);
      assert.ok(!listUsers.body.includes('password_hash'));

      // Protection du dernier ADMIN actif -> 409 Conflict
      const downgradeLast = await senfish.app.inject({
        method: 'PATCH',
        url: `/api/admin/users/${admin.user.id}/role`,
        headers: { authorization: `Bearer ${admin.token}` },
        payload: { role: 'PECHEUR' },
      });
      assert.equal(downgradeLast.statusCode, 409);
      assert.equal(downgradeLast.json().error.code, 'LAST_ACTIVE_ADMIN_PROTECTED');

      const deactivateLast = await senfish.app.inject({
        method: 'PATCH',
        url: `/api/admin/users/${admin.user.id}/status`,
        headers: { authorization: `Bearer ${admin.token}` },
        payload: { is_active: false },
      });
      assert.equal(deactivateLast.statusCode, 409);

      // Changement de rôle + désactivation d'un compte tiers
      const roleUpd = await senfish.app.inject({
        method: 'PATCH',
        url: `/api/admin/users/${pecheur.user.id}/role`,
        headers: { authorization: `Bearer ${admin.token}` },
        payload: { role: 'INSPECTEUR_HALIEUTIQUE' },
      });
      assert.equal(roleUpd.statusCode, 200);
      assert.equal(roleUpd.json().user.role, 'INSPECTEUR_HALIEUTIQUE');

      const disableRes = await senfish.app.inject({
        method: 'PATCH',
        url: `/api/admin/users/${pecheur.user.id}/status`,
        headers: { authorization: `Bearer ${admin.token}` },
        payload: { is_active: false },
      });
      assert.equal(disableRes.statusCode, 200);

      // Le compte désactivé reçoit 401 sur /api/auth/me
      const meDisabled = await senfish.app.inject({
        method: 'GET',
        url: '/api/auth/me',
        headers: { authorization: `Bearer ${pecheur.token}` },
      });
      assert.equal(meDisabled.statusCode, 401);

      // Modification dynamique d'un seuil + bornes 400 + clé inconnue 404
      const thresholdsRes = await senfish.app.inject({
        method: 'GET',
        url: '/api/admin/thresholds',
        headers: { authorization: `Bearer ${admin.token}` },
      });
      assert.equal(thresholdsRes.statusCode, 200);

      assert.equal(
        (
          await senfish.app.inject({
            method: 'PUT',
            url: '/api/admin/thresholds/cold_chain_fresh_max_c',
            headers: { authorization: `Bearer ${admin.token}` },
            payload: { value: 25.0 },
          })
        ).statusCode,
        400,
      );
      assert.equal(
        (
          await senfish.app.inject({
            method: 'PUT',
            url: '/api/admin/thresholds/cle_inexistante',
            headers: { authorization: `Bearer ${admin.token}` },
            payload: { value: 10 },
          })
        ).statusCode,
        404,
      );

      // Abaisse cold_chain_fresh_max_c de 4.0 -> 3.0
      const updThr = await senfish.app.inject({
        method: 'PUT',
        url: '/api/admin/thresholds/cold_chain_fresh_max_c',
        headers: { authorization: `Bearer ${admin.token}` },
        payload: { value: 3.0 },
      });
      assert.equal(updThr.statusCode, 200);
      assert.equal(updThr.json().threshold.value_numeric, 3.0);

      const thrAudits = await senfish.repos.listAuditLogs({
        action: 'THRESHOLD_UPDATED',
        limit: 5,
        offset: 0,
      });
      assert.equal(thrAudits.length, 1);
      assert.equal(thrAudits[0]!.metadata.old_value, 4.0);
      assert.equal(thrAudits[0]!.metadata.new_value, 3.0);

      // Vérifie l'effet immédiat sur la chaîne du froid : 3.5 °C devient une rupture !
      const vessel = await senfish.repos.createVessel({
        ownerId: autorite.user.id,
        registrationNumber: 'SN-THR-001',
        name: 'Pirogue Seuil',
        vesselType: 'PIROGUE',
        homePortCode: 'KAYAR',
        lengthM: 11,
        crewCapacity: 5,
        maxRangeNm: 15,
      });
      const lotRes = await senfish.app.inject({
        method: 'POST',
        url: '/api/lots',
        headers: { authorization: `Bearer ${admin.token}` },
        payload: {
          vessel_id: vessel.id,
          species_code: 'SARDINELLE',
          weight_kg: 150,
          preservation_mode: 'FRAIS',
          capture_lat: 14.92,
          capture_lon: -17.25,
          capture_zone_label: 'Fosse de Kayar',
        },
      });
      assert.equal(lotRes.statusCode, 201);
      const lotCode = (lotRes.json().lot_code ?? lotRes.json().lot?.lot_code) as string;

      const coldRes = await senfish.app.inject({
        method: 'POST',
        url: `/api/lots/${lotCode}/cold-chain`,
        headers: { authorization: `Bearer ${inspecteur.token}` },
        payload: {
          temperature_c: 3.5,
          location_label: 'Cale test seuil',
        },
      });
      assert.equal(coldRes.statusCode, 201);
      const reading = coldRes.json().reading ?? coldRes.json();
      assert.equal(reading.is_breach, true);
      assert.equal(reading.threshold_c, 3.0);
    } finally {
      await senfish.app.close();
    }
  });
});
