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

interface SosIuuViewProps {
  role: UserRole;
  sosAlerts: SosAlert[];
  safetyAnomalies: SafetyAnomaly[];
  iuuAlerts: IuuAlert[];
  onUpdateSos: (id: string, status: SosStatus, note: string) => void;
  onUpdateIuu: (id: string, status: IuuStatus, note: string) => void;
}

const IUU_TYPE_LABELS: Record<IuuAlertType, string> = {
  INTRUSION_AMP: 'Intrusion AMP',
  CHALUTIER_ZONE_6NM: 'Chalutier en bande 6 NM',
  DARK_VESSEL: 'Dark Vessel (balise coupée)',
  GPS_SPOOFING: 'Usurpation GPS (Spoofing)',
  LOITERING_TRANSBORDEMENT: 'Transbordement / Stationnement',
};

const SOS_BADGE: Record<SosStatus, string> = {
  OUVERTE: 'bg-[#FCE8E8] text-[#C42B2B] border-[#F5B7B7]',
  ACQUITTEE: 'bg-[#FEF5D6] text-[#6E4B00] border-[#F2D27A]',
  SECOURS_EN_COURS: 'bg-[#E1F0F9] text-[#084C75] border-[#9ECAE6]',
  RESOLUE: 'bg-[#E1F5EB] text-[#0D7A43] border-[#9ED6B8]',
  FAUSSE_ALERTE: 'bg-[#E5EAF2] text-[#465161] border-[#CFD6E3]',
};

const IUU_BADGE: Record<IuuStatus, string> = {
  DETECTEE: 'bg-[#FCE8E8] text-[#C42B2B]',
  EN_ENQUETE: 'bg-[#FEF5D6] text-[#6E4B00]',
  CONFIRMEE_INFRACTION: 'bg-[#C42B2B] text-white',
  FAUSSE_ALERTE: 'bg-[#E5EAF2] text-[#465161]',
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
      setValidationError(`Un motif obligatoire est requis pour classer l'alerte ${alert.id} en FAUSSE_ALERTE.`);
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
      {/* En-tête éditorial avec GALFL.jpeg */}
      <section className="relative overflow-hidden rounded-lg border border-[#CFD6E3] bg-white shadow-xs">
        <div className="relative h-32 sm:h-36 overflow-hidden">
          <img
            src="/images/GALFL.jpeg"
            alt="Pêcheurs sénégalais en mer tirant le filet sur l'Atlantique"
            className="h-full w-full object-cover object-[center_35%]"
          />
          <div
            className="absolute inset-0"
            style={{
              background:
                'linear-gradient(90deg, rgba(23,28,34,0.84) 0%, rgba(8,76,117,0.62) 55%, rgba(196,43,43,0.28) 100%)',
            }}
          />
          <div className="absolute inset-0 flex flex-wrap items-center justify-between gap-3 p-5 text-white">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded bg-[#C42B2B] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">
                Veille maritime 24h/24
              </span>
              <h1 className="mt-1.5 font-display text-2xl font-bold leading-tight">
                Centre de Sécurité SOS &amp; Pêche INN
              </h1>
              <p className="text-xs sm:text-sm text-white/90">
                Coordination des secours en mer et instruction des infractions halieutiques (machines à états serveur strictes).
              </p>
            </div>
            {!canAct && (
              <div className="rounded border border-[#F2D27A] bg-[#FEF5D6]/95 px-3 py-1.5 text-xs font-medium text-[#6E4B00]">
                Lecture seule ({role}) — Les transitions exigent <code>AUTORITE_MARITIME</code> ou <code>ADMIN</code>.
              </div>
            )}
          </div>
        </div>
      </section>

      {validationError && (
        <div className="flex items-center justify-between rounded-md border border-[#C42B2B] bg-[#FCE8E8] px-4 py-2.5 text-sm text-[#7A1616]">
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
      <section className="rounded-md border border-[#CFD6E3] bg-white overflow-hidden shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#CFD6E3] bg-[#FCE8E8]/55 px-4 py-3">
          <div className="flex items-center gap-2">
            <LifeBuoy className="h-5 w-5 text-[#C42B2B]" />
            <h2 className="font-display text-base font-bold text-[#7A1616]">
              Alertes de Détresse SOS ({sosAlerts.length})
            </h2>
          </div>
          <span className="font-mono text-[11px] text-[#7A1616]">
            OUVERTE → ACQUITTEE → SECOURS_EN_COURS → RESOLUE | FAUSSE_ALERTE
          </span>
        </div>

        <div className="divide-y divide-[#E5EAF2]">
          {sosAlerts.map((sos) => {
            const isClosed = sos.status === 'RESOLUE' || sos.status === 'FAUSSE_ALERTE';
            return (
              <div key={sos.id} className="p-4 flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                <div className="space-y-1.5 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`rounded border px-2 py-0.5 text-[11px] font-bold ${SOS_BADGE[sos.status]}`}>
                      {sos.status}
                    </span>
                    <span className="font-display font-bold text-[#171C22]">
                      {sos.vessel_name}
                    </span>
                    <span className="font-mono text-xs text-[#465161]">
                      {sos.vessel_registration} · {sos.trigger_source}
                    </span>
                  </div>
                  <p className="text-sm text-[#171C22]">{sos.message}</p>
                  <div className="flex flex-wrap items-center gap-4 text-xs text-[#465161]">
                    <span className="inline-flex items-center gap-1 font-mono">
                      <MapPin className="h-3.5 w-3.5 text-[#C42B2B]" />
                      {sos.latitude !== null && sos.longitude !== null
                        ? `${sos.latitude.toFixed(3)}°N, ${sos.longitude.toFixed(3)}° (${sos.position_source})`
                        : 'Position inconnue'}
                    </span>
                    <span>Déclenchée : {formatUtcTime(sos.created_at)}</span>
                  </div>
                  {sos.resolution_note && (
                    <p className="rounded bg-[#F5F7FB] px-2.5 py-1.5 text-xs text-[#465161]">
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
                      className="rounded border border-[#CFD6E3] bg-[#F5F7FB] px-2.5 py-1.5 text-xs focus:border-[#0A6EA8] focus:bg-white focus:outline-none"
                    />
                    <div className="flex flex-wrap gap-1.5">
                      {sos.status === 'OUVERTE' && (
                        <button
                          onClick={() => handleSosAction(sos, 'ACQUITTEE')}
                          className="rounded bg-[#D99B0C] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#b88208] cursor-pointer"
                        >
                          Acquitter
                        </button>
                      )}
                      {sos.status === 'ACQUITTEE' && (
                        <button
                          onClick={() => handleSosAction(sos, 'SECOURS_EN_COURS')}
                          className="rounded bg-[#0A6EA8] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#084C75] cursor-pointer"
                        >
                          Secours en cours
                        </button>
                      )}
                      {(sos.status === 'ACQUITTEE' || sos.status === 'SECOURS_EN_COURS') && (
                        <button
                          onClick={() => handleSosAction(sos, 'RESOLUE')}
                          className="inline-flex items-center gap-1 rounded bg-[#0D7A43] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#084F2B] cursor-pointer"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Résoudre
                        </button>
                      )}
                      <button
                        onClick={() => handleSosAction(sos, 'FAUSSE_ALERTE')}
                        className="inline-flex items-center gap-1 rounded border border-[#CFD6E3] bg-white px-2.5 py-1 text-xs font-semibold text-[#465161] hover:bg-[#EEF2F7] cursor-pointer"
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
            className="flex items-start gap-3 rounded-md border border-[#CFD6E3] bg-white p-3.5"
          >
            <div
              className={`rounded p-2 ${
                an.severity === 'CRITICAL'
                  ? 'bg-[#FCE8E8] text-[#C42B2B]'
                  : 'bg-[#FEF5D6] text-[#6E4B00]'
              }`}
            >
              <AlertOctagon className="h-4 w-4" />
            </div>
            <div className="text-xs space-y-0.5">
              <div className="font-semibold text-[#171C22]">
                {an.anomaly_type} · {an.vessel_name}
              </div>
              <p className="text-[#465161]">{an.explanation}</p>
              <div className="font-mono text-[11px] text-[#6E7B8F]">
                {an.latitude.toFixed(3)}°N, {an.longitude.toFixed(3)}° · {formatUtcTime(an.detected_at)}
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Espace 2 : File d'Enquêtes Pêche INN */}
      <section className="rounded-md border border-[#CFD6E3] bg-white overflow-hidden shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#CFD6E3] bg-[#EEF2F7] px-4 py-3">
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-5 w-5 text-[#084C75]" />
            <h2 className="font-display text-base font-bold text-[#084C75]">
              Enquêtes Pêche INN ({filteredIuu.length})
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <button
              onClick={() => setIuuFilter('ALL')}
              className={`rounded px-2.5 py-1 font-medium cursor-pointer ${
                iuuFilter === 'ALL'
                  ? 'bg-[#084C75] text-white'
                  : 'bg-white text-[#465161] border border-[#CFD6E3]'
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
                    ? 'bg-[#0A6EA8] text-white'
                    : 'bg-white text-[#465161] border border-[#CFD6E3]'
                }`}
              >
                {IUU_TYPE_LABELS[t]}
              </button>
            ))}
          </div>
        </div>

        <div className="divide-y divide-[#E5EAF2]">
          {filteredIuu.map((alert) => {
            const isClosed =
              alert.status === 'CONFIRMEE_INFRACTION' || alert.status === 'FAUSSE_ALERTE';
            return (
              <div key={alert.id} className="p-4 flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                <div className="space-y-1.5 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`rounded px-2 py-0.5 text-[11px] font-bold ${IUU_BADGE[alert.status]}`}>
                      {alert.status}
                    </span>
                    <span className="rounded bg-[#E1F0F9] px-2 py-0.5 text-[11px] font-semibold text-[#063654]">
                      {IUU_TYPE_LABELS[alert.alert_type]}
                    </span>
                    <span className="font-mono text-xs font-bold text-[#C42B2B]">
                      Score {alert.suspicion_score}/100
                    </span>
                  </div>
                  <div className="font-display font-bold text-[#171C22]">
                    {alert.vessel_name}{' '}
                    <span className="font-mono text-xs font-normal text-[#465161]">
                      ({alert.vessel_registration} · {alert.vessel_type})
                    </span>
                  </div>
                  {alert.zone_name && (
                    <div className="text-xs font-medium text-[#084C75]">Zone : {alert.zone_name}</div>
                  )}
                  <div className="flex flex-wrap gap-2">
                    {Object.entries(alert.evidence).map(([k, v]) => (
                      <span
                        key={k}
                        className="rounded border border-[#CFD6E3] bg-[#F5F7FB] px-2 py-0.5 font-mono text-[11px] text-[#465161]"
                      >
                        {k}: <strong className="text-[#171C22]">{String(v)}</strong>
                      </span>
                    ))}
                  </div>
                  {alert.investigation_note && (
                    <p className="rounded bg-[#F5F7FB] px-2.5 py-1.5 text-xs text-[#465161]">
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
                        className="rounded border border-[#CFD6E3] bg-[#F5F7FB] px-2.5 py-1.5 text-xs focus:border-[#0A6EA8] focus:bg-white focus:outline-none"
                      />
                    )}
                    <div className="flex flex-wrap gap-1.5">
                      {alert.status === 'DETECTEE' && (
                        <button
                          onClick={() => handleIuuAction(alert, 'EN_ENQUETE')}
                          className="inline-flex items-center gap-1 rounded bg-[#0A6EA8] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#084C75] cursor-pointer"
                        >
                          <Search className="h-3.5 w-3.5" />
                          Ouvrir l’enquête
                        </button>
                      )}
                      {alert.status === 'EN_ENQUETE' && (
                        <>
                          <button
                            onClick={() => handleIuuAction(alert, 'CONFIRMEE_INFRACTION')}
                            className="inline-flex items-center gap-1 rounded bg-[#C42B2B] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#a52222] cursor-pointer"
                          >
                            <ShieldCheck className="h-3.5 w-3.5" />
                            Confirmer infraction
                          </button>
                          <button
                            onClick={() => handleIuuAction(alert, 'FAUSSE_ALERTE')}
                            className="rounded border border-[#CFD6E3] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#465161] hover:bg-[#EEF2F7] cursor-pointer"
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
