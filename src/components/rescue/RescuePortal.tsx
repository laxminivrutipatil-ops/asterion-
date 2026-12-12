import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, Info, X } from 'lucide-react';
import { useRescueSession } from '../../hooks/useRescueSession';
import {
  clearAllOfficerOfflineData,
  clearRescueOfflineQueue,
  enqueueRescueOfflineAction,
  loadCachedRescueSnapshot,
  loadRescueOfflineQueue,
  saveCachedRescueSnapshot,
} from '../../services/rescueOfflineStore';
import type {
  Coordinates,
  HazardReport,
  HazardSeverity,
  HazardType,
} from '../../types/citizen';
import type {
  CalculatedRoute,
  DispatchActionType,
  DispatchEventTarget,
  OfficerLocationState,
  QueuedSyncAction,
  RescueDashboardState,
  RescueUiAvailability,
} from '../../types/rescue';
import {
  buildSectorCorridors,
  calculateHaversineMeters,
  calculateOfflineDijkstraRescueRoute,
  fetchStreetSafeRescueRoute,
  findNearestRoadNode,
} from '../../utils/rescueRouting';
import {
  getAssignmentsForOfficer,
  mapAvailabilityToUi,
  mapUiToAvailability,
} from '../../utils/rescueWorkflow';
import { ActionDialogs, type ActiveDialogType } from './ActionDialogs';
import {
  AssignedCitizensPanel,
  type InspectorTab,
} from './AssignedCitizensPanel';
import { BottomActionBar } from './BottomActionBar';
import { OfficerProfileDrawer } from './OfficerProfileDrawer';
import { RescueHeader } from './RescueHeader';
import { RescueLoginView } from './RescueLoginView';
import { SafeRoutePanel } from './SafeRoutePanel';

interface RescuePortalProps {
  onReturnToCitizen: () => void;
  onOpenAdmin: () => void;
}

interface FeedbackBanner {
  id: string;
  tone: 'success' | 'info' | 'warning';
  message: string;
}

function createId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export const RescuePortal: React.FC<RescuePortalProps> = ({
  onReturnToCitizen,
  onOpenAdmin,
}) => {
  const rescue = useRescueSession();
  const [profileOpen, setProfileOpen] = useState(false);

  const [browserOnline, setBrowserOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [isManualOffline, setIsManualOffline] = useState(false);
  const isOffline = !browserOnline || isManualOffline;

  const [cachedSnapshot, setCachedSnapshot] =
    useState<RescueDashboardState | null>(null);
  const [offlineQueue, setOfflineQueue] = useState<QueuedSyncAction[]>([]);
  const [localSyncLog, setLocalSyncLog] = useState<QueuedSyncAction[]>([]);
  const [lastSyncedAt, setLastSyncedAt] = useState<string>(() =>
    new Date().toISOString()
  );
  const [hydratedOfficerId, setHydratedOfficerId] = useState<string | null>(
    null
  );

  const [selectedAssignmentId, setSelectedAssignmentId] = useState<string | null>(
    null
  );
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('overview');
  const [activeDialog, setActiveDialog] = useState<ActiveDialogType>(null);
  const [banner, setBanner] = useState<FeedbackBanner | null>(null);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsFocusToken, setGpsFocusToken] = useState(0);
  const [actionBusy, setActionBusy] = useState(false);
  const [calculatedRoute, setCalculatedRoute] =
    useState<CalculatedRoute | null>(null);

  const [location, setLocation] = useState<OfficerLocationState>({
    source: 'manual',
    nodeId: 'n_2_2',
    label: 'Sector Staging Hub',
    lat: null,
    lng: null,
    accuracyMeters: null,
    updatedAt: null,
    permissionState: 'prompt',
    sharedWithAdmin: false,
  });

  const gpsWatchIdRef = useRef<number | null>(null);
  const lastUploadedGpsRef = useRef<{
    lat: number;
    lng: number;
    time: number;
  } | null>(null);
  const prevOfflineRef = useRef<boolean>(isOffline);
  const flushingQueueRef = useRef<boolean>(false);

  const showBanner = useCallback(
    (tone: FeedbackBanner['tone'], message: string) => {
      setBanner({ id: createId('msg'), tone, message });
    },
    []
  );

  const activeDashboard = rescue.dashboard ?? cachedSnapshot;
  const activeOfficer = activeDashboard?.officer ?? rescue.session?.officer ?? null;
  const officerId = activeOfficer?.id ?? null;

  // Monitor real browser connectivity
  useEffect(() => {
    const handleOnline = () => setBrowserOnline(true);
    const handleOffline = () => setBrowserOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Cleanup GPS watch on unmount or logout
  useEffect(() => {
    return () => {
      if (
        gpsWatchIdRef.current !== null &&
        typeof navigator !== 'undefined' &&
        navigator.geolocation
      ) {
        navigator.geolocation.clearWatch(gpsWatchIdRef.current);
      }
    };
  }, []);

  // Load IndexedDB snapshot & queue when officer authenticates
  useEffect(() => {
    if (!officerId) {
      setCachedSnapshot(null);
      setOfflineQueue([]);
      setHydratedOfficerId(null);
      return;
    }

    let active = true;
    (async () => {
      const [snap, queued] = await Promise.all([
        loadCachedRescueSnapshot(officerId),
        loadRescueOfflineQueue(officerId),
      ]);
      if (!active) return;

      if (snap?.dashboard) {
        setCachedSnapshot(snap.dashboard);
        setLastSyncedAt(snap.lastSyncedAt);
      }
      setOfflineQueue(queued);
      setHydratedOfficerId(officerId);
    })();

    return () => {
      active = false;
    };
  }, [officerId]);

  // Persist snapshot to IndexedDB whenever live dashboard updates
  useEffect(() => {
    if (!officerId || hydratedOfficerId !== officerId || !activeDashboard) return;
    const now = new Date().toISOString();
    if (rescue.dashboard && !isOffline) {
      setCachedSnapshot(rescue.dashboard);
      setLastSyncedAt(now);
    }
    void saveCachedRescueSnapshot(officerId, activeDashboard, now);
  }, [officerId, hydratedOfficerId, rescue.dashboard, activeDashboard, isOffline]);

  const sectorCenter: Coordinates = useMemo(
    () => activeDashboard?.sectorCenter ?? { lat: 19.076, lng: 72.8777 },
    [activeDashboard?.sectorCenter]
  );

  const shelters = activeDashboard?.shelters ?? [];
  const safeZones = activeDashboard?.safeZones ?? [];
  const hazards = activeDashboard?.hazards ?? [];

  const corridors = useMemo(
    () => buildSectorCorridors(sectorCenter, hazards, shelters, safeZones),
    [sectorCenter, hazards, shelters, safeZones]
  );

  // Initialize officer position to lastSharedLocation or sector hub when dashboard arrives
  useEffect(() => {
    if (!activeOfficer || !activeDashboard) return;
    setLocation((prev) => {
      if (prev.source === 'gps_live' && prev.lat !== null) return prev;
      if (prev.source === 'manual' && prev.lat !== null && prev.updatedAt) {
        return prev;
      }

      const initialLat =
        activeOfficer.lastSharedLocation?.lat ?? sectorCenter.lat;
      const initialLng =
        activeOfficer.lastSharedLocation?.lng ?? sectorCenter.lng;
      const nearest = findNearestRoadNode(
        corridors.nodes,
        initialLat,
        initialLng
      );

      return {
        ...prev,
        source: activeOfficer.lastSharedLocation ? 'last_known' : 'manual',
        nodeId: nearest?.id ?? 'n_2_2',
        label: nearest?.label ?? 'Sector Staging Hub',
        lat: initialLat,
        lng: initialLng,
        updatedAt:
          activeOfficer.lastSharedLocation?.sharedAt ??
          new Date().toISOString(),
        sharedWithAdmin: false,
      };
    });
  }, [activeOfficer?.id, activeDashboard !== null, sectorCenter.lat, sectorCenter.lng]);

  const uiAvailability: RescueUiAvailability = activeOfficer
    ? mapAvailabilityToUi(activeOfficer.availability)
    : 'Available';

  // Keep sharedWithAdmin strictly accurate: ONLY share when on duty, online, and GPS granted
  useEffect(() => {
    const shouldShare =
      uiAvailability !== 'Offline' &&
      !isOffline &&
      location.permissionState === 'granted' &&
      location.source === 'gps_live';
    setLocation((prev) =>
      prev.sharedWithAdmin === shouldShare
        ? prev
        : { ...prev, sharedWithAdmin: shouldShare }
    );
  }, [uiAvailability, isOffline, location.permissionState, location.source]);

  // Scoped assignments belonging ONLY to the authenticated officer
  const officerAssignments = useMemo(() => {
    if (!activeDashboard || !activeOfficer) return [];
    return getAssignmentsForOfficer(
      activeDashboard.sosRequests,
      activeOfficer.id
    );
  }, [activeDashboard, activeOfficer]);

  // Auto-select highest-priority active assignment if none selected
  useEffect(() => {
    if (officerAssignments.length === 0) {
      setSelectedAssignmentId(null);
      return;
    }
    if (
      !selectedAssignmentId ||
      !officerAssignments.some((a) => a.id === selectedAssignmentId)
    ) {
      setSelectedAssignmentId(officerAssignments[0].id);
    }
  }, [officerAssignments, selectedAssignmentId]);

  const selectedAssignment = useMemo(
    () =>
      officerAssignments.find((a) => a.id === selectedAssignmentId) ?? null,
    [officerAssignments, selectedAssignmentId]
  );

  // Calculate hybrid Safe Route (instant Dijkstra corridor + OSRM real-street upgrade when online)
  const effectiveOrigin: Coordinates = useMemo(() => {
    if (location.lat !== null && location.lng !== null) {
      return { lat: location.lat, lng: location.lng };
    }
    return sectorCenter;
  }, [location.lat, location.lng, sectorCenter]);

  useEffect(() => {
    if (!selectedAssignment) {
      setCalculatedRoute(null);
      return;
    }

    const destination: Coordinates = {
      lat: selectedAssignment.lat,
      lng: selectedAssignment.lng,
    };

    const offlineRoute = calculateOfflineDijkstraRescueRoute(
      effectiveOrigin,
      destination,
      hazards,
      sectorCenter,
      shelters,
      safeZones
    );
    setCalculatedRoute(offlineRoute);

    if (isOffline) return;

    const controller = new AbortController();
    fetchStreetSafeRescueRoute(
      effectiveOrigin,
      destination,
      hazards,
      sectorCenter,
      shelters,
      safeZones,
      controller.signal
    ).then((streetRoute) => {
      if (!controller.signal.aborted) {
        setCalculatedRoute(streetRoute);
      }
    });

    return () => controller.abort();
  }, [
    selectedAssignment?.id,
    selectedAssignment?.lat,
    selectedAssignment?.lng,
    effectiveOrigin.lat,
    effectiveOrigin.lng,
    hazards,
    sectorCenter,
    shelters,
    safeZones,
    isOffline,
  ]);

  // Helper to apply optimistic offline dashboard updates & queue to IndexedDB
  const queueOfflineMutation = useCallback(
    (params: {
      actionType: DispatchActionType;
      target: DispatchEventTarget;
      requestId?: string;
      summary: string;
      payload: Record<string, unknown>;
      mutateDashboard: (prev: RescueDashboardState) => RescueDashboardState;
    }) => {
      if (!activeOfficer || !activeDashboard) return;
      const now = new Date().toISOString();
      const action: QueuedSyncAction = {
        id: createId('evt'),
        actionType: params.actionType,
        target: params.target,
        officerId: activeOfficer.id,
        officerName: activeOfficer.name,
        requestId: params.requestId,
        summary: params.summary,
        payload: params.payload,
        createdAt: now,
        status: 'queued_offline',
      };

      const nextDash = params.mutateDashboard(activeDashboard);
      setCachedSnapshot(nextDash);
      rescue.setDashboard(nextDash);
      setOfflineQueue((prev) => [...prev, action]);
      void enqueueRescueOfflineAction(action);
      void saveCachedRescueSnapshot(activeOfficer.id, nextDash, lastSyncedAt);
    },
    [activeOfficer, activeDashboard, rescue, lastSyncedAt]
  );

  // Flush IndexedDB offline queue against backend APIs when connectivity returns
  useEffect(() => {
    const wasOffline = prevOfflineRef.current;
    prevOfflineRef.current = isOffline;

    if (
      wasOffline &&
      !isOffline &&
      offlineQueue.length > 0 &&
      rescue.session?.token &&
      !flushingQueueRef.current
    ) {
      flushingQueueRef.current = true;
      const toReplay = [...offlineQueue];

      (async () => {
        let syncedCount = 0;
        const failed: QueuedSyncAction[] = [];

        for (const item of toReplay) {
          try {
            if (item.actionType === 'AVAILABILITY_CHANGE') {
              await rescue.rescueFetch('/api/rescue/availability', {
                method: 'PATCH',
                body: JSON.stringify({
                  availability: item.payload.availability,
                }),
              });
            } else if (item.actionType === 'PROFILE_UPDATE') {
              await rescue.rescueFetch('/api/rescue/profile', {
                method: 'PATCH',
                body: JSON.stringify(item.payload),
              });
            } else if (item.actionType === 'LOCATION_UPDATE') {
              await rescue.rescueFetch('/api/rescue/location', {
                method: 'POST',
                body: JSON.stringify(item.payload),
              });
            } else if (
              item.actionType === 'ACCEPT_REQUEST' &&
              item.requestId
            ) {
              await rescue.rescueFetch(
                `/api/rescue/sos/${encodeURIComponent(item.requestId)}/accept`,
                { method: 'POST' }
              );
            } else if (
              item.actionType === 'REJECT_REQUEST' &&
              item.requestId
            ) {
              await rescue.rescueFetch(
                `/api/rescue/sos/${encodeURIComponent(item.requestId)}/reject`,
                {
                  method: 'POST',
                  body: JSON.stringify({ reason: item.payload.reason }),
                }
              );
            } else if (item.actionType === 'START_RESCUE' && item.requestId) {
              await rescue.rescueFetch(
                `/api/rescue/sos/${encodeURIComponent(item.requestId)}/start`,
                { method: 'POST' }
              );
            } else if (item.actionType === 'REPORT_ROUTE_UNSAFE') {
              await rescue.rescueFetch('/api/rescue/hazards', {
                method: 'POST',
                body: JSON.stringify(item.payload),
              });
            } else if (
              item.actionType === 'REPORT_INACCESSIBLE' &&
              item.requestId
            ) {
              await rescue.rescueFetch(
                `/api/rescue/sos/${encodeURIComponent(item.requestId)}/inaccessible`,
                {
                  method: 'POST',
                  body: JSON.stringify({ reason: item.payload.reason }),
                }
              );
            } else if (item.actionType === 'MARK_RESCUED' && item.requestId) {
              await rescue.rescueFetch(
                `/api/rescue/sos/${encodeURIComponent(item.requestId)}/complete`,
                { method: 'POST' }
              );
            }
            syncedCount += 1;
          } catch {
            failed.push(item);
          }
        }

        if (activeOfficer) {
          await clearRescueOfflineQueue(activeOfficer.id);
          for (const f of failed) {
            await enqueueRescueOfflineAction(f);
          }
        }

        setOfflineQueue(failed);
        if (syncedCount > 0) {
          const syncedNow = new Date().toISOString();
          setLastSyncedAt(syncedNow);
          setLocalSyncLog((prev) => [
            ...toReplay
              .filter((x) => !failed.includes(x))
              .map((x) => ({
                ...x,
                status: 'synced' as const,
                syncedAt: syncedNow,
              }))
              .reverse(),
            ...prev,
          ]);
          await rescue.refreshDashboard();
          showBanner(
            'success',
            `Connection restored. Synchronized ${syncedCount} queued ${
              syncedCount === 1 ? 'update' : 'updates'
            } with Administrator Control Room.`
          );
        }
      })().finally(() => {
        flushingQueueRef.current = false;
      });
    }
  }, [isOffline, offlineQueue, rescue, activeOfficer, showBanner]);

  const uploadGpsToServer = useCallback(
    async (lat: number, lng: number) => {
      if (!rescue.session?.token || !activeOfficer) return;
      if (isOffline || activeOfficer.availability === 'off_duty') return;

      const prev = lastUploadedGpsRef.current;
      const nowMs = Date.now();
      if (
        prev &&
        nowMs - prev.time < 20000 &&
        calculateHaversineMeters(prev.lat, prev.lng, lat, lng) < 25
      ) {
        return;
      }

      lastUploadedGpsRef.current = { lat, lng, time: nowMs };
      try {
        await rescue.rescueFetch('/api/rescue/location', {
          method: 'POST',
          body: JSON.stringify({ lat, lng }),
        });
      } catch {
        // Transient upload error
      }
    },
    [rescue, activeOfficer, isOffline]
  );

  const handleRequestBrowserGps = useCallback(
    (options?: { focusMap?: boolean; silentError?: boolean }) => {
      const shouldFocus = options?.focusMap ?? true;
      const silentError = options?.silentError ?? false;

      if (typeof navigator === 'undefined' || !navigator.geolocation) {
        const msg =
          'Geolocation API is not supported in this browser. Select a manual staging intersection instead.';
        setLocation((prev) => ({
          ...prev,
          source: prev.lat !== null ? 'last_known' : 'unavailable',
          permissionState: 'unsupported',
          sharedWithAdmin: false,
          errorMessage: msg,
        }));
        if (!silentError) showBanner('warning', msg);
        return;
      }

      setGpsLoading(true);
      let firstFixReported = false;

      const onSuccess = (pos: GeolocationPosition) => {
        const { latitude, longitude, accuracy } = pos.coords;
        const nearest = findNearestRoadNode(
          corridors.nodes,
          latitude,
          longitude
        );
        const now = new Date().toISOString();
        const canShare = uiAvailability !== 'Offline' && !isOffline;

        setGpsLoading(false);
        setLocation({
          source: 'gps_live',
          nodeId: nearest?.id ?? 'gps',
          label: nearest?.label ?? 'Live Device GPS',
          lat: latitude,
          lng: longitude,
          accuracyMeters: Number.isFinite(accuracy)
            ? Math.round(accuracy)
            : null,
          updatedAt: now,
          permissionState: 'granted',
          sharedWithAdmin: canShare,
          errorMessage: undefined,
        });

        if (canShare) {
          void uploadGpsToServer(latitude, longitude);
        }

        if (shouldFocus && !firstFixReported) {
          setGpsFocusToken((t) => t + 1);
        }

        if (!firstFixReported) {
          firstFixReported = true;
          showBanner(
            'success',
            `Live device GPS locked: ${latitude.toFixed(5)}, ${longitude.toFixed(
              5
            )}${Number.isFinite(accuracy) ? ` (±${Math.round(accuracy)} m)` : ''}.`
          );
        }
      };

      const reportFailure = (err: GeolocationPositionError) => {
        setGpsLoading(false);
        const isDenied = err.code === err.PERMISSION_DENIED;
        const msg = isDenied
          ? 'Location access was blocked by the browser. Allow location permission or set a manual staging intersection.'
          : err.code === err.TIMEOUT
            ? 'GPS request timed out. Move near a window or select a manual staging intersection.'
            : 'Device location is currently unavailable. Select a manual staging intersection.';

        setLocation((prev) => ({
          ...prev,
          source:
            prev.source === 'manual'
              ? 'manual'
              : prev.lat !== null
                ? 'last_known'
                : 'unavailable',
          permissionState: isDenied ? 'denied' : prev.permissionState,
          sharedWithAdmin: false,
          errorMessage: msg,
        }));
        if (!silentError) showBanner('warning', msg);
      };

      const startWatch = (highAccuracy: boolean) => {
        if (gpsWatchIdRef.current !== null) {
          navigator.geolocation.clearWatch(gpsWatchIdRef.current);
        }
        gpsWatchIdRef.current = navigator.geolocation.watchPosition(
          onSuccess,
          () => {
            // Retain last valid live fix
          },
          {
            enableHighAccuracy: highAccuracy,
            maximumAge: 15000,
            timeout: 15000,
          }
        );
      };

      navigator.geolocation.getCurrentPosition(
        (pos) => {
          onSuccess(pos);
          startWatch(true);
        },
        (err) => {
          if (err.code === err.PERMISSION_DENIED) {
            reportFailure(err);
            return;
          }
          navigator.geolocation.getCurrentPosition(
            (pos) => {
              onSuccess(pos);
              startWatch(false);
            },
            (fallbackErr) => reportFailure(fallbackErr),
            { enableHighAccuracy: false, maximumAge: 60000, timeout: 10000 }
          );
        },
        { enableHighAccuracy: true, maximumAge: 30000, timeout: 6000 }
      );
    },
    [corridors.nodes, uiAvailability, isOffline, showBanner, uploadGpsToServer]
  );

  // Auto-acquire GPS on startup if browser permission is already granted
  useEffect(() => {
    if (!rescue.session?.token) return;
    if (typeof navigator === 'undefined' || !navigator.permissions?.query) return;
    let active = true;
    navigator.permissions
      .query({ name: 'geolocation' as PermissionName })
      .then((status) => {
        if (active && status.state === 'granted') {
          handleRequestBrowserGps({ focusMap: false, silentError: true });
        }
      })
      .catch(() => {
        // Ignore if permissions API unsupported
      });
    return () => {
      active = false;
    };
  }, [rescue.session?.token]);

  // --- Workflow Action Handlers ---

  const handleSelectManualNode = (nodeId: string) => {
    const node = corridors.nodes.find((n) => n.id === nodeId);
    if (!node) return;
    if (
      gpsWatchIdRef.current !== null &&
      typeof navigator !== 'undefined' &&
      navigator.geolocation
    ) {
      navigator.geolocation.clearWatch(gpsWatchIdRef.current);
      gpsWatchIdRef.current = null;
    }
    setLocation((prev) => ({
      ...prev,
      source: 'manual',
      nodeId: node.id,
      label: node.label,
      lat: node.lat,
      lng: node.lng,
      accuracyMeters: null,
      updatedAt: new Date().toISOString(),
      sharedWithAdmin: false,
      errorMessage: undefined,
    }));
    showBanner(
      'info',
      `Staging position set to ${node.label}. Safe route recalculated from this point.`
    );
  };

  const handleChangeAvailability = async (nextUi: RescueUiAvailability) => {
    const backendAvail = mapUiToAvailability(nextUi);
    if (isOffline) {
      queueOfflineMutation({
        actionType: 'AVAILABILITY_CHANGE',
        target: 'Administrator Dashboard',
        summary: `Availability changed to ${nextUi}`,
        payload: { availability: backendAvail },
        mutateDashboard: (prev) => ({
          ...prev,
          officer: { ...prev.officer, availability: backendAvail },
        }),
      });
      showBanner(
        'info',
        `Status set to ${nextUi} locally. Queued in IndexedDB for Control Room sync.`
      );
      return;
    }

    setActionBusy(true);
    try {
      await rescue.rescueFetch('/api/rescue/availability', {
        method: 'PATCH',
        body: JSON.stringify({ availability: backendAvail }),
      });
      showBanner(
        'info',
        `Officer availability updated to ${nextUi}. Control Room notified.`
      );
    } catch (err) {
      showBanner(
        'warning',
        err instanceof Error ? err.message : 'Unable to update availability.'
      );
    } finally {
      setActionBusy(false);
    }
  };

  const handleUpdateOfficerProfile = async (updates: {
    phone: string;
    radioChannel: string;
    vehicleType: string;
  }) => {
    if (isOffline) {
      queueOfflineMutation({
        actionType: 'PROFILE_UPDATE',
        target: 'Administrator Dashboard',
        summary: 'Updated unit contact & equipment details',
        payload: updates,
        mutateDashboard: (prev) => ({
          ...prev,
          officer: { ...prev.officer, ...updates },
        }),
      });
      showBanner(
        'info',
        'Profile updated locally and queued for Control Room sync.'
      );
      return;
    }

    await rescue.rescueFetch('/api/rescue/profile', {
      method: 'PATCH',
      body: JSON.stringify(updates),
    });
    showBanner('success', 'Responder profile details saved to Control Room.');
  };

  const handleAcceptRequest = async () => {
    if (!selectedAssignment) return;
    if (isOffline) {
      queueOfflineMutation({
        actionType: 'ACCEPT_REQUEST',
        target: 'Administrator Dashboard',
        requestId: selectedAssignment.requestId,
        summary: `Accepted rescue assignment ${selectedAssignment.requestId} (${selectedAssignment.citizenName})`,
        payload: { status: 'acknowledged' },
        mutateDashboard: (prev) => ({
          ...prev,
          officer: {
            ...prev.officer,
            availability: 'busy',
            rescueStatus: 'dispatched',
          },
          sosRequests: prev.sosRequests.map((s) =>
            s.id === selectedAssignment.requestId
              ? {
                  ...s,
                  status: 'acknowledged',
                  updatedAt: new Date().toISOString(),
                }
              : s
          ),
        }),
      });
      showBanner(
        'success',
        `Request ${selectedAssignment.requestId} accepted locally and queued for Control Room sync.`
      );
      return;
    }

    setActionBusy(true);
    try {
      await rescue.rescueFetch(
        `/api/rescue/sos/${encodeURIComponent(selectedAssignment.requestId)}/accept`,
        { method: 'POST' }
      );
      showBanner(
        'success',
        `Request ${selectedAssignment.requestId} accepted. Control Room notified and safe route ready.`
      );
    } catch (err) {
      showBanner(
        'warning',
        err instanceof Error ? err.message : 'Unable to accept SOS.'
      );
    } finally {
      setActionBusy(false);
    }
  };

  const handleSubmitReject = async (reason: string) => {
    if (!selectedAssignment) return;
    if (isOffline) {
      queueOfflineMutation({
        actionType: 'REJECT_REQUEST',
        target: 'Administrator Dashboard',
        requestId: selectedAssignment.requestId,
        summary: `Rejected ${selectedAssignment.requestId} — returned for reassignment`,
        payload: { reason },
        mutateDashboard: (prev) => ({
          ...prev,
          sosRequests: prev.sosRequests.filter(
            (s) => s.id !== selectedAssignment.requestId
          ),
        }),
      });
      showBanner(
        'warning',
        `Rejection for ${selectedAssignment.requestId} queued offline for Control Room reassignment.`
      );
      return;
    }

    await rescue.rescueFetch(
      `/api/rescue/sos/${encodeURIComponent(selectedAssignment.requestId)}/reject`,
      {
        method: 'POST',
        body: JSON.stringify({ reason }),
      }
    );
    showBanner(
      'warning',
      `Request ${selectedAssignment.requestId} rejected and returned to Administrator Control Room for reassignment.`
    );
  };

  const handleStartRescue = async () => {
    if (!selectedAssignment) return;
    if (isOffline) {
      queueOfflineMutation({
        actionType: 'START_RESCUE',
        target: 'Both',
        requestId: selectedAssignment.requestId,
        summary: `Started rescue operation for ${selectedAssignment.requestId}`,
        payload: { status: 'en_route' },
        mutateDashboard: (prev) => ({
          ...prev,
          officer: {
            ...prev.officer,
            availability: 'busy',
            rescueStatus: 'on_site',
          },
          sosRequests: prev.sosRequests.map((s) =>
            s.id === selectedAssignment.requestId
              ? {
                  ...s,
                  status: 'en_route',
                  updatedAt: new Date().toISOString(),
                }
              : s
          ),
        }),
      });
      showBanner(
        'info',
        `Status updated to Rescue In Progress for ${selectedAssignment.requestId} (queued offline).`
      );
      return;
    }

    setActionBusy(true);
    try {
      await rescue.rescueFetch(
        `/api/rescue/sos/${encodeURIComponent(selectedAssignment.requestId)}/start`,
        { method: 'POST' }
      );
      showBanner(
        'info',
        `Rescue In Progress for ${selectedAssignment.requestId}. Control Room and Citizen Portal notified.`
      );
    } catch (err) {
      showBanner(
        'warning',
        err instanceof Error ? err.message : 'Unable to start rescue.'
      );
    } finally {
      setActionBusy(false);
    }
  };

  const handleSubmitRouteUnsafe = async (input: {
    type: HazardType;
    severity: HazardSeverity;
    title: string;
    description: string;
    lat: number;
    lng: number;
  }) => {
    if (!selectedAssignment || !activeOfficer) return;
    const payload = { ...input, sosId: selectedAssignment.requestId };

    if (isOffline) {
      const localHazard: HazardReport = {
        id: createId('HAZ-FIELD'),
        citizenName: `${activeOfficer.name} (${activeOfficer.unit || activeOfficer.id})`,
        type: input.type,
        severity: input.severity,
        title: input.title,
        description: input.description,
        lat: input.lat,
        lng: input.lng,
        status: 'verified',
        reportedByCitizen: false,
        createdAt: new Date().toISOString(),
      };
      queueOfflineMutation({
        actionType: 'REPORT_ROUTE_UNSAFE',
        target: 'Both',
        requestId: selectedAssignment.requestId,
        summary: `Reported road unsafe: ${input.title}`,
        payload,
        mutateDashboard: (prev) => ({
          ...prev,
          hazards: [localHazard, ...prev.hazards],
        }),
      });
      showBanner(
        'warning',
        'Road segment marked unsafe locally and alternate safe route recalculated. Queued for Control Room sync.'
      );
      return;
    }

    await rescue.rescueFetch('/api/rescue/hazards', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    showBanner(
      'warning',
      `${input.title} published as verified hazard. Control Room notified and safest alternate route recalculated.`
    );
  };

  const handleSubmitInaccessible = async (reason: string) => {
    if (!selectedAssignment) return;
    if (isOffline) {
      queueOfflineMutation({
        actionType: 'REPORT_INACCESSIBLE',
        target: 'Administrator Dashboard',
        requestId: selectedAssignment.requestId,
        summary: `Reported ${selectedAssignment.requestId} inaccessible — specialized support requested`,
        payload: { reason },
        mutateDashboard: (prev) => ({
          ...prev,
          sosRequests: prev.sosRequests.filter(
            (s) => s.id !== selectedAssignment.requestId
          ),
        }),
      });
      showBanner(
        'warning',
        `Inaccessible report for ${selectedAssignment.requestId} queued offline for Control Room escalation.`
      );
      return;
    }

    await rescue.rescueFetch(
      `/api/rescue/sos/${encodeURIComponent(selectedAssignment.requestId)}/inaccessible`,
      {
        method: 'POST',
        body: JSON.stringify({ reason }),
      }
    );
    showBanner(
      'warning',
      `Location for ${selectedAssignment.requestId} reported inaccessible. Administrator Control Room alerted for specialized rescue.`
    );
  };

  const handleConfirmMarkRescued = async () => {
    if (!selectedAssignment) return;
    if (isOffline) {
      queueOfflineMutation({
        actionType: 'MARK_RESCUED',
        target: 'Both',
        requestId: selectedAssignment.requestId,
        summary: `Marked ${selectedAssignment.requestId} (${selectedAssignment.citizenName}) as Rescued`,
        payload: { status: 'completed' },
        mutateDashboard: (prev) => ({
          ...prev,
          sosRequests: prev.sosRequests.map((s) =>
            s.id === selectedAssignment.requestId
              ? {
                  ...s,
                  status: 'completed',
                  updatedAt: new Date().toISOString(),
                }
              : s
          ),
        }),
      });
      showBanner(
        'success',
        `${selectedAssignment.citizenName} marked Rescued locally. Control Room & Citizen Portal updates queued.`
      );
      return;
    }

    await rescue.rescueFetch(
      `/api/rescue/sos/${encodeURIComponent(selectedAssignment.requestId)}/complete`,
      { method: 'POST' }
    );
    showBanner(
      'success',
      `${selectedAssignment.citizenName} (${selectedAssignment.requestId}) marked Rescued. Control Room and Citizen Portal updated.`
    );
  };

  const handleResetCache = async () => {
    if (!officerId) return;
    await clearAllOfficerOfflineData(officerId);
    setOfflineQueue([]);
    setLocalSyncLog([]);
    setIsManualOffline(false);
    await rescue.refreshDashboard();
    showBanner(
      'info',
      'Local IndexedDB cache cleared and live dispatch state synchronized.'
    );
  };

  if (!rescue.session) {
    return (
      <RescueLoginView
        onLogin={rescue.login}
        onRotatePassword={rescue.rotatePassword}
        onReturnToCitizen={onReturnToCitizen}
        onOpenAdmin={onOpenAdmin}
      />
    );
  }

  if (!activeDashboard || !activeOfficer) {
    return (
      <div className="min-h-[100dvh] bg-[#F4F7FB] flex items-center justify-center p-6 text-sm text-slate-600">
        Loading Rescue Dispatch Workspace...
      </div>
    );
  }

  const combinedSyncLog = [...localSyncLog, ...(activeDashboard.syncLog ?? [])];

  return (
    <div className="min-h-screen flex flex-col bg-[#F4F7FB] text-[#0B1F3A]">
      {/* Top Header */}
      <RescueHeader
        currentOfficer={activeOfficer}
        onOpenProfile={() => setProfileOpen(true)}
        availability={uiAvailability}
        onChangeAvailability={(s) => void handleChangeAvailability(s)}
        isOffline={isOffline}
        isManualOffline={isManualOffline}
        onToggleManualOffline={() => setIsManualOffline((v) => !v)}
        location={location}
        onOpenLocationModal={() => setActiveDialog('location')}
        queuedCount={offlineQueue.length}
        lastSyncedAt={lastSyncedAt}
        onOpenSyncDrawer={() => setActiveDialog('sync_log')}
        onRefreshLive={() => void rescue.refreshDashboard()}
        isRefreshing={rescue.dashboardLoading}
        onResetCache={() => void handleResetCache()}
        onReturnToCitizen={onReturnToCitizen}
        onLogout={() => void rescue.logout()}
      />

      {/* Error / Feedback Banners */}
      {rescue.actionError && (
        <div className="max-w-[1440px] w-full mx-auto px-4 sm:px-6 pt-3">
          <div className="px-4 py-2.5 rounded-lg border bg-red-50 border-red-200 text-red-900 text-xs sm:text-sm">
            {rescue.actionError}
          </div>
        </div>
      )}

      {banner && (
        <div className="max-w-[1440px] w-full mx-auto px-4 sm:px-6 pt-3">
          <div
            role="status"
            className={`px-4 py-2.5 rounded-lg border text-xs sm:text-sm flex items-center justify-between gap-3 ${
              banner.tone === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : banner.tone === 'warning'
                  ? 'bg-amber-50 border-amber-200 text-amber-900'
                  : 'bg-blue-50 border-blue-200 text-blue-900'
            }`}
          >
            <div className="flex items-center gap-2">
              {banner.tone === 'success' ? (
                <CheckCircle2
                  className="w-4 h-4 text-emerald-700 shrink-0"
                  aria-hidden="true"
                />
              ) : (
                <Info className="w-4 h-4 shrink-0" aria-hidden="true" />
              )}
              <span className="font-medium">{banner.message}</span>
            </div>
            <button
              type="button"
              onClick={() => setBanner(null)}
              aria-label="Dismiss notification"
              className="p-1 rounded hover:bg-black/5 shrink-0 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Main Two-Column Content: LEFT = SAFE ROUTE, RIGHT = ASSIGNED CITIZENS */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-4 sm:py-5">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* LEFT SECTION: SAFE ROUTE */}
          <div className="lg:col-span-7">
            <SafeRoutePanel
              sectorCenter={sectorCenter}
              nodes={corridors.nodes}
              edges={corridors.edges}
              hazards={hazards}
              shelters={shelters}
              safeZones={safeZones}
              officerAssignments={officerAssignments}
              officerLocation={location}
              selectedAssignment={selectedAssignment}
              route={calculatedRoute}
              isOffline={isOffline}
              lastSyncedAt={lastSyncedAt}
              gpsLoading={gpsLoading}
              gpsFocusToken={gpsFocusToken}
              onSelectAssignment={(id) => setSelectedAssignmentId(id)}
              onOpenDirectionsTab={() => setInspectorTab('directions')}
              onSelectManualOfficerNode={handleSelectManualNode}
              onRequestGps={() => handleRequestBrowserGps({ focusMap: true })}
            />
          </div>

          {/* RIGHT SECTION: ASSIGNED CITIZENS */}
          <div className="lg:col-span-5">
            <AssignedCitizensPanel
              officerName={activeOfficer.name}
              assignments={officerAssignments}
              selectedAssignmentId={selectedAssignmentId}
              route={calculatedRoute}
              activeTab={inspectorTab}
              onChangeTab={setInspectorTab}
              onSelectAssignment={(id) => setSelectedAssignmentId(id)}
            />
          </div>
        </div>
      </main>

      {/* BOTTOM ACTION BAR */}
      <BottomActionBar
        selectedAssignment={selectedAssignment}
        busy={actionBusy}
        onAcceptRequest={() => void handleAcceptRequest()}
        onOpenRejectDialog={() => setActiveDialog('reject')}
        onStartRescue={() => void handleStartRescue()}
        onOpenReportUnsafeDialog={() => setActiveDialog('unsafe_route')}
        onOpenReportInaccessibleDialog={() => setActiveDialog('inaccessible')}
        onOpenMarkRescuedDialog={() => setActiveDialog('mark_rescued')}
      />

      {/* OFFICER PROFILE DRAWER */}
      <OfficerProfileDrawer
        isOpen={profileOpen}
        onClose={() => setProfileOpen(false)}
        currentOfficer={activeOfficer}
        onUpdateOfficerProfile={handleUpdateOfficerProfile}
        availability={uiAvailability}
        onChangeAvailability={(s) => void handleChangeAvailability(s)}
        location={location}
        onOpenLocationModal={() => setActiveDialog('location')}
        onOpenChangePassword={() => setActiveDialog('change_password')}
        onReturnToCitizen={onReturnToCitizen}
        onLogout={() => void rescue.logout()}
        officerAssignments={officerAssignments}
      />

      {/* MODAL DIALOGS */}
      <ActionDialogs
        activeDialog={activeDialog}
        onClose={() => setActiveDialog(null)}
        selectedAssignment={selectedAssignment}
        route={calculatedRoute}
        edges={corridors.edges}
        nodes={corridors.nodes}
        location={location}
        onRequestBrowserGps={() => {
          handleRequestBrowserGps({ focusMap: true });
          setActiveDialog(null);
        }}
        onSelectManualNode={handleSelectManualNode}
        onSubmitReject={handleSubmitReject}
        onSubmitRouteUnsafe={handleSubmitRouteUnsafe}
        onSubmitInaccessible={handleSubmitInaccessible}
        onConfirmMarkRescued={handleConfirmMarkRescued}
        onChangePassword={async (input) => {
          await rescue.changePassword(input);
          showBanner('success', 'Officer password updated securely.');
        }}
        syncLog={combinedSyncLog}
        offlineQueue={offlineQueue}
        isOffline={isOffline}
      />
    </div>
  );
};
