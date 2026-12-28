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
import { AnimatedGaalIllustration, GaalRibbon, LotQrCodeSvg } from './MaritimeArtwork';
import { formatUtcTime, thresholdForMode } from '../services/api';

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
          className="inline-flex items-center gap-1.5 rounded border border-[#CFD6E3] bg-white px-3 py-1.5 text-xs font-semibold text-[#084C75] hover:bg-[#EEF2F7] cursor-pointer"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Retour au cockpit
        </button>
        <span className="inline-flex items-center gap-1 rounded bg-[#E1F5EB] px-2.5 py-1 text-[11px] font-bold text-[#0D7A43]">
          <Lock className="h-3 w-3" />
          Vérification publique · Zéro donnée personnelle
        </span>
      </div>

      {/* Passeport produit authentique avec /images/gaal.webp */}
      <article className="overflow-hidden rounded-lg border border-[#CFD6E3] bg-white shadow-sm">
        {/* Bandeau héro gaal.webp */}
        <div className="relative h-48 sm:h-56 w-full overflow-hidden">
          <img
            src="/images/gaal.webp"
            alt="Pirogue traditionnelle sénégalaise gaal peinte à la main"
            className="h-full w-full object-cover object-center"
          />
          <div
            className="absolute inset-0"
            style={{
              background:
                'linear-gradient(180deg, rgba(8, 76, 117, 0.35) 0%, rgba(23, 28, 34, 0.80) 100%)',
            }}
          />
          <div className="absolute inset-x-0 bottom-0 p-5 text-white flex flex-wrap items-end justify-between gap-3">
            <div>
              <div className="inline-flex items-center gap-1.5 rounded bg-white/20 backdrop-blur-xs px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide">
                <ShieldCheck className="h-3.5 w-3.5 text-[#FEF5D6]" />
                Passeport Produit Halieutique · Sénégal
              </div>
              <h1 className="mt-1.5 font-display text-2xl sm:text-3xl font-bold leading-tight">
                {lot.species_name}
              </h1>
              <p className="font-mono text-xs text-white/90 mt-0.5">
                Code lot : {lot.lot_code} · {lot.weight_kg} kg · {lot.preservation_mode}
              </p>
            </div>
            <div className="hidden sm:block">
              <LotQrCodeSvg value={lot.lot_code} size={78} />
            </div>
          </div>
        </div>

        <GaalRibbon height={4} />

        {/* Corps du passeport */}
        <div className="p-5 space-y-5">
          {/* Double garantie : Origine hors AMP + Chaîne du froid */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-md border border-[#9ED6B8] bg-[#E1F5EB]/70 p-3.5">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-[#084F2B]">
                <MapPin className="h-4 w-4" />
                Origine vérifiée hors AMP
              </div>
              <div className="mt-1.5 font-display font-bold text-[#171C22]">
                {lot.capture_zone_label}
              </div>
              <div className="font-mono text-xs text-[#084F2B] mt-0.5">
                {lot.capture_lat.toFixed(3)}°N, {lot.capture_lon.toFixed(3)}°O
              </div>
              <div className="text-[11px] text-[#465161] mt-1">
                Capturé le {formatUtcTime(lot.captured_at)} · Débarcadère : {lot.landing_site_code}
              </div>
            </div>

            <div
              className={`rounded-md border p-3.5 ${
                lot.cold_chain_status === 'CONFORME'
                  ? 'border-[#9ECAE6] bg-[#E1F0F9]/65'
                  : 'border-[#F5B7B7] bg-[#FCE8E8]/80'
              }`}
            >
              <div
                className={`flex items-center gap-2 text-xs font-bold uppercase tracking-wide ${
                  lot.cold_chain_status === 'CONFORME' ? 'text-[#063654]' : 'text-[#7A1616]'
                }`}
              >
                {lot.cold_chain_status === 'CONFORME' ? (
                  <ThermometerSnowflake className="h-4 w-4" />
                ) : (
                  <AlertTriangle className="h-4 w-4" />
                )}
                Chaîne du froid : {lot.cold_chain_status}
              </div>
              <div className="mt-1.5 font-display text-lg font-bold text-[#171C22] font-mono">
                {minTemp.toFixed(1)} °C → {maxTemp.toFixed(1)} °C
              </div>
              <div className="text-[11px] text-[#465161] mt-0.5">
                Seuil : {threshold > 0 ? `+${threshold}` : threshold} °C · {breachCount} dépassement
                {breachCount > 1 ? 's' : ''} enregistré{breachCount > 1 ? 's' : ''}
              </div>
              <div className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-[#0D7A43]">
                <CheckCircle2 className="h-3.5 w-3.5" />
                {lot.has_sanitary_certificate
                  ? 'Certificat sanitaire présent'
                  : 'Certificat sanitaire en cours'}
              </div>
            </div>
          </div>

          {/* Vignette authentique du débarquement */}
          <div className="flex items-center gap-3.5 rounded-md border border-[#CFD6E3] bg-[#F5F7FB] p-3">
            <img
              src="/images/GAA.jpg"
              alt="Débarquement de poissons frais au Sénégal"
              className="h-16 w-24 shrink-0 rounded object-cover border border-[#CFD6E3]"
            />
            <div className="text-xs text-[#465161] leading-relaxed">
              <div className="font-display font-bold text-[#084C75]">
                Pêche artisanale responsable
              </div>
              Lot suivi depuis le lieu de capture jusqu&apos;au débarcadère{' '}
              <span className="font-semibold text-[#171C22]">{lot.landing_site_code}</span> sans
              aucune exposition de données personnelles.
            </div>
          </div>

          {/* Frise publique anonymisée */}
          <div>
            <h2 className="font-display text-sm font-bold uppercase tracking-wide text-[#084C75] mb-3">
              Parcours certifié (immuable)
            </h2>
            <ol className="space-y-3 border-l-2 border-[#0A6EA8]/35 pl-4">
              {lot.events.map((evt) => (
                <li key={evt.id} className="relative">
                  <span className="absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full bg-[#0D7A43] ring-4 ring-white" />
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-display font-bold text-[#171C22]">
                      {evt.to_status}
                    </span>
                    <span className="font-mono text-[10px] text-[#6E7B8F]">
                      {formatUtcTime(evt.occurred_at)}
                    </span>
                  </div>
                  <div className="text-xs text-[#465161]">{evt.location_label}</div>
                </li>
              ))}
            </ol>
          </div>

          {/* Illustration culturelle de pirogue en pied de passeport */}
          <div className="rounded-md border border-[#E5EAF2] bg-[#F5F7FB] px-3 pt-2 overflow-hidden">
            <div className="flex items-center justify-between text-[11px] text-[#465161]">
              <span>Pêche artisanale durable du Sénégal</span>
              <span className="font-mono text-[#084C75]">senfish.sn/trace/{lot.lot_code}</span>
            </div>
            <AnimatedGaalIllustration className="h-24 w-full" />
          </div>
        </div>
      </article>
    </div>
  );
};
