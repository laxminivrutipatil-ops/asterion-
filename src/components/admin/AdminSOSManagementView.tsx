import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  Navigation,
  Siren,
  UserCheck,
  X,
} from 'lucide-react';
import type { AdminDashboardState } from '../../types/admin';
import type {
  Coordinates,
  SafeRouteResult,
  SOSPriority,
  SOSRequest,
  SOSStatus,
} from '../../types/citizen';
import {
  computeDijkstraSafeRoute,
  fetchStreetAccurateSafeRoute,
  formatDistance,
} from '../../utils/dijkstraRouting';
import type { MapFocusTarget } from './AdminCrisisMapView';

interface AdminSOSManagementViewProps {
  dashboard: AdminDashboardState;
  onUpdateSos: (
    id: string,
    payload: {
      assignedOfficerId?: string | null;
      priority?: SOSPriority;
      status?: SOSStatus;
    }
  ) => Promise<void>;
  onViewOnMap: (target: MapFocusTarget) => void;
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

export function AdminSOSManagementView({
  dashboard,
  onUpdateSos,
  onViewOnMap,
}: AdminSOSManagementViewProps) {
  const [statusFilter, setStatusFilter] = useState<'active' | 'all' | 'completed'>(
    'active'
  );
  const [routeTargetSos, setRouteTargetSos] = useState<SOSRequest | null>(null);
  const [dispatchRoute, setDispatchRoute] = useState<SafeRouteResult | null>(
    null
  );
  const [confirmCompleteSos, setConfirmCompleteSos] =
    useState<SOSRequest | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const routeMapContainerRef = useRef<HTMLDivElement | null>(null);
  const routeMapRef = useRef<L.Map | null>(null);
  const routeLayerRef = useRef<L.LayerGroup | null>(null);

  const activeOfficers = useMemo(
    () =>
      dashboard.officers.filter(
        (o) => o.accountStatus === 'active' && o.availability !== 'off_duty'
      ),
    [dashboard.officers]
  );

  const unassignedSos = useMemo(
    () =>
      dashboard.sosRequests.filter(
        (s) => s.status === 'unassigned' || (!s.assignedOfficerId && s.status !== 'completed' && s.status !== 'cancelled' && s.status !== 'resolved')
      ),
    [dashboard.sosRequests]
  );

  const displayedSos = useMemo(() => {
    return dashboard.sosRequests.filter((s) => {
      const done =
        s.status === 'completed' ||
        s.status === 'cancelled' ||
        s.status === 'resolved';
      if (statusFilter === 'active') return !done;
      if (statusFilter === 'completed') return done;
      return true;
    });
  }, [dashboard.sosRequests, statusFilter]);

  // Determine origin coordinates for safest dispatch route (assigned officer's location or sector hub)
  const routeOrigin: Coordinates = useMemo(() => {
    if (routeTargetSos?.assignedOfficerId) {
      const officer = dashboard.officers.find(
        (o) => o.id === routeTargetSos.assignedOfficerId
      );
      if (officer?.lastSharedLocation) {
        return {
          lat: officer.lastSharedLocation.lat,
          lng: officer.lastSharedLocation.lng,
        };
      }
    }
    return dashboard.sectorCenter;
  }, [routeTargetSos, dashboard.officers, dashboard.sectorCenter]);

  useEffect(() => {
    if (!routeTargetSos) {
      setDispatchRoute(null);
      return;
    }
    const targetAsShelter = {
      id: routeTargetSos.id,
      name: `${routeTargetSos.citizenName || 'Citizen'} (${routeTargetSos.id})`,
      address: 'SOS Location',
      lat: routeTargetSos.lat,
      lng: routeTargetSos.lng,
      capacity: 1,
      occupied: 0,
      status: 'open' as const,
      facilities: [],
      contactPhone: '',
      elevationNote: '',
    };

    const offline = computeDijkstraSafeRoute(
      routeOrigin,
      targetAsShelter,
      dashboard.hazards,
      dashboard.sectorCenter
    );
    setDispatchRoute(offline);

    const controller = new AbortController();
    fetchStreetAccurateSafeRoute(
      routeOrigin,
      targetAsShelter,
      dashboard.hazards,
      dashboard.sectorCenter,
      controller.signal
    ).then((street) => {
      if (!controller.signal.aborted) {
        setDispatchRoute(street);
      }
    });

    return () => controller.abort();
  }, [routeTargetSos, routeOrigin, dashboard.hazards, dashboard.sectorCenter]);

  useEffect(() => {
    if (!routeTargetSos || !routeMapContainerRef.current) return;
    if (!routeMapRef.current) {
      const map = L.map(routeMapContainerRef.current, {
        center: [routeTargetSos.lat, routeTargetSos.lng],
        zoom: 15,
      });
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; OpenStreetMap',
      }).addTo(map);
      routeLayerRef.current = L.layerGroup().addTo(map);
      routeMapRef.current = map;
    }

    const group = routeLayerRef.current;
    const map = routeMapRef.current;
    if (!group || !map) return;
    group.clearLayers();

    // Origin marker
    L.circleMarker([routeOrigin.lat, routeOrigin.lng], {
      radius: 8,
      color: '#FFFFFF',
      weight: 2,
      fillColor: '#0B1F3A',
      fillOpacity: 1,
    })
      .bindPopup('Dispatch Origin (Officer / Command Hub)')
      .addTo(group);

    // Citizen SOS marker
    L.circleMarker([routeTargetSos.lat, routeTargetSos.lng], {
      radius: 9,
      color: '#FFFFFF',
      weight: 2,
      fillColor: '#B91C1C',
      fillOpacity: 1,
    })
      .bindPopup(`SOS: ${routeTargetSos.citizenName || routeTargetSos.id}`)
      .addTo(group);

    // Verified hazards
    for (const h of dashboard.hazards) {
      if (h.status !== 'verified') continue;
      L.circleMarker([h.lat, h.lng], {
        radius: 6,
        color: '#FFFFFF',
        weight: 1.5,
        fillColor: '#D97706',
        fillOpacity: 0.9,
      })
        .bindPopup(`Verified Hazard: ${h.title}`)
        .addTo(group);
    }

    if (dispatchRoute?.isReachable && dispatchRoute.path.length >= 2) {
      const latLngs = dispatchRoute.path.map(
        (p) => [p.lat, p.lng] as [number, number]
      );
      L.polyline(latLngs, {
        color: '#0B1F3A',
        weight: 7,
        opacity: 0.9,
      }).addTo(group);
      L.polyline(latLngs, {
        color: dispatchRoute.hasCautionSegments ? '#F59E0B' : '#0D9488',
        weight: 3.5,
        opacity: 1,
      }).addTo(group);
      map.fitBounds(L.latLngBounds(latLngs), { padding: [36, 36], maxZoom: 16 });
    } else {
      map.setView([routeTargetSos.lat, routeTargetSos.lng], 15);
    }
  }, [routeTargetSos, dispatchRoute, routeOrigin, dashboard.hazards]);

  useEffect(() => {
    if (!routeTargetSos && routeMapRef.current) {
      routeMapRef.current.remove();
      routeMapRef.current = null;
      routeLayerRef.current = null;
    }
  }, [routeTargetSos]);

  const handleAction = async (
    id: string,
    payload: {
      assignedOfficerId?: string | null;
      priority?: SOSPriority;
      status?: SOSStatus;
    },
    msg: string
  ) => {
    setBusyId(id);
    setFeedback(null);
    try {
      await onUpdateSos(id, payload);
      setFeedback(msg);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Update failed.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* Prominent Unassigned SOS Banner */}
      {unassignedSos.length > 0 && (
        <section className="bg-red-50 border border-red-200 rounded-lg p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-[#B91C1C]">
              <Siren className="w-5 h-5" aria-hidden="true" />
              <h2 className="font-display font-bold text-sm">
                Unassigned SOS Requests Requiring Dispatch ({unassignedSos.length})
              </h2>
            </div>
            <span className="text-[11px] font-semibold text-red-900">
              Immediate Officer Assignment Needed
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {unassignedSos.map((sos) => (
              <div
                key={sos.id}
                className="bg-white rounded-md border border-red-200 p-3 flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <div>
                  <div className="font-bold text-[#0B1F3A]">
                    {sos.id} · {sos.citizenName || 'Citizen Distress Signal'}
                  </div>
                  <div className="text-slate-600">
                    {sos.peopleCount}{' '}
                    {sos.peopleCount === 1 ? 'person' : 'people'} ·{' '}
                    <span className="uppercase font-semibold text-[#B91C1C]">
                      {sos.urgency}
                    </span>{' '}
                    ·{' '}
                    <span className="font-mono tabular-nums">
                      {sos.lat.toFixed(4)}, {sos.lng.toFixed(4)}
                    </span>
                  </div>
                </div>
                <select
                  aria-label={`Quick assign officer to ${sos.id}`}
                  value=""
                  disabled={busyId === sos.id}
                  onChange={(e) => {
                    if (!e.target.value) return;
                    handleAction(
                      sos.id,
                      { assignedOfficerId: e.target.value, status: 'assigned' },
                      `Assigned rescue officer to ${sos.id}.`
                    );
                  }}
                  className="h-8 px-2.5 rounded border border-red-300 bg-white text-xs font-semibold text-[#0B1F3A]"
                >
                  <option value="">Assign Officer...</option>
                  {activeOfficers.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.name} ({o.availability})
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Filter Header */}
      <div className="bg-white rounded-lg border border-slate-200 p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5">
          {(
            [
              { id: 'active', label: 'Active Requests' },
              { id: 'all', label: 'All SOS History' },
              { id: 'completed', label: 'Completed / Cancelled' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setStatusFilter(t.id)}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                statusFilter === t.id
                  ? 'bg-[#0B1F3A] text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {feedback && (
          <div className="text-xs font-medium text-[#0D9488]">{feedback}</div>
        )}
      </div>

      {/* Embedded Safest Dispatch Route Map Drawer when triggered */}
      {routeTargetSos && (
        <section className="bg-white rounded-lg border border-slate-300 overflow-hidden shadow-sm">
          <div className="px-4 py-3 bg-[#0B1F3A] text-white flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="font-display font-bold text-sm flex items-center gap-2">
                <Navigation className="w-4 h-4 text-teal-300" aria-hidden="true" />
                <span>
                  Safest Dispatch Route to {routeTargetSos.citizenName || routeTargetSos.id}
                </span>
              </div>
              <div className="text-xs text-slate-300 font-mono tabular-nums mt-0.5">
                {dispatchRoute?.isReachable
                  ? `${formatDistance(dispatchRoute.totalDistanceMeters)} · Avoids ${dispatchRoute.avoidedHazardsCount} verified hazard(s) · ${
                      dispatchRoute.routeSource === 'street'
                        ? 'Street-Accurate Route'
                        : 'Dijkstra Corridor'
                    }`
                  : 'Direct corridor blocked by verified hazards — inspect map carefully'}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setRouteTargetSos(null)}
              className="p-1.5 rounded hover:bg-white/15 cursor-pointer"
              aria-label="Close route preview"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
          <div ref={routeMapContainerRef} className="w-full h-72 bg-slate-100" />
        </section>
      )}

      {/* SOS Table / Cards */}
      <div className="space-y-3">
        {displayedSos.length === 0 ? (
          <div className="bg-white rounded-lg border border-slate-200 p-10 text-center text-xs text-slate-500">
            No SOS requests in this view.
          </div>
        ) : (
          displayedSos.map((sos) => {
            const isClosed =
              sos.status === 'completed' ||
              sos.status === 'cancelled' ||
              sos.status === 'resolved';
            return (
              <article
                key={sos.id}
                className="bg-white rounded-lg border border-slate-200 p-4 space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-mono font-bold text-[#0B1F3A]">
                        {sos.id}
                      </span>
                      <span className="text-slate-300" aria-hidden="true">
                        ·
                      </span>
                      <span
                        className={`font-bold uppercase ${
                          sos.status === 'unassigned'
                            ? 'text-[#B91C1C]'
                            : isClosed
                              ? 'text-[#15803D]'
                              : 'text-[#0D9488]'
                        }`}
                      >
                        {sos.status === 'acknowledged'
                          ? 'Accepted'
                          : sos.status.replace('_', ' ')}
                      </span>
                      <span className="text-slate-300" aria-hidden="true">
                        ·
                      </span>
                      <span className="font-mono text-slate-500 tabular-nums">
                        {formatTime(sos.createdAt)}
                      </span>
                    </div>
                    <h3 className="font-display font-bold text-base text-[#0B1F3A] mt-0.5">
                      {sos.citizenName || 'Citizen Distress Signal'} —{' '}
                      {sos.peopleCount}{' '}
                      {sos.peopleCount === 1 ? 'person' : 'people'}
                    </h3>
                    <p className="text-xs text-slate-600 mt-0.5">
                      Urgency: <strong className="uppercase">{sos.urgency}</strong>{' '}
                      · Coordinates:{' '}
                      <span className="font-mono tabular-nums">
                        {sos.lat.toFixed(5)}, {sos.lng.toFixed(5)}
                      </span>
                      {sos.note ? ` · Note: "${sos.note}"` : ''}
                    </p>
                    {(sos.rejectionReason || sos.inaccessibleReason) && (
                      <div className="mt-1.5 inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-amber-50 border border-amber-200 text-[11px] font-medium text-amber-900">
                        <AlertCircle className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                        <span>
                          {sos.inaccessibleReason
                            ? `Inaccessible Report: ${sos.inaccessibleReason}`
                            : `Returned by Officer: ${sos.rejectionReason}`}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        onViewOnMap({
                          lat: sos.lat,
                          lng: sos.lng,
                          label: `SOS ${sos.id}: ${sos.citizenName || 'Citizen'}`,
                        })
                      }
                      className="h-8 px-3 rounded border border-slate-300 hover:bg-slate-50 text-xs font-semibold text-[#0B1F3A] inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>View on Map</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setRouteTargetSos(sos)}
                      className="h-8 px-3 rounded bg-[#0B1F3A] hover:bg-[#132E54] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Navigation className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Safest Route</span>
                    </button>
                  </div>
                </div>

                {/* Controls Row */}
                <div className="pt-2.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div className="flex flex-wrap items-center gap-3">
                    <label className="flex items-center gap-1.5">
                      <UserCheck
                        className="w-3.5 h-3.5 text-slate-500"
                        aria-hidden="true"
                      />
                      <span className="font-semibold text-slate-700">
                        Rescue Officer:
                      </span>
                      <select
                        disabled={isClosed || busyId === sos.id}
                        value={sos.assignedOfficerId ?? ''}
                        onChange={(e) =>
                          handleAction(
                            sos.id,
                            {
                              assignedOfficerId: e.target.value || null,
                              status: e.target.value ? 'assigned' : 'unassigned',
                            },
                            `Updated officer assignment for ${sos.id}.`
                          )
                        }
                        className="h-8 px-2 rounded border border-slate-300 bg-white font-medium text-[#0B1F3A]"
                      >
                        <option value="">Unassigned</option>
                        {dashboard.officers
                          .filter((o) => o.accountStatus === 'active')
                          .map((o) => (
                            <option key={o.id} value={o.id}>
                              {o.name} ({o.availability})
                            </option>
                          ))}
                      </select>
                    </label>

                    <label className="flex items-center gap-1.5">
                      <span className="font-semibold text-slate-700">
                        Priority:
                      </span>
                      <select
                        disabled={isClosed || busyId === sos.id}
                        value={sos.priority ?? 'high'}
                        onChange={(e) =>
                          handleAction(
                            sos.id,
                            { priority: e.target.value as SOSPriority },
                            `Updated priority for ${sos.id}.`
                          )
                        }
                        className="h-8 px-2 rounded border border-slate-300 bg-white font-semibold capitalize text-[#0B1F3A]"
                      >
                        <option value="low">Low</option>
                        <option value="medium">Medium</option>
                        <option value="high">High</option>
                        <option value="critical">Critical</option>
                      </select>
                    </label>

                    {!isClosed && (
                      <label className="flex items-center gap-1.5">
                        <span className="font-semibold text-slate-700">
                          Progress:
                        </span>
                        <select
                          disabled={busyId === sos.id}
                          value={sos.status}
                          onChange={(e) =>
                            handleAction(
                              sos.id,
                              { status: e.target.value as SOSStatus },
                              `Updated ${sos.id} status.`
                            )
                          }
                          className="h-8 px-2 rounded border border-slate-300 bg-white font-semibold text-[#0B1F3A]"
                        >
                          <option value="unassigned">Unassigned</option>
                          <option value="assigned">Assigned</option>
                          <option value="acknowledged">Accepted</option>
                          <option value="en_route">En Route</option>
                          <option value="cancelled">Cancelled</option>
                        </select>
                      </label>
                    )}
                  </div>

                  {!isClosed && (
                    <button
                      type="button"
                      disabled={busyId === sos.id}
                      onClick={() => setConfirmCompleteSos(sos)}
                      className="h-8 px-3 rounded bg-[#15803D] hover:bg-[#166534] text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Mark Completed</span>
                    </button>
                  )}
                </div>
              </article>
            );
          })
        )}
      </div>

      {/* Explicit Confirmation Dialog before marking SOS Completed */}
      {confirmCompleteSos && (
        <div
          className="fixed inset-0 z-[1200] bg-[#0B1F3A]/55 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white rounded-xl border border-slate-200 shadow-2xl max-w-md w-full p-5 space-y-4">
            <div className="flex items-start gap-3">
              <AlertCircle
                className="w-5 h-5 text-[#15803D] shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <div>
                <h3 className="font-display font-bold text-sm text-[#0B1F3A]">
                  Confirm SOS Completion ({confirmCompleteSos.id})
                </h3>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  Confirm that rescue teams have safely reached or evacuated{' '}
                  <strong>
                    {confirmCompleteSos.citizenName || 'this citizen'}
                  </strong>
                  . Completing this SOS will release the assigned rescue officer
                  back to available status.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setConfirmCompleteSos(null)}
                className="h-9 px-3.5 rounded-md border border-slate-300 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  const target = confirmCompleteSos;
                  setConfirmCompleteSos(null);
                  await handleAction(
                    target.id,
                    { status: 'completed' },
                    `Marked ${target.id} as completed.`
                  );
                }}
                className="h-9 px-3.5 rounded-md bg-[#15803D] hover:bg-[#166534] text-white text-xs font-semibold cursor-pointer"
              >
                Confirm Rescue Completed
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
