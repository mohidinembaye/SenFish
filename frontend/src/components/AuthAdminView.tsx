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

type AdminSection = 'flotte' | 'balises' | 'seuils' | 'historique';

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
  const [adminSection, setAdminSection] = useState<AdminSection>('flotte');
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

  // Balises
  const [devId, setDevId] = useState('');
  const [devType, setDevType] = useState<IotDevice['device_type']>('GPS_AIS');
  const [devLabel, setDevLabel] = useState('');
  const [devVessel, setDevVessel] = useState(vessels[0]?.id || '');
  const [oneTimeSecret, setOneTimeSecret] = useState<{ deviceId: string; secret: string } | null>(
    null,
  );
  const [copied, setCopied] = useState(false);

  // Seuils
  const [draftThresholds, setDraftThresholds] = useState<Record<string, string>>({});

  const isConnected = user.role !== 'VISITEUR';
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
    const finalId = (
      devId.trim() || `BALISE-SN-${Math.floor(100 + Math.random() * 899)}`
    ).toUpperCase();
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

  /* Écran Connexion / Inscription façon Airbnb Luxe */
  if (!isConnected) {
    return (
      <div className="mx-auto max-w-5xl py-2 sm:py-6 animate-fade-up">
        <section className="grid grid-cols-1 lg:grid-cols-12 overflow-hidden rounded-3xl border border-[#DDD7CD] bg-white shadow-sm">
          {/* Colonne gauche : photo gaal.webp plein cadre lumineux + vague douce */}
          <div className="relative lg:col-span-6 min-h-[340px] lg:min-h-[540px] flex flex-col justify-between overflow-hidden bg-[#E6EEF1]">
            <img
              src="/images/gaal.webp"
              alt="Pirogue sénégalaise traditionnelle gaal peinte sur la plage"
              className="absolute inset-0 h-full w-full object-cover object-center"
            />
            <CompassRose className="absolute right-5 top-5 h-24 w-24 text-white/65 drop-shadow-xs pointer-events-none" />

            <div className="relative m-6 rounded-2xl border border-white/80 bg-white/90 backdrop-blur-md p-5 shadow-sm max-w-sm space-y-2">
              <span className="inline-flex rounded-full bg-[#F7ECE4] border border-[#DFC4B0] px-3 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-[#A65E32]">
                Patrimoine Maritime du Sénégal
              </span>
              <h1 className="font-display text-2xl sm:text-3xl font-bold leading-tight text-[#20424C]">
                Protéger la pêche artisanale, sécuriser la mer.
              </h1>
              <p className="text-xs sm:text-sm text-[#5A5855] leading-relaxed">
                Suivi des pirogues <em>gaal</em>, alertes en mer, traçabilité par QR code et cours
                des marchés côtiers.
              </p>
            </div>

            <div className="relative inset-x-0 bottom-0">
              <OceanWaveScene variant="panel" showPirogue bottomColor="#FFFFFF" height={72} />
            </div>
          </div>

          {/* Colonne droite : formulaire épuré avec boutons pilules */}
          <div className="lg:col-span-6 flex flex-col justify-center p-7 sm:p-10 space-y-6 bg-white">
            <div className="space-y-2">
              <h2 className="font-display text-2xl font-bold text-[#20424C]">
                {authTab === 'login' ? 'Bienvenue sur SenFish' : 'Rejoindre la communauté'}
              </h2>
              <p className="text-sm text-[#5A5855]">
                {authTab === 'login'
                  ? 'Connectez-vous pour accéder à votre espace maritime.'
                  : 'Créez votre compte pêcheur en quelques instants.'}
              </p>
            </div>

            <div className="inline-flex w-fit rounded-full border border-[#DDD7CD] bg-[#F2EFE9] p-1 text-xs font-semibold">
              <button
                onClick={() => setAuthTab('login')}
                className={`rounded-full px-5 py-2 transition cursor-pointer ${
                  authTab === 'login'
                    ? 'bg-white text-[#20424C] shadow-xs'
                    : 'text-[#5A5855] hover:text-[#20424C]'
                }`}
              >
                Connexion
              </button>
              <button
                onClick={() => setAuthTab('register')}
                className={`rounded-full px-5 py-2 transition cursor-pointer ${
                  authTab === 'register'
                    ? 'bg-white text-[#20424C] shadow-xs'
                    : 'text-[#5A5855] hover:text-[#20424C]'
                }`}
              >
                Inscription
              </button>
            </div>

            {authTab === 'login' ? (
              <form onSubmit={(e) => void handleLogin(e)} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-[#5A5855] mb-1.5">
                    Adresse email
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full rounded-xl border border-[#DDD7CD] bg-[#FAF8F4] px-4 py-3 text-sm text-[#26282A] focus:border-[#2F5E6B] focus:bg-white focus:outline-none transition"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#5A5855] mb-1.5">
                    Mot de passe
                  </label>
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full rounded-xl border border-[#DDD7CD] bg-[#FAF8F4] px-4 py-3 text-sm text-[#26282A] focus:border-[#2F5E6B] focus:bg-white focus:outline-none transition"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#20424C] px-6 py-3 text-sm font-semibold text-white shadow-xs transition hover:bg-[#2F5E6B] cursor-pointer"
                >
                  <Lock className="h-4 w-4" />
                  Se connecter
                </button>
              </form>
            ) : (
              <form onSubmit={(e) => void handleRegister(e)} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-[#5A5855] mb-1.5">
                    Nom complet
                  </label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Ex: Moussa Fall"
                    className="w-full rounded-xl border border-[#DDD7CD] bg-[#FAF8F4] px-4 py-3 text-sm text-[#26282A] focus:border-[#2F5E6B] focus:bg-white focus:outline-none transition"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#5A5855] mb-1.5">
                    Adresse email
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full rounded-xl border border-[#DDD7CD] bg-[#FAF8F4] px-4 py-3 text-sm text-[#26282A] focus:border-[#2F5E6B] focus:bg-white focus:outline-none transition"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#5A5855] mb-1.5">
                      Téléphone
                    </label>
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+221 77..."
                      className="w-full rounded-xl border border-[#DDD7CD] bg-[#FAF8F4] px-4 py-3 text-sm text-[#26282A] focus:border-[#2F5E6B] focus:bg-white focus:outline-none transition"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#5A5855] mb-1.5">
                      Mot de passe (8+ car.)
                    </label>
                    <input
                      type="password"
                      required
                      minLength={8}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full rounded-xl border border-[#DDD7CD] bg-[#FAF8F4] px-4 py-3 text-sm text-[#26282A] focus:border-[#2F5E6B] focus:bg-white focus:outline-none transition"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#5E7250] px-6 py-3 text-sm font-semibold text-white shadow-xs transition hover:bg-[#47593B] cursor-pointer"
                >
                  <UserPlus className="h-4 w-4" />
                  Créer mon compte pêcheur
                </button>
              </form>
            )}

            {authFeedback && (
              <div className="rounded-xl border border-[#C8D6BC] bg-[#EAF0E5] px-4 py-3 text-xs text-[#47593B]">
                {authFeedback}
              </div>
            )}

            {/* Accès démo discret */}
            <div className="border-t border-[#E8E3DA] pt-5 space-y-2.5">
              <div className="text-[11px] font-medium text-[#5A5855]">
                Accès rapide de démonstration :
              </div>
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    'ADMIN',
                    'AUTORITE_MARITIME',
                    'INSPECTEUR_HALIEUTIQUE',
                    'PECHEUR',
                  ] as UserRole[]
                ).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => onQuickSwitchRole(r)}
                    className="rounded-full border border-[#DDD7CD] bg-[#FAF8F4] px-3 py-1.5 text-[11px] font-semibold text-[#5A5855] transition hover:border-[#2F5E6B] hover:bg-white hover:text-[#20424C] cursor-pointer"
                  >
                    {ROLE_LABELS[r]}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>
      </div>
    );
  }

  /* Espace connecté : en-tête épuré + barre d'onglets pilules */
  const adminTabs: { id: AdminSection; label: string; icon: React.ReactNode; count?: number }[] = [
    { id: 'flotte', label: 'Flotte', icon: <Ship className="h-4 w-4" />, count: vessels.length },
    {
      id: 'balises',
      label: 'Balises',
      icon: <Cpu className="h-4 w-4" />,
      count: iotDevices.length,
    },
    { id: 'seuils', label: 'Seuils', icon: <SlidersHorizontal className="h-4 w-4" /> },
    {
      id: 'historique',
      label: 'Historique',
      icon: <FileText className="h-4 w-4" />,
      count: auditLogs.length,
    },
  ];

  return (
    <div className="mx-auto max-w-5xl space-y-8 animate-fade-up pb-8">
      {/* Carte de profil connectée + changement de rôle discret */}
      <section className="overflow-hidden rounded-3xl border border-[#DDD7CD] bg-white shadow-sm">
        <div className="p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-5">
          <div className="space-y-1.5">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EAF0E5] px-3 py-1 text-[11px] font-semibold text-[#5E7250]">
              <Shield className="h-3.5 w-3.5" />
              {ROLE_LABELS[user.role]}
            </span>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#20424C]">
              Bonjour, {user.full_name}
            </h1>
            <p className="text-sm text-[#5A5855]">{user.email}</p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  'ADMIN',
                  'AUTORITE_MARITIME',
                  'INSPECTEUR_HALIEUTIQUE',
                  'PECHEUR',
                ] as UserRole[]
              ).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => onQuickSwitchRole(r)}
                  className={`rounded-full border px-3 py-1.5 text-[11px] font-semibold transition cursor-pointer ${
                    user.role === r
                      ? 'border-[#20424C] bg-[#20424C] text-white'
                      : 'border-[#DDD7CD] bg-[#FAF8F4] text-[#5A5855] hover:bg-[#F2EFE9]'
                  }`}
                >
                  {ROLE_LABELS[r]}
                </button>
              ))}
            </div>
            <button
              onClick={onLogout}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#E3BEB8] bg-[#FAEAE7]/60 px-4 py-1.5 text-xs font-semibold text-[#B3392B] transition hover:bg-[#FAEAE7] cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
              Déconnexion
            </button>
          </div>
        </div>
        <GaalRibbon height={3} />
      </section>

      {authFeedback && (
        <div className="rounded-2xl border border-[#C8D6BC] bg-[#EAF0E5] px-5 py-3 text-xs font-medium text-[#47593B]">
          {authFeedback}
        </div>
      )}

      {/* Barre d'onglets pilules propres */}
      <div className="flex justify-center">
        <div className="inline-flex flex-wrap items-center justify-center gap-1 rounded-full border border-[#DDD7CD] bg-[#F2EFE9] p-1.5">
          {adminTabs.map((tab) => {
            const active = adminSection === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setAdminSection(tab.id)}
                className={`inline-flex items-center gap-2 rounded-full px-5 py-2 text-xs sm:text-sm font-semibold transition cursor-pointer ${
                  active
                    ? 'bg-white text-[#20424C] shadow-xs'
                    : 'text-[#5A5855] hover:text-[#20424C]'
                }`}
              >
                {tab.icon}
                {tab.label}
                {typeof tab.count === 'number' && (
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      active ? 'bg-[#E6EEF1] text-[#20424C]' : 'bg-[#E8E3DA] text-[#5A5855]'
                    }`}
                  >
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Onglet 1 : Flotte */}
      {adminSection === 'flotte' && (
        <section className="rounded-3xl border border-[#DDD7CD] bg-white p-6 sm:p-8 shadow-xs space-y-6 animate-fade-up">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="font-display text-2xl font-bold text-[#20424C]">
                Flotte enregistrée
              </h2>
              <p className="mt-1 text-sm text-[#5A5855]">
                Pirogues artisanales et chalutiers suivis sur le littoral sénégalais.
              </p>
            </div>
            <span className="rounded-full bg-[#E6EEF1] px-3.5 py-1 text-xs font-semibold text-[#20424C]">
              {vessels.length} embarcation{vessels.length > 1 ? 's' : ''}
            </span>
          </div>

          <div className="divide-y divide-[#E8E3DA] rounded-2xl border border-[#E8E3DA] bg-[#FAF8F4]/50 overflow-hidden">
            {vessels.map((v) => (
              <div
                key={v.id}
                className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 hover:bg-white transition"
              >
                <div>
                  <div className="font-display text-base font-bold text-[#20424C]">{v.name}</div>
                  <div className="mt-0.5 text-xs text-[#5A5855]">
                    Immatriculation <span className="font-semibold">{v.registration_number}</span>
                    <span className="mx-2 text-[#DDD7CD]">·</span>
                    Port d&apos;attache : {v.home_port_code}
                  </div>
                </div>
                <span className="rounded-full border border-[#BCCCD2] bg-[#E6EEF1] px-3.5 py-1 text-xs font-semibold text-[#20424C]">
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
              className="rounded-2xl border border-[#E8E3DA] bg-[#FAF8F4] p-5 space-y-4"
            >
              <div className="font-display text-base font-bold text-[#20424C]">
                Ajouter une embarcation
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <input
                  type="text"
                  value={vName}
                  onChange={(e) => setVName(e.target.value)}
                  placeholder="Nom de l’embarcation"
                  className="rounded-xl border border-[#DDD7CD] bg-white px-3.5 py-2.5 text-sm focus:border-[#2F5E6B] focus:outline-none"
                />
                <input
                  type="text"
                  value={vReg}
                  onChange={(e) => setVReg(e.target.value)}
                  placeholder="Immatriculation (SN-...)"
                  className="rounded-xl border border-[#DDD7CD] bg-white px-3.5 py-2.5 text-sm focus:border-[#2F5E6B] focus:outline-none"
                />
                <select
                  value={isAdmin ? vType : 'PIROGUE'}
                  disabled={!isAdmin}
                  onChange={(e) => setVType(e.target.value as VesselType)}
                  className="rounded-xl border border-[#DDD7CD] bg-white px-3.5 py-2.5 text-sm focus:border-[#2F5E6B] focus:outline-none"
                >
                  <option value="PIROGUE">Pirogue</option>
                  {isAdmin && <option value="CHALUTIER">Chalutier</option>}
                </select>
                <select
                  value={vPort}
                  onChange={(e) => setVPort(e.target.value)}
                  className="rounded-xl border border-[#DDD7CD] bg-white px-3.5 py-2.5 text-sm focus:border-[#2F5E6B] focus:outline-none"
                >
                  {landingSites.map((s) => (
                    <option key={s.code} value={s.code}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-2 rounded-full bg-[#2F5E6B] px-6 py-2.5 text-xs font-semibold text-white transition hover:bg-[#20424C] cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                Enregistrer l’embarcation
              </button>
            </form>
          )}
        </section>
      )}

      {/* Onglet 2 : Balises */}
      {adminSection === 'balises' && (
        <section className="rounded-3xl border border-[#DDD7CD] bg-white p-6 sm:p-8 shadow-xs space-y-6 animate-fade-up">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="font-display text-2xl font-bold text-[#20424C]">
                Balises embarquées
              </h2>
              <p className="mt-1 text-sm text-[#5A5855]">
                Équipements de suivi, sondes de fraîcheur et balises de détresse en service.
              </p>
            </div>
            <span className="rounded-full bg-[#EAF0E5] px-3.5 py-1 text-xs font-semibold text-[#5E7250]">
              Signal vérifié
            </span>
          </div>

          {oneTimeSecret && (
            <div className="rounded-2xl border border-[#DFC4B0] bg-[#F7ECE4] p-5 space-y-3">
              <div className="flex items-center gap-2 text-sm font-bold text-[#A65E32]">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                Code d’activation unique — {oneTimeSecret.deviceId}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <code className="flex-1 min-w-[200px] truncate rounded-xl bg-white px-3.5 py-2 text-xs text-[#26282A] border border-[#DFC4B0]">
                  {oneTimeSecret.secret}
                </code>
                <button
                  onClick={() => void handleCopySecret()}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#A65E32] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
                >
                  {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied ? 'Copié' : 'Copier'}
                </button>
              </div>
              <button
                onClick={() => setOneTimeSecret(null)}
                className="text-xs underline text-[#A65E32] cursor-pointer"
              >
                J’ai bien noté ce code — masquer maintenant
              </button>
            </div>
          )}

          <div className="divide-y divide-[#E8E3DA] rounded-2xl border border-[#E8E3DA] bg-[#FAF8F4]/50 overflow-hidden">
            {iotDevices.map((d) => (
              <div
                key={d.id}
                className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 hover:bg-white transition"
              >
                <div className="min-w-0">
                  <div className="font-semibold text-sm text-[#20424C]">{d.device_id}</div>
                  <div className="mt-0.5 text-xs text-[#5A5855]">
                    {DEVICE_TYPE_LABELS[d.device_type]}
                    <span className="mx-2 text-[#DDD7CD]">·</span>
                    {d.vessel_name}
                  </div>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-semibold ${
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
                      className="text-xs font-semibold text-[#B3392B] hover:underline cursor-pointer"
                    >
                      Révoquer
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          {canManageFleet && (
            <form
              onSubmit={handleProvision}
              className="rounded-2xl border border-[#E8E3DA] bg-[#FAF8F4] p-5 space-y-4"
            >
              <div className="font-display text-base font-bold text-[#20424C]">
                Associer une nouvelle balise
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <input
                  type="text"
                  value={devId}
                  onChange={(e) => setDevId(e.target.value)}
                  placeholder="Identifiant (optionnel)"
                  className="rounded-xl border border-[#DDD7CD] bg-white px-3.5 py-2.5 text-sm focus:border-[#2F5E6B] focus:outline-none"
                />
                <select
                  value={devType}
                  onChange={(e) => setDevType(e.target.value as IotDevice['device_type'])}
                  className="rounded-xl border border-[#DDD7CD] bg-white px-3.5 py-2.5 text-sm focus:border-[#2F5E6B] focus:outline-none"
                >
                  <option value="GPS_AIS">Suivi GPS</option>
                  <option value="COLD_CHAIN_PROBE">Sonde de fraîcheur</option>
                  <option value="SOS_BEACON">Balise de détresse</option>
                </select>
                <select
                  value={devVessel}
                  onChange={(e) => setDevVessel(e.target.value)}
                  className="rounded-xl border border-[#DDD7CD] bg-white px-3.5 py-2.5 text-sm focus:border-[#2F5E6B] focus:outline-none"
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
                  placeholder="Libellé de la balise"
                  className="rounded-xl border border-[#DDD7CD] bg-white px-3.5 py-2.5 text-sm focus:border-[#2F5E6B] focus:outline-none"
                />
              </div>
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-2 rounded-full bg-[#5E7250] px-6 py-2.5 text-xs font-semibold text-white transition hover:bg-[#47593B] cursor-pointer"
              >
                <KeyRound className="h-4 w-4" />
                Enregistrer &amp; générer un code d’activation
              </button>
            </form>
          )}
        </section>
      )}

      {/* Onglet 3 : Seuils */}
      {adminSection === 'seuils' && (
        <section className="rounded-3xl border border-[#DDD7CD] bg-white p-6 sm:p-8 shadow-xs space-y-6 animate-fade-up">
          <div>
            <h2 className="font-display text-2xl font-bold text-[#20424C]">
              Paramètres de vigilance
            </h2>
            <p className="mt-1 text-sm text-[#5A5855]">
              Ajustez les seuils utilisés pour déclencher les alertes de fraîcheur et de sécurité.
            </p>
          </div>

          <div className="space-y-3">
            {thresholds.map((th) => {
              const draft = draftThresholds[th.key] ?? String(th.value_numeric);
              return (
                <div
                  key={th.key}
                  className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#E8E3DA] bg-[#FAF8F4] px-5 py-4"
                >
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="font-semibold text-sm text-[#20424C]">{th.description}</div>
                    <div className="text-xs text-[#5A5855]">
                      Plage autorisée : {th.min_allowed} à {th.max_allowed} {th.unit}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      step="0.5"
                      disabled={!isAdmin}
                      value={draft}
                      onChange={(e) =>
                        setDraftThresholds((p) => ({ ...p, [th.key]: e.target.value }))
                      }
                      className="w-24 rounded-xl border border-[#DDD7CD] bg-white px-3 py-2 text-sm font-semibold text-[#20424C] tabular-nums disabled:opacity-60"
                    />
                    <span className="text-xs font-medium text-[#5A5855] w-10">{th.unit}</span>
                    {isAdmin && (
                      <button
                        onClick={() => {
                          const num = Number(draft);
                          if (!Number.isNaN(num) && num >= th.min_allowed && num <= th.max_allowed) {
                            onUpdateThreshold(th.key, num);
                          }
                        }}
                        className="rounded-full bg-[#20424C] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#2F5E6B] cursor-pointer"
                      >
                        Appliquer
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Onglet 4 : Historique */}
      {adminSection === 'historique' && (
        <section className="rounded-3xl border border-[#DDD7CD] bg-white p-6 sm:p-8 shadow-xs space-y-6 animate-fade-up">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="font-display text-2xl font-bold text-[#20424C]">
                Historique des actions
              </h2>
              <p className="mt-1 text-sm text-[#5A5855]">
                Suivi chronologique protégé des opérations importantes.
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EAF0E5] px-3.5 py-1 text-xs font-semibold text-[#5E7250]">
              <Shield className="h-3.5 w-3.5" />
              Journal protégé
            </span>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-[#E8E3DA]">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[#E8E3DA] bg-[#FAF8F4] text-xs font-semibold text-[#5A5855]">
                  <th className="py-3.5 px-5">Événement</th>
                  <th className="py-3.5 px-5">Profil</th>
                  <th className="py-3.5 px-5 text-right">Date &amp; heure</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8E3DA]">
                {auditLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-[#FAF8F4]/70 transition">
                    <td className="py-3.5 px-5">
                      <div className="font-semibold text-[#20424C]">
                        {log.action.replaceAll('_', ' ')}
                      </div>
                      <div className="text-xs text-[#5A5855] truncate max-w-[260px]">
                        Réf. {log.entity_id}
                      </div>
                    </td>
                    <td className="py-3.5 px-5 text-xs font-semibold text-[#2F5E6B]">
                      {ROLE_LABELS[log.actor_role as UserRole] ?? log.actor_role}
                    </td>
                    <td className="py-3.5 px-5 text-right text-xs text-[#5A5855] whitespace-nowrap tabular-nums">
                      {formatUtcTime(log.created_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
};
