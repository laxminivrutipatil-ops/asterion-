import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import {
  AlertTriangle,
  Crosshair,
  HeartPulse,
  Layers,
  LocateFixed,
  MapPin,
  Minus,
  Navigation,
  Plus,
  Search,
  ShieldAlert,
  X,
} from 'lucide-react';
import type {
  Coordinates,
  HazardReport,
  SafeZone,
  Shelter,
} from '../../types/citizen';
import type {
  CalculatedRoute,
  CitizenAssignment,
  OfficerLocationState,
  PriorityLevel,
  SectorRoadEdge,
  SectorRoadNode,
} from '../../types/rescue';
import {
  calculateHaversineMeters,
  calculateOfflineDijkstraRescueRoute,
  findNearestCitizenToPoint,
  findNearestRoadNode,
  formatDistanceKm,
  isBlockingHazard,
} from '../../utils/rescueRouting';

type MapBasemap = 'street' | 'satellite' | 'terrain';

type MapInspectionState =
  | {
      kind: 'citizen';
      assignment: CitizenAssignment;
      routeToCitizen: CalculatedRoute;
      directMeters: number;
    }
  | {
      kind: 'hazard';
      hazard: HazardReport;
      distanceFromOfficerMeters: number;
      distanceFromSelectedCitizenMeters: number | null;
    }
  | {
      kind: 'shelter';
      shelter: Shelter;
      nearestNode: SectorRoadNode | null;
      distanceFromOfficerMeters: number;
      distanceFromSelectedCitizenMeters: number | null;
    }
  | {
      kind: 'map_point';
      lat: number;
      lng: number;
      nearestNode: SectorRoadNode | null;
      distanceFromOfficerMeters: number;
      nearestCitizen: {
        assignment: CitizenAssignment;
        distanceFromPointMeters: number;
        routeFromOfficer: CalculatedRoute;
      } | null;
    };

interface SafeRouteMapProps {
  sectorCenter: Coordinates;
  nodes: SectorRoadNode[];
  edges: SectorRoadEdge[];
  hazards: HazardReport[];
  shelters: Shelter[];
  safeZones: SafeZone[];
  officerAssignments: CitizenAssignment[];
  officerLocation: OfficerLocationState;
  selectedAssignment: CitizenAssignment | null;
  route: CalculatedRoute | null;
  isOffline: boolean;
  gpsLoading?: boolean;
  gpsFocusToken?: number;
  onSelectAssignment: (assignmentId: string) => void;
  onSelectManualOfficerNode: (nodeId: string) => void;
  onOpenDirectionsTab: () => void;
  onRequestGps: () => void;
}

const BASEMAP_CONFIG: Record<
  MapBasemap,
  {
    label: string;
    url: string;
    attribution: string;
    maxZoom: number;
    previewBg: string;
  }
> = {
  street: {
    label: 'Default',
    url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '&copy; OpenStreetMap contributors',
    maxZoom: 19,
    previewBg: 'bg-gradient-to-br from-[#EDF3F8] via-[#E2E8F0] to-[#BFDBFE]',
  },
  satellite: {
    label: 'Satellite',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    attribution: 'Tiles &copy; Esri — Source: Esri, Maxar, Earthstar Geographics',
    maxZoom: 18,
    previewBg: 'bg-gradient-to-br from-[#1E3A2F] via-[#264653] to-[#1D3557]',
  },
  terrain: {
    label: 'Terrain',
    url: 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png',
    attribution: '&copy; OpenStreetMap contributors, SRTM | &copy; OpenTopoMap',
    maxZoom: 17,
    previewBg: 'bg-gradient-to-br from-[#E9F5DB] via-[#D8E2DC] to-[#C2D6B8]',
  },
};

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function createOfficerIcon(): L.DivIcon {
  return L.divIcon({
    className: 'rescue-leaflet-icon',
    iconSize: [90, 52],
    iconAnchor: [45, 34],
    html: `
      <div style="display:flex;flex-direction:column;align-items:center;pointer-events:auto;">
        <div style="background:#1E3A8A;color:#FFFFFF;font-family:'Plus Jakarta Sans',sans-serif;font-size:10px;font-weight:800;letter-spacing:0.05em;padding:2px 7px;border-radius:4px;box-shadow:0 2px 6px rgba(15,23,42,0.32);white-space:nowrap;">OFFICER</div>
        <div style="width:22px;height:22px;border-radius:9999px;background:#2563EB;border:3px solid #FFFFFF;box-shadow:0 0 0 5px rgba(37,99,235,0.24),0 3px 8px rgba(15,23,42,0.32);display:flex;align-items:center;justify-content:center;margin-top:3px;">
          <div style="width:7px;height:7px;border-radius:9999px;background:#FFFFFF;"></div>
        </div>
      </div>
    `,
  });
}

function createCitizenIcon(
  requestId: string,
  priority: PriorityLevel,
  isSelected: boolean
): L.DivIcon {
  const pinColor =
    priority === 'High'
      ? '#DC2626'
      : priority === 'Medium'
        ? '#D97706'
        : '#2563EB';
  const badgeBg = isSelected ? '#991B1B' : '#0B1F3A';
  const size = isSelected ? 26 : 21;
  const ring = isSelected ? '0 0 0 6px rgba(220,38,38,0.25),' : '';

  return L.divIcon({
    className: 'rescue-leaflet-icon',
    iconSize: [96, 54],
    iconAnchor: [48, isSelected ? 16 : 14],
    html: `
      <div style="display:flex;flex-direction:column;align-items:center;pointer-events:auto;">
        <div style="width:${size}px;height:${size}px;border-radius:9999px;background:${
          isSelected ? '#DC2626' : pinColor
        };border:3px solid #FFFFFF;box-shadow:${ring}0 3px 8px rgba(15,23,42,0.34);display:flex;align-items:center;justify-content:center;color:#FFFFFF;font-weight:900;font-size:${
          isSelected ? 14 : 12
        }px;line-height:1;">+</div>
        <div style="background:${badgeBg};color:#FFFFFF;font-family:'JetBrains Mono',monospace;font-size:10px;font-weight:700;padding:1.5px 6px;border-radius:4px;box-shadow:0 2px 6px rgba(15,23,42,0.28);margin-top:3px;white-space:nowrap;">${escapeHtml(
          requestId
        )}</div>
      </div>
    `,
  });
}

function createBlockedIcon(): L.DivIcon {
  return L.divIcon({
    className: 'rescue-leaflet-icon',
    iconSize: [28, 28],
    iconAnchor: [14, 14],
    html: `
      <div style="width:28px;height:28px;border-radius:9999px;background:#0B1F3A;border:2.5px solid #FFFFFF;box-shadow:0 2px 8px rgba(15,23,42,0.42);display:flex;align-items:center;justify-content:center;color:#FFFFFF;font-size:16px;font-weight:800;line-height:1;">×</div>
    `,
  });
}

function createHazardIcon(severity: HazardReport['severity']): L.DivIcon {
  const fill =
    severity === 'critical' || severity === 'high' ? '#DC2626' : '#EA580C';
  return L.divIcon({
    className: 'rescue-leaflet-icon',
    iconSize: [28, 26],
    iconAnchor: [14, 14],
    html: `
      <svg width="28" height="26" viewBox="0 0 28 26" style="filter:drop-shadow(0 2px 4px rgba(15,23,42,0.35));">
        <polygon points="14,2 26,24 2,24" fill="${fill}" stroke="#FFFFFF" stroke-width="2.2" stroke-linejoin="round" />
        <text x="14" y="20" text-anchor="middle" fill="#FFFFFF" font-size="13" font-weight="800" font-family="sans-serif">!</text>
      </svg>
    `,
  });
}

function createPendingReportIcon(): L.DivIcon {
  return L.divIcon({
    className: 'rescue-leaflet-icon',
    iconSize: [22, 22],
    iconAnchor: [11, 11],
    html: `
      <div style="width:22px;height:22px;border-radius:9999px;background:#F1F5F9;border:2px dashed #64748B;box-shadow:0 1px 4px rgba(15,23,42,0.22);display:flex;align-items:center;justify-content:center;color:#475569;font-size:11px;font-weight:800;">?</div>
    `,
  });
}

function createShelterIcon(shelter: Shelter): L.DivIcon {
  const isClosed = shelter.isOpen === false || shelter.status === 'closed';
  const color = isClosed
    ? '#64748B'
    : shelter.status === 'open'
      ? '#15803D'
      : shelter.status === 'limited'
        ? '#D97706'
        : '#991B1B';
  return L.divIcon({
    className: 'rescue-leaflet-icon',
    iconSize: [145, 36],
    iconAnchor: [72, 12],
    html: `
      <div style="display:flex;flex-direction:column;align-items:center;pointer-events:auto;">
        <div style="width:22px;height:22px;border-radius:6px;background:${color};border:2px solid #FFFFFF;color:#FFFFFF;font-size:10px;font-weight:800;display:flex;align-items:center;justify-content:center;box-shadow:0 2px 6px rgba(15,23,42,0.28);">S</div>
        <div style="margin-top:2px;font-size:10px;font-weight:700;color:#0B1F3A;background:rgba(255,255,255,0.94);padding:1px 6px;border-radius:3px;white-space:nowrap;max-width:140px;overflow:hidden;text-overflow:ellipsis;box-shadow:0 1px 3px rgba(15,23,42,0.16);">${escapeHtml(
          shelter.name
        )}</div>
      </div>
    `,
  });
}

function createDroppedPinIcon(): L.DivIcon {
  return L.divIcon({
    className: 'rescue-leaflet-icon',
    iconSize: [24, 24],
    iconAnchor: [12, 12],
    html: `
      <div style="width:18px;height:18px;border-radius:9999px;background:#0B1F3A;border:3px solid #FFFFFF;box-shadow:0 0 0 4px rgba(15,23,42,0.18),0 2px 6px rgba(15,23,42,0.35);"></div>
    `,
  });
}

export const SafeRouteMap: React.FC<SafeRouteMapProps> = ({
  sectorCenter,
  nodes,
  edges,
  hazards,
  shelters,
  safeZones,
  officerAssignments,
  officerLocation,
  selectedAssignment,
  route,
  isOffline,
  gpsLoading = false,
  gpsFocusToken = 0,
  onSelectAssignment,
  onSelectManualOfficerNode,
  onOpenDirectionsTab,
  onRequestGps,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const overlayLayerRef = useRef<L.LayerGroup | null>(null);
  const droppedPinRef = useRef<L.Marker | null>(null);

  const [basemap, setBasemap] = useState<MapBasemap>('street');
  const [layersMenuOpen, setLayersMenuOpen] = useState(false);
  const [showSafeZonesOverlay, setShowSafeZonesOverlay] = useState(true);
  const [showHazardsLayer, setShowHazardsLayer] = useState(true);
  const [showSheltersLayer, setShowSheltersLayer] = useState(true);
  const [showRoadsLayer, setShowRoadsLayer] = useState(true);
  const [isPickingPosition, setIsPickingPosition] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [inspection, setInspection] = useState<MapInspectionState | null>(null);

  const nodeMap = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);

  const effectiveOfficerOrigin: Coordinates = useMemo(() => {
    if (officerLocation.lat !== null && officerLocation.lng !== null) {
      return { lat: officerLocation.lat, lng: officerLocation.lng };
    }
    return sectorCenter;
  }, [officerLocation.lat, officerLocation.lng, sectorCenter]);

  const latestRef = useRef({
    sectorCenter,
    nodes,
    hazards,
    shelters,
    safeZones,
    officerAssignments,
    effectiveOfficerOrigin,
    selectedAssignment,
    isPickingPosition,
    onSelectAssignment,
    onSelectManualOfficerNode,
  });
  latestRef.current = {
    sectorCenter,
    nodes,
    hazards,
    shelters,
    safeZones,
    officerAssignments,
    effectiveOfficerOrigin,
    selectedAssignment,
    isPickingPosition,
    onSelectAssignment,
    onSelectManualOfficerNode,
  };

  // Search results (officer-scoped SOS citizens + shelters + intersections)
  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];

    const results: Array<{
      id: string;
      label: string;
      sublabel: string;
      kind: 'citizen' | 'shelter';
      lat: number;
      lng: number;
      assignment?: CitizenAssignment;
      shelter?: Shelter;
    }> = [];

    for (const a of officerAssignments) {
      if (
        a.citizenName.toLowerCase().includes(q) ||
        a.requestId.toLowerCase().includes(q) ||
        a.address.toLowerCase().includes(q) ||
        a.medicalNeeds.toLowerCase().includes(q)
      ) {
        results.push({
          id: `c-${a.id}`,
          label: `${a.citizenName} (${a.requestId})`,
          sublabel: `${a.priority} Priority · ${a.status}`,
          kind: 'citizen',
          lat: a.lat,
          lng: a.lng,
          assignment: a,
        });
      }
    }

    for (const s of shelters) {
      if (
        s.name.toLowerCase().includes(q) ||
        s.address.toLowerCase().includes(q)
      ) {
        const freeBeds =
          s.isOpen === false || s.status === 'closed'
            ? 0
            : Math.max(0, s.capacity - s.occupied);
        results.push({
          id: `s-${s.id}`,
          label: s.name,
          sublabel: `${s.status.toUpperCase()} · ${freeBeds} / ${s.capacity} beds free`,
          kind: 'shelter',
          lat: s.lat,
          lng: s.lng,
          shelter: s,
        });
      }
    }

    return results.slice(0, 6);
  }, [searchQuery, officerAssignments, shelters]);

  const inspectCitizen = (assignment: CitizenAssignment) => {
    const {
      sectorCenter: curCenter,
      hazards: curHazards,
      shelters: curShelters,
      safeZones: curZones,
      effectiveOfficerOrigin: curOrigin,
    } = latestRef.current;

    const routeToCitizen = calculateOfflineDijkstraRescueRoute(
      curOrigin,
      { lat: assignment.lat, lng: assignment.lng },
      curHazards,
      curCenter,
      curShelters,
      curZones
    );
    const directMeters = calculateHaversineMeters(
      curOrigin.lat,
      curOrigin.lng,
      assignment.lat,
      assignment.lng
    );

    if (droppedPinRef.current) {
      droppedPinRef.current.remove();
      droppedPinRef.current = null;
    }

    setInspection({
      kind: 'citizen',
      assignment,
      routeToCitizen,
      directMeters,
    });
  };

  // Initialize Leaflet map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [sectorCenter.lat, sectorCenter.lng],
      zoom: 14,
      minZoom: 2,
      maxZoom: 19,
      zoomControl: false,
      attributionControl: true,
    });

    const overlays = L.layerGroup().addTo(map);

    const observer = new ResizeObserver(() => {
      map.invalidateSize({ animate: false });
    });
    observer.observe(containerRef.current);

    map.on('click', (evt: L.LeafletMouseEvent) => {
      const {
        sectorCenter: curCenter,
        nodes: curNodes,
        hazards: curHazards,
        shelters: curShelters,
        safeZones: curZones,
        officerAssignments: curAssignments,
        effectiveOfficerOrigin: curOrigin,
        isPickingPosition: picking,
        onSelectManualOfficerNode: pickNode,
      } = latestRef.current;

      const { lat, lng } = evt.latlng;
      const nearestNode = findNearestRoadNode(curNodes, lat, lng);

      if (picking && nearestNode) {
        pickNode(nearestNode.id);
        setIsPickingPosition(false);
        return;
      }

      const distanceFromOfficerMeters = calculateHaversineMeters(
        curOrigin.lat,
        curOrigin.lng,
        lat,
        lng
      );

      const nearestMatch = findNearestCitizenToPoint(curAssignments, lat, lng);
      const nearestCitizen = nearestMatch
        ? {
            assignment: nearestMatch.assignment,
            distanceFromPointMeters: nearestMatch.distanceMeters,
            routeFromOfficer: calculateOfflineDijkstraRescueRoute(
              curOrigin,
              {
                lat: nearestMatch.assignment.lat,
                lng: nearestMatch.assignment.lng,
              },
              curHazards,
              curCenter,
              curShelters,
              curZones
            ),
          }
        : null;

      if (droppedPinRef.current) {
        droppedPinRef.current.remove();
      }
      droppedPinRef.current = L.marker([lat, lng], {
        icon: createDroppedPinIcon(),
        zIndexOffset: 650,
      }).addTo(map);

      setLayersMenuOpen(false);
      setInspection({
        kind: 'map_point',
        lat,
        lng,
        nearestNode,
        distanceFromOfficerMeters,
        nearestCitizen,
      });
    });

    mapRef.current = map;
    overlayLayerRef.current = overlays;

    return () => {
      observer.disconnect();
      map.remove();
      mapRef.current = null;
      tileLayerRef.current = null;
      overlayLayerRef.current = null;
      droppedPinRef.current = null;
    };
  }, []);

  // Swap basemap layer cleanly (Default Street / Satellite / Terrain)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (tileLayerRef.current) {
      tileLayerRef.current.remove();
    }

    const cfg = BASEMAP_CONFIG[basemap];
    const layer = L.tileLayer(cfg.url, {
      attribution: cfg.attribution,
      maxZoom: cfg.maxZoom,
    });
    layer.setOpacity(isOffline ? 0.55 : 1);
    layer.addTo(map);
    layer.bringToBack();
    tileLayerRef.current = layer;
  }, [basemap, isOffline]);

  const recenterMap = () => {
    const map = mapRef.current;
    if (!map) return;

    const points: [number, number][] = [];
    if (route && route.reachable && route.path.length > 0) {
      for (const p of route.path) {
        points.push([p.lat, p.lng]);
      }
    } else {
      points.push([effectiveOfficerOrigin.lat, effectiveOfficerOrigin.lng]);
      for (const a of officerAssignments) {
        points.push([a.lat, a.lng]);
      }
    }

    if (points.length >= 2) {
      map.fitBounds(L.latLngBounds(points), {
        paddingTopLeft: [48, 86],
        paddingBottomRight: [48, 72],
        maxZoom: 16,
        animate: true,
      });
    } else if (points.length === 1) {
      map.setView(points[0], 15, { animate: true });
    } else {
      map.setView([sectorCenter.lat, sectorCenter.lng], 14, { animate: true });
    }
  };

  // Render overlays: safe zones, road corridors, hazards, safe route, shelters, assigned SOS pins, officer marker
  useEffect(() => {
    const map = mapRef.current;
    const overlays = overlayLayerRef.current;
    if (!map || !overlays) return;

    overlays.clearLayers();

    // 1. Safe assembly zones
    if (showSafeZonesOverlay) {
      for (const zone of safeZones) {
        L.circle([zone.lat, zone.lng], {
          radius: zone.radiusMeters,
          color: '#15803D',
          weight: 1.5,
          dashArray: '4 4',
          fillColor: '#22C55E',
          fillOpacity: 0.12,
          interactive: false,
        }).addTo(overlays);
      }
    }

    // 2. Road corridor edges
    if (showRoadsLayer) {
      for (const edge of edges) {
        const from = nodeMap.get(edge.from);
        const to = nodeMap.get(edge.to);
        if (!from || !to) continue;

        const latlngs: [number, number][] = [
          [from.lat, from.lng],
          [to.lat, to.lng],
        ];

        if (edge.blocked) {
          L.polyline(latlngs, {
            color: '#FFFFFF',
            weight: 8,
            opacity: 0.9,
            interactive: false,
          }).addTo(overlays);
          L.polyline(latlngs, {
            color: '#0B1F3A',
            weight: 4.5,
            dashArray: '7 6',
            opacity: 0.92,
            interactive: false,
          }).addTo(overlays);
        } else {
          L.polyline(latlngs, {
            color: edge.penaltyMultiplier > 1 ? '#F97316' : '#64748B',
            weight: edge.penaltyMultiplier > 1 ? 4 : 2.2,
            opacity: edge.penaltyMultiplier > 1 ? 0.72 : 0.28,
            dashArray: edge.penaltyMultiplier > 1 ? '6 6' : undefined,
            interactive: false,
          }).addTo(overlays);
        }
      }
    }

    // 3. Verified & Pending Hazards
    if (showHazardsLayer) {
      for (const hazard of hazards) {
        if (hazard.status === 'resolved' || hazard.status === 'rejected') continue;
        const isPending = hazard.status === 'pending';
        const isBlocked = !isPending && isBlockingHazard(hazard);

        const icon = isPending
          ? createPendingReportIcon()
          : isBlocked
            ? createBlockedIcon()
            : createHazardIcon(hazard.severity);

        L.marker([hazard.lat, hazard.lng], {
          icon,
          zIndexOffset: isPending ? 220 : isBlocked ? 460 : 410,
        })
          .on('click', (e) => {
            L.DomEvent.stopPropagation(e);
            if (droppedPinRef.current) {
              droppedPinRef.current.remove();
              droppedPinRef.current = null;
            }
            setInspection({
              kind: 'hazard',
              hazard,
              distanceFromOfficerMeters: calculateHaversineMeters(
                effectiveOfficerOrigin.lat,
                effectiveOfficerOrigin.lng,
                hazard.lat,
                hazard.lng
              ),
              distanceFromSelectedCitizenMeters: selectedAssignment
                ? calculateHaversineMeters(
                    selectedAssignment.lat,
                    selectedAssignment.lng,
                    hazard.lat,
                    hazard.lng
                  )
                : null,
            });
          })
          .addTo(overlays);
      }
    }

    // 4. Recommended Safe Route
    if (route && route.reachable && route.path.length >= 2) {
      const routeLatLngs = route.path.map(
        (p) => [p.lat, p.lng] as [number, number]
      );

      L.polyline(routeLatLngs, {
        color: '#FFFFFF',
        weight: 10.5,
        opacity: 0.96,
        lineCap: 'round',
        lineJoin: 'round',
        interactive: false,
      }).addTo(overlays);

      L.polyline(routeLatLngs, {
        color: route.safetyStatus === 'caution' ? '#D97706' : '#16A34A',
        weight: 6.5,
        opacity: 0.98,
        lineCap: 'round',
        lineJoin: 'round',
        interactive: false,
      }).addTo(overlays);
    }

    // 5. Manual-position Pick Nodes (when picking staging point)
    if (isPickingPosition) {
      for (const node of nodes) {
        L.circleMarker([node.lat, node.lng], {
          radius: 9,
          color: '#1D4ED8',
          weight: 2.5,
          fillColor: '#DBEAFE',
          fillOpacity: 0.95,
        })
          .bindTooltip(`Set officer staging: ${node.label}`, {
            direction: 'top',
          })
          .on('click', (e) => {
            L.DomEvent.stopPropagation(e);
            latestRef.current.onSelectManualOfficerNode(node.id);
            setIsPickingPosition(false);
          })
          .addTo(overlays);
      }
    }

    // 6. Relief Shelters
    if (showSheltersLayer) {
      for (const shelter of shelters) {
        L.marker([shelter.lat, shelter.lng], {
          icon: createShelterIcon(shelter),
          zIndexOffset: 240,
        })
          .on('click', (e) => {
            L.DomEvent.stopPropagation(e);
            if (droppedPinRef.current) {
              droppedPinRef.current.remove();
              droppedPinRef.current = null;
            }
            const nearestNode = findNearestRoadNode(
              nodes,
              shelter.lat,
              shelter.lng
            );
            setInspection({
              kind: 'shelter',
              shelter,
              nearestNode,
              distanceFromOfficerMeters: calculateHaversineMeters(
                effectiveOfficerOrigin.lat,
                effectiveOfficerOrigin.lng,
                shelter.lat,
                shelter.lng
              ),
              distanceFromSelectedCitizenMeters: selectedAssignment
                ? calculateHaversineMeters(
                    selectedAssignment.lat,
                    selectedAssignment.lng,
                    shelter.lat,
                    shelter.lng
                  )
                : null,
            });
          })
          .addTo(overlays);
      }
    }

    // 7. Officer-Scoped Assigned Citizen SOS Pins
    for (const assignment of officerAssignments) {
      const isSelected = selectedAssignment?.id === assignment.id;
      L.marker([assignment.lat, assignment.lng], {
        icon: createCitizenIcon(
          assignment.requestId,
          assignment.priority,
          isSelected
        ),
        zIndexOffset: isSelected ? 820 : 620,
      })
        .on('click', (e) => {
          L.DomEvent.stopPropagation(e);
          latestRef.current.onSelectAssignment(assignment.id);
          inspectCitizen(assignment);
        })
        .addTo(overlays);
    }

    // 8. Rescue Officer Marker (Exact Live GPS when available, else Staging Location)
    const hasLiveGpsCoords =
      officerLocation.source === 'gps_live' &&
      officerLocation.lat !== null &&
      officerLocation.lng !== null;

    if (hasLiveGpsCoords && officerLocation.lat !== null && officerLocation.lng !== null) {
      L.circle([officerLocation.lat, officerLocation.lng], {
        radius: Math.max(officerLocation.accuracyMeters ?? 40, 20),
        color: '#2563EB',
        weight: 1.5,
        fillColor: '#3B82F6',
        fillOpacity: 0.16,
        interactive: false,
      }).addTo(overlays);

      L.marker([officerLocation.lat, officerLocation.lng], {
        icon: createOfficerIcon(),
        zIndexOffset: 900,
      })
        .bindTooltip(
          `Your Live GPS: ${officerLocation.lat.toFixed(5)}, ${officerLocation.lng.toFixed(5)}${
            officerLocation.accuracyMeters
              ? ` (±${officerLocation.accuracyMeters} m)`
              : ''
          }`,
          { direction: 'top', offset: [0, -16] }
        )
        .on('click', (e) => {
          L.DomEvent.stopPropagation(e);
          map.flyTo([officerLocation.lat!, officerLocation.lng!], 16, {
            animate: true,
            duration: 0.7,
          });
        })
        .addTo(overlays);
    } else {
      L.marker([effectiveOfficerOrigin.lat, effectiveOfficerOrigin.lng], {
        icon: createOfficerIcon(),
        zIndexOffset: 750,
      })
        .on('click', (e) => {
          L.DomEvent.stopPropagation(e);
          map.setView(
            [effectiveOfficerOrigin.lat, effectiveOfficerOrigin.lng],
            15,
            { animate: true }
          );
        })
        .addTo(overlays);
    }
  }, [
    nodes,
    edges,
    hazards,
    shelters,
    safeZones,
    officerAssignments,
    officerLocation,
    effectiveOfficerOrigin,
    selectedAssignment,
    route,
    isPickingPosition,
    showSafeZonesOverlay,
    showHazardsLayer,
    showSheltersLayer,
    showRoadsLayer,
    nodeMap,
  ]);

  // Fit bounds when selected assignment or route changes
  useEffect(() => {
    recenterMap();
  }, [
    selectedAssignment?.id,
    effectiveOfficerOrigin.lat,
    effectiveOfficerOrigin.lng,
    route?.path.length,
    route?.routeSource,
  ]);

  // Fly straight to real device GPS coordinates whenever GPS is requested
  useEffect(() => {
    const map = mapRef.current;
    if (
      !map ||
      gpsFocusToken === 0 ||
      officerLocation.source !== 'gps_live' ||
      officerLocation.lat === null ||
      officerLocation.lng === null
    ) {
      return;
    }
    map.flyTo([officerLocation.lat, officerLocation.lng], 16, {
      animate: true,
      duration: 0.9,
    });
  }, [gpsFocusToken, officerLocation.source, officerLocation.lat, officerLocation.lng]);

  const clearInspection = () => {
    setInspection(null);
    if (droppedPinRef.current) {
      droppedPinRef.current.remove();
      droppedPinRef.current = null;
    }
  };

  return (
    <div className="relative isolate z-0 w-full h-[440px] sm:h-[500px] lg:h-[585px] bg-[#E8EEF4] overflow-hidden">
      <div
        ref={containerRef}
        className="w-full h-full z-0"
        data-testid="safe-route-map"
        aria-label="Interactive flood-safe rescue map. Click any citizen SOS pin, hazard, shelter, or map point to inspect."
      />

      {/* GOOGLE MAPS-STYLE FLOATING TOP-LEFT SEARCH BAR */}
      <div className="absolute top-3 left-3 right-3 sm:right-auto sm:w-[340px] z-[450] flex flex-col gap-2">
        <div className="relative bg-white rounded-xl border border-slate-200 shadow-md flex items-center px-3 py-1.5">
          <Search
            className="w-4 h-4 text-slate-400 shrink-0 mr-2"
            aria-hidden="true"
          />
          <input
            type="text"
            value={searchQuery}
            onFocus={() => setSearchFocused(true)}
            onBlur={() => setTimeout(() => setSearchFocused(false), 180)}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search assigned SOS, citizen, or shelter…"
            aria-label="Search assigned SOS requests or relief shelters on map"
            className="w-full text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 bg-transparent border-0 focus:outline-none py-1"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear map search"
              className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Search Autocomplete Dropdown */}
        {searchFocused && searchResults.length > 0 && (
          <ul
            role="listbox"
            aria-label="Map search results"
            className="bg-white rounded-xl border border-slate-200 shadow-lg overflow-hidden divide-y divide-slate-100 text-xs"
          >
            {searchResults.map((res) => (
              <li key={res.id}>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    setSearchQuery('');
                    setSearchFocused(false);
                    mapRef.current?.setView([res.lat, res.lng], 15, {
                      animate: true,
                    });
                    if (res.assignment) {
                      onSelectAssignment(res.assignment.id);
                      inspectCitizen(res.assignment);
                    } else if (res.shelter) {
                      const nearestNode = findNearestRoadNode(
                        nodes,
                        res.shelter.lat,
                        res.shelter.lng
                      );
                      setInspection({
                        kind: 'shelter',
                        shelter: res.shelter,
                        nearestNode,
                        distanceFromOfficerMeters: calculateHaversineMeters(
                          effectiveOfficerOrigin.lat,
                          effectiveOfficerOrigin.lng,
                          res.shelter.lat,
                          res.shelter.lng
                        ),
                        distanceFromSelectedCitizenMeters: selectedAssignment
                          ? calculateHaversineMeters(
                              selectedAssignment.lat,
                              selectedAssignment.lng,
                              res.shelter.lat,
                              res.shelter.lng
                            )
                          : null,
                      });
                    }
                  }}
                  className="w-full px-3.5 py-2.5 text-left hover:bg-slate-50 flex items-start gap-2.5 cursor-pointer"
                >
                  <MapPin
                    className={`w-4 h-4 shrink-0 mt-0.5 ${
                      res.kind === 'citizen' ? 'text-red-600' : 'text-[#15803D]'
                    }`}
                  />
                  <div className="min-w-0">
                    <div className="font-semibold text-[#0B1F3A] truncate">
                      {res.label}
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">
                      {res.sublabel}
                    </div>
                  </div>
                </button>
              </li>
            ))}
          </ul>
        )}

        {!isPickingPosition && !inspection && (
          <div className="hidden sm:inline-flex items-center gap-1.5 self-start bg-white/92 backdrop-blur-xs border border-slate-200/90 rounded-lg px-2.5 py-1 text-[11px] text-slate-700 shadow-xs">
            <MapPin className="w-3.5 h-3.5 text-blue-600 shrink-0" aria-hidden="true" />
            Click any SOS pin, hazard, shelter, or map point to inspect distance
          </div>
        )}
      </div>

      {/* PICKING OFFICER POSITION BANNER */}
      {isPickingPosition && (
        <div className="absolute top-16 sm:top-3 left-3 sm:left-[366px] right-3 sm:right-16 z-[450] bg-blue-800 text-white text-xs font-medium px-3.5 py-2.5 rounded-xl shadow-md flex items-center justify-between gap-3">
          <span>Click any blue intersection circle to set officer staging position.</span>
          <button
            type="button"
            onClick={() => setIsPickingPosition(false)}
            className="underline font-bold whitespace-nowrap cursor-pointer"
          >
            Cancel
          </button>
        </div>
      )}

      {/* GOOGLE MAPS-STYLE FLOATING BOTTOM-LEFT LAYERS SWITCHER */}
      <div className="absolute bottom-4 left-3 z-[520]">
        {layersMenuOpen && (
          <div
            role="dialog"
            aria-label="Map layers and basemap switcher"
            className="mb-2 bg-white rounded-xl border border-slate-200 shadow-xl p-3 w-[252px] text-xs"
          >
            <div className="flex items-center justify-between mb-2">
              <span className="font-bold text-[#0B1F3A]">Map Type</span>
              <button
                type="button"
                onClick={() => setLayersMenuOpen(false)}
                aria-label="Close layers menu"
                className="p-0.5 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2 mb-3">
              {(['street', 'satellite', 'terrain'] as const).map((type) => {
                const cfg = BASEMAP_CONFIG[type];
                const active = basemap === type;
                return (
                  <button
                    key={type}
                    type="button"
                    onClick={() => setBasemap(type)}
                    aria-pressed={active}
                    className={`flex flex-col items-center p-1.5 rounded-lg border transition-all cursor-pointer ${
                      active
                        ? 'border-blue-600 ring-2 ring-blue-600/20 bg-blue-50/50'
                        : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div
                      className={`w-full h-9 rounded-md ${cfg.previewBg} border border-black/10`}
                    />
                    <span
                      className={`text-[11px] mt-1 font-semibold ${
                        active ? 'text-blue-700' : 'text-slate-700'
                      }`}
                    >
                      {cfg.label}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="pt-2.5 border-t border-slate-100 space-y-2">
              <div className="font-bold text-[#0B1F3A]">Map Details</div>
              <label className="flex items-center gap-2 cursor-pointer text-slate-700">
                <input
                  type="checkbox"
                  checked={showSafeZonesOverlay}
                  onChange={(e) => setShowSafeZonesOverlay(e.target.checked)}
                  className="rounded border-slate-300 text-blue-600"
                />
                Safe Assembly Zones
              </label>
              <label className="flex items-center gap-2 cursor-pointer text-slate-700">
                <input
                  type="checkbox"
                  checked={showHazardsLayer}
                  onChange={(e) => setShowHazardsLayer(e.target.checked)}
                  className="rounded border-slate-300 text-blue-600"
                />
                Verified Hazards &amp; Roadblocks
              </label>
              <label className="flex items-center gap-2 cursor-pointer text-slate-700">
                <input
                  type="checkbox"
                  checked={showSheltersLayer}
                  onChange={(e) => setShowSheltersLayer(e.target.checked)}
                  className="rounded border-slate-300 text-blue-600"
                />
                Relief Shelters
              </label>
              <label className="flex items-center gap-2 cursor-pointer text-slate-700">
                <input
                  type="checkbox"
                  checked={showRoadsLayer}
                  onChange={(e) => setShowRoadsLayer(e.target.checked)}
                  className="rounded border-slate-300 text-blue-600"
                />
                Sector Road Corridors
              </label>
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={() =>
            setLayersMenuOpen((prev) => {
              const next = !prev;
              if (next) clearInspection();
              return next;
            })
          }
          aria-expanded={layersMenuOpen}
          aria-label="Open map layers switcher"
          className="group bg-white rounded-xl border-2 border-white shadow-lg overflow-hidden w-[66px] h-[66px] flex flex-col items-center justify-end relative hover:ring-2 hover:ring-blue-600 transition-all cursor-pointer"
        >
          <div
            className={`absolute inset-0 ${BASEMAP_CONFIG[basemap].previewBg}`}
            aria-hidden="true"
          />
          <div className="relative z-10 w-full bg-slate-900/75 text-white py-1 px-1 flex items-center justify-center gap-1 text-[10px] font-bold">
            <Layers className="w-3 h-3 shrink-0" aria-hidden="true" />
            Layers
          </div>
        </button>
      </div>

      {/* GOOGLE MAPS-STYLE FLOATING BOTTOM-RIGHT CONTROLS */}
      <div className="absolute bottom-7 right-3 z-[450] flex flex-col items-end gap-2">
        <button
          type="button"
          onClick={() => setIsPickingPosition((v) => !v)}
          aria-label="Set officer manual staging point on map"
          title="Set manual officer staging point"
          className={`w-10 h-10 rounded-xl border shadow-md flex items-center justify-center transition-colors cursor-pointer ${
            isPickingPosition
              ? 'bg-blue-700 text-white border-blue-800'
              : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
          }`}
        >
          <Crosshair className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={onRequestGps}
          disabled={gpsLoading}
          data-testid="btn-locate-gps"
          aria-label="Locate my real device GPS position"
          title={
            gpsLoading
              ? 'Acquiring device GPS...'
              : officerLocation.source === 'gps_live'
                ? 'Center on my live GPS position'
                : 'Use real device GPS'
          }
          className={`w-10 h-10 rounded-xl border shadow-md flex items-center justify-center transition-colors cursor-pointer ${
            officerLocation.source === 'gps_live'
              ? 'bg-blue-600 text-white border-blue-700 hover:bg-blue-700'
              : 'bg-white text-blue-700 border-slate-200 hover:bg-slate-50'
          }`}
        >
          <LocateFixed className={`w-4 h-4 ${gpsLoading ? 'animate-spin' : ''}`} />
        </button>

        <button
          type="button"
          onClick={recenterMap}
          aria-label="Fit active safe route in map view"
          title="Fit route in view"
          className="w-10 h-10 rounded-xl border border-slate-200 bg-white text-slate-700 shadow-md hover:bg-slate-50 flex items-center justify-center transition-colors cursor-pointer"
        >
          <Navigation className="w-4 h-4 text-emerald-700" />
        </button>

        <div
          className="flex flex-col bg-white rounded-xl border border-slate-200 shadow-md overflow-hidden"
          role="group"
          aria-label="Map zoom controls"
        >
          <button
            type="button"
            onClick={() => mapRef.current?.zoomIn()}
            aria-label="Zoom in map"
            className="w-10 h-9 flex items-center justify-center text-slate-700 hover:bg-slate-100 border-b border-slate-200 transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => mapRef.current?.zoomOut()}
            aria-label="Zoom out map"
            className="w-10 h-9 flex items-center justify-center text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <Minus className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* GOOGLE MAPS-STYLE INTERACTIVE CLICK INSPECTION CARD */}
      {inspection && (
        <div
          role="region"
          aria-label="Map location and emergency inspection"
          data-testid="map-inspection-card"
          className="absolute bottom-2.5 left-2.5 right-2.5 sm:bottom-4 sm:left-1/2 sm:right-auto sm:-translate-x-1/2 sm:w-[400px] sm:max-w-[calc(100%-170px)] z-[530] bg-white rounded-xl border border-slate-200 shadow-xl max-h-[265px] sm:max-h-[340px] overflow-y-auto text-xs"
        >
          {inspection.kind === 'citizen' && (
            <div className="p-3.5 space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span
                      className={`font-bold uppercase tracking-wide text-[11px] ${
                        inspection.assignment.priority === 'High'
                          ? 'text-red-700'
                          : inspection.assignment.priority === 'Medium'
                            ? 'text-amber-700'
                            : 'text-blue-700'
                      }`}
                    >
                      {inspection.assignment.priority} Priority
                    </span>
                    <span aria-hidden="true" className="text-slate-300">
                      ·
                    </span>
                    <span className="font-mono-tabular font-semibold text-slate-600">
                      {inspection.assignment.requestId}
                    </span>
                  </div>
                  <div className="text-sm font-bold text-[#0B1F3A] mt-0.5 truncate">
                    {inspection.assignment.citizenName} (
                    {inspection.assignment.peopleCount}{' '}
                    {inspection.assignment.peopleCount === 1
                      ? 'person'
                      : 'people'}
                    )
                  </div>
                </div>
                <button
                  type="button"
                  onClick={clearInspection}
                  aria-label="Close map inspection card"
                  className="p-1 text-slate-400 hover:text-slate-700 rounded shrink-0 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-2.5 rounded-lg bg-red-50/80 border border-red-200/80">
                <div className="font-bold text-red-900 flex items-center gap-1.5 text-[11px]">
                  <HeartPulse className="w-3.5 h-3.5 text-red-600 shrink-0" />
                  Problem Facing Citizen
                </div>
                <div className="font-semibold text-[#0B1F3A] mt-0.5">
                  {inspection.assignment.medicalNeeds}
                </div>
                <div className="text-slate-700 mt-0.5 leading-snug">
                  {inspection.assignment.urgencySummary}
                </div>
              </div>

              <div className="flex items-center justify-between gap-3 pt-1">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 font-mono-tabular">
                  <div>
                    <span className="text-slate-500">Safe Route: </span>
                    <strong className="text-emerald-700">
                      {inspection.routeToCitizen.reachable
                        ? `${formatDistanceKm(
                            inspection.routeToCitizen.totalDistanceMeters
                          )} (${inspection.routeToCitizen.estimatedTimeMinutes} min)`
                        : 'Blocked'}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-500">Direct: </span>
                    <strong className="text-slate-800">
                      {formatDistanceKm(inspection.directMeters)}
                    </strong>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    onOpenDirectionsTab();
                    clearInspection();
                  }}
                  className="px-2.5 py-1.5 rounded-lg bg-blue-700 text-white font-semibold hover:bg-blue-800 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Directions
                </button>
              </div>
            </div>
          )}

          {inspection.kind === 'hazard' && (
            <div className="p-3.5 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 font-bold uppercase text-[11px]">
                    {inspection.hazard.status === 'pending' ? (
                      <span className="text-slate-600">
                        Pending Citizen Report · Excluded from Routing
                      </span>
                    ) : isBlockingHazard(inspection.hazard) ? (
                      <span className="text-slate-900 flex items-center gap-1">
                        <ShieldAlert className="w-3.5 h-3.5 text-red-600" />
                        Verified · {inspection.hazard.severity} (Blocked)
                      </span>
                    ) : (
                      <span className="text-orange-700 flex items-center gap-1">
                        <AlertTriangle className="w-3.5 h-3.5 text-orange-600" />
                        Verified · {inspection.hazard.severity} Hazard
                      </span>
                    )}
                  </div>
                  <div className="text-sm font-bold text-[#0B1F3A] mt-0.5">
                    {inspection.hazard.title}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={clearInspection}
                  aria-label="Close map inspection card"
                  className="p-1 text-slate-400 hover:text-slate-700 rounded shrink-0 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <p className="text-slate-700 leading-snug">
                {inspection.hazard.description}
              </p>

              <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-mono-tabular text-slate-600">
                <span>
                  From Officer:{' '}
                  <strong className="text-slate-900">
                    {formatDistanceKm(inspection.distanceFromOfficerMeters)}
                  </strong>
                </span>
                {inspection.distanceFromSelectedCitizenMeters !== null && (
                  <span>
                    From Citizen:{' '}
                    <strong className="text-slate-900">
                      {formatDistanceKm(
                        inspection.distanceFromSelectedCitizenMeters
                      )}
                    </strong>
                  </span>
                )}
              </div>
            </div>
          )}

          {inspection.kind === 'shelter' && (
            <div className="p-3.5 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-[11px] font-bold uppercase text-[#15803D]">
                    Relief Shelter · {inspection.shelter.status}
                  </div>
                  <div className="text-sm font-bold text-[#0B1F3A] mt-0.5">
                    {inspection.shelter.name}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {inspection.shelter.address}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={clearInspection}
                  aria-label="Close map inspection card"
                  className="p-1 text-slate-400 hover:text-slate-700 rounded shrink-0 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-2 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between text-[11px]">
                <span>
                  Beds:{' '}
                  <strong>
                    {inspection.shelter.occupied}/{inspection.shelter.capacity}
                  </strong>{' '}
                  (
                  {inspection.shelter.isOpen === false ||
                  inspection.shelter.status === 'closed'
                    ? 'Closed'
                    : `${Math.max(
                        0,
                        inspection.shelter.capacity -
                          inspection.shelter.occupied
                      )} free`}
                  )
                </span>
                <span className="text-slate-600">
                  Food: {inspection.shelter.foodStock ?? 'adequate'}
                </span>
              </div>

              <div className="pt-1 flex items-center justify-between gap-2 text-[11px] font-mono-tabular text-slate-600">
                <div className="flex flex-wrap gap-x-3 gap-y-0.5">
                  <span>
                    From Officer:{' '}
                    <strong className="text-slate-900">
                      {formatDistanceKm(inspection.distanceFromOfficerMeters)}
                    </strong>
                  </span>
                  {inspection.distanceFromSelectedCitizenMeters !== null && (
                    <span>
                      From Citizen:{' '}
                      <strong className="text-slate-900">
                        {formatDistanceKm(
                          inspection.distanceFromSelectedCitizenMeters
                        )}
                      </strong>
                    </span>
                  )}
                </div>
                {inspection.nearestNode && (
                  <button
                    type="button"
                    onClick={() => {
                      onSelectManualOfficerNode(inspection.nearestNode!.id);
                      clearInspection();
                    }}
                    className="font-sans px-2.5 py-1 rounded-md border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-800 font-semibold whitespace-nowrap cursor-pointer"
                  >
                    Stage Here
                  </button>
                )}
              </div>
            </div>
          )}

          {inspection.kind === 'map_point' && (
            <div className="p-3.5 space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[11px] font-semibold text-slate-500 font-mono-tabular">
                    {inspection.lat.toFixed(4)}, {inspection.lng.toFixed(4)} ·{' '}
                    {formatDistanceKm(inspection.distanceFromOfficerMeters)} from
                    Officer
                  </div>
                  <div className="text-sm font-bold text-[#0B1F3A] mt-0.5 truncate">
                    {inspection.nearestNode
                      ? `Near ${inspection.nearestNode.label}`
                      : 'Selected Map Point'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={clearInspection}
                  aria-label="Close map inspection card"
                  className="p-1 text-slate-400 hover:text-slate-700 rounded shrink-0 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {inspection.nearestCitizen ? (
                <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-[#0B1F3A]">
                      Nearest SOS:{' '}
                      {inspection.nearestCitizen.assignment.citizenName} (
                      {inspection.nearestCitizen.assignment.requestId})
                    </span>
                    <span
                      className={`font-bold whitespace-nowrap ${
                        inspection.nearestCitizen.assignment.priority === 'High'
                          ? 'text-red-700'
                          : inspection.nearestCitizen.assignment.priority ===
                              'Medium'
                            ? 'text-amber-700'
                            : 'text-blue-700'
                      }`}
                    >
                      {inspection.nearestCitizen.assignment.priority}
                    </span>
                  </div>

                  <div className="text-slate-800 leading-snug">
                    <strong>Problem: </strong>
                    {inspection.nearestCitizen.assignment.urgencySummary}
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1.5">
                    <span className="font-mono-tabular text-[11px] text-slate-600">
                      Distance:{' '}
                      <strong className="text-slate-900">
                        {formatDistanceKm(
                          inspection.nearestCitizen.distanceFromPointMeters
                        )}
                      </strong>
                      {inspection.nearestCitizen.routeFromOfficer.reachable && (
                        <>
                          {' '}
                          · Safe route:{' '}
                          <strong className="text-emerald-700">
                            {formatDistanceKm(
                              inspection.nearestCitizen.routeFromOfficer
                                .totalDistanceMeters
                            )}
                          </strong>
                        </>
                      )}
                    </span>

                    <button
                      type="button"
                      onClick={() => {
                        onSelectAssignment(
                          inspection.nearestCitizen!.assignment.id
                        );
                        inspectCitizen(inspection.nearestCitizen!.assignment);
                      }}
                      className="px-2.5 py-1 rounded-md bg-blue-700 text-white font-semibold hover:bg-blue-800 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Route Here
                    </button>
                  </div>
                </div>
              ) : (
                <p className="text-slate-600">
                  No assigned SOS requests in your dispatch queue.
                </p>
              )}

              {inspection.nearestNode && (
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onSelectManualOfficerNode(inspection.nearestNode!.id);
                      clearInspection();
                    }}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-semibold cursor-pointer"
                  >
                    Set Officer Staging at {inspection.nearestNode.label}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
