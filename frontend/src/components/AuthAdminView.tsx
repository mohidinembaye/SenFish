import React, { useState } from 'react';
import {
  Cpu,
  KeyRound,
  Lock,
  LogOut,
  Plus,
  Shield,
  Ship,
  SlidersHorizontal,
  UserPlus,
  AlertTriangle,
  Copy,
  Check,
  FileText,
} from 'lucide-react';
import type {
  AuditLogEntry,
  ConfigThreshold,
  IotDevice,
  LandingSite,
  UserProfile,
  UserRole,
  Vessel,
  VesselType,
} from '../types/senfish';
import {
  formatUtcTime,
  generateHexSecret,
  loginRequest,
  registerFishermanRequest,
} from '../services/api';
import { CompassRose, GaalRibbon } from './MaritimeArtwork';
import { OceanWaveScene } from './OceanWaveScene';
import { DEVICE_TYPE_LABELS, ROLE_LABELS, VESSEL_TYPE_LABELS } from '../utils/labels';

interface AuthAdminViewProps {
  user: UserProfile;
  vessels: Vessel[];
  landingSites: LandingSite[];
  iotDevices: IotDevice[];
  thresholds: ConfigThreshold[];
  auditLogs: AuditLogEntry[];
  onAuthSuccess: (token: string, profile: UserProfile, mode: 'live' | 'demo') => void;
  onQuickSwitchRole: (role: UserRole) => void;
  onLogout: () => void;
  onAddVessel: (vessel: {
    registration_number: string;
    name: string;
    vessel_type: VesselType;
    home_port_code: string;
    length_m: number;
    crew_capacity: number;
  }) => void;
  onProvisionDevice: (device: {
    device_id: string;
    vessel_id: string;
    device_type: IotDevice['device_type'];
    label: string;
  }) => string;
  onRevokeDevice: (deviceId: string) => void;
  onUpdateThreshold: (key: string, value: number) => void;
}

export const AuthAdminView: React.FC<AuthAdminViewProps> = ({
  user,
  vessels,
  landingSites,
  iotDevices,
  thresholds,
  auditLogs,
  onAuthSuccess,
  onQuickSwitchRole,
  onLogout,
  onAddVessel,
  onProvisionDevice,
  onRevokeDevice,
  onUpdateThreshold,
}) => {
  const [authTab, setAuthTab] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('admin@senfish.sn');
  const [password, setPassword] = useState('SenFish2026!');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [authFeedback, setAuthFeedback] = useState<string | null>(null);

  // Flotte
  const [vName, setVName] = useState('');
  const [vReg, setVReg] = useState('');
  const [vType, setVType] = useState<VesselType>('PIROGUE');
  const [vPort, setVPort] = useState('KAYAR');

  // IoT
  const [devId, setDevId] = useState('');
  const [devType, setDevType] = useState<IotDevice['device_type']>('GPS_AIS');
  const [devLabel, setDevLabel] = useState('');
  const [devVessel, setDevVessel] = useState(vessels[0]?.id || '');
  const [oneTimeSecret, setOneTimeSecret] = useState<{ deviceId: string; secret: string } | null>(null);
  const [copied, setCopied] = useState(false);

  // Threshold draft
  const [draftThresholds, setDraftThresholds] = useState<Record<string, string>>({});

  const isAdmin = user.role === 'ADMIN';
  const canManageFleet = user.role === 'ADMIN' || user.role === 'PECHEUR';

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await loginRequest(email, password);
    onAuthSuccess(res.token, res.user, res.mode);
    setAuthFeedback(
      `Bienvenue ${res.user.full_name} — profil actif : ${ROLE_LABELS[res.user.role]}.`,
    );
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim() || password.length < 8) {
      setAuthFeedback('Nom complet requis et mot de passe d’au moins 8 caractères.');
      return;
    }
    const res = await registerFishermanRequest({
      email,
      password,
      full_name: fullName.trim(),
      phone: phone.trim() || undefined,
    });
    onAuthSuccess(res.token, res.user, res.mode);
    setAuthFeedback('Compte pêcheur créé avec succès. Bienvenue sur SenFish !');
  };

  const handleProvision = (e: React.FormEvent) => {
    e.preventDefault();
    const finalId = (devId.trim() || `BALISE-SN-${Math.floor(100 + Math.random() * 899)}`).toUpperCase();
    const secret =
      onProvisionDevice({
        device_id: finalId,
        vessel_id: devVessel || vessels[0]?.id || 'vsl-01',
        device_type: devType,
        label: devLabel.trim() || 'Balise embarquée SenFish',
      }) || generateHexSecret();
    setOneTimeSecret({ deviceId: finalId, secret });
    setDevId('');
    setDevLabel('');
    setCopied(false);
  };

  const handleCopySecret = async () => {
    if (!oneTimeSecret) return;
    try {
      await navigator.clipboard.writeText(oneTimeSecret.secret);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="space-y-6 animate-fade-up">
      {/* Grand panneau héro plein cadre à gauche avec /images/gaal.webp + Formulaire */}
      <section className="grid grid-cols-1 lg:grid-cols-12 overflow-hidden rounded-lg border border-[#DDD7CD] bg-white shadow-sm">
        {/* Colonne image gaal.webp lumineuse et sans voile sombre */}
        <div className="relative lg:col-span-7 min-h-[340px] lg:min-h-[460px] flex flex-col justify-end overflow-hidden bg-[#E6EEF1]">
          <img
            src="/images/gaal.webp"
            alt="Pirogue sénégalaise traditionnelle gaal peinte sur la plage"
            className="absolute inset-0 h-full w-full object-cover object-center"
          />
          <CompassRose className="absolute right-4 top-4 h-28 w-28 text-white/60 drop-shadow-xs pointer-events-none" />

          {/* Cartouche éditorial clair translucide en bas pour préserver les couleurs vives de la pirogue */}
          <div className="relative m-4 sm:m-6 rounded-lg border border-white/80 bg-white/88 backdrop-blur-md p-5 sm:p-6 shadow-md space-y-2.5">
            <div className="inline-flex items-center gap-2 rounded-full bg-[#F7ECE4] border border-[#DFC4B0] px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-[#7A4322]">
              Patrimoine Maritime du Sénégal
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold leading-tight text-[#20424C]">
              Protéger la pêche artisanale, sécuriser la mer.
            </h1>
            <p className="max-w-xl text-xs sm:text-sm text-[#354050] leading-relaxed">
              SenFish relie les pirogues <em>gaal</em>, les autorités maritimes et les consommateurs
              autour d’une plateforme claire et accueillante : suivi en mer, secours rapides,
              traçabilité par QR code et prix des marchés côtiers.
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px] font-semibold">
              <span className="rounded-full bg-[#E6EEF1] text-[#20424C] px-2.5 py-1">Balises sécurisées</span>
              <span className="rounded-full bg-[#EAF0E5] text-[#5E7250] px-2.5 py-1">5 Aires Marines Protégées</span>
              <span className="rounded-full bg-[#F7ECE4] text-[#7A4322] px-2.5 py-1">Historique infalsifiable</span>
            </div>
          </div>
        </div>

        {/* Colonne Connexion / Inscription */}
        <div className="lg:col-span-5 flex flex-col justify-between bg-white">
          <GaalRibbon height={4} className="lg:hidden" />
          <div className="p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div className="inline-flex rounded border border-[#DDD7CD] bg-[#F2EFE9] p-0.5 text-xs font-semibold">
                <button
                  onClick={() => setAuthTab('login')}
                  className={`rounded px-3 py-1.5 cursor-pointer ${
                    authTab === 'login' ? 'bg-white text-[#20424C] shadow-xs' : 'text-[#5A5855]'
                  }`}
                >
                  Connexion
                </button>
                <button
                  onClick={() => setAuthTab('register')}
                  className={`rounded px-3 py-1.5 cursor-pointer ${
                    authTab === 'register' ? 'bg-white text-[#20424C] shadow-xs' : 'text-[#5A5855]'
                  }`}
                >
                  Inscription Pêcheur
                </button>
              </div>
              {user.role !== 'VISITEUR' && (
                <button
                  onClick={onLogout}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#B3392B] hover:underline cursor-pointer"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Déconnexion
                </button>
              )}
            </div>

            {authTab === 'login' ? (
              <form onSubmit={(e) => void handleLogin(e)} className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-[#5A5855] mb-1">
                    Email professionnel ou pêcheur
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full rounded border border-[#DDD7CD] bg-[#FAF8F4] px-3 py-2 text-sm focus:border-[#2F5E6B] focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#5A5855] mb-1">
                    Mot de passe
                  </label>
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full rounded border border-[#DDD7CD] bg-[#FAF8F4] px-3 py-2 text-sm focus:border-[#2F5E6B] focus:bg-white focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full inline-flex items-center justify-center gap-2 rounded bg-[#20424C] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#2F5E6B] cursor-pointer"
                >
                  <Lock className="h-4 w-4" />
                  Se connecter
                </button>
              </form>
            ) : (
              <form onSubmit={(e) => void handleRegister(e)} className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-[#5A5855] mb-1">
                    Nom complet
                  </label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Ex: Moussa Fall"
                    className="w-full rounded border border-[#DDD7CD] bg-[#FAF8F4] px-3 py-2 text-sm focus:border-[#2F5E6B] focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#5A5855] mb-1">Email</label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full rounded border border-[#DDD7CD] bg-[#FAF8F4] px-3 py-2 text-sm focus:border-[#2F5E6B] focus:bg-white focus:outline-none"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-semibold text-[#5A5855] mb-1">
                      Téléphone
                    </label>
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+221 77..."
                      className="w-full rounded border border-[#DDD7CD] bg-[#FAF8F4] px-3 py-2 text-sm focus:border-[#2F5E6B] focus:bg-white focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#5A5855] mb-1">
                      Mot de passe (≥8)
                    </label>
                    <input
                      type="password"
                      required
                      minLength={8}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full rounded border border-[#DDD7CD] bg-[#FAF8F4] px-3 py-2 text-sm focus:border-[#2F5E6B] focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  className="w-full inline-flex items-center justify-center gap-2 rounded bg-[#5E7250] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#47593B] cursor-pointer"
                >
                  <UserPlus className="h-4 w-4" />
                  Créer un compte pêcheur
                </button>
              </form>
            )}

            {authFeedback && (
              <div className="rounded bg-[#EAF0E5] border border-[#C8D6BC] px-3 py-2 text-xs text-[#47593B]">
                {authFeedback}
              </div>
            )}

            {/* Sélecteur rapide de profil pour explorer la plateforme */}
            <div className="border-t border-[#E8E3DA] pt-3">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-[#5A5855] mb-2">
                Explorer selon votre profil (Actif : {ROLE_LABELS[user.role]})
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    'ADMIN',
                    'AUTORITE_MARITIME',
                    'INSPECTEUR_HALIEUTIQUE',
                    'PECHEUR',
                    'VISITEUR',
                  ] as UserRole[]
                ).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => onQuickSwitchRole(r)}
                    className={`rounded border px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
                      user.role === r
                        ? 'border-[#20424C] bg-[#20424C] text-white'
                        : 'border-[#DDD7CD] bg-[#FAF8F4] text-[#5A5855] hover:bg-[#E6EEF1]'
                    }`}
                  >
                    {ROLE_LABELS[r]}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="bg-gradient-to-b from-[#FAF8F4] to-[#E6F4FA] border-t border-[#E8E3DA]">
            <OceanWaveScene variant="panel" showPirogue bottomColor="#E6F4FA" height={72} />
          </div>
        </div>
      </section>

      {/* Flotte & Balises sécurisées */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Gestion de la flotte */}
        <section className="rounded-md border border-[#DDD7CD] bg-white p-4 shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-bold text-[#20424C] flex items-center gap-2">
              <Ship className="h-4 w-4 text-[#2F5E6B]" />
              Flotte enregistrée ({vessels.length})
            </h2>
            <span className="text-[11px] text-[#5A5855]">Pirogues &amp; chalutiers</span>
          </div>

          <div className="divide-y divide-[#E8E3DA] max-h-56 overflow-y-auto border rounded border-[#E8E3DA]">
            {vessels.map((v) => (
              <div key={v.id} className="flex items-center justify-between px-3 py-2 text-xs">
                <div>
                  <div className="font-semibold text-[#26282A]">{v.name}</div>
                  <div className="font-mono text-[11px] text-[#5A5855]">
                    {v.registration_number} · {v.home_port_code}
                  </div>
                </div>
                <span className="rounded bg-[#E6EEF1] px-2 py-0.5 text-[11px] font-semibold text-[#20424C]">
                  {VESSEL_TYPE_LABELS[v.vessel_type]}
                </span>
              </div>
            ))}
          </div>

          {canManageFleet && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!vName.trim() || !vReg.trim()) return;
                onAddVessel({
                  name: vName.trim(),
                  registration_number: vReg.trim().toUpperCase(),
                  vessel_type: isAdmin ? vType : 'PIROGUE',
                  home_port_code: vPort,
                  length_m: vType === 'CHALUTIER' ? 32 : 14,
                  crew_capacity: vType === 'CHALUTIER' ? 20 : 12,
                });
                setVName('');
                setVReg('');
              }}
              className="grid grid-cols-2 gap-2 pt-2 border-t border-[#E8E3DA]"
            >
              <input
                type="text"
                value={vName}
                onChange={(e) => setVName(e.target.value)}
                placeholder="Nom embarcation"
                className="rounded border border-[#DDD7CD] bg-[#FAF8F4] px-2.5 py-1.5 text-xs"
              />
              <input
                type="text"
                value={vReg}
                onChange={(e) => setVReg(e.target.value)}
                placeholder="Immatriculation (SN-...)"
                className="rounded border border-[#DDD7CD] bg-[#FAF8F4] px-2.5 py-1.5 text-xs font-mono"
              />
              <select
                value={isAdmin ? vType : 'PIROGUE'}
                disabled={!isAdmin}
                onChange={(e) => setVType(e.target.value as VesselType)}
                className="rounded border border-[#DDD7CD] bg-[#FAF8F4] px-2.5 py-1.5 text-xs"
              >
                <option value="PIROGUE">PIROGUE</option>
                {isAdmin && <option value="CHALUTIER">CHALUTIER</option>}
              </select>
              <select
                value={vPort}
                onChange={(e) => setVPort(e.target.value)}
                className="rounded border border-[#DDD7CD] bg-[#FAF8F4] px-2.5 py-1.5 text-xs"
              >
                {landingSites.map((s) => (
                  <option key={s.code} value={s.code}>
                    {s.name}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                className="col-span-2 inline-flex items-center justify-center gap-1.5 rounded bg-[#2F5E6B] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#20424C] cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                Enregistrer l’embarcation
              </button>
            </form>
          )}
        </section>

        {/* Provisionnement Balises sécurisées */}
        <section className="rounded-md border border-[#DDD7CD] bg-white p-4 shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-bold text-[#20424C] flex items-center gap-2">
              <Cpu className="h-4 w-4 text-[#5E7250]" />
              Balises embarquées sécurisées ({iotDevices.length})
            </h2>
            <span className="text-[11px] font-medium text-[#5E7250]">Signal authentifié</span>
          </div>

          {oneTimeSecret && (
            <div className="rounded-md border border-[#A65E32] bg-[#F7ECE4] p-3 text-xs space-y-1.5">
              <div className="flex items-center gap-1.5 font-bold text-[#7A4322]">
                <AlertTriangle className="h-4 w-4" />
                Code d’activation unique (à conserver) — {oneTimeSecret.deviceId}
              </div>
              <div className="flex items-center gap-2">
                <code className="flex-1 truncate rounded bg-white px-2 py-1 font-mono text-[11px] text-[#26282A] border border-[#DFC4B0]">
                  {oneTimeSecret.secret}
                </code>
                <button
                  onClick={() => void handleCopySecret()}
                  className="inline-flex items-center gap-1 rounded bg-[#7A4322] px-2 py-1 text-[11px] font-semibold text-white cursor-pointer"
                >
                  {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                  {copied ? 'Copié' : 'Copier'}
                </button>
              </div>
              <button
                onClick={() => setOneTimeSecret(null)}
                className="text-[11px] underline text-[#7A4322] cursor-pointer"
              >
                J’ai noté ce code — masquer maintenant
              </button>
            </div>
          )}

          <div className="divide-y divide-[#E8E3DA] max-h-48 overflow-y-auto border rounded border-[#E8E3DA]">
            {iotDevices.map((d) => (
              <div key={d.id} className="flex items-center justify-between px-3 py-2 text-xs gap-2">
                <div className="min-w-0">
                  <div className="font-mono font-bold text-[#26282A] truncate">{d.device_id}</div>
                  <div className="text-[11px] text-[#5A5855] truncate">
                    {DEVICE_TYPE_LABELS[d.device_type]} · {d.vessel_name}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span
                    className={`rounded px-2 py-0.5 text-[10px] font-semibold ${
                      d.status === 'ACTIVE'
                        ? 'bg-[#EAF0E5] text-[#5E7250]'
                        : 'bg-[#FAEAE7] text-[#B3392B]'
                    }`}
                  >
                    {d.status === 'ACTIVE' ? 'Active' : 'Révoquée'}
                  </span>
                  {d.status === 'ACTIVE' && canManageFleet && (
                    <button
                      onClick={() => onRevokeDevice(d.device_id)}
                      className="text-[11px] text-[#B3392B] hover:underline cursor-pointer"
                    >
                      Révoquer
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          {canManageFleet && (
            <form onSubmit={handleProvision} className="grid grid-cols-2 gap-2 pt-2 border-t border-[#E8E3DA]">
              <input
                type="text"
                value={devId}
                onChange={(e) => setDevId(e.target.value)}
                placeholder="ID balise (optionnel)"
                className="rounded border border-[#DDD7CD] bg-[#FAF8F4] px-2.5 py-1.5 text-xs font-mono"
              />
              <select
                value={devType}
                onChange={(e) => setDevType(e.target.value as IotDevice['device_type'])}
                className="rounded border border-[#DDD7CD] bg-[#FAF8F4] px-2.5 py-1.5 text-xs"
              >
                <option value="GPS_AIS">Suivi GPS</option>
                <option value="COLD_CHAIN_PROBE">Sonde de fraîcheur</option>
                <option value="SOS_BEACON">Balise de détresse</option>
              </select>
              <select
                value={devVessel}
                onChange={(e) => setDevVessel(e.target.value)}
                className="rounded border border-[#DDD7CD] bg-[#FAF8F4] px-2.5 py-1.5 text-xs"
              >
                {vessels.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={devLabel}
                onChange={(e) => setDevLabel(e.target.value)}
                placeholder="Nom de la balise"
                className="rounded border border-[#DDD7CD] bg-[#FAF8F4] px-2.5 py-1.5 text-xs"
              />
              <button
                type="submit"
                className="col-span-2 inline-flex items-center justify-center gap-1.5 rounded bg-[#5E7250] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#47593B] cursor-pointer"
              >
                <KeyRound className="h-3.5 w-3.5" />
                Enregistrer &amp; générer un code d’activation
              </button>
            </form>
          )}
        </section>
      </div>

      {/* Seuils de vigilance & Historique d'activité protégé */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <section className="lg:col-span-6 rounded-md border border-[#DDD7CD] bg-white p-4 shadow-xs space-y-3">
          <h2 className="font-display text-base font-bold text-[#20424C] flex items-center gap-2">
            <SlidersHorizontal className="h-4 w-4 text-[#A65E32]" />
            Paramètres de vigilance &amp; seuils
          </h2>
          <div className="space-y-2">
            {thresholds.map((th) => {
              const draft = draftThresholds[th.key] ?? String(th.value_numeric);
              return (
                <div
                  key={th.key}
                  className="flex flex-wrap items-center justify-between gap-2 rounded border border-[#E8E3DA] bg-[#FAF8F4] px-3 py-2 text-xs"
                >
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold text-[#26282A]">{th.description}</div>
                    <div className="text-[11px] text-[#5A5855]">
                      Plage autorisée : {th.min_allowed} à {th.max_allowed} {th.unit}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      step="0.5"
                      disabled={!isAdmin}
                      value={draft}
                      onChange={(e) =>
                        setDraftThresholds((p) => ({ ...p, [th.key]: e.target.value }))
                      }
                      className="w-20 rounded border border-[#DDD7CD] bg-white px-2 py-1 font-mono text-xs disabled:opacity-60"
                    />
                    <span className="text-[11px] text-[#5A5855]">{th.unit}</span>
                    {isAdmin && (
                      <button
                        onClick={() => {
                          const num = Number(draft);
                          if (!Number.isNaN(num) && num >= th.min_allowed && num <= th.max_allowed) {
                            onUpdateThreshold(th.key, num);
                          }
                        }}
                        className="rounded bg-[#20424C] px-2 py-1 text-[11px] font-semibold text-white cursor-pointer"
                      >
                        OK
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="lg:col-span-6 rounded-md border border-[#DDD7CD] bg-white p-4 shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-bold text-[#20424C] flex items-center gap-2">
              <FileText className="h-4 w-4 text-[#B3392B]" />
              Journal d’activité protégé
            </h2>
            <span className="inline-flex items-center gap-1 rounded bg-[#EAF0E5] px-2 py-0.5 text-[10px] font-semibold text-[#5E7250]">
              <Shield className="h-3 w-3" />
              Historique infalsifiable
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#DDD7CD] text-[11px] text-[#5A5855]">
                  <th className="py-1.5 pr-2">Événement</th>
                  <th className="py-1.5 pr-2">Profil</th>
                  <th className="py-1.5">Heure</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8E3DA]">
                {auditLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-[#FAF8F4]">
                    <td className="py-2 pr-2">
                      <div className="font-semibold text-[#26282A]">
                        {log.action.replaceAll('_', ' ')}
                      </div>
                      <div className="text-[11px] text-[#8F887F] truncate max-w-[200px]">
                        Réf. {log.entity_id}
                      </div>
                    </td>
                    <td className="py-2 pr-2 text-[11px] text-[#20424C] font-medium">
                      {ROLE_LABELS[log.actor_role as UserRole] ?? log.actor_role}
                    </td>
                    <td className="py-2 font-mono text-[10px] text-[#5A5855] whitespace-nowrap">
                      {formatUtcTime(log.created_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
};
