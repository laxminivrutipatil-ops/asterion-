import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ClipboardEdit,
  Eye,
  MapPin,
  Search,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import type { AdminDashboardState } from '../../types/admin';
import type { HazardReport, HazardSeverity } from '../../types/citizen';
import type { MapFocusTarget } from './AdminCrisisMapView';

interface AdminHazardVerificationViewProps {
  dashboard: AdminDashboardState;
  onUpdateHazard: (
    id: string,
    payload: {
      action:
        | 'verified'
        | 'rejected'
        | 'cleared'
        | 'severity_updated'
        | 'note_added';
      severity?: HazardSeverity;
      adminNotes?: string;
    }
  ) => Promise<void>;
  onViewOnMap: (target: MapFocusTarget) => void;
}

type HazardFilter = 'all' | 'pending' | 'verified' | 'rejected' | 'resolved';

function isSafeImageSrc(url: string | null | undefined): string | null {
  if (!url) return null;
  if (/^https?:\/\/[^\s<>"]+$/i.test(url)) return url;
  if (/^data:image\/(png|jpeg|jpg|webp);base64,[a-z0-9+/=]+$/i.test(url)) {
    return url;
  }
  return null;
}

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

export function AdminHazardVerificationView({
  dashboard,
  onUpdateHazard,
  onViewOnMap,
}: AdminHazardVerificationViewProps) {
  const [filter, setFilter] = useState<HazardFilter>('all');
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(
    dashboard.hazards[0]?.id ?? null
  );
  const [noteInput, setNoteInput] = useState('');
  const [severityInput, setSeverityInput] = useState<HazardSeverity>('high');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const filtered = useMemo(() => {
    return dashboard.hazards.filter((h) => {
      if (filter !== 'all' && h.status !== filter) return false;
      if (!query.trim()) return true;
      const q = query.toLowerCase();
      return (
        h.id.toLowerCase().includes(q) ||
        h.title.toLowerCase().includes(q) ||
        (h.citizenName ?? '').toLowerCase().includes(q) ||
        h.type.toLowerCase().includes(q)
      );
    });
  }, [dashboard.hazards, filter, query]);

  const selectedHazard: HazardReport | null = useMemo(() => {
    return (
      filtered.find((h) => h.id === selectedId) ??
      dashboard.hazards.find((h) => h.id === selectedId) ??
      filtered[0] ??
      null
    );
  }, [filtered, dashboard.hazards, selectedId]);

  const handleSelect = (h: HazardReport) => {
    setSelectedId(h.id);
    setSeverityInput(h.severity);
    setNoteInput(h.adminNotes ?? '');
    setFeedback(null);
  };

  const runAction = async (
    hazard: HazardReport,
    action:
      | 'verified'
      | 'rejected'
      | 'cleared'
      | 'severity_updated'
      | 'note_added',
    overrideSeverity?: HazardSeverity
  ) => {
    setBusyId(hazard.id);
    setFeedback(null);
    try {
      await onUpdateHazard(hazard.id, {
        action,
        severity: overrideSeverity ?? severityInput,
        adminNotes: noteInput.trim() || undefined,
      });
      setFeedback(`Updated ${hazard.id} (${action.replace('_', ' ')}).`);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setBusyId(null);
    }
  };

  const statusColor = (status: HazardReport['status']) => {
    switch (status) {
      case 'verified':
        return 'text-[#B91C1C]';
      case 'pending':
        return 'text-[#B45309]';
      case 'rejected':
        return 'text-slate-500';
      case 'resolved':
        return 'text-[#15803D]';
    }
  };

  return (
    <div className="space-y-4">
      {/* Filter & Search Bar */}
      <div className="bg-white rounded-lg border border-slate-200 p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'all', label: 'All Reports' },
              { id: 'pending', label: 'Pending' },
              { id: 'verified', label: 'Verified' },
              { id: 'rejected', label: 'Rejected' },
              { id: 'resolved', label: 'Cleared' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                filter === tab.id
                  ? 'bg-[#0B1F3A] text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search
            className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search ID, citizen, hazard..."
            className="w-full h-9 pl-9 pr-3 rounded-md border border-slate-300 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#0B1F3A]"
          />
        </div>
      </div>

      {/* Master-Detail Verification Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
        {/* Queue List */}
        <div className="lg:col-span-2 bg-white rounded-lg border border-slate-200 overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
            <h2 className="font-display font-bold text-sm text-[#0B1F3A]">
              Hazard Verification Queue
            </h2>
            <span className="text-xs font-mono tabular-nums text-slate-500">
              {filtered.length} items
            </span>
          </div>

          <div className="divide-y divide-slate-100 max-h-[640px] overflow-y-auto">
            {filtered.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                No hazard reports match this filter.
              </div>
            ) : (
              filtered.map((h) => {
                const isSelected = selectedHazard?.id === h.id;
                return (
                  <button
                    key={h.id}
                    type="button"
                    onClick={() => handleSelect(h)}
                    className={`w-full p-3.5 text-left transition-colors cursor-pointer ${
                      isSelected ? 'bg-slate-100/90' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-mono font-bold text-[#0B1F3A]">
                        {h.id}
                      </span>
                      <span className={`font-bold uppercase ${statusColor(h.status)}`}>
                        {h.status === 'resolved' ? 'Road Clear' : h.status}
                      </span>
                    </div>
                    <div className="font-semibold text-sm text-[#0B1F3A] mt-1 truncate">
                      {h.title}
                    </div>
                    <div className="text-xs text-slate-500 mt-1 flex flex-wrap items-center gap-x-2">
                      <span>{h.citizenName || 'Anonymous Citizen'}</span>
                      <span aria-hidden="true">·</span>
                      <span className="capitalize">{h.type.replace('_', ' ')}</span>
                      <span aria-hidden="true">·</span>
                      <span className="uppercase font-semibold">{h.severity}</span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Review & Action Panel */}
        <div className="lg:col-span-3 bg-white rounded-lg border border-slate-200 p-4 sm:p-5 space-y-4">
          {!selectedHazard ? (
            <div className="py-16 text-center text-xs text-slate-500">
              Select a hazard report from the queue to inspect and verify.
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-200">
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-mono font-bold text-[#0B1F3A]">
                      {selectedHazard.id}
                    </span>
                    <span className="text-slate-300" aria-hidden="true">
                      ·
                    </span>
                    <span
                      className={`font-bold uppercase ${statusColor(
                        selectedHazard.status
                      )}`}
                    >
                      {selectedHazard.status === 'resolved'
                        ? 'Road Clear'
                        : selectedHazard.status}
                    </span>
                    <span className="text-slate-300" aria-hidden="true">
                      ·
                    </span>
                    <span className="font-mono text-slate-500 tabular-nums">
                      Submitted {formatTime(selectedHazard.createdAt)}
                    </span>
                  </div>
                  <h3 className="font-display font-bold text-lg text-[#0B1F3A] mt-1">
                    {selectedHazard.title}
                  </h3>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    onViewOnMap({
                      lat: selectedHazard.lat,
                      lng: selectedHazard.lng,
                      label: `${selectedHazard.id}: ${selectedHazard.title}`,
                    })
                  }
                  className="min-h-[36px] px-3 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-[#0B1F3A] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>View on Crisis Map</span>
                </button>
              </div>

              {/* Structured Metadata Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs bg-slate-50 rounded-lg border border-slate-200 p-3">
                <div>
                  <span className="text-slate-500 block">Citizen Reporter</span>
                  <span className="font-semibold text-[#0B1F3A]">
                    {selectedHazard.citizenName || 'Anonymous Citizen'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">Hazard Category</span>
                  <span className="font-semibold text-[#0B1F3A] capitalize">
                    {selectedHazard.type.replace('_', ' ')}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">Coordinates</span>
                  <span className="font-mono tabular-nums font-semibold text-[#0B1F3A] inline-flex items-center gap-1">
                    <MapPin className="w-3 h-3 text-slate-500" aria-hidden="true" />
                    {selectedHazard.lat.toFixed(5)}, {selectedHazard.lng.toFixed(5)}
                  </span>
                </div>
              </div>

              <div>
                <div className="text-xs font-semibold text-slate-700 mb-1">
                  Citizen Description
                </div>
                <p className="text-sm text-slate-800 leading-relaxed bg-slate-50 border border-slate-200 rounded-lg p-3">
                  {selectedHazard.description}
                </p>
              </div>

              {/* Uploaded Photo Evidence if available */}
              {isSafeImageSrc(selectedHazard.imageUrl) && (
                <div>
                  <div className="text-xs font-semibold text-slate-700 mb-1.5">
                    Uploaded Field Image
                  </div>
                  <img
                    src={isSafeImageSrc(selectedHazard.imageUrl) ?? undefined}
                    alt={`Uploaded evidence for ${selectedHazard.title}`}
                    className="max-h-56 rounded-lg border border-slate-200 object-cover"
                  />
                </div>
              )}

              {/* Severity & Administrator Notes Controls */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                <div>
                  <label
                    htmlFor="admin-hazard-severity"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Official Severity
                  </label>
                  <select
                    id="admin-hazard-severity"
                    value={severityInput}
                    onChange={(e) =>
                      setSeverityInput(e.target.value as HazardSeverity)
                    }
                    className="w-full h-10 px-2.5 rounded-md border border-slate-300 text-xs font-semibold text-[#0B1F3A] bg-white"
                  >
                    <option value="low">Low — Passable Caution</option>
                    <option value="medium">Medium — Partial Block</option>
                    <option value="high">High — Detour Advised</option>
                    <option value="critical">Critical — Road Blocked</option>
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label
                    htmlFor="admin-hazard-notes"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Administrator Verification Notes
                  </label>
                  <input
                    id="admin-hazard-notes"
                    type="text"
                    value={noteInput}
                    onChange={(e) => setNoteInput(e.target.value)}
                    placeholder="Verification source, municipal dispatch unit, detour note..."
                    className="w-full h-10 px-3 rounded-md border border-slate-300 text-xs text-slate-900 placeholder:text-slate-400"
                  />
                </div>
              </div>

              {feedback && (
                <div className="text-xs font-medium text-[#0B1F3A] bg-teal-50 border border-teal-200 rounded-md px-3 py-2">
                  {feedback}
                </div>
              )}

              {/* Verification Actions */}
              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  disabled={busyId === selectedHazard.id}
                  onClick={() => runAction(selectedHazard, 'verified')}
                  className="min-h-[38px] px-3.5 rounded-md bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                  <span>Verify Report</span>
                </button>

                <button
                  type="button"
                  disabled={busyId === selectedHazard.id}
                  onClick={() => runAction(selectedHazard, 'rejected')}
                  className="min-h-[38px] px-3.5 rounded-md bg-white border border-red-300 hover:bg-red-50 text-[#B91C1C] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  <XCircle className="w-4 h-4" aria-hidden="true" />
                  <span>Reject Report</span>
                </button>

                <button
                  type="button"
                  disabled={busyId === selectedHazard.id}
                  onClick={() => runAction(selectedHazard, 'cleared')}
                  className="min-h-[38px] px-3.5 rounded-md bg-[#15803D] hover:bg-[#166534] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                  <span>Mark Road Clear</span>
                </button>

                <button
                  type="button"
                  disabled={busyId === selectedHazard.id}
                  onClick={() => runAction(selectedHazard, 'severity_updated')}
                  className="min-h-[38px] px-3 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  <ClipboardEdit className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Save Severity &amp; Note</span>
                </button>
              </div>

              <p className="text-[11px] text-slate-500">
                Verifying updates official road weights and safe routing across
                Citizen &amp; Control Room maps immediately. Rejected reports are
                excluded from routing.
              </p>

              {/* Verification Audit History */}
              <div className="pt-2 border-t border-slate-100">
                <div className="text-xs font-semibold text-[#0B1F3A] mb-2">
                  Verification Action Log (
                  {selectedHazard.verificationHistory?.length ?? 0})
                </div>
                {!selectedHazard.verificationHistory?.length ? (
                  <p className="text-xs text-slate-500">
                    No verification actions recorded yet for this report.
                  </p>
                ) : (
                  <div className="space-y-1.5 max-h-40 overflow-y-auto">
                    {selectedHazard.verificationHistory.map((log, idx) => (
                      <div
                        key={`${log.timestamp}-${idx}`}
                        className="text-xs bg-slate-50 border border-slate-200 rounded-md px-3 py-2 flex flex-wrap items-center justify-between gap-2"
                      >
                        <div>
                          <span className="font-semibold text-[#0B1F3A] uppercase">
                            {log.action.replace('_', ' ')}
                          </span>
                          <span className="mx-1.5 text-slate-300">·</span>
                          <span className="text-slate-600">{log.byEmail}</span>
                          {log.note && (
                            <p className="text-slate-600 mt-0.5">{log.note}</p>
                          )}
                        </div>
                        <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                          {formatTime(log.timestamp)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
