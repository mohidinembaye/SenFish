import React, { useState } from 'react';
import {
  AlertOctagon,
  CheckCircle2,
  LifeBuoy,
  MapPin,
  Search,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import type {
  IuuAlert,
  IuuAlertType,
  IuuStatus,
  SafetyAnomaly,
  SosAlert,
  SosStatus,
  UserRole,
} from '../types/senfish';
import { formatUtcTime } from '../services/api';
import {
  ANOMALY_TYPE_LABELS,
  IUU_STATUS_LABELS,
  IUU_TYPE_LABELS,
  ROLE_LABELS,
  SOS_STATUS_LABELS,
  VESSEL_TYPE_LABELS,
} from '../utils/labels';

interface SosIuuViewProps {
  role: UserRole;
  sosAlerts: SosAlert[];
  safetyAnomalies: SafetyAnomaly[];
  iuuAlerts: IuuAlert[];
  onUpdateSos: (id: string, status: SosStatus, note: string) => void;
  onUpdateIuu: (id: string, status: IuuStatus, note: string) => void;
}

type ActiveTab = 'SOS' | 'ANOMALIES' | 'IUU';

const SOS_BADGE: Record<SosStatus, string> = {
  OUVERTE: 'bg-[#B3392B]/12 text-[#B3392B] border-[#B3392B]/25',
  ACQUITTEE: 'bg-[#A65E32]/12 text-[#A65E32] border-[#A65E32]/25',
  SECOURS_EN_COURS: 'bg-[#2F5E6B]/12 text-[#20424C] border-[#2F5E6B]/25',
  RESOLUE: 'bg-[#5E7250]/12 text-[#5E7250] border-[#5E7250]/25',
  FAUSSE_ALERTE: 'bg-[#E8E3DA] text-[#5A5855] border-[#DDD7CD]',
};

const IUU_BADGE: Record<IuuStatus, string> = {
  DETECTEE: 'bg-[#B3392B]/12 text-[#B3392B] border-[#B3392B]/25',
  EN_ENQUETE: 'bg-[#A65E32]/12 text-[#A65E32] border-[#A65E32]/25',
  CONFIRMEE_INFRACTION: 'bg-[#B3392B] text-white border-[#B3392B]',
  FAUSSE_ALERTE: 'bg-[#E8E3DA] text-[#5A5855] border-[#DDD7CD]',
};

const TRIGGER_SOURCE_LABELS: Record<string, string> = {
  BALISE_SOS: 'Bouton de détresse',
  MANUEL: 'Signalement manuel',
  AUTO_ANOMALIE: 'Détection automatique',
  BEACON_BUTTON: 'Bouton de détresse',
  MANUAL: 'Signalement manuel',
  MOBILE_APP: 'Application embarquée',
  IOT_BEACON: 'Balise embarquée',
};

const POSITION_SOURCE_LABELS: Record<string, string> = {
  GPS_LIVE: 'position en direct',
  LAST_KNOWN: 'dernière position connue',
  LAST_KNOWN_GPS: 'dernière position connue',
  ESTIMATED: 'position estimée',
  MANUAL: 'position indiquée',
};

const EVIDENCE_KEY_LABELS: Record<string, string> = {
  speed_knots: 'Vitesse',
  distance_shore_nm: 'Distance côte',
  duration_min: 'Durée',
  silence_minutes: 'Silence radio',
  heading_change_deg: 'Changement de cap',
  zone_type: 'Type de zone',
  vessel_type: 'Navire',
  implied_speed_knots: 'Vitesse estimée',
  distance_km: 'Écart',
};

const formatEvidenceLabel = (key: string) =>
  EVIDENCE_KEY_LABELS[key] ?? key.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

export const SosIuuView: React.FC<SosIuuViewProps> = ({
  role,
  sosAlerts,
  safetyAnomalies,
  iuuAlerts,
  onUpdateSos,
  onUpdateIuu,
}) => {
  const [activeTab, setActiveTab] = useState<ActiveTab>('SOS');
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [iuuFilter, setIuuFilter] = useState<IuuAlertType | 'ALL'>('ALL');
  const [validationError, setValidationError] = useState<string | null>(null);

  const canAct = role === 'AUTORITE_MARITIME' || role === 'ADMIN';

  const openSosCount = sosAlerts.filter(
    (s) => s.status === 'OUVERTE' || s.status === 'ACQUITTEE' || s.status === 'SECOURS_EN_COURS',
  ).length;
  const openIuuCount = iuuAlerts.filter(
    (a) => a.status === 'DETECTEE' || a.status === 'EN_ENQUETE',
  ).length;

  const handleSosAction = (alert: SosAlert, next: SosStatus) => {
    const note = (notes[alert.id] || '').trim();
    if (next === 'FAUSSE_ALERTE' && !note) {
      setValidationError(
        'Merci d’indiquer un motif avant de classer ce signalement comme fausse alerte.',
      );
      return;
    }
    setValidationError(null);
    onUpdateSos(alert.id, next, note);
  };

  const handleIuuAction = (alert: IuuAlert, next: IuuStatus) => {
    const note = (notes[alert.id] || '').trim();
    if ((next === 'CONFIRMEE_INFRACTION' || next === 'FAUSSE_ALERTE') && !note) {
      setValidationError(
        `Merci d’ajouter une conclusion d’enquête avant de clôturer le dossier ${alert.vessel_name}.`,
      );
      return;
    }
    setValidationError(null);
    onUpdateIuu(alert.id, next, note);
  };

  const filteredIuu =
    iuuFilter === 'ALL' ? iuuAlerts : iuuAlerts.filter((a) => a.alert_type === iuuFilter);

  const tabs: { id: ActiveTab; label: string; count: number; icon: React.ReactNode; tone: string }[] = [
    {
      id: 'SOS',
      label: 'Alertes de détresse',
      count: sosAlerts.length,
      icon: <LifeBuoy className="h-4 w-4" />,
      tone: 'text-[#B3392B]',
    },
    {
      id: 'ANOMALIES',
      label: 'Situations inhabituelles',
      count: safetyAnomalies.length,
      icon: <AlertOctagon className="h-4 w-4" />,
      tone: 'text-[#A65E32]',
    },
    {
      id: 'IUU',
      label: 'Surveillance côtière',
      count: iuuAlerts.length,
      icon: <ShieldAlert className="h-4 w-4" />,
      tone: 'text-[#20424C]',
    },
  ];

  return (
    <div className="space-y-8 animate-fade-up">
      {/* En-tête éditorial split lumineux avec photo HD GALFL.jpeg */}
      <section className="overflow-hidden rounded-3xl border border-[#DDD7CD] bg-white shadow-xs">
        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-7 flex flex-col justify-center gap-6 p-6 sm:p-8 lg:p-10">
            <div className="space-y-3">
              <span className="inline-flex w-fit items-center gap-2 rounded-full border border-[#B3392B]/20 bg-[#B3392B]/8 px-3.5 py-1 text-[11px] font-semibold tracking-wide text-[#B3392B]">
                Veille maritime 24h/24
              </span>
              <h1 className="font-display text-3xl sm:text-4xl font-semibold leading-[1.15] text-[#20424C]">
                Secours en mer &amp; protection des eaux
              </h1>
              <p className="text-sm sm:text-[15px] text-[#5A5855] leading-relaxed max-w-xl">
                Coordonnez les appels à l&apos;aide en direct, suivez les situations inhabituelles au large et veillez au respect des zones réservées aux pêcheurs artisans.
              </p>
            </div>

            {/* Chiffres clés harmonieux */}
            <div className="grid grid-cols-3 gap-3 max-w-lg">
              <div className="rounded-2xl border border-[#E8E3DA] bg-[#FAF8F4] px-4 py-3">
                <div className="text-[11px] font-medium text-[#5A5855]">SOS actifs</div>
                <div className="mt-0.5 font-display text-2xl font-semibold text-[#B3392B] tabular-nums">
                  {openSosCount}
                </div>
              </div>
              <div className="rounded-2xl border border-[#E8E3DA] bg-[#FAF8F4] px-4 py-3">
                <div className="text-[11px] font-medium text-[#5A5855]">À surveiller</div>
                <div className="mt-0.5 font-display text-2xl font-semibold text-[#A65E32] tabular-nums">
                  {safetyAnomalies.length}
                </div>
              </div>
              <div className="rounded-2xl border border-[#E8E3DA] bg-[#FAF8F4] px-4 py-3">
                <div className="text-[11px] font-medium text-[#5A5855]">Dossiers ouverts</div>
                <div className="mt-0.5 font-display text-2xl font-semibold text-[#20424C] tabular-nums">
                  {openIuuCount}
                </div>
              </div>
            </div>

            {!canAct && (
              <div className="inline-flex w-fit items-center rounded-2xl border border-[#A65E32]/25 bg-[#A65E32]/8 px-4 py-2 text-xs font-medium text-[#A65E32]">
                Mode consultation ({ROLE_LABELS[role]}) — Seules les autorités maritimes peuvent mettre à jour une intervention.
              </div>
            )}
          </div>

          <div className="lg:col-span-5 h-60 lg:h-auto lg:min-h-[280px] overflow-hidden bg-[#F2EFE9]">
            <img
              src="/images/GALFL.jpeg"
              alt="Pêcheurs sénégalais en mer tirant le filet sur l'Atlantique"
              className="h-full w-full object-cover object-[center_30%]"
            />
          </div>
        </div>
      </section>

      {/* Sélection par onglets pilules */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div
          role="tablist"
          aria-label="Sections de veille maritime"
          className="inline-flex flex-wrap items-center gap-1.5 rounded-full border border-[#DDD7CD] bg-[#F2EFE9] p-1.5"
        >
          {tabs.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                type="button"
                aria-selected={isActive}
                onClick={() => {
                  setActiveTab(tab.id);
                  setValidationError(null);
                }}
                className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs sm:text-sm font-semibold transition cursor-pointer ${
                  isActive
                    ? 'bg-white text-[#20424C] shadow-xs'
                    : 'text-[#5A5855] hover:text-[#20424C]'
                }`}
              >
                <span className={isActive ? tab.tone : 'text-[#5A5855]/70'}>{tab.icon}</span>
                <span>{tab.label}</span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
                    isActive
                      ? 'bg-[#F2EFE9] text-[#20424C]'
                      : 'bg-white/70 text-[#5A5855]'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        <p className="text-xs text-[#5A5855]">
          {activeTab === 'SOS'
            ? 'Priorité absolue au sauvetage des équipages.'
            : activeTab === 'ANOMALIES'
              ? 'Signaux détectés automatiquement au large.'
              : 'Protection des zones artisanales et aires marines.'}
        </p>
      </div>

      {/* Bannière d'erreur de validation */}
      {validationError && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#B3392B]/35 bg-[#B3392B]/8 px-5 py-3.5 text-sm text-[#B3392B]">
          <span className="inline-flex items-center gap-2 font-medium">
            <AlertOctagon className="h-4 w-4 shrink-0" />
            {validationError}
          </span>
          <button
            onClick={() => setValidationError(null)}
            className="rounded-full border border-[#B3392B]/30 bg-white px-3 py-1 text-xs font-semibold hover:bg-[#FAF8F4] cursor-pointer"
          >
            Fermer
          </button>
        </div>
      )}

      {/* Onglet 1 : Alertes de détresse */}
      {activeTab === 'SOS' && (
        <section className="space-y-4">
          {sosAlerts.map((sos) => {
            const isClosed = sos.status === 'RESOLUE' || sos.status === 'FAUSSE_ALERTE';
            return (
              <article
                key={sos.id}
                className="rounded-3xl border border-[#DDD7CD] bg-white p-6 sm:p-7 shadow-xs transition hover:border-[#4D818A]/50"
              >
                <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-center">
                  {/* Statut à gauche */}
                  <div className="lg:col-span-2 flex flex-row lg:flex-col items-center lg:items-start gap-2.5">
                    <span
                      className={`inline-flex items-center rounded-full border px-3.5 py-1.5 text-xs font-semibold ${SOS_BADGE[sos.status]}`}
                    >
                      {SOS_STATUS_LABELS[sos.status]}
                    </span>
                    <span className="text-xs text-[#5A5855] tabular-nums">
                      {formatUtcTime(sos.created_at)}
                    </span>
                  </div>

                  {/* Informations claires au centre */}
                  <div className="lg:col-span-6 space-y-2">
                    <div className="flex flex-wrap items-baseline gap-2.5">
                      <h2 className="font-display text-xl font-semibold text-[#20424C]">
                        {sos.vessel_name}
                      </h2>
                      <span className="text-xs text-[#5A5855]">
                        {sos.vessel_registration} ·{' '}
                        {TRIGGER_SOURCE_LABELS[sos.trigger_source] ?? sos.trigger_source}
                      </span>
                    </div>
                    <p className="text-sm text-[#26282A] leading-relaxed">{sos.message}</p>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#5A5855] pt-1">
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FAF8F4] border border-[#E8E3DA] px-3 py-1 tabular-nums">
                        <MapPin className="h-3.5 w-3.5 text-[#B3392B]" />
                        {sos.latitude !== null && sos.longitude !== null
                          ? `${sos.latitude.toFixed(3)}°N, ${sos.longitude.toFixed(3)}° · ${
                              POSITION_SOURCE_LABELS[sos.position_source] ?? 'position relevée'
                            }`
                          : 'Position indisponible'}
                      </span>
                    </div>
                    {sos.resolution_note && (
                      <p className="mt-2 rounded-2xl bg-[#F2EFE9] px-4 py-2.5 text-xs text-[#5A5855]">
                        <strong className="text-[#20424C]">Suivi :</strong> {sos.resolution_note}
                      </p>
                    )}
                  </div>

                  {/* Actions alignées à droite */}
                  <div className="lg:col-span-4 flex flex-col gap-2.5 lg:items-end">
                    {!isClosed && canAct ? (
                      <div className="w-full space-y-2.5">
                        <input
                          type="text"
                          value={notes[sos.id] || ''}
                          onChange={(e) => setNotes((p) => ({ ...p, [sos.id]: e.target.value }))}
                          placeholder="Ajouter une note d’intervention…"
                          className="w-full rounded-full border border-[#DDD7CD] bg-[#FAF8F4] px-4 py-2 text-xs text-[#26282A] placeholder:text-[#5A5855]/70 focus:border-[#2F5E6B] focus:bg-white focus:outline-none"
                        />
                        <div className="flex flex-wrap gap-2 lg:justify-end">
                          {sos.status === 'OUVERTE' && (
                            <button
                              onClick={() => handleSosAction(sos, 'ACQUITTEE')}
                              className="rounded-full bg-[#A65E32] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#8E4F28] cursor-pointer"
                            >
                              Prendre en charge
                            </button>
                          )}
                          {sos.status === 'ACQUITTEE' && (
                            <button
                              onClick={() => handleSosAction(sos, 'SECOURS_EN_COURS')}
                              className="rounded-full bg-[#2F5E6B] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#20424C] cursor-pointer"
                            >
                              Secours en cours
                            </button>
                          )}
                          {(sos.status === 'ACQUITTEE' || sos.status === 'SECOURS_EN_COURS') && (
                            <button
                              onClick={() => handleSosAction(sos, 'RESOLUE')}
                              className="inline-flex items-center gap-1.5 rounded-full bg-[#5E7250] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#4C5D40] cursor-pointer"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Marquer résolue
                            </button>
                          )}
                          <button
                            onClick={() => handleSosAction(sos, 'FAUSSE_ALERTE')}
                            className="inline-flex items-center gap-1.5 rounded-full border border-[#DDD7CD] bg-white px-4 py-2 text-xs font-semibold text-[#5A5855] transition hover:bg-[#F2EFE9] cursor-pointer"
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            Fausse alerte
                          </button>
                        </div>
                      </div>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F2EFE9] px-4 py-2 text-xs font-medium text-[#5A5855]">
                        {isClosed ? 'Intervention clôturée' : 'Consultation seule'}
                      </span>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </section>
      )}

      {/* Onglet 2 : Situations inhabituelles */}
      {activeTab === 'ANOMALIES' && (
        <section className="grid grid-cols-1 gap-6 md:grid-cols-2">
          {safetyAnomalies.map((an) => {
            const isCritical = an.severity === 'CRITICAL';
            return (
              <article
                key={an.id}
                className="flex flex-col justify-between gap-5 rounded-3xl border border-[#DDD7CD] bg-white p-6 sm:p-7 shadow-xs"
              >
                <div className="flex items-start gap-4">
                  <div
                    className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${
                      isCritical
                        ? 'bg-[#B3392B]/12 text-[#B3392B]'
                        : 'bg-[#A65E32]/12 text-[#A65E32]'
                    }`}
                  >
                    <AlertOctagon className="h-5 w-5" />
                  </div>
                  <div className="space-y-1.5">
                    <span
                      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        isCritical
                          ? 'bg-[#B3392B]/10 text-[#B3392B]'
                          : 'bg-[#A65E32]/10 text-[#A65E32]'
                      }`}
                    >
                      {isCritical ? 'Vigilance élevée' : 'À observer'}
                    </span>
                    <h2 className="font-display text-lg font-semibold text-[#20424C] leading-snug">
                      {ANOMALY_TYPE_LABELS[an.anomaly_type] ?? an.anomaly_type}
                    </h2>
                    <div className="text-xs font-medium text-[#5A5855]">{an.vessel_name}</div>
                  </div>
                </div>

                <p className="text-sm text-[#26282A] leading-relaxed">{an.explanation}</p>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E8E3DA] pt-4 text-xs text-[#5A5855] tabular-nums">
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5 text-[#4D818A]" />
                    {an.latitude.toFixed(3)}°N, {an.longitude.toFixed(3)}°
                  </span>
                  <span>{formatUtcTime(an.detected_at)}</span>
                </div>
              </article>
            );
          })}
        </section>
      )}

      {/* Onglet 3 : Surveillance côtière */}
      {activeTab === 'IUU' && (
        <section className="space-y-5">
          {/* Filtres pilules propres */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            <button
              onClick={() => setIuuFilter('ALL')}
              className={`shrink-0 rounded-full border px-4 py-2 text-xs font-semibold transition cursor-pointer ${
                iuuFilter === 'ALL'
                  ? 'border-[#20424C] bg-[#20424C] text-[#FAF8F4]'
                  : 'border-[#DDD7CD] bg-white text-[#5A5855] hover:border-[#4D818A]'
              }`}
            >
              Tous les signalements
            </button>
            {(Object.keys(IUU_TYPE_LABELS) as IuuAlertType[]).map((t) => (
              <button
                key={t}
                onClick={() => setIuuFilter(t)}
                className={`shrink-0 rounded-full border px-4 py-2 text-xs font-semibold transition cursor-pointer ${
                  iuuFilter === t
                    ? 'border-[#2F5E6B] bg-[#2F5E6B] text-[#FAF8F4]'
                    : 'border-[#DDD7CD] bg-white text-[#5A5855] hover:border-[#4D818A]'
                }`}
              >
                {IUU_TYPE_LABELS[t]}
              </button>
            ))}
          </div>

          <div className="space-y-4">
            {filteredIuu.map((alert) => {
              const isClosed =
                alert.status === 'CONFIRMEE_INFRACTION' || alert.status === 'FAUSSE_ALERTE';
              return (
                <article
                  key={alert.id}
                  className="rounded-3xl border border-[#DDD7CD] bg-white p-6 sm:p-7 shadow-xs transition hover:border-[#4D818A]/50"
                >
                  <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-center">
                    {/* Statut & indice à gauche */}
                    <div className="lg:col-span-2 flex flex-row lg:flex-col items-center lg:items-start gap-2.5">
                      <span
                        className={`inline-flex items-center rounded-full border px-3.5 py-1.5 text-xs font-semibold ${IUU_BADGE[alert.status]}`}
                      >
                        {IUU_STATUS_LABELS[alert.status]}
                      </span>
                      <span className="text-xs font-semibold text-[#B3392B] tabular-nums">
                        Indice {alert.suspicion_score}/100
                      </span>
                    </div>

                    {/* Détails au centre */}
                    <div className="lg:col-span-6 space-y-2.5">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <h2 className="font-display text-xl font-semibold text-[#20424C]">
                          {alert.vessel_name}
                        </h2>
                        <span className="rounded-full bg-[#F2EFE9] border border-[#DDD7CD] px-2.5 py-0.5 text-[11px] font-semibold text-[#20424C]">
                          {IUU_TYPE_LABELS[alert.alert_type]}
                        </span>
                      </div>
                      <p className="text-xs text-[#5A5855]">
                        {VESSEL_TYPE_LABELS[alert.vessel_type]} · {alert.vessel_registration}
                        {alert.zone_name ? ` · ${alert.zone_name}` : ''}
                      </p>

                      <div className="flex flex-wrap gap-2 pt-0.5">
                        {Object.entries(alert.evidence).map(([k, v]) => (
                          <span
                            key={k}
                            className="rounded-full border border-[#E8E3DA] bg-[#FAF8F4] px-3 py-1 text-xs text-[#5A5855]"
                          >
                            {formatEvidenceLabel(k)} :{' '}
                            <strong className="text-[#26282A]">{String(v)}</strong>
                          </span>
                        ))}
                      </div>

                      {alert.investigation_note && (
                        <p className="rounded-2xl bg-[#F2EFE9] px-4 py-2.5 text-xs text-[#5A5855]">
                          <strong className="text-[#20424C]">Observation :</strong>{' '}
                          {alert.investigation_note}
                        </p>
                      )}
                    </div>

                    {/* Boutons d'action pilules à droite */}
                    <div className="lg:col-span-4 flex flex-col gap-2.5 lg:items-end">
                      {!isClosed && canAct ? (
                        <div className="w-full space-y-2.5">
                          {alert.status === 'EN_ENQUETE' && (
                            <input
                              type="text"
                              value={notes[alert.id] || ''}
                              onChange={(e) =>
                                setNotes((p) => ({ ...p, [alert.id]: e.target.value }))
                              }
                              placeholder="Conclusion d’enquête (obligatoire)…"
                              className="w-full rounded-full border border-[#DDD7CD] bg-[#FAF8F4] px-4 py-2 text-xs text-[#26282A] placeholder:text-[#5A5855]/70 focus:border-[#2F5E6B] focus:bg-white focus:outline-none"
                            />
                          )}
                          <div className="flex flex-wrap gap-2 lg:justify-end">
                            {alert.status === 'DETECTEE' && (
                              <button
                                onClick={() => handleIuuAction(alert, 'EN_ENQUETE')}
                                className="inline-flex items-center gap-1.5 rounded-full bg-[#2F5E6B] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#20424C] cursor-pointer"
                              >
                                <Search className="h-3.5 w-3.5" />
                                Ouvrir l’enquête
                              </button>
                            )}
                            {alert.status === 'EN_ENQUETE' && (
                              <>
                                <button
                                  onClick={() => handleIuuAction(alert, 'CONFIRMEE_INFRACTION')}
                                  className="inline-flex items-center gap-1.5 rounded-full bg-[#B3392B] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#992F23] cursor-pointer"
                                >
                                  <ShieldCheck className="h-3.5 w-3.5" />
                                  Confirmer
                                </button>
                                <button
                                  onClick={() => handleIuuAction(alert, 'FAUSSE_ALERTE')}
                                  className="rounded-full border border-[#DDD7CD] bg-white px-4 py-2 text-xs font-semibold text-[#5A5855] transition hover:bg-[#F2EFE9] cursor-pointer"
                                >
                                  Classer sans suite
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F2EFE9] px-4 py-2 text-xs font-medium text-[#5A5855]">
                          {isClosed ? 'Dossier clôturé' : 'Consultation seule'}
                        </span>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
};
