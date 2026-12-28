import React from 'react';
import {
  CheckCircle2,
  MapPin,
  ShieldCheck,
  ThermometerSnowflake,
  ArrowLeft,
  AlertTriangle,
  Lock,
} from 'lucide-react';
import type { FishLot } from '../types/senfish';
import { GaalRibbon, LotQrCodeSvg } from './MaritimeArtwork';
import { OceanWaveScene } from './OceanWaveScene';
import { formatUtcTime, thresholdForMode } from '../services/api';
import {
  COLD_CHAIN_LABELS,
  LOT_STATUS_LABELS,
  PRESERVATION_LABELS,
} from '../utils/labels';

interface PublicQrViewProps {
  lot: FishLot;
  onBackToCockpit: () => void;
}

export const PublicQrView: React.FC<PublicQrViewProps> = ({ lot, onBackToCockpit }) => {
  const threshold = thresholdForMode(lot.preservation_mode);
  const temps = lot.cold_chain_readings.map((r) => r.temperature_c);
  const minTemp = temps.length ? Math.min(...temps) : 0;
  const maxTemp = temps.length ? Math.max(...temps) : 0;
  const breachCount = lot.cold_chain_readings.filter((r) => r.is_breach).length;

  return (
    <div className="mx-auto max-w-3xl space-y-5 animate-fade-up">
      <div className="flex items-center justify-between">
        <button
          onClick={onBackToCockpit}
          className="inline-flex items-center gap-1.5 rounded border border-[#DDD7CD] bg-white px-3 py-1.5 text-xs font-semibold text-[#20424C] hover:bg-[#F2EFE9] cursor-pointer"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Retour au cockpit
        </button>
        <span className="inline-flex items-center gap-1 rounded-full bg-[#EAF0E5] px-3 py-1 text-[11px] font-bold text-[#5E7250]">
          <Lock className="h-3 w-3" />
          Origine vérifiée · Accès libre
        </span>
      </div>

      {/* Passeport produit lumineux : photo pure gaal.webp + vague atlantique animée */}
      <article className="overflow-hidden rounded-2xl border border-[#DCE6F0] bg-white shadow-sm">
        <div className="relative h-60 sm:h-72 w-full overflow-hidden bg-[#E6EEF1]">
          <img
            src="/images/gaal.webp"
            alt="Pirogue traditionnelle sénégalaise gaal peinte à la main"
            className="h-full w-full object-cover object-center"
          />
          <div className="absolute inset-x-0 bottom-0">
            <OceanWaveScene variant="passport" bottomColor="#FFFFFF" height={64} />
          </div>
          <div className="absolute left-4 top-4 inline-flex items-center gap-1.5 rounded-full bg-white/92 backdrop-blur-sm px-3 py-1 text-[11px] font-bold text-[#20424C] shadow-xs">
            <ShieldCheck className="h-3.5 w-3.5 text-[#5E7250]" />
            Passeport Produit Halieutique · Sénégal
          </div>
        </div>

        {/* En-tête éditorial clair sous la vague */}
        <div className="px-5 pt-1 pb-4 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold leading-tight text-[#20424C]">
              {lot.species_name}
            </h1>
            <p className="text-xs sm:text-sm text-[#5A5855] mt-1">
              Code lot : <span className="font-mono font-semibold text-[#26282A]">{lot.lot_code}</span> ·{' '}
              <strong>{lot.weight_kg} kg</strong> · {PRESERVATION_LABELS[lot.preservation_mode]}
            </p>
          </div>
          <div className="hidden sm:block shrink-0">
            <LotQrCodeSvg value={lot.lot_code} size={78} />
          </div>
        </div>

        <GaalRibbon height={3} />

        {/* Corps du passeport */}
        <div className="p-5 space-y-5">
          {/* Double garantie : Origine hors AMP + Chaîne du froid */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-md border border-[#C8D6BC] bg-[#EAF0E5]/70 p-3.5">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-[#47593B]">
                <MapPin className="h-4 w-4" />
                Pêché en zone autorisée
              </div>
              <div className="mt-1.5 font-display font-bold text-[#26282A]">
                {lot.capture_zone_label}
              </div>
              <div className="font-mono text-xs text-[#47593B] mt-0.5">
                {lot.capture_lat.toFixed(3)}°N, {lot.capture_lon.toFixed(3)}°O
              </div>
              <div className="text-[11px] text-[#5A5855] mt-1">
                Capturé le {formatUtcTime(lot.captured_at)} · Débarcadère : {lot.landing_site_code}
              </div>
            </div>

            <div
              className={`rounded-md border p-3.5 ${
                lot.cold_chain_status === 'CONFORME'
                  ? 'border-[#BCCCD2] bg-[#E6EEF1]/65'
                  : 'border-[#E3BEB8] bg-[#FAEAE7]/80'
              }`}
            >
              <div
                className={`flex items-center gap-2 text-xs font-bold uppercase tracking-wide ${
                  lot.cold_chain_status === 'CONFORME' ? 'text-[#20424C]' : 'text-[#84281D]'
                }`}
              >
                {lot.cold_chain_status === 'CONFORME' ? (
                  <ThermometerSnowflake className="h-4 w-4" />
                ) : (
                  <AlertTriangle className="h-4 w-4" />
                )}
                Fraîcheur : {COLD_CHAIN_LABELS[lot.cold_chain_status] ?? lot.cold_chain_status}
              </div>
              <div className="mt-1.5 font-display text-lg font-bold text-[#26282A] font-mono">
                {minTemp.toFixed(1)} °C → {maxTemp.toFixed(1)} °C
              </div>
              <div className="text-[11px] text-[#5A5855] mt-0.5">
                Seuil : {threshold > 0 ? `+${threshold}` : threshold} °C · {breachCount} dépassement
                {breachCount > 1 ? 's' : ''} enregistré{breachCount > 1 ? 's' : ''}
              </div>
              <div className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-[#5E7250]">
                <CheckCircle2 className="h-3.5 w-3.5" />
                {lot.has_sanitary_certificate
                  ? 'Certificat sanitaire présent'
                  : 'Certificat sanitaire en cours'}
              </div>
            </div>
          </div>

          {/* Vignette authentique GAA.jpg (respecte sa taille native 300×200) */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-4 rounded-xl border border-[#DCE6F0] bg-[#FAF8F4] p-3.5">
            <img
              src="/images/GAA.jpg"
              alt="Débarquement de poissons frais au Sénégal"
              className="w-44 h-[117px] max-w-[260px] shrink-0 rounded-lg object-cover border border-[#DCE6F0] shadow-xs"
            />
            <div className="text-xs sm:text-sm text-[#5A5855] leading-relaxed">
              <div className="font-display font-bold text-[#20424C] mb-0.5">
                Pêche artisanale responsable
              </div>
              Ce lot a été suivi depuis sa capture en mer jusqu&apos;au débarcadère de{' '}
              <span className="font-semibold text-[#26282A]">{lot.landing_site_code}</span> en
              toute transparence et dans le respect de la vie privée.
            </div>
          </div>

          {/* Frise publique anonymisée */}
          <div>
            <h2 className="font-display text-sm font-bold uppercase tracking-wide text-[#20424C] mb-3">
              De la mer jusqu&apos;à vous
            </h2>
            <ol className="space-y-3 border-l-2 border-[#2F5E6B]/35 pl-4">
              {lot.events.map((evt) => (
                <li key={evt.id} className="relative">
                  <span className="absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full bg-[#5E7250] ring-4 ring-white" />
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-display font-bold text-[#26282A]">
                      {LOT_STATUS_LABELS[evt.to_status]}
                    </span>
                    <span className="font-mono text-[10px] text-[#8F887F]">
                      {formatUtcTime(evt.occurred_at)}
                    </span>
                  </div>
                  <div className="text-xs text-[#5A5855]">{evt.location_label}</div>
                </li>
              ))}
            </ol>
          </div>

          {/* Scène maritime animée en pied de passeport */}
          <div className="rounded-xl border border-[#DCE6F0] bg-gradient-to-b from-[#F0F8FD] to-[#E6F4FA] pt-3 overflow-hidden">
            <div className="flex items-center justify-between px-4 text-[11px] text-[#5A5855]">
              <span>Pêche artisanale durable du Sénégal</span>
              <span className="font-mono text-[#20424C]">senfish.sn/trace/{lot.lot_code}</span>
            </div>
            <OceanWaveScene variant="passport" showPirogue bottomColor="#E6F4FA" height={86} />
          </div>
        </div>
      </article>
    </div>
  );
};
