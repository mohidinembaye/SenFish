export interface OceanConditions {
  sst_c: number;
  chlorophyll_mg_m3: number;
  current_speed_ms: number;
  current_dir_deg: number;
  wave_height_m: number;
  wave_period_s: number;
  data_source: 'live' | 'cache' | 'fallback';
  observed_at: string;
}

export interface IOceanConditionProvider {
  getConditions(lat: number, lon: number): Promise<OceanConditions>;
}

export interface IChlorophyllProvider {
  fetchChlorophyllMgM3(lat: number, lon: number, signal: AbortSignal): Promise<number | null>;
}

export const SENEGAL_REGIONS: Record<
  string,
  { code: string; name: string; latitude: number; longitude: number }
> = {
  GRANDE_COTE: { code: 'GRANDE_COTE', name: 'Grande-Côte (Saint-Louis / Lompoul)', latitude: 15.65, longitude: -16.75 },
  KAYAR: { code: 'KAYAR', name: 'Fosse de Kayar', latitude: 14.94, longitude: -17.30 },
  DAKAR: { code: 'DAKAR', name: 'Dakar / Presqu’île du Cap-Vert', latitude: 14.70, longitude: -17.58 },
  PETITE_COTE: { code: 'PETITE_COTE', name: 'Petite-Côte (Mbour / Joal)', latitude: 14.32, longitude: -17.15 },
  SALOUM: { code: 'SALOUM', name: 'Sine-Saloum', latitude: 13.78, longitude: -16.78 },
  CASAMANCE: { code: 'CASAMANCE', name: 'Casamance (Kafountine / Cap Skirring)', latitude: 12.85, longitude: -16.95 },
};

/**
 * Fallback climatologique déterministe pour la ZEE sénégalaise (RM-13).
 * Aucun appel réseau bloquant en CI / mode dégradé.
 */
export class DeterministicOceanAdapter implements IOceanConditionProvider {
  public async getConditions(lat: number, lon: number): Promise<OceanConditions> {
    return computeDeterministicFallback(lat, lon);
  }
}

export function computeDeterministicFallback(lat: number, lon: number, now: Date = new Date()): OceanConditions {
  const month = now.getUTCMonth() + 1;
  const isUpwelling = month >= 11 || month <= 5;
  const latFactor = Math.max(0, Math.min(1, (lat - 12.3) / 4.0));
  const sst = isUpwelling ? 20.5 - latFactor * 2.5 : 27.5 - latFactor * 1.5;
  const chl = isUpwelling ? 2.6 - (1 - latFactor) * 0.9 : 0.8 + latFactor * 0.4;
  const wave = 1.2 + Math.abs(Math.sin(lon * 2.3)) * 0.4; // 1.2..1.6m (SAFE par défaut)
  return {
    sst_c: Number(sst.toFixed(2)),
    chlorophyll_mg_m3: Number(chl.toFixed(2)),
    current_speed_ms: isUpwelling ? 0.45 : 0.25,
    current_dir_deg: isUpwelling ? 195 : 15,
    wave_height_m: Number(wave.toFixed(2)),
    wave_period_s: 10.5,
    data_source: 'fallback',
    observed_at: now.toISOString(),
  };
}

/**
 * Connecteur ERDDAP / Copernicus Chlorophylle-a injectable via variables d'environnement.
 */
export class EnvChlorophyllProvider implements IChlorophyllProvider {
  private readonly apiUrl?: string;
  private readonly apiKey?: string;
  private readonly fetchImpl: typeof fetch;

  constructor(options?: { apiUrl?: string; apiKey?: string; fetchImpl?: typeof fetch }) {
    this.apiUrl = options?.apiUrl ?? process.env.CHLOROPHYLL_API_URL?.trim();
    this.apiKey = options?.apiKey ?? process.env.CHLOROPHYLL_API_KEY?.trim();
    this.fetchImpl = options?.fetchImpl ?? fetch;
  }

  public async fetchChlorophyllMgM3(
    lat: number,
    lon: number,
    signal: AbortSignal,
  ): Promise<number | null> {
    if (!this.apiUrl) return null;
    const url = new URL(this.apiUrl);
    url.searchParams.set('lat', lat.toFixed(3));
    url.searchParams.set('lon', lon.toFixed(3));
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (this.apiKey) {
      headers.Authorization = `Bearer ${this.apiKey}`;
    }
    const res = await this.fetchImpl(url.toString(), { method: 'GET', headers, signal });
    if (!res.ok) return null;
    const json = (await res.json()) as Record<string, unknown>;
    const raw = json.chlorophyll_mg_m3 ?? json.chl_a ?? json.value;
    const num = Number(raw);
    return Number.isFinite(num) && num >= 0 && num <= 100 ? Number(num.toFixed(3)) : null;
  }
}

export interface ResilientOceanAdapterOptions {
  openMeteoBaseUrl?: string;
  chlorophyllProvider?: IChlorophyllProvider;
  cacheTtlMs?: number;
  timeoutMs?: number;
  offlineMode?: boolean;
  fetchImpl?: typeof fetch;
  nowFn?: () => number;
}

interface CacheEntry {
  conditions: OceanConditions;
  expiresAtMs: number;
}

/**
 * Normalise la vitesse du courant marin vers des m/s en respectant l'unité déclarée
 * par Open-Meteo Marine (`current_units.ocean_current_velocity`) ou le champ fallback.
 */
export function normalizeCurrentSpeedToMs(
  rawSpeed: number,
  unit?: string | null,
): number {
  const safe = Math.max(0, rawSpeed);
  const u = (unit ?? '').trim().toLowerCase();
  let ms = safe;
  if (u === 'km/h' || u === 'kmh' || u === 'kph') {
    ms = safe / 3.6;
  } else if (u === 'kn' || u === 'kt' || u === 'knots') {
    ms = safe * 0.514444;
  } else if (u === 'mph') {
    ms = safe * 0.44704;
  }
  return Number(Math.max(0, Math.min(5, ms)).toFixed(3));
}

function firstFinite(val: unknown): number | null {
  if (Array.isArray(val)) {
    for (const item of val) {
      const n = Number(item);
      if (Number.isFinite(n)) return n;
    }
    return null;
  }
  const n = Number(val);
  return Number.isFinite(n) ? n : null;
}

/**
 * Adaptateur océanographique résilient Open-Meteo Marine + Chlorophylle-a (RM-13).
 * - Cache TTL 30 min par cellule 0.1°
 * - Timeout strict 3 000 ms via AbortController
 * - Fallback climatologique sénégalais déterministe si panne/timeout/offline
 */
export class ResilientOceanAdapter implements IOceanConditionProvider {
  private readonly baseUrl: string;
  private readonly chlorophyllProvider: IChlorophyllProvider;
  private readonly cacheTtlMs: number;
  private readonly timeoutMs: number;
  private readonly offlineMode: boolean;
  private readonly fetchImpl: typeof fetch;
  private readonly nowFn: () => number;
  private readonly cache = new Map<string, CacheEntry>();

  constructor(options: ResilientOceanAdapterOptions = {}) {
    this.baseUrl =
      options.openMeteoBaseUrl ??
      process.env.OPEN_METEO_MARINE_URL?.trim() ??
      'https://marine-api.open-meteo.com/v1/marine';
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.chlorophyllProvider =
      options.chlorophyllProvider ?? new EnvChlorophyllProvider({ fetchImpl: this.fetchImpl });
    this.cacheTtlMs = options.cacheTtlMs ?? 30 * 60 * 1000;
    this.timeoutMs = options.timeoutMs ?? 3000;
    this.offlineMode = options.offlineMode ?? process.env.OCEAN_OFFLINE_MODE === 'true';
    this.nowFn = options.nowFn ?? (() => Date.now());
  }

  public clearCache(): void {
    this.cache.clear();
  }

  private cellKey(lat: number, lon: number): string {
    return `${lat.toFixed(1)}:${lon.toFixed(1)}`;
  }

  public async getConditions(lat: number, lon: number): Promise<OceanConditions> {
    const nowMs = this.nowFn();
    const key = this.cellKey(lat, lon);
    const cached = this.cache.get(key);
    if (cached && cached.expiresAtMs > nowMs) {
      return {
        ...cached.conditions,
        data_source: 'cache',
      };
    }

    if (this.offlineMode) {
      return computeDeterministicFallback(lat, lon, new Date(nowMs));
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const url = new URL(this.baseUrl);
      url.searchParams.set('latitude', lat.toFixed(4));
      url.searchParams.set('longitude', lon.toFixed(4));
      url.searchParams.set(
        'current',
        'wave_height,wave_period,ocean_current_velocity,ocean_current_direction,sea_surface_temperature',
      );

      const response = await this.fetchImpl(url.toString(), {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      });

      if (!response.ok) {
        return computeDeterministicFallback(lat, lon, new Date(nowMs));
      }

      const data = (await response.json()) as Record<string, unknown>;
      const current = (data.current ?? data.hourly ?? data) as Record<string, unknown>;
      const fallback = computeDeterministicFallback(lat, lon, new Date(nowMs));

      const waveHeight = firstFinite(current.wave_height ?? data.wave_height_m);
      const wavePeriod = firstFinite(current.wave_period ?? data.wave_period_s);
      const currentSpeedRaw = firstFinite(
        current.ocean_current_velocity ?? data.current_speed_ms,
      );
      const currentDir = firstFinite(
        current.ocean_current_direction ?? data.current_dir_deg,
      );
      const sst = firstFinite(current.sea_surface_temperature ?? data.sst_c);

      if (waveHeight === null && sst === null && currentSpeedRaw === null) {
        return fallback;
      }

      // Optionnel : Chlorophylle-a via connecteur ERDDAP/Copernicus injectable
      let chl: number | null = null;
      try {
        chl = await this.chlorophyllProvider.fetchChlorophyllMgM3(lat, lon, controller.signal);
      } catch {
        chl = null;
      }

      const currentUnits = (data.current_units ?? data.hourly_units ?? {}) as Record<string, unknown>;
      const velocityUnit =
        typeof currentUnits.ocean_current_velocity === 'string'
          ? currentUnits.ocean_current_velocity
          : null;

      // Conversion explicite km/h → m/s (ou nœuds → m/s) selon l'unité fournie par l'API.
      const normalizedSpeed =
        currentSpeedRaw !== null
          ? normalizeCurrentSpeedToMs(currentSpeedRaw, velocityUnit)
          : fallback.current_speed_ms;

      const liveConditions: OceanConditions = {
        sst_c: Number((sst ?? fallback.sst_c).toFixed(2)),
        chlorophyll_mg_m3: Number((chl ?? fallback.chlorophyll_mg_m3).toFixed(3)),
        current_speed_ms: normalizedSpeed,
        current_dir_deg: Number(
          (((currentDir ?? fallback.current_dir_deg) % 360) + 360) % 360,
        ),
        wave_height_m: Number(Math.max(0, waveHeight ?? fallback.wave_height_m).toFixed(2)),
        wave_period_s: Number(Math.max(0, wavePeriod ?? fallback.wave_period_s).toFixed(2)),
        data_source: 'live',
        observed_at: new Date(nowMs).toISOString(),
      };

      this.cache.set(key, {
        conditions: liveConditions,
        expiresAtMs: nowMs + this.cacheTtlMs,
      });

      return liveConditions;
    } catch {
      return computeDeterministicFallback(lat, lon, new Date(nowMs));
    } finally {
      clearTimeout(timer);
    }
  }
}

export function createOceanProviderFromEnv(): IOceanConditionProvider {
  if (process.env.OCEAN_OFFLINE_MODE === 'true' || process.env.NODE_ENV === 'test') {
    return new DeterministicOceanAdapter();
  }
  return new ResilientOceanAdapter();
}
