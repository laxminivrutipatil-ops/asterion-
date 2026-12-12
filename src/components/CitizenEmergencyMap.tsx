import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import {
  Crosshair,
  Layers,
  Minus,
  Plus,
  Route,
  X,
  AlertCircle,
  RefreshCw,
} from 'lucide-react';
import type {
  CitizenLocationState,
  HazardReport,
  SafeRouteResult,
  SafeZone,
  Shelter,
} from '../types/citizen';
import type { RoadNetwork } from '../utils/dijkstraRouting';
import {
  calculateDistanceMeters,
  formatDistance,
} from '../utils/dijkstraRouting';

interface CitizenEmergencyMapProps {
  location: CitizenLocationState;
  isOnline: boolean;
  shelters: Array<
    Shelter & { distanceMeters: number; availableSpots: number }
  >;
  safeZones: SafeZone[];
  hazards: HazardReport[];
  roadNetwork: RoadNetwork;
  activeRoute: SafeRouteResult | null;
  selectedShelterId: string | null;
  onSelectShelterForRoute: (shelterId: string | null) => void;
  onRetryGps: () => void;
  focusTrigger: number;
}

const SEVERITY_COLORS: Record<HazardReport['severity'], string> = {
  critical: '#991B1B',
  high: '#DC2626',
  medium: '#D97706',
  low: '#CA8A04',
};

const HAZARD_TYPE_LABELS: Record<HazardReport['type'], string> = {
  waterlogging: 'Waterlogging',
  blocked_road: 'Blocked Road',
  fallen_tree: 'Fallen Tree',
  power_line: 'Downed Power Line',
  structural_collapse: 'Structural Collapse',
  landslide: 'Landslide',
};

export function CitizenEmergencyMap({
  location,
  isOnline,
  shelters,
  safeZones,
  hazards,
  roadNetwork,
  activeRoute,
  selectedShelterId,
  onSelectShelterForRoute,
  onRetryGps,
  focusTrigger,
}: CitizenEmergencyMapProps) {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const layersGroupRef = useRef<L.LayerGroup | null>(null);
  const routeGroupRef = useRef<L.LayerGroup | null>(null);
  const userGroupRef = useRef<L.LayerGroup | null>(null);
  const hasCenteredOnLiveRef = useRef(false);
  const lastCenteredCoordsRef = useRef<{ lat: number; lng: number } | null>(
    null
  );

  const [showLegend, setShowLegend] = useState(false);
  const [visibleLayers, setVisibleLayers] = useState({
    shelters: true,
    hazards: true,
    safeZones: true,
    blockedRoads: true,
  });

  // Initialize Leaflet map once
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [location.coords.lat, location.coords.lng],
      zoom: 15,
      zoomControl: false,
      attributionControl: true,
    });

    const osmLayer = L.tileLayer(
      'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
      {
        maxZoom: 19,
        attribution: '&copy; OpenStreetMap contributors',
      }
    );
    osmLayer.addTo(map);
    tileLayerRef.current = osmLayer;

    layersGroupRef.current = L.layerGroup().addTo(map);
    routeGroupRef.current = L.layerGroup().addTo(map);
    userGroupRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    const observer = new ResizeObserver(() => {
      map.invalidateSize({ animate: false });
    });
    observer.observe(mapContainerRef.current);

    return () => {
      observer.disconnect();
      map.remove();
      mapRef.current = null;
      tileLayerRef.current = null;
      layersGroupRef.current = null;
      routeGroupRef.current = null;
      userGroupRef.current = null;
    };
  }, []);

  // Center map on first live GPS acquisition or when GPS refines significantly (>500m)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || location.status !== 'live') return;

    const shouldRecenter =
      !hasCenteredOnLiveRef.current ||
      !lastCenteredCoordsRef.current ||
      calculateDistanceMeters(
        location.coords,
        lastCenteredCoordsRef.current
      ) > 500;

    if (shouldRecenter) {
      map.setView([location.coords.lat, location.coords.lng], 15, {
        animate: true,
      });
      hasCenteredOnLiveRef.current = true;
      lastCenteredCoordsRef.current = location.coords;
    }
  }, [location.status, location.coords]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || focusTrigger === 0) return;

    if (activeRoute && activeRoute.isReachable && activeRoute.path.length > 1) {
      const bounds = L.latLngBounds(
        activeRoute.path.map((p) => [p.lat, p.lng] as [number, number])
      );
      map.fitBounds(bounds, { padding: [52, 52], maxZoom: 16 });
    } else {
      map.setView([location.coords.lat, location.coords.lng], 15, {
        animate: true,
      });
    }
  }, [focusTrigger]);

  // Render citizen GPS marker
  useEffect(() => {
    const group = userGroupRef.current;
    if (!group) return;
    group.clearLayers();

    const isLive = location.status === 'live';

    if (isLive && location.accuracy && location.accuracy < 600) {
      L.circle([location.coords.lat, location.coords.lng], {
        radius: Math.max(18, location.accuracy),
        color: '#1D4ED8',
        weight: 1,
        fillColor: '#3B82F6',
        fillOpacity: 0.14,
      }).addTo(group);
    }

    const userIcon = L.divIcon({
      className: 'jeevsetu-user-marker',
      html: isLive
        ? `<div style="position:relative;width:24px;height:24px;display:flex;align-items:center;justify-content:center;">
             <div class="gps-live-ring" style="position:absolute;width:24px;height:24px;border-radius:9999px;background:rgba(37,99,235,0.35);"></div>
             <div style="width:14px;height:14px;border-radius:9999px;background:#1D4ED8;border:2.5px solid #FFFFFF;box-shadow:0 2px 6px rgba(0,0,0,0.35);"></div>
           </div>`
        : `<div style="position:relative;width:26px;height:26px;display:flex;align-items:center;justify-content:center;">
             <div style="width:16px;height:16px;border-radius:9999px;background:#D97706;border:2.5px solid #FFFFFF;box-shadow:0 2px 6px rgba(0,0,0,0.35);"></div>
           </div>`,
      iconSize: [26, 26],
      iconAnchor: [13, 13],
    });

    const marker = L.marker([location.coords.lat, location.coords.lng], {
      icon: userIcon,
      zIndexOffset: 500,
    });

    marker.bindPopup(
      isLive
        ? `<div style="min-width:170px;">
             <div style="font-weight:700;color:#0F2342;margin-bottom:2px;">Your Live GPS Location</div>
             <div style="font-family:monospace;font-size:11px;color:#475569;">${location.coords.lat.toFixed(5)}, ${location.coords.lng.toFixed(5)}</div>
             ${location.accuracy ? `<div style="font-size:11px;color:#15803D;margin-top:3px;">Accuracy: ±${location.accuracy}m</div>` : ''}
           </div>`
        : `<div style="min-width:185px;">
             <div style="font-weight:700;color:#B45309;margin-bottom:2px;">Fallback Sector Reference</div>
             <div style="font-size:11px;color:#475569;">Live GPS permission is currently unavailable. Showing default emergency sector.</div>
           </div>`
    );

    marker.addTo(group);
  }, [location]);

  // Render Safe Zones, Road Network, Blocked Roads, Shelters, and Hazards
  useEffect(() => {
    const group = layersGroupRef.current;
    if (!group) return;
    group.clearLayers();

    // Subtle underlying road corridor grid (helps offline or quick orientation)
    for (const edge of roadNetwork.edges) {
      const nodeA = roadNetwork.nodes.get(edge.from);
      const nodeB = roadNetwork.nodes.get(edge.to);
      if (!nodeA || !nodeB) continue;

      if (edge.blocked && visibleLayers.blockedRoads) {
        L.polyline(
          [
            [nodeA.lat, nodeA.lng],
            [nodeB.lat, nodeB.lng],
          ],
          {
            color: '#DC2626',
            weight: 4,
            opacity: 0.78,
            dashArray: '6 6',
          }
        )
          .bindPopup(
            `<div style="font-weight:700;color:#991B1B;">Blocked Road Segment</div>
             <div style="font-size:12px;color:#475569;margin-top:2px;">Excluded from safe routing due to active hazard.</div>`
          )
          .addTo(group);
      } else if (!isOnline) {
        // Offline road corridor skeleton
        L.polyline(
          [
            [nodeA.lat, nodeA.lng],
            [nodeB.lat, nodeB.lng],
          ],
          {
            color: '#94A3B8',
            weight: 2,
            opacity: 0.45,
          }
        ).addTo(group);
      }
    }

    // Safe Zones
    if (visibleLayers.safeZones) {
      for (const zone of safeZones) {
        L.circle([zone.lat, zone.lng], {
          radius: zone.radiusMeters,
          color: '#15803D',
          weight: 1.5,
          dashArray: '4 4',
          fillColor: '#22C55E',
          fillOpacity: 0.14,
        })
          .bindPopup(
            `<div style="min-width:180px;">
               <div style="font-weight:700;color:#15803D;margin-bottom:2px;">Safe Zone: ${zone.name}</div>
               <div style="font-size:12px;color:#334155;">${zone.description}</div>
             </div>`
          )
          .addTo(group);
      }
    }

    // Shelters
    if (visibleLayers.shelters) {
      for (const shelter of shelters) {
        const isSelected = shelter.id === selectedShelterId;
        const isClosed =
          shelter.isOpen === false || shelter.status === 'closed';
        const color = isClosed
          ? '#64748B'
          : shelter.status === 'open'
            ? '#15803D'
            : shelter.status === 'limited'
              ? '#D97706'
              : '#64748B';

        const shelterIcon = L.divIcon({
          className: 'jeevsetu-shelter-marker',
          html: `<div style="display:flex;align-items:center;justify-content:center;width:${isSelected ? 34 : 30}px;height:${isSelected ? 34 : 30}px;border-radius:10px;background:${color};border:2.5px solid #FFFFFF;box-shadow:0 3px 10px rgba(15,35,66,0.3);color:#FFFFFF;">
                   <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>
                 </div>`,
          iconSize: [34, 34],
          iconAnchor: [17, 17],
        });

        const marker = L.marker([shelter.lat, shelter.lng], {
          icon: shelterIcon,
          zIndexOffset: isSelected ? 400 : 250,
        });

        const popupEl = document.createElement('div');
        popupEl.style.minWidth = '210px';
        popupEl.innerHTML = `
          <div style="font-weight:700;color:#0F2342;font-size:13px;margin-bottom:3px;">${shelter.name}</div>
          <div style="font-size:11px;color:#475569;margin-bottom:6px;">${shelter.address}</div>
          <div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:8px;padding:5px 8px;background:#F8FAFC;border-radius:6px;border:1px solid #E2E8F0;">
            <span>Capacity: <strong>${shelter.occupied}/${shelter.capacity}</strong></span>
            <span style="color:${color};font-weight:700;">${isClosed ? 'Closed' : `${shelter.availableSpots} free`}</span>
          </div>
          <div style="font-size:11px;color:#334155;margin-bottom:8px;">Distance: <strong>${formatDistance(shelter.distanceMeters)}</strong></div>
        `;

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.disabled = isClosed;
        btn.textContent = isClosed
          ? 'Shelter Closed'
          : isSelected
            ? 'Clear Safe Route'
            : 'Show Safe Route';
        btn.style.cssText = isClosed
          ? 'width:100%;padding:7px 10px;border-radius:8px;border:none;background:#E2E8F0;color:#64748B;font-weight:600;font-size:12px;cursor:not-allowed;'
          : 'width:100%;padding:7px 10px;border-radius:8px;border:none;background:#0F2342;color:#FFFFFF;font-weight:600;font-size:12px;cursor:pointer;';
        if (!isClosed) {
          btn.onclick = () => {
            onSelectShelterForRoute(isSelected ? null : shelter.id);
            marker.closePopup();
          };
        }
        popupEl.appendChild(btn);

        marker.bindPopup(popupEl);
        marker.addTo(group);
      }
    }

    // Hazards (exclude cleared/resolved and rejected reports)
    if (visibleLayers.hazards) {
      for (const hazard of hazards) {
        if (hazard.status === 'resolved' || hazard.status === 'rejected') continue;
        const color = SEVERITY_COLORS[hazard.severity];
        const isPending = hazard.status === 'pending';
        const hazardIcon = L.divIcon({
          className: 'jeevsetu-hazard-marker',
          html: `<div style="display:flex;align-items:center;justify-content:center;width:28px;height:28px;border-radius:9999px;background:${color};border:2px ${isPending ? 'dashed' : 'solid'} #FFFFFF;opacity:${isPending ? '0.88' : '1'};box-shadow:0 3px 8px rgba(0,0,0,0.28);color:#FFFFFF;">
                   <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><path d="M12 9v4"/><path d="M12 17h.01"/></svg>
                 </div>`,
          iconSize: [28, 28],
          iconAnchor: [14, 14],
        });

        L.marker([hazard.lat, hazard.lng], {
          icon: hazardIcon,
          zIndexOffset: isPending ? 260 : 300,
        })
          .bindPopup(
            `<div style="min-width:195px;">
               <div style="font-size:11px;font-weight:700;color:${color};text-transform:uppercase;margin-bottom:2px;">
                 ${HAZARD_TYPE_LABELS[hazard.type]} · ${hazard.severity}
               </div>
               <div style="font-weight:700;color:#0F2342;font-size:13px;margin-bottom:3px;">${hazard.title}</div>
               <div style="font-size:12px;color:#334155;">${hazard.description}</div>
               <div style="font-size:11px;color:#64748B;margin-top:5px;">Status: ${hazard.status === 'verified' ? 'Verified Alert (Active in Routing)' : 'Citizen Report (Pending Review)'}</div>
             </div>`
          )
          .addTo(group);
      }
    }
  }, [
    roadNetwork,
    safeZones,
    shelters,
    hazards,
    visibleLayers,
    selectedShelterId,
    isOnline,
    onSelectShelterForRoute,
  ]);

  // Render active Dijkstra Safe Route
  useEffect(() => {
    const group = routeGroupRef.current;
    const map = mapRef.current;
    if (!group || !map) return;
    group.clearLayers();

    if (!activeRoute || !activeRoute.isReachable || activeRoute.path.length < 2) {
      return;
    }

    const latLngs = activeRoute.path.map(
      (pt) => [pt.lat, pt.lng] as [number, number]
    );

    // Outer casing
    L.polyline(latLngs, {
      color: '#0F2342',
      weight: 8,
      opacity: 0.9,
      lineCap: 'round',
      lineJoin: 'round',
    }).addTo(group);

    // Inner safe green path
    L.polyline(latLngs, {
      color: activeRoute.hasCautionSegments ? '#F59E0B' : '#22C55E',
      weight: 4,
      opacity: 1,
      lineCap: 'round',
      lineJoin: 'round',
    }).addTo(group);

    const bounds = L.latLngBounds(latLngs);
    map.fitBounds(bounds, { padding: [54, 54], maxZoom: 16 });
  }, [activeRoute]);

  const handleZoomIn = () => mapRef.current?.zoomIn();
  const handleZoomOut = () => mapRef.current?.zoomOut();
  const handleCenterGps = () => {
    mapRef.current?.setView([location.coords.lat, location.coords.lng], 15, {
      animate: true,
    });
  };

  return (
    <div className="relative flex-1 w-full min-h-[320px] bg-[#E9EEF4] overflow-hidden">
      {/* Real Leaflet Map Canvas */}
      <div
        ref={mapContainerRef}
        className="absolute inset-0 w-full h-full"
        aria-label="Interactive crisis response map"
      />

      {/* Explicit Fallback GPS Notification (never disguised as live GPS) */}
      {(location.isFallback || !isOnline) && (
        <div className="absolute top-3 left-3 right-16 z-[500] pointer-events-none flex flex-col gap-1.5 max-w-md">
          {location.isFallback && location.errorMessage && (
            <div className="pointer-events-auto bg-white/95 backdrop-blur-sm border border-amber-300 rounded-xl px-3 py-2 shadow-sm flex items-start gap-2.5 text-xs text-slate-800">
              <AlertCircle
                className="w-4 h-4 text-amber-600 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <div className="flex-1 min-w-0">
                <p className="font-semibold text-amber-800">
                  Fallback Sector Active
                </p>
                <p className="text-slate-600 leading-snug">
                  {location.errorMessage}
                </p>
              </div>
              <button
                type="button"
                onClick={onRetryGps}
                className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#0F2342] text-white font-semibold hover:bg-[#16325C] transition-colors cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" aria-hidden="true" />
                <span>Retry</span>
              </button>
            </div>
          )}

          {!isOnline && (
            <div className="pointer-events-auto bg-red-50/95 border border-red-200 rounded-xl px-3 py-2 shadow-sm text-xs text-red-900">
              Offline mode active — map tiles may be limited. Road corridor
              overlay and saved shelters remain available.
            </div>
          )}
        </div>
      )}

      {/* Map Controls: Zoom In, Zoom Out, Recenter GPS, Layers */}
      <div className="absolute top-3 right-3 z-[500] flex flex-col gap-2">
        <div className="bg-white border border-slate-300 rounded-lg shadow-md overflow-hidden flex flex-col">
          <button
            type="button"
            onClick={handleZoomIn}
            aria-label="Zoom in"
            className="w-10 h-10 flex items-center justify-center text-[#0B1F3A] hover:bg-slate-100 border-b border-slate-200 transition-colors cursor-pointer"
          >
            <Plus className="w-5 h-5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={handleZoomOut}
            aria-label="Zoom out"
            className="w-10 h-10 flex items-center justify-center text-[#0B1F3A] hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <Minus className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <button
          type="button"
          onClick={handleCenterGps}
          aria-label="Center map on my location"
          title="Center on my location"
          className="w-10 h-10 rounded-lg bg-white border border-slate-300 shadow-md flex items-center justify-center text-[#0B1F3A] hover:bg-slate-100 transition-colors cursor-pointer"
        >
          <Crosshair className="w-5 h-5" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={() => setShowLegend((prev) => !prev)}
          aria-label="Toggle map layers and legend"
          aria-expanded={showLegend}
          title="Map layers"
          className={`w-10 h-10 rounded-lg border shadow-md flex items-center justify-center transition-colors cursor-pointer ${
            showLegend
              ? 'bg-[#0B1F3A] text-white border-[#0B1F3A]'
              : 'bg-white text-[#0B1F3A] border-slate-300 hover:bg-slate-100'
          }`}
        >
          <Layers className="w-5 h-5" aria-hidden="true" />
        </button>
      </div>

      {/* Compact Layer Filter & Legend Popover */}
      {showLegend && (
        <div className="absolute top-3 right-16 z-[500] w-60 bg-white/95 backdrop-blur-sm border border-slate-300 rounded-lg shadow-lg p-3 text-xs">
          <div className="flex items-center justify-between mb-2 pb-1.5 border-b border-slate-200">
            <span className="font-display font-bold text-[#0B1F3A]">
              Crisis GIS Layers
            </span>
            <button
              type="button"
              onClick={() => setShowLegend(false)}
              aria-label="Close layers menu"
              className="p-1 rounded text-slate-400 hover:text-slate-700"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
          <div className="space-y-2">
            <label className="flex items-center justify-between gap-2 cursor-pointer">
              <span className="flex items-center gap-2 text-slate-700">
                <span className="w-3 h-3 rounded-sm bg-[#15803D] inline-block" />
                Relief Shelters
              </span>
              <input
                type="checkbox"
                checked={visibleLayers.shelters}
                onChange={(e) =>
                  setVisibleLayers((v) => ({
                    ...v,
                    shelters: e.target.checked,
                  }))
                }
                className="accent-[#0B1F3A] w-4 h-4"
              />
            </label>
            <label className="flex items-center justify-between gap-2 cursor-pointer">
              <span className="flex items-center gap-2 text-slate-700">
                <span className="w-3 h-3 rounded-full bg-[#B91C1C] inline-block" />
                Verified &amp; Live Hazards
              </span>
              <input
                type="checkbox"
                checked={visibleLayers.hazards}
                onChange={(e) =>
                  setVisibleLayers((v) => ({
                    ...v,
                    hazards: e.target.checked,
                  }))
                }
                className="accent-[#0B1F3A] w-4 h-4"
              />
            </label>
            <label className="flex items-center justify-between gap-2 cursor-pointer">
              <span className="flex items-center gap-2 text-slate-700">
                <span className="w-3 h-3 rounded-full border border-dashed border-[#15803D] bg-[#22C55E]/25 inline-block" />
                Safe Assembly Zones
              </span>
              <input
                type="checkbox"
                checked={visibleLayers.safeZones}
                onChange={(e) =>
                  setVisibleLayers((v) => ({
                    ...v,
                    safeZones: e.target.checked,
                  }))
                }
                className="accent-[#0B1F3A] w-4 h-4"
              />
            </label>
            <label className="flex items-center justify-between gap-2 cursor-pointer">
              <span className="flex items-center gap-2 text-slate-700">
                <span className="w-4 border-t-2 border-dashed border-[#DC2626] inline-block" />
                Blocked Roads
              </span>
              <input
                type="checkbox"
                checked={visibleLayers.blockedRoads}
                onChange={(e) =>
                  setVisibleLayers((v) => ({
                    ...v,
                    blockedRoads: e.target.checked,
                  }))
                }
                className="accent-[#0B1F3A] w-4 h-4"
              />
            </label>
          </div>
        </div>
      )}

      {/* Subtle Bottom-Left GIS Coordinate Readout when Route Banner is inactive */}
      {!activeRoute && (
        <div className="absolute bottom-7 left-3 z-[450] pointer-events-none hidden sm:flex items-center gap-2 bg-white/90 backdrop-blur-xs border border-slate-300/90 rounded-md px-2.5 py-1 shadow-xs text-[11px] font-mono tabular-nums text-slate-700">
          <span className="font-sans font-semibold text-[#0B1F3A]">
            {location.status === 'live' ? 'GPS' : 'SECTOR'}
          </span>
          <span className="text-slate-300">|</span>
          <span>
            {location.coords.lat.toFixed(4)}°, {location.coords.lng.toFixed(4)}°
          </span>
          <span className="text-slate-300">|</span>
          <span className="font-sans text-slate-600">
            {
              shelters.filter(
                (s) =>
                  s.isOpen !== false &&
                  s.status !== 'closed' &&
                  s.status !== 'full'
              ).length
            }{' '}
            Open Shelters ·{' '}
            {
              hazards.filter(
                (h) => h.status !== 'resolved' && h.status !== 'rejected'
              ).length
            }{' '}
            Active Hazards
          </span>
        </div>
      )}

      {/* Active Dijkstra Safe Route Banner at bottom of map */}
      {activeRoute && (
        <div className="absolute bottom-7 left-3 right-28 sm:right-36 z-[500] max-w-xl bg-white/95 backdrop-blur-sm border border-slate-300 rounded-lg shadow-lg px-3.5 py-2.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-9 h-9 rounded-md flex items-center justify-center shrink-0 ${
                !activeRoute.isReachable
                  ? 'bg-red-100 text-[#B91C1C]'
                  : activeRoute.hasCautionSegments
                    ? 'bg-amber-100 text-[#B45309]'
                    : 'bg-teal-50 text-[#0F766E]'
              }`}
            >
              <Route className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="font-display font-bold text-xs sm:text-sm text-[#0B1F3A] truncate">
                {activeRoute.isReachable
                  ? `Safe Route to ${activeRoute.shelterName}`
                  : `All corridors to ${activeRoute.shelterName} blocked`}
              </div>
              <div className="text-xs text-slate-600 font-mono tabular-nums flex flex-wrap items-center gap-x-2">
                {activeRoute.isReachable ? (
                  <>
                    <span>{formatDistance(activeRoute.totalDistanceMeters)}</span>
                    <span aria-hidden="true">·</span>
                    <span>~{activeRoute.estimatedWalkMinutes} min walk</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-sans text-[#0F766E] font-semibold">
                      {activeRoute.routeSource === 'street'
                        ? 'Street Route'
                        : 'Offline Route'}{' '}
                      · Avoids {activeRoute.avoidedHazardsCount} hazard
                      {activeRoute.avoidedHazardsCount === 1 ? '' : 's'}
                    </span>
                  </>
                ) : (
                  <span className="font-sans text-[#B91C1C]">
                    Try another open shelter or trigger Emergency SOS.
                  </span>
                )}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onSelectShelterForRoute(null)}
            aria-label="Clear safe route"
            className="min-h-[36px] px-2.5 py-1 rounded-md bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-800 text-xs font-semibold shrink-0 cursor-pointer"
          >
            Clear
          </button>
        </div>
      )}
    </div>
  );
}
