import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { createTestApp, seedUser } from './helpers.js';
import type { SenFishApp } from '../src/app.js';
import { computeCanonicalHmac } from '../src/iot/hmacVerifier.js';

function signHmacHeaders(
  deviceId: string,
  secret: string,
  method: string,
  path: string,
  rawBody: string,
) {
  const ts = Math.floor(Date.now() / 1000);
  const sig = computeCanonicalHmac({
    deviceId,
    timestamp: ts,
    method,
    path,
    rawBody: Buffer.from(rawBody, 'utf8'),
    secret,
  });
  return {
    'x-device-id': deviceId,
    'x-device-timestamp': String(ts),
    'x-device-signature': sig,
  };
}

// Minimal valid magic byte buffers
const JPEG_BYTES = Buffer.concat([
  Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]),
  Buffer.from('fake-jpeg-body-content'),
]);
const PNG_BYTES = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  Buffer.from('fake-png-body-content'),
]);
const PDF_BYTES = Buffer.from('%PDF-1.7\n1 0 obj\n<<>>\nendobj\n%%EOF\n', 'utf8');

function buildMultipart(
  fields: Record<string, string>,
  file?: { fieldName: string; filename: string; contentType: string; content: Buffer },
): { body: Buffer; contentType: string } {
  const boundary = `----SenFishBoundary${crypto.randomBytes(6).toString('hex')}`;
  const parts: Buffer[] = [];
  for (const [key, value] of Object.entries(fields)) {
    parts.push(
      Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="${key}"\r\n\r\n${value}\r\n`,
        'utf8',
      ),
    );
  }
  if (file) {
    parts.push(
      Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="${file.fieldName}"; filename="${file.filename}"\r\nContent-Type: ${file.contentType}\r\n\r\n`,
        'utf8',
      ),
    );
    parts.push(file.content);
    parts.push(Buffer.from('\r\n', 'utf8'));
  }
  parts.push(Buffer.from(`--${boundary}--\r\n`, 'utf8'));
  return {
    body: Buffer.concat(parts),
    contentType: `multipart/form-data; boundary=${boundary}`,
  };
}

async function uploadMediaMultipart(
  app: FastifyInstance,
  token: string,
  bucket: string,
  file: { filename: string; contentType: string; content: Buffer },
) {
  const { body, contentType } = buildMultipart({ bucket }, { fieldName: 'file', ...file });
  return app.inject({
    method: 'POST',
    url: '/api/media/upload',
    headers: {
      authorization: `Bearer ${token}`,
      'content-type': contentType,
    },
    payload: body,
  });
}

describe('Lot 3 — Médias MinIO, Traçabilité halieutique, Chaîne du froid & QR Public (F3.1..F3.5)', () => {
  let ctx: SenFishApp;
  let adminToken: string;
  let authorityToken: string;
  let inspectorToken: string;
  let pecheurAToken: string;
  let pecheurAId: string;
  let pecheurBToken: string;
  let vesselAId: string;

  beforeEach(async () => {
    ctx = await createTestApp();
    const admin = await seedUser(ctx, { role: 'ADMIN', email: 'admin@senfish.sn' });
    adminToken = admin.token;
    const authority = await seedUser(ctx, {
      role: 'AUTORITE_MARITIME',
      email: 'autorite@senfish.sn',
    });
    authorityToken = authority.token;
    const inspector = await seedUser(ctx, {
      role: 'INSPECTEUR_HALIEUTIQUE',
      email: 'inspecteur@senfish.sn',
    });
    inspectorToken = inspector.token;
    const pecheurA = await seedUser(ctx, { role: 'PECHEUR', email: 'moussa.diop@senfish.sn' });
    pecheurAToken = pecheurA.token;
    pecheurAId = pecheurA.user.id;
    const pecheurB = await seedUser(ctx, { role: 'PECHEUR', email: 'ibrahima.sow@senfish.sn' });
    pecheurBToken = pecheurB.token;

    const vesselRes = await ctx.app.inject({
      method: 'POST',
      url: '/api/vessels',
      headers: { authorization: `Bearer ${pecheurAToken}` },
      payload: {
        registration_number: 'SN-KYR-2026-01',
        name: 'Gaïndé Kayar',
        vessel_type: 'PIROGUE',
        home_port_code: 'KAYAR',
        length_m: 12,
        crew_capacity: 6,
        max_range_nm: 15,
      },
    });
    assert.equal(vesselRes.statusCode, 201);
    vesselAId = vesselRes.json().id as string;
  });

  afterEach(async () => {
    await ctx.app.close();
  });

  describe('F3.1 — Upload sécurisé MinIO (MIME + magic bytes + <= 5 Mo + UUID) & Proxy nosniff', () => {
    it('upload JPEG valide dans captures par PECHEUR, renommé UUIDv4, servi avec nosniff & CSP sandbox', async () => {
      const res = await uploadMediaMultipart(ctx.app, pecheurAToken, 'captures', {
        filename: '../../capture_thiof.jpg',
        contentType: 'image/jpeg',
        content: JPEG_BYTES,
      });
      assert.equal(res.statusCode, 201);
      const body = res.json();
      assert.equal(body.bucket, 'captures');
      assert.equal(body.mime_type, 'image/jpeg');
      assert.equal(body.size_bytes, JPEG_BYTES.length);
      assert.match(body.object_key, /^[0-9a-f-]{36}\.jpg$/);
      assert.ok(!body.object_key.includes('..'));
      assert.ok(!body.object_key.includes('capture_thiof'));

      const getRes = await ctx.app.inject({
        method: 'GET',
        url: `/api/media/${body.id}`,
        headers: { authorization: `Bearer ${pecheurAToken}` },
      });
      assert.equal(getRes.statusCode, 200);
      assert.equal(getRes.headers['content-type'], 'image/jpeg');
      assert.equal(getRes.headers['x-content-type-options'], 'nosniff');
      assert.ok(String(getRes.headers['content-security-policy']).includes('sandbox'));
      assert.deepEqual(getRes.rawPayload, JPEG_BYTES);
    });

    it('upload certificat PDF valide dans certificats par INSPECTEUR_HALIEUTIQUE', async () => {
      const res = await uploadMediaMultipart(ctx.app, inspectorToken, 'certificats', {
        filename: 'cert_sanitaire.pdf',
        contentType: 'application/pdf',
        content: PDF_BYTES,
      });
      assert.equal(res.statusCode, 201);
      const body = res.json();
      assert.equal(body.bucket, 'certificats');
      assert.equal(body.mime_type, 'application/pdf');
      assert.match(body.object_key, /^[0-9a-f-]{36}\.pdf$/);
    });

    it('rejette faux JPEG (SVG), faux PNG (HTML), PDF dans captures, faux PDF (ELF) en 400 et > 5 Mo en 413', async () => {
      const svg = await uploadMediaMultipart(ctx.app, inspectorToken, 'captures', {
        filename: 'photo.jpg',
        contentType: 'image/jpeg',
        content: Buffer.from('<svg onload="alert(1)"></svg>', 'utf8'),
      });
      assert.equal(svg.statusCode, 400);

      const html = await uploadMediaMultipart(ctx.app, inspectorToken, 'captures', {
        filename: 'capture.png',
        contentType: 'image/png',
        content: Buffer.from('<html><script>alert(1)</script></html>', 'utf8'),
      });
      assert.equal(html.statusCode, 400);

      const pdfInCaptures = await uploadMediaMultipart(ctx.app, inspectorToken, 'captures', {
        filename: 'doc.pdf',
        contentType: 'application/pdf',
        content: PDF_BYTES,
      });
      assert.equal(pdfInCaptures.statusCode, 400);

      const elf = await uploadMediaMultipart(ctx.app, inspectorToken, 'certificats', {
        filename: 'cert.pdf',
        contentType: 'application/pdf',
        content: Buffer.from([0x7f, 0x45, 0x4c, 0x46, 0x02, 0x01, 0x01, 0x00]),
      });
      assert.equal(elf.statusCode, 400);

      const tooBig = Buffer.concat([JPEG_BYTES, Buffer.alloc(5 * 1024 * 1024 + 1024, 0xaa)]);
      const bigRes = await uploadMediaMultipart(ctx.app, inspectorToken, 'captures', {
        filename: 'huge.jpg',
        contentType: 'image/jpeg',
        content: tooBig,
      });
      assert.equal(bigRes.statusCode, 413);
    });

    it('applique RBAC/ABAC sur upload et GET /api/media/:id', async () => {
      const pecCert = await uploadMediaMultipart(ctx.app, pecheurAToken, 'certificats', {
        filename: 'cert.pdf',
        contentType: 'application/pdf',
        content: PDF_BYTES,
      });
      assert.equal(pecCert.statusCode, 403);

      const autCap = await uploadMediaMultipart(ctx.app, authorityToken, 'captures', {
        filename: 'p.png',
        contentType: 'image/png',
        content: PNG_BYTES,
      });
      assert.equal(autCap.statusCode, 403);

      const uploaded = await uploadMediaMultipart(ctx.app, pecheurAToken, 'captures', {
        filename: 'p.jpg',
        contentType: 'image/jpeg',
        content: JPEG_BYTES,
      });
      assert.equal(uploaded.statusCode, 201);
      const mediaId = uploaded.json().id;

      const unauth = await ctx.app.inject({ method: 'GET', url: `/api/media/${mediaId}` });
      assert.equal(unauth.statusCode, 401);

      const crossUser = await ctx.app.inject({
        method: 'GET',
        url: `/api/media/${mediaId}`,
        headers: { authorization: `Bearer ${pecheurBToken}` },
      });
      assert.equal(crossUser.statusCode, 403);
    });
  });

  describe('F3.2 — Déclaration de capture & génération serveur SNF-YYYYMMDD-XXXX', () => {
    it('crée un lot THIOF FRAIS avec code serveur, état forcé CAPTURE et 1er événement immuable', async () => {
      const photoRes = await uploadMediaMultipart(ctx.app, pecheurAToken, 'captures', {
        filename: 'thiof.jpg',
        contentType: 'image/jpeg',
        content: JPEG_BYTES,
      });
      const photoId = photoRes.json().id;

      const createRes = await ctx.app.inject({
        method: 'POST',
        url: '/api/lots',
        headers: { authorization: `Bearer ${pecheurAToken}` },
        payload: {
          vessel_id: vesselAId,
          species_code: 'THIOF',
          weight_kg: 145.5,
          preservation_mode: 'FRAIS',
          capture_lat: 14.9102,
          capture_lon: -17.241,
          capture_zone_label: 'Large de Kayar',
          photo_media_id: photoId,
          lot_code: 'SNF-FAKE-0000',
          current_status: 'EN_VENTE',
        },
      });
      assert.equal(createRes.statusCode, 201);
      const lot = createRes.json();
      assert.match(lot.lot_code, /^SNF-[0-9]{8}-[A-Z0-9]{4}$/);
      assert.notEqual(lot.lot_code, 'SNF-FAKE-0000');
      assert.equal(lot.current_status, 'CAPTURE');
      assert.equal(lot.cold_chain_status, 'CONFORME');
      assert.equal(lot.owner_id, pecheurAId);

      const eventsRes = await ctx.app.inject({
        method: 'GET',
        url: `/api/lots/${lot.lot_code}/events`,
        headers: { authorization: `Bearer ${pecheurAToken}` },
      });
      assert.equal(eventsRes.statusCode, 200);
      const events = eventsRes.json().items;
      assert.equal(events.length, 1);
      assert.equal(events[0].from_status, null);
      assert.equal(events[0].to_status, 'CAPTURE');
    });

    it('rejette les créations non autorisées (401/403) et invalides (400)', async () => {
      const base = {
        vessel_id: vesselAId,
        species_code: 'THIOF',
        weight_kg: 100,
        preservation_mode: 'FRAIS',
        capture_lat: 14.9,
        capture_lon: -17.2,
      };

      assert.equal(
        (await ctx.app.inject({ method: 'POST', url: '/api/lots', payload: base })).statusCode,
        401,
      );
      assert.equal(
        (
          await ctx.app.inject({
            method: 'POST',
            url: '/api/lots',
            headers: { authorization: `Bearer ${inspectorToken}` },
            payload: base,
          })
        ).statusCode,
        403,
      );
      assert.equal(
        (
          await ctx.app.inject({
            method: 'POST',
            url: '/api/lots',
            headers: { authorization: `Bearer ${pecheurBToken}` },
            payload: base,
          })
        ).statusCode,
        403,
      );
      assert.equal(
        (
          await ctx.app.inject({
            method: 'POST',
            url: '/api/lots',
            headers: { authorization: `Bearer ${pecheurAToken}` },
            payload: { ...base, species_code: 'ESPECE_INCONNUE' },
          })
        ).statusCode,
        400,
      );
      assert.equal(
        (
          await ctx.app.inject({
            method: 'POST',
            url: '/api/lots',
            headers: { authorization: `Bearer ${pecheurAToken}` },
            payload: { ...base, weight_kg: 0 },
          })
        ).statusCode,
        400,
      );
      assert.equal(
        (
          await ctx.app.inject({
            method: 'POST',
            url: '/api/lots',
            headers: { authorization: `Bearer ${pecheurAToken}` },
            payload: { ...base, weight_kg: 55000 },
          })
        ).statusCode,
        400,
      );
      assert.equal(
        (
          await ctx.app.inject({
            method: 'POST',
            url: '/api/lots',
            headers: { authorization: `Bearer ${pecheurAToken}` },
            payload: { ...base, preservation_mode: 'FUME' },
          })
        ).statusCode,
        400,
      );

      // Photo appartenant à PECHEUR_B
      const photoB = await uploadMediaMultipart(ctx.app, pecheurBToken, 'captures', {
        filename: 'b.jpg',
        contentType: 'image/jpeg',
        content: JPEG_BYTES,
      });
      const crossPhoto = await ctx.app.inject({
        method: 'POST',
        url: '/api/lots',
        headers: { authorization: `Bearer ${pecheurAToken}` },
        payload: { ...base, photo_media_id: photoB.json().id },
      });
      assert.equal(crossPhoto.statusCode, 403);
    });
  });

  describe('F3.3 — Machine à états traçabilité, concurrence, certificat & immuabilité 405', () => {
    it('exécute le parcours complet jusqu’à EN_VENTE puis retrait NON_CONFORME', async () => {
      const certRes = await uploadMediaMultipart(ctx.app, inspectorToken, 'certificats', {
        filename: 'cert.pdf',
        contentType: 'application/pdf',
        content: PDF_BYTES,
      });
      const certId = certRes.json().id;

      const lot = (
        await ctx.app.inject({
          method: 'POST',
          url: '/api/lots',
          headers: { authorization: `Bearer ${pecheurAToken}` },
          payload: {
            vessel_id: vesselAId,
            species_code: 'SARDINELLE',
            weight_kg: 300,
            preservation_mode: 'FRAIS',
            capture_lat: 14.7,
            capture_lon: -17.5,
          },
        })
      ).json();

      const steps = [
        { to_status: 'DEBARQUE', location_label: 'Quai de Soumbédioune', certificate_media_id: certId },
        { to_status: 'EN_TRANSPORT', location_label: 'Camion Frigo DK-4412-AA' },
        { to_status: 'EN_CHAMBRE_FROIDE', location_label: 'Entrepôt Hann' },
        { to_status: 'EN_VENTE', location_label: 'Marché Central' },
      ];
      for (const step of steps) {
        const res = await ctx.app.inject({
          method: 'POST',
          url: `/api/lots/${lot.lot_code}/transitions`,
          headers: { authorization: `Bearer ${inspectorToken}` },
          payload: step,
        });
        assert.equal(res.statusCode, 201);
      }

      const detail = (
        await ctx.app.inject({
          method: 'GET',
          url: `/api/lots/${lot.lot_code}`,
          headers: { authorization: `Bearer ${inspectorToken}` },
        })
      ).json();
      assert.equal(detail.current_status, 'EN_VENTE');
      assert.equal(detail.certificate_media_id, certId);

      // Retrait sanitaire sans motif -> 400
      const noNote = await ctx.app.inject({
        method: 'POST',
        url: `/api/lots/${lot.lot_code}/transitions`,
        headers: { authorization: `Bearer ${inspectorToken}` },
        payload: { to_status: 'NON_CONFORME', location_label: 'Marché Central' },
      });
      assert.equal(noNote.statusCode, 400);

      // Retrait avec motif -> 201
      const nonConf = await ctx.app.inject({
        method: 'POST',
        url: `/api/lots/${lot.lot_code}/transitions`,
        headers: { authorization: `Bearer ${inspectorToken}` },
        payload: {
          to_status: 'NON_CONFORME',
          location_label: 'Marché Central',
          notes: 'Histamine détectée au contrôle',
        },
      });
      assert.equal(nonConf.statusCode, 201);

      // Reprise après NON_CONFORME -> 409
      const afterNc = await ctx.app.inject({
        method: 'POST',
        url: `/api/lots/${lot.lot_code}/transitions`,
        headers: { authorization: `Bearer ${inspectorToken}` },
        payload: { to_status: 'EN_VENTE', location_label: 'Marché' },
      });
      assert.equal(afterNc.statusCode, 409);

      // Liste filtrée NON_CONFORME
      const listNc = await ctx.app.inject({
        method: 'GET',
        url: '/api/lots?status=NON_CONFORME',
        headers: { authorization: `Bearer ${inspectorToken}` },
      });
      assert.equal(listNc.statusCode, 200);
      assert.ok(listNc.json().items.some((x: { lot_code: string }) => x.lot_code === lot.lot_code));
    });

    it('rejette RBAC (403), sauts d’état (409), gère la concurrence (1x201 + 1x409) et bloque PUT/PATCH/DELETE (405)', async () => {
      const lot = (
        await ctx.app.inject({
          method: 'POST',
          url: '/api/lots',
          headers: { authorization: `Bearer ${pecheurAToken}` },
          payload: {
            vessel_id: vesselAId,
            species_code: 'DORADE',
            weight_kg: 80,
            preservation_mode: 'SURGELE',
            capture_lat: 14.5,
            capture_lon: -17.1,
          },
        })
      ).json();

      // PECHEUR / AUTORITE_MARITIME -> 403
      assert.equal(
        (
          await ctx.app.inject({
            method: 'POST',
            url: `/api/lots/${lot.lot_code}/transitions`,
            headers: { authorization: `Bearer ${pecheurAToken}` },
            payload: { to_status: 'DEBARQUE', location_label: 'Kayar' },
          })
        ).statusCode,
        403,
      );
      assert.equal(
        (
          await ctx.app.inject({
            method: 'POST',
            url: `/api/lots/${lot.lot_code}/transitions`,
            headers: { authorization: `Bearer ${authorityToken}` },
            payload: { to_status: 'DEBARQUE', location_label: 'Kayar' },
          })
        ).statusCode,
        403,
      );

      // Saut illégal CAPTURE -> EN_VENTE -> 409
      assert.equal(
        (
          await ctx.app.inject({
            method: 'POST',
            url: `/api/lots/${lot.lot_code}/transitions`,
            headers: { authorization: `Bearer ${inspectorToken}` },
            payload: { to_status: 'EN_VENTE', location_label: 'Hann' },
          })
        ).statusCode,
        409,
      );

      // Concurrence: 2 transitions simultanées vers DEBARQUE -> exactement 1x 201 et 1x 409
      const [r1, r2] = await Promise.all([
        ctx.app.inject({
          method: 'POST',
          url: `/api/lots/${lot.lot_code}/transitions`,
          headers: { authorization: `Bearer ${inspectorToken}` },
          payload: { to_status: 'DEBARQUE', location_label: 'Kayar' },
        }),
        ctx.app.inject({
          method: 'POST',
          url: `/api/lots/${lot.lot_code}/transitions`,
          headers: { authorization: `Bearer ${inspectorToken}` },
          payload: { to_status: 'DEBARQUE', location_label: 'Kayar' },
        }),
      ]);
      const statuses = [r1.statusCode, r2.statusCode].sort();
      assert.deepEqual(statuses, [201, 409]);

      // Immuabilité 405 avant JWT
      for (const method of ['PUT', 'PATCH', 'DELETE'] as const) {
        const res = await ctx.app.inject({
          method,
          url: `/api/lots/${lot.lot_code}/events`,
        });
        assert.equal(res.statusCode, 405);
      }
    });
  });

  describe('F3.4 — Chaîne du froid continue (inspecteur + IoT HMAC) & rupture automatique', () => {
    it('détecte les ruptures FRAIS (>4°C) et SURGELE (>-18°C), ignore is_breach client, et bloque 405/400/401/403', async () => {
      const freshLot = (
        await ctx.app.inject({
          method: 'POST',
          url: '/api/lots',
          headers: { authorization: `Bearer ${pecheurAToken}` },
          payload: {
            vessel_id: vesselAId,
            species_code: 'THIOF',
            weight_kg: 120,
            preservation_mode: 'FRAIS',
            capture_lat: 14.9,
            capture_lon: -17.2,
          },
        })
      ).json();

      const frozenLot = (
        await ctx.app.inject({
          method: 'POST',
          url: '/api/lots',
          headers: { authorization: `Bearer ${pecheurAToken}` },
          payload: {
            vessel_id: vesselAId,
            species_code: 'CREVETTE',
            weight_kg: 90,
            preservation_mode: 'SURGELE',
            capture_lat: 14.9,
            capture_lon: -17.2,
          },
        })
      ).json();

      // Relevé conforme FRAIS (2.5°C)
      const okFresh = await ctx.app.inject({
        method: 'POST',
        url: `/api/lots/${freshLot.lot_code}/cold-chain`,
        headers: { authorization: `Bearer ${inspectorToken}` },
        payload: { temperature_c: 2.5, location_label: 'Cale glace' },
      });
      assert.equal(okFresh.statusCode, 201);
      assert.equal(okFresh.json().is_breach, false);
      assert.equal(okFresh.json().threshold_c, 4);

      // Rupture FRAIS (6.2°C) même avec is_breach:false côté client
      const breachFresh = await ctx.app.inject({
        method: 'POST',
        url: `/api/lots/${freshLot.lot_code}/cold-chain`,
        headers: { authorization: `Bearer ${inspectorToken}` },
        payload: { temperature_c: 6.2, is_breach: false, location_label: 'Camion' },
      });
      assert.equal(breachFresh.statusCode, 201);
      assert.equal(breachFresh.json().is_breach, true);

      const freshAfter = (
        await ctx.app.inject({
          method: 'GET',
          url: `/api/lots/${freshLot.lot_code}`,
          headers: { authorization: `Bearer ${pecheurAToken}` },
        })
      ).json();
      assert.equal(freshAfter.cold_chain_status, 'BREACHED');

      // Sonde IoT HMAC pour lot SURGELE
      const probeRes = await ctx.app.inject({
        method: 'POST',
        url: '/api/iot/devices',
        headers: { authorization: `Bearer ${adminToken}` },
        payload: {
          device_type: 'COLD_CHAIN_PROBE',
          label: 'Sonde Camion 01',
        },
      });
      assert.equal(probeRes.statusCode, 201);
      const probe = probeRes.json() as { device: { device_id: string }; device_secret: string };
      const okRaw = JSON.stringify({
        lot_code: frozenLot.lot_code,
        temperature_c: -20.0,
        location_label: 'Chambre froide',
        recorded_at: new Date().toISOString(),
      });
      const okIot = await ctx.app.inject({
        method: 'POST',
        url: '/api/iot/cold-chain',
        headers: {
          'content-type': 'application/json',
          ...signHmacHeaders(probe.device.device_id, probe.device_secret, 'POST', '/api/iot/cold-chain', okRaw),
        },
        payload: okRaw,
      });
      assert.equal(okIot.statusCode, 201);
      assert.equal(okIot.json().is_breach, false);
      assert.equal(okIot.json().threshold_c, -18);

      const breachRaw = JSON.stringify({
        lot_code: frozenLot.lot_code,
        temperature_c: -14.5,
        is_breach: false,
        location_label: 'Transport',
        recorded_at: new Date().toISOString(),
      });
      const breachIot = await ctx.app.inject({
        method: 'POST',
        url: '/api/iot/cold-chain',
        headers: {
          'content-type': 'application/json',
          ...signHmacHeaders(
            probe.device.device_id,
            probe.device_secret,
            'POST',
            '/api/iot/cold-chain',
            breachRaw,
          ),
        },
        payload: breachRaw,
      });
      assert.equal(breachIot.statusCode, 201);
      assert.equal(breachIot.json().is_breach, true);

      // Rejets 401/403/400/405
      assert.equal(
        (
          await ctx.app.inject({
            method: 'POST',
            url: `/api/lots/${freshLot.lot_code}/cold-chain`,
            payload: { temperature_c: 2 },
          })
        ).statusCode,
        401,
      );
      assert.equal(
        (
          await ctx.app.inject({
            method: 'POST',
            url: `/api/lots/${freshLot.lot_code}/cold-chain`,
            headers: { authorization: `Bearer ${pecheurAToken}` },
            payload: { temperature_c: 2 },
          })
        ).statusCode,
        403,
      );
      assert.equal(
        (
          await ctx.app.inject({
            method: 'POST',
            url: `/api/lots/${freshLot.lot_code}/cold-chain`,
            headers: { authorization: `Bearer ${inspectorToken}` },
            payload: { temperature_c: -65 },
          })
        ).statusCode,
        400,
      );
      assert.equal(
        (
          await ctx.app.inject({
            method: 'POST',
            url: `/api/lots/${freshLot.lot_code}/cold-chain`,
            headers: { authorization: `Bearer ${inspectorToken}` },
            payload: { temperature_c: 85 },
          })
        ).statusCode,
        400,
      );
      for (const method of ['PUT', 'PATCH', 'DELETE'] as const) {
        const res = await ctx.app.inject({
          method,
          url: `/api/lots/${freshLot.lot_code}/cold-chain`,
        });
        assert.equal(res.statusCode, 405);
      }

      // Audit COLD_CHAIN_BREACH présent
      const audits = (
        await ctx.app.inject({
          method: 'GET',
          url: '/api/audit-logs?action=COLD_CHAIN_BREACH',
          headers: { authorization: `Bearer ${adminToken}` },
        })
      ).json().items;
      assert.ok(audits.length >= 2);
    });
  });

  describe('F3.5 — Vérification publique QR Code sans PII & photo publique', () => {
    it('retourne la traçabilité publique et la photo sans aucune PII, gère 400/404/405', async () => {
      const photoRes = await uploadMediaMultipart(ctx.app, pecheurAToken, 'captures', {
        filename: 'pub.jpg',
        contentType: 'image/jpeg',
        content: JPEG_BYTES,
      });
      const photoId = photoRes.json().id;

      const certRes = await uploadMediaMultipart(ctx.app, inspectorToken, 'certificats', {
        filename: 'cert.pdf',
        contentType: 'application/pdf',
        content: PDF_BYTES,
      });

      const lot = (
        await ctx.app.inject({
          method: 'POST',
          url: '/api/lots',
          headers: { authorization: `Bearer ${pecheurAToken}` },
          payload: {
            vessel_id: vesselAId,
            species_code: 'POULPE',
            weight_kg: 65,
            preservation_mode: 'FRAIS',
            capture_lat: 14.42,
            capture_lon: -17.05,
            capture_zone_label: 'Petite-Côte',
            photo_media_id: photoId,
          },
        })
      ).json();

      await ctx.app.inject({
        method: 'POST',
        url: `/api/lots/${lot.lot_code}/transitions`,
        headers: { authorization: `Bearer ${inspectorToken}` },
        payload: {
          to_status: 'DEBARQUE',
          location_label: 'Mbour',
          certificate_media_id: certRes.json().id,
        },
      });
      await ctx.app.inject({
        method: 'POST',
        url: `/api/lots/${lot.lot_code}/cold-chain`,
        headers: { authorization: `Bearer ${inspectorToken}` },
        payload: { temperature_c: 1.8, location_label: 'Cale' },
      });
      await ctx.app.inject({
        method: 'POST',
        url: `/api/lots/${lot.lot_code}/cold-chain`,
        headers: { authorization: `Bearer ${inspectorToken}` },
        payload: { temperature_c: 3.4, location_label: 'Quai' },
      });

      const pubRes = await ctx.app.inject({
        method: 'GET',
        url: `/api/public/traceability/${lot.lot_code}`,
      });
      assert.equal(pubRes.statusCode, 200);
      const rawJson = pubRes.body;
      const pub = pubRes.json();

      assert.equal(pub.lot_code, lot.lot_code);
      assert.equal(pub.cold_chain_summary.status, 'CONFORME');
      assert.equal(pub.cold_chain_summary.min_temp_c, 1.8);
      assert.equal(pub.cold_chain_summary.max_temp_c, 3.4);
      assert.equal(pub.cold_chain_summary.readings_count, 2);
      assert.equal(pub.cold_chain_summary.breach_count, 0);
      assert.equal(pub.has_sanitary_certificate, true);
      assert.equal(pub.has_photo, true);
      assert.equal(pub.photo_url, `/api/public/media/${lot.lot_code}/photo`);

      // Audit strict zéro PII
      const forbiddenKeys = [
        'email',
        'phone',
        'full_name',
        'owner_id',
        'actor_id',
        'device_id',
        'password',
        'password_hash',
        'device_secret_hash',
      ];
      for (const key of forbiddenKeys) {
        assert.ok(!rawJson.includes(`"${key}"`), `Clé PII interdite détectée : ${key}`);
      }
      assert.ok(!rawJson.includes('moussa.diop@senfish.sn'));

      // Photo publique OK avec nosniff
      const photoPub = await ctx.app.inject({
        method: 'GET',
        url: `/api/public/media/${lot.lot_code}/photo`,
      });
      assert.equal(photoPub.statusCode, 200);
      assert.equal(photoPub.headers['x-content-type-options'], 'nosniff');
      assert.deepEqual(photoPub.rawPayload, JPEG_BYTES);

      // Lot sans photo -> 404 (ne sert jamais un certificat)
      const noPhotoLot = (
        await ctx.app.inject({
          method: 'POST',
          url: '/api/lots',
          headers: { authorization: `Bearer ${pecheurAToken}` },
          payload: {
            vessel_id: vesselAId,
            species_code: 'THON_ALBACORE',
            weight_kg: 200,
            preservation_mode: 'SURGELE',
            capture_lat: 14.8,
            capture_lon: -17.9,
          },
        })
      ).json();
      assert.equal(
        (
          await ctx.app.inject({
            method: 'GET',
            url: `/api/public/media/${noPhotoLot.lot_code}/photo`,
          })
        ).statusCode,
        404,
      );

      // Formats invalides (400), inconnu (404), méthodes interdites (405)
      assert.equal(
        (await ctx.app.inject({ method: 'GET', url: '/api/public/traceability/CODE-INVALIDE' }))
          .statusCode,
        400,
      );
      assert.equal(
        (await ctx.app.inject({ method: 'GET', url: '/api/public/traceability/SNF-20261226-9999' }))
          .statusCode,
        404,
      );
      assert.equal(
        (
          await ctx.app.inject({
            method: 'POST',
            url: `/api/public/traceability/${lot.lot_code}`,
          })
        ).statusCode,
        405,
      );
      assert.equal(
        (
          await ctx.app.inject({
            method: 'DELETE',
            url: `/api/public/traceability/${lot.lot_code}`,
          })
        ).statusCode,
        405,
      );
    });
  });
});
