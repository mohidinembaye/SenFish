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
import { SEA_SAFETY_LABELS } from '../utils/labels';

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
      {/* Bannière éditoriale split lumineuse mettant en valeur GALFL.jpeg sans voile sombre */}
      <section className="overflow-hidden rounded-xl border border-[#DCE6F0] bg-white shadow-xs">
        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-7 flex flex-col justify-center p-6 sm:p-7 space-y-2">
            <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-[#FEF5D6] border border-[#F2D27A] px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-[#6E4B00]">
              Espace Pêcheur &amp; Marchés Côtiers
            </span>
            <h1 className="font-display text-2xl sm:text-3xl font-bold leading-tight text-[#084C75]">
              Meilleures Zones de Pêche &amp; Prix du Jour
            </h1>
            <p className="text-xs sm:text-sm text-[#465161] leading-relaxed">
              Kayar · Soumbédioune · Mbour · Joal-Fadiouth · Saint-Louis · Hann · Kafountine
            </p>
          </div>
          <div className="lg:col-span-5 h-52 lg:h-auto lg:min-h-[200px] overflow-hidden bg-[#E1F0F9]">
            <img
              src="/images/GALFL.jpeg"
              alt="Pêcheurs sénégalais en pleine action sur l'Atlantique"
              className="h-full w-full object-cover object-[center_30%]"
            />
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

      {/* Section 1 : Zones favorables */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-lg font-bold text-[#084C75] flex items-center gap-2">
            <Compass className="h-5 w-5 text-[#0A6EA8]" />
            Où trouver du poisson aujourd&apos;hui — {currentSpecies.common_name_fr}
          </h2>
          <span className="text-xs text-[#465161]">
            Eau idéale : <strong>{currentSpecies.sst_opt_c} °C</strong> · Mer riche en plancton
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
                    Mer : {SEA_SAFETY_LABELS[zone.sea_safety_status] ?? zone.sea_safety_status}
                  </span>
                  <span className="text-[#6E7B8F]">Météo marine</span>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Section 2 : Comparateur des 7 débarcadères & Évolution attendue des prix */}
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
                Évolution attendue des prix (fourchette estimée)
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
