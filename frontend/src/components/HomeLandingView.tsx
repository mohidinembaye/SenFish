import React, { useState } from 'react';
import {
  ArrowRight,
  Compass,
  Fish,
  LifeBuoy,
  MapPin,
  QrCode,
  ShieldCheck,
  TrendingUp,
} from 'lucide-react';
import { OceanWaveScene } from './OceanWaveScene';

type NavTab = 'home' | 'map' | 'safety' | 'trace' | 'qr' | 'market' | 'auth';

interface HomeLandingViewProps {
  onNavigate: (tab: NavTab) => void;
  onVerifyLot: (lotCode: string) => void;
  vesselCount: number;
  ampCount: number;
  landingSiteCount: number;
}

export const HomeLandingView: React.FC<HomeLandingViewProps> = ({
  onNavigate,
  onVerifyLot,
  vesselCount,
  ampCount,
  landingSiteCount,
}) => {
  const [lotInput, setLotInput] = useState('SNF-20261226-A4F9');

  const handleQrSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = lotInput.trim().toUpperCase();
    if (cleaned) {
      onVerifyLot(cleaned);
    }
  };

  return (
    <div className="space-y-0">
      {/* 1. HÉRO ÉDITORIAL PLEIN CADRE — gaal.webp lumineux + vagues atlantiques */}
      <section className="relative w-full overflow-hidden bg-[#AABACD]">
        <div className="relative min-h-[540px] sm:min-h-[620px] flex flex-col justify-between">
          <img
            src="/images/gaal.webp"
            alt="Pirogue traditionnelle sénégalaise gaal peinte à la main sur le littoral"
            className="absolute inset-0 h-full w-full object-cover object-[center_42%]"
          />
          {/* Voile très doux uniquement en bas-gauche pour préserver l'éclat du ciel et de la pirogue */}
          <div
            className="absolute inset-0"
            style={{
              background:
                'linear-gradient(105deg, rgba(32, 66, 76, 0.72) 0%, rgba(47, 94, 107, 0.34) 48%, rgba(250, 248, 244, 0.0) 100%)',
            }}
          />

          <div className="relative z-10 mx-auto w-full max-w-7xl px-6 pt-20 pb-28 sm:pt-28 sm:pb-36">
            <div className="max-w-xl space-y-5 animate-editorial-in">
              <p className="inline-flex items-center gap-2 rounded-full bg-[#FAF8F4]/90 px-4 py-1.5 text-xs font-semibold tracking-wide text-[#2F5E6B] shadow-sm">
                <MapPin className="h-3.5 w-3.5 text-[#A65E32]" />
                Littoral atlantique · Sénégal
              </p>

              <h1 className="font-display text-4xl sm:text-5xl lg:text-[58px] font-medium leading-[1.08] tracking-tight text-white drop-shadow-xs">
                La mer du Sénégal, guidée par la tradition et l&apos;intelligence
              </h1>

              <p className="text-base sm:text-lg leading-relaxed text-[#FAF8F4]/95 max-w-lg">
                Protéger les pêcheurs, préserver nos eaux côtières et raconter le
                chemin de chaque capture, de la pirogue jusqu&apos;aux marchés.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  onClick={() => onNavigate('map')}
                  className="inline-flex items-center gap-2 rounded-full bg-[#FAF8F4] px-6 py-3 text-sm font-semibold text-[#20424C] shadow-sm transition hover:bg-white cursor-pointer"
                >
                  Explorer la carte en mer
                  <ArrowRight className="h-4 w-4" />
                </button>
                <button
                  onClick={() => onNavigate('market')}
                  className="inline-flex items-center gap-2 rounded-full border border-white/75 bg-[#20424C]/40 px-6 py-3 text-sm font-semibold text-white backdrop-blur-xs transition hover:bg-[#20424C]/60 cursor-pointer"
                >
                  Zones &amp; prix du jour
                </button>
              </div>
            </div>
          </div>

          {/* Vagues atlantiques animées multi-couches + pirogue gaal */}
          <div className="relative z-10 -mt-16">
            <OceanWaveScene
              bottomColor="#FAF8F4"
              heightClass="h-24 sm:h-32"
              showPirogue
              variant="hero"
            />
          </div>
        </div>
      </section>

      {/* 2. BARRE DE VÉRIFICATION RAPIDE (style Airbnb) */}
      <section className="mx-auto max-w-5xl px-6 -mt-6 relative z-20">
        <div className="rounded-2xl border border-[#DDD7CD] bg-white p-4 sm:p-5 shadow-[0_20px_50px_-24px_rgba(32,66,76,0.22)]">
          <form
            onSubmit={handleQrSubmit}
            className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex items-center gap-3 flex-1">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#EAF0E5] text-[#5E7250]">
                <QrCode className="h-5 w-5" />
              </div>
              <div className="flex-1">
                <label
                  htmlFor="lot-verify"
                  className="block text-xs font-semibold text-[#5A5855]"
                >
                  Vérifier l&apos;origine d&apos;un poisson
                </label>
                <input
                  id="lot-verify"
                  type="text"
                  value={lotInput}
                  onChange={(e) => setLotInput(e.target.value)}
                  placeholder="Ex. SNF-20261226-A4F9"
                  className="w-full bg-transparent font-mono text-sm font-bold text-[#26282A] placeholder-[#8F887F] focus:outline-none"
                />
              </div>
            </div>
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-2 rounded-full bg-[#2F5E6B] px-6 py-3 text-sm font-semibold text-white transition hover:bg-[#20424C] cursor-pointer"
            >
              Consulter le passeport
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>
        </div>
      </section>

      {/* 3. CHIFFRES APAISÉS DU LITTORAL */}
      <section className="mx-auto max-w-6xl px-6 py-16 sm:py-20">
        <div className="grid grid-cols-2 gap-8 md:grid-cols-4 border-b border-[#DDD7CD] pb-14 text-center">
          <div>
            <div className="font-display text-3xl sm:text-4xl font-medium text-[#2F5E6B]">
              {landingSiteCount}
            </div>
            <div className="mt-1.5 text-sm text-[#5A5855]">
              Débarcadères suivis
            </div>
          </div>
          <div>
            <div className="font-display text-3xl sm:text-4xl font-medium text-[#5E7250]">
              {ampCount}
            </div>
            <div className="mt-1.5 text-sm text-[#5A5855]">
              Aires marines protégées
            </div>
          </div>
          <div>
            <div className="font-display text-3xl sm:text-4xl font-medium text-[#A65E32]">
              {vesselCount}
            </div>
            <div className="mt-1.5 text-sm text-[#5A5855]">
              Embarcations suivies
            </div>
          </div>
          <div>
            <div className="font-display text-3xl sm:text-4xl font-medium text-[#26282A]">
              6
            </div>
            <div className="mt-1.5 text-sm text-[#5A5855]">
              Espèces locales analysées
            </div>
          </div>
        </div>
      </section>

      {/* 4. RÉCIT PHOTOGRAPHIQUE — Toutes les vraies photos sénégalaises en grand */}
      <section className="mx-auto max-w-7xl px-6 pb-20 space-y-12">
        <div className="max-w-2xl space-y-3">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#5E7250]">
            Héritage maritime du Sénégal
          </p>
          <h2 className="font-display text-3xl sm:text-4xl font-medium leading-tight text-[#26282A]">
            Un savoir-faire ancestral, accompagné au quotidien
          </h2>
          <p className="text-base leading-relaxed text-[#5A5855]">
            De Saint-Louis à Kafountine, des générations de pêcheurs prennent la
            mer chaque matin. SenFish les aide à revenir en sécurité, à cibler
            les meilleures zones et à valoriser leurs prises.
          </p>
        </div>

        {/* Grande histoire 1 : GALLPERS.jpg (1280×858 HD) */}
        <article className="story-card grid grid-cols-1 lg:grid-cols-12 overflow-hidden rounded-3xl border border-[#DDD7CD] bg-white">
          <div className="lg:col-span-7 overflow-hidden">
            <img
              src="/images/GALLPERS.jpg"
              alt="Vue aérienne du débarquement d'une pirogue sénégalaise chargée de poissons"
              className="h-72 sm:h-96 lg:h-full w-full object-cover object-center transition-transform duration-700 hover:scale-[1.03]"
            />
          </div>
          <div className="lg:col-span-5 flex flex-col justify-center p-8 sm:p-12 space-y-5">
            <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-[#EAF0E5] px-3 py-1 text-xs font-semibold text-[#5E7250]">
              Carte &amp; surveillance
            </span>
            <h3 className="font-display text-2xl sm:text-3xl font-medium text-[#26282A] leading-snug">
              Observer le littoral en un coup d&apos;œil
            </h3>
            <p className="text-sm sm:text-base leading-relaxed text-[#5A5855]">
              Suivez les pirogues et navires en mer, visualisez clairement les
              aires marines protégées ainsi que la bande artisanale des 6 milles
              réservée à nos pêcheurs.
            </p>
            <div>
              <button
                onClick={() => onNavigate('map')}
                className="inline-flex items-center gap-2 text-sm font-semibold text-[#2F5E6B] hover:text-[#20424C] cursor-pointer"
              >
                Ouvrir la carte interactive
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </article>

        {/* Grande histoire 2 : GALFL.jpeg (679×451) + Vignette nette GAA.jpg (300×200) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <article className="story-card lg:col-span-7 overflow-hidden rounded-3xl border border-[#DDD7CD] bg-white flex flex-col">
            <div className="overflow-hidden aspect-[3/2] bg-[#E8E3DA]">
              <img
                src="/images/GALFL.jpeg"
                alt="Pêcheurs sénégalais hissant leurs filets dans les vagues de l'Atlantique"
                className="h-full w-full object-cover object-[center_35%] transition-transform duration-700 hover:scale-[1.03]"
              />
            </div>
            <div className="p-7 sm:p-9 space-y-3 flex-1 flex flex-col justify-between">
              <div className="space-y-2.5">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F7ECE4] px-3 py-1 text-xs font-semibold text-[#A65E32]">
                  Mer &amp; marchés
                </span>
                <h3 className="font-display text-2xl font-medium text-[#26282A]">
                  Mieux prévoir les sorties et les prix
                </h3>
                <p className="text-sm sm:text-base leading-relaxed text-[#5A5855]">
                  Température de l&apos;eau, courants, état de la houle et
                  comparaison des prix entre Soumbédioune, Hann, Kayar, Mbour,
                  Joal-Fadiouth, Saint-Louis et Kafountine.
                </p>
              </div>
              <div className="pt-3">
                <button
                  onClick={() => onNavigate('market')}
                  className="inline-flex items-center gap-2 text-sm font-semibold text-[#2F5E6B] hover:text-[#20424C] cursor-pointer"
                >
                  Voir les zones et tarifs
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          </article>

          <article className="story-card lg:col-span-5 overflow-hidden rounded-3xl border border-[#DDD7CD] bg-[#F2EFE9] flex flex-col justify-between p-7 sm:p-9 space-y-6">
            <div className="space-y-3">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-xs font-semibold text-[#2F5E6B]">
                Du quai à l&apos;étal
              </span>
              <h3 className="font-display text-2xl font-medium text-[#26282A]">
                La fraîcheur certifiée jusqu&apos;au consommateur
              </h3>
              <p className="text-sm leading-relaxed text-[#5A5855]">
                Chaque lot conserve son origine géographique, ses étapes de
                transport et le respect continu de la chaîne du froid.
              </p>
            </div>

            {/* Vignette respectant strictement la résolution native 300×200 de GAA.jpg */}
            <div className="flex justify-center">
              <div className="w-full max-w-[300px] overflow-hidden rounded-2xl border border-[#DDD7CD] bg-white shadow-xs">
                <img
                  src="/images/GAA.jpg"
                  alt="Poissons frais débarqués sur un quai de pêche au Sénégal"
                  className="aspect-[3/2] w-full object-cover object-center"
                />
                <div className="px-4 py-2.5 text-center text-xs font-medium text-[#5A5855]">
                  Débarquement matinal · Côte sénégalaise
                </div>
              </div>
            </div>

            <button
              onClick={() => onNavigate('trace')}
              className="inline-flex items-center gap-2 text-sm font-semibold text-[#2F5E6B] hover:text-[#20424C] cursor-pointer"
            >
              Suivre la traçabilité
              <ArrowRight className="h-4 w-4" />
            </button>
          </article>
        </div>
      </section>

      {/* 5. VAGUE DOUCE DE SÉPARATION */}
      <OceanWaveScene bottomColor="#F2EFE9" heightClass="h-20 sm:h-24" variant="divider" />

      {/* 6. LES 5 SERVICES CLAIRS & ÉPURÉS */}
      <section className="bg-[#F2EFE9] pb-20 pt-8">
        <div className="mx-auto max-w-7xl px-6 space-y-10">
          <div className="text-center max-w-xl mx-auto space-y-2.5">
            <h2 className="font-display text-3xl sm:text-4xl font-medium text-[#26282A]">
              Cinq outils pensés pour la mer
            </h2>
            <p className="text-sm sm:text-base text-[#5A5855]">
              Chaque espace va à l&apos;essentiel, pour les pêcheurs, les
              inspecteurs, les secours et les consommateurs.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {[
              {
                tab: 'market' as NavTab,
                icon: Compass,
                color: 'bg-[#EAF0E5] text-[#5E7250]',
                title: 'Zones de pêche',
                desc: 'Température de l’eau, courants et richesse marine pour orienter les sorties.',
              },
              {
                tab: 'safety' as NavTab,
                icon: LifeBuoy,
                color: 'bg-[#FAEAE7] text-[#B3392B]',
                title: 'Sécurité des pêcheurs',
                desc: 'Alerte de détresse immédiate avec la dernière position connue en mer.',
              },
              {
                tab: 'trace' as NavTab,
                icon: Fish,
                color: 'bg-[#E6EEF1] text-[#2F5E6B]',
                title: 'Traçabilité & froid',
                desc: 'Suivi du lieu de capture, du transport et de la température de conservation.',
              },
              {
                tab: 'market' as NavTab,
                icon: TrendingUp,
                color: 'bg-[#F7ECE4] text-[#A65E32]',
                title: 'Prix des marchés',
                desc: 'Comparaison entre 7 débarcadères et tendances de la demande à 7 et 14 jours.',
              },
              {
                tab: 'safety' as NavTab,
                icon: ShieldCheck,
                color: 'bg-[#E6EEF1] text-[#2F5E6B]',
                title: 'Surveillance côtière',
                desc: 'Protection des zones artisanales et signalement des comportements suspects.',
              },
              {
                tab: 'auth' as NavTab,
                icon: MapPin,
                color: 'bg-[#E8E3DA] text-[#26282A]',
                title: 'Espace professionnel',
                desc: 'Gestion simple de la flotte, des balises et des paramètres de veille.',
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.title}
                  onClick={() => onNavigate(item.tab)}
                  className="story-card rounded-2xl border border-[#DDD7CD] bg-white p-6 text-left flex flex-col justify-between gap-4 cursor-pointer"
                >
                  <div className={`inline-flex h-11 w-11 items-center justify-center rounded-xl ${item.color}`}>
                    <Icon className="h-5 w-5" />
                  </div>
                  <div className="space-y-1.5">
                    <h3 className="font-display text-lg font-medium text-[#26282A]">
                      {item.title}
                    </h3>
                    <p className="text-sm leading-relaxed text-[#5A5855]">
                      {item.desc}
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#2F5E6B]">
                    Découvrir <ArrowRight className="h-3.5 w-3.5" />
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
};
