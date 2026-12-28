import React from 'react';
import {
  ArrowLeft,
  AlertTriangle,
  CheckCircle2,
  Download,
  Lock,
  MapPin,
  ShieldCheck,
  ThermometerSnowflake,
} from 'lucide-react';
import type { FishLot } from '../types/senfish';
import { downloadLotQrPng, GaalRibbon, LotQrCodeSvg } from './MaritimeArtwork';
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
  const isColdChainOk = lot.cold_chain_status === 'CONFORME';

  return (
    <div className="mx-auto max-w-3xl space-y-6 animate-editorial-in pb-8">
      {/* Barre supérieure discrète */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          onClick={onBackToCockpit}
          className="inline-flex items-center gap-2 rounded-full border border-[#DDD7CD] bg-white px-4 py-2 text-xs font-semibold text-[#20424C] shadow-xs transition hover:bg-[#F2EFE9] cursor-pointer"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Retour au cockpit
        </button>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#C8D6BC] bg-[#EAF0E5] px-3.5 py-1.5 text-[11px] font-semibold text-[#5E7250]">
          <Lock className="h-3 w-3" />
          Origine vérifiée · Accès libre
        </span>
      </div>

      {/* Passeport produit éditorial (adaptatif Clair / Sombre) */}
      <article className="overflow-hidden rounded-3xl border border-[#DDD7CD] bg-white shadow-xl">
        {/* Photo plein bord pirogue-coloree.jpg (sans vagues SVG) */}
        <div className="relative h-64 sm:h-80 w-full overflow-hidden bg-[#0D1F27]">
          <img
            src="/images/pirogue-coloree.jpg"
            alt="Pirogue traditionnelle sénégalaise colorée et pêcheur sur la plage"
            className="animate-ken-burns h-full w-full object-cover object-center"
          />
          <div className="absolute left-5 top-5 inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-[#071419]/75 backdrop-blur-md px-3.5 py-1.5 text-[11px] font-semibold text-white shadow-sm">
            <ShieldCheck className="h-3.5 w-3.5 text-[#B4D69E]" />
            Passeport Produit Halieutique · Sénégal
          </div>
          <div
            className="absolute inset-x-0 bottom-0 h-20"
            style={{
              background:
                'linear-gradient(180deg, rgba(13,31,39,0) 0%, rgba(13,31,39,0.55) 100%)',
            }}
          />
        </div>

        {/* En-tête éditorial : Titre & QR code alignés */}
        <div className="px-6 sm:px-8 pt-2 pb-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-5">
          <div className="space-y-2">
            <div className="text-[11px] font-semibold uppercase tracking-widest text-[#A65E32]">
              Lot tracé de la mer à l&apos;assiette
            </div>
            <h1 className="font-display text-3xl sm:text-4xl font-bold leading-tight text-[#20424C]">
              {lot.species_name}
            </h1>
            <p className="text-sm text-[#5A5855] leading-relaxed">
              Code lot{' '}
              <span className="font-semibold text-[#26282A] tracking-wide">{lot.lot_code}</span>
              <span className="mx-2 text-[#DDD7CD]">·</span>
              <span className="font-semibold text-[#26282A]">{lot.weight_kg} kg</span>
              <span className="mx-2 text-[#DDD7CD]">·</span>
              {PRESERVATION_LABELS[lot.preservation_mode]}
            </p>
          </div>
          <div className="shrink-0 self-start sm:self-center flex flex-col items-center gap-2 rounded-2xl border border-[#E8E3DA] bg-[#FAF8F4] p-3 shadow-xs">
            <LotQrCodeSvg value={lot.lot_code} size={98} />
            <button
              type="button"
              onClick={() => void downloadLotQrPng(lot.lot_code)}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#2F5E6B]/40 bg-[#2F5E6B] px-3 py-1 text-[11px] font-semibold text-white hover:opacity-90 cursor-pointer"
            >
              <Download className="h-3 w-3" />
              PNG HD
            </button>
          </div>
        </div>

        <GaalRibbon height={3} />

        {/* Corps aéré du passeport */}
        <div className="p-6 sm:p-8 space-y-8">
          {/* Deux cartes de garantie côte à côte */}
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <div className="rounded-2xl border border-[#C8D6BC] bg-[#EAF0E5]/55 p-6 flex flex-col justify-between gap-3">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#5E7250]">
                <MapPin className="h-4 w-4 shrink-0" />
                Origine vérifiée
              </div>
              <div className="space-y-1">
                <div className="font-display text-xl font-bold text-[#20424C] leading-snug">
                  {lot.capture_zone_label}
                </div>
                <div className="text-xs text-[#5A5855] tabular-nums">
                  {lot.capture_lat.toFixed(3)}°N, {lot.capture_lon.toFixed(3)}°O
                </div>
              </div>
              <div className="border-t border-[#C8D6BC]/70 pt-3 text-xs text-[#5A5855] space-y-0.5">
                <div>Capturé le {formatUtcTime(lot.captured_at)}</div>
                <div>
                  Débarcadère :{' '}
                  <span className="font-semibold text-[#26282A]">{lot.landing_site_code}</span>
                </div>
              </div>
            </div>

            <div
              className={`rounded-2xl border p-6 flex flex-col justify-between gap-3 ${
                isColdChainOk
                  ? 'border-[#BCCCD2] bg-[#E6EEF1]/55'
                  : 'border-[#E3BEB8] bg-[#FAEAE7]/65'
              }`}
            >
              <div
                className={`flex items-center gap-2 text-xs font-bold uppercase tracking-wider ${
                  isColdChainOk ? 'text-[#2F5E6B]' : 'text-[#B3392B]'
                }`}
              >
                {isColdChainOk ? (
                  <ThermometerSnowflake className="h-4 w-4 shrink-0" />
                ) : (
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                )}
                Fraîcheur · {COLD_CHAIN_LABELS[lot.cold_chain_status] ?? lot.cold_chain_status}
              </div>
              <div className="space-y-1">
                <div className="font-display text-2xl font-bold text-[#20424C] tabular-nums">
                  {minTemp.toFixed(1)} °C → {maxTemp.toFixed(1)} °C
                </div>
                <div className="text-xs text-[#5A5855]">
                  Seuil : {threshold > 0 ? `+${threshold}` : threshold} °C · {breachCount}{' '}
                  dépassement{breachCount > 1 ? 's' : ''} relevé{breachCount > 1 ? 's' : ''}
                </div>
              </div>
              <div className="border-t border-black/8 pt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-[#5E7250]">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                {lot.has_sanitary_certificate
                  ? 'Certificat sanitaire vérifié'
                  : 'Certificat sanitaire en cours'}
              </div>
            </div>
          </div>

          {/* Bande éditoriale chaleureuse avec vignette GAA.jpg (3:2) */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-6 rounded-2xl border border-[#E8E3DA] bg-[#FAF8F4] p-5 sm:p-6">
            <img
              src="/images/GAA.jpg"
              alt="Débarquement de poissons frais sur la côte sénégalaise"
              className="w-full sm:w-[220px] max-w-[260px] aspect-[3/2] shrink-0 rounded-2xl object-cover border border-[#DDD7CD] shadow-xs"
            />
            <div className="space-y-2">
              <div className="text-[11px] font-semibold uppercase tracking-widest text-[#A65E32]">
                Savoir-faire côtier
              </div>
              <h2 className="font-display text-lg font-bold text-[#20424C]">
                Pêche artisanale responsable
              </h2>
              <p className="text-sm text-[#5A5855] leading-relaxed">
                Ce lot a été suivi depuis sa capture en mer jusqu&apos;au débarcadère de{' '}
                <span className="font-semibold text-[#26282A]">{lot.landing_site_code}</span> en
                toute transparence, dans le respect des zones protégées et de la vie privée des
                équipages.
              </p>
            </div>
          </div>

          {/* Frise verticale minimaliste */}
          <div className="space-y-4">
            <h2 className="font-display text-xl font-bold text-[#20424C]">
              De la mer jusqu&apos;à vous
            </h2>
            <ol className="relative space-y-5 border-l border-[#DDD7CD] pl-6 ml-1.5">
              {lot.events.map((evt, idx) => (
                <li key={evt.id} className="relative">
                  <span
                    className={`absolute -left-[29px] top-1.5 h-3 w-3 rounded-full ring-4 ring-white ${
                      idx === lot.events.length - 1 ? 'bg-[#2F5E6B]' : 'bg-[#5E7250]'
                    }`}
                  />
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="font-display text-base font-bold text-[#26282A]">
                      {LOT_STATUS_LABELS[evt.to_status]}
                    </span>
                    <span className="text-xs text-[#5A5855] tabular-nums">
                      {formatUtcTime(evt.occurred_at)}
                    </span>
                  </div>
                  <div className="mt-0.5 text-sm text-[#5A5855]">{evt.location_label}</div>
                </li>
              ))}
            </ol>
          </div>
        </div>

        {/* Pied de passeport animé adaptatif Clair / Sombre */}
        <div
          className="border-t border-[#E8E3DA] pt-5 overflow-hidden"
          style={{ backgroundColor: 'var(--sf-bg-alt)' }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 px-6 sm:px-8 text-xs">
            <span className="font-medium text-[#5A5855]">Pêche artisanale durable du Sénégal</span>
            <span className="font-semibold text-[#20424C]">senfish.sn/trace/{lot.lot_code}</span>
          </div>
          <OceanWaveScene variant="footer" showPirogue bottomColor="#20424C" height={90} />
        </div>
      </article>
    </div>
  );
};
