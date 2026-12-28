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

const SOS_BADGE: Record<SosStatus, string> = {
  OUVERTE: 'bg-[#FAEAE7] text-[#B3392B] border-[#E3BEB8]',
  ACQUITTEE: 'bg-[#F7ECE4] text-[#7A4322] border-[#DFC4B0]',
  SECOURS_EN_COURS: 'bg-[#E6EEF1] text-[#20424C] border-[#BCCCD2]',
  RESOLUE: 'bg-[#EAF0E5] text-[#5E7250] border-[#C8D6BC]',
  FAUSSE_ALERTE: 'bg-[#E8E3DA] text-[#5A5855] border-[#DDD7CD]',
};

const IUU_BADGE: Record<IuuStatus, string> = {
  DETECTEE: 'bg-[#FAEAE7] text-[#B3392B]',
  EN_ENQUETE: 'bg-[#F7ECE4] text-[#7A4322]',
  CONFIRMEE_INFRACTION: 'bg-[#B3392B] text-white',
  FAUSSE_ALERTE: 'bg-[#E8E3DA] text-[#5A5855]',
};

export const SosIuuView: React.FC<SosIuuViewProps> = ({
  role,
  sosAlerts,
  safetyAnomalies,
  iuuAlerts,
  onUpdateSos,
  onUpdateIuu,
}) => {
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [iuuFilter, setIuuFilter] = useState<IuuAlertType | 'ALL'>('ALL');
  const [validationError, setValidationError] = useState<string | null>(null);

  const canAct = role === 'AUTORITE_MARITIME' || role === 'ADMIN';

  const handleSosAction = (alert: SosAlert, next: SosStatus) => {
    const note = (notes[alert.id] || '').trim();
    if (next === 'FAUSSE_ALERTE' && !note) {
      setValidationError('Merci d’indiquer un motif avant de classer ce signalement comme fausse alerte.');
      return;
    }
    setValidationError(null);
    onUpdateSos(alert.id, next, note);
  };

  const handleIuuAction = (alert: IuuAlert, next: IuuStatus) => {
    const note = (notes[alert.id] || '').trim();
    if ((next === 'CONFIRMEE_INFRACTION' || next === 'FAUSSE_ALERTE') && !note) {
      setValidationError(`Une note d'enquête est obligatoire pour clôturer ${alert.id}.`);
      return;
    }
    setValidationError(null);
    onUpdateIuu(alert.id, next, note);
  };

  const filteredIuu =
    iuuFilter === 'ALL' ? iuuAlerts : iuuAlerts.filter((a) => a.alert_type === iuuFilter);

  return (
    <div className="space-y-5 animate-fade-up">
      {/* En-tête éditorial split lumineux avec photo HD GALFL.jpeg (zéro voile noir) */}
      <section className="overflow-hidden rounded-xl border border-[#DCE6F0] bg-white shadow-xs">
        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-7 flex flex-col justify-center p-6 sm:p-7 space-y-2">
            <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-[#FAEAE7] px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-[#B3392B]">
              Veille maritime 24h/24
            </span>
            <h1 className="font-display text-2xl sm:text-3xl font-bold leading-tight text-[#20424C]">
              Secours en Mer &amp; Protection des Eaux
            </h1>
            <p className="text-xs sm:text-sm text-[#5A5855] leading-relaxed">
              Suivez les appels à l&apos;aide en direct et veillez au respect des zones de pêche sénégalaises.
            </p>
            {!canAct && (
              <div className="mt-1 inline-flex w-fit rounded-lg border border-[#DFC4B0] bg-[#F7ECE4] px-3 py-1.5 text-xs font-medium text-[#7A4322]">
                Mode consultation ({ROLE_LABELS[role]}) — Seules les autorités maritimes peuvent mettre à jour une intervention.
              </div>
            )}
          </div>
          <div className="lg:col-span-5 h-52 lg:h-auto lg:min-h-[200px] overflow-hidden bg-[#E6EEF1]">
            <img
              src="/images/GALFL.jpeg"
              alt="Pêcheurs sénégalais en mer tirant le filet sur l'Atlantique"
              className="h-full w-full object-cover object-[center_30%]"
            />
          </div>
        </div>
      </section>

      {validationError && (
        <div className="flex items-center justify-between rounded-md border border-[#B3392B] bg-[#FAEAE7] px-4 py-2.5 text-sm text-[#84281D]">
          <span className="inline-flex items-center gap-2 font-medium">
            <AlertOctagon className="h-4 w-4" />
            {validationError}
          </span>
          <button
            onClick={() => setValidationError(null)}
            className="text-xs underline cursor-pointer"
          >
            Fermer
          </button>
        </div>
      )}

      {/* Espace 1 : Alertes de Détresse SOS */}
      <section className="rounded-md border border-[#DDD7CD] bg-white overflow-hidden shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DDD7CD] bg-[#FAEAE7]/55 px-4 py-3">
          <div className="flex items-center gap-2">
            <LifeBuoy className="h-5 w-5 text-[#B3392B]" />
            <h2 className="font-display text-base font-bold text-[#84281D]">
              Alertes de Détresse SOS ({sosAlerts.length})
            </h2>
          </div>
          <span className="text-xs text-[#84281D]">
            Suivi coordonné des interventions en mer
          </span>
        </div>

        <div className="divide-y divide-[#E8E3DA]">
          {sosAlerts.map((sos) => {
            const isClosed = sos.status === 'RESOLUE' || sos.status === 'FAUSSE_ALERTE';
            return (
              <div key={sos.id} className="p-4 flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                <div className="space-y-1.5 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`rounded border px-2 py-0.5 text-[11px] font-bold ${SOS_BADGE[sos.status]}`}>
                      {SOS_STATUS_LABELS[sos.status]}
                    </span>
                    <span className="font-display font-bold text-[#26282A]">
                      {sos.vessel_name}
                    </span>
                    <span className="font-mono text-xs text-[#5A5855]">
                      {sos.vessel_registration} · {sos.trigger_source}
                    </span>
                  </div>
                  <p className="text-sm text-[#26282A]">{sos.message}</p>
                  <div className="flex flex-wrap items-center gap-4 text-xs text-[#5A5855]">
                    <span className="inline-flex items-center gap-1 font-mono">
                      <MapPin className="h-3.5 w-3.5 text-[#B3392B]" />
                      {sos.latitude !== null && sos.longitude !== null
                        ? `${sos.latitude.toFixed(3)}°N, ${sos.longitude.toFixed(3)}° (${sos.position_source})`
                        : 'Position inconnue'}
                    </span>
                    <span>Déclenchée : {formatUtcTime(sos.created_at)}</span>
                  </div>
                  {sos.resolution_note && (
                    <p className="rounded bg-[#FAF8F4] px-2.5 py-1.5 text-xs text-[#5A5855]">
                      <strong>Note :</strong> {sos.resolution_note}
                    </p>
                  )}
                </div>

                {!isClosed && canAct && (
                  <div className="flex flex-col gap-2 w-full lg:w-80">
                    <input
                      type="text"
                      value={notes[sos.id] || ''}
                      onChange={(e) => setNotes((p) => ({ ...p, [sos.id]: e.target.value }))}
                      placeholder="Note / motif (obligatoire pour fausse alerte)"
                      className="rounded border border-[#DDD7CD] bg-[#FAF8F4] px-2.5 py-1.5 text-xs focus:border-[#2F5E6B] focus:bg-white focus:outline-none"
                    />
                    <div className="flex flex-wrap gap-1.5">
                      {sos.status === 'OUVERTE' && (
                        <button
                          onClick={() => handleSosAction(sos, 'ACQUITTEE')}
                          className="rounded bg-[#A65E32] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#b88208] cursor-pointer"
                        >
                          Acquitter
                        </button>
                      )}
                      {sos.status === 'ACQUITTEE' && (
                        <button
                          onClick={() => handleSosAction(sos, 'SECOURS_EN_COURS')}
                          className="rounded bg-[#2F5E6B] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#20424C] cursor-pointer"
                        >
                          Secours en cours
                        </button>
                      )}
                      {(sos.status === 'ACQUITTEE' || sos.status === 'SECOURS_EN_COURS') && (
                        <button
                          onClick={() => handleSosAction(sos, 'RESOLUE')}
                          className="inline-flex items-center gap-1 rounded bg-[#5E7250] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#47593B] cursor-pointer"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Résoudre
                        </button>
                      )}
                      <button
                        onClick={() => handleSosAction(sos, 'FAUSSE_ALERTE')}
                        className="inline-flex items-center gap-1 rounded border border-[#DDD7CD] bg-white px-2.5 py-1 text-xs font-semibold text-[#5A5855] hover:bg-[#F2EFE9] cursor-pointer"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        Fausse alerte
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Situations inhabituelles en mer */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {safetyAnomalies.map((an) => (
          <div
            key={an.id}
            className="flex items-start gap-3 rounded-md border border-[#DDD7CD] bg-white p-3.5"
          >
            <div
              className={`rounded p-2 ${
                an.severity === 'CRITICAL'
                  ? 'bg-[#FAEAE7] text-[#B3392B]'
                  : 'bg-[#F7ECE4] text-[#7A4322]'
              }`}
            >
              <AlertOctagon className="h-4 w-4" />
            </div>
            <div className="text-xs space-y-0.5">
              <div className="font-semibold text-[#26282A]">
                {ANOMALY_TYPE_LABELS[an.anomaly_type] ?? an.anomaly_type} · {an.vessel_name}
              </div>
              <p className="text-[#5A5855]">{an.explanation}</p>
              <div className="font-mono text-[11px] text-[#8F887F]">
                {an.latitude.toFixed(3)}°N, {an.longitude.toFixed(3)}° · {formatUtcTime(an.detected_at)}
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Espace 2 : File d'Enquêtes Pêche INN */}
      <section className="rounded-md border border-[#DDD7CD] bg-white overflow-hidden shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DDD7CD] bg-[#F2EFE9] px-4 py-3">
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-5 w-5 text-[#20424C]" />
            <h2 className="font-display text-base font-bold text-[#20424C]">
              Signalements de pêche interdite ({filteredIuu.length})
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <button
              onClick={() => setIuuFilter('ALL')}
              className={`rounded px-2.5 py-1 font-medium cursor-pointer ${
                iuuFilter === 'ALL'
                  ? 'bg-[#20424C] text-white'
                  : 'bg-white text-[#5A5855] border border-[#DDD7CD]'
              }`}
            >
              Toutes (5 types)
            </button>
            {(Object.keys(IUU_TYPE_LABELS) as IuuAlertType[]).map((t) => (
              <button
                key={t}
                onClick={() => setIuuFilter(t)}
                className={`rounded px-2 py-1 font-medium cursor-pointer ${
                  iuuFilter === t
                    ? 'bg-[#2F5E6B] text-white'
                    : 'bg-white text-[#5A5855] border border-[#DDD7CD]'
                }`}
              >
                {IUU_TYPE_LABELS[t]}
              </button>
            ))}
          </div>
        </div>

        <div className="divide-y divide-[#E8E3DA]">
          {filteredIuu.map((alert) => {
            const isClosed =
              alert.status === 'CONFIRMEE_INFRACTION' || alert.status === 'FAUSSE_ALERTE';
            return (
              <div key={alert.id} className="p-4 flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                <div className="space-y-1.5 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`rounded px-2 py-0.5 text-[11px] font-bold ${IUU_BADGE[alert.status]}`}>
                      {IUU_STATUS_LABELS[alert.status]}
                    </span>
                    <span className="rounded bg-[#E6EEF1] px-2 py-0.5 text-[11px] font-semibold text-[#20424C]">
                      {IUU_TYPE_LABELS[alert.alert_type]}
                    </span>
                    <span className="font-mono text-xs font-bold text-[#B3392B]">
                      Score {alert.suspicion_score}/100
                    </span>
                  </div>
                  <div className="font-display font-bold text-[#26282A]">
                    {alert.vessel_name}{' '}
                    <span className="text-xs font-normal text-[#5A5855]">
                      ({alert.vessel_registration} · {VESSEL_TYPE_LABELS[alert.vessel_type]})
                    </span>
                  </div>
                  {alert.zone_name && (
                    <div className="text-xs font-medium text-[#20424C]">Zone : {alert.zone_name}</div>
                  )}
                  <div className="flex flex-wrap gap-2">
                    {Object.entries(alert.evidence).map(([k, v]) => (
                      <span
                        key={k}
                        className="rounded border border-[#DDD7CD] bg-[#FAF8F4] px-2 py-0.5 font-mono text-[11px] text-[#5A5855]"
                      >
                        {k}: <strong className="text-[#26282A]">{String(v)}</strong>
                      </span>
                    ))}
                  </div>
                  {alert.investigation_note && (
                    <p className="rounded bg-[#FAF8F4] px-2.5 py-1.5 text-xs text-[#5A5855]">
                      <strong>Instruction :</strong> {alert.investigation_note}
                    </p>
                  )}
                </div>

                {!isClosed && canAct && (
                  <div className="flex flex-col gap-2 w-full lg:w-80">
                    {alert.status === 'EN_ENQUETE' && (
                      <input
                        type="text"
                        value={notes[alert.id] || ''}
                        onChange={(e) => setNotes((p) => ({ ...p, [alert.id]: e.target.value }))}
                        placeholder="Conclusion d'enquête (obligatoire)"
                        className="rounded border border-[#DDD7CD] bg-[#FAF8F4] px-2.5 py-1.5 text-xs focus:border-[#2F5E6B] focus:bg-white focus:outline-none"
                      />
                    )}
                    <div className="flex flex-wrap gap-1.5">
                      {alert.status === 'DETECTEE' && (
                        <button
                          onClick={() => handleIuuAction(alert, 'EN_ENQUETE')}
                          className="inline-flex items-center gap-1 rounded bg-[#2F5E6B] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#20424C] cursor-pointer"
                        >
                          <Search className="h-3.5 w-3.5" />
                          Ouvrir l’enquête
                        </button>
                      )}
                      {alert.status === 'EN_ENQUETE' && (
                        <>
                          <button
                            onClick={() => handleIuuAction(alert, 'CONFIRMEE_INFRACTION')}
                            className="inline-flex items-center gap-1 rounded bg-[#B3392B] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#a52222] cursor-pointer"
                          >
                            <ShieldCheck className="h-3.5 w-3.5" />
                            Confirmer infraction
                          </button>
                          <button
                            onClick={() => handleIuuAction(alert, 'FAUSSE_ALERTE')}
                            className="rounded border border-[#DDD7CD] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#5A5855] hover:bg-[#F2EFE9] cursor-pointer"
                          >
                            Fausse alerte
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
