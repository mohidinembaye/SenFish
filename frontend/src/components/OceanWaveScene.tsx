import React from 'react';

interface OceanWaveSceneProps {
  /** Couleur de transition tout en bas de la vague (ex. #FAF8F4 ou #20424C) */
  bottomColor?: string;
  /** Hauteur visuelle (classe Tailwind) */
  heightClass?: string;
  /** Hauteur explicite en pixels (prioritaire si fournie) */
  height?: number;
  /** Affiche une fine silhouette de pirogue sénégalaise glissant sur la houle */
  showPirogue?: boolean;
  /** Palette lumineuse (sur fond clair) ou profonde (en pied de page) */
  variant?: 'hero' | 'footer' | 'divider' | 'panel' | 'passport';
  className?: string;
}

/**
 * Animation de vagues atlantiques multi-couches 60fps (parallaxe + contre-courant),
 * harmonisée avec les tons lagune (#2F5E6B, #4D818A) et ciel (#7E9AB3, #AABACD)
 * extraits de gaal.webp et GALFL.jpeg.
 */
export const OceanWaveScene: React.FC<OceanWaveSceneProps> = ({
  bottomColor = '#FAF8F4',
  heightClass = 'h-24 sm:h-32',
  height,
  showPirogue = false,
  variant = 'hero',
  className = '',
}) => {
  const colors =
    variant === 'footer'
      ? {
          back: 'rgba(170, 186, 205, 0.35)',
          mid: 'rgba(77, 129, 138, 0.55)',
          front: 'rgba(47, 94, 107, 0.85)',
          foam: 'rgba(250, 248, 244, 0.45)',
        }
      : variant === 'divider' || variant === 'panel' || variant === 'passport'
        ? {
            back: 'rgba(170, 186, 205, 0.34)',
            mid: 'rgba(126, 154, 179, 0.44)',
            front: 'rgba(77, 129, 138, 0.30)',
            foam: 'rgba(255, 255, 255, 0.72)',
          }
        : {
            back: 'rgba(47, 94, 107, 0.34)',
            mid: 'rgba(77, 129, 138, 0.52)',
            front: 'rgba(250, 248, 244, 0.88)',
            foam: 'rgba(255, 255, 255, 0.90)',
          };

  return (
    <div
      style={height ? { height: `${height}px` } : undefined}
      className={`pointer-events-none relative w-full overflow-hidden select-none leading-none ${height ? '' : heightClass} ${className}`}
      aria-hidden="true"
    >
      {/* Silhouette délicate de pirogue sénégalaise */}
      {showPirogue && (
        <div className="animate-pirogue-glide absolute left-[10%] sm:left-[16%] bottom-[38%] z-20">
          <svg
            width="92"
            height="46"
            viewBox="0 0 120 60"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            {/* Coque traditionnelle effilée (gaal) */}
            <path
              d="M6 34C22 44 48 48 76 45C96 43 108 35 115 24C106 32 92 36 74 37C46 39 22 36 6 34Z"
              fill="#20424C"
            />
            {/* Bande d'accent ocre-bois & sauge inspirée de gaal.webp */}
            <path
              d="M19 37C38 43 66 44 96 36L93 33C65 40 39 39 22 35L19 37Z"
              fill="#A65E32"
            />
            {/* Petit mât et fanion */}
            <path d="M56 12V37" stroke="#20424C" strokeWidth="2.2" strokeLinecap="round" />
            <path d="M57 13L72 18L57 23Z" fill="#A65E32" />
            <path d="M55 19L42 35H55V19Z" fill="#FAF8F4" fillOpacity="0.88" />
          </svg>
        </div>
      )}

      {/* Strate 1 — Houle lointaine (contre-courant inversé) */}
      <svg
        className="animate-wave-deep absolute bottom-0 left-0 h-full w-[200%]"
        viewBox="0 0 1440 120"
        preserveAspectRatio="none"
      >
        <path
          d="M0,48 C180,96 360,8 540,48 C720,88 900,8 1080,48 C1260,88 1350,28 1440,48 L1440,120 L0,120 Z"
          fill={colors.back}
        />
      </svg>

      {/* Strate 2 — Vague médiane */}
      <svg
        className="animate-wave-mid absolute bottom-0 left-0 h-[84%] w-[200%]"
        viewBox="0 0 1440 120"
        preserveAspectRatio="none"
      >
        <path
          d="M0,58 C200,12 400,104 600,56 C800,8 1000,104 1200,56 C1320,28 1380,44 1440,58 L1440,120 L0,120 Z"
          fill={colors.mid}
        />
      </svg>

      {/* Strate 3 — Ligne d'écume fine */}
      <svg
        className="animate-wave-front absolute bottom-0 left-0 h-[66%] w-[200%]"
        viewBox="0 0 1440 120"
        preserveAspectRatio="none"
      >
        <path
          d="M0,62 C180,26 360,96 540,62 C720,28 900,96 1080,62 C1260,28 1350,52 1440,62"
          fill="none"
          stroke={colors.foam}
          strokeWidth="2.5"
        />
        <path
          d="M0,66 C180,30 360,100 540,66 C720,32 900,100 1080,66 C1260,32 1350,56 1440,66 L1440,120 L0,120 Z"
          fill={colors.front}
        />
      </svg>

      {/* Strate 4 — Fusion nette vers le fond de section */}
      <svg
        className="absolute bottom-0 left-0 h-[44%] w-full"
        viewBox="0 0 1440 80"
        preserveAspectRatio="none"
      >
        <path
          d="M0,36 C240,68 480,10 720,38 C960,66 1200,12 1440,36 L1440,80 L0,80 Z"
          fill={bottomColor}
        />
      </svg>
    </div>
  );
};
