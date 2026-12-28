import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { loadEnv } from '../src/config/env.js';
import { buildApp, type SenFishApp } from '../src/app.js';
import { computeCanonicalHmac } from '../src/iot/hmacVerifier.js';
import { hashPassword } from '../src/services/passwordService.js';
import type { UserEntity, UserRole } from '../src/domain/types.js';

// Secrets éphémères générés à l'exécution et injectés exclusivement via process.env (RM-01)
const E2E_JWT_SECRET =
  process.env.QA_E2E_JWT_SECRET ??
  crypto.randomBytes(32).toString('hex');
const E2E_IOT_MASTER_KEY =
  process.env.QA_E2E_IOT_MASTER_KEY ??
  crypto.randomBytes(32).toString('hex');

const FORBIDDEN_SECRET_KEYS = new Set([
  'password',
  'password_hash',
  'device_secret_hash',
  'secret_ciphertext',
  'secret_iv',
  'secret_auth_tag',
  'JWT_SECRET',
  'IOT_MASTER_KEY',
]);

const FORBIDDEN_PUBLIC_PII_KEYS = new Set([
  'email',
  'phone',
  'full_name',
  'owner_id',
  'actor_id',
  'device_id',
  'password',
  'password_hash',
  'device_secret_hash',
  'secret_ciphertext',
]);

const JPEG_BYTES = Buffer.concat([
  Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]),
  Buffer.from('senfish-qa-e2e-valid-jpeg-payload'),
]);

const SVG_XSS_BYTES = Buffer.from(
  '<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><script>alert(1)</script></svg>',
  'utf8',
);

function buildMultipart(
  fields: Record<string, string>,
  file: { fieldName: string; filename: string; contentType: string; content: Buffer },
): { body: Buffer; contentType: string } {
  const boundary = `----SenFishQA${crypto.randomBytes(6).toString('hex')}`;
  const parts: Buffer[] = [];
  for (const [key, value] of Object.entries(fields)) {
    parts.push(
      Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="${key}"\r\n\r\n${value}\r\n`,
        'utf8',
      ),
    );
  }
  parts.push(
    Buffer.from(
      `--${boundary}\r\nContent-Disposition: form-data; name="${file.fieldName}"; filename="${file.filename}"\r\nContent-Type: ${file.contentType}\r\n\r\n`,
      'utf8',
    ),
  );
  parts.push(file.content);
  parts.push(Buffer.from('\r\n', 'utf8'));
  parts.push(Buffer.from(`--${boundary}--\r\n`, 'utf8'));
  return {
    body: Buffer.concat(parts),
    contentType: `multipart/form-data; boundary=${boundary}`,
  };
}

function signIotHeaders(
  deviceId: string,
  secret: string,
  path: string,
  rawBody: string,
  ts: number = Math.floor(Date.now() / 1000),
): Record<string, string> {
  const signature = computeCanonicalHmac({
    deviceId,
    timestamp: ts,
    method: 'POST',
    path,
    rawBody: Buffer.from(rawBody, 'utf8'),
    secret,
  });
  return {
    'x-device-id': deviceId,
    'x-device-timestamp': String(ts),
    'x-device-signature': signature,
    'content-type': 'application/json',
  };
}

function findForbiddenKeys(
  node: unknown,
  forbiddenSet: Set<string>,
  path = '$',
): string[] {
  const hits: string[] = [];
  if (node === null || node === undefined || typeof node !== 'object') {
    return hits;
  }
  if (Array.isArray(node)) {
    for (let i = 0; i < node.length; i++) {
      hits.push(...findForbiddenKeys(node[i], forbiddenSet, `${path}[${i}]`));
    }
    return hits;
  }
  for (const [key, value] of Object.entries(node as Record<string, unknown>)) {
    if (forbiddenSet.has(key)) {
      hits.push(`${path}.${key}`);
    }
    hits.push(...findForbiddenKeys(value, forbiddenSet, `${path}.${key}`));
  }
  return hits;
}

describe('Gate G4 — Suite Crash Test E2E (CT-01..CT-12) sur serveur HTTP réel', () => {
  let senfish: SenFishApp;
  let baseUrl = '';
  const capturedJsonResponses: Array<{ endpoint: string; body: unknown }> = [];
  const capturedRawBodies: Array<{ endpoint: string; text: string }> = [];

  let adminUser: UserEntity;
  let adminToken = '';
  let authorityToken = '';
  let inspectorToken = '';
  let pecheurAToken = '';
  let pecheurAId = '';
  let pecheurBToken = '';

  let vesselAId = '';
  let deviceAId = '';
  let deviceASecret = '';
  let lotACode = '';
  let sosAId = '';

  async function seedRole(email: string, role: UserRole, fullName: string) {
    const passwordHash = await hashPassword('QaE2e#2026!');
    const user = await senfish.repos.createUser({
      email,
      fullName,
      phone: '+221771112233',
      role,
      passwordHash,
      isActive: true,
    });
    const token = senfish.jwt.sign({ sub: user.id, role: user.role });
    return { user, token };
  }

  async function httpJson(
    method: string,
    path: string,
    opts?: {
      token?: string;
      headers?: Record<string, string>;
      body?: unknown;
      rawBody?: string;
    },
  ): Promise<{ status: number; headers: Headers; json: Record<string, unknown>; text: string }> {
    const headers: Record<string, string> = { ...(opts?.headers ?? {}) };
    if (opts?.token) {
      headers.authorization = `Bearer ${opts.token}`;
    }
    let bodyPayload: string | undefined;
    if (opts?.rawBody !== undefined) {
      bodyPayload = opts.rawBody;
      if (!headers['content-type']) {
        headers['content-type'] = 'application/json';
      }
    } else if (opts?.body !== undefined) {
      bodyPayload = JSON.stringify(opts.body);
      if (!headers['content-type']) {
        headers['content-type'] = 'application/json';
      }
    }

    const res = await fetch(`${baseUrl}${path}`, {
      method,
      headers,
      body: bodyPayload,
    });
    const text = await res.text();
    capturedRawBodies.push({ endpoint: `${method} ${path}`, text });
    let json: Record<string, unknown> = {};
    try {
      const parsed: unknown = JSON.parse(text);
      if (parsed && typeof parsed === 'object') {
        json = parsed as Record<string, unknown>;
      }
      capturedJsonResponses.push({ endpoint: `${method} ${path}`, body: parsed });
    } catch {
      // Réponse non JSON (ex: 204/binaire)
    }
    return { status: res.status, headers: res.headers, json, text };
  }

  before(async () => {
    process.env.NODE_ENV = 'test';
    process.env.DB_MODE = 'memory';
    process.env.JWT_SECRET = E2E_JWT_SECRET;
    process.env.IOT_MASTER_KEY = E2E_IOT_MASTER_KEY;
    process.env.CORS_ORIGINS = 'https://cockpit.senfish.sn,http://localhost:5173';

    const config = loadEnv(process.env);
    senfish = await buildApp({ config, logger: false });

    // Démarrage d'un serveur HTTP réel sur loopback 127.0.0.1 et port éphémère (0)
    await senfish.app.listen({ host: '127.0.0.1', port: 0 });
    const addr = senfish.app.server.address() as AddressInfo;
    assert.ok(addr && typeof addr.port === 'number' && addr.port > 0);
    baseUrl = `http://127.0.0.1:${addr.port}`;

    const adm = await seedRole('admin.qa@senfish.sn', 'ADMIN', 'Admin QA');
    adminUser = adm.user;
    adminToken = adm.token;

    const aut = await seedRole('autorite.qa@senfish.sn', 'AUTORITE_MARITIME', 'Autorité QA');
    authorityToken = aut.token;

    const insp = await seedRole('inspecteur.qa@senfish.sn', 'INSPECTEUR_HALIEUTIQUE', 'Inspecteur QA');
    inspectorToken = insp.token;

    const pecB = await seedRole('pecheur.b.qa@senfish.sn', 'PECHEUR', 'Ibrahima Sow');
    pecheurBToken = pecB.token;
  });

  after(async () => {
    if (senfish) {
      await senfish.app.close();
    }
  });

  it('CT-01 : Parcours nominal E2E complet (register -> vessel -> IoT -> télémétrie HMAC -> lot -> EN_VENTE -> froid -> QR sans PII -> HSI & prix Holt-Winters)', async () => {
    // 1. Register PECHEUR
    const regRes = await httpJson('POST', '/api/auth/register', {
      body: {
        email: 'moussa.diop.qa@senfish.sn',
        password: 'Pirogue#2026!',
        full_name: 'Moussa Diop',
        phone: '+221770001122',
      },
    });
    assert.equal(regRes.status, 201);
    const regUser = regRes.json.user as { id: string; role: string };
    assert.equal(regUser.role, 'PECHEUR');
    pecheurAId = regUser.id;
    pecheurAToken = String(regRes.json.token);
    assert.ok(pecheurAToken.length > 20);

    // 2. Vessel (PIROGUE)
    const vesRes = await httpJson('POST', '/api/vessels', {
      token: pecheurAToken,
      body: {
        name: 'Gaïndé Kayar QA',
        registration_number: 'SN-KYR-QA-001',
        vessel_type: 'PIROGUE',
        home_port_code: 'KAYAR',
        length_m: 12.5,
        crew_capacity: 7,
        max_range_nm: 15,
      },
    });
    assert.equal(vesRes.status, 201);
    assert.equal(vesRes.json.owner_id, pecheurAId);
    vesselAId = String(vesRes.json.id);

    // 3. Provisionnement balise IoT
    const devRes = await httpJson('POST', '/api/iot/devices', {
      token: pecheurAToken,
      body: {
        vessel_id: vesselAId,
        device_type: 'GPS_BEACON',
        label: 'Balise Proue QA',
      },
    });
    assert.equal(devRes.status, 201);
    const devObj = devRes.json.device as { device_id: string; status: string };
    deviceAId = devObj.device_id;
    deviceASecret = String(devRes.json.device_secret);
    assert.equal(devObj.status, 'ACTIVE');
    assert.ok(deviceASecret.length >= 64);

    // 4. Télémétrie HMAC-SHA256 temps réel
    const telBody = JSON.stringify({
      latitude: 14.35,
      longitude: -17.01,
      speed_knots: 6.2,
      heading_deg: 210,
      battery_pct: 92,
      recorded_at: new Date(Date.now() - 10_000).toISOString(),
    });
    const telRes = await httpJson('POST', '/api/iot/telemetry', {
      headers: signIotHeaders(deviceAId, deviceASecret, '/api/iot/telemetry', telBody),
      rawBody: telBody,
    });
    assert.equal(telRes.status, 201);
    assert.equal(telRes.json.is_buffered, false);

    // 5. Création lot halieutique (FRAIS)
    const lotRes = await httpJson('POST', '/api/lots', {
      token: pecheurAToken,
      body: {
        vessel_id: vesselAId,
        species_code: 'THIOF',
        weight_kg: 120.5,
        preservation_mode: 'FRAIS',
        capture_lat: 14.91,
        capture_lon: -17.19,
        capture_zone_label: 'Large de Kayar',
      },
    });
    assert.equal(lotRes.status, 201);
    lotACode = String(lotRes.json.lot_code);
    assert.match(lotACode, /^SNF-[0-9]{8}-[A-Z0-9]{4}$/);
    assert.equal(lotRes.json.current_status, 'CAPTURE');

    // 6. Transitions DEBARQUE -> EN_TRANSPORT -> EN_CHAMBRE_FROIDE -> EN_VENTE
    const steps: Array<{ to_status: string; location_label: string }> = [
      { to_status: 'DEBARQUE', location_label: 'Quai de Kayar' },
      { to_status: 'EN_TRANSPORT', location_label: 'Camion frigo Dakar-01' },
      { to_status: 'EN_CHAMBRE_FROIDE', location_label: 'Entrepôt frigorifique Hann' },
      { to_status: 'EN_VENTE', location_label: 'Marché central de Soumbédioune' },
    ];
    for (const step of steps) {
      const trRes = await httpJson('POST', `/api/lots/${lotACode}/transitions`, {
        token: inspectorToken,
        body: step,
      });
      assert.equal(trRes.status, 201);
      const lotAfter = trRes.json.lot as { current_status: string };
      assert.equal(lotAfter.current_status, step.to_status);
    }

    // 7. Relevé chaîne du froid conforme (2.4°C <= 4.0°C)
    const coldRes = await httpJson('POST', `/api/lots/${lotACode}/cold-chain`, {
      token: inspectorToken,
      body: {
        temperature_c: 2.4,
        location_label: 'Étal réfrigéré Soumbédioune',
      },
    });
    assert.equal(coldRes.status, 201);
    assert.equal(coldRes.json.is_breach, false);

    // 8. QR public sans JWT et audit zéro PII
    const pubRes = await httpJson('GET', `/api/public/traceability/${lotACode}`);
    assert.equal(pubRes.status, 200);
    assert.equal(pubRes.json.current_status, 'EN_VENTE');
    const summary = pubRes.json.cold_chain_summary as { status: string; readings_count: number; breach_count: number };
    assert.equal(summary.status, 'CONFORME');
    assert.equal(summary.readings_count, 1);
    assert.equal(summary.breach_count, 0);
    const piiHits = findForbiddenKeys(pubRes.json, FORBIDDEN_PUBLIC_PII_KEYS);
    assert.deepEqual(piiHits, [], `Fuite PII détectée sur QR public : ${piiHits.join(', ')}`);

    // 9. Prévision HSI déterministe
    const hsi1 = await httpJson('GET', '/api/fishing-zones/forecast?species=SARDINELLE', {
      token: pecheurAToken,
    });
    const hsi2 = await httpJson('GET', '/api/fishing-zones/forecast?species=SARDINELLE', {
      token: pecheurAToken,
    });
    assert.equal(hsi1.status, 200);
    assert.equal(hsi2.status, 200);
    const zones1 = hsi1.json.zones as Array<{
      zone_code: string;
      hsi_score: number;
      in_protected_amp: boolean;
      recommended: boolean;
      sea_safety_status: string;
      factors: Record<string, unknown>;
    }>;
    const zones2 = hsi2.json.zones as Array<{
      zone_code: string;
      hsi_score: number;
      in_protected_amp: boolean;
      recommended: boolean;
      sea_safety_status: string;
      factors: Record<string, unknown>;
    }>;
    assert.ok(zones1.length > 0);
    for (const z of zones1) {
      assert.ok(Number.isFinite(z.hsi_score) && z.hsi_score >= 0 && z.hsi_score <= 100);
      if (z.in_protected_amp) {
        assert.equal(z.recommended, false);
      }
    }
    const stripTimestamp = (zs: typeof zones1) =>
      zs.map(({ zone_code, hsi_score, in_protected_amp, recommended, sea_safety_status, factors }) => ({
        zone_code,
        hsi_score,
        in_protected_amp,
        recommended,
        sea_safety_status,
        factors,
      }));
    assert.deepEqual(stripTimestamp(zones1), stripTimestamp(zones2));

    // 10. Prévision prix Holt-Winters 7j
    const priceSeedRes = await httpJson('POST', '/api/market/prices', {
      token: inspectorToken,
      body: {
        species_code: 'THIOF',
        landing_site_code: 'KAYAR',
        price_fcfa_kg: 4600,
        volume_kg: 320,
        observed_date: '2026-12-27',
      },
    });
    assert.equal(priceSeedRes.status, 201);
    const forecastRes = await httpJson(
      'GET',
      '/api/market/prices/forecast?species=THIOF&landing_site=KAYAR&horizon=7',
      { token: pecheurAToken },
    );
    assert.equal(forecastRes.status, 200);
    const forecasts = forecastRes.json.forecasts as Array<{
      predicted_price_fcfa: number;
      confidence_lower_fcfa: number;
      confidence_upper_fcfa: number;
      demand_index: number;
    }>;
    assert.equal(forecasts.length, 7);
    for (const f of forecasts) {
      assert.ok(f.confidence_lower_fcfa > 0);
      assert.ok(f.confidence_lower_fcfa <= f.predicted_price_fcfa);
      assert.ok(f.predicted_price_fcfa <= f.confidence_upper_fcfa);
      assert.ok(Number.isFinite(f.demand_index) && f.demand_index >= 0 && f.demand_index <= 100);
    }
  });

  it('CT-02 : Accès sans token sur routes protégées -> 401 strict (avant 400/403)', async () => {
    const cases: Array<{ method: string; path: string; body?: unknown }> = [
      { method: 'GET', path: '/api/auth/me' },
      { method: 'POST', path: '/api/vessels', body: { invalid: -99 } },
      { method: 'GET', path: '/api/vessels' },
      { method: 'GET', path: '/api/iot/devices' },
      { method: 'POST', path: '/api/iot/devices', body: { device_type: 'INVALIDE' } },
      { method: 'POST', path: '/api/sos', body: { message: '' } },
      { method: 'GET', path: '/api/safety/anomalies' },
      { method: 'GET', path: '/api/iuu/alerts' },
      { method: 'POST', path: '/api/lots', body: { weight_kg: -1 } },
      { method: 'GET', path: '/api/fishing-zones/forecast?species=INCONNU' },
      { method: 'GET', path: '/api/market/prices/compare?species=THIOF' },
      { method: 'GET', path: '/api/admin/users' },
      { method: 'GET', path: '/api/audit-logs' },
    ];
    for (const c of cases) {
      const res = await httpJson(c.method, c.path, { body: c.body });
      assert.equal(res.status, 401, `Attendu 401 sur ${c.method} ${c.path}, reçu ${res.status}`);
    }
  });

  it('CT-03 : Auto-attribution de rôle privilégié (ADMIN, AUTORITE_MARITIME, INSPECTEUR_HALIEUTIQUE, OPERATEUR_IOT) à l’inscription -> 403', async () => {
    for (const role of ['ADMIN', 'AUTORITE_MARITIME', 'INSPECTEUR_HALIEUTIQUE', 'OPERATEUR_IOT']) {
      const res = await httpJson('POST', '/api/auth/register', {
        body: {
          email: `escalade.${role.toLowerCase()}@senfish.sn`,
          password: 'Escalade#2026!',
          full_name: 'Tentative Escalade',
          role,
        },
      });
      assert.equal(res.status, 403, `Attendu 403 pour role=${role}, reçu ${res.status}`);
      const errObj = res.json.error as { code?: string };
      assert.equal(errObj.code, 'PRIVILEGED_ROLE_REGISTRATION_FORBIDDEN');
    }
  });

  it('CT-04 : Isolation ABAC inter-pêcheurs -> 403 sur embarcation, balise, lot et SOS d’autrui', async () => {
    // Création d'un SOS par PECHEUR_A
    const sosRes = await httpJson('POST', '/api/sos', {
      token: pecheurAToken,
      body: { vessel_id: vesselAId, message: 'Panne moteur QA' },
    });
    assert.equal(sosRes.status, 201);
    sosAId = String(sosRes.json.id);

    // Tentatives d'accès / mutation par PECHEUR_B
    const checks: Array<{ method: string; path: string; body?: unknown }> = [
      { method: 'GET', path: `/api/vessels/${vesselAId}` },
      { method: 'PATCH', path: `/api/vessels/${vesselAId}`, body: { max_range_nm: -999 } }, // 403 avant 400
      { method: 'GET', path: `/api/vessels/${vesselAId}/telemetry` },
      { method: 'GET', path: `/api/iot/devices/${deviceAId}` },
      { method: 'POST', path: `/api/iot/devices/${deviceAId}/revoke`, body: { reason: 'Vol' } },
      { method: 'POST', path: '/api/iot/devices', body: { vessel_id: vesselAId, device_type: 'GPS_BEACON', label: 'Pirate' } },
      { method: 'GET', path: `/api/lots/${lotACode}` },
      { method: 'GET', path: `/api/lots/${lotACode}/events` },
      { method: 'GET', path: `/api/lots/${lotACode}/cold-chain` },
      { method: 'GET', path: `/api/sos/${sosAId}` },
      { method: 'POST', path: '/api/sos', body: { vessel_id: vesselAId, message: 'Faux SOS' } },
    ];
    for (const chk of checks) {
      const res = await httpJson(chk.method, chk.path, { token: pecheurBToken, body: chk.body });
      assert.equal(res.status, 403, `Attendu 403 ABAC sur ${chk.method} ${chk.path}, reçu ${res.status}`);
    }
  });

  it('CT-05 : HMAC IoT invalide / corps altéré / timestamp expiré / rejeu -> 401 ; balise révoquée -> 403', async () => {
    const nowSec = Math.floor(Date.now() / 1000);
    const validBody = JSON.stringify({
      latitude: 14.72,
      longitude: -17.48,
      speed_knots: 5.5,
      heading_deg: 180,
      battery_pct: 80,
      recorded_at: new Date((nowSec - 5) * 1000).toISOString(),
    });

    // 1. Mauvaise signature -> 401
    const badSig = await httpJson('POST', '/api/iot/telemetry', {
      headers: signIotHeaders(deviceAId, 'f'.repeat(64), '/api/iot/telemetry', validBody, nowSec),
      rawBody: validBody,
    });
    assert.equal(badSig.status, 401);

    // 2. Corps altéré après signature -> 401
    const tamperedBody = validBody.replace('5.5', '9.9');
    const altered = await httpJson('POST', '/api/iot/telemetry', {
      headers: signIotHeaders(deviceAId, deviceASecret, '/api/iot/telemetry', validBody, nowSec),
      rawBody: tamperedBody,
    });
    assert.equal(altered.status, 401);

    // 3. Timestamp expiré (-301s) -> 401
    const expired = await httpJson('POST', '/api/iot/telemetry', {
      headers: signIotHeaders(deviceAId, deviceASecret, '/api/iot/telemetry', validBody, nowSec - 301),
      rawBody: validBody,
    });
    assert.equal(expired.status, 401);

    // 4. Timestamp futur (+301s) -> 401
    const future = await httpJson('POST', '/api/iot/telemetry', {
      headers: signIotHeaders(deviceAId, deviceASecret, '/api/iot/telemetry', validBody, nowSec + 301),
      rawBody: validBody,
    });
    assert.equal(future.status, 401);

    // 5. Rejeu exact d'une requête valide -> 201 puis 401
    const replayHeaders = signIotHeaders(deviceAId, deviceASecret, '/api/iot/telemetry', validBody, nowSec);
    const first = await httpJson('POST', '/api/iot/telemetry', {
      headers: replayHeaders,
      rawBody: validBody,
    });
    assert.equal(first.status, 201);
    const replay = await httpJson('POST', '/api/iot/telemetry', {
      headers: replayHeaders,
      rawBody: validBody,
    });
    assert.equal(replay.status, 401);

    // 6. Balise révoquée avec HMAC parfaitement valide -> 403
    const tempDevRes = await httpJson('POST', '/api/iot/devices', {
      token: pecheurAToken,
      body: { vessel_id: vesselAId, device_type: 'GPS_BEACON', label: 'Balise À Révoquer' },
    });
    assert.equal(tempDevRes.status, 201);
    const tempDev = tempDevRes.json.device as { device_id: string };
    const tempSecret = String(tempDevRes.json.device_secret);

    const revRes = await httpJson('POST', `/api/iot/devices/${tempDev.device_id}/revoke`, {
      token: adminToken,
      body: { reason: 'Test révocation QA' },
    });
    assert.equal(revRes.status, 200);

    const revokedTel = await httpJson('POST', '/api/iot/telemetry', {
      headers: signIotHeaders(tempDev.device_id, tempSecret, '/api/iot/telemetry', validBody, nowSec),
      rawBody: validBody,
    });
    assert.equal(revokedTel.status, 403);
  });

  it('CT-06 : Buffering hors-ligne en mer (4h -> 201 is_buffered=true ; > 72h -> 400)', async () => {
    const nowMs = Date.now();
    const nowSec = Math.floor(nowMs / 1000);

    const buf4h = JSON.stringify({
      latitude: 14.36,
      longitude: -17.02,
      speed_knots: 4.8,
      heading_deg: 200,
      battery_pct: 75,
      recorded_at: new Date(nowMs - 4 * 3600 * 1000).toISOString(),
    });
    const okRes = await httpJson('POST', '/api/iot/telemetry', {
      headers: signIotHeaders(deviceAId, deviceASecret, '/api/iot/telemetry', buf4h, nowSec),
      rawBody: buf4h,
    });
    assert.equal(okRes.status, 201);
    assert.equal(okRes.json.is_buffered, true);

    const tooOld73h = JSON.stringify({
      latitude: 14.36,
      longitude: -17.02,
      speed_knots: 4.8,
      heading_deg: 200,
      battery_pct: 75,
      recorded_at: new Date(nowMs - 73 * 3600 * 1000).toISOString(),
    });
    const badRes = await httpJson('POST', '/api/iot/telemetry', {
      headers: signIotHeaders(deviceAId, deviceASecret, '/api/iot/telemetry', tooOld73h, nowSec),
      rawBody: tooOld73h,
    });
    assert.equal(badRes.status, 400);
  });

  it('CT-07 : Immuabilité HTTP 405 sur les 4 registres append-only (même sans JWT ou en ADMIN)', async () => {
    const targets = [
      '/api/iot/telemetry',
      '/api/telemetry/1',
      `/api/lots/${lotACode}/events`,
      `/api/lots/${lotACode}/cold-chain`,
      '/api/audit-logs',
      '/api/audit-logs/1',
    ];
    for (const target of targets) {
      for (const method of ['PUT', 'PATCH', 'DELETE']) {
        const resNoAuth = await httpJson(method, target);
        assert.equal(resNoAuth.status, 405, `Attendu 405 (sans JWT) sur ${method} ${target}, reçu ${resNoAuth.status}`);
        assert.ok(resNoAuth.headers.get('allow'), `En-tête Allow manquant sur ${method} ${target}`);

        const resAdmin = await httpJson(method, target, { token: adminToken });
        assert.equal(resAdmin.status, 405, `Attendu 405 (ADMIN) sur ${method} ${target}, reçu ${resAdmin.status}`);
      }
    }
  });

  it('CT-08 : Détection AMP & bande 6 NM (CHALUTIER -> CHALUTIER_ZONE_6NM, PIROGUE hors AMP -> zéro alerte 6 NM)', async () => {
    const chalRes = await httpJson('POST', '/api/vessels', {
      token: adminToken,
      body: {
        name: 'Chalutier QA 6NM',
        registration_number: 'SN-CHL-QA-6NM',
        vessel_type: 'CHALUTIER',
        home_port_code: 'SOUMBEDIOUNE',
        owner_id: adminUser.id,
        length_m: 40,
        crew_capacity: 20,
        max_range_nm: 200,
      },
    });
    assert.equal(chalRes.status, 201);
    const chalId = String(chalRes.json.id);

    const chalDevRes = await httpJson('POST', '/api/iot/devices', {
      token: adminToken,
      body: { vessel_id: chalId, device_type: 'GPS_BEACON', label: 'Balise Chalutier QA' },
    });
    assert.equal(chalDevRes.status, 201);
    const chalDevId = String((chalDevRes.json.device as { device_id: string }).device_id);
    const chalSecret = String(chalDevRes.json.device_secret);

    // Position à l'intérieur de BANDE_6NM hors AMP : 14.35, -17.01
    const bandBody = JSON.stringify({
      latitude: 14.35,
      longitude: -17.01,
      speed_knots: 4.1,
      heading_deg: 175,
      battery_pct: 95,
      recorded_at: new Date(Date.now() - 5_000).toISOString(),
    });
    const chalTel = await httpJson('POST', '/api/iot/telemetry', {
      headers: signIotHeaders(chalDevId, chalSecret, '/api/iot/telemetry', bandBody),
      rawBody: bandBody,
    });
    assert.equal(chalTel.status, 201);

    const alertsRes = await httpJson('GET', '/api/iuu/alerts', { token: authorityToken });
    assert.equal(alertsRes.status, 200);
    const alerts = alertsRes.json.items as Array<{ vessel_id: string; alert_type: string }>;

    assert.ok(
      alerts.some((a) => a.vessel_id === chalId && a.alert_type === 'CHALUTIER_ZONE_6NM'),
      'Le chalutier dans la bande 6 NM doit déclencher CHALUTIER_ZONE_6NM',
    );
    assert.equal(
      alerts.some(
        (a) =>
          a.vessel_id === vesselAId &&
          (a.alert_type === 'CHALUTIER_ZONE_6NM' || a.alert_type === 'INTRUSION_AMP'),
      ),
      false,
      'La pirogue dans la bande 6 NM hors AMP ne doit déclencher aucune alerte 6 NM / AMP',
    );
  });

  it('CT-09 : Concurrence sur transitions de traçabilité (2 transitions simultanées identiques -> 1x201 + 1x409)', async () => {
    const lotRes = await httpJson('POST', '/api/lots', {
      token: pecheurAToken,
      body: {
        vessel_id: vesselAId,
        species_code: 'SARDINELLE',
        weight_kg: 80,
        preservation_mode: 'FRAIS',
        capture_lat: 14.90,
        capture_lon: -17.20,
        capture_zone_label: 'Large de Kayar',
      },
    });
    assert.equal(lotRes.status, 201);
    const concurrentLotCode = String(lotRes.json.lot_code);

    const [r1, r2] = await Promise.all([
      httpJson('POST', `/api/lots/${concurrentLotCode}/transitions`, {
        token: inspectorToken,
        body: { to_status: 'DEBARQUE', location_label: 'Quai Kayar (Req 1)' },
      }),
      httpJson('POST', `/api/lots/${concurrentLotCode}/transitions`, {
        token: inspectorToken,
        body: { to_status: 'DEBARQUE', location_label: 'Quai Kayar (Req 2)' },
      }),
    ]);

    const statuses = [r1.status, r2.status].sort((a, b) => a - b);
    assert.deepEqual(statuses, [201, 409], `Attendu [201, 409], reçu ${JSON.stringify(statuses)}`);
  });

  it('CT-10 : Upload malveillant MinIO (SVG, faux magic bytes JPEG, > 5 Mo -> 400/413) + proxy nosniff', async () => {
    // 1. SVG XSS déguisé en .jpg -> 400
    const svgMp = buildMultipart(
      { bucket: 'captures' },
      { fieldName: 'file', filename: 'xss.jpg', contentType: 'image/svg+xml', content: SVG_XSS_BYTES },
    );
    const svgRes = await fetch(`${baseUrl}/api/media/upload`, {
      method: 'POST',
      headers: { authorization: `Bearer ${pecheurAToken}`, 'content-type': svgMp.contentType },
      body: svgMp.body,
    });
    assert.equal(svgRes.status, 400);

    // 2. Faux magic bytes JPEG -> 400
    const fakeJpgMp = buildMultipart(
      { bucket: 'captures' },
      { fieldName: 'file', filename: 'fake.jpg', contentType: 'image/jpeg', content: SVG_XSS_BYTES },
    );
    const fakeJpgRes = await fetch(`${baseUrl}/api/media/upload`, {
      method: 'POST',
      headers: { authorization: `Bearer ${pecheurAToken}`, 'content-type': fakeJpgMp.contentType },
      body: fakeJpgMp.body,
    });
    assert.equal(fakeJpgRes.status, 400);

    // 3. Fichier > 5 Mo -> 413
    const oversized = Buffer.concat([JPEG_BYTES, Buffer.alloc(5 * 1024 * 1024 + 1024, 0x41)]);
    const bigMp = buildMultipart(
      { bucket: 'captures' },
      { fieldName: 'file', filename: 'huge.jpg', contentType: 'image/jpeg', content: oversized },
    );
    const bigRes = await fetch(`${baseUrl}/api/media/upload`, {
      method: 'POST',
      headers: { authorization: `Bearer ${pecheurAToken}`, 'content-type': bigMp.contentType },
      body: bigMp.body,
    });
    assert.equal(bigRes.status, 413);

    // 4. JPEG valide -> 201 + proxy GET /api/media/:id avec X-Content-Type-Options: nosniff
    const goodMp = buildMultipart(
      { bucket: 'captures' },
      { fieldName: 'file', filename: '../../etc/passwd.jpg', contentType: 'image/jpeg', content: JPEG_BYTES },
    );
    const goodRes = await fetch(`${baseUrl}/api/media/upload`, {
      method: 'POST',
      headers: { authorization: `Bearer ${pecheurAToken}`, 'content-type': goodMp.contentType },
      body: goodMp.body,
    });
    assert.equal(goodRes.status, 201);
    const uploaded = (await goodRes.json()) as { id: string; object_key: string };
    assert.ok(!uploaded.object_key.includes('..'), 'object_key ne doit jamais contenir de path traversal');

    const proxyRes = await fetch(`${baseUrl}/api/media/${uploaded.id}`, {
      headers: { authorization: `Bearer ${pecheurAToken}` },
    });
    assert.equal(proxyRes.status, 200);
    assert.equal(proxyRes.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(proxyRes.headers.get('content-security-policy'), "default-src 'none'; sandbox");
  });

  it('CT-11 : Zéro fuite récursive de password, password_hash, device_secret_hash, secret_ciphertext ou JWT_SECRET', async () => {
    // Appels complémentaires couvrant admin, devices, audit, profil
    await httpJson('GET', '/api/auth/me', { token: pecheurAToken });
    await httpJson('GET', '/api/admin/users', { token: adminToken });
    await httpJson('GET', `/api/iot/devices/${deviceAId}`, { token: pecheurAToken });
    await httpJson('GET', '/api/iot/devices', { token: adminToken });
    await httpJson('GET', '/api/audit-logs?limit=50', { token: adminToken });

    assert.ok(capturedJsonResponses.length > 20, 'La suite doit avoir inspecté de nombreuses réponses JSON');

    for (const sample of capturedJsonResponses) {
      const hits = findForbiddenKeys(sample.body, FORBIDDEN_SECRET_KEYS);
      assert.deepEqual(
        hits,
        [],
        `Clé sensible exposée sur ${sample.endpoint} : ${hits.join(', ')}`,
      );
    }

    for (const raw of capturedRawBodies) {
      assert.equal(
        raw.text.includes(E2E_JWT_SECRET),
        false,
        `JWT_SECRET exposé dans la réponse de ${raw.endpoint}`,
      );
      assert.equal(
        raw.text.includes(E2E_IOT_MASTER_KEY),
        false,
        `IOT_MASTER_KEY exposé dans la réponse de ${raw.endpoint}`,
      );
    }
  });

  it('CT-12 : CORS (Access-Control-Allow-Origin) & GET /api/health public (200, sans secret)', async () => {
    const res = await fetch(`${baseUrl}/api/health`, {
      method: 'GET',
      headers: { origin: 'https://cockpit.senfish.sn' },
    });
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('access-control-allow-origin'), 'https://cockpit.senfish.sn');
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');

    const text = await res.text();
    assert.equal(text.includes(E2E_JWT_SECRET), false);
    assert.equal(text.includes(E2E_IOT_MASTER_KEY), false);

    const body = JSON.parse(text) as Record<string, unknown>;
    assert.equal(body.status, 'ok');
    assert.deepEqual(findForbiddenKeys(body, FORBIDDEN_SECRET_KEYS), []);

    // Vérification preflight CORS
    const preflight = await fetch(`${baseUrl}/api/vessels`, {
      method: 'OPTIONS',
      headers: {
        origin: 'https://cockpit.senfish.sn',
        'access-control-request-method': 'POST',
        'access-control-request-headers': 'authorization,content-type',
      },
    });
    assert.ok(preflight.status === 200 || preflight.status === 204);
    assert.equal(preflight.headers.get('access-control-allow-origin'), 'https://cockpit.senfish.sn');
  });
});
