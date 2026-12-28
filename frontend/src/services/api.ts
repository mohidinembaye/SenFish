import {
  DEMO_USERS,
  INITIAL_AUDIT_LOGS,
  INITIAL_IOT_DEVICES,
  INITIAL_IUU_ALERTS,
  INITIAL_LIVE_EVENTS,
  INITIAL_LOTS,
  INITIAL_SAFETY_ANOMALIES,
  INITIAL_SOS_ALERTS,
  INITIAL_THRESHOLDS,
  INITIAL_VESSELS,
  LANDING_SITES,
  PROTECTED_ZONES,
  SPECIES_LIST,
  getDemoHsiForSpecies,
  getDemoMarketCompare,
  getDemoMarketForecast,
} from '../data/demoData';
import type {
  ApiMode,
  AuditLogEntry,
  ConfigThreshold,
  FishLot,
  HsiZoneForecast,
  IotDevice,
  IuuAlert,
  IuuStatus,
  LandingSite,
  LiveEventNotification,
  LotStatus,
  MarketForecastPoint,
  MarketPriceComparison,
  PreservationMode,
  ProtectedZone,
  SafetyAnomaly,
  SosAlert,
  SosStatus,
  SpeciesInfo,
  UserProfile,
  Vessel,
  VesselType,
} from '../types/senfish';

const API_BASE = (import.meta.env.VITE_API_URL as string | undefined) || '/api';

export interface SenFishSnapshot {
  mode: ApiMode;
  vessels: Vessel[];
  zones: ProtectedZone[];
  sosAlerts: SosAlert[];
  safetyAnomalies: SafetyAnomaly[];
  iuuAlerts: IuuAlert[];
  lots: FishLot[];
  landingSites: LandingSite[];
  species: SpeciesInfo[];
  iotDevices: IotDevice[];
  thresholds: ConfigThreshold[];
  auditLogs: AuditLogEntry[];
  liveEvents: LiveEventNotification[];
}

export function getDemoSnapshot(): SenFishSnapshot {
  return {
    mode: 'demo',
    vessels: structuredClone(INITIAL_VESSELS),
    zones: structuredClone(PROTECTED_ZONES),
    sosAlerts: structuredClone(INITIAL_SOS_ALERTS),
    safetyAnomalies: structuredClone(INITIAL_SAFETY_ANOMALIES),
    iuuAlerts: structuredClone(INITIAL_IUU_ALERTS),
    lots: structuredClone(INITIAL_LOTS),
    landingSites: LANDING_SITES,
    species: SPECIES_LIST,
    iotDevices: structuredClone(INITIAL_IOT_DEVICES),
    thresholds: structuredClone(INITIAL_THRESHOLDS),
    auditLogs: structuredClone(INITIAL_AUDIT_LOGS),
    liveEvents: structuredClone(INITIAL_LIVE_EVENTS),
  };
}

async function fetchJson<T>(
  path: string,
  options: RequestInit = {},
  token?: string | null,
): Promise<T> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 3000);
  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(options.headers as Record<string, string> | undefined),
    };
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
    const res = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers,
      signal: controller.signal,
    });
    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      const msg =
        (errBody as { error?: { message?: string } })?.error?.message ||
        `Erreur HTTP ${res.status}`;
      throw new Error(msg);
    }
    return (await res.json()) as T;
  } finally {
    clearTimeout(timeout);
  }
}

export async function checkApiHealth(): Promise<ApiMode> {
  try {
    await fetchJson<{ status: string }>('/health');
    return 'live';
  } catch {
    return 'demo';
  }
}

export async function loginRequest(
  email: string,
  password: string,
): Promise<{ token: string; user: UserProfile; mode: ApiMode }> {
  try {
    const data = await fetchJson<{ token: string; user: UserProfile }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    return { token: data.token, user: data.user, mode: 'live' };
  } catch {
    // Fallback mode démo fluide
    const lower = email.toLowerCase();
    const role: UserProfile['role'] = lower.includes('admin')
      ? 'ADMIN'
      : lower.includes('dpsp') || lower.includes('autorite')
        ? 'AUTORITE_MARITIME'
        : lower.includes('inspect')
          ? 'INSPECTEUR_HALIEUTIQUE'
          : 'PECHEUR';
    return {
      token: `demo-token-${role.toLowerCase()}`,
      user: { ...DEMO_USERS[role], email: email || DEMO_USERS[role].email },
      mode: 'demo',
    };
  }
}

export async function registerFishermanRequest(payload: {
  email: string;
  password: string;
  full_name: string;
  phone?: string;
}): Promise<{ token: string; user: UserProfile; mode: ApiMode }> {
  try {
    const data = await fetchJson<{ token: string; user: UserProfile }>('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ ...payload, role: 'PECHEUR' }),
    });
    return { token: data.token, user: data.user, mode: 'live' };
  } catch {
    return {
      token: 'demo-token-pecheur',
      user: {
        id: `usr-pec-${Date.now()}`,
        email: payload.email,
        full_name: payload.full_name,
        phone: payload.phone || null,
        role: 'PECHEUR',
        is_active: true,
      },
      mode: 'demo',
    };
  }
}

export async function fetchHsiForecast(
  speciesCode: string,
  token?: string | null,
): Promise<HsiZoneForecast[]> {
  try {
    const res = await fetchJson<{ zones?: HsiZoneForecast[] }>(
      `/fishing-zones/forecast?species=${encodeURIComponent(speciesCode)}`,
      {},
      token,
    );
    if (res.zones && res.zones.length > 0) return res.zones;
    return getDemoHsiForSpecies(speciesCode);
  } catch {
    return getDemoHsiForSpecies(speciesCode);
  }
}

export async function fetchMarketCompare(
  speciesCode: string,
  token?: string | null,
): Promise<MarketPriceComparison[]> {
  try {
    const res = await fetchJson<{ sites?: MarketPriceComparison[] }>(
      `/market/prices/compare?species=${encodeURIComponent(speciesCode)}`,
      {},
      token,
    );
    if (res.sites && res.sites.length > 0) return res.sites;
    return getDemoMarketCompare(speciesCode);
  } catch {
    return getDemoMarketCompare(speciesCode);
  }
}

export async function fetchMarketForecast(
  speciesCode: string,
  landingSiteCode: string,
  horizon: 7 | 14,
  token?: string | null,
): Promise<MarketForecastPoint[]> {
  try {
    const res = await fetchJson<{ forecast?: MarketForecastPoint[] }>(
      `/market/prices/forecast?species=${encodeURIComponent(speciesCode)}&landing_site=${encodeURIComponent(landingSiteCode)}&horizon=${horizon}`,
      {},
      token,
    );
    if (res.forecast && res.forecast.length > 0) return res.forecast;
    return getDemoMarketForecast(speciesCode, landingSiteCode, horizon);
  } catch {
    return getDemoMarketForecast(speciesCode, landingSiteCode, horizon);
  }
}

export async function updateSosStatusApi(
  id: string,
  status: SosStatus,
  resolutionNote: string,
  token?: string | null,
): Promise<void> {
  try {
    await fetchJson(
      `/sos/${encodeURIComponent(id)}/status`,
      {
        method: 'PATCH',
        body: JSON.stringify({ status, resolution_note: resolutionNote || undefined }),
      },
      token,
    );
  } catch {
    // En mode démo l'état local est mis à jour immédiatement
  }
}

export async function updateIuuStatusApi(
  id: string,
  status: IuuStatus,
  investigationNote: string,
  token?: string | null,
): Promise<void> {
  try {
    await fetchJson(
      `/iuu/alerts/${encodeURIComponent(id)}/status`,
      {
        method: 'PATCH',
        body: JSON.stringify({ status, investigation_note: investigationNote || undefined }),
      },
      token,
    );
  } catch {
    // Fallback mode démo
  }
}

export function generateLotCode(): string {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  const d = String(now.getUTCDate()).padStart(2, '0');
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 4; i++) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `SNF-${y}${m}${d}-${suffix}`;
}

export function generateHexSecret(): string {
  const bytes = new Uint8Array(24);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function formatUtcTime(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleString('fr-FR', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export function nextAllowedLotStatus(current: LotStatus): LotStatus | null {
  const map: Partial<Record<LotStatus, LotStatus>> = {
    CAPTURE: 'DEBARQUE',
    DEBARQUE: 'EN_TRANSPORT',
    EN_TRANSPORT: 'EN_CHAMBRE_FROIDE',
    EN_CHAMBRE_FROIDE: 'EN_VENTE',
  };
  return map[current] ?? null;
}

export function thresholdForMode(mode: PreservationMode): number {
  return mode === 'FRAIS' ? 4.0 : -18.0;
}

export function subscribeToSse(
  token: string | null,
  onEvent: (evt: LiveEventNotification) => void,
  onStatus: (connected: boolean) => void,
): () => void {
  if (!token || token.startsWith('demo-token-')) {
    onStatus(false);
    return () => {};
  }
  try {
    const url = `${API_BASE}/events/stream`;
    const es = new EventSource(url);
    es.onopen = () => onStatus(true);
    es.onerror = () => {
      onStatus(false);
      es.close();
    };
    const handle = (type: LiveEventNotification['type'], severity: LiveEventNotification['severity'], title: string) =>
      (e: MessageEvent) => {
        try {
          const data = JSON.parse(e.data) as { payload?: { message?: string }; timestamp?: string };
          onEvent({
            id: `sse-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
            type,
            severity,
            title,
            message: data.payload?.message || 'Mise à jour temps réel reçue.',
            timestamp: new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }),
          });
        } catch {
          // Ignore malformed frame
        }
      };
    es.addEventListener('sos.created', handle('sos.created', 'danger', 'Alerte SOS reçue'));
    es.addEventListener('iuu.detected', handle('iuu.detected', 'warning', 'Anomalie pêche INN'));
    es.addEventListener('coldchain.breach', handle('coldchain.breach', 'warning', 'Rupture chaîne du froid'));
    return () => es.close();
  } catch {
    onStatus(false);
    return () => {};
  }
}

export type NewVesselInput = {
  registration_number: string;
  name: string;
  vessel_type: VesselType;
  home_port_code: string;
  length_m: number;
  crew_capacity: number;
};
