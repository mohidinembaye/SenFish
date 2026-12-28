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
  BarChart3,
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
  const [activeTab, setActiveTab] = useState<'zones' | 'markets'>('zones');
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
    <div className="space-y-8 animate-fade-up pb-8">
      {/* En-tête éditorial split lumineux — GALFL.jpeg pur à droite */}
      <section className="overflow-hidden rounded-3xl border border-[#DDD7CD] bg-white shadow-sm">
        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center p-7 sm:p-10 space-y-4">
            <span className="inline-flex w-fit items-center rounded-full border border-[#DFC4B0] bg-[#F7ECE4] px-3.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-[#A65E32]">
              Espace Pêcheur &amp; Marchés Côtiers
            </span>
            <h1 className="font-display text-3xl sm:text-4xl font-bold leading-tight text-[#20424C]">
              Meilleures Zones de Pêche &amp; Prix du Jour
            </h1>
            <p className="text-sm text-[#5A5855] leading-relaxed max-w-lg">
              Observez les eaux les plus favorables le long des côtes sénégalaises et comparez les
              cours en direct sur les 7 principaux débarcadères : Kayar, Soumbédioune, Mbour,
              Joal-Fadiouth, Saint-Louis, Hann et Kafountine.
            </p>
          </div>
          <div className="lg:col-span-6 h-60 sm:h-72 lg:h-auto lg:min-h-[260px] overflow-hidden bg-[#E6EEF1]">
            <img
              src="/images/GALFL.jpeg"
              alt="Pêcheurs sénégalais en pleine action sur l'Atlantique"
              className="h-full w-full object-cover object-[center_30%]"
            />
          </div>
        </div>
        <GaalRibbon height={3} />
      </section>

      {/* Sélecteur des 6 espèces en pilules centrées et fluides */}
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-center gap-2.5">
          {species.map((sp) => {
            const active = sp.code === selectedSpecies;
            return (
              <button
                key={sp.code}
                onClick={() => setSelectedSpecies(sp.code)}
                className={`rounded-full border px-5 py-2.5 text-left transition cursor-pointer ${
                  active
                    ? 'border-[#20424C] bg-[#20424C] text-white shadow-sm'
                    : 'border-[#DDD7CD] bg-white text-[#26282A] hover:border-[#2F5E6B]/50 hover:bg-[#F2EFE9]'
                }`}
              >
                <span className="font-display text-sm font-bold">{sp.common_name_fr}</span>
                <span
                  className={`ml-2 text-xs ${active ? 'text-white/80' : 'text-[#5A5855]'}`}
                >
                  {sp.local_name_wolof}
                </span>
              </button>
            );
          })}
        </div>

        {/* Onglets épurés en pilule */}
        <div className="flex justify-center">
          <div className="inline-flex items-center gap-1 rounded-full border border-[#DDD7CD] bg-[#F2EFE9] p-1.5">
            <button
              onClick={() => setActiveTab('zones')}
              className={`inline-flex items-center gap-2 rounded-full px-5 py-2 text-xs sm:text-sm font-semibold transition cursor-pointer ${
                activeTab === 'zones'
                  ? 'bg-white text-[#20424C] shadow-xs'
                  : 'text-[#5A5855] hover:text-[#20424C]'
              }`}
            >
              <Compass className="h-4 w-4" />
              Zones favorables
            </button>
            <button
              onClick={() => setActiveTab('markets')}
              className={`inline-flex items-center gap-2 rounded-full px-5 py-2 text-xs sm:text-sm font-semibold transition cursor-pointer ${
                activeTab === 'markets'
                  ? 'bg-white text-[#20424C] shadow-xs'
                  : 'text-[#5A5855] hover:text-[#20424C]'
              }`}
            >
              <BarChart3 className="h-4 w-4" />
              Prix des marchés
            </button>
          </div>
        </div>
      </div>

      {/* Section 1 : Zones favorables */}
      {activeTab === 'zones' && (
        <section className="space-y-6 animate-fade-up">
          <div className="flex flex-wrap items-end justify-between gap-3 px-1">
            <div>
              <h2 className="font-display text-2xl font-bold text-[#20424C]">
                Où trouver du {currentSpecies.common_name_fr} aujourd&apos;hui
              </h2>
              <p className="mt-1 text-sm text-[#5A5855]">
                Eau idéale autour de{' '}
                <span className="font-semibold text-[#26282A]">{currentSpecies.sst_opt_c} °C</span>
                <span className="mx-2 text-[#DDD7CD]">·</span>
                Profondeur habituelle : {currentSpecies.depth_zone}
              </p>
            </div>
            <span className="rounded-full border border-[#E8E3DA] bg-white px-3.5 py-1.5 text-xs text-[#5A5855]">
              Indice d&apos;abondance sur 100
            </span>
          </div>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-4">
            {hsiZones.map((zone) => {
              const barColor =
                zone.hsi_score >= 80
                  ? '#5E7250'
                  : zone.hsi_score >= 65
                    ? '#2F5E6B'
                    : '#A65E32';
              const scoreText =
                zone.hsi_score >= 80
                  ? 'text-[#5E7250]'
                  : zone.hsi_score >= 65
                    ? 'text-[#2F5E6B]'
                    : 'text-[#A65E32]';
              const safetyPill =
                zone.sea_safety_status === 'FAVORABLE'
                  ? 'bg-[#EAF0E5] text-[#5E7250]'
                  : zone.sea_safety_status === 'VIGILANCE'
                    ? 'bg-[#F7ECE4] text-[#A65E32]'
                    : 'bg-[#FAEAE7] text-[#B3392B]';

              return (
                <article
                  key={zone.zone_id}
                  className="rounded-2xl border border-[#DDD7CD] bg-white p-6 shadow-xs transition hover:shadow-sm flex flex-col justify-between gap-5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-[#5A5855]">
                        {zone.region}
                      </div>
                      <h3 className="font-display text-lg font-bold text-[#20424C] leading-snug">
                        {zone.zone_name}
                      </h3>
                    </div>
                    <div className={`font-display text-4xl font-bold leading-none tabular-nums ${scoreText}`}>
                      {zone.hsi_score}
                    </div>
                  </div>

                  {/* Barre fine élégante */}
                  <div className="space-y-1.5">
                    <div className="h-1.5 w-full rounded-full bg-[#F2EFE9] overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-500"
                        style={{
                          width: `${zone.hsi_score}%`,
                          backgroundColor: barColor,
                        }}
                      />
                    </div>
                  </div>

                  {/* Météo marine lisible */}
                  <div className="grid grid-cols-2 gap-3 text-xs text-[#5A5855]">
                    <div className="flex items-center gap-2 rounded-xl bg-[#FAF8F4] px-3 py-2">
                      <Thermometer className="h-3.5 w-3.5 text-[#B3392B] shrink-0" />
                      <span className="font-semibold text-[#26282A] tabular-nums">
                        {zone.sst_c} °C
                      </span>
                    </div>
                    <div className="flex items-center gap-2 rounded-xl bg-[#FAF8F4] px-3 py-2">
                      <Droplets className="h-3.5 w-3.5 text-[#5E7250] shrink-0" />
                      <span className="font-semibold text-[#26282A] tabular-nums">
                        {zone.chlorophyll_mg_m3} mg/m³
                      </span>
                    </div>
                    <div className="flex items-center gap-2 rounded-xl bg-[#FAF8F4] px-3 py-2">
                      <Navigation2 className="h-3.5 w-3.5 text-[#2F5E6B] shrink-0" />
                      <span className="font-semibold text-[#26282A] tabular-nums">
                        {zone.current_speed_ms} m/s
                      </span>
                    </div>
                    <div className="flex items-center gap-2 rounded-xl bg-[#FAF8F4] px-3 py-2">
                      <Waves className="h-3.5 w-3.5 text-[#4D818A] shrink-0" />
                      <span className="font-semibold text-[#26282A] tabular-nums">
                        {zone.wave_height_m} m
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between border-t border-[#E8E3DA] pt-3.5 text-xs">
                    <span className={`rounded-full px-3 py-1 font-semibold ${safetyPill}`}>
                      Mer : {SEA_SAFETY_LABELS[zone.sea_safety_status] ?? zone.sea_safety_status}
                    </span>
                    <span className="text-[#5A5855]">Conditions du jour</span>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {/* Section 2 : Prix des marchés (Comparateur + Prévision 7j/14j) */}
      {activeTab === 'markets' && (
        <section className="grid grid-cols-1 gap-6 lg:grid-cols-12 animate-fade-up">
          {/* Comparateur des 7 débarcadères */}
          <div className="lg:col-span-5 rounded-3xl border border-[#DDD7CD] bg-white p-6 sm:p-8 shadow-xs flex flex-col gap-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-xl font-bold text-[#20424C]">
                  Comparateur des 7 débarcadères
                </h2>
                <p className="mt-1 text-xs text-[#5A5855]">
                  Prix moyen au kilo pour le {currentSpecies.common_name_fr} (FCFA/kg)
                </p>
              </div>
              {recommended && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F7ECE4] border border-[#DFC4B0] px-3 py-1 text-[11px] font-semibold text-[#A65E32]">
                  <Award className="h-3.5 w-3.5" />
                  Meilleur cours : {recommended.landing_site_name}
                </span>
              )}
            </div>

            <div className="h-[290px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={marketCompare}
                  layout="vertical"
                  margin={{ top: 4, right: 20, left: 10, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E8E3DA" horizontal={false} />
                  <XAxis type="number" tick={{ fontSize: 11, fill: '#5A5855' }} />
                  <YAxis
                    type="category"
                    dataKey="landing_site_name"
                    width={102}
                    tick={{ fontSize: 12, fill: '#26282A' }}
                  />
                  <Tooltip
                    formatter={(v: number) => [`${v.toLocaleString('fr-FR')} FCFA/kg`, 'Prix']}
                    contentStyle={{
                      borderRadius: 12,
                      border: '1px solid #DDD7CD',
                      fontSize: 12,
                      backgroundColor: '#FAF8F4',
                    }}
                  />
                  <Bar dataKey="price_fcfa_kg" fill="#2F5E6B" radius={[0, 8, 8, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Prévision 7j / 14j */}
          <div className="lg:col-span-7 rounded-3xl border border-[#DDD7CD] bg-white p-6 sm:p-8 shadow-xs flex flex-col gap-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <TrendingUp className="h-5 w-5 text-[#5E7250]" />
                  <h2 className="font-display text-xl font-bold text-[#20424C]">
                    Évolution attendue des prix
                  </h2>
                </div>
                <p className="text-xs text-[#5A5855]">
                  Fourchette estimée au débarcadère sélectionné
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <select
                  value={selectedSite}
                  onChange={(e) => setSelectedSite(e.target.value)}
                  className="rounded-full border border-[#DDD7CD] bg-[#FAF8F4] px-4 py-2 text-xs font-semibold text-[#20424C] focus:border-[#2F5E6B] focus:outline-none cursor-pointer"
                >
                  {landingSites.map((s) => (
                    <option key={s.code} value={s.code}>
                      {s.name}
                    </option>
                  ))}
                </select>
                <div className="inline-flex rounded-full border border-[#DDD7CD] bg-[#F2EFE9] p-1 text-xs">
                  <button
                    onClick={() => setHorizon(7)}
                    className={`rounded-full px-3.5 py-1.5 font-semibold transition cursor-pointer ${
                      horizon === 7 ? 'bg-[#20424C] text-white shadow-xs' : 'text-[#5A5855]'
                    }`}
                  >
                    7 jours
                  </button>
                  <button
                    onClick={() => setHorizon(14)}
                    className={`rounded-full px-3.5 py-1.5 font-semibold transition cursor-pointer ${
                      horizon === 14 ? 'bg-[#20424C] text-white shadow-xs' : 'text-[#5A5855]'
                    }`}
                  >
                    14 jours
                  </button>
                </div>
              </div>
            </div>

            <div className="h-[290px] w-full">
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
                    contentStyle={{
                      borderRadius: 12,
                      border: '1px solid #DDD7CD',
                      fontSize: 12,
                      backgroundColor: '#FAF8F4',
                    }}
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
                    dot={{ r: 3.5, fill: '#5E7250' }}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </div>
        </section>
      )}
    </div>
  );
};
