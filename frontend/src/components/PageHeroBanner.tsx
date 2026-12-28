import React from 'react';
import { CompassRose } from './MaritimeArtwork';

interface PageHeroBannerProps {
  /** Image de fond authentique (/images/gaal.webp, /images/GALLPERS.jpg, /images/GALFL.jpeg) */
  imageSrc: string;
  imageAlt: string;
  /** Position CSS de l'image (ex: "center 35%") */
  objectPosition?: string;
  /** Petit badge au-dessus du titre */
  badge?: string;
  /** Titre principal serif Fraunces */
  title: string;
  /** Sous-titre concis */
  subtitle: string;
  /** Statistiques ou actions facultatives placées à droite */
  aside?: React.ReactNode;
  /** Option historique conservée pour compatibilité des appels */
  showPirogue?: boolean;
}

/**
 * Bannière héro éditoriale immersive avec vraie photo plein cadre (sans vagues SVG).
 */
export const PageHeroBanner: React.FC<PageHeroBannerProps> = ({
  imageSrc,
  imageAlt,
  objectPosition = 'center 42%',
  badge,
  title,
  subtitle,
  aside,
}) => {
  return (
    <section className="relative overflow-hidden rounded-3xl border border-[#264552] bg-[#0D1F27] shadow-2xl">
      <img
        src={imageSrc}
        alt={imageAlt}
        className="animate-ken-burns absolute inset-0 h-full w-full object-cover"
        style={{ objectPosition }}
      />
      {/* Voile atmosphérique profond laissant pleinement ressortir la photo à droite */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(95deg, rgba(7, 20, 25, 0.84) 0%, rgba(13, 31, 39, 0.50) 52%, rgba(7, 20, 25, 0.22) 100%)',
        }}
      />
      {/* Décoration maritime subtile : rose des vents lente */}
      <CompassRose className="animate-compass-slow pointer-events-none absolute -right-10 -top-10 h-44 w-44 text-white/18" />

      <div className="relative z-10 flex flex-col gap-6 px-7 py-12 sm:px-10 sm:py-14 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-2xl space-y-3 animate-editorial-in">
          {badge && (
            <span className="inline-flex items-center rounded-full border border-white/25 bg-[#071419]/60 px-3.5 py-1 text-[11px] font-semibold tracking-wide text-[#FAF8F4] backdrop-blur-md">
              {badge}
            </span>
          )}
          <h1 className="font-display text-3xl sm:text-4xl font-medium leading-[1.12] tracking-tight text-white">
            {title}
          </h1>
          <p className="text-sm sm:text-base leading-relaxed text-[#E4EEF1] max-w-xl">
            {subtitle}
          </p>
        </div>

        {aside && <div className="relative z-10 shrink-0">{aside}</div>}
      </div>
    </section>
  );
};
