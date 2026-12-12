import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  MapPin,
  ShieldCheck,
  Siren,
} from 'lucide-react';
import type {
  CitizenLocationState,
  HazardReport,
  SOSRequest,
} from '../types/citizen';

interface CitizenStatusViewProps {
  location: CitizenLocationState;
  activeSOS: SOSRequest | null;
  sosHistory: SOSRequest[];
  citizenHazards: HazardReport[];
  onTriggerSOS: () => void;
  onUpdateSOSStatus: (id: string, status: SOSRequest['status']) => void;
  onReportHazard: () => void;
  onBackToMap: () => void;
}

const URGENCY_LABELS: Record<SOSRequest['urgency'], string> = {
  trapped: 'Trapped / Rising Flood',
  medical: 'Medical Emergency',
  fire: 'Fire / Structural Collapse',
  evacuation: 'Evacuation Support',
  other: 'Critical Assistance',
};

function formatTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export function CitizenStatusView({
  location,
  activeSOS,
  sosHistory,
  citizenHazards,
  onTriggerSOS,
  onUpdateSOSStatus,
  onReportHazard,
  onBackToMap,
}: CitizenStatusViewProps) {
  return (
    <main className="flex-1 overflow-y-auto bg-[#F5F7FA] px-3 sm:px-6 py-4 sm:py-6">
      <div className="max-w-4xl mx-auto space-y-5">
        {/* Top Bar */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onBackToMap}
              className="min-h-[40px] px-3 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-[#0F2342] text-sm font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              <span>Map</span>
            </button>
            <div>
              <h1 className="font-display font-bold text-lg sm:text-xl text-[#0F2342]">
                My Emergency Status
              </h1>
              <p className="text-xs text-slate-500">
                Active SOS requests, safety state, and submitted hazard reports
              </p>
            </div>
          </div>
        </div>

        {/* Citizen Current Emergency Status Card */}
        <section className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <div
                className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${
                  activeSOS
                    ? 'bg-red-100 text-red-600'
                    : 'bg-emerald-100 text-emerald-700'
                }`}
              >
                {activeSOS ? (
                  <Siren className="w-6 h-6" aria-hidden="true" />
                ) : (
                  <ShieldCheck className="w-6 h-6" aria-hidden="true" />
                )}
              </div>
              <div>
                <div className="text-xs font-bold uppercase tracking-wide text-slate-500">
                  Current Citizen Status
                </div>
                <h2 className="font-display font-bold text-base sm:text-lg text-[#0F2342] mt-0.5">
                  {activeSOS
                    ? `Active SOS Alert · ${activeSOS.id}`
                    : 'No Active SOS Alert'}
                </h2>
                <p className="text-xs text-slate-600 mt-0.5 font-mono tabular-nums flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                  <span>
                    {location.status === 'live' ? 'Live GPS: ' : 'Fallback Sector: '}
                    {location.coords.lat.toFixed(5)}, {location.coords.lng.toFixed(5)}
                  </span>
                </p>
              </div>
            </div>

            {!activeSOS && (
              <button
                type="button"
                onClick={onTriggerSOS}
                className="min-h-[42px] px-4 rounded-xl bg-red-600 hover:bg-red-700 text-white font-display font-bold text-xs sm:text-sm inline-flex items-center gap-2 transition-colors cursor-pointer"
              >
                <Siren className="w-4 h-4" aria-hidden="true" />
                <span>Request Emergency SOS</span>
              </button>
            )}
          </div>

          {activeSOS && (
            <div className="rounded-xl bg-red-50 border border-red-200 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-bold text-red-800 uppercase">
                  {URGENCY_LABELS[activeSOS.urgency]} · {activeSOS.peopleCount}{' '}
                  {activeSOS.peopleCount === 1 ? 'person' : 'people'}
                </span>
                <span className="font-mono text-red-700 tabular-nums">
                  Dispatched {formatTime(activeSOS.createdAt)}
                </span>
              </div>

              {activeSOS.note && (
                <p className="text-sm text-red-950">{activeSOS.note}</p>
              )}

              <div className="text-xs text-red-800 space-y-1">
                <div>
                  Status:{' '}
                  <strong className="uppercase">
                    {activeSOS.status === 'acknowledged'
                      ? 'Accepted by Rescue Officer'
                      : activeSOS.status === 'en_route'
                        ? 'Rescue Team En Route'
                        : activeSOS.status.replace('_', ' ')}
                  </strong>{' '}
                  · Coordinates{' '}
                  <span className="font-mono tabular-nums">
                    {activeSOS.lat.toFixed(5)}, {activeSOS.lng.toFixed(5)}
                  </span>
                </div>
                {activeSOS.assignedOfficerName && (
                  <div className="font-semibold text-[#0B1F3A]">
                    Assigned Responder: {activeSOS.assignedOfficerName}
                  </div>
                )}
              </div>

              <div className="pt-1 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => onUpdateSOSStatus(activeSOS.id, 'resolved')}
                  className="min-h-[40px] px-3.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                  <span>Mark Myself Safe</span>
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateSOSStatus(activeSOS.id, 'cancelled')}
                  className="min-h-[40px] px-3.5 rounded-xl bg-white border border-red-300 hover:bg-red-100 text-red-800 text-xs font-semibold cursor-pointer"
                >
                  Cancel SOS Request
                </button>
              </div>
            </div>
          )}
        </section>

        {/* Submitted Hazard Reports */}
        <section className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display font-bold text-base text-[#0F2342]">
                My Submitted Hazard Reports ({citizenHazards.length})
              </h2>
              <p className="text-xs text-slate-500">
                Hazards you submitted from this device
              </p>
            </div>
            <button
              type="button"
              onClick={onReportHazard}
              className="min-h-[38px] px-3 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
              <span>New Report</span>
            </button>
          </div>

          {citizenHazards.length === 0 ? (
            <div className="py-6 text-center border border-dashed border-slate-200 rounded-xl text-xs text-slate-500">
              You have not submitted any road hazard reports yet.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {citizenHazards.map((report) => (
                <div
                  key={report.id}
                  className="py-3 first:pt-1 last:pb-1 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2 text-xs">
                      <span
                        className={`font-bold uppercase ${
                          report.severity === 'critical' ||
                          report.severity === 'high'
                            ? 'text-red-700'
                            : 'text-amber-700'
                        }`}
                      >
                        {report.severity}
                      </span>
                      <span aria-hidden="true" className="text-slate-300">
                        ·
                      </span>
                      <span className="text-slate-500 capitalize">
                        {report.type.replace('_', ' ')}
                      </span>
                      <span aria-hidden="true" className="text-slate-300">
                        ·
                      </span>
                      <span className="text-slate-500 font-mono tabular-nums">
                        {formatTime(report.createdAt)}
                      </span>
                    </div>
                    <div className="font-semibold text-sm text-[#0F2342]">
                      {report.title}
                    </div>
                    <p className="text-xs text-slate-600">{report.description}</p>
                  </div>

                  <div className="text-xs font-medium text-slate-600 shrink-0 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-amber-600" aria-hidden="true" />
                    <span className="capitalize">
                      {report.status === 'pending'
                        ? 'Active on Citizen Map'
                        : report.status}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Past SOS History */}
        {sosHistory.length > 0 && (
          <section className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs space-y-3">
            <h2 className="font-display font-bold text-base text-[#0F2342]">
              SOS Request Log ({sosHistory.length})
            </h2>
            <div className="divide-y divide-slate-100">
              {sosHistory.map((item) => (
                <div
                  key={item.id}
                  className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <span className="font-mono font-bold text-[#0F2342]">
                      {item.id}
                    </span>
                    <span className="mx-2 text-slate-300">·</span>
                    <span className="font-medium text-slate-700">
                      {URGENCY_LABELS[item.urgency]}
                    </span>
                    <span className="mx-2 text-slate-300">·</span>
                    <span className="font-mono text-slate-500 tabular-nums">
                      {formatTime(item.createdAt)}
                    </span>
                  </div>
                  <span
                    className={`font-bold uppercase ${
                      item.status === 'resolved' || item.status === 'completed'
                        ? 'text-emerald-700'
                        : item.status === 'cancelled'
                          ? 'text-slate-500'
                          : 'text-red-600'
                    }`}
                  >
                    {item.status === 'completed'
                      ? 'Rescued'
                      : item.status === 'acknowledged'
                        ? 'Accepted'
                        : item.status.replace('_', ' ')}
                  </span>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
