import React from 'react';

interface OceanWaveSceneProps {
  /** Variante d'ambiance visuelle */
  variant?: 'hero' | 'panel' | 'passport' | 'footer';
  /** Afficher la pirogue traditionnelle gaal qui tangue sur la crête */
  showPirogue?: boolean;
  /** Couleur de fusion de la vague de premier plan */
  bottomColor?: string;
  /** Classes CSS additionnelles */
  className?: string;
  /** Hauteur personnalisée en px */
  height?: number;
}

const DEFAULT_HEIGHT: Record<NonNullable<OceanWaveSceneProps['variant']>, number> = {
  hero: 88,
  panel: 78,
  passport: 96,
  footer: 54,
};

/**
 * Scène maritime atlantique multi-couches parallaxe 60fps (GPU translate3d) :
 * - Houle profonde en contre-courant inversé
 * - Vague intermédiaire turquoise atlantique
 * - Crête lumineuse et fine écume scintillante
 * - Optionnel : pirogue sénégalaise `gaal` peinte tanguant doucement
 * Respecte automatiquement `prefers-reduced-motion`.
 */
export const OceanWaveScene: React.FC<OceanWaveSceneProps> = ({
  variant = 'hero',
  showPirogue = false,
  bottomColor = '#FFFFFF',
  className = '',
  height,
}) => {
  const h = height ?? DEFAULT_HEIGHT[variant];
  const isFooter = variant === 'footer';

  // Teintes atlantiques lumineuses accordées à la palette SenFish
  const backWaveFill = isFooter ? '#CBE4F4' : '#0A6EA8';
  const backWaveOpacity = isFooter ? 0.45 : 0.22;
  const midWaveFill = isFooter ? '#7DB8DC' : '#0E8BC0';
  const midWaveOpacity = isFooter ? 0.38 : 0.32;
  const frontWaveFill = isFooter ? '#4FA1CE' : '#086092';
  const frontWaveOpacity = isFooter ? 0.28 : 0.24;

  return (
    <div
      aria-hidden="true"
      className={`relative w-full overflow-hidden select-none pointer-events-none ${className}`}
      style={{ height: h }}
    >
      {/* Couche 1 : Houle profonde (contre-courant inversé) */}
      <div className="ocean-layer ocean-layer-back absolute inset-x-0 bottom-0 h-full w-[200%]">
        <svg
          viewBox="0 0 1440 120"
          preserveAspectRatio="none"
          className="h-full w-full"
          fill="none"
        >
          <path
            d="M0 54C120 26 240 82 360 54C480 26 600 82 720 54C840 26 960 82 1080 54C1200 26 1320 82 1440 54V120H0V54Z"
            fill={backWaveFill}
            fillOpacity={backWaveOpacity}
          />
        </svg>
      </div>

      {/* Couche 2 : Vague intermédiaire atlantique */}
      <div className="ocean-layer ocean-layer-mid absolute inset-x-0 bottom-0 h-full w-[200%]">
        <svg
          viewBox="0 0 1440 120"
          preserveAspectRatio="none"
          className="h-full w-full"
          fill="none"
        >
          <path
            d="M0 68C90 48 180 88 270 68C360 48 450 88 540 68C630 48 720 88 810 68C900 48 990 88 1080 68C1170 48 1260 88 1350 68C1395 58 1425 63 1440 68V120H0V68Z"
            fill={midWaveFill}
            fillOpacity={midWaveOpacity}
          />
        </svg>
      </div>

      {/* Silhouette poétique de pirogue sénégalaise `gaal` sur la crête */}
      {showPirogue && (
        <div
          className="ocean-pirogue-float absolute left-1/2 -translate-x-1/2"
          style={{ bottom: Math.round(h * 0.22), width: variant === 'passport' ? 148 : 118 }}
        >
          <svg
            viewBox="0 0 220 74"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            className="w-full h-auto drop-shadow-xs"
          >
            {/* Mât & fanions colorés */}
            <line x1="88" y1="36" x2="88" y2="11" stroke="#084C75" strokeWidth="1.8" />
            <path d="M88 11L103 16L88 21Z" fill="#C42B2B" />
            <path d="M88 13.5L97 16L88 18.5Z" fill="#D99B0C" />

            <line x1="154" y1="32" x2="154" y2="10" stroke="#084C75" strokeWidth="1.6" />
            <path d="M154 10L167 14.5L154 19Z" fill="#D99B0C" />

            <path d="M88 12Q121 26 154 11" stroke="#084C75" strokeWidth="0.9" fill="none" />
            <polygon points="108,18 111,24 114,19" fill="#0D7A43" />
            <polygon points="122,20 125,26 128,20" fill="#D99B0C" />
            <polygon points="136,18 139,24 142,17" fill="#C42B2B" />

            {/* Coque traditionnelle élancée */}
            <path
              d="M24 46C56 44 104 45 142 42C168 40 190 32 208 20C202 36 188 49 164 56C126 64 78 64 42 58C31 55 25 51 24 46Z"
              fill="#0A6EA8"
              stroke="#063654"
              strokeWidth="1.4"
            />
            {/* Bandes peintes de la gaal */}
            <path
              d="M32 49C74 52 146 53 196 34"
              stroke="#FFFFFF"
              strokeWidth="3.8"
              strokeLinecap="round"
            />
            <path
              d="M36 49.5C78 52 146 53 193 35"
              stroke="#0D7A43"
              strokeWidth="2.1"
              strokeLinecap="round"
            />
            <path
              d="M44 55C88 57 146 57 183 43"
              stroke="#D99B0C"
              strokeWidth="2.3"
              strokeLinecap="round"
            />
            <path
              d="M58 59C98 61 142 60 171 50"
              stroke="#C42B2B"
              strokeWidth="1.9"
              strokeLinecap="round"
            />
            {/* Rosace peinte */}
            <circle cx="164" cy="41" r="4.2" fill="#FFFFFF" stroke="#063654" strokeWidth="1" />
            <circle cx="164" cy="41" r="2" fill="#0D7A43" />
          </svg>
        </div>
      )}

      {/* Couche 3 : Crête turquoise + écume blanche fine */}
      <div className="ocean-layer ocean-layer-crest absolute inset-x-0 bottom-0 h-full w-[200%]">
        <svg
          viewBox="0 0 1440 120"
          preserveAspectRatio="none"
          className="h-full w-full"
          fill="none"
        >
          <path
            d="M0 80C60 66 120 94 180 80C240 66 300 94 360 80C420 66 480 94 540 80C600 66 660 94 720 80C780 66 840 94 900 80C960 66 1020 94 1080 80C1140 66 1200 94 1260 80C1320 66 1380 94 1440 80V120H0V80Z"
            fill={frontWaveFill}
            fillOpacity={frontWaveOpacity}
          />
          <path
            className="ocean-foam-line"
            d="M0 80C60 66 120 94 180 80C240 66 300 94 360 80C420 66 480 94 540 80C600 66 660 94 720 80C780 66 840 94 900 80C960 66 1020 94 1080 80C1140 66 1200 94 1260 80C1320 66 1380 94 1440 80"
            stroke="#FFFFFF"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeOpacity="0.85"
          />
        </svg>
      </div>

      {/* Couche 4 : Vague de fusion propre avec la surface inférieure */}
      <div className="ocean-layer ocean-layer-blend absolute inset-x-0 bottom-0 h-full w-[200%]">
        <svg
          viewBox="0 0 1440 120"
          preserveAspectRatio="none"
          className="h-full w-full"
          fill="none"
        >
          <path
            d="M0 95C120 82 240 108 360 95C480 82 600 108 720 95C840 82 960 108 1080 95C1200 82 1320 108 1440 95V120H0V95Z"
            fill={bottomColor}
          />
        </svg>
      </div>
    </div>
  );
};
