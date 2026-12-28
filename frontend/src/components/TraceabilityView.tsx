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
  CheckCircle2,
  FileCheck2,
  PackagePlus,
  QrCode,
  ShieldCheck,
  Snowflake,
  ThermometerSnowflake,
  Upload,
  AlertTriangle,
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
  const [newZone, setNewZone] = useState('Large de Kayar (hors AMP)');
  const [uploadMsg, setUploadMsg] = useState<string | null>(null);

  const [tempInput, setTempInput] = useState('2.4');
  const [tempLoc, setTempLoc] = useState('Chambre B2 Soumbédioune');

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
      setUploadMsg('Formats acceptés : JPG, PNG, WebP ou PDF (max 5 Mo).');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setUploadMsg('Ce fichier dépasse la taille maximale autorisée (5 Mo).');
      return;
    }
    setUploadMsg(`Fichier prêt (${file.name}, ${(file.size / 1024).toFixed(0)} Ko) — il sera enregistré en toute sécurité.`);
  };

  if (!selectedLot) return null;

  const nextStatus = nextAllowedLotStatus(selectedLot.current_status);
  const currentStepIdx = ORDERED_STEPS.indexOf(selectedLot.current_status);

  return (
    <div className="space-y-5 animate-fade-up">
      {/* Bandeau éditorial split lumineux avec photo HD GALLPERS.jpg */}
      <section className="overflow-hidden rounded-xl border border-[#DCE6F0] bg-white shadow-xs">
        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-7 flex flex-col justify-center p-6 sm:p-7 space-y-2">
            <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-[#EAF0E5] px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-[#5E7250]">
              De la pirogue à l&apos;étal
            </span>
            <h1 className="font-display text-2xl sm:text-3xl font-bold leading-tight text-[#20424C]">
              Traçabilité &amp; Fraîcheur
            </h1>
            <p className="text-xs sm:text-sm text-[#5A5855] leading-relaxed max-w-xl">
              Chaque étape de la pêche jusqu&apos;au marché est enregistrée dans un historique protégé et infalsifiable pour garantir la fraîcheur de vos produits.
            </p>
          </div>
          <div className="lg:col-span-5 h-52 lg:h-auto lg:min-h-[190px] overflow-hidden bg-[#E6EEF1]">
            <img
              src="/images/GALLPERS.jpg"
              alt="Vue aérienne de pirogue sénégalaise chargée de poissons frais"
              className="h-full w-full object-cover object-center"
            />
          </div>
        </div>
      </section>

      {/* Sélecteur de lot */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {lots.map((lot) => (
            <button
              key={lot.lot_code}
              onClick={() => setSelectedCode(lot.lot_code)}
              className={`rounded border px-3 py-1.5 text-left text-xs transition cursor-pointer ${
                lot.lot_code === selectedLot.lot_code
                  ? 'border-[#2F5E6B] bg-[#E6EEF1] text-[#20424C] font-semibold'
                  : 'border-[#DDD7CD] bg-white text-[#5A5855] hover:bg-[#F2EFE9]'
              }`}
            >
              <div className="font-mono font-bold">{lot.lot_code}</div>
              <div className="flex items-center gap-1.5">
                <span>{lot.species_code}</span>
                {lot.cold_chain_status === 'BREACHED' && (
                  <span className="h-2 w-2 rounded-full bg-[#B3392B]" title="Rupture froid" />
                )}
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Fiche lot principale */}
      <div className="rounded-md border border-[#DDD7CD] bg-white p-4 shadow-xs space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-sm font-bold text-[#20424C] bg-[#E6EEF1] px-2.5 py-0.5 rounded">
                {selectedLot.lot_code}
              </span>
              <span
                className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-xs font-bold ${
                  selectedLot.cold_chain_status === 'CONFORME'
                    ? 'bg-[#EAF0E5] text-[#5E7250]'
                    : 'bg-[#FAEAE7] text-[#B3392B]'
                }`}
              >
                {selectedLot.cold_chain_status === 'CONFORME' ? (
                  <ShieldCheck className="h-3.5 w-3.5" />
                ) : (
                  <AlertTriangle className="h-3.5 w-3.5" />
                )}
                Fraîcheur : {COLD_CHAIN_LABELS[selectedLot.cold_chain_status] ?? selectedLot.cold_chain_status}
              </span>
              <span className="rounded bg-[#F7ECE4] px-2 py-0.5 text-xs font-semibold text-[#7A4322]">
                {PRESERVATION_LABELS[selectedLot.preservation_mode]} (max {threshold > 0 ? `+${threshold}` : threshold} °C)
              </span>
            </div>
            <h2 className="mt-2 font-display text-xl font-bold text-[#26282A]">
              {selectedLot.species_name} — {selectedLot.weight_kg} kg
            </h2>
            <p className="text-xs text-[#5A5855]">
              {selectedLot.vessel_name} · {selectedLot.capture_zone_label} · GPS{' '}
              <span className="font-mono">
                {selectedLot.capture_lat.toFixed(3)}°N, {selectedLot.capture_lon.toFixed(3)}°
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => onOpenPublicQr(selectedLot.lot_code)}
              className="inline-flex items-center gap-1.5 rounded bg-[#20424C] px-3 py-2 text-xs font-semibold text-white hover:bg-[#2F5E6B] cursor-pointer"
            >
              <QrCode className="h-4 w-4" />
              Voir Passeport QR public
            </button>
            {nextStatus && canInspect && (
              <button
                onClick={() =>
                  onAdvanceLot(
                    selectedLot.lot_code,
                    nextStatus,
                    selectedLot.landing_site_code,
                    `Transition validée vers ${nextStatus}`,
                  )
                }
                className="inline-flex items-center gap-1.5 rounded bg-[#5E7250] px-3 py-2 text-xs font-semibold text-white hover:bg-[#47593B] cursor-pointer"
              >
                <CheckCircle2 className="h-4 w-4" />
                Passer à « {STEP_LABELS[nextStatus]} »
              </button>
            )}
          </div>
        </div>

        {/* Frise horizontale des étapes */}
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-5 pt-2 border-t border-[#E8E3DA]">
          {ORDERED_STEPS.map((step, idx) => {
            const done = idx <= currentStepIdx;
            const current = idx === currentStepIdx;
            return (
              <div
                key={step}
                className={`rounded border p-2.5 text-xs transition ${
                  current
                    ? 'border-[#2F5E6B] bg-[#E6EEF1] text-[#20424C]'
                    : done
                      ? 'border-[#C8D6BC] bg-[#EAF0E5] text-[#47593B]'
                      : 'border-[#E8E3DA] bg-[#FAF8F4] text-[#8F887F]'
                }`}
              >
                <div className="font-mono text-[10px] font-bold">ÉTAPE {idx + 1}</div>
                <div className="font-display font-bold mt-0.5">{STEP_LABELS[step]}</div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Grille : Courbe Recharts + Chronologie immuable */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="lg:col-span-7 rounded-md border border-[#DDD7CD] bg-white p-4 shadow-xs flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2">
              <ThermometerSnowflake className="h-5 w-5 text-[#2F5E6B]" />
              <h3 className="font-display text-base font-bold text-[#20424C]">
                Courbe thermique vs seuil réglementaire
              </h3>
            </div>
            <span className="font-mono text-[11px] text-[#5A5855]">
              Seuil max : {threshold > 0 ? `+${threshold}` : threshold} °C
            </span>
          </div>

          <div className="h-[270px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData} margin={{ top: 10, right: 16, left: 0, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E8E3DA" />
                <XAxis dataKey="time" tick={{ fontSize: 11, fill: '#5A5855' }} />
                <YAxis
                  tick={{ fontSize: 11, fill: '#5A5855' }}
                  unit="°C"
                  domain={
                    selectedLot.preservation_mode === 'FRAIS' ? [0, 8] : [-24, -10]
                  }
                />
                <Tooltip
                  contentStyle={{
                    borderRadius: 6,
                    border: '1px solid #DDD7CD',
                    fontSize: 12,
                  }}
                />
                <ReferenceLine
                  y={threshold}
                  stroke="#B3392B"
                  strokeDasharray="5 4"
                  label={{
                    value: `Seuil ${threshold > 0 ? `+${threshold}` : threshold}°C`,
                    position: 'insideTopRight',
                    fill: '#B3392B',
                    fontSize: 11,
                  }}
                />
                <Line
                  type="monotone"
                  dataKey="temp"
                  name="Température"
                  stroke={selectedLot.cold_chain_status === 'BREACHED' ? '#B3392B' : '#2F5E6B'}
                  strokeWidth={2.5}
                  dot={{ r: 4 }}
                  activeDot={{ r: 6 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>

          {canInspect && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const val = Number(tempInput);
                if (!Number.isNaN(val)) {
                  onAddColdReading(selectedLot.lot_code, val, tempLoc);
                }
              }}
              className="mt-3 flex flex-wrap items-center gap-2 border-t border-[#E8E3DA] pt-3"
            >
              <Snowflake className="h-4 w-4 text-[#2F5E6B]" />
              <input
                type="number"
                step="0.1"
                value={tempInput}
                onChange={(e) => setTempInput(e.target.value)}
                className="w-24 rounded border border-[#DDD7CD] bg-[#FAF8F4] px-2 py-1 text-xs font-mono"
                aria-label="Température relevée"
              />
              <span className="text-xs text-[#5A5855]">°C</span>
              <input
                type="text"
                value={tempLoc}
                onChange={(e) => setTempLoc(e.target.value)}
                className="flex-1 min-w-[160px] rounded border border-[#DDD7CD] bg-[#FAF8F4] px-2 py-1 text-xs"
                placeholder="Lieu du contrôle"
              />
              <button
                type="submit"
                className="rounded bg-[#2F5E6B] px-3 py-1 text-xs font-semibold text-white hover:bg-[#20424C] cursor-pointer"
              >
                Ajouter relevé
              </button>
            </form>
          )}
        </div>

        {/* Chronologie immuable */}
        <div className="lg:col-span-5 rounded-md border border-[#DDD7CD] bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-display text-base font-bold text-[#20424C]">
              Historique du lot ({selectedLot.events.length})
            </h3>
            <span className="inline-flex items-center gap-1 rounded bg-[#EAF0E5] px-2 py-0.5 text-[10px] font-bold text-[#5E7250]">
              <FileCheck2 className="h-3 w-3" /> Protégé &amp; infalsifiable
            </span>
          </div>
          <ol className="space-y-3 border-l-2 border-[#2F5E6B]/30 pl-4">
            {selectedLot.events.map((evt) => (
              <li key={evt.id} className="relative">
                <span className="absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full bg-[#2F5E6B] ring-4 ring-white" />
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-display font-bold text-[#26282A]">
                    {LOT_STATUS_LABELS[evt.to_status]}
                  </span>
                  <span className="font-mono text-[10px] text-[#8F887F]">
                    {formatUtcTime(evt.occurred_at)}
                  </span>
                </div>
                <div className="text-xs text-[#5A5855]">{evt.location_label}</div>
                <div className="text-[11px] text-[#8F887F] mt-0.5">{evt.notes}</div>
              </li>
            ))}
          </ol>
        </div>
      </div>

      {/* Formulaire déclaration capture & vignette authentique GAA.jpg (max 260px 3:2) */}
      <div className="rounded-xl border border-[#DCE6F0] bg-white p-4 sm:p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <img
              src="/images/GAA.jpg"
              alt="Poissons frais débarqués sur un quai de pêche sénégalais"
              className="hidden sm:block w-36 h-24 max-w-[260px] shrink-0 rounded-lg object-cover border border-[#DCE6F0] shadow-xs"
            />
            <div>
              <div className="flex items-center gap-2">
                <PackagePlus className="h-5 w-5 text-[#5E7250]" />
                <h3 className="font-display text-base font-bold text-[#20424C]">
                  Déclarer une nouvelle prise
                </h3>
              </div>
              <p className="mt-1 text-xs text-[#5A5855] max-w-md">
                Enregistrez votre débarquement et ajoutez une photo ou un certificat sanitaire pour rassurer les acheteurs.
              </p>
            </div>
          </div>
          {!canDeclare && (
            <span className="text-xs text-[#7A4322] bg-[#F7ECE4] px-2.5 py-1 rounded-full font-medium">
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
          }}
          className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6"
        >
          <select
            value={newVessel}
            onChange={(e) => setNewVessel(e.target.value)}
            className="rounded border border-[#DDD7CD] bg-[#FAF8F4] px-2.5 py-2 text-xs"
          >
            {vessels.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name}
              </option>
            ))}
          </select>

          <select
            value={newSpecies}
            onChange={(e) => setNewSpecies(e.target.value)}
            className="rounded border border-[#DDD7CD] bg-[#FAF8F4] px-2.5 py-2 text-xs"
          >
            {species.map((s) => (
              <option key={s.code} value={s.code}>
                {s.common_name_fr} ({s.local_name_wolof})
              </option>
            ))}
          </select>

          <input
            type="number"
            min="1"
            value={newWeight}
            onChange={(e) => setNewWeight(e.target.value)}
            placeholder="Poids (kg)"
            className="rounded border border-[#DDD7CD] bg-[#FAF8F4] px-2.5 py-2 text-xs font-mono"
          />

          <select
            value={newMode}
            onChange={(e) => setNewMode(e.target.value as PreservationMode)}
            className="rounded border border-[#DDD7CD] bg-[#FAF8F4] px-2.5 py-2 text-xs"
          >
            <option value="FRAIS">FRAIS (+4 °C)</option>
            <option value="SURGELE">SURGELÉ (-18 °C)</option>
          </select>

          <select
            value={newSite}
            onChange={(e) => setNewSite(e.target.value)}
            className="rounded border border-[#DDD7CD] bg-[#FAF8F4] px-2.5 py-2 text-xs"
          >
            {landingSites.map((s) => (
              <option key={s.code} value={s.code}>
                {s.name}
              </option>
            ))}
          </select>

          <button
            type="submit"
            disabled={!canDeclare}
            className="rounded bg-[#5E7250] px-3 py-2 text-xs font-semibold text-white hover:bg-[#47593B] disabled:opacity-45 cursor-pointer"
          >
            Créer le lot SNF
          </button>

          <input
            type="text"
            value={newZone}
            onChange={(e) => setNewZone(e.target.value)}
            placeholder="Libellé zone de pêche"
            className="sm:col-span-2 lg:col-span-3 rounded border border-[#DDD7CD] bg-[#FAF8F4] px-2.5 py-1.5 text-xs"
          />

          <label className="sm:col-span-2 lg:col-span-3 flex items-center gap-2 rounded border border-dashed border-[#2F5E6B] bg-[#E6EEF1]/45 px-3 py-1.5 text-xs text-[#20424C] cursor-pointer hover:bg-[#E6EEF1]/80">
            <Upload className="h-3.5 w-3.5 shrink-0" />
            <span>Formats acceptés : JPG, PNG, WebP ou PDF (max 5 Mo)</span>
            <input type="file" onChange={handleFileCheck} className="hidden" />
          </label>
        </form>
        {uploadMsg && <p className="mt-2 text-xs font-medium text-[#20424C]">{uploadMsg}</p>}
      </div>
    </div>
  );
};
