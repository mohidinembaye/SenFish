import { useEffect, useState } from 'react';
import {
  Compass,
  Map as MapIcon,
  QrCode,
  ShieldAlert,
  ThermometerSnowflake,
  UserCog,
  Wifi,
  WifiOff,
} from 'lucide-react';
import type {
  ApiMode,
  AppView,
  AuditLogEntry,
  ConfigThreshold,
  FishLot,
  IotDevice,
  IuuAlert,
  IuuStatus,
  LotStatus,
  PreservationMode,
  SafetyAnomaly,
  SosAlert,
  SosStatus,
  UserProfile,
  UserRole,
  Vessel,
  VesselType,
} from './types/senfish';
import { DEMO_USERS } from './data/demoData';
import {
  checkApiHealth,
  generateHexSecret,
  generateLotCode,
  getDemoSnapshot,
  subscribeToSse,
  thresholdForMode,
  updateIuuStatusApi,
  updateSosStatusApi,
} from './services/api';
import { GaalRibbon, SenFishLogo } from './components/MaritimeArtwork';
import { MaritimeMapView } from './components/MaritimeMapView';
import { SosIuuView } from './components/SosIuuView';
import { TraceabilityView } from './components/TraceabilityView';
import { PublicQrView } from './components/PublicQrView';
import { FishingMarketView } from './components/FishingMarketView';
import { AuthAdminView } from './components/AuthAdminView';

function parseInitialRoute(): { view: AppView; lotCode?: string } {
  const path = window.location.pathname;
  const match = path.match(/^\/trace\/(SNF-[0-9]{8}-[A-Z0-9]{4})/i);
  if (match) {
    return { view: 'public-qr', lotCode: match[1].toUpperCase() };
  }
  return { view: 'map' };
}

export default function App() {
  const initialRoute = parseInitialRoute();
  const initialSnapshot = getDemoSnapshot();

  const [view, setView] = useState<AppView>(initialRoute.view);
  const [publicLotCode, setPublicLotCode] = useState<string>(
    initialRoute.lotCode || 'SNF-20261226-A4F9',
  );
  const [apiMode, setApiMode] = useState<ApiMode>('demo');
  const [sseConnected, setSseConnected] = useState(false);

  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<UserProfile>(DEMO_USERS.ADMIN);

  const [vessels, setVessels] = useState<Vessel[]>(initialSnapshot.vessels);
  const [zones] = useState(initialSnapshot.zones);
  const [landingSites] = useState(initialSnapshot.landingSites);
  const [species] = useState(initialSnapshot.species);
  const [sosAlerts, setSosAlerts] = useState<SosAlert[]>(initialSnapshot.sosAlerts);
  const [safetyAnomalies] = useState<SafetyAnomaly[]>(initialSnapshot.safetyAnomalies);
  const [iuuAlerts, setIuuAlerts] = useState<IuuAlert[]>(initialSnapshot.iuuAlerts);
  const [lots, setLots] = useState<FishLot[]>(initialSnapshot.lots);
  const [iotDevices, setIotDevices] = useState<IotDevice[]>(initialSnapshot.iotDevices);
  const [thresholds, setThresholds] = useState<ConfigThreshold[]>(initialSnapshot.thresholds);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>(initialSnapshot.auditLogs);
  const [liveEvents, setLiveEvents] = useState(initialSnapshot.liveEvents);

  useEffect(() => {
    void checkApiHealth().then(setApiMode);
  }, []);

  useEffect(() => {
    return subscribeToSse(
      token,
      (evt) => setLiveEvents((prev) => [evt, ...prev].slice(0, 12)),
      setSseConnected,
    );
  }, [token]);

  const appendAudit = (action: string, entity_type: string, entity_id: string, http_method: string, http_path: string, status_code = 200) => {
    setAuditLogs((prev) => [
      {
        id: `aud-${Date.now()}`,
        actor_role: user.role,
        action,
        entity_type,
        entity_id,
        http_method,
        http_path,
        status_code,
        created_at: new Date().toISOString(),
      },
      ...prev,
    ]);
  };

  const handleUpdateSos = (id: string, status: SosStatus, note: string) => {
    void updateSosStatusApi(id, status, note, token);
    setSosAlerts((prev) =>
      prev.map((a) =>
        a.id === id
          ? {
              ...a,
              status,
              resolution_note: note || a.resolution_note,
              updated_at: new Date().toISOString(),
            }
          : a,
      ),
    );
    appendAudit('SOS_STATUS_UPDATED', 'sos_alerts', id, 'PATCH', `/api/sos/${id}/status`, 200);
  };

  const handleUpdateIuu = (id: string, status: IuuStatus, note: string) => {
    void updateIuuStatusApi(id, status, note, token);
    setIuuAlerts((prev) =>
      prev.map((a) =>
        a.id === id
          ? {
              ...a,
              status,
              investigation_note: note || a.investigation_note,
            }
          : a,
      ),
    );
    appendAudit('IUU_STATUS_UPDATED', 'iuu_alerts', id, 'PATCH', `/api/iuu/alerts/${id}/status`, 200);
  };

  const handleCreateLot = (payload: {
    vessel_id: string;
    species_code: string;
    weight_kg: number;
    preservation_mode: PreservationMode;
    landing_site_code: string;
    capture_zone_label: string;
  }) => {
    const vessel = vessels.find((v) => v.id === payload.vessel_id) ?? vessels[0];
    const sp = species.find((s) => s.code === payload.species_code) ?? species[0];
    const lotCode = generateLotCode();
    const now = new Date().toISOString();
    const newLot: FishLot = {
      id: `lot-${Date.now()}`,
      lot_code: lotCode,
      vessel_id: vessel.id,
      vessel_name: vessel.name,
      species_code: sp.code,
      species_name: `${sp.common_name_fr} (${sp.local_name_wolof})`,
      weight_kg: payload.weight_kg,
      preservation_mode: payload.preservation_mode,
      capture_lat: vessel.last_position?.latitude ?? 14.92,
      capture_lon: vessel.last_position?.longitude ?? -17.32,
      capture_zone_label: payload.capture_zone_label || 'Large de Kayar (hors AMP)',
      captured_at: now,
      current_status: 'CAPTURE',
      cold_chain_status: 'CONFORME',
      landing_site_code: payload.landing_site_code,
      has_photo: true,
      has_sanitary_certificate: false,
      outside_amp_verified: true,
      events: [
        {
          id: `evt-${Date.now()}`,
          lot_code: lotCode,
          from_status: null,
          to_status: 'CAPTURE',
          actor_role: user.role,
          location_label: payload.capture_zone_label,
          notes: 'Capture déclarée depuis le cockpit SenFish.',
          occurred_at: now,
        },
      ],
      cold_chain_readings: [
        {
          id: `cc-${Date.now()}`,
          lot_code: lotCode,
          source_type: 'MANUAL_INSPECTOR',
          temperature_c: payload.preservation_mode === 'FRAIS' ? 2.2 : -19.2,
          threshold_c: thresholdForMode(payload.preservation_mode),
          is_breach: false,
          is_buffered: false,
          location_label: 'Cale embarquée',
          recorded_at: now,
        },
      ],
    };
    setLots((prev) => [newLot, ...prev]);
    appendAudit('LOT_CREATED', 'fish_lots', lotCode, 'POST', '/api/lots', 201);
  };

  const handleAdvanceLot = (lotCode: string, toStatus: LotStatus, location: string, note: string) => {
    const now = new Date().toISOString();
    setLots((prev) =>
      prev.map((lot) =>
        lot.lot_code !== lotCode
          ? lot
          : {
              ...lot,
              current_status: toStatus,
              events: [
                ...lot.events,
                {
                  id: `evt-${Date.now()}`,
                  lot_code: lotCode,
                  from_status: lot.current_status,
                  to_status: toStatus,
                  actor_role: user.role,
                  location_label: location,
                  notes: note,
                  occurred_at: now,
                },
              ],
            },
      ),
    );
    appendAudit('LOT_TRANSITION', 'fish_lots', lotCode, 'POST', `/api/lots/${lotCode}/transitions`, 201);
  };

  const handleAddColdReading = (lotCode: string, tempC: number, location: string) => {
    const now = new Date().toISOString();
    setLots((prev) =>
      prev.map((lot) => {
        if (lot.lot_code !== lotCode) return lot;
        const limit = thresholdForMode(lot.preservation_mode);
        const isBreach = tempC > limit;
        return {
          ...lot,
          cold_chain_status: isBreach ? 'BREACHED' : lot.cold_chain_status,
          cold_chain_readings: [
            ...lot.cold_chain_readings,
            {
              id: `cc-${Date.now()}`,
              lot_code: lotCode,
              source_type: 'MANUAL_INSPECTOR',
              temperature_c: tempC,
              threshold_c: limit,
              is_breach: isBreach,
              is_buffered: false,
              location_label: location,
              recorded_at: now,
            },
          ],
        };
      }),
    );
    appendAudit('COLD_CHAIN_RECORDED', 'cold_chain_readings', lotCode, 'POST', `/api/lots/${lotCode}/cold-chain`, 201);
  };

  const handleAddVessel = (v: {
    registration_number: string;
    name: string;
    vessel_type: VesselType;
    home_port_code: string;
    length_m: number;
    crew_capacity: number;
  }) => {
    const created: Vessel = {
      id: `vsl-${Date.now()}`,
      owner_id: user.id,
      ...v,
      max_range_nm: v.vessel_type === 'CHALUTIER' ? 240 : 35,
      is_active: true,
      status_flag: 'OK',
      last_position: {
        latitude: 14.85,
        longitude: -17.38,
        speed_knots: 5.5,
        heading_deg: 240,
        battery_pct: 98,
        recorded_at: new Date().toISOString(),
      },
    };
    setVessels((prev) => [created, ...prev]);
    appendAudit('VESSEL_CREATED', 'vessels', created.registration_number, 'POST', '/api/vessels', 201);
  };

  const handleProvisionDevice = (d: {
    device_id: string;
    vessel_id: string;
    device_type: IotDevice['device_type'];
    label: string;
  }) => {
    const vessel = vessels.find((v) => v.id === d.vessel_id);
    setIotDevices((prev) => [
      {
        id: `dev-${Date.now()}`,
        device_id: d.device_id,
        vessel_id: d.vessel_id,
        vessel_name: vessel?.name || 'Embarcation',
        device_type: d.device_type,
        label: d.label,
        status: 'ACTIVE',
        last_seen_at: null,
        created_at: new Date().toISOString(),
      },
      ...prev,
    ]);
    appendAudit('DEVICE_PROVISIONED', 'iot_devices', d.device_id, 'POST', '/api/iot/devices', 201);
    return generateHexSecret();
  };

  const handleRevokeDevice = (deviceId: string) => {
    setIotDevices((prev) =>
      prev.map((d) => (d.device_id === deviceId ? { ...d, status: 'REVOKED' } : d)),
    );
    appendAudit('DEVICE_REVOKED', 'iot_devices', deviceId, 'POST', `/api/iot/devices/${deviceId}/revoke`, 200);
  };

  const handleUpdateThreshold = (key: string, value: number) => {
    setThresholds((prev) => prev.map((t) => (t.key === key ? { ...t, value_numeric: value } : t)));
    appendAudit('THRESHOLD_UPDATED', 'config_thresholds', key, 'PUT', `/api/admin/thresholds/${key}`, 200);
  };

  const openPublicQr = (lotCode: string) => {
    setPublicLotCode(lotCode);
    setView('public-qr');
  };

  const activeQrLot = lots.find((l) => l.lot_code === publicLotCode) ?? lots[0];
  const openSosBadge = sosAlerts.filter((s) => s.status === 'OUVERTE' || s.status === 'SECOURS_EN_COURS').length;

  const navItems: { id: AppView; label: string; icon: typeof MapIcon; badge?: number }[] = [
    { id: 'map', label: 'Carte Maritime', icon: MapIcon },
    { id: 'sos-iuu', label: 'SOS & INN', icon: ShieldAlert, badge: openSosBadge || undefined },
    { id: 'traceability', label: 'Traçabilité', icon: ThermometerSnowflake },
    { id: 'public-qr', label: 'QR Public', icon: QrCode },
    { id: 'fishing-market', label: 'Zones & Prix', icon: Compass },
    { id: 'auth-admin', label: 'Flotte & Admin', icon: UserCog },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[#F5F7FB] text-[#171C22]">
      {/* Barre utilitaire supérieure (56px) */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-xs shadow-xs">
        <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between gap-3 px-4">
          {/* Logo + miniature décorative gaal.webp */}
          <button
            onClick={() => setView('map')}
            className="flex items-center gap-2.5 text-left cursor-pointer shrink-0"
          >
            <SenFishLogo size={34} />
            <div className="leading-tight">
              <div className="font-display text-base font-bold text-[#084C75] tracking-tight">
                SenFish
              </div>
              <div className="text-[10px] font-medium text-[#465161] hidden sm:block">
                Cockpit Maritime · Sénégal
              </div>
            </div>
            <img
              src="/images/gaal.webp"
              alt="Pirogue gaal"
              className="hidden xl:block h-8 w-12 rounded object-cover border border-[#CFD6E3] ml-1"
            />
          </button>

          {/* Navigation principale */}
          <nav className="flex items-center gap-1 overflow-x-auto py-1" aria-label="Navigation principale">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = view === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setView(item.id)}
                  className={`relative inline-flex items-center gap-1.5 rounded px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap transition cursor-pointer ${
                    active
                      ? 'bg-[#084C75] text-white'
                      : 'text-[#465161] hover:bg-[#E1F0F9] hover:text-[#084C75]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span className="hidden md:inline">{item.label}</span>
                  {item.badge ? (
                    <span className="ml-0.5 rounded-full bg-[#C42B2B] px-1.5 py-0.2 font-mono text-[10px] font-bold text-white">
                      {item.badge}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </nav>

          {/* Badges Live / Démo & Rôle actif */}
          <div className="flex items-center gap-2 shrink-0">
            <span
              className={`hidden sm:inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-semibold border ${
                apiMode === 'live'
                  ? 'bg-[#E1F5EB] text-[#0D7A43] border-[#9ED6B8]'
                  : 'bg-[#FEF5D6] text-[#6E4B00] border-[#F2D27A]'
              }`}
              title={sseConnected ? 'Flux SSE connecté' : 'Prévisualisation locale avec données réalistes'}
            >
              {apiMode === 'live' ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
              {apiMode === 'live' ? 'API Live' : 'Mode démo'}
            </span>
            <button
              onClick={() => setView('auth-admin')}
              className="rounded border border-[#CFD6E3] bg-[#EEF2F7] px-2 py-1 font-mono text-[10px] font-bold text-[#084C75] hover:bg-[#E1F0F9] cursor-pointer"
            >
              {user.role}
            </button>
          </div>
        </div>
        {/* Liseré gaal animé inspiré des bandes peintes de la pirogue */}
        <GaalRibbon height={3} />
      </header>

      {/* Contenu principal */}
      <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-5">
        {view === 'map' && (
          <MaritimeMapView
            vessels={vessels}
            zones={zones}
            landingSites={landingSites}
            sosAlerts={sosAlerts}
            liveEvents={liveEvents}
            onOpenSosCenter={() => setView('sos-iuu')}
          />
        )}

        {view === 'sos-iuu' && (
          <SosIuuView
            role={user.role}
            sosAlerts={sosAlerts}
            safetyAnomalies={safetyAnomalies}
            iuuAlerts={iuuAlerts}
            onUpdateSos={handleUpdateSos}
            onUpdateIuu={handleUpdateIuu}
          />
        )}

        {view === 'traceability' && (
          <TraceabilityView
            role={user.role}
            lots={lots}
            vessels={vessels}
            species={species}
            landingSites={landingSites}
            onCreateLot={handleCreateLot}
            onAdvanceLot={handleAdvanceLot}
            onAddColdReading={handleAddColdReading}
            onOpenPublicQr={openPublicQr}
          />
        )}

        {view === 'public-qr' && activeQrLot && (
          <PublicQrView lot={activeQrLot} onBackToCockpit={() => setView('traceability')} />
        )}

        {view === 'fishing-market' && (
          <FishingMarketView species={species} landingSites={landingSites} token={token} />
        )}

        {view === 'auth-admin' && (
          <AuthAdminView
            user={user}
            vessels={vessels}
            landingSites={landingSites}
            iotDevices={iotDevices}
            thresholds={thresholds}
            auditLogs={auditLogs}
            onAuthSuccess={(newToken, profile, mode) => {
              setToken(newToken);
              setUser(profile);
              setApiMode(mode);
            }}
            onQuickSwitchRole={(role: UserRole) => setUser(DEMO_USERS[role])}
            onLogout={() => {
              setToken(null);
              setUser(DEMO_USERS.VISITEUR);
            }}
            onAddVessel={handleAddVessel}
            onProvisionDevice={handleProvisionDevice}
            onRevokeDevice={handleRevokeDevice}
            onUpdateThreshold={handleUpdateThreshold}
          />
        )}
      </main>

      {/* Pied de page discret */}
      <footer className="border-t border-[#CFD6E3] bg-white py-3 text-xs text-[#465161]">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2 px-4">
          <span>
            <strong className="text-[#084C75]">SenFish</strong> — Plateforme Intelligente de Gestion
            des Ressources Halieutiques du Sénégal
          </span>
          <span className="font-mono text-[11px]">
            Palette officielle <span className="text-[#0A6EA8]">#0A6EA8</span> ·{' '}
            <span className="text-[#0D7A43]">#0D7A43</span> ·{' '}
            <span className="text-[#6E4B00]">#D99B0C</span> ·{' '}
            <span className="text-[#C42B2B]">#C42B2B</span>
          </span>
        </div>
      </footer>
    </div>
  );
}
