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
            <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-[#F7ECE4] border border-[#DFC4B0] px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-[#7A4322]">
              Espace Pêcheur &amp; Marchés Côtiers
            </span>
            <h1 className="font-display text-2xl sm:text-3xl font-bold leading-tight text-[#20424C]">
              Meilleures Zones de Pêche &amp; Prix du Jour
            </h1>
            <p className="text-xs sm:text-sm text-[#5A5855] leading-relaxed">
              Kayar · Soumbédioune · Mbour · Joal-Fadiouth · Saint-Louis · Hann · Kafountine
            </p>
          </div>
          <div className="lg:col-span-5 h-52 lg:h-auto lg:min-h-[200px] overflow-hidden bg-[#E6EEF1]">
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
                  ? 'border-[#2F5E6B] bg-[#20424C] text-white shadow-xs'
                  : 'border-[#DDD7CD] bg-white text-[#26282A] hover:bg-[#E6EEF1]/60'
              }`}
            >
              <div className="font-display text-sm font-bold leading-none">
                {sp.common_name_fr}
              </div>
              <div
                className={`mt-1 text-[11px] ${
                  active ? 'text-[#F7ECE4]' : 'text-[#5A5855]'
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
          <h2 className="font-display text-lg font-bold text-[#20424C] flex items-center gap-2">
            <Compass className="h-5 w-5 text-[#2F5E6B]" />
            Où trouver du poisson aujourd&apos;hui — {currentSpecies.common_name_fr}
          </h2>
          <span className="text-xs text-[#5A5855]">
            Eau idéale : <strong>{currentSpecies.sst_opt_c} °C</strong> · Mer riche en plancton
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
          {hsiZones.map((zone) => {
            const scoreColor =
              zone.hsi_score >= 80
                ? 'text-[#5E7250] bg-[#EAF0E5]'
                : zone.hsi_score >= 65
                  ? 'text-[#2F5E6B] bg-[#E6EEF1]'
                  : 'text-[#7A4322] bg-[#F7ECE4]';
            return (
              <div
                key={zone.zone_id}
                className="rounded-md border border-[#DDD7CD] bg-white p-4 shadow-xs flex flex-col justify-between gap-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs text-[#5A5855]">{zone.region}</div>
                    <h3 className="font-display text-base font-bold text-[#26282A]">
                      {zone.zone_name}
                    </h3>
                  </div>
                  <div className={`rounded px-2 py-1 font-display text-xl font-bold tabular-nums ${scoreColor}`}>
                    {zone.hsi_score}
                  </div>
                </div>

                {/* Barre visuelle HSI */}
                <div className="h-2 w-full rounded-full bg-[#F2EFE9] overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{
                      width: `${zone.hsi_score}%`,
                      backgroundColor:
                        zone.hsi_score >= 80
                          ? '#5E7250'
                          : zone.hsi_score >= 65
                            ? '#2F5E6B'
                            : '#A65E32',
                    }}
                  />
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs text-[#5A5855]">
                  <span className="inline-flex items-center gap-1 font-mono">
                    <Thermometer className="h-3.5 w-3.5 text-[#B3392B]" />
                    {zone.sst_c} °C
                  </span>
                  <span className="inline-flex items-center gap-1 font-mono">
                    <Droplets className="h-3.5 w-3.5 text-[#5E7250]" />
                    {zone.chlorophyll_mg_m3} mg/m³
                  </span>
                  <span className="inline-flex items-center gap-1 font-mono">
                    <Navigation2 className="h-3.5 w-3.5 text-[#2F5E6B]" />
                    {zone.current_speed_ms} m/s
                  </span>
                  <span className="inline-flex items-center gap-1 font-mono">
                    <Waves className="h-3.5 w-3.5 text-[#4D818A]" />
                    {zone.wave_height_m} m
                  </span>
                </div>

                <div className="flex items-center justify-between border-t border-[#E8E3DA] pt-2 text-[11px]">
                  <span
                    className={`font-semibold ${
                      zone.sea_safety_status === 'FAVORABLE'
                        ? 'text-[#5E7250]'
                        : zone.sea_safety_status === 'VIGILANCE'
                          ? 'text-[#7A4322]'
                          : 'text-[#B3392B]'
                    }`}
                  >
                    Mer : {SEA_SAFETY_LABELS[zone.sea_safety_status] ?? zone.sea_safety_status}
                  </span>
                  <span className="text-[#8F887F]">Météo marine</span>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Section 2 : Comparateur des 7 débarcadères & Évolution attendue des prix */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="lg:col-span-5 rounded-md border border-[#DDD7CD] bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between gap-2 mb-3">
            <h2 className="font-display text-base font-bold text-[#20424C]">
              Comparateur 7 débarcadères (FCFA/kg)
            </h2>
            {recommended && (
              <span className="inline-flex items-center gap-1 rounded bg-[#F7ECE4] px-2 py-0.5 text-[11px] font-bold text-[#7A4322]">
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
                <CartesianGrid strokeDasharray="3 3" stroke="#E8E3DA" horizontal={false} />
                <XAxis type="number" tick={{ fontSize: 10, fill: '#5A5855' }} />
                <YAxis
                  type="category"
                  dataKey="landing_site_name"
                  width={95}
                  tick={{ fontSize: 11, fill: '#26282A' }}
                />
                <Tooltip
                  formatter={(v: number) => [`${v.toLocaleString('fr-FR')} FCFA/kg`, 'Prix']}
                  contentStyle={{ borderRadius: 6, border: '1px solid #DDD7CD', fontSize: 12 }}
                />
                <Bar dataKey="price_fcfa_kg" fill="#2F5E6B" radius={[0, 3, 3, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-7 rounded-md border border-[#DDD7CD] bg-white p-4 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2">
              <TrendingUp className="h-5 w-5 text-[#5E7250]" />
              <h2 className="font-display text-base font-bold text-[#20424C]">
                Évolution attendue des prix (fourchette estimée)
              </h2>
            </div>

            <div className="flex items-center gap-2">
              <select
                value={selectedSite}
                onChange={(e) => setSelectedSite(e.target.value)}
                className="rounded border border-[#DDD7CD] bg-[#FAF8F4] px-2 py-1 text-xs font-medium"
              >
                {landingSites.map((s) => (
                  <option key={s.code} value={s.code}>
                    {s.name}
                  </option>
                ))}
              </select>
              <div className="inline-flex rounded border border-[#DDD7CD] overflow-hidden text-xs">
                <button
                  onClick={() => setHorizon(7)}
                  className={`px-2.5 py-1 font-semibold cursor-pointer ${
                    horizon === 7 ? 'bg-[#20424C] text-white' : 'bg-white text-[#5A5855]'
                  }`}
                >
                  7j
                </button>
                <button
                  onClick={() => setHorizon(14)}
                  className={`px-2.5 py-1 font-semibold cursor-pointer ${
                    horizon === 14 ? 'bg-[#20424C] text-white' : 'bg-white text-[#5A5855]'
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
                <CartesianGrid strokeDasharray="3 3" stroke="#E8E3DA" />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#5A5855' }} />
                <YAxis
                  tick={{ fontSize: 11, fill: '#5A5855' }}
                  domain={['auto', 'auto']}
                  tickFormatter={(v) => `${v}`}
                />
                <Tooltip
                  formatter={(v: number, name: string) => [
                    `${v.toLocaleString('fr-FR')} FCFA/kg`,
                    name,
                  ]}
                  contentStyle={{ borderRadius: 6, border: '1px solid #DDD7CD', fontSize: 12 }}
                />
                <Area
                  type="monotone"
                  dataKey="confidence_upper_fcfa"
                  name="Borne haute"
                  stroke="none"
                  fill="#2F5E6B"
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
                  stroke="#5E7250"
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
