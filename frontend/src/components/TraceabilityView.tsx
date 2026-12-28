import React, { useMemo, useState } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  Anchor,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FileCheck2,
  PackagePlus,
  QrCode,
  ShieldCheck,
  Snowflake,
  Store,
  ThermometerSnowflake,
  Truck,
  Upload,
} from 'lucide-react';
import type {
  FishLot,
  LandingSite,
  LotStatus,
  PreservationMode,
  SpeciesInfo,
  UserRole,
  Vessel,
} from '../types/senfish';
import {
  formatUtcTime,
  nextAllowedLotStatus,
  thresholdForMode,
} from '../services/api';
import {
  COLD_CHAIN_LABELS,
  LOT_STATUS_LABELS,
  PRESERVATION_LABELS,
} from '../utils/labels';

interface TraceabilityViewProps {
  role: UserRole;
  lots: FishLot[];
  vessels: Vessel[];
  species: SpeciesInfo[];
  landingSites: LandingSite[];
  onCreateLot: (payload: {
    vessel_id: string;
    species_code: string;
    weight_kg: number;
    preservation_mode: PreservationMode;
    landing_site_code: string;
    capture_zone_label: string;
  }) => void;
  onAdvanceLot: (lotCode: string, toStatus: LotStatus, location: string, note: string) => void;
  onAddColdReading: (lotCode: string, tempC: number, location: string) => void;
  onOpenPublicQr: (lotCode: string) => void;
}

const ORDERED_STEPS: LotStatus[] = [
  'CAPTURE',
  'DEBARQUE',
  'EN_TRANSPORT',
  'EN_CHAMBRE_FROIDE',
  'EN_VENTE',
];

const STEP_LABELS: Record<LotStatus, string> = {
  CAPTURE: 'Capture',
  DEBARQUE: 'Débarqué',
  EN_TRANSPORT: 'Transport',
  EN_CHAMBRE_FROIDE: 'Chambre froide',
  EN_VENTE: 'En vente',
  NON_CONFORME: 'Non conforme',
};

const STEP_ICONS: Record<LotStatus, React.ReactNode> = {
  CAPTURE: <Anchor className="h-4 w-4" />,
  DEBARQUE: <CheckCircle2 className="h-4 w-4" />,
  EN_TRANSPORT: <Truck className="h-4 w-4" />,
  EN_CHAMBRE_FROIDE: <Snowflake className="h-4 w-4" />,
  EN_VENTE: <Store className="h-4 w-4" />,
  NON_CONFORME: <AlertTriangle className="h-4 w-4" />,
};

export const TraceabilityView: React.FC<TraceabilityViewProps> = ({
  role,
  lots,
  vessels,
  species,
  landingSites,
  onCreateLot,
  onAdvanceLot,
  onAddColdReading,
  onOpenPublicQr,
}) => {
  const [selectedCode, setSelectedCode] = useState(lots[0]?.lot_code || 'SNF-20261226-A4F9');
  const selectedLot = lots.find((l) => l.lot_code === selectedCode) ?? lots[0];

  const [newSpecies, setNewSpecies] = useState('THIOF');
  const [newWeight, setNewWeight] = useState('120');
  const [newMode, setNewMode] = useState<PreservationMode>('FRAIS');
  const [newSite, setNewSite] = useState('KAYAR');
  const [newVessel, setNewVessel] = useState(vessels[0]?.id || 'vsl-01');
  const [newZone, setNewZone] = useState('Large de Kayar (hors zone protégée)');
  const [uploadMsg, setUploadMsg] = useState<string | null>(null);

  const [tempInput, setTempInput] = useState('2.4');
  const [tempLoc, setTempLoc] = useState('Chambre B2 Soumbédioune');

  const [openDrawer, setOpenDrawer] = useState<'NONE' | 'CAPTURE' | 'READING'>('NONE');
  const [showFullHistory, setShowFullHistory] = useState(false);

  const canInspect = role === 'INSPECTEUR_HALIEUTIQUE' || role === 'ADMIN';
  const canDeclare = role === 'PECHEUR' || role === 'ADMIN';

  const threshold = selectedLot ? thresholdForMode(selectedLot.preservation_mode) : 4.0;
  const chartData = useMemo(() => {
    if (!selectedLot) return [];
    return selectedLot.cold_chain_readings.map((r) => ({
      time: new Date(r.recorded_at).toLocaleTimeString('fr-FR', {
        hour: '2-digit',
        minute: '2-digit',
      }),
      temp: r.temperature_c,
      threshold: r.threshold_c,
      breach: r.is_breach,
      location: r.location_label,
    }));
  }, [selectedLot]);

  const handleFileCheck = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const allowed = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
    if (!allowed.includes(file.type)) {
      setUploadMsg('Formats acceptés : JPG, PNG, WebP ou PDF (maximum 5 Mo).');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setUploadMsg('Ce fichier dépasse la taille maximale autorisée (5 Mo).');
      return;
    }
    setUploadMsg(
      `Pièce jointe prête : ${file.name} (${(file.size / 1024).toFixed(0)} Ko).`,
    );
  };

  if (!selectedLot) return null;

  const nextStatus = nextAllowedLotStatus(selectedLot.current_status);
  const currentStepIdx = ORDERED_STEPS.indexOf(selectedLot.current_status);
  const lastReading =
    selectedLot.cold_chain_readings[selectedLot.cold_chain_readings.length - 1];
  const progressPct =
    currentStepIdx <= 0 ? 0 : (currentStepIdx / (ORDERED_STEPS.length - 1)) * 100;

  return (
    <div className="space-y-8 animate-fade-up">
      {/* En-tête éditorial split lumineux avec photo HD GALLPERS.jpg */}
      <section className="overflow-hidden rounded-3xl border border-[#DDD7CD] bg-white shadow-xs">
        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-7 flex flex-col justify-center gap-5 p-6 sm:p-8 lg:p-10">
            <span className="inline-flex w-fit items-center gap-2 rounded-full border border-[#5E7250]/25 bg-[#5E7250]/10 px-3.5 py-1 text-[11px] font-semibold tracking-wide text-[#5E7250]">
              De la pirogue à l&apos;étal
            </span>
            <h1 className="font-display text-3xl sm:text-4xl font-semibold leading-[1.15] text-[#20424C]">
              Traçabilité &amp; fraîcheur
            </h1>
            <p className="text-sm sm:text-[15px] text-[#5A5855] leading-relaxed max-w-xl">
              Chaque étape de la pêche jusqu&apos;au marché est conservée dans un parcours clair et vérifiable, pour valoriser le travail des pêcheurs et rassurer les familles.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <span className="inline-flex items-center gap-2 rounded-full border border-[#E8E3DA] bg-[#FAF8F4] px-4 py-1.5 text-xs font-medium text-[#20424C]">
                <FileCheck2 className="h-3.5 w-3.5 text-[#5E7250]" />
                {lots.length} lot{lots.length > 1 ? 's' : ''} suivi{lots.length > 1 ? 's' : ''}
              </span>
              <span className="inline-flex items-center gap-2 rounded-full border border-[#E8E3DA] bg-[#FAF8F4] px-4 py-1.5 text-xs font-medium text-[#20424C]">
                <QrCode className="h-3.5 w-3.5 text-[#2F5E6B]" />
                Passeport fraîcheur public
              </span>
            </div>
          </div>

          <div className="lg:col-span-5 h-60 lg:h-auto lg:min-h-[260px] overflow-hidden bg-[#F2EFE9]">
            <img
              src="/images/GALLPERS.jpg"
              alt="Vue aérienne de pirogue sénégalaise chargée de poissons frais"
              className="h-full w-full object-cover object-center"
            />
          </div>
        </div>
      </section>

      {/* Sélecteur de lot en cartes-pilules propres */}
      <section aria-label="Sélection du lot" className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[#5A5855]">
            Choisir un lot
          </h2>
          <span className="text-xs text-[#5A5855] tabular-nums">{lots.length} disponibles</span>
        </div>
        <div className="flex flex-wrap gap-3">
          {lots.map((lot) => {
            const isSelected = lot.lot_code === selectedLot.lot_code;
            const isBreached = lot.cold_chain_status === 'BREACHED';
            return (
              <button
                key={lot.lot_code}
                type="button"
                onClick={() => setSelectedCode(lot.lot_code)}
                className={`group flex items-center gap-3 rounded-2xl border px-4 py-3 text-left transition cursor-pointer ${
                  isSelected
                    ? 'border-[#20424C] bg-[#20424C] text-[#FAF8F4] shadow-sm'
                    : 'border-[#DDD7CD] bg-white text-[#26282A] hover:border-[#4D818A] hover:bg-[#FAF8F4]'
                }`}
              >
                <span
                  className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                    isBreached ? 'bg-[#B3392B]' : 'bg-[#5E7250]'
                  } ${isSelected ? 'ring-2 ring-white/40' : ''}`}
                  title={isBreached ? 'Rupture détectée' : 'Fraîcheur conforme'}
                />
                <div className="min-w-0">
                  <div className="text-xs font-semibold tracking-wide tabular-nums">
                    {lot.lot_code}
                  </div>
                  <div
                    className={`text-[11px] mt-0.5 ${
                      isSelected ? 'text-[#FAF8F4]/80' : 'text-[#5A5855]'
                    }`}
                  >
                    {lot.species_name} · {lot.weight_kg} kg
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Carte principale du lot + grande frise horizontale épurée des 5 étapes */}
      <section className="rounded-3xl border border-[#DDD7CD] bg-white p-6 sm:p-8 shadow-xs space-y-8">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-[#F2EFE9] border border-[#DDD7CD] px-3 py-1 text-xs font-semibold text-[#20424C] tabular-nums">
                {selectedLot.lot_code}
              </span>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${
                  selectedLot.cold_chain_status === 'CONFORME'
                    ? 'border-[#5E7250]/25 bg-[#5E7250]/10 text-[#5E7250]'
                    : 'border-[#B3392B]/25 bg-[#B3392B]/10 text-[#B3392B]'
                }`}
              >
                {selectedLot.cold_chain_status === 'CONFORME' ? (
                  <ShieldCheck className="h-3.5 w-3.5" />
                ) : (
                  <AlertTriangle className="h-3.5 w-3.5" />
                )}
                {COLD_CHAIN_LABELS[selectedLot.cold_chain_status] ?? selectedLot.cold_chain_status}
              </span>
              <span className="rounded-full border border-[#A65E32]/25 bg-[#A65E32]/10 px-3 py-1 text-xs font-semibold text-[#A65E32]">
                {PRESERVATION_LABELS[selectedLot.preservation_mode]} · max{' '}
                {threshold > 0 ? `+${threshold}` : threshold} °C
              </span>
            </div>

            <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#20424C]">
              {selectedLot.species_name}{' '}
              <span className="font-normal text-[#5A5855]">— {selectedLot.weight_kg} kg</span>
            </h2>
            <p className="text-sm text-[#5A5855]">
              {selectedLot.vessel_name} · {selectedLot.capture_zone_label} ·{' '}
              <span className="tabular-nums">
                {selectedLot.capture_lat.toFixed(3)}°N, {selectedLot.capture_lon.toFixed(3)}°
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => onOpenPublicQr(selectedLot.lot_code)}
              className="inline-flex items-center gap-2 rounded-full bg-[#20424C] px-5 py-2.5 text-xs font-semibold text-[#FAF8F4] transition hover:bg-[#2F5E6B] cursor-pointer"
            >
              <QrCode className="h-4 w-4" />
              Voir le passeport QR
            </button>
            {nextStatus && canInspect && (
              <button
                type="button"
                onClick={() =>
                  onAdvanceLot(
                    selectedLot.lot_code,
                    nextStatus,
                    selectedLot.landing_site_code,
                    `Transition validée vers ${STEP_LABELS[nextStatus]}`,
                  )
                }
                className="inline-flex items-center gap-2 rounded-full bg-[#5E7250] px-5 py-2.5 text-xs font-semibold text-white transition hover:bg-[#4C5D40] cursor-pointer"
              >
                <CheckCircle2 className="h-4 w-4" />
                Passer à « {STEP_LABELS[nextStatus]} »
              </button>
            )}
          </div>
        </div>

        {/* Grande frise horizontale épurée des 5 étapes */}
        <div className="border-t border-[#E8E3DA] pt-7">
          <div className="relative hidden sm:block">
            {/* Ligne de fond */}
            <div className="absolute left-[10%] right-[10%] top-5 h-0.5 bg-[#E8E3DA]" />
            {/* Ligne de progression */}
            <div
              className="absolute left-[10%] top-5 h-0.5 bg-[#5E7250] transition-all duration-500"
              style={{ width: `${progressPct * 0.8}%` }}
            />

            <ol className="relative grid grid-cols-5 gap-2">
              {ORDERED_STEPS.map((step, idx) => {
                const done = idx < currentStepIdx;
                const current = idx === currentStepIdx;
                return (
                  <li key={step} className="flex flex-col items-center text-center gap-3">
                    <div
                      className={`relative z-10 flex h-10 w-10 items-center justify-center rounded-full border-2 transition ${
                        current
                          ? 'border-[#20424C] bg-[#20424C] text-[#FAF8F4] ring-4 ring-[#2F5E6B]/15'
                          : done
                            ? 'border-[#5E7250] bg-[#5E7250] text-white'
                            : 'border-[#DDD7CD] bg-[#FAF8F4] text-[#5A5855]/60'
                      }`}
                    >
                      {STEP_ICONS[step]}
                    </div>
                    <div>
                      <div className="text-[11px] font-medium text-[#5A5855]">
                        Étape {idx + 1}
                      </div>
                      <div
                        className={`font-display text-sm font-semibold mt-0.5 ${
                          current
                            ? 'text-[#20424C]'
                            : done
                              ? 'text-[#5E7250]'
                              : 'text-[#5A5855]/75'
                        }`}
                      >
                        {STEP_LABELS[step]}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ol>
          </div>

          {/* Version mobile compacte de la frise */}
          <ol className="grid grid-cols-2 gap-2.5 sm:hidden">
            {ORDERED_STEPS.map((step, idx) => {
              const done = idx <= currentStepIdx;
              const current = idx === currentStepIdx;
              return (
                <li
                  key={step}
                  className={`flex items-center gap-2.5 rounded-2xl border px-3.5 py-2.5 text-xs ${
                    current
                      ? 'border-[#20424C] bg-[#20424C] text-[#FAF8F4]'
                      : done
                        ? 'border-[#5E7250]/30 bg-[#5E7250]/10 text-[#5E7250]'
                        : 'border-[#E8E3DA] bg-[#FAF8F4] text-[#5A5855]'
                  }`}
                >
                  {STEP_ICONS[step]}
                  <span className="font-semibold">{STEP_LABELS[step]}</span>
                </li>
              );
            })}
          </ol>
        </div>
      </section>

      {/* Grille 2 colonnes équilibrée : Courbe Recharts + Vignette nette GAA.jpg 3:2 */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-stretch">
        {/* Colonne gauche : Courbe de température Recharts */}
        <div className="lg:col-span-7 flex flex-col justify-between rounded-3xl border border-[#DDD7CD] bg-white p-6 sm:p-8 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#2F5E6B]/10 text-[#2F5E6B]">
                <ThermometerSnowflake className="h-5 w-5" />
              </div>
              <div>
                <h3 className="font-display text-xl font-semibold text-[#20424C]">
                  Suivi de la chaîne du froid
                </h3>
                <p className="text-xs text-[#5A5855]">
                  Températures relevées comparées au seuil de fraîcheur
                </p>
              </div>
            </div>
            <span className="rounded-full border border-[#B3392B]/25 bg-[#B3392B]/8 px-3 py-1 text-xs font-semibold text-[#B3392B] tabular-nums">
              Seuil max {threshold > 0 ? `+${threshold}` : threshold} °C
            </span>
          </div>

          <div className="h-[300px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData} margin={{ top: 12, right: 18, left: 0, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E8E3DA" vertical={false} />
                <XAxis
                  dataKey="time"
                  tick={{ fontSize: 12, fill: '#5A5855' }}
                  axisLine={{ stroke: '#DDD7CD' }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 12, fill: '#5A5855' }}
                  unit="°C"
                  axisLine={false}
                  tickLine={false}
                  domain={selectedLot.preservation_mode === 'FRAIS' ? [0, 8] : [-24, -10]}
                />
                <Tooltip
                  contentStyle={{
                    borderRadius: 16,
                    border: '1px solid #DDD7CD',
                    backgroundColor: '#FAF8F4',
                    fontSize: 12,
                    color: '#26282A',
                    boxShadow: '0 8px 24px rgba(32,66,76,0.08)',
                  }}
                />
                <ReferenceLine
                  y={threshold}
                  stroke="#B3392B"
                  strokeDasharray="6 4"
                  label={{
                    value: `Seuil ${threshold > 0 ? `+${threshold}` : threshold}°C`,
                    position: 'insideTopRight',
                    fill: '#B3392B',
                    fontSize: 11,
                    fontWeight: 600,
                  }}
                />
                <Line
                  type="monotone"
                  dataKey="temp"
                  name="Température"
                  stroke={selectedLot.cold_chain_status === 'BREACHED' ? '#B3392B' : '#2F5E6B'}
                  strokeWidth={3}
                  dot={{ r: 4.5, strokeWidth: 2, fill: '#FAF8F4' }}
                  activeDot={{ r: 6.5 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Colonne droite : Vignette nette GAA.jpg 3:2 + synthèse fraîcheur & QR */}
        <div className="lg:col-span-5 flex flex-col overflow-hidden rounded-3xl border border-[#DDD7CD] bg-white shadow-xs">
          <div className="aspect-[3/2] w-full overflow-hidden bg-[#F2EFE9]">
            <img
              src="/images/GAA.jpg"
              alt="Poissons frais débarqués sur un quai de pêche sénégalais"
              className="h-full w-full object-cover object-center"
            />
          </div>

          <div className="flex flex-1 flex-col justify-between gap-5 p-6 sm:p-7">
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="font-display text-xl font-semibold text-[#20424C]">
                    Synthèse fraîcheur
                  </h3>
                  <p className="text-xs text-[#5A5855] mt-0.5">
                    Historique vérifié sur {selectedLot.events.length} étape
                    {selectedLot.events.length > 1 ? 's' : ''}
                  </p>
                </div>
                <span
                  className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-semibold ${
                    selectedLot.cold_chain_status === 'CONFORME'
                      ? 'bg-[#5E7250]/12 text-[#5E7250]'
                      : 'bg-[#B3392B]/12 text-[#B3392B]'
                  }`}
                >
                  {selectedLot.cold_chain_status === 'CONFORME' ? 'Qualité optimale' : 'À vérifier'}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-2xl border border-[#E8E3DA] bg-[#FAF8F4] px-4 py-3">
                  <div className="text-[11px] text-[#5A5855]">Dernier relevé</div>
                  <div className="mt-0.5 font-display text-xl font-semibold text-[#20424C] tabular-nums">
                    {lastReading ? `${lastReading.temperature_c.toFixed(1)} °C` : '—'}
                  </div>
                </div>
                <div className="rounded-2xl border border-[#E8E3DA] bg-[#FAF8F4] px-4 py-3">
                  <div className="text-[11px] text-[#5A5855]">Contrôles froid</div>
                  <div className="mt-0.5 font-display text-xl font-semibold text-[#20424C] tabular-nums">
                    {selectedLot.cold_chain_readings.length}
                  </div>
                </div>
              </div>

              {/* Aperçu discret des étapes vérifiées */}
              <div className="border-t border-[#E8E3DA] pt-3">
                <button
                  type="button"
                  onClick={() => setShowFullHistory((v) => !v)}
                  className="flex w-full items-center justify-between text-xs font-semibold text-[#20424C] cursor-pointer hover:text-[#2F5E6B]"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <FileCheck2 className="h-3.5 w-3.5 text-[#5E7250]" />
                    Journal du parcours ({selectedLot.events.length})
                  </span>
                  {showFullHistory ? (
                    <ChevronUp className="h-4 w-4 text-[#5A5855]" />
                  ) : (
                    <ChevronDown className="h-4 w-4 text-[#5A5855]" />
                  )}
                </button>

                {showFullHistory && (
                  <ol className="mt-3 space-y-2.5 border-l-2 border-[#2F5E6B]/25 pl-4 max-h-48 overflow-y-auto">
                    {selectedLot.events.map((evt) => (
                      <li key={evt.id} className="relative text-xs">
                        <span className="absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full bg-[#2F5E6B] ring-4 ring-white" />
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-[#26282A]">
                            {LOT_STATUS_LABELS[evt.to_status]}
                          </span>
                          <span className="text-[11px] text-[#5A5855] tabular-nums">
                            {formatUtcTime(evt.occurred_at)}
                          </span>
                        </div>
                        <div className="text-[11px] text-[#5A5855]">{evt.location_label}</div>
                      </li>
                    ))}
                  </ol>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={() => onOpenPublicQr(selectedLot.lot_code)}
              className="w-full inline-flex items-center justify-center gap-2 rounded-full border border-[#20424C] bg-[#FAF8F4] px-5 py-2.5 text-xs font-semibold text-[#20424C] transition hover:bg-[#20424C] hover:text-[#FAF8F4] cursor-pointer"
            >
              <QrCode className="h-4 w-4" />
              Afficher le passeport QR public
            </button>
          </div>
        </div>
      </section>

      {/* Barre d'actions épurée pour ouvrir les formulaires à la demande */}
      <section className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-3xl border border-[#DDD7CD] bg-[#F2EFE9] p-5 sm:p-6">
          <div>
            <h3 className="font-display text-lg font-semibold text-[#20424C]">
              Mettre à jour la traçabilité
            </h3>
            <p className="text-xs text-[#5A5855] mt-0.5">
              Enregistrez une nouvelle prise au débarquement ou ajoutez un contrôle de température.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setOpenDrawer(openDrawer === 'READING' ? 'NONE' : 'READING')}
              className={`inline-flex items-center gap-2 rounded-full border px-5 py-2.5 text-xs font-semibold transition cursor-pointer ${
                openDrawer === 'READING'
                  ? 'border-[#20424C] bg-[#20424C] text-[#FAF8F4]'
                  : 'border-[#DDD7CD] bg-white text-[#20424C] hover:border-[#2F5E6B]'
              }`}
            >
              <Snowflake className="h-4 w-4" />
              Enregistrer un relevé
            </button>
            <button
              type="button"
              onClick={() => setOpenDrawer(openDrawer === 'CAPTURE' ? 'NONE' : 'CAPTURE')}
              className={`inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-xs font-semibold transition cursor-pointer ${
                openDrawer === 'CAPTURE'
                  ? 'bg-[#4C5D40] text-white'
                  : 'bg-[#5E7250] text-white hover:bg-[#4C5D40]'
              }`}
            >
              <PackagePlus className="h-4 w-4" />
              Déclarer une nouvelle capture
            </button>
          </div>
        </div>

        {/* Panneau dépliable : Enregistrer un relevé de température */}
        {openDrawer === 'READING' && (
          <div className="rounded-3xl border border-[#DDD7CD] bg-white p-6 sm:p-8 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <Snowflake className="h-5 w-5 text-[#2F5E6B]" />
                <h4 className="font-display text-lg font-semibold text-[#20424C]">
                  Nouveau relevé de fraîcheur — {selectedLot.lot_code}
                </h4>
              </div>
              {!canInspect && (
                <span className="rounded-full bg-[#A65E32]/10 px-3 py-1 text-xs font-medium text-[#A65E32]">
                  Réservé aux inspecteurs et administrateurs
                </span>
              )}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                const val = Number(tempInput);
                if (!Number.isNaN(val)) {
                  onAddColdReading(selectedLot.lot_code, val, tempLoc);
                  setOpenDrawer('NONE');
                }
              }}
              className="grid grid-cols-1 gap-4 sm:grid-cols-12 items-end"
            >
              <label className="sm:col-span-3 space-y-1.5">
                <span className="text-xs font-medium text-[#5A5855]">Température (°C)</span>
                <input
                  type="number"
                  step="0.1"
                  value={tempInput}
                  onChange={(e) => setTempInput(e.target.value)}
                  className="w-full rounded-2xl border border-[#DDD7CD] bg-[#FAF8F4] px-4 py-2.5 text-sm text-[#26282A] tabular-nums focus:border-[#2F5E6B] focus:bg-white focus:outline-none"
                  aria-label="Température relevée"
                />
              </label>

              <label className="sm:col-span-6 space-y-1.5">
                <span className="text-xs font-medium text-[#5A5855]">Lieu du contrôle</span>
                <input
                  type="text"
                  value={tempLoc}
                  onChange={(e) => setTempLoc(e.target.value)}
                  placeholder="Ex. Chambre froide Soumbédioune"
                  className="w-full rounded-2xl border border-[#DDD7CD] bg-[#FAF8F4] px-4 py-2.5 text-sm text-[#26282A] focus:border-[#2F5E6B] focus:bg-white focus:outline-none"
                />
              </label>

              <button
                type="submit"
                disabled={!canInspect}
                className="sm:col-span-3 rounded-full bg-[#2F5E6B] px-5 py-2.5 text-xs font-semibold text-white transition hover:bg-[#20424C] disabled:opacity-45 cursor-pointer"
              >
                Ajouter ce relevé
              </button>
            </form>
          </div>
        )}

        {/* Panneau dépliable : Déclarer une nouvelle capture */}
        {openDrawer === 'CAPTURE' && (
          <div className="rounded-3xl border border-[#DDD7CD] bg-white p-6 sm:p-8 shadow-xs space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <PackagePlus className="h-5 w-5 text-[#5E7250]" />
                <div>
                  <h4 className="font-display text-lg font-semibold text-[#20424C]">
                    Déclarer une nouvelle capture
                  </h4>
                  <p className="text-xs text-[#5A5855]">
                    Un code de suivi unique sera automatiquement créé pour ce lot.
                  </p>
                </div>
              </div>
              {!canDeclare && (
                <span className="rounded-full bg-[#A65E32]/10 px-3 py-1 text-xs font-medium text-[#A65E32]">
                  Réservé aux pêcheurs et administrateurs
                </span>
              )}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                onCreateLot({
                  vessel_id: newVessel,
                  species_code: newSpecies,
                  weight_kg: Math.max(1, Number(newWeight) || 50),
                  preservation_mode: newMode,
                  landing_site_code: newSite,
                  capture_zone_label: newZone,
                });
                setOpenDrawer('NONE');
              }}
              className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3"
            >
              <label className="space-y-1.5">
                <span className="text-xs font-medium text-[#5A5855]">Embarcation</span>
                <select
                  value={newVessel}
                  onChange={(e) => setNewVessel(e.target.value)}
                  className="w-full rounded-2xl border border-[#DDD7CD] bg-[#FAF8F4] px-4 py-2.5 text-sm text-[#26282A] focus:border-[#2F5E6B] focus:bg-white focus:outline-none"
                >
                  {vessels.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1.5">
                <span className="text-xs font-medium text-[#5A5855]">Espèce pêchée</span>
                <select
                  value={newSpecies}
                  onChange={(e) => setNewSpecies(e.target.value)}
                  className="w-full rounded-2xl border border-[#DDD7CD] bg-[#FAF8F4] px-4 py-2.5 text-sm text-[#26282A] focus:border-[#2F5E6B] focus:bg-white focus:outline-none"
                >
                  {species.map((s) => (
                    <option key={s.code} value={s.code}>
                      {s.common_name_fr} ({s.local_name_wolof})
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1.5">
                <span className="text-xs font-medium text-[#5A5855]">Poids estimé (kg)</span>
                <input
                  type="number"
                  min="1"
                  value={newWeight}
                  onChange={(e) => setNewWeight(e.target.value)}
                  placeholder="120"
                  className="w-full rounded-2xl border border-[#DDD7CD] bg-[#FAF8F4] px-4 py-2.5 text-sm text-[#26282A] tabular-nums focus:border-[#2F5E6B] focus:bg-white focus:outline-none"
                />
              </label>

              <label className="space-y-1.5">
                <span className="text-xs font-medium text-[#5A5855]">Conservation</span>
                <select
                  value={newMode}
                  onChange={(e) => setNewMode(e.target.value as PreservationMode)}
                  className="w-full rounded-2xl border border-[#DDD7CD] bg-[#FAF8F4] px-4 py-2.5 text-sm text-[#26282A] focus:border-[#2F5E6B] focus:bg-white focus:outline-none"
                >
                  <option value="FRAIS">Frais (max +4 °C)</option>
                  <option value="SURGELE">Surgelé (max -18 °C)</option>
                </select>
              </label>

              <label className="space-y-1.5">
                <span className="text-xs font-medium text-[#5A5855]">Quai de débarquement</span>
                <select
                  value={newSite}
                  onChange={(e) => setNewSite(e.target.value)}
                  className="w-full rounded-2xl border border-[#DDD7CD] bg-[#FAF8F4] px-4 py-2.5 text-sm text-[#26282A] focus:border-[#2F5E6B] focus:bg-white focus:outline-none"
                >
                  {landingSites.map((s) => (
                    <option key={s.code} value={s.code}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1.5">
                <span className="text-xs font-medium text-[#5A5855]">Zone de pêche</span>
                <input
                  type="text"
                  value={newZone}
                  onChange={(e) => setNewZone(e.target.value)}
                  placeholder="Ex. Large de Kayar"
                  className="w-full rounded-2xl border border-[#DDD7CD] bg-[#FAF8F4] px-4 py-2.5 text-sm text-[#26282A] focus:border-[#2F5E6B] focus:bg-white focus:outline-none"
                />
              </label>

              <label className="sm:col-span-2 flex items-center gap-3 rounded-2xl border border-dashed border-[#4D818A] bg-[#FAF8F4] px-4 py-3 text-xs text-[#20424C] cursor-pointer hover:bg-[#F2EFE9] transition">
                <Upload className="h-4 w-4 shrink-0 text-[#2F5E6B]" />
                <span>
                  Ajouter une photo de la prise ou un certificat sanitaire (JPG, PNG, WebP ou PDF — max 5 Mo)
                </span>
                <input type="file" onChange={handleFileCheck} className="hidden" />
              </label>

              <div className="flex items-center justify-end">
                <button
                  type="submit"
                  disabled={!canDeclare}
                  className="w-full rounded-full bg-[#5E7250] px-6 py-3 text-xs font-semibold text-white transition hover:bg-[#4C5D40] disabled:opacity-45 cursor-pointer"
                >
                  Enregistrer le lot
                </button>
              </div>
            </form>

            {uploadMsg && (
              <p className="text-xs font-medium text-[#20424C] bg-[#F2EFE9] rounded-2xl px-4 py-2.5">
                {uploadMsg}
              </p>
            )}
          </div>
        )}
      </section>
    </div>
  );
};
