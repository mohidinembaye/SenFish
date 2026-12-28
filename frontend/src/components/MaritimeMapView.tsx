import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import {
  AlertTriangle,
  Anchor,
  Compass,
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
import { PageHeroBanner } from './PageHeroBanner';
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

  const openSosCount = sosAlerts.filter(
    (a) => a.status === 'OUVERTE' || a.status === 'SECOURS_EN_COURS',
  ).length;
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

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors · SenFish Sénégal',
      maxZoom: 18,
    }).addTo(map);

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
          html: `<div style="display:flex;align-items:center;gap:5px;transform:translate(-6px,-6px);">
            <span style="width:10px;height:10px;border-radius:9999px;background:#20424C;border:2px solid #FAF8F4;box-shadow:0 2px 6px rgba(32,66,76,0.35);"></span>
            <span style="font-size:10px;font-weight:700;color:#20424C;background:rgba(250,248,244,0.95);padding:2px 7px;border-radius:9999px;border:1px solid #DDD7CD;white-space:nowrap;">${site.name}</span>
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
          : isIuu || isWarn
            ? '#A65E32'
            : vessel.vessel_type === 'CHALUTIER'
              ? '#4D818A'
              : '#2F5E6B';
        const shape =
          vessel.vessel_type === 'CHALUTIER' ? 'border-radius:4px;' : 'border-radius:9999px;';
        const pingHtml = isSos
          ? `<span class="animate-sos-ping" style="position:absolute;inset:-5px;border-radius:9999px;background:#B3392B;opacity:0.55;"></span>`
          : '';
        const icon = L.divIcon({
          className: 'senfish-marker-icon',
          html: `<div style="position:relative;width:26px;height:26px;display:flex;align-items:center;justify-content:center;transform:translate(-13px,-13px);cursor:pointer;">
            ${pingHtml}
            <div style="position:relative;width:16px;height:16px;background:${color};border:2.5px solid #FAF8F4;box-shadow:0 2px 8px rgba(38,40,42,0.32);${shape}"></div>
          </div>`,
        });
        const marker = L.marker(
          [vessel.last_position.latitude, vessel.last_position.longitude],
          { icon },
        );
        marker.bindTooltip(`${vessel.name} · ${vessel.registration_number}`, { direction: 'top' });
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
      src: '/images/saint-louis-flotte.jpg',
      alt: 'Flotte de pirogues pavoisées à Saint-Louis du Sénégal',
      title: 'Saint-Louis · Flotte pavoisée',
      subtitle: 'Pirogues traditionnelles au repos dans le fleuve',
    },
    {
      src: '/images/kayar-port.jpg',
      alt: 'Port de pêche artisanale de Kayar sur la Grande-Côte',
      title: 'Kayar · Plage des pêcheurs',
      subtitle: 'Premier centre de pêche artisanale du Sénégal',
    },
    {
      src: '/images/mbour-sechage.jpg',
      alt: 'Femmes transformatrices préparant le poisson artisanal à Mbour',
      title: 'Mbour · Transformation locale',
      subtitle: 'Savoir-faire des femmes transformatrices (GIE)',
    },
    {
      src: '/images/gaal.webp',
      alt: 'Pirogue traditionnelle sénégalaise gaal peinte à la main',
      title: 'Pirogue Gaal',
      subtitle: 'Savoir-faire maritime peint à la main',
    },
    {
      src: '/images/GALLPERS.jpg',
      alt: 'Vue aérienne du littoral sénégalais et des embarcations en mer',
      title: 'Grande-Côte · Vue aérienne',
      subtitle: 'Débarquement collectif dans les vagues',
    },
    {
      src: '/images/GALFL.jpeg',
      alt: 'Pêcheurs sénégalais en mer tirant le filet sur l’Atlantique',
      title: 'Atlantique · Pêche au filet',
      subtitle: 'Veille sécurité pour chaque sortie',
    },
  ];

  const vesselStatusTone = (status?: string) => {
    if (status === 'SOS') return 'bg-[#B3392B]/10 text-[#B3392B] border-[#B3392B]/25';
    if (status === 'IUU' || status === 'WARNING') {
      return 'bg-[#A65E32]/10 text-[#A65E32] border-[#A65E32]/25';
    }
    return 'bg-[#5E7250]/10 text-[#5E7250] border-[#5E7250]/25';
  };

  const vesselStatusShort = (status?: string) => {
    if (status === 'SOS') return 'SOS actif';
    if (status === 'IUU') return 'À vérifier';
    if (status === 'WARNING') return 'Vigilance';
    return 'En mer';
  };

  const layerToggles = [
    {
      id: 'amp',
      label: '5 Aires Marines Protégées',
      dot: '#5E7250',
      active: showAmp,
      toggle: () => setShowAmp((v) => !v),
    },
    {
      id: 'band6nm',
      label: 'Bande artisanale 6 NM',
      dot: '#A65E32',
      active: showBand6nm,
      toggle: () => setShowBand6nm((v) => !v),
    },
    {
      id: 'vessels',
      label: `Flotte (${vessels.length})`,
      dot: '#2F5E6B',
      active: showVessels,
      toggle: () => setShowVessels((v) => !v),
    },
    {
      id: 'sites',
      label: `${landingSites.length} Débarcadères`,
      dot: '#20424C',
      active: showSites,
      toggle: () => setShowSites((v) => !v),
    },
  ];

  return (
    <div className="space-y-8 animate-editorial-in pb-8">
      {/* En-tête cinématographique avec photo aérienne GALLPERS.jpg en arrière-plan + vagues Canvas */}
      <PageHeroBanner
        imageSrc="/images/GALLPERS.jpg"
        imageAlt="Vue aérienne de pirogues sénégalaises sur l'Atlantique"
        objectPosition="center 45%"
        badge="Littoral du Sénégal · De Saint-Louis à Kafountine"
        title="Carte vivante de nos eaux"
        subtitle="Suivez les pirogues en mer, préservez les aires marines protégées et accompagnez chaque retour au quai en toute sérénité."
        showPirogue
        aside={
          <div className="grid grid-cols-2 sm:flex sm:items-center gap-3 shrink-0">
            <div className="rounded-2xl border border-white/20 bg-[#071419]/65 px-4 py-3 backdrop-blur-md min-w-[104px]">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#D6E4E9]">
                <Ship className="h-3.5 w-3.5 text-[#9DD1DD]" />
                Flotte
              </div>
              <div className="mt-0.5 font-display text-2xl font-semibold text-white tabular-nums">
                {vessels.length}
              </div>
            </div>
            <div className="rounded-2xl border border-white/20 bg-[#071419]/65 px-4 py-3 backdrop-blur-md min-w-[104px]">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#D6E4E9]">
                <Anchor className="h-3.5 w-3.5 text-[#B4D69E]" />
                Protégées
              </div>
              <div className="mt-0.5 font-display text-2xl font-semibold text-[#B4D69E] tabular-nums">
                5 AMP
              </div>
            </div>
            <div className="rounded-2xl border border-white/20 bg-[#071419]/65 px-4 py-3 backdrop-blur-md min-w-[104px]">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#D6E4E9]">
                <AlertTriangle className="h-3.5 w-3.5 text-[#FF9C90]" />
                Urgences
              </div>
              <div className="mt-0.5 font-display text-2xl font-semibold text-[#FF9C90] tabular-nums">
                {openSosCount}
              </div>
            </div>
            <div className="rounded-2xl border border-white/20 bg-[#071419]/65 px-4 py-3 backdrop-blur-md min-w-[104px]">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#D6E4E9]">
                <Waves className="h-3.5 w-3.5 text-[#9DD1DD]" />
                Houle
              </div>
              <div className="mt-0.5 font-display text-2xl font-semibold text-white tabular-nums">
                1,4 m
              </div>
            </div>
          </div>
        }
      />

      {/* Bandeau d'alerte discret en direct */}
      {liveEvents[0] && (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-2xl border border-[#E8E3DA] bg-[#F2EFE9] px-5 py-3.5">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#B3392B]/12 text-[#B3392B]">
              <Radio className="h-4 w-4" />
              {openSosCount > 0 && (
                <span className="absolute inset-0 rounded-full bg-[#B3392B] opacity-30 animate-sos-ping" />
              )}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold text-[#B3392B]">
                <span className="uppercase tracking-wider">En direct</span>
                {openSosCount > 0 && (
                  <span className="rounded-full bg-white px-2.5 py-0.5 border border-[#B3392B]/20">
                    {openSosCount} appel{openSosCount > 1 ? 's' : ''} SOS
                  </span>
                )}
                {iuuFlagCount > 0 && (
                  <span className="rounded-full bg-white px-2.5 py-0.5 border border-[#A65E32]/25 text-[#A65E32]">
                    {iuuFlagCount} à vérifier
                  </span>
                )}
              </div>
              <p className="truncate text-sm text-[#26282A] mt-0.5">
                <span className="font-semibold">{liveEvents[0].title}</span>{' '}
                <span className="text-[#5A5855]">— {liveEvents[0].message}</span>
              </p>
            </div>
          </div>

          <button
            onClick={onOpenSosCenter}
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-full bg-[#B3392B] px-5 py-2.5 text-xs font-semibold text-white transition hover:bg-[#992F23] cursor-pointer"
          >
            <ShieldAlert className="h-3.5 w-3.5" />
            Ouvrir le centre de secours
          </button>
        </div>
      )}

      {/* Espace carte principale : pilules de couches au-dessus + carte 8/12 + panneau unique 4/12 */}
      <section className="space-y-4">
        {/* Pilules de filtres de couches alignées proprement au-dessus de la carte */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2 overflow-x-auto pb-1 sm:pb-0">
            {layerToggles.map((layer) => (
              <button
                key={layer.id}
                type="button"
                onClick={layer.toggle}
                aria-pressed={layer.active}
                className={`inline-flex shrink-0 items-center gap-2 rounded-full border px-4 py-2 text-xs font-semibold transition cursor-pointer ${
                  layer.active
                    ? 'border-[#20424C] bg-[#20424C] text-[#FAF8F4] shadow-xs'
                    : 'border-[#DDD7CD] bg-white text-[#5A5855] hover:border-[#4D818A] hover:text-[#20424C]'
                }`}
              >
                <span
                  className="h-2.5 w-2.5 rounded-full ring-2 ring-white/40"
                  style={{ backgroundColor: layer.dot }}
                />
                {layer.label}
              </button>
            ))}
          </div>

          <p className="hidden xl:block text-xs text-[#5A5855]">
            Cliquez sur une embarcation ou une zone pour afficher ses détails.
          </p>
        </div>

        {/* Grille 8/12 Carte Leaflet + 4/12 Panneau latéral unique épuré */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-8 flex flex-col overflow-hidden rounded-3xl border border-[#DDD7CD] bg-white shadow-xs">
            <div
              id="maritime-map"
              ref={mapContainerRef}
              className="h-[460px] sm:h-[520px] lg:h-[580px] w-full z-0"
            />

            {/* Légende subtile en bas de carte */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E8E3DA] bg-[#FAF8F4] px-5 py-3 text-xs text-[#5A5855]">
              <div className="flex flex-wrap items-center gap-4">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#2F5E6B]" /> Pirogue
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm bg-[#4D818A]" /> Chalutier
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#B3392B]" /> Détresse SOS
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm bg-[#A65E32]" /> À vérifier
                </span>
              </div>
              <span className="text-[11px] text-[#5A5855]/80">
                Suivi côtier sénégalais
              </span>
            </div>
          </div>

          {/* Panneau latéral unique épuré */}
          <aside className="lg:col-span-4 flex flex-col overflow-hidden rounded-3xl border border-[#DDD7CD] bg-white shadow-xs lg:h-[626px]">
            {/* Détail du navire ou de la zone sélectionnée */}
            <div className="p-6 border-b border-[#E8E3DA] bg-[#FAF8F4]/60">
              {selectedVessel ? (
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <span className="inline-flex items-center rounded-full bg-[#F2EFE9] border border-[#DDD7CD] px-2.5 py-0.5 text-[11px] font-semibold text-[#20424C]">
                        {VESSEL_TYPE_LABELS[selectedVessel.vessel_type]}
                      </span>
                      <h2 className="mt-2 font-display text-xl font-semibold text-[#20424C] leading-snug truncate">
                        {selectedVessel.name}
                      </h2>
                      <p className="text-xs text-[#5A5855] mt-0.5">
                        {selectedVessel.registration_number} · Port d&apos;attache {selectedVessel.home_port_code}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded-full border px-3 py-1 text-[11px] font-semibold ${vesselStatusTone(selectedVessel.status_flag)}`}
                    >
                      {VESSEL_STATUS_LABELS[selectedVessel.status_flag || 'OK'] || 'En mer'}
                    </span>
                  </div>

                  {selectedVessel.last_position && (
                    <div className="grid grid-cols-2 gap-3">
                      <div className="rounded-2xl border border-[#E8E3DA] bg-white px-3.5 py-2.5">
                        <div className="text-[11px] text-[#5A5855]">Position</div>
                        <div className="mt-0.5 text-xs font-semibold text-[#26282A] tabular-nums">
                          {selectedVessel.last_position.latitude.toFixed(3)}°N,{' '}
                          {selectedVessel.last_position.longitude.toFixed(3)}°
                        </div>
                      </div>
                      <div className="rounded-2xl border border-[#E8E3DA] bg-white px-3.5 py-2.5">
                        <div className="text-[11px] text-[#5A5855]">Vitesse &amp; cap</div>
                        <div className="mt-0.5 text-xs font-semibold text-[#26282A] tabular-nums">
                          {selectedVessel.last_position.speed_knots} nœuds ·{' '}
                          {selectedVessel.last_position.heading_deg}°
                        </div>
                      </div>
                      <div className="rounded-2xl border border-[#E8E3DA] bg-white px-3.5 py-2.5">
                        <div className="text-[11px] text-[#5A5855]">Batterie balise</div>
                        <div className="mt-0.5 text-xs font-semibold text-[#26282A] tabular-nums">
                          {selectedVessel.last_position.battery_pct ?? 100}%
                        </div>
                      </div>
                      <div className="rounded-2xl border border-[#E8E3DA] bg-white px-3.5 py-2.5">
                        <div className="text-[11px] text-[#5A5855]">Dernier signal</div>
                        <div className="mt-0.5 text-xs font-semibold text-[#26282A] tabular-nums">
                          {formatUtcTime(selectedVessel.last_position.recorded_at)}
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="flex items-center justify-between text-xs text-[#5A5855] pt-1">
                    <span>{selectedVessel.length_m} m</span>
                    <span className="h-1 w-1 rounded-full bg-[#DDD7CD]" />
                    <span>{selectedVessel.crew_capacity} marins</span>
                    <span className="h-1 w-1 rounded-full bg-[#DDD7CD]" />
                    <span>Autonomie {selectedVessel.max_range_nm} NM</span>
                  </div>
                </div>
              ) : selectedZone ? (
                <div className="space-y-3">
                  <div className="inline-flex items-center gap-1.5 rounded-full bg-[#5E7250]/10 px-3 py-1 text-[11px] font-semibold text-[#5E7250]">
                    <Compass className="h-3.5 w-3.5" />
                    {selectedZone.zone_type === 'AMP' ? 'Aire Marine Protégée' : 'Zone côtière réservée'}
                  </div>
                  <h2 className="font-display text-xl font-semibold text-[#20424C] leading-snug">
                    {selectedZone.name}
                  </h2>
                  <p className="text-sm text-[#5A5855] leading-relaxed">{selectedZone.description}</p>
                  <div className="rounded-2xl border border-[#E8E3DA] bg-white px-3.5 py-2.5 text-xs text-[#5A5855]">
                    Accès interdit aux :{' '}
                    <span className="font-semibold text-[#B3392B]">
                      {selectedZone.prohibited_vessel_types
                        .map((type) => VESSEL_TYPE_LABELS[type] ?? type)
                        .join(', ')}
                    </span>
                  </div>
                </div>
              ) : (
                <p className="text-sm text-[#5A5855]">
                  Sélectionnez une embarcation dans la liste ou directement sur la carte.
                </p>
              )}
            </div>

            {/* Liste fluide des embarcations */}
            <div className="flex items-center justify-between px-6 py-3.5 border-b border-[#E8E3DA] bg-white">
              <span className="inline-flex items-center gap-2 text-xs font-semibold text-[#20424C]">
                <Navigation className="h-3.5 w-3.5 text-[#4D818A]" />
                Embarcations en mer
              </span>
              <span className="rounded-full bg-[#F2EFE9] px-2.5 py-0.5 text-[11px] font-semibold text-[#5A5855] tabular-nums">
                {vessels.length}
              </span>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-[#E8E3DA] px-3 py-2">
              {vessels.map((v) => {
                const isSelected = selectedVessel?.id === v.id;
                return (
                  <button
                    key={v.id}
                    onClick={() => handleFocusVessel(v)}
                    className={`w-full flex items-center justify-between gap-3 rounded-2xl px-3.5 py-3 my-0.5 text-left transition cursor-pointer ${
                      isSelected
                        ? 'bg-[#2F5E6B]/10 text-[#20424C]'
                        : 'hover:bg-[#FAF8F4]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold text-[#26282A]">{v.name}</div>
                      <div className="text-xs text-[#5A5855] mt-0.5">
                        {VESSEL_TYPE_LABELS[v.vessel_type]} · {v.registration_number}
                      </div>
                    </div>
                    <span
                      className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${vesselStatusTone(v.status_flag)}`}
                    >
                      {vesselStatusShort(v.status_flag)}
                    </span>
                  </button>
                );
              })}
            </div>
          </aside>
        </div>
      </section>

      {/* Galerie côtière propre en dessous avec des espacements parfaits */}
      <section aria-label="Galerie de la pêche sénégalaise" className="space-y-5 pt-2">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="font-display text-2xl font-semibold text-[#20424C]">
              Regards sur le littoral sénégalais
            </h2>
            <p className="text-sm text-[#5A5855] mt-1">
              Des plages de Kayar aux quais de la Petite-Côte, la pêche artisanale fait vivre tout le pays.
            </p>
          </div>
          <span className="text-xs font-medium text-[#5A5855]">
            Photographies de terrain · Sénégal
          </span>
        </div>

        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {coastalGallery.map((card) => (
            <figure
              key={card.src}
              className="coastal-card group overflow-hidden rounded-2xl border border-[#DDD7CD] bg-white shadow-xs transition duration-300 hover:-translate-y-0.5 hover:shadow-md"
            >
              <div className="aspect-[4/3] overflow-hidden bg-[#F2EFE9]">
                <img
                  src={card.src}
                  alt={card.alt}
                  className="h-full w-full object-cover object-center transition duration-500 group-hover:scale-[1.03]"
                  loading="eager"
                />
              </div>
              <figcaption className="p-4 sm:p-5 bg-white">
                <div className="font-display text-base font-semibold text-[#20424C] leading-snug">
                  {card.title}
                </div>
                <div className="text-xs text-[#5A5855] mt-1 leading-relaxed">
                  {card.subtitle}
                </div>
              </figcaption>
            </figure>
          ))}
        </div>
      </section>
    </div>
  );
};
