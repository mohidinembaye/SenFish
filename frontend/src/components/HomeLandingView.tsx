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
    <div className="landing-section-bg space-y-0 bg-[#071419] text-[#FAF8F4]">
      {/* 1. GRAND HÉRO PLEIN ÉCRAN (90vh) — gaal.webp en grand format + vraie houle Canvas */}
      <section className="relative w-full min-h-[86vh] sm:min-h-[92vh] overflow-hidden flex flex-col justify-between bg-[#071419]">
        <img
          src="/images/gaal.webp"
          alt="Pirogue traditionnelle sénégalaise gaal peinte à la main sur le littoral"
          className="animate-ken-burns absolute inset-0 h-full w-full object-cover object-[center_44%]"
        />
        {/* Dégradé cinématographique subtil : la pirogue gaal reste pleinement visible et éclatante */}
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(100deg, rgba(7, 20, 25, 0.78) 0%, rgba(13, 31, 39, 0.36) 46%, rgba(7, 20, 25, 0.08) 100%)',
          }}
        />
        <div
          className="absolute inset-x-0 bottom-0 h-60"
          style={{
            background:
              'linear-gradient(180deg, rgba(7, 20, 25, 0) 0%, rgba(7, 20, 25, 0.55) 100%)',
          }}
        />

        <div className="relative z-10 mx-auto w-full max-w-7xl px-6 pt-24 pb-10 sm:pt-36">
          <div className="max-w-2xl space-y-6 animate-editorial-in">
            <p className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-[#071419]/55 px-4 py-1.5 text-xs font-semibold tracking-wide text-[#FAF8F4] backdrop-blur-md">
              <MapPin className="h-3.5 w-3.5 text-[#CF844F]" />
              Littoral atlantique · Sénégal
            </p>

            <h1 className="font-display text-4xl sm:text-6xl lg:text-[66px] font-medium leading-[1.05] tracking-tight text-white">
              La mer du Sénégal, guidée par la tradition et l&apos;intelligence
            </h1>

            <p className="text-base sm:text-lg leading-relaxed text-[#E8EEF0]/95 max-w-xl">
              Protéger les pêcheurs, préserver nos eaux côtières et suivre
              chaque capture de la pirogue jusqu&apos;aux marchés.
            </p>

            <div className="flex flex-wrap items-center gap-3.5 pt-2">
              <button
                onClick={() => onNavigate('map')}
                className="hero-light-btn inline-flex items-center gap-2 rounded-full bg-[#FAF8F4] px-7 py-3.5 text-sm font-semibold text-[#071419] shadow-lg transition hover:bg-white cursor-pointer"
              >
                Explorer la carte en mer
                <ArrowRight className="h-4 w-4" />
              </button>
              <button
                onClick={() => onNavigate('market')}
                className="inline-flex items-center gap-2 rounded-full border border-white/40 bg-[#071419]/45 px-7 py-3.5 text-sm font-semibold text-white backdrop-blur-md transition hover:bg-[#0D1F27]/80 cursor-pointer"
              >
                Zones &amp; prix du jour
              </button>
            </div>
          </div>
        </div>

        {/* Vraie animation de vagues atlantiques en HTML5 Canvas + pirogue sénégalaise */}
        <div className="relative z-10 w-full mt-auto">
          <OceanWaveScene
            bottomColor="#071419"
            heightClass="h-36 sm:h-48"
            showPirogue
            variant="hero"
          />
        </div>
      </section>

      {/* 2. BARRE DE VÉRIFICATION QR FLOTTANTE */}
      <section className="mx-auto max-w-4xl px-6 -mt-8 relative z-20">
        <div className="landing-card rounded-2xl border border-[#264552] bg-[#0D1F27]/95 p-4 sm:p-5 shadow-2xl backdrop-blur-md">
          <form
            onSubmit={handleQrSubmit}
            className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex items-center gap-3.5 flex-1">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#5E7250]/30 text-[#9EC08B]">
                <QrCode className="h-5 w-5" />
              </div>
              <div className="flex-1">
                <label
                  htmlFor="lot-verify"
                  className="landing-muted block text-xs font-medium text-[#A9BAC0]"
                >
                  Vérifier l&apos;origine d&apos;un poisson
                </label>
                <input
                  id="lot-verify"
                  type="text"
                  value={lotInput}
                  onChange={(e) => setLotInput(e.target.value)}
                  placeholder="Ex. SNF-20261226-A4F9"
                  className="landing-heading w-full bg-transparent font-mono text-sm font-bold text-white placeholder-[#7C929A] focus:outline-none"
                />
              </div>
            </div>
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-2 rounded-full bg-[#4D818A] px-6 py-3 text-sm font-semibold text-white transition hover:bg-[#5f96a0] cursor-pointer"
            >
              Consulter le passeport
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>
        </div>
      </section>

      {/* 3. REPÈRES DU LITTORAL */}
      <section className="mx-auto max-w-6xl px-6 py-16 sm:py-20">
        <div className="grid grid-cols-2 gap-8 md:grid-cols-4 border-b border-[#1D3642] pb-14 text-center">
          <div>
            <div className="font-display text-4xl font-medium text-[#88BCC8]">
              {landingSiteCount}
            </div>
            <div className="mt-1.5 text-sm text-[#A9BAC0]">Débarcadères suivis</div>
          </div>
          <div>
            <div className="font-display text-4xl font-medium text-[#9EC08B]">
              {ampCount}
            </div>
            <div className="mt-1.5 text-sm text-[#A9BAC0]">Aires marines protégées</div>
          </div>
          <div>
            <div className="font-display text-4xl font-medium text-[#E4A374]">
              {vesselCount}
            </div>
            <div className="mt-1.5 text-sm text-[#A9BAC0]">Embarcations suivies</div>
          </div>
          <div>
            <div className="font-display text-4xl font-medium text-[#FAF8F4]">6</div>
            <div className="mt-1.5 text-sm text-[#A9BAC0]">Espèces locales analysées</div>
          </div>
        </div>
      </section>

      {/* 4. RÉCIT PHOTOGRAPHIQUE — GALLPERS.jpg, GALFL.jpeg, GAA.jpg */}
      <section className="mx-auto max-w-7xl px-6 pb-20 space-y-10">
        <div className="max-w-2xl space-y-3">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#9EC08B]">
            Héritage maritime du Sénégal
          </p>
          <h2 className="landing-heading font-display text-3xl sm:text-4xl font-medium leading-tight text-white">
            Un savoir-faire ancestral, accompagné au quotidien
          </h2>
          <p className="landing-muted text-base leading-relaxed text-[#A9BAC0]">
            De Saint-Louis à Kafountine, SenFish aide nos pêcheurs à revenir en
            sécurité, cibler les meilleures zones et valoriser leurs prises.
          </p>
        </div>

        {/* Grande histoire 1 : GALLPERS.jpg (1280×858 HD) */}
        <article className="story-card landing-card grid grid-cols-1 lg:grid-cols-12 overflow-hidden rounded-3xl border border-[#24404C] bg-[#0D1F27]">
          <div className="lg:col-span-7 overflow-hidden">
            <img
              src="/images/GALLPERS.jpg"
              alt="Vue aérienne du débarquement d'une pirogue sénégalaise chargée de poissons"
              className="h-80 sm:h-[430px] lg:h-full w-full object-cover object-center transition-transform duration-700 hover:scale-[1.03]"
            />
          </div>
          <div className="lg:col-span-5 flex flex-col justify-center p-8 sm:p-12 space-y-5">
            <span className="inline-flex w-fit items-center rounded-full bg-[#5E7250]/25 px-3 py-1 text-xs font-semibold text-[#9EC08B]">
              Carte &amp; surveillance
            </span>
            <h3 className="font-display text-2xl sm:text-3xl font-medium text-white leading-snug">
              Observer le littoral en un coup d&apos;œil
            </h3>
            <p className="text-sm sm:text-base leading-relaxed text-[#A9BAC0]">
              Suivez les pirogues et navires en mer, visualisez les aires
              marines protégées et la bande artisanale des 6 milles réservée à
              nos pêcheurs.
            </p>
            <div>
              <button
                onClick={() => onNavigate('map')}
                className="inline-flex items-center gap-2 text-sm font-semibold text-[#88BCC8] hover:text-white cursor-pointer"
              >
                Ouvrir la carte interactive
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </article>

        {/* Grande histoire 2 : GALFL.jpeg + Vignette nette GAA.jpg */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <article className="story-card landing-card lg:col-span-7 overflow-hidden rounded-3xl border border-[#24404C] bg-[#0D1F27] flex flex-col">
            <div className="overflow-hidden aspect-[3/2] bg-[#142D38]">
              <img
                src="/images/GALFL.jpeg"
                alt="Pêcheurs sénégalais hissant leurs filets dans les vagues de l'Atlantique"
                className="h-full w-full object-cover object-[center_35%] transition-transform duration-700 hover:scale-[1.03]"
              />
            </div>
            <div className="p-8 space-y-3 flex-1 flex flex-col justify-between">
              <div className="space-y-2.5">
                <span className="inline-flex items-center rounded-full bg-[#A65E32]/25 px-3 py-1 text-xs font-semibold text-[#E4A374]">
                  Mer &amp; marchés
                </span>
                <h3 className="font-display text-2xl font-medium text-white">
                  Mieux prévoir les sorties et les prix
                </h3>
                <p className="text-sm sm:text-base leading-relaxed text-[#A9BAC0]">
                  Température de l&apos;eau, courants, houle et comparaison des
                  prix entre les 7 grands débarcadères du Sénégal.
                </p>
              </div>
              <div className="pt-3">
                <button
                  onClick={() => onNavigate('market')}
                  className="inline-flex items-center gap-2 text-sm font-semibold text-[#88BCC8] hover:text-white cursor-pointer"
                >
                  Voir les zones et tarifs
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          </article>

          <article className="story-card landing-card lg:col-span-5 overflow-hidden rounded-3xl border border-[#24404C] bg-[#0F242D] flex flex-col justify-between p-8 space-y-6">
            <div className="space-y-3">
              <span className="inline-flex items-center rounded-full bg-[#4D818A]/25 px-3 py-1 text-xs font-semibold text-[#88BCC8]">
                Du quai à l&apos;étal
              </span>
              <h3 className="font-display text-2xl font-medium text-white">
                La fraîcheur certifiée jusqu&apos;au consommateur
              </h3>
              <p className="text-sm leading-relaxed text-[#A9BAC0]">
                Chaque lot conserve son origine géographique, ses étapes de
                transport et le suivi continu de la chaîne du froid.
              </p>
            </div>

            <div className="flex justify-center">
              <div className="w-full max-w-[300px] overflow-hidden rounded-2xl border border-[#264552] bg-[#071419] shadow-lg">
                <img
                  src="/images/GAA.jpg"
                  alt="Poissons frais débarqués sur un quai de pêche au Sénégal"
                  className="aspect-[3/2] w-full object-cover object-center"
                />
                <div className="px-4 py-2.5 text-center text-xs font-medium text-[#A9BAC0]">
                  Débarquement matinal · Côte sénégalaise
                </div>
              </div>
            </div>

            <button
              onClick={() => onNavigate('trace')}
              className="landing-link inline-flex items-center gap-2 text-sm font-semibold text-[#88BCC8] hover:text-white cursor-pointer"
            >
              Suivre la traçabilité
              <ArrowRight className="h-4 w-4" />
            </button>
          </article>
        </div>

        {/* Mosaïque photographique des 6 sites emblématiques du Sénégal */}
        <div className="pt-4 space-y-5">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <h3 className="landing-heading font-display text-2xl font-medium text-white">
              Instantanés de nos côtes
            </h3>
            <span className="landing-muted text-xs text-[#CFE0E6]">
              Saint-Louis · Kayar · Mbour · Petite-Côte
            </span>
          </div>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {[
              { src: '/images/pirogue-coloree.jpg', title: 'Pirogues peintes', sub: 'Tradition vivante du littoral' },
              { src: '/images/saint-louis-flotte.jpg', title: 'Saint-Louis', sub: 'Flotte pavoisée au repos' },
              { src: '/images/kayar-port.jpg', title: 'Kayar', sub: 'Premier port de pêche artisanale' },
              { src: '/images/pirogue-senegal.jpg', title: 'Lagune côtière', sub: 'Eaux calmes de la Petite-Côte' },
              { src: '/images/mbour-sechage.jpg', title: 'Mbour', sub: 'Femmes transformatrices (GIE)' },
              { src: '/images/mbour-marche.jpg', title: 'Séchage artisanal', sub: 'Valorisation locale des prises' },
            ].map((item) => (
              <figure
                key={item.src}
                className="story-card landing-card group overflow-hidden rounded-2xl border border-[#24404C] bg-[#0D1F27]"
              >
                <div className="aspect-[16/10] overflow-hidden bg-[#142D38]">
                  <img
                    src={item.src}
                    alt={item.title}
                    className="h-full w-full object-cover object-center transition-transform duration-700 group-hover:scale-105"
                  />
                </div>
                <figcaption className="px-4 py-3 flex items-center justify-between gap-2">
                  <div>
                    <div className="landing-heading font-display text-sm font-semibold text-white">
                      {item.title}
                    </div>
                    <div className="landing-muted text-xs text-[#CFE0E6]">{item.sub}</div>
                  </div>
                </figcaption>
              </figure>
            ))}
          </div>
        </div>
      </section>

      {/* 5. BANDEAU VIDÉO OCÉAN EN DIRECT + VAGUE CANVAS */}
      <section className="relative w-full overflow-hidden py-16 sm:py-20">
        <video
          autoPlay
          loop
          muted
          playsInline
          preload="auto"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover"
          aria-hidden="true"
        >
          <source src="/videos/ocean-waves.webm" type="video/webm" />
        </video>
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(180deg, rgba(7,20,25,0.72) 0%, rgba(13,31,39,0.45) 50%, rgba(11,28,35,0.84) 100%)',
          }}
        />
        <div className="relative z-10 mx-auto max-w-4xl px-6 text-center space-y-3 text-white">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#DCE8EC]">
            Océan Atlantique · Côte sénégalaise
          </p>
          <h2 className="font-display text-3xl sm:text-4xl font-medium">
            La mer est vivante. Protégeons-la ensemble.
          </h2>
        </div>
      </section>

      {/* 6. LES 5 SERVICES CLAIRS */}
      <section className="landing-alt-bg bg-[#0B1C23] pb-20 pt-6">
        <div className="mx-auto max-w-7xl px-6 space-y-10">
          <div className="text-center max-w-xl mx-auto space-y-2.5">
            <h2 className="landing-heading font-display text-3xl sm:text-4xl font-medium text-white">
              Cinq outils pensés pour la mer
            </h2>
            <p className="landing-muted text-sm sm:text-base text-[#A9BAC0]">
              Chaque espace va à l&apos;essentiel, sans surcharge ni jargon.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {[
              {
                tab: 'market' as NavTab,
                icon: Compass,
                color: 'bg-[#5E7250]/25 text-[#9EC08B]',
                title: 'Zones de pêche',
                desc: 'Température, courants et richesse marine pour orienter les sorties.',
              },
              {
                tab: 'safety' as NavTab,
                icon: LifeBuoy,
                color: 'bg-[#B3392B]/25 text-[#F0897C]',
                title: 'Sécurité des pêcheurs',
                desc: 'Alerte de détresse immédiate avec la dernière position connue.',
              },
              {
                tab: 'trace' as NavTab,
                icon: Fish,
                color: 'bg-[#4D818A]/25 text-[#88BCC8]',
                title: 'Traçabilité & froid',
                desc: 'Suivi du lieu de capture, du transport et de la conservation.',
              },
              {
                tab: 'market' as NavTab,
                icon: TrendingUp,
                color: 'bg-[#A65E32]/25 text-[#E4A374]',
                title: 'Prix des marchés',
                desc: 'Comparaison sur 7 débarcadères et prévisions à 7 et 14 jours.',
              },
              {
                tab: 'safety' as NavTab,
                icon: ShieldCheck,
                color: 'bg-[#4D818A]/25 text-[#88BCC8]',
                title: 'Surveillance côtière',
                desc: 'Protection des zones artisanales et signalement des anomalies.',
              },
              {
                tab: 'auth' as NavTab,
                icon: MapPin,
                color: 'bg-[#1D3642] text-[#FAF8F4]',
                title: 'Espace professionnel',
                desc: 'Gestion simple de la flotte, des balises et des paramètres.',
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.title}
                  onClick={() => onNavigate(item.tab)}
                  className="story-card landing-card rounded-2xl border border-[#24404C] bg-[#0D1F27] p-6 text-left flex flex-col justify-between gap-4 cursor-pointer"
                >
                  <div className={`inline-flex h-11 w-11 items-center justify-center rounded-xl ${item.color}`}>
                    <Icon className="h-5 w-5" />
                  </div>
                  <div className="space-y-1.5">
                    <h3 className="font-display text-lg font-medium text-white">
                      {item.title}
                    </h3>
                    <p className="text-sm leading-relaxed text-[#A9BAC0]">
                      {item.desc}
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#88BCC8]">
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
