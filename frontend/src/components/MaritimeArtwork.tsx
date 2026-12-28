import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';

/**
 * Fin ruban multicolore animé inspiré des bandes peintes de la pirogue `gaal.webp`
 * Bleu céruléen (#2F5E6B) · Vert émeraude (#5E7250) · Jaune safran (#A65E32) · Rouge vermillon (#B3392B)
 */
export const GaalRibbon: React.FC<{ className?: string; height?: number }> = ({
  className = '',
  height = 4,
}) => (
  <div
    aria-hidden="true"
    className={`w-full animate-gaal-ribbon ${className}`}
    style={{ height }}
  />
);

/**
 * Logo officiel SenFish : proue stylisée de pirogue sénégalaise + étoile verte + onde céruléenne
 */
export const SenFishLogo: React.FC<{ size?: number }> = ({ size = 34 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 40 40"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
  >
    <rect width="40" height="40" rx="8" fill="#20424C" />
    {/* Cercle soleil safran */}
    <circle cx="29" cy="11" r="4" fill="#A65E32" />
    {/* Proue de la pirogue gaal */}
    <path
      d="M7 25C13 24 22 22 33 15L29 27C22 29 14 29 8 27L7 25Z"
      fill="#2F5E6B"
      stroke="#FFFFFF"
      strokeWidth="1.2"
    />
    {/* Bandes peintes émeraude & vermillon */}
    <path d="M11 26L28 19.5" stroke="#5E7250" strokeWidth="2.2" strokeLinecap="round" />
    <path d="M14 27.5L26 23" stroke="#B3392B" strokeWidth="1.8" strokeLinecap="round" />
    {/* Étoile sénégalaise */}
    <path
      d="M17.5 14L18.4 16.4H21L18.9 17.9L19.7 20.3L17.5 18.8L15.3 20.3L16.1 17.9L14 16.4H16.6L17.5 14Z"
      fill="#A65E32"
    />
    {/* Vagues */}
    <path
      d="M5 32C8 30 11 30 14 32C17 34 20 34 23 32C26 30 29 30 32 32C34 33 35 33 36 32"
      stroke="#E6EEF1"
      strokeWidth="1.8"
      strokeLinecap="round"
    />
  </svg>
);

/**
 * Rose des vents / étoile sénégalaise décorative subtile
 */
export const CompassRose: React.FC<{ className?: string }> = ({ className = '' }) => (
  <svg
    viewBox="0 0 120 120"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <circle cx="60" cy="60" r="46" stroke="currentColor" strokeWidth="1" strokeDasharray="3 5" opacity="0.5" />
    <circle cx="60" cy="60" r="32" stroke="currentColor" strokeWidth="0.8" opacity="0.35" />
    <path d="M60 10L66 54L60 60L54 54L60 10Z" fill="#2F5E6B" opacity="0.8" />
    <path d="M60 110L66 66L60 60L54 66L60 110Z" fill="currentColor" opacity="0.3" />
    <path d="M110 60L66 66L60 60L66 54L110 60Z" fill="#5E7250" opacity="0.65" />
    <path d="M10 60L54 66L60 60L54 54L10 60Z" fill="currentColor" opacity="0.3" />
    <circle cx="60" cy="60" r="4" fill="#A65E32" />
  </svg>
);

/**
 * Illustration SVG culturelle : pirogue sénégalaise `gaal` peinte
 * qui tangue doucement au-dessus de vagues atlantiques animées.
 */
export const AnimatedGaalIllustration: React.FC<{ className?: string }> = ({ className = '' }) => (
  <div className={`relative overflow-hidden select-none ${className}`} aria-hidden="true">
    <svg
      viewBox="0 0 420 130"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="w-full h-full"
    >
      {/* Pirogue gaal flottante */}
      <g className="animate-float-pirogue">
        {/* Fanions traditionnels safran & vermillon */}
        <line x1="150" y1="68" x2="150" y2="30" stroke="#26282A" strokeWidth="1.6" />
        <path d="M150 31L168 37L150 43Z" fill="#B3392B" />
        <path d="M150 34L162 37L150 40Z" fill="#A65E32" />

        <line x1="278" y1="62" x2="278" y2="26" stroke="#26282A" strokeWidth="1.6" />
        <path d="M278 27L294 33L278 39Z" fill="#A65E32" />
        <path d="M278 30L288 33L278 36Z" fill="#B3392B" />

        {/* Guirlande de fanions */}
        <path d="M150 32Q214 50 278 28" stroke="#7A4322" strokeWidth="1" fill="none" />
        <polygon points="182,38 186,46 190,39" fill="#5E7250" />
        <polygon points="204,41 208,49 212,41" fill="#A65E32" />
        <polygon points="226,40 230,48 234,39" fill="#B3392B" />
        <polygon points="248,36 252,44 256,34" fill="#2F5E6B" />

        {/* Coque de la pirogue gaal */}
        <path
          d="M72 78C115 76 168 78 228 76C276 74 322 66 364 46C353 68 335 86 300 94C244 102 178 102 118 96C95 92 80 86 72 78Z"
          fill="#2F5E6B"
          stroke="#26282A"
          strokeWidth="1.6"
        />
        {/* Bande blanche & motifs émeraude / safran / vermillon */}
        <path
          d="M84 82C146 84 246 86 346 58"
          stroke="#FFFFFF"
          strokeWidth="5"
          strokeLinecap="round"
        />
        <path
          d="M90 83C150 85 248 86 342 60"
          stroke="#5E7250"
          strokeWidth="2.8"
          strokeLinecap="round"
        />
        <path
          d="M98 90C160 93 250 93 324 74"
          stroke="#A65E32"
          strokeWidth="3.2"
          strokeLinecap="round"
        />
        <path
          d="M116 95C178 97 248 97 308 84"
          stroke="#B3392B"
          strokeWidth="2.6"
          strokeLinecap="round"
        />

        {/* Œil protecteur / rosace peinte sur la proue */}
        <circle cx="298" cy="74" r="6.5" fill="#FFFFFF" stroke="#26282A" strokeWidth="1.2" />
        <circle cx="298" cy="74" r="3.2" fill="#5E7250" />
        <circle cx="272" cy="79" r="5" fill="#A65E32" stroke="#26282A" strokeWidth="1.1" />
        <circle cx="272" cy="79" r="2.2" fill="#B3392B" />

        {/* Étoile sénégalaise */}
        <path
          d="M206 79L207.4 83H211.6L208.2 85.4L209.5 89.4L206 87L202.5 89.4L203.8 85.4L200.4 83H204.6L206 79Z"
          fill="#5E7250"
        />
      </g>

      {/* Vagues atlantiques animées (double motif pour boucle continue) */}
      <g className="animate-wave-slow" opacity="0.9">
        <path
          d="M0 98Q35 89 70 98T140 98T210 98T280 98T350 98T420 98T490 98T560 98T630 98T700 98T770 98T840 98V130H0V98Z"
          fill="#2F5E6B"
          fillOpacity="0.22"
        />
        <path
          d="M0 106Q35 98 70 106T140 106T210 106T280 106T350 106T420 106T490 106T560 106T630 106T700 106T770 106T840 106V130H0V106Z"
          fill="#20424C"
          fillOpacity="0.16"
        />
      </g>
    </svg>
  </div>
);

/**
 * Construit l'URL publique de vérification scannable par n'importe quel smartphone.
 */
export function buildTraceQrUrl(lotCode: string): string {
  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://senfish.sn';
  return `${origin}/trace/${encodeURIComponent(lotCode.trim().toUpperCase())}`;
}

/**
 * VRAI QR Code ISO/IEC 18004 scannable par téléphone (librairie `qrcode`),
 * fond blanc pur + modules sombres garantis même en mode sombre.
 */
export const LotQrCodeSvg: React.FC<{
  value: string;
  size?: number;
  encodeUrl?: boolean;
}> = ({ value, size = 128, encodeUrl = true }) => {
  const payload = encodeUrl ? buildTraceQrUrl(value) : value;
  const [dataUrl, setDataUrl] = useState<string>('');

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(payload, {
      errorCorrectionLevel: 'M',
      margin: 2,
      width: Math.max(size * 3, 256),
      color: {
        dark: '#071419',
        light: '#FFFFFF',
      },
    })
      .then((url) => {
        if (active) setDataUrl(url);
      })
      .catch(() => {
        if (active) setDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [payload, size]);

  return (
    <div
      style={{
        width: size,
        height: size,
        backgroundColor: '#FFFFFF',
      }}
      className="inline-flex items-center justify-center rounded-lg border border-[#DDD7CD] p-1 overflow-hidden shadow-xs"
      title={`Scanner pour vérifier le lot ${value}`}
    >
      {dataUrl ? (
        <img
          src={dataUrl}
          alt={`QR Code scannable du lot ${value}`}
          width={size - 8}
          height={size - 8}
          className="block h-full w-full object-contain"
        />
      ) : (
        <span className="text-[11px] font-mono text-[#071419]">QR…</span>
      )}
    </div>
  );
};

/**
 * Télécharge le vrai QR Code d'un lot en PNG haute résolution (prêt à imprimer sur caisse/étal).
 */
export async function downloadLotQrPng(lotCode: string): Promise<void> {
  const url = await QRCode.toDataURL(buildTraceQrUrl(lotCode), {
    errorCorrectionLevel: 'H',
    margin: 3,
    width: 640,
    color: {
      dark: '#071419',
      light: '#FFFFFF',
    },
  });
  const link = document.createElement('a');
  link.href = url;
  link.download = `senfish-qr-${lotCode.trim().toUpperCase()}.png`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
