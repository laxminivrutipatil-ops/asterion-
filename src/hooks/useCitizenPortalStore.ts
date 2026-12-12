import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  FALLBACK_SECTOR_CENTER,
  generateSectorSafeZones,
  generateSectorShelters,
  generateSectorVerifiedHazards,
} from '../data/sectorData';
import type {
  CitizenLocationState,
  Coordinates,
  EmergencyContact,
  HazardReport,
  HazardSeverity,
  HazardType,
  SafeRouteResult,
  SafeZone,
  Shelter,
  SOSRequest,
  SOSUrgency,
} from '../types/citizen';
import {
  buildRoadNetwork,
  calculateDistanceMeters,
  computeDijkstraSafeRoute,
  fetchStreetAccurateSafeRoute,
} from '../utils/dijkstraRouting';

const HAZARDS_STORAGE_KEY = 'jeevsetu_citizen_hazards_v1';
const SOS_STORAGE_KEY = 'jeevsetu_citizen_sos_v1';
const CONTACTS_STORAGE_KEY = 'jeevsetu_citizen_contacts_v1';

const DEFAULT_DEMO_CONTACTS: EmergencyContact[] = [
  {
    id: 'CNT-101',
    category: 'emergency_call',
    label: 'National Emergency Response',
    organization: 'Unified Emergency Dispatch (Demo)',
    phone: '112',
    notes: '24/7 Police, Fire & Disaster Rescue',
    isDemo: true,
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'CNT-102',
    category: 'emergency_call',
    label: 'Disaster Medical Ambulance',
    organization: 'Coastal EMS Dispatch (Demo)',
    phone: '108',
    notes: 'Urgent medical evacuation',
    isDemo: true,
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'CNT-201',
    category: 'local_relief_admin',
    label: 'District Control Room',
    organization: 'Coastal Relief Administration (Demo)',
    phone: '1077',
    notes: 'Shelter & relief coordination',
    isDemo: true,
    updatedAt: new Date().toISOString(),
  },
];

function readStoredJson<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function useCitizenPortalStore(
  location: CitizenLocationState,
  isOnline: boolean
) {
  const [sectorAnchor, setSectorAnchor] = useState<Coordinates>(
    FALLBACK_SECTOR_CENTER
  );

  const [serverShelters, setServerShelters] = useState<Shelter[] | null>(null);
  const [serverSafeZones, setServerSafeZones] = useState<SafeZone[] | null>(null);
  const [serverHazards, setServerHazards] = useState<HazardReport[] | null>(null);
  const [emergencyContacts, setEmergencyContacts] = useState<EmergencyContact[]>(
    () => readStoredJson<EmergencyContact[]>(CONTACTS_STORAGE_KEY, DEFAULT_DEMO_CONTACTS)
  );

  const [citizenHazards, setCitizenHazards] = useState<HazardReport[]>(() =>
    readStoredJson<HazardReport[]>(HAZARDS_STORAGE_KEY, [])
  );

  const [sosRequests, setSosRequests] = useState<SOSRequest[]>(() =>
    readStoredJson<SOSRequest[]>(SOS_STORAGE_KEY, [])
  );

  const [selectedShelterId, setSelectedShelterId] = useState<string | null>(
    null
  );

  const syncFromServer = useCallback(async () => {
    if (!isOnline) return;
    try {
      const params =
        location.status === 'live'
          ? `?lat=${encodeURIComponent(location.coords.lat)}&lng=${encodeURIComponent(location.coords.lng)}`
          : '';
      const res = await fetch(`/api/public/portal-data${params}`);
      if (res.ok) {
        const data = (await res.json()) as {
          sectorCenter: Coordinates;
          shelters: Shelter[];
          safeZones: SafeZone[];
          hazards: HazardReport[];
          emergencyContacts: EmergencyContact[];
        };
        if (data.sectorCenter) setSectorAnchor(data.sectorCenter);
        if (Array.isArray(data.shelters)) setServerShelters(data.shelters);
        if (Array.isArray(data.safeZones)) setServerSafeZones(data.safeZones);
        if (Array.isArray(data.hazards)) setServerHazards(data.hazards);
        if (Array.isArray(data.emergencyContacts)) {
          setEmergencyContacts(data.emergencyContacts);
        }
      }

      if (sosRequests.length > 0) {
        const ids = sosRequests.map((s) => s.id).join(',');
        const sosRes = await fetch(
          `/api/public/sos-status?ids=${encodeURIComponent(ids)}`
        );
        if (sosRes.ok) {
          const sosData = (await sosRes.json()) as {
            sosRequests?: SOSRequest[];
          };
          if (Array.isArray(sosData.sosRequests) && sosData.sosRequests.length > 0) {
            const serverMap = new Map(
              sosData.sosRequests.map((s) => [s.id, s])
            );
            setSosRequests((prev) =>
              prev.map((item) => serverMap.get(item.id) ?? item)
            );
          }
        }
      }
    } catch {
      // Offline / network transient failure: retain cached state
    }
  }, [
    isOnline,
    location.status,
    location.coords.lat,
    location.coords.lng,
    sosRequests.length,
  ]);

  useEffect(() => {
    syncFromServer();
    const timer = window.setInterval(syncFromServer, 12000);
    return () => window.clearInterval(timer);
  }, [syncFromServer]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        HAZARDS_STORAGE_KEY,
        JSON.stringify(citizenHazards)
      );
    } catch {
      // Ignore storage quota issues
    }
  }, [citizenHazards]);

  useEffect(() => {
    try {
      window.localStorage.setItem(SOS_STORAGE_KEY, JSON.stringify(sosRequests));
    } catch {
      // Ignore storage quota issues
    }
  }, [sosRequests]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        CONTACTS_STORAGE_KEY,
        JSON.stringify(emergencyContacts)
      );
    } catch {
      // Ignore storage quota issues
    }
  }, [emergencyContacts]);

  const shelters = useMemo(
    () => serverShelters ?? generateSectorShelters(sectorAnchor),
    [serverShelters, sectorAnchor]
  );

  const safeZones = useMemo(
    () => serverSafeZones ?? generateSectorSafeZones(sectorAnchor),
    [serverSafeZones, sectorAnchor]
  );

  const allHazards = useMemo(() => {
    if (serverHazards) {
      // Merge server hazards with any offline-only local reports not yet on server
      const serverIds = new Set(serverHazards.map((h) => h.id));
      const localUnsynced = citizenHazards.filter((h) => !serverIds.has(h.id));
      return [...localUnsynced, ...serverHazards];
    }
    return [...citizenHazards, ...generateSectorVerifiedHazards(sectorAnchor)];
  }, [serverHazards, citizenHazards, sectorAnchor]);

  const roadNetwork = useMemo(
    () => buildRoadNetwork(sectorAnchor, allHazards),
    [sectorAnchor, allHazards]
  );

  const sheltersWithDistance = useMemo(() => {
    return shelters
      .map((s) => ({
        ...s,
        distanceMeters: calculateDistanceMeters(location.coords, s),
        availableSpots:
          s.isOpen === false || s.status === 'closed'
            ? 0
            : Math.max(0, s.capacity - s.occupied),
      }))
      .sort((a, b) => a.distanceMeters - b.distanceMeters);
  }, [shelters, location.coords]);

  const [activeRoute, setActiveRoute] = useState<SafeRouteResult | null>(null);

  useEffect(() => {
    if (!selectedShelterId) {
      setActiveRoute(null);
      return;
    }

    const shelter = shelters.find((s) => s.id === selectedShelterId);
    if (!shelter) {
      setActiveRoute(null);
      return;
    }

    const fallbackRoute = computeDijkstraSafeRoute(
      location.coords,
      shelter,
      allHazards,
      sectorAnchor
    );
    setActiveRoute(fallbackRoute);

    if (!isOnline) return;

    const controller = new AbortController();
    fetchStreetAccurateSafeRoute(
      location.coords,
      shelter,
      allHazards,
      sectorAnchor,
      controller.signal
    ).then((streetRoute) => {
      if (!controller.signal.aborted) {
        setActiveRoute(streetRoute);
      }
    });

    return () => {
      controller.abort();
    };
  }, [
    selectedShelterId,
    shelters,
    location.coords.lat,
    location.coords.lng,
    allHazards,
    sectorAnchor,
    isOnline,
  ]);

  const submitHazardReport = useCallback(
    async (input: {
      citizenName?: string;
      type: HazardType;
      severity: HazardSeverity;
      title: string;
      description: string;
      coords: Coordinates;
      imageUrl?: string | null;
    }): Promise<HazardReport> => {
      const localFallback: HazardReport = {
        id: `HAZ-LOC-${Date.now()}`,
        citizenName: input.citizenName?.trim() || 'Anonymous Citizen',
        type: input.type,
        severity: input.severity,
        title: input.title.trim(),
        description: input.description.trim(),
        lat: input.coords.lat,
        lng: input.coords.lng,
        imageUrl: input.imageUrl ?? null,
        status: 'pending',
        reportedByCitizen: true,
        createdAt: new Date().toISOString(),
      };

      if (isOnline) {
        try {
          const res = await fetch('/api/public/hazards', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              citizenName: input.citizenName,
              type: input.type,
              severity: input.severity,
              title: input.title,
              description: input.description,
              lat: input.coords.lat,
              lng: input.coords.lng,
              imageUrl: input.imageUrl,
            }),
          });
          if (res.ok) {
            const data = (await res.json()) as { hazard: HazardReport };
            setCitizenHazards((prev) => [data.hazard, ...prev]);
            syncFromServer();
            return data.hazard;
          }
        } catch {
          // Fall back to local persistence
        }
      }

      setCitizenHazards((prev) => [localFallback, ...prev]);
      return localFallback;
    },
    [isOnline, syncFromServer]
  );

  const submitSOSRequest = useCallback(
    async (input: {
      citizenName?: string;
      urgency: SOSUrgency;
      peopleCount: number;
      note: string;
    }): Promise<SOSRequest> => {
      const now = new Date().toISOString();
      const localSos: SOSRequest = {
        id: `SOS-${Math.floor(100000 + Math.random() * 900000)}`,
        citizenName: input.citizenName?.trim() || 'Citizen Distress Signal',
        urgency: input.urgency,
        peopleCount: input.peopleCount,
        note: input.note.trim(),
        lat: location.coords.lat,
        lng: location.coords.lng,
        isGpsLive: location.status === 'live',
        status: 'unassigned',
        createdAt: now,
        updatedAt: now,
      };

      if (isOnline) {
        try {
          const res = await fetch('/api/public/sos', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              citizenName: input.citizenName,
              urgency: input.urgency,
              peopleCount: input.peopleCount,
              note: input.note,
              lat: location.coords.lat,
              lng: location.coords.lng,
              isGpsLive: location.status === 'live',
            }),
          });
          if (res.ok) {
            const data = (await res.json()) as { sos: SOSRequest };
            setSosRequests((prev) => [data.sos, ...prev]);
            return data.sos;
          }
        } catch {
          // Fall back to local state
        }
      }

      setSosRequests((prev) => [localSos, ...prev]);
      return localSos;
    },
    [isOnline, location.coords, location.status]
  );

  const updateSOSStatus = useCallback(
    async (id: string, status: SOSRequest['status']) => {
      setSosRequests((prev) =>
        prev.map((item) =>
          item.id === id
            ? { ...item, status, updatedAt: new Date().toISOString() }
            : item
        )
      );

      if (isOnline && (status === 'resolved' || status === 'cancelled')) {
        try {
          await fetch(`/api/public/sos/${encodeURIComponent(id)}/citizen-status`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ status }),
          });
        } catch {
          // Ignore transient network failure
        }
      }
    },
    [isOnline]
  );

  const activeSOS = useMemo(
    () =>
      sosRequests.find(
        (s) =>
          s.status !== 'resolved' &&
          s.status !== 'completed' &&
          s.status !== 'cancelled'
      ) ?? null,
    [sosRequests]
  );

  return {
    sectorAnchor,
    shelters: sheltersWithDistance,
    safeZones,
    allHazards,
    citizenHazards,
    roadNetwork,
    emergencyContacts,
    selectedShelterId,
    setSelectedShelterId,
    activeRoute,
    sosRequests,
    activeSOS,
    submitHazardReport,
    submitSOSRequest,
    updateSOSStatus,
  };
}
