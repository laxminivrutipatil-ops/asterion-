import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  KeyRound,
  LocateFixed,
  MapPin,
  ShieldAlert,
  WifiOff,
  X,
} from 'lucide-react';
import type { HazardSeverity, HazardType } from '../../types/citizen';
import type {
  CalculatedRoute,
  CitizenAssignment,
  OfficerLocationState,
  QueuedSyncAction,
  SectorRoadEdge,
  SectorRoadNode,
} from '../../types/rescue';
import { validateReasonInput } from '../../utils/rescueWorkflow';
import { formatClockTime } from '../../utils/time';

export type ActiveDialogType =
  | null
  | 'reject'
  | 'unsafe_route'
  | 'inaccessible'
  | 'mark_rescued'
  | 'location'
  | 'sync_log'
  | 'change_password';

interface ActionDialogsProps {
  activeDialog: ActiveDialogType;
  onClose: () => void;
  selectedAssignment: CitizenAssignment | null;
  route: CalculatedRoute | null;
  edges: SectorRoadEdge[];
  nodes: SectorRoadNode[];
  location: OfficerLocationState;
  onRequestBrowserGps: () => void;
  onSelectManualNode: (nodeId: string) => void;
  onSubmitReject: (reason: string) => Promise<void>;
  onSubmitRouteUnsafe: (input: {
    type: HazardType;
    severity: HazardSeverity;
    title: string;
    description: string;
    lat: number;
    lng: number;
  }) => Promise<void>;
  onSubmitInaccessible: (reason: string) => Promise<void>;
  onConfirmMarkRescued: () => Promise<void>;
  onChangePassword: (input: {
    currentPassword: string;
    newPassword: string;
  }) => Promise<void>;
  syncLog: QueuedSyncAction[];
  offlineQueue: QueuedSyncAction[];
  isOffline: boolean;
}

const REJECT_PRESETS = [
  'Vehicle equipment unsuitable for flood depth',
  'Currently engaged with higher-acuity medical rescue',
  'Route cut off; closer unit needed',
];

export const ActionDialogs: React.FC<ActionDialogsProps> = ({
  activeDialog,
  onClose,
  selectedAssignment,
  route,
  edges,
  nodes,
  location,
  onRequestBrowserGps,
  onSelectManualNode,
  onSubmitReject,
  onSubmitRouteUnsafe,
  onSubmitInaccessible,
  onConfirmMarkRescued,
  onChangePassword,
  syncLog,
  offlineQueue,
  isOffline,
}) => {
  const [reason, setReason] = useState('');
  const [selectedEdgeId, setSelectedEdgeId] = useState('');
  const [hazardType, setHazardType] = useState<HazardType>('blocked_road');
  const [hazardSeverity, setHazardSeverity] =
    useState<HazardSeverity>('critical');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const routeEdges = route
    ? route.edgeIds
        .map((id) => edges.find((e) => e.id === id))
        .filter((e): e is SectorRoadEdge => Boolean(e))
    : [];

  useEffect(() => {
    setReason('');
    setError(null);
    setSubmitting(false);
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setHazardType('blocked_road');
    setHazardSeverity('critical');
    if (activeDialog === 'unsafe_route') {
      setSelectedEdgeId(routeEdges[0]?.id ?? edges[0]?.id ?? 'current_gps');
    }
  }, [activeDialog, selectedAssignment?.id]);

  useEffect(() => {
    if (!activeDialog) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeDialog, onClose]);

  if (!activeDialog) return null;

  const handleRejectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const validationErr = validateReasonInput(reason);
    if (validationErr) {
      setError(validationErr);
      return;
    }
    setSubmitting(true);
    try {
      await onSubmitReject(reason.trim());
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reject SOS.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleUnsafeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const validationErr = validateReasonInput(reason);
    if (validationErr) {
      setError(validationErr);
      return;
    }

    let lat = location.lat ?? selectedAssignment?.lat ?? 19.076;
    let lng = location.lng ?? selectedAssignment?.lng ?? 72.8777;
    let streetLabel = 'Active Rescue Corridor';

    if (selectedEdgeId && selectedEdgeId !== 'current_gps') {
      const edge = edges.find((ed) => ed.id === selectedEdgeId);
      if (edge) {
        const nA = nodes.find((n) => n.id === edge.from);
        const nB = nodes.find((n) => n.id === edge.to);
        if (nA && nB) {
          lat = (nA.lat + nB.lat) / 2;
          lng = (nA.lng + nB.lng) / 2;
        }
        streetLabel = edge.streetName;
      }
    }

    setSubmitting(true);
    try {
      await onSubmitRouteUnsafe({
        type: hazardType,
        severity: hazardSeverity,
        title: `Field Report: ${streetLabel} Unsafe`,
        description: reason.trim(),
        lat,
        lng,
      });
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to submit route hazard.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleInaccessibleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const validationErr = validateReasonInput(reason);
    if (validationErr) {
      setError(validationErr);
      return;
    }
    setSubmitting(true);
    try {
      await onSubmitInaccessible(reason.trim());
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Failed to report inaccessible location.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!currentPassword) {
      setError('Please enter your current password.');
      return;
    }
    if (newPassword.length < 8) {
      setError('New password must be at least 8 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('New passwords do not match.');
      return;
    }
    setSubmitting(true);
    try {
      await onChangePassword({ currentPassword, newPassword });
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to update password.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[1000] bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      {/* 1. REJECT REQUEST DIALOG */}
      {activeDialog === 'reject' && selectedAssignment && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="reject-dialog-title"
          className="bg-white rounded-xl border border-slate-200 shadow-xl w-full max-w-md overflow-hidden"
        >
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <h3
              id="reject-dialog-title"
              className="text-base font-bold text-[#0B1F3A]"
            >
              Reject Rescue Request ({selectedAssignment.requestId})
            </h3>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close reject dialog"
              className="p-1 text-slate-400 hover:text-slate-700 rounded cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <form onSubmit={handleRejectSubmit} className="p-5 space-y-4">
            <p className="text-xs text-slate-600 leading-relaxed">
              Provide a brief explanation so the Administrator Control Room can
              immediately reassign{' '}
              <strong>{selectedAssignment.citizenName}</strong> to another
              rescue officer.
            </p>

            <div className="space-y-1.5">
              <div className="text-xs font-semibold text-slate-700">
                Quick reasons:
              </div>
              <div className="flex flex-wrap gap-1.5">
                {REJECT_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => {
                      setReason(preset);
                      setError(null);
                    }}
                    className="text-left text-xs px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 transition-colors cursor-pointer"
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label
                htmlFor="reject-reason-input"
                className="block text-xs font-semibold text-slate-800 mb-1.5"
              >
                Rejection Reason <span className="text-red-600">*</span>
              </label>
              <textarea
                id="reject-reason-input"
                rows={3}
                value={reason}
                onChange={(e) => {
                  setReason(e.target.value);
                  setError(null);
                }}
                placeholder="Explain why this unit cannot complete the rescue..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600"
              />
              {error && (
                <p
                  role="alert"
                  className="text-xs text-red-700 font-medium mt-1"
                >
                  {error}
                </p>
              )}
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-sm font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 min-h-[42px] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 text-sm font-bold text-white bg-red-600 rounded-lg hover:bg-red-700 min-h-[42px] cursor-pointer disabled:opacity-60"
              >
                {submitting ? 'Submitting...' : 'Submit Rejection'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* 2. REPORT ROUTE UNSAFE DIALOG */}
      {activeDialog === 'unsafe_route' && selectedAssignment && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="unsafe-route-dialog-title"
          className="bg-white rounded-xl border border-slate-200 shadow-xl w-full max-w-md overflow-hidden"
        >
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <h3
              id="unsafe-route-dialog-title"
              className="text-base font-bold text-[#0B1F3A] flex items-center gap-2"
            >
              <AlertTriangle className="w-5 h-5 text-orange-600" />
              Report Route Unsafe
            </h3>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close report unsafe route dialog"
              className="p-1 text-slate-400 hover:text-slate-700 rounded cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <form onSubmit={handleUnsafeSubmit} className="p-5 space-y-3.5">
            <p className="text-xs text-slate-600 leading-relaxed">
              This publishes a field-verified hazard to the Control Room and
              Citizen Portal, and immediately recalculates the safest alternate
              route.
            </p>

            <div>
              <label
                htmlFor="unsafe-segment-select"
                className="block text-xs font-semibold text-slate-800 mb-1"
              >
                Affected Road Corridor
              </label>
              <select
                id="unsafe-segment-select"
                value={selectedEdgeId}
                onChange={(e) => setSelectedEdgeId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 bg-white min-h-[40px]"
              >
                {(routeEdges.length > 0 ? routeEdges : edges.slice(0, 15)).map(
                  (edge) => (
                    <option key={edge.id} value={edge.id}>
                      {edge.streetName} ({Math.round(edge.distanceMeters)} m)
                    </option>
                  )
                )}
                <option value="current_gps">
                  My Current Position ({location.label})
                </option>
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label
                  htmlFor="unsafe-type-select"
                  className="block text-xs font-semibold text-slate-800 mb-1"
                >
                  Hazard Category
                </label>
                <select
                  id="unsafe-type-select"
                  value={hazardType}
                  onChange={(e) => setHazardType(e.target.value as HazardType)}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs text-slate-900 bg-white h-10"
                >
                  <option value="blocked_road">Blocked Road</option>
                  <option value="waterlogging">Deep Waterlogging</option>
                  <option value="fallen_tree">Fallen Tree / Debris</option>
                  <option value="power_line">Downed Power Line</option>
                  <option value="structural_collapse">Structural Collapse</option>
                  <option value="landslide">Landslide</option>
                </select>
              </div>
              <div>
                <label
                  htmlFor="unsafe-severity-select"
                  className="block text-xs font-semibold text-slate-800 mb-1"
                >
                  Severity
                </label>
                <select
                  id="unsafe-severity-select"
                  value={hazardSeverity}
                  onChange={(e) =>
                    setHazardSeverity(e.target.value as HazardSeverity)
                  }
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs text-slate-900 bg-white h-10"
                >
                  <option value="critical">Critical (Impassable)</option>
                  <option value="high">High (Detour Advised)</option>
                  <option value="medium">Medium (Caution)</option>
                </select>
              </div>
            </div>

            <div>
              <label
                htmlFor="unsafe-reason-input"
                className="block text-xs font-semibold text-slate-800 mb-1"
              >
                Hazard Description <span className="text-red-600">*</span>
              </label>
              <textarea
                id="unsafe-reason-input"
                rows={3}
                value={reason}
                onChange={(e) => {
                  setReason(e.target.value);
                  setError(null);
                }}
                placeholder="e.g., Rapid water rise covering lane markers, downed power lines..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400"
              />
              {error && (
                <p
                  role="alert"
                  className="text-xs text-red-700 font-medium mt-1"
                >
                  {error}
                </p>
              )}
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-sm font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 min-h-[42px] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 text-sm font-bold text-white bg-orange-600 rounded-lg hover:bg-orange-700 min-h-[42px] cursor-pointer disabled:opacity-60"
              >
                {submitting ? 'Reporting...' : 'Report & Recalculate Route'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* 3. REPORT INACCESSIBLE LOCATION DIALOG */}
      {activeDialog === 'inaccessible' && selectedAssignment && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="inaccessible-dialog-title"
          className="bg-white rounded-xl border border-slate-200 shadow-xl w-full max-w-md overflow-hidden"
        >
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <h3
              id="inaccessible-dialog-title"
              className="text-base font-bold text-[#0B1F3A] flex items-center gap-2"
            >
              <ShieldAlert className="w-5 h-5 text-red-600" />
              Report Inaccessible Location
            </h3>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close report inaccessible location dialog"
              className="p-1 text-slate-400 hover:text-slate-700 rounded cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <form onSubmit={handleInaccessibleSubmit} className="p-5 space-y-4">
            <p className="text-xs text-slate-600 leading-relaxed">
              Record why <strong>{selectedAssignment.address}</strong> cannot be
              reached by your unit. The Administrator Control Room will be alerted
              immediately for boat or specialized rescue reassignment.
            </p>

            <div>
              <label
                htmlFor="inaccessible-reason-input"
                className="block text-xs font-semibold text-slate-800 mb-1.5"
              >
                Reason Location Is Inaccessible{' '}
                <span className="text-red-600">*</span>
              </label>
              <textarea
                id="inaccessible-reason-input"
                rows={3}
                value={reason}
                onChange={(e) => {
                  setReason(e.target.value);
                  setError(null);
                }}
                placeholder="e.g., Street completely submerged >1.2m; swift-water boat team required..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400"
              />
              {error && (
                <p
                  role="alert"
                  className="text-xs text-red-700 font-medium mt-1"
                >
                  {error}
                </p>
              )}
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-sm font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 min-h-[42px] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 text-sm font-bold text-white bg-red-600 rounded-lg hover:bg-red-700 min-h-[42px] cursor-pointer disabled:opacity-60"
              >
                {submitting ? 'Notifying...' : 'Notify Administrator'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* 4. MARK RESCUED CONFIRMATION DIALOG */}
      {activeDialog === 'mark_rescued' && selectedAssignment && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="mark-rescued-dialog-title"
          className="bg-white rounded-xl border border-slate-200 shadow-xl w-full max-w-md overflow-hidden"
        >
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <h3
              id="mark-rescued-dialog-title"
              className="text-base font-bold text-[#0B1F3A] flex items-center gap-2"
            >
              <CheckCircle2 className="w-5 h-5 text-emerald-700" />
              Confirm Citizen Rescued
            </h3>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close mark rescued confirmation"
              className="p-1 text-slate-400 hover:text-slate-700 rounded cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="p-5 space-y-4">
            <p className="text-sm text-slate-700 leading-relaxed">
              Confirm that <strong>{selectedAssignment.citizenName}</strong> (
              <span className="font-mono-tabular font-semibold">
                {selectedAssignment.requestId}
              </span>
              , {selectedAssignment.peopleCount}{' '}
              {selectedAssignment.peopleCount === 1 ? 'person' : 'people'}) has
              been safely rescued.
            </p>
            <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
              Submitting will mark this SOS request as <strong>Completed</strong>
              , release your unit back to Available if no other SOS is active, and
              update both the <strong>Administrator Control Room</strong> and{' '}
              <strong>Citizen Portal</strong>.
            </div>

            {error && (
              <p role="alert" className="text-xs text-red-700 font-medium">
                {error}
              </p>
            )}

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-sm font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 min-h-[42px] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={async () => {
                  setSubmitting(true);
                  try {
                    await onConfirmMarkRescued();
                    onClose();
                  } catch (err) {
                    setError(
                      err instanceof Error
                        ? err.message
                        : 'Failed to mark rescued.'
                    );
                  } finally {
                    setSubmitting(false);
                  }
                }}
                className="px-4 py-2 text-sm font-bold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 min-h-[42px] cursor-pointer disabled:opacity-60"
              >
                {submitting ? 'Confirming...' : 'Confirm Mark Rescued'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 5. LOCATION & GPS MANAGEMENT MODAL */}
      {activeDialog === 'location' && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="location-dialog-title"
          className="bg-white rounded-xl border border-slate-200 shadow-xl w-full max-w-md overflow-hidden"
        >
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <h3
              id="location-dialog-title"
              className="text-base font-bold text-[#0B1F3A] flex items-center gap-2"
            >
              <MapPin className="w-5 h-5 text-blue-600" />
              Officer Location &amp; GPS Permission
            </h3>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close location settings dialog"
              className="p-1 text-slate-400 hover:text-slate-700 rounded cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="p-5 space-y-4">
            <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 text-xs space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Current Source:</span>
                <span className="font-bold text-[#0B1F3A]">
                  {location.source === 'gps_live'
                    ? 'Active Browser GPS'
                    : location.source === 'manual'
                      ? 'Manual Staging Selection'
                      : location.source === 'last_known'
                        ? 'Last Known Position'
                        : 'Unavailable'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Last Updated:</span>
                <span className="font-mono-tabular font-semibold text-slate-800">
                  {formatClockTime(location.updatedAt)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Sharing With Admin:</span>
                <span className="font-semibold text-slate-800">
                  {location.sharedWithAdmin
                    ? 'Enabled (On-duty, Online, GPS Granted)'
                    : 'Not Sharing (Requires On-duty + Online + GPS)'}
                </span>
              </div>
              {location.lat !== null && location.lng !== null && (
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Coordinates:</span>
                  <span className="font-mono-tabular text-slate-700">
                    {location.lat.toFixed(5)}, {location.lng.toFixed(5)}
                  </span>
                </div>
              )}
            </div>

            {location.errorMessage && (
              <div
                role="alert"
                className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900"
              >
                {location.errorMessage}
              </div>
            )}

            <button
              type="button"
              onClick={onRequestBrowserGps}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-bold text-white bg-blue-700 rounded-lg hover:bg-blue-800 min-h-[44px] cursor-pointer"
            >
              <LocateFixed className="w-4 h-4" />
              Request Real Device GPS
            </button>

            <div className="pt-3 border-t border-slate-200">
              <label
                htmlFor="manual-node-select"
                className="block text-xs font-semibold text-slate-800 mb-1.5"
              >
                Or Select Manual Staging Intersection
              </label>
              <select
                id="manual-node-select"
                value={location.nodeId}
                onChange={(e) => onSelectManualNode(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 bg-white min-h-[42px]"
              >
                {nodes.map((node) => (
                  <option key={node.id} value={node.id}>
                    {node.label}
                  </option>
                ))}
              </select>
              <p className="text-[11px] text-slate-500 mt-1.5">
                Manual selections are labeled as Staging and are never presented
                as live GPS.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* 6. ADMIN & CITIZEN SYNC FEED / INDEXEDDB QUEUE MODAL */}
      {activeDialog === 'sync_log' && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="sync-log-dialog-title"
          className="bg-white rounded-xl border border-slate-200 shadow-xl w-full max-w-xl max-h-[82vh] flex flex-col overflow-hidden"
        >
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h3
                id="sync-log-dialog-title"
                className="text-base font-bold text-[#0B1F3A]"
              >
                Administrator &amp; Citizen Portal Sync Feed
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Shows dispatch notifications and IndexedDB offline sync queue
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close sync feed dialog"
              className="p-1 text-slate-400 hover:text-slate-700 rounded cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="p-5 overflow-y-auto space-y-5 text-xs">
            <div>
              <h4 className="font-bold text-slate-900 mb-2 flex items-center gap-1.5">
                <WifiOff className="w-4 h-4 text-amber-600" />
                IndexedDB Offline Queue ({offlineQueue.length})
              </h4>
              {offlineQueue.length === 0 ? (
                <p className="text-slate-500">
                  No actions waiting in the offline queue.{' '}
                  {isOffline
                    ? 'Any status changes performed while offline will be queued here.'
                    : 'All updates are synchronized.'}
                </p>
              ) : (
                <ul className="space-y-2">
                  {offlineQueue.map((item) => (
                    <li
                      key={item.id}
                      className="p-3 rounded-lg bg-amber-50 border border-amber-200"
                    >
                      <div className="flex items-center justify-between gap-2 font-semibold text-amber-900">
                        <span>{item.summary}</span>
                        <span className="font-mono-tabular">Queued</span>
                      </div>
                      <div className="text-amber-800 mt-1">
                        Target: {item.target} · Created{' '}
                        {formatClockTime(item.createdAt)}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="pt-4 border-t border-slate-200">
              <h4 className="font-bold text-slate-900 mb-2 flex items-center gap-1.5">
                <Clock className="w-4 h-4 text-blue-600" />
                Delivered Notifications ({syncLog.length})
              </h4>
              {syncLog.length === 0 ? (
                <p className="text-slate-500">
                  No dispatch notifications recorded for this shift yet.
                </p>
              ) : (
                <ul className="space-y-2">
                  {syncLog.map((item) => (
                    <li
                      key={item.id}
                      className="p-3 rounded-lg bg-slate-50 border border-slate-200"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[#0B1F3A]">
                          {item.summary}
                        </span>
                        <span className="font-mono-tabular text-emerald-700 font-semibold shrink-0">
                          Synced {formatClockTime(item.syncedAt ?? item.createdAt)}
                        </span>
                      </div>
                      <div className="text-slate-600 mt-1">
                        Destination: <strong>{item.target}</strong>
                        {item.requestId ? ` · ${item.requestId}` : ''} · Officer{' '}
                        {item.officerName}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 7. CHANGE PASSWORD DIALOG */}
      {activeDialog === 'change_password' && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="rescue-pw-dialog-title"
          className="bg-white rounded-xl border border-slate-200 shadow-2xl max-w-md w-full overflow-hidden"
        >
          <div className="px-5 py-3.5 bg-[#0B1F3A] text-white flex items-center justify-between">
            <div className="flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-teal-300" aria-hidden="true" />
              <h3
                id="rescue-pw-dialog-title"
                className="font-display font-bold text-sm"
              >
                Update Officer Password
              </h3>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="text-slate-300 hover:text-white cursor-pointer"
              aria-label="Close password dialog"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <form onSubmit={handlePasswordSubmit} className="p-5 space-y-3.5 text-xs">
            {error && (
              <div className="rounded-md bg-red-50 border border-red-200 px-3 py-2 text-red-900">
                {error}
              </div>
            )}

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Current Password
              </label>
              <input
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Enter current password"
                className="w-full h-9 px-3 rounded-md border border-slate-300"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                New Password (min. 8 characters)
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Enter new strong password"
                className="w-full h-9 px-3 rounded-md border border-slate-300"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Confirm New Password
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Repeat new password"
                className="w-full h-9 px-3 rounded-md border border-slate-300"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
              <button
                type="button"
                onClick={onClose}
                className="h-9 px-4 rounded-md border border-slate-300 text-slate-700 font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="h-9 px-4 rounded-md bg-[#0D9488] hover:bg-[#0F766E] text-white font-semibold cursor-pointer disabled:opacity-60"
              >
                {submitting ? 'Saving...' : 'Save Password'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
