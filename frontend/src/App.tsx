import { useEffect, useState } from 'react';
import { Menu, Moon, Sun, UserRound, X } from 'lucide-react';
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
import { ROLE_LABELS } from './utils/labels';
import { SenFishLogo } from './components/MaritimeArtwork';
import { OceanWaveScene } from './components/OceanWaveScene';
import { HomeLandingView } from './components/HomeLandingView';
import { MaritimeMapView } from './components/MaritimeMapView';
import { SosIuuView } from './components/SosIuuView';
import { TraceabilityView } from './components/TraceabilityView';
import { PublicQrView } from './components/PublicQrView';
import { FishingMarketView } from './components/FishingMarketView';
import { AuthAdminView } from './components/AuthAdminView';

type ExtendedView = 'home' | AppView;

function parseInitialRoute(): { view: ExtendedView; lotCode?: string } {
  const path = window.location.pathname;
  const match = path.match(/^\/trace\/(SNF-[0-9]{8}-[A-Z0-9]{4})/i);
  if (match) {
    return { view: 'public-qr', lotCode: match[1].toUpperCase() };
  }
  return { view: 'home' };
}

export default function App() {
  const initialRoute = parseInitialRoute();
  const initialSnapshot = getDemoSnapshot();

  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    if (typeof window !== 'undefined') {
      const saved = window.localStorage.getItem('senfish_theme');
      if (saved === 'light' || saved === 'dark') return saved;
    }
    return 'dark';
  });
  const [view, setView] = useState<ExtendedView>(initialRoute.view);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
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
    document.documentElement.dataset.theme = theme;
    window.localStorage.setItem('senfish_theme', theme);
  }, [theme]);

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

  const navigate = (next: ExtendedView) => {
    setView(next);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const mapLandingTab = (
    tab: 'home' | 'map' | 'safety' | 'trace' | 'qr' | 'market' | 'auth',
  ) => {
    const mapping: Record<typeof tab, ExtendedView> = {
      home: 'home',
      map: 'map',
      safety: 'sos-iuu',
      trace: 'traceability',
      qr: 'public-qr',
      market: 'fishing-market',
      auth: 'auth-admin',
    };
    navigate(mapping[tab]);
  };

  const appendAudit = (
    action: string,
    entity_type: string,
    entity_id: string,
    http_method: string,
    http_path: string,
    status_code = 200,
  ) => {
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
        a.id === id ? { ...a, status, investigation_note: note || a.investigation_note } : a,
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
          notes: 'Capture déclarée depuis SenFish.',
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
    navigate('public-qr');
  };

  const activeQrLot = lots.find((l) => l.lot_code === publicLotCode) ?? lots[0];
  const openSosBadge = sosAlerts.filter(
    (s) => s.status === 'OUVERTE' || s.status === 'SECOURS_EN_COURS',
  ).length;
  const isHome = view === 'home';

  const navItems: { id: ExtendedView; label: string; badge?: number }[] = [
    { id: 'home', label: 'Accueil' },
    { id: 'map', label: 'Carte' },
    { id: 'fishing-market', label: 'Zones & Prix' },
    { id: 'traceability', label: 'Traçabilité' },
    { id: 'sos-iuu', label: 'Sécurité', badge: openSosBadge || undefined },
  ];

  const isNavActive = (itemId: ExtendedView) =>
    view === itemId || (itemId === 'traceability' && view === 'public-qr');

  return (
    <div
      className={`${theme === 'dark' ? 'dark-shell' : 'light-shell'} min-h-screen flex flex-col transition-colors`}
      style={{ backgroundColor: 'var(--sf-bg)', color: 'var(--sf-text)' }}
    >
      {/* Barre de navigation 3 zones : Marque · 5 Liens · Thème & Profil (zéro décalage) */}
      <header
        className="sticky top-0 z-40 border-b backdrop-blur-lg transition-colors"
        style={{
          backgroundColor: 'var(--sf-header-bg)',
          borderColor: 'var(--sf-border-subtle)',
        }}
      >
        <div className="mx-auto grid h-[68px] max-w-7xl grid-cols-[auto_1fr_auto] items-center gap-4 px-5 sm:px-6">
          {/* Zone gauche : Marque */}
          <button
            onClick={() => navigate('home')}
            className="flex items-center gap-3 text-left cursor-pointer shrink-0 whitespace-nowrap"
          >
            <SenFishLogo size={34} />
            <div className="leading-tight">
              <div
                className="font-display text-xl font-semibold tracking-tight"
                style={{ color: 'var(--sf-text)' }}
              >
                SenFish
              </div>
              <div className="text-[11px] font-medium" style={{ color: 'var(--sf-text-muted)' }}>
                Mer &amp; Pêche · Sénégal
              </div>
            </div>
          </button>

          {/* Zone centrale : 5 destinations uniques, centrées et fixes */}
          <nav
            className="hidden lg:flex items-center justify-center gap-1"
            aria-label="Navigation principale"
          >
            {navItems.map((item) => {
              const active = isNavActive(item.id);
              return (
                <button
                  key={item.id}
                  onClick={() => navigate(item.id)}
                  className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium whitespace-nowrap transition cursor-pointer ${
                    active ? 'bg-[#2F5E6B] text-white shadow-xs' : 'hover:bg-[#4D818A]/15'
                  }`}
                  style={active ? undefined : { color: 'var(--sf-text-body)' }}
                  aria-current={active ? 'page' : undefined}
                >
                  {item.label}
                  {item.badge !== undefined && (
                    <span
                      className={`inline-flex h-5 min-w-[20px] items-center justify-center rounded-full px-1.5 text-[11px] font-bold leading-none ${
                        active
                          ? 'bg-white/25 text-white'
                          : 'bg-[#D45244] text-white'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone droite : Thème + Compte (entrée unique vers Mon espace) */}
          <div className="hidden lg:flex items-center justify-end gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
              className="inline-flex h-9 w-9 items-center justify-center rounded-full border transition cursor-pointer hover:opacity-90 shrink-0"
              style={{
                borderColor: 'var(--sf-border)',
                backgroundColor: 'var(--sf-surface)',
                color: 'var(--sf-text)',
              }}
              aria-label={theme === 'dark' ? 'Passer en mode clair' : 'Passer en mode sombre'}
              title={theme === 'dark' ? 'Mode clair' : 'Mode sombre'}
            >
              {theme === 'dark' ? (
                <Sun className="h-4 w-4 text-[#F5BE91]" />
              ) : (
                <Moon className="h-4 w-4 text-[#20424C]" />
              )}
            </button>
            <button
              onClick={() => navigate('auth-admin')}
              className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-semibold whitespace-nowrap transition cursor-pointer ${
                view === 'auth-admin' ? 'bg-[#2F5E6B] border-[#4b8e9f] text-white' : ''
              }`}
              style={
                view === 'auth-admin'
                  ? undefined
                  : {
                      borderColor: 'var(--sf-border)',
                      backgroundColor: 'var(--sf-surface)',
                      color: 'var(--sf-text)',
                    }
              }
              title={sseConnected ? 'Suivi en direct actif' : 'Données côtières du Sénégal'}
            >
              <UserRound className="h-3.5 w-3.5 shrink-0" />
              <span>{ROLE_LABELS[user.role]}</span>
              <span
                className={`h-2 w-2 rounded-full shrink-0 ${
                  apiMode === 'live' ? 'bg-[#7A9B68]' : 'bg-[#CF844F]'
                }`}
              />
            </button>
          </div>

          {/* Boutons compacts mobile & tablette (< 1024px) */}
          <div className="flex lg:hidden items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
              className="inline-flex h-9 w-9 items-center justify-center rounded-full border cursor-pointer"
              style={{
                borderColor: 'var(--sf-border)',
                backgroundColor: 'var(--sf-surface)',
                color: 'var(--sf-text)',
              }}
              aria-label={theme === 'dark' ? 'Passer en mode clair' : 'Passer en mode sombre'}
            >
              {theme === 'dark' ? (
                <Sun className="h-4 w-4 text-[#F5BE91]" />
              ) : (
                <Moon className="h-4 w-4 text-[#20424C]" />
              )}
            </button>
            <button
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="inline-flex h-9 w-9 items-center justify-center rounded-full border cursor-pointer"
              style={{ borderColor: 'var(--sf-border)', color: 'var(--sf-text)' }}
              aria-label="Ouvrir le menu"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div
            className="lg:hidden border-t px-5 py-4 space-y-1.5"
            style={{ backgroundColor: 'var(--sf-surface)', borderColor: 'var(--sf-border-subtle)' }}
          >
            {navItems.map((item) => {
              const active = isNavActive(item.id);
              return (
                <button
                  key={item.id}
                  onClick={() => navigate(item.id)}
                  className={`flex w-full items-center justify-between rounded-xl px-4 py-2.5 text-left text-sm font-medium ${
                    active ? 'bg-[#2F5E6B] text-white' : 'hover:bg-[#4D818A]/15'
                  }`}
                  style={active ? undefined : { color: 'var(--sf-text)' }}
                >
                  <span>{item.label}</span>
                  {item.badge !== undefined && (
                    <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#D45244] px-1.5 text-[11px] font-bold text-white">
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
            <button
              onClick={() => navigate('auth-admin')}
              className={`mt-2 flex w-full items-center justify-between rounded-xl border px-4 py-2.5 text-sm font-semibold ${
                view === 'auth-admin' ? 'bg-[#2F5E6B] border-[#4b8e9f] text-white' : ''
              }`}
              style={
                view === 'auth-admin'
                  ? undefined
                  : { borderColor: 'var(--sf-border)', color: 'var(--sf-text)' }
              }
            >
              <span className="inline-flex items-center gap-2">
                <UserRound className="h-4 w-4" />
                {ROLE_LABELS[user.role]}
              </span>
              <span
                className={`h-2 w-2 rounded-full ${
                  apiMode === 'live' ? 'bg-[#7A9B68]' : 'bg-[#CF844F]'
                }`}
              />
            </button>
          </div>
        )}
      </header>

      {/* Contenu principal avec vraie vidéo de vagues en arrière-plan sur les pages intérieures */}
      <main className={isHome ? 'flex-1 w-full' : 'relative flex-1 w-full overflow-hidden'}>
        {!isHome && (
          <div className="pointer-events-none fixed inset-0 -z-0 overflow-hidden" aria-hidden="true">
            <video
              autoPlay
              loop
              muted
              playsInline
              preload="auto"
              className="h-full w-full object-cover"
              style={{ opacity: theme === 'dark' ? 0.16 : 0.10 }}
            >
              <source src="/videos/ocean-waves.webm" type="video/webm" />
            </video>
            <div
              className="absolute inset-0"
              style={{
                background:
                  theme === 'dark'
                    ? 'linear-gradient(180deg, rgba(7,20,25,0.82) 0%, rgba(7,20,25,0.92) 100%)'
                    : 'linear-gradient(180deg, rgba(250,248,244,0.86) 0%, rgba(250,248,244,0.94) 100%)',
              }}
            />
          </div>
        )}
        <div
          className={
            isHome
              ? 'w-full'
              : 'relative z-10 mx-auto w-full max-w-7xl px-6 py-8 sm:py-10'
          }
        >
        {view === 'home' && (
          <HomeLandingView
            onNavigate={mapLandingTab}
            onVerifyLot={openPublicQr}
            vesselCount={vessels.length}
            ampCount={zones.filter((z) => z.zone_type === 'AMP').length}
            landingSiteCount={landingSites.length}
          />
        )}

        {view === 'map' && (
          <MaritimeMapView
            vessels={vessels}
            zones={zones}
            landingSites={landingSites}
            sosAlerts={sosAlerts}
            liveEvents={liveEvents}
            onOpenSosCenter={() => navigate('sos-iuu')}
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
          <PublicQrView lot={activeQrLot} onBackToCockpit={() => navigate('home')} />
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
        </div>
      </main>

      {/* Vraie vague océanique Canvas vers le pied de page abyssal */}
      <OceanWaveScene bottomColor="#050F13" heightClass="h-24 sm:h-32" variant="footer" />

      <footer
        style={{ backgroundColor: 'var(--sf-footer-bg)', color: 'var(--sf-footer-text)' }}
        className="border-t border-white/10"
      >
        <div className="mx-auto flex max-w-7xl flex-col gap-4 px-6 py-8 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <div className="font-display text-lg font-medium text-white">SenFish</div>
            <p className="text-xs text-[#AABACD]">
              De Saint-Louis à Kafountine — au service des pêcheurs et des consommateurs.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-5 text-xs text-[#AABACD]">
            <button onClick={() => navigate('map')} className="hover:text-white cursor-pointer">
              Carte
            </button>
            <button onClick={() => navigate('fishing-market')} className="hover:text-white cursor-pointer">
              Zones &amp; prix
            </button>
            <button onClick={() => navigate('traceability')} className="hover:text-white cursor-pointer">
              Traçabilité
            </button>
            <button onClick={() => navigate('sos-iuu')} className="hover:text-white cursor-pointer">
              Sécurité
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
