import React, { useEffect, useRef } from 'react';

interface OceanWaveSceneProps {
  /** Couleur de transition tout en bas de la vague */
  bottomColor?: string;
  /** Hauteur visuelle (classe Tailwind) */
  heightClass?: string;
  /** Hauteur explicite en pixels */
  height?: number;
  /** Affiche une pirogue sénégalaise glissant sur la vraie houle calculée */
  showPirogue?: boolean;
  /** Style visuel (par défaut sombre atlantique) */
  variant?: 'hero' | 'footer' | 'divider' | 'panel' | 'passport';
  className?: string;
}

interface WaveLayer {
  amp: number;
  freq: number;
  speed: number;
  phase: number;
  yRatio: number;
  fill: string;
  foamColor?: string;
  foamWidth?: number;
}

/**
 * Vraie animation physique d'océan Atlantique en HTML5 Canvas (60fps GPU).
 * Superpose plusieurs vagues harmoniques (profil trochoïdal/Gerstner simplifié),
 * une crête d'écume organique et un scintillement subtil sur la surface.
 */
export const OceanWaveScene: React.FC<OceanWaveSceneProps> = ({
  bottomColor = '#071419',
  heightClass = 'h-32 sm:h-44',
  height,
  showPirogue = false,
  variant = 'hero',
  className = '',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pirogueRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const resolveThemeColors = (): { layers: WaveLayer[]; isLight: boolean } => {
      const isLight =
        typeof document !== 'undefined' &&
        document.documentElement.dataset.theme === 'light';

      const cssVar = (name: string, fallback: string) => {
        if (typeof document === 'undefined') return fallback;
        const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
        return v || fallback;
      };

      const targetBottom =
        variant === 'footer'
          ? cssVar('--sf-wave-footer', bottomColor)
          : variant === 'divider'
            ? cssVar('--sf-wave-divider', bottomColor)
            : variant === 'panel' || variant === 'passport'
              ? cssVar('--sf-surface', bottomColor)
              : cssVar('--sf-wave-bottom', bottomColor);

      if (isLight) {
        return {
          isLight: true,
          layers: [
            { amp: 15, freq: 0.0048, speed: -0.6, phase: 0.2, yRatio: 0.28, fill: 'rgba(170, 186, 205, 0.38)', foamColor: 'rgba(255, 255, 255, 0.55)', foamWidth: 1.2 },
            { amp: 20, freq: 0.0068, speed: 0.95, phase: 1.4, yRatio: 0.42, fill: 'rgba(77, 129, 138, 0.45)', foamColor: 'rgba(255, 255, 255, 0.72)', foamWidth: 1.8 },
            { amp: 22, freq: 0.0086, speed: 1.4, phase: 2.9, yRatio: 0.56, fill: 'rgba(47, 94, 107, 0.55)', foamColor: 'rgba(255, 255, 255, 0.85)', foamWidth: 2.2 },
            { amp: 13, freq: 0.0112, speed: 1.85, phase: 4.5, yRatio: 0.74, fill: targetBottom, foamColor: 'rgba(255, 255, 255, 0.7)', foamWidth: 1.2 },
          ],
        };
      }

      return {
        isLight: false,
        layers:
          variant === 'footer'
            ? [
                { amp: 14, freq: 0.0055, speed: -0.55, phase: 0.4, yRatio: 0.34, fill: 'rgba(126, 154, 179, 0.22)' },
                { amp: 18, freq: 0.0072, speed: 0.85, phase: 1.8, yRatio: 0.46, fill: 'rgba(77, 129, 138, 0.42)', foamColor: 'rgba(220, 236, 240, 0.22)', foamWidth: 1.2 },
                { amp: 20, freq: 0.0095, speed: 1.25, phase: 3.1, yRatio: 0.58, fill: 'rgba(20, 45, 56, 0.82)', foamColor: 'rgba(250, 248, 244, 0.35)', foamWidth: 1.8 },
                { amp: 12, freq: 0.012, speed: 1.65, phase: 5.0, yRatio: 0.72, fill: targetBottom },
              ]
            : [
                { amp: 16, freq: 0.0048, speed: -0.6, phase: 0.2, yRatio: 0.28, fill: 'rgba(77, 129, 138, 0.28)', foamColor: 'rgba(210, 230, 238, 0.20)', foamWidth: 1.2 },
                { amp: 22, freq: 0.0068, speed: 0.95, phase: 1.4, yRatio: 0.42, fill: 'rgba(47, 94, 107, 0.52)', foamColor: 'rgba(250, 248, 244, 0.38)', foamWidth: 1.8 },
                { amp: 24, freq: 0.0086, speed: 1.4, phase: 2.9, yRatio: 0.56, fill: 'rgba(13, 35, 44, 0.82)', foamColor: 'rgba(250, 248, 244, 0.60)', foamWidth: 2.2 },
                { amp: 14, freq: 0.0112, speed: 1.85, phase: 4.5, yRatio: 0.74, fill: targetBottom, foamColor: 'rgba(170, 186, 205, 0.18)', foamWidth: 1.2 },
              ],
      };
    };

    let { layers } = resolveThemeColors();

    const themeObserver = new MutationObserver(() => {
      layers = resolveThemeColors().layers;
    });
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme'],
    });

    const waveHeightAt = (layer: WaveLayer, x: number, t: number, h: number) => {
      const base = h * layer.yRatio;
      const primary = Math.sin(x * layer.freq + t * layer.speed + layer.phase) * layer.amp;
      const secondary =
        Math.sin(x * layer.freq * 2.15 - t * layer.speed * 0.75 + layer.phase * 1.3) *
        (layer.amp * 0.32);
      const chop =
        Math.cos(x * layer.freq * 3.7 + t * layer.speed * 1.45) * (layer.amp * 0.12);
      return base + primary + secondary + chop;
    };

    let width = 0;
    let canvasH = 0;
    let rafId = 0;
    let startTime = performance.now();

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = Math.max(rect.width, 1);
      canvasH = Math.max(rect.height, 1);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(canvasH * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const drawFrame = (now: number) => {
      const t = prefersReduced ? 0 : (now - startTime) * 0.001;
      ctx.clearRect(0, 0, width, canvasH);

      const step = 6;
      layers.forEach((layer) => {
        ctx.beginPath();
        ctx.moveTo(0, canvasH);
        let prevY = waveHeightAt(layer, 0, t, canvasH);
        ctx.lineTo(0, prevY);
        for (let x = step; x <= width + step; x += step) {
          const y = waveHeightAt(layer, x, t, canvasH);
          ctx.lineTo(x, y);
          prevY = y;
        }
        void prevY;
        ctx.lineTo(width, canvasH);
        ctx.closePath();
        ctx.fillStyle = layer.fill;
        ctx.fill();

        if (layer.foamColor && layer.foamWidth) {
          ctx.beginPath();
          for (let x = 0; x <= width + step; x += step) {
            const y = waveHeightAt(layer, x, t, canvasH);
            if (x === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.strokeStyle = layer.foamColor;
          ctx.lineWidth = layer.foamWidth;
          ctx.stroke();
        }
      });

      // Petits éclats de lumière scintillants sur l'eau
      if (!prefersReduced && layers.length >= 2) {
        const shimmerLayer = layers[1];
        for (let i = 0; i < 14; i++) {
          const sx = ((i * 137.5 + t * 18) % width);
          const sy = waveHeightAt(shimmerLayer, sx, t, canvasH) + 8 + ((i * 19) % 24);
          const alpha = 0.08 + 0.14 * Math.abs(Math.sin(t * 2.1 + i));
          ctx.fillStyle = `rgba(250, 248, 244, ${alpha.toFixed(3)})`;
          ctx.fillRect(sx, sy, 10 + (i % 8), 1.4);
        }
      }

      // Fait tanguer la vraie pirogue sur la crête mathématique exacte de la vague médiane
      if (showPirogue && pirogueRef.current && layers.length >= 3) {
        const rideLayer = layers[1];
        const px = width * 0.18;
        const yLeft = waveHeightAt(rideLayer, px - 22, t, canvasH);
        const yCenter = waveHeightAt(rideLayer, px, t, canvasH);
        const yRight = waveHeightAt(rideLayer, px + 22, t, canvasH);
        const angleDeg = (Math.atan2(yRight - yLeft, 44) * 180) / Math.PI;
        pirogueRef.current.style.transform = `translate3d(${px - 48}px, ${yCenter - 36}px, 0) rotate(${angleDeg.toFixed(2)}deg)`;
      }

      if (!prefersReduced) {
        rafId = requestAnimationFrame(drawFrame);
      }
    };

    resize();
    window.addEventListener('resize', resize);
    rafId = requestAnimationFrame(drawFrame);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      themeObserver.disconnect();
    };
  }, [bottomColor, showPirogue, variant]);

  return (
    <div
      style={height ? { height: `${height}px` } : undefined}
      className={`pointer-events-none relative w-full overflow-hidden select-none leading-none ${height ? '' : heightClass} ${className}`}
      aria-hidden="true"
    >
      <canvas ref={canvasRef} className="block h-full w-full" />

      {showPirogue && (
        <div
          ref={pirogueRef}
          className="absolute left-0 top-0 z-10 will-change-transform"
          style={{ transformOrigin: 'center 34px' }}
        >
          <svg
            width="96"
            height="48"
            viewBox="0 0 120 60"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            {/* Coque traditionnelle sénégalaise (gaal) */}
            <path
              d="M6 34C22 44 48 48 76 45C96 43 108 35 115 24C106 32 92 36 74 37C46 39 22 36 6 34Z"
              fill="#FAF8F4"
              fillOpacity="0.92"
            />
            <path
              d="M19 37C38 43 66 44 96 36L93 33C65 40 39 39 22 35L19 37Z"
              fill="#A65E32"
            />
            <path
              d="M28 39C44 42 62 42 82 37L80 35C61 39 44 39 30 37L28 39Z"
              fill="#5E7250"
            />
            <path d="M56 11V37" stroke="#FAF8F4" strokeWidth="2.2" strokeLinecap="round" />
            <path d="M57 12L73 17L57 22Z" fill="#A65E32" />
            <path d="M55 18L41 35H55V18Z" fill="#FAF8F4" fillOpacity="0.88" />
          </svg>
        </div>
      )}
    </div>
  );
};
