import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import { Crosshair, Layers, Minus, Plus, X } from 'lucide-react';
import type { AdminDashboardState, AdminNavSection } from '../../types/admin';
import { buildRoadNetwork } from '../../utils/dijkstraRouting';

export interface MapFocusTarget {
  lat: number;
  lng: number;
  label: string;
}

interface AdminCrisisMapViewProps {
  dashboard: AdminDashboardState;
  focusTarget: MapFocusTarget | null;
  onClearFocus: () => void;
  onNavigate: (section: AdminNavSection) => void;
}

const SEVERITY_COLORS = {
  critical: '#991B1B',
  high: '#DC2626',
  medium: '#D97706',
  low: '#CA8A04',
};

export function AdminCrisisMapView({
  dashboard,
  focusTarget,
  onClearFocus,
  onNavigate,
}: AdminCrisisMapViewProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layersRef = useRef<L.LayerGroup | null>(null);
  const [showLayers, setShowLayers] = useState(true);

  const [visible, setVisible] = useState({
    shelters: true,
    sos: true,
    confirmedHazards: true,
    pendingHazards: true,
    safeRoads: true,
    blockedRoads: true,
    officers: true,
  });

  const roadNetwork = useMemo(
    () => buildRoadNetwork(dashboard.sectorCenter, dashboard.hazards),
    [dashboard.sectorCenter, dashboard.hazards]
  );

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [dashboard.sectorCenter.lat, dashboard.sectorCenter.lng],
      zoom: 14,
      zoomControl: false,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap contributors',
    }).addTo(map);

    layersRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    const observer = new ResizeObserver(() => {
      map.invalidateSize({ animate: false });
    });
    observer.observe(containerRef.current);

    return () => {
      observer.disconnect();
      map.remove();
      mapRef.current = null;
      layersRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!focusTarget || !mapRef.current) return;
    mapRef.current.setView([focusTarget.lat, focusTarget.lng], 16, {
      animate: true,
    });
  }, [focusTarget]);

  useEffect(() => {
    const group = layersRef.current;
    if (!group) return;
    group.clearLayers();

    // Road Network (Safe Roads + Blocked Roads)
    for (const edge of roadNetwork.edges) {
      const a = roadNetwork.nodes.get(edge.from);
      const b = roadNetwork.nodes.get(edge.to);
      if (!a || !b) continue;

      if (edge.blocked && visible.blockedRoads) {
        L.polyline(
          [
            [a.lat, a.lng],
            [b.lat, b.lng],
          ],
          { color: '#DC2626', weight: 4, opacity: 0.82, dashArray: '6 6' }
        )
          .bindPopup(
            `<div style="font-weight:700;color:#991B1B;">Blocked Road Segment</div>
             <div style="font-size:12px;color:#475569;">Blocked due to verified hazard. Excluded from citizen &amp; rescue routing.</div>`
          )
          .addTo(group);
      } else if (!edge.blocked && visible.safeRoads) {
        L.polyline(
          [
            [a.lat, a.lng],
            [b.lat, b.lng],
          ],
          {
            color: edge.penaltyMultiplier > 1 ? '#D97706' : '#0D9488',
            weight: 3,
            opacity: 0.65,
          }
        )
          .bindPopup(
            `<div style="font-weight:700;color:#0D9488;">${
              edge.penaltyMultiplier > 1 ? 'Caution Corridor' : 'Safe Road Corridor'
            }</div>
             <div style="font-size:12px;color:#475569;">Segment length: ${Math.round(edge.distanceMeters)}m</div>`
          )
          .addTo(group);
      }
    }

    // Safe Zones
    for (const zone of dashboard.safeZones) {
      L.circle([zone.lat, zone.lng], {
        radius: zone.radiusMeters,
        color: '#15803D',
        weight: 1.5,
        dashArray: '4 4',
        fillColor: '#22C55E',
        fillOpacity: 0.1,
      })
        .bindPopup(
          `<div style="font-weight:700;color:#15803D;">Safe Zone: ${zone.name}</div>
           <div style="font-size:12px;color:#334155;">${zone.description}</div>`
        )
        .addTo(group);
    }

    // Shelters
    if (visible.shelters) {
      for (const s of dashboard.shelters) {
        const isClosed = s.isOpen === false || s.status === 'closed';
        const color = isClosed
          ? '#64748B'
          : s.status === 'open'
            ? '#15803D'
            : s.status === 'limited'
              ? '#D97706'
              : '#991B1B';

        const icon = L.divIcon({
          className: 'admin-shelter-pin',
          html: `<div style="width:30px;height:30px;border-radius:8px;background:${color};border:2px solid #FFF;box-shadow:0 2px 8px rgba(0,0,0,0.28);display:flex;align-items:center;justify-content:center;color:#FFF;">
                   <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>
                 </div>`,
          iconSize: [30, 30],
          iconAnchor: [15, 15],
        });

        L.marker([s.lat, s.lng], { icon })
          .bindPopup(
            `<div style="min-width:200px;">
               <div style="font-weight:700;color:#0B1F3A;font-size:13px;">${s.name}</div>
               <div style="font-size:11px;color:#475569;margin:2px 0 6px;">${s.address}</div>
               <div style="font-size:12px;">Beds: <strong>${s.occupied}/${s.capacity}</strong> (${isClosed ? 'Closed' : `${Math.max(0, s.capacity - s.occupied)} free`})</div>
               <div style="font-size:11px;color:#334155;margin-top:3px;">Food: ${s.foodStock ?? 'adequate'} · Medical: ${s.medicalSupplies ?? 'available'}</div>
             </div>`
          )
          .addTo(group);
      }
    }

    // Confirmed & Pending Hazards
    for (const h of dashboard.hazards) {
      if (h.status === 'resolved' || h.status === 'rejected') continue;
      if (h.status === 'verified' && !visible.confirmedHazards) continue;
      if (h.status === 'pending' && !visible.pendingHazards) continue;

      const color = SEVERITY_COLORS[h.severity];
      const isPending = h.status === 'pending';

      const icon = L.divIcon({
        className: 'admin-hazard-pin',
        html: `<div style="width:28px;height:28px;border-radius:9999px;background:${color};border:2px ${isPending ? 'dashed' : 'solid'} #FFF;box-shadow:0 2px 8px rgba(0,0,0,0.3);display:flex;align-items:center;justify-content:center;color:#FFF;">
                 <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><path d="M12 9v4"/><path d="M12 17h.01"/></svg>
               </div>`,
        iconSize: [28, 28],
        iconAnchor: [14, 14],
      });

      L.marker([h.lat, h.lng], { icon })
        .bindPopup(
          `<div style="min-width:205px;">
             <div style="font-size:11px;font-weight:700;color:${color};text-transform:uppercase;">${h.id} · ${h.status} · ${h.severity}</div>
             <div style="font-weight:700;color:#0B1F3A;font-size:13px;margin:2px 0;">${h.title}</div>
             <div style="font-size:12px;color:#334155;">${h.description}</div>
             <div style="font-size:11px;color:#64748B;margin-top:4px;">Reporter: ${h.citizenName ?? 'Citizen'}</div>
           </div>`
        )
        .addTo(group);
    }

    // Citizen SOS Locations
    if (visible.sos) {
      for (const sos of dashboard.sosRequests) {
        if (
          sos.status === 'completed' ||
          sos.status === 'cancelled' ||
          sos.status === 'resolved'
        ) {
          continue;
        }
        const isUnassigned = sos.status === 'unassigned';
        const icon = L.divIcon({
          className: 'admin-sos-pin',
          html: `<div style="width:32px;height:32px;border-radius:9999px;background:#B91C1C;border:2.5px solid #FFFFFF;box-shadow:0 3px 10px rgba(185,28,28,0.45);display:flex;align-items:center;justify-content:center;color:#FFFFFF;font-family:sans-serif;font-weight:800;font-size:10px;">
                   SOS
                 </div>`,
          iconSize: [32, 32],
          iconAnchor: [16, 16],
        });

        L.marker([sos.lat, sos.lng], { icon, zIndexOffset: 500 })
          .bindPopup(
            `<div style="min-width:210px;">
               <div style="font-size:11px;font-weight:700;color:#B91C1C;text-transform:uppercase;">${sos.id} · ${sos.status}</div>
               <div style="font-weight:700;color:#0B1F3A;font-size:13px;margin:2px 0;">${sos.citizenName || 'Citizen Distress Signal'}</div>
               <div style="font-size:12px;color:#334155;">People: <strong>${sos.peopleCount}</strong> · Urgency: ${sos.urgency}</div>
               ${sos.note ? `<div style="font-size:12px;color:#475569;margin-top:3px;">${sos.note}</div>` : ''}
               <div style="font-size:11px;color:${isUnassigned ? '#B91C1C' : '#0D9488'};font-weight:600;margin-top:5px;">
                 ${sos.assignedOfficerName ? `Assigned: ${sos.assignedOfficerName}` : 'Unassigned — Needs Officer'}
               </div>
             </div>`
          )
          .addTo(group);
      }
    }

    // Rescue Officer Shared Locations
    if (visible.officers) {
      for (const officer of dashboard.officers) {
        if (!officer.lastSharedLocation || officer.accountStatus !== 'active') {
          continue;
        }
        const icon = L.divIcon({
          className: 'admin-officer-pin',
          html: `<div style="width:28px;height:28px;border-radius:9999px;background:#0B1F3A;border:2px solid #2DD4BF;box-shadow:0 2px 8px rgba(11,31,58,0.35);display:flex;align-items:center;justify-content:center;color:#FFFFFF;font-size:10px;font-weight:700;">
                   RT
                 </div>`,
          iconSize: [28, 28],
          iconAnchor: [14, 14],
        });

        L.marker(
          [officer.lastSharedLocation.lat, officer.lastSharedLocation.lng],
          { icon, zIndexOffset: 420 }
        )
          .bindPopup(
            `<div style="min-width:190px;">
               <div style="font-size:11px;font-weight:700;color:#0D9488;text-transform:uppercase;">Rescue Officer · ${officer.rescueStatus}</div>
               <div style="font-weight:700;color:#0B1F3A;font-size:13px;margin:2px 0;">${officer.name}</div>
               <div style="font-size:11px;color:#475569;">Availability: ${officer.availability}</div>
               <div style="font-size:11px;color:#64748B;margin-top:3px;">${officer.currentAssignmentId ? `Assignment: ${officer.currentAssignmentId}` : 'No active assignment'}</div>
             </div>`
          )
          .addTo(group);
      }
    }
  }, [dashboard, roadNetwork, visible]);

  return (
    <div className="space-y-3">
      {focusTarget && (
        <div className="bg-white border border-slate-200 rounded-lg px-4 py-2.5 flex items-center justify-between gap-3 text-xs">
          <div>
            <span className="font-semibold text-[#0B1F3A]">Focused Target:</span>{' '}
            <span className="text-slate-700">{focusTarget.label}</span>{' '}
            <span className="font-mono text-slate-500 tabular-nums">
              ({focusTarget.lat.toFixed(5)}, {focusTarget.lng.toFixed(5)})
            </span>
          </div>
          <button
            type="button"
            onClick={onClearFocus}
            className="text-slate-500 hover:text-slate-900 font-semibold cursor-pointer"
          >
            Clear Focus
          </button>
        </div>
      )}

      <div className="relative h-[calc(100dvh-210px)] min-h-[480px] rounded-lg border border-slate-200 overflow-hidden bg-slate-100">
        <div ref={containerRef} className="absolute inset-0 w-full h-full" />

        {/* Map Controls */}
        <div className="absolute top-3 right-3 z-[500] flex flex-col gap-2">
          <div className="bg-white border border-slate-300 rounded-lg shadow-md overflow-hidden flex flex-col">
            <button
              type="button"
              onClick={() => mapRef.current?.zoomIn()}
              aria-label="Zoom in"
              className="w-9 h-9 flex items-center justify-center text-[#0B1F3A] hover:bg-slate-100 border-b border-slate-200 cursor-pointer"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => mapRef.current?.zoomOut()}
              aria-label="Zoom out"
              className="w-9 h-9 flex items-center justify-center text-[#0B1F3A] hover:bg-slate-100 cursor-pointer"
            >
              <Minus className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <button
            type="button"
            onClick={() =>
              mapRef.current?.setView(
                [dashboard.sectorCenter.lat, dashboard.sectorCenter.lng],
                14,
                { animate: true }
              )
            }
            aria-label="Center map on sector"
            className="w-9 h-9 rounded-lg bg-white border border-slate-300 shadow-md flex items-center justify-center text-[#0B1F3A] hover:bg-slate-100 cursor-pointer"
          >
            <Crosshair className="w-4 h-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => setShowLayers((v) => !v)}
            aria-label="Toggle map layers"
            className={`w-9 h-9 rounded-lg border shadow-md flex items-center justify-center cursor-pointer ${
              showLayers
                ? 'bg-[#0B1F3A] text-white border-[#0B1F3A]'
                : 'bg-white text-[#0B1F3A] border-slate-300 hover:bg-slate-100'
            }`}
          >
            <Layers className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Layer Controls Panel */}
        {showLayers && (
          <div className="absolute top-3 left-3 z-[500] w-64 bg-white/95 backdrop-blur-xs border border-slate-300 rounded-lg shadow-lg p-3.5 text-xs space-y-2.5">
            <div className="flex items-center justify-between pb-1.5 border-b border-slate-200">
              <span className="font-display font-bold text-[#0B1F3A]">
                Command Map Layers
              </span>
              <button
                type="button"
                onClick={() => setShowLayers(false)}
                aria-label="Hide layers"
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>

            <div className="space-y-1.5">
              {(
                [
                  { key: 'shelters', label: 'All Shelters', swatch: 'bg-[#15803D]' },
                  { key: 'sos', label: 'Citizen SOS Locations', swatch: 'bg-[#B91C1C]' },
                  {
                    key: 'confirmedHazards',
                    label: 'Confirmed Road Hazards',
                    swatch: 'bg-[#DC2626]',
                  },
                  {
                    key: 'pendingHazards',
                    label: 'Pending Hazard Reports',
                    swatch: 'bg-[#D97706]',
                  },
                  { key: 'safeRoads', label: 'Safe Road Corridors', swatch: 'bg-[#0D9488]' },
                  { key: 'blockedRoads', label: 'Blocked Roads', swatch: 'bg-red-600' },
                  {
                    key: 'officers',
                    label: 'Rescue Officer Locations',
                    swatch: 'bg-[#0B1F3A]',
                  },
                ] as const
              ).map((item) => (
                <label
                  key={item.key}
                  className="flex items-center justify-between gap-2 cursor-pointer py-0.5"
                >
                  <span className="flex items-center gap-2 text-slate-700">
                    <span
                      className={`w-2.5 h-2.5 rounded-xs ${item.swatch} inline-block`}
                    />
                    <span>{item.label}</span>
                  </span>
                  <input
                    type="checkbox"
                    checked={visible[item.key]}
                    onChange={(e) =>
                      setVisible((prev) => ({
                        ...prev,
                        [item.key]: e.target.checked,
                      }))
                    }
                    className="accent-[#0B1F3A] w-4 h-4"
                  />
                </label>
              ))}
            </div>

            <div className="pt-2 border-t border-slate-200 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => onNavigate('sos_requests')}
                className="text-[11px] font-semibold text-[#B91C1C] hover:underline cursor-pointer"
              >
                Manage SOS →
              </button>
              <button
                type="button"
                onClick={() => onNavigate('hazard_reports')}
                className="text-[11px] font-semibold text-[#0B1F3A] hover:underline cursor-pointer"
              >
                Verify Hazards →
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
