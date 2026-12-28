import React, { useEffect, useState } from 'react';
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Compass,
  Droplets,
  Navigation2,
  Thermometer,
  TrendingUp,
  Waves,
  Award,
} from 'lucide-react';
import type {
  HsiZoneForecast,
  LandingSite,
  MarketForecastPoint,
  MarketPriceComparison,
  SpeciesInfo,
} from '../types/senfish';
import {
  fetchHsiForecast,
  fetchMarketCompare,
  fetchMarketForecast,
} from '../services/api';
import { GaalRibbon } from './MaritimeArtwork';

interface FishingMarketViewProps {
  species: SpeciesInfo[];
  landingSites: LandingSite[];
  token: string | null;
}

export const FishingMarketView: React.FC<FishingMarketViewProps> = ({
  species,
  landingSites,
  token,
}) => {
  const [selectedSpecies, setSelectedSpecies] = useState('THIOF');
  const [selectedSite, setSelectedSite] = useState('SOUMBEDIOUNE');
  const [horizon, setHorizon] = useState<7 | 14>(7);
  const [hsiZones, setHsiZones] = useState<HsiZoneForecast[]>([]);
  const [marketCompare, setMarketCompare] = useState<MarketPriceComparison[]>([]);
  const [forecast, setForecast] = useState<MarketForecastPoint[]>([]);

  useEffect(() => {
    void fetchHsiForecast(selectedSpecies, token).then(setHsiZones);
    void fetchMarketCompare(selectedSpecies, token).then(setMarketCompare);
  }, [selectedSpecies, token]);

  useEffect(() => {
    void fetchMarketForecast(selectedSpecies, selectedSite, horizon, token).then(setForecast);
  }, [selectedSpecies, selectedSite, horizon, token]);

  const currentSpecies = species.find((s) => s.code === selectedSpecies) ?? species[0];
  const recommended = marketCompare.find((c) => c.is_recommended);

  return (
    <div className="space-y-5 animate-fade-up">
      {/* Bannière éditoriale lumineuse mettant en valeur /images/gaal.webp */}
      <section className="overflow-hidden rounded-lg border border-[#CFD6E3] bg-white shadow-xs">
        <div className="relative h-44 sm:h-48 overflow-hidden">
          <img
            src="/images/GALFL.jpeg"
            alt="Pêcheurs sénégalais en pleine action sur l'Atlantique"
            className="h-full w-full object-cover object-[center_40%]"
          />
          <div
            className="absolute inset-0"
            style={{
              background:
                'linear-gradient(90deg, rgba(8, 76, 117, 0.88) 0%, rgba(10, 110, 168, 0.58) 55%, rgba(23, 28, 34, 0.25) 100%)',
            }}
          />
          <div className="absolute inset-0 flex flex-col justify-center p-6 text-white max-w-2xl">
            <span className="inline-flex w-fit items-center gap-1.5 rounded bg-[#D99B0C] px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-[#171C22]">
              Espace Pêcheur &amp; Marchés Côtiers
            </span>
            <h1 className="mt-2 font-display text-2xl sm:text-3xl font-bold leading-tight">
              Zones Favorables (HSI) &amp; Prix des 7 Débarcadères
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-white/90">
              Kayar · Soumbédioune · Mbour · Joal-Fadiouth · Saint-Louis · Hann · Kafountine
            </p>
          </div>
        </div>
        <GaalRibbon height={3} />
      </section>

      {/* Sélecteur des 6 espèces sénégalaises */}
      <div className="flex flex-wrap gap-2">
        {species.map((sp) => {
          const active = sp.code === selectedSpecies;
          return (
            <button
              key={sp.code}
              onClick={() => setSelectedSpecies(sp.code)}
              className={`rounded-md border px-3 py-2 text-left transition cursor-pointer ${
                active
                  ? 'border-[#0A6EA8] bg-[#084C75] text-white shadow-xs'
                  : 'border-[#CFD6E3] bg-white text-[#171C22] hover:bg-[#E1F0F9]/60'
              }`}
            >
              <div className="font-display text-sm font-bold leading-none">
                {sp.common_name_fr}
              </div>
              <div
                className={`mt-1 text-[11px] ${
                  active ? 'text-[#FEF5D6]' : 'text-[#465161]'
                }`}
              >
                {sp.local_name_wolof} · {sp.depth_zone}
              </div>
            </button>
          );
        })}
      </div>

      {/* Section 1 : Cartes HSI (0..100) */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-lg font-bold text-[#084C75] flex items-center gap-2">
            <Compass className="h-5 w-5 text-[#0A6EA8]" />
            Indice d’Habitat de Pêche (HSI 0–100) — {currentSpecies.common_name_fr}
          </h2>
          <span className="font-mono text-xs text-[#465161]">
            SST opt. {currentSpecies.sst_opt_c} °C · Chl-a {currentSpecies.chl_opt_mg_m3} mg/m³
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
          {hsiZones.map((zone) => {
            const scoreColor =
              zone.hsi_score >= 80
                ? 'text-[#0D7A43] bg-[#E1F5EB]'
                : zone.hsi_score >= 65
                  ? 'text-[#0A6EA8] bg-[#E1F0F9]'
                  : 'text-[#6E4B00] bg-[#FEF5D6]';
            return (
              <div
                key={zone.zone_id}
                className="rounded-md border border-[#CFD6E3] bg-white p-4 shadow-xs flex flex-col justify-between gap-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs text-[#465161]">{zone.region}</div>
                    <h3 className="font-display text-base font-bold text-[#171C22]">
                      {zone.zone_name}
                    </h3>
                  </div>
                  <div className={`rounded px-2 py-1 font-display text-xl font-bold tabular-nums ${scoreColor}`}>
                    {zone.hsi_score}
                  </div>
                </div>

                {/* Barre visuelle HSI */}
                <div className="h-2 w-full rounded-full bg-[#EEF2F7] overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{
                      width: `${zone.hsi_score}%`,
                      backgroundColor:
                        zone.hsi_score >= 80
                          ? '#0D7A43'
                          : zone.hsi_score >= 65
                            ? '#0A6EA8'
                            : '#D99B0C',
                    }}
                  />
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs text-[#465161]">
                  <span className="inline-flex items-center gap-1 font-mono">
                    <Thermometer className="h-3.5 w-3.5 text-[#C42B2B]" />
                    {zone.sst_c} °C
                  </span>
                  <span className="inline-flex items-center gap-1 font-mono">
                    <Droplets className="h-3.5 w-3.5 text-[#0D7A43]" />
                    {zone.chlorophyll_mg_m3} mg/m³
                  </span>
                  <span className="inline-flex items-center gap-1 font-mono">
                    <Navigation2 className="h-3.5 w-3.5 text-[#0A6EA8]" />
                    {zone.current_speed_ms} m/s
                  </span>
                  <span className="inline-flex items-center gap-1 font-mono">
                    <Waves className="h-3.5 w-3.5 text-[#0E7490]" />
                    {zone.wave_height_m} m
                  </span>
                </div>

                <div className="flex items-center justify-between border-t border-[#E5EAF2] pt-2 text-[11px]">
                  <span
                    className={`font-semibold ${
                      zone.sea_safety_status === 'FAVORABLE'
                        ? 'text-[#0D7A43]'
                        : zone.sea_safety_status === 'VIGILANCE'
                          ? 'text-[#6E4B00]'
                          : 'text-[#C42B2B]'
                    }`}
                  >
                    Mer : {zone.sea_safety_status}
                  </span>
                  <span className="font-mono uppercase text-[#6E7B8F]">{zone.data_source}</span>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Section 2 : Comparateur des 7 débarcadères & Prévision Holt-Winters 7j/14j */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="lg:col-span-5 rounded-md border border-[#CFD6E3] bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between gap-2 mb-3">
            <h2 className="font-display text-base font-bold text-[#084C75]">
              Comparateur 7 débarcadères (FCFA/kg)
            </h2>
            {recommended && (
              <span className="inline-flex items-center gap-1 rounded bg-[#FEF5D6] px-2 py-0.5 text-[11px] font-bold text-[#6E4B00]">
                <Award className="h-3 w-3" />
                Top : {recommended.landing_site_name}
              </span>
            )}
          </div>

          <div className="h-[250px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={marketCompare}
                layout="vertical"
                margin={{ top: 4, right: 18, left: 20, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E5EAF2" horizontal={false} />
                <XAxis type="number" tick={{ fontSize: 10, fill: '#465161' }} />
                <YAxis
                  type="category"
                  dataKey="landing_site_name"
                  width={95}
                  tick={{ fontSize: 11, fill: '#171C22' }}
                />
                <Tooltip
                  formatter={(v: number) => [`${v.toLocaleString('fr-FR')} FCFA/kg`, 'Prix']}
                  contentStyle={{ borderRadius: 6, border: '1px solid #CFD6E3', fontSize: 12 }}
                />
                <Bar dataKey="price_fcfa_kg" fill="#0A6EA8" radius={[0, 3, 3, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-7 rounded-md border border-[#CFD6E3] bg-white p-4 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2">
              <TrendingUp className="h-5 w-5 text-[#0D7A43]" />
              <h2 className="font-display text-base font-bold text-[#084C75]">
                Prévision de prix Holt-Winters (bande de confiance)
              </h2>
            </div>

            <div className="flex items-center gap-2">
              <select
                value={selectedSite}
                onChange={(e) => setSelectedSite(e.target.value)}
                className="rounded border border-[#CFD6E3] bg-[#F5F7FB] px-2 py-1 text-xs font-medium"
              >
                {landingSites.map((s) => (
                  <option key={s.code} value={s.code}>
                    {s.name}
                  </option>
                ))}
              </select>
              <div className="inline-flex rounded border border-[#CFD6E3] overflow-hidden text-xs">
                <button
                  onClick={() => setHorizon(7)}
                  className={`px-2.5 py-1 font-semibold cursor-pointer ${
                    horizon === 7 ? 'bg-[#084C75] text-white' : 'bg-white text-[#465161]'
                  }`}
                >
                  7j
                </button>
                <button
                  onClick={() => setHorizon(14)}
                  className={`px-2.5 py-1 font-semibold cursor-pointer ${
                    horizon === 14 ? 'bg-[#084C75] text-white' : 'bg-white text-[#465161]'
                  }`}
                >
                  14j
                </button>
              </div>
            </div>
          </div>

          <div className="h-[250px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={forecast} margin={{ top: 10, right: 16, left: 0, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5EAF2" />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#465161' }} />
                <YAxis
                  tick={{ fontSize: 11, fill: '#465161' }}
                  domain={['auto', 'auto']}
                  tickFormatter={(v) => `${v}`}
                />
                <Tooltip
                  formatter={(v: number, name: string) => [
                    `${v.toLocaleString('fr-FR')} FCFA/kg`,
                    name,
                  ]}
                  contentStyle={{ borderRadius: 6, border: '1px solid #CFD6E3', fontSize: 12 }}
                />
                <Area
                  type="monotone"
                  dataKey="confidence_upper_fcfa"
                  name="Borne haute"
                  stroke="none"
                  fill="#0A6EA8"
                  fillOpacity={0.14}
                />
                <Area
                  type="monotone"
                  dataKey="confidence_lower_fcfa"
                  name="Borne basse"
                  stroke="none"
                  fill="#FFFFFF"
                  fillOpacity={1}
                />
                <Line
                  type="monotone"
                  dataKey="predicted_price_fcfa"
                  name="Prix prévu"
                  stroke="#0D7A43"
                  strokeWidth={2.5}
                  dot={{ r: 3 }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
};
