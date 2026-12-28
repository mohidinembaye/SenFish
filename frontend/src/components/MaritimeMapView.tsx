import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import {
  AlertTriangle,
  Anchor,
  Compass,
  Layers,
  Navigation,
  Radio,
  ShieldAlert,
  Ship,
  Waves,
} from 'lucide-react';
import type {
  LandingSite,
  LiveEventNotification,
  ProtectedZone,
  SosAlert,
  Vessel,
} from '../types/senfish';
import { formatUtcTime } from '../services/api';
import { OceanWaveScene } from './OceanWaveScene';
import { VESSEL_STATUS_LABELS, VESSEL_TYPE_LABELS } from '../utils/labels';

interface MaritimeMapViewProps {
  vessels: Vessel[];
  zones: ProtectedZone[];
  landingSites: LandingSite[];
  sosAlerts: SosAlert[];
  liveEvents: LiveEventNotification[];
  onOpenSosCenter: () => void;
}

export const MaritimeMapView: React.FC<MaritimeMapViewProps> = ({
  vessels,
  zones,
  landingSites,
  sosAlerts,
  liveEvents,
  onOpenSosCenter,
}) => {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const layersRef = useRef<{
    amp: L.LayerGroup;
    band6nm: L.LayerGroup;
    vessels: L.LayerGroup;
    sites: L.LayerGroup;
  } | null>(null);

  const [showAmp, setShowAmp] = useState(true);
  const [showBand6nm, setShowBand6nm] = useState(true);
  const [showVessels, setShowVessels] = useState(true);
  const [showSites, setShowSites] = useState(true);
  const [selectedVessel, setSelectedVessel] = useState<Vessel | null>(vessels[1] ?? vessels[0] ?? null);
  const [selectedZone, setSelectedZone] = useState<ProtectedZone | null>(null);

  const openSosCount = sosAlerts.filter((a) => a.status === 'OUVERTE' || a.status === 'SECOURS_EN_COURS').length;
  const iuuFlagCount = vessels.filter((v) => v.status_flag === 'IUU').length;

  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [14.55, -17.15],
      zoom: 7,
      minZoom: 6,
      maxZoom: 13,
      zoomControl: true,
    });

    // Fond cartographique OpenStreetMap lumineux + fallback propre si hors ligne
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors · SenFish Sénégal',
      maxZoom: 18,
    }).addTo(map);

    // Ligne côtière sénégalaise de fallback vectoriel (Saint-Louis -> Kafountine)
    L.polyline(
      [
        [16.05, -16.48],
        [15.5, -16.58],
        [14.92, -17.11],
        [14.72, -17.45],
        [14.66, -17.44],
        [14.42, -16.96],
        [14.16, -16.83],
        [13.7, -16.71],
        [12.93, -16.75],
        [12.4, -16.74],
      ],
      { color: '#20424C', weight: 2, opacity: 0.35, dashArray: '4 4' },
    ).addTo(map);

    const groups = {
      amp: L.layerGroup().addTo(map),
      band6nm: L.layerGroup().addTo(map),
      vessels: L.layerGroup().addTo(map),
      sites: L.layerGroup().addTo(map),
    };

    layersRef.current = groups;
    mapInstanceRef.current = map;

    return () => {
      map.remove();
      mapInstanceRef.current = null;
      layersRef.current = null;
    };
  }, []);

  useEffect(() => {
    const groups = layersRef.current;
    if (!groups) return;

    // 1. 5 AMP
    groups.amp.clearLayers();
    if (showAmp) {
      zones
        .filter((z) => z.zone_type === 'AMP')
        .forEach((zone) => {
          const poly = L.polygon(zone.coordinates, {
            color: '#5E7250',
            weight: 2,
            fillColor: '#5E7250',
            fillOpacity: 0.22,
          });
          poly.bindTooltip(`${zone.name} (AMP)`, { sticky: true });
          poly.on('click', () => {
            setSelectedZone(zone);
            setSelectedVessel(null);
          });
          poly.addTo(groups.amp);
        });
    }

    // 2. Bande 6 NM
    groups.band6nm.clearLayers();
    if (showBand6nm) {
      zones
        .filter((z) => z.zone_type === 'BAND_6NM')
        .forEach((zone) => {
          const poly = L.polygon(zone.coordinates, {
            color: '#A65E32',
            weight: 2,
            dashArray: '6 5',
            fillColor: '#A65E32',
            fillOpacity: 0.13,
          });
          poly.bindTooltip(zone.name, { sticky: true });
          poly.on('click', () => {
            setSelectedZone(zone);
            setSelectedVessel(null);
          });
          poly.addTo(groups.band6nm);
        });
    }

    // 3. Débarcadères
    groups.sites.clearLayers();
    if (showSites) {
      landingSites.forEach((site) => {
        const icon = L.divIcon({
          className: 'senfish-marker-icon',
          html: `<div style="display:flex;align-items:center;gap:4px;transform:translate(-6px,-6px);">
            <span style="width:10px;height:10px;border-radius:9999px;background:#20424C;border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,0.35);"></span>
            <span style="font-size:10px;font-weight:700;color:#20424C;background:rgba(255,255,255,0.92);padding:1px 5px;border-radius:3px;border:1px solid #DDD7CD;white-space:nowrap;">${site.name}</span>
          </div>`,
        });
        L.marker([site.latitude, site.longitude], { icon }).addTo(groups.sites);
      });
    }

    // 4. Embarcations
    groups.vessels.clearLayers();
    if (showVessels) {
      vessels.forEach((vessel) => {
        if (!vessel.last_position) return;
        const isSos = vessel.status_flag === 'SOS';
        const isIuu = vessel.status_flag === 'IUU';
        const isWarn = vessel.status_flag === 'WARNING';
        const color = isSos
          ? '#B3392B'
          : isIuu
            ? '#A65E32'
            : isWarn
              ? '#A65E32'
              : vessel.vessel_type === 'CHALUTIER'
                ? '#4D818A'
                : '#2F5E6B';
        const shape = vessel.vessel_type === 'CHALUTIER' ? 'border-radius:3px;' : 'border-radius:9999px;';
        const pingHtml = isSos
          ? `<span class="animate-sos-ping" style="position:absolute;inset:-4px;border-radius:9999px;background:#B3392B;opacity:0.6;"></span>`
          : '';
        const icon = L.divIcon({
          className: 'senfish-marker-icon',
          html: `<div style="position:relative;width:24px;height:24px;display:flex;align-items:center;justify-content:center;transform:translate(-12px,-12px);cursor:pointer;">
            ${pingHtml}
            <div style="position:relative;width:16px;height:16px;background:${color};border:2.5px solid #FFFFFF;box-shadow:0 2px 6px rgba(23,28,34,0.35);${shape}"></div>
          </div>`,
        });
        const marker = L.marker(
          [vessel.last_position.latitude, vessel.last_position.longitude],
          { icon },
        );
        marker.bindTooltip(`${vessel.name} (${vessel.registration_number})`, { direction: 'top' });
        marker.on('click', () => {
          setSelectedVessel(vessel);
          setSelectedZone(null);
        });
        marker.addTo(groups.vessels);
      });
    }
  }, [zones, vessels, landingSites, showAmp, showBand6nm, showVessels, showSites]);

  const handleFocusVessel = (v: Vessel) => {
    setSelectedVessel(v);
    setSelectedZone(null);
    if (v.last_position && mapInstanceRef.current) {
      mapInstanceRef.current.flyTo([v.last_position.latitude, v.last_position.longitude], 9, {
        duration: 0.7,
      });
    }
  };

  const coastalGallery = [
    {
      src: '/images/gaal.webp',
      alt: 'Pirogues traditionnelles sénégalaises gaal colorées sur la plage de Kayar',
      title: 'Kayar · Pirogues Gaal',
      subtitle: 'Savoir-faire maritime peint à la main',
    },
    {
      src: '/images/GALLPERS.jpg',
      alt: 'Vue aérienne du littoral sénégalais et des embarcations en mer',
      title: 'Grande-Côte · Vue aérienne',
      subtitle: 'Littoral préservé & eaux côtières',
    },
    {
      src: '/images/GALFL.jpeg',
      alt: 'Pêcheurs sénégalais en mer tirant le filet sur l’Atlantique',
      title: 'Atlantique · Pêche au filet',
      subtitle: 'Veille sécurité pour chaque sortie',
    },
    {
      src: '/images/GAA.jpg',
      alt: 'Poissons frais débarqués sur un quai de pêche sénégalais',
      title: 'Débarcadère · Produits frais',
      subtitle: 'Fraîcheur suivie jusqu’au marché',
    },
  ];

  return (
    <div className="space-y-4 animate-fade-up">
      {/* Bannière d'accueil maritime lumineuse avec vagues atlantiques parallaxe */}
      <section className="overflow-hidden rounded-lg border border-[#CFE2F0] bg-gradient-to-br from-[#F0F8FD] via-[#FFFFFF] to-[#E6F4FA] shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-4 px-5 pt-5 pb-2">
          <div className="space-y-1 max-w-2xl">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E6EEF1] px-2.5 py-0.5 text-[11px] font-semibold text-[#20424C]">
              Littoral du Sénégal · Suivi temps réel
            </span>
            <h1 className="font-display text-2xl sm:text-[26px] font-bold text-[#20424C] tracking-tight leading-tight">
              Bienvenue sur le Cockpit Maritime SenFish
            </h1>
            <p className="text-xs sm:text-sm text-[#5A5855]">
              Suivez les pirogues en mer, protégez les Aires Marines Protégées et accompagnez chaque débarquement en toute sérénité.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className="rounded-md border border-[#E3BEB8] bg-[#FAEAE7] px-2.5 py-1 text-xs font-semibold text-[#B3392B]">
              {openSosCount} alerte{openSosCount > 1 ? 's' : ''} SOS
            </span>
            <span className="rounded-md border border-[#DFC4B0] bg-[#F7ECE4] px-2.5 py-1 text-xs font-semibold text-[#7A4322]">
              {iuuFlagCount} navire{iuuFlagCount > 1 ? 's' : ''} à vérifier
            </span>
          </div>
        </div>
        <OceanWaveScene variant="hero" showPirogue bottomColor="#FFFFFF" height={74} />
      </section>

      {/* Galerie côtière lumineuse — 4 vraies photos sans voile sombre */}
      <section aria-label="Galerie de la pêche sénégalaise" className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {coastalGallery.map((card) => (
          <figure
            key={card.src}
            className="coastal-card overflow-hidden rounded-lg border border-[#DDD7CD] bg-white shadow-xs"
          >
            <div className="h-40 overflow-hidden bg-[#E6EEF1]">
              <img
                src={card.src}
                alt={card.alt}
                className="h-full w-full object-cover object-center"
                loading="eager"
              />
            </div>
            <figcaption className="px-3.5 py-2.5 bg-white">
              <div className="font-display text-sm font-bold text-[#20424C] leading-snug">
                {card.title}
              </div>
              <div className="text-[11px] text-[#5A5855] mt-0.5">{card.subtitle}</div>
            </figcaption>
          </figure>
        ))}
      </section>

      {/* Bandeau d'alertes en direct */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-[#DDD7CD] bg-white px-4 py-2.5 shadow-xs">
        <div className="flex items-center gap-3 min-w-0">
          <div className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#FAEAE7] text-[#B3392B]">
            <Radio className="h-4 w-4" />
            {openSosCount > 0 && (
              <span className="absolute inset-0 rounded-full bg-[#B3392B] opacity-40 animate-sos-ping" />
            )}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-[#B3392B]">
              <span>En direct</span>
              <span className="rounded bg-[#FAEAE7] px-1.5 py-0.5 text-[11px]">
                {openSosCount} SOS actif{openSosCount > 1 ? 's' : ''}
              </span>
              <span className="rounded bg-[#F7ECE4] px-1.5 py-0.5 text-[11px] text-[#7A4322]">
                {iuuFlagCount} à contrôler
              </span>
            </div>
            <p className="truncate text-sm text-[#26282A]">
              {liveEvents[0]?.title} — <span className="text-[#5A5855]">{liveEvents[0]?.message}</span>
            </p>
          </div>
        </div>
        <button
          onClick={onOpenSosCenter}
          className="inline-flex items-center gap-1.5 rounded bg-[#B3392B] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#a52222] cursor-pointer"
        >
          <ShieldAlert className="h-3.5 w-3.5" />
          Centre Secours &amp; Contrôle
        </button>
      </div>

      {/* KPIs maritimes rapides */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-md border border-[#DDD7CD] bg-white p-3.5">
          <div className="flex items-center justify-between text-xs text-[#5A5855]">
            <span>Embarcations suivies</span>
            <Ship className="h-4 w-4 text-[#2F5E6B]" />
          </div>
          <div className="mt-1 font-display text-2xl font-bold text-[#20424C] tabular-nums">
            {vessels.length}
          </div>
          <div className="text-xs text-[#5A5855]">
            {vessels.filter((v) => v.vessel_type === 'PIROGUE').length} pirogues ·{' '}
            {vessels.filter((v) => v.vessel_type === 'CHALUTIER').length} chalutiers
          </div>
        </div>

        <div className="rounded-md border border-[#DDD7CD] bg-white p-3.5">
          <div className="flex items-center justify-between text-xs text-[#5A5855]">
            <span>Zones protégées</span>
            <Anchor className="h-4 w-4 text-[#5E7250]" />
          </div>
          <div className="mt-1 font-display text-2xl font-bold text-[#5E7250] tabular-nums">
            5 AMP
          </div>
          <div className="text-xs text-[#5A5855]">+ Bande côtière artisanale 6 NM</div>
        </div>

        <div className="rounded-md border border-[#DDD7CD] bg-white p-3.5">
          <div className="flex items-center justify-between text-xs text-[#5A5855]">
            <span>Alertes SOS ouvertes</span>
            <AlertTriangle className="h-4 w-4 text-[#B3392B]" />
          </div>
          <div className="mt-1 font-display text-2xl font-bold text-[#B3392B] tabular-nums">
            {openSosCount}
          </div>
          <div className="text-xs text-[#5A5855]">Priorité sauvetage maritime</div>
        </div>

        <div className="rounded-md border border-[#DDD7CD] bg-white p-3.5">
          <div className="flex items-center justify-between text-xs text-[#5A5855]">
            <span>État mer moyen</span>
            <Waves className="h-4 w-4 text-[#4D818A]" />
          </div>
          <div className="mt-1 font-display text-2xl font-bold text-[#26282A] tabular-nums">
            1.4 m
          </div>
          <div className="text-xs text-[#5E7250] font-medium">Houle favorable (Nord-Ouest)</div>
        </div>
      </div>

      {/* Grille principale : Carte Leaflet + Panneau contextuel */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="lg:col-span-8 flex flex-col rounded-md border border-[#DDD7CD] bg-white overflow-hidden shadow-xs">
          {/* Barre d'outils couches */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DDD7CD] bg-[#F2EFE9] px-3 py-2 text-xs">
            <div className="flex items-center gap-1.5 font-semibold text-[#20424C]">
              <Layers className="h-3.5 w-3.5" />
              Littoral Sénégal (Saint-Louis → Kafountine)
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex items-center gap-1.5 cursor-pointer rounded bg-white px-2 py-1 border border-[#DDD7CD]">
                <input
                  type="checkbox"
                  checked={showAmp}
                  onChange={(e) => setShowAmp(e.target.checked)}
                  className="accent-[#5E7250]"
                />
                <span className="h-2 w-2 rounded-full bg-[#5E7250]" />
                5 AMP
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer rounded bg-white px-2 py-1 border border-[#DDD7CD]">
                <input
                  type="checkbox"
                  checked={showBand6nm}
                  onChange={(e) => setShowBand6nm(e.target.checked)}
                  className="accent-[#A65E32]"
                />
                <span className="h-2 w-2 rounded-full bg-[#A65E32]" />
                Bande 6 NM
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer rounded bg-white px-2 py-1 border border-[#DDD7CD]">
                <input
                  type="checkbox"
                  checked={showVessels}
                  onChange={(e) => setShowVessels(e.target.checked)}
                  className="accent-[#2F5E6B]"
                />
                <span className="h-2 w-2 rounded-full bg-[#2F5E6B]" />
                Flotte
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer rounded bg-white px-2 py-1 border border-[#DDD7CD]">
                <input
                  type="checkbox"
                  checked={showSites}
                  onChange={(e) => setShowSites(e.target.checked)}
                  className="accent-[#20424C]"
                />
                7 Débarcadères
              </label>
            </div>
          </div>

          {/* Conteneur Leaflet */}
          <div ref={mapContainerRef} className="h-[480px] w-full z-0" />

          {/* Légende bas de carte */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#DDD7CD] bg-[#FAF8F4] px-3 py-1.5 text-[11px] text-[#5A5855]">
            <div className="flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-full bg-[#2F5E6B]" /> Pirogue
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-sm bg-[#4D818A]" /> Chalutier
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-full bg-[#B3392B]" /> SOS actif
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-sm bg-[#A65E32]" /> À contrôler
              </span>
            </div>
            <span className="text-[11px] text-[#8F887F]">Aires Marines Protégées du Sénégal</span>
          </div>
        </div>

        {/* Panneau latéral contextuel */}
        <div className="lg:col-span-4 flex flex-col gap-3">
          {selectedVessel ? (
            <div className="rounded-md border border-[#DDD7CD] bg-white p-4 shadow-xs">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="inline-flex items-center gap-1 rounded bg-[#E6EEF1] px-2 py-0.5 text-[11px] font-semibold text-[#20424C]">
                    {VESSEL_TYPE_LABELS[selectedVessel.vessel_type]}
                  </span>
                  <h3 className="mt-1.5 font-display text-lg font-bold text-[#26282A]">
                    {selectedVessel.name}
                  </h3>
                  <p className="font-mono text-xs text-[#5A5855]">
                    {selectedVessel.registration_number} · Port : {selectedVessel.home_port_code}
                  </p>
                </div>
                <span
                  className={`rounded px-2 py-0.5 text-xs font-bold ${
                    selectedVessel.status_flag === 'SOS'
                      ? 'bg-[#FAEAE7] text-[#B3392B]'
                      : selectedVessel.status_flag === 'IUU'
                        ? 'bg-[#F7ECE4] text-[#A65E32]'
                        : selectedVessel.status_flag === 'WARNING'
                          ? 'bg-[#F7ECE4] text-[#7A4322]'
                          : 'bg-[#EAF0E5] text-[#5E7250]'
                  }`}
                >
                  {VESSEL_STATUS_LABELS[selectedVessel.status_flag || 'OK'] || 'En mer'}
                </span>
              </div>

              {selectedVessel.last_position && (
                <div className="mt-3 grid grid-cols-2 gap-2 rounded bg-[#FAF8F4] p-2.5 text-xs">
                  <div>
                    <div className="text-[#5A5855]">Latitude / Longitude</div>
                    <div className="font-mono font-semibold text-[#26282A]">
                      {selectedVessel.last_position.latitude.toFixed(3)}°N,{' '}
                      {selectedVessel.last_position.longitude.toFixed(3)}°
                    </div>
                  </div>
                  <div>
                    <div className="text-[#5A5855]">Vitesse / Cap</div>
                    <div className="font-mono font-semibold text-[#26282A]">
                      {selectedVessel.last_position.speed_knots} kt ·{' '}
                      {selectedVessel.last_position.heading_deg}°
                    </div>
                  </div>
                  <div>
                    <div className="text-[#5A5855]">Batterie balise</div>
                    <div className="font-mono font-semibold text-[#26282A]">
                      {selectedVessel.last_position.battery_pct ?? 100}%
                    </div>
                  </div>
                  <div>
                    <div className="text-[#5A5855]">Dernière trame</div>
                    <div className="font-mono text-[#26282A]">
                      {formatUtcTime(selectedVessel.last_position.recorded_at)}
                    </div>
                  </div>
                </div>
              )}

              <div className="mt-3 flex items-center justify-between text-xs text-[#5A5855] border-t border-[#E8E3DA] pt-2.5">
                <span>Longueur : {selectedVessel.length_m} m</span>
                <span>Équipage : {selectedVessel.crew_capacity} pers.</span>
                <span>Autonomie : {selectedVessel.max_range_nm} NM</span>
              </div>
            </div>
          ) : selectedZone ? (
            <div className="rounded-md border border-[#DDD7CD] bg-white p-4 shadow-xs">
              <div className="flex items-center gap-2">
                <Compass className="h-4 w-4 text-[#5E7250]" />
                <span className="text-xs font-semibold uppercase tracking-wide text-[#5E7250]">
                  {selectedZone.zone_type === 'AMP' ? 'Aire Marine Protégée' : 'Zone Réglementaire'}
                </span>
              </div>
              <h3 className="mt-1 font-display text-lg font-bold text-[#26282A]">
                {selectedZone.name}
              </h3>
              <p className="mt-1.5 text-sm text-[#5A5855]">{selectedZone.description}</p>
              <div className="mt-3 text-xs text-[#5A5855]">
                Interdit aux :{' '}
                <span className="font-mono font-semibold text-[#B3392B]">
                  {selectedZone.prohibited_vessel_types.join(', ')}
                </span>
              </div>
            </div>
          ) : null}

          {/* Carte photo lumineuse — Culture maritime sénégalaise */}
          <div className="coastal-card overflow-hidden rounded-md border border-[#DDD7CD] bg-white shadow-xs">
            <div className="h-36 overflow-hidden">
              <img
                src="/images/GALLPERS.jpg"
                alt="Débarquement aérien d'une pirogue sénégalaise chargée de poissons"
                className="h-full w-full object-cover object-center"
              />
            </div>
            <div className="flex items-center justify-between px-3 py-2 bg-white">
              <div>
                <div className="font-display text-xs font-bold text-[#20424C]">
                  Pêche artisanale &amp; veille côtière
                </div>
                <div className="text-[11px] text-[#5A5855]">Littoral de Saint-Louis à Kafountine</div>
              </div>
              <span className="rounded bg-[#EAF0E5] px-2 py-0.5 text-[10px] font-semibold text-[#5E7250]">
                5 AMP
              </span>
            </div>
          </div>

          {/* Liste rapide de la flotte */}
          <div className="flex-1 rounded-md border border-[#DDD7CD] bg-white overflow-hidden shadow-xs">
            <div className="flex items-center justify-between border-b border-[#DDD7CD] bg-[#F2EFE9] px-3 py-2 text-xs font-semibold text-[#20424C]">
              <span className="inline-flex items-center gap-1.5">
                <Navigation className="h-3.5 w-3.5" />
                Positions actives ({vessels.length})
              </span>
              <span className="font-mono text-[10px] text-[#5A5855]">Cliquer pour centrer</span>
            </div>
            <div className="divide-y divide-[#E8E3DA] max-h-[300px] overflow-y-auto">
              {vessels.map((v) => {
                const isSelected = selectedVessel?.id === v.id;
                return (
                  <button
                    key={v.id}
                    onClick={() => handleFocusVessel(v)}
                    className={`w-full flex items-center justify-between px-3 py-2.5 text-left transition cursor-pointer ${
                      isSelected ? 'bg-[#E6EEF1]/70' : 'hover:bg-[#FAF8F4]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold text-[#26282A]">{v.name}</div>
                      <div className="font-mono text-[11px] text-[#5A5855]">
                        {v.registration_number} · {VESSEL_TYPE_LABELS[v.vessel_type]}
                      </div>
                    </div>
                    <span
                      className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                        v.status_flag === 'SOS'
                          ? 'bg-[#FAEAE7] text-[#B3392B]'
                          : v.status_flag === 'IUU'
                            ? 'bg-[#F7ECE4] text-[#A65E32]'
                            : v.status_flag === 'WARNING'
                              ? 'bg-[#F7ECE4] text-[#7A4322]'
                              : 'bg-[#EAF0E5] text-[#5E7250]'
                      }`}
                    >
                      {v.status_flag === 'SOS'
                        ? 'SOS'
                        : v.status_flag === 'IUU'
                          ? 'À contrôler'
                          : v.status_flag === 'WARNING'
                            ? 'Vigilance'
                            : 'En mer'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
