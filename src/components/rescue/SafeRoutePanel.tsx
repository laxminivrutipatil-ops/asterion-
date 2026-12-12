import React from 'react';
import {
  AlertTriangle,
  Info,
  ShieldAlert,
  ShieldCheck,
  WifiOff,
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
  SectorRoadEdge,
  SectorRoadNode,
} from '../../types/rescue';
import { formatDistanceKm } from '../../utils/rescueRouting';
import { formatClockTime } from '../../utils/time';
import { SafeRouteMap } from './SafeRouteMap';

interface SafeRoutePanelProps {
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
  lastSyncedAt: string;
  gpsLoading?: boolean;
  gpsFocusToken?: number;
  onSelectAssignment: (assignmentId: string) => void;
  onSelectManualOfficerNode: (nodeId: string) => void;
  onOpenDirectionsTab: () => void;
  onRequestGps: () => void;
}

export const SafeRoutePanel: React.FC<SafeRoutePanelProps> = ({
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
  lastSyncedAt,
  gpsLoading,
  gpsFocusToken,
  onSelectAssignment,
  onSelectManualOfficerNode,
  onOpenDirectionsTab,
  onRequestGps,
}) => {
  const safetyColorClass = !route
    ? 'text-slate-600'
    : route.safetyStatus === 'safe'
      ? 'text-emerald-700'
      : route.safetyStatus === 'caution'
        ? 'text-amber-700'
        : 'text-red-700';

  return (
    <section
      aria-labelledby="safe-route-heading"
      className="bg-white rounded-2xl border border-[#DCE6F2] shadow-[0_2px_12px_rgba(15,41,74,0.05)] flex flex-col overflow-hidden"
    >
      {/* Unified Header + Route Summary Strip */}
      <div className="px-4 sm:px-5 py-3 border-b border-[#DCE6F2] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-baseline gap-2.5">
          <h2
            id="safe-route-heading"
            className="text-base font-bold tracking-tight text-[#0B1F3A] uppercase font-display"
          >
            Safe Route
          </h2>
          <span className="text-xs text-slate-500 font-mono-tabular">
            Sector {sectorCenter.lat.toFixed(3)}, {sectorCenter.lng.toFixed(3)}
          </span>
        </div>

        <div
          className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs"
          data-testid="route-summary"
        >
          <div>
            <span className="text-slate-500">Distance: </span>
            <strong className="font-mono-tabular text-[#0B1F3A]">
              {route && route.reachable
                ? formatDistanceKm(route.totalDistanceMeters)
                : '—'}
            </strong>
          </div>
          <div>
            <span className="text-slate-500">ETA: </span>
            <strong className="font-mono-tabular text-[#0B1F3A]">
              {route && route.estimatedTimeMinutes !== null
                ? `${route.estimatedTimeMinutes} min`
                : selectedAssignment
                  ? 'Unavailable'
                  : '—'}
            </strong>
          </div>
          <div
            className={`font-bold inline-flex items-center gap-1 ${safetyColorClass}`}
          >
            {route?.safetyStatus === 'safe' && (
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            )}
            {route?.safetyStatus === 'caution' && (
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            )}
            {route?.safetyStatus === 'no_safe_route' && (
              <ShieldAlert className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            )}
            <span>{route ? route.safetyLabel : 'Select an SOS'}</span>
          </div>
          <div className="text-slate-500 font-mono-tabular hidden xl:block">
            Updated {route ? formatClockTime(route.calculatedAt) : '—'}
          </div>
        </div>
      </div>

      {/* Offline Stale Data Warning */}
      {isOffline && (
        <div
          role="alert"
          className="px-4 sm:px-5 py-2 bg-amber-50 border-b border-amber-200 text-amber-900 text-xs flex items-center gap-2"
        >
          <WifiOff
            className="w-4 h-4 text-amber-700 shrink-0"
            aria-hidden="true"
          />
          <span>
            <strong>Offline Mode:</strong> Cached hazards &amp; offline corridor
            routing from{' '}
            <span className="font-mono-tabular font-semibold">
              {formatClockTime(lastSyncedAt)}
            </span>{' '}
            — actions are queued locally in IndexedDB.
          </span>
        </div>
      )}

      {/* Full-Canvas Google Maps-Style Interactive Leaflet Map */}
      <SafeRouteMap
        sectorCenter={sectorCenter}
        nodes={nodes}
        edges={edges}
        hazards={hazards}
        shelters={shelters}
        safeZones={safeZones}
        officerAssignments={officerAssignments}
        officerLocation={officerLocation}
        selectedAssignment={selectedAssignment}
        route={route}
        isOffline={isOffline}
        gpsLoading={gpsLoading}
        gpsFocusToken={gpsFocusToken}
        onSelectAssignment={onSelectAssignment}
        onSelectManualOfficerNode={onSelectManualOfficerNode}
        onOpenDirectionsTab={onOpenDirectionsTab}
        onRequestGps={onRequestGps}
      />

      {/* Clean Single-Row Map Legend & Pending Report Exclusion Note */}
      <div
        className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-700"
        aria-label="Map legend"
      >
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-medium">
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <span className="w-2.5 h-2.5 rounded-full bg-blue-600 ring-2 ring-blue-200" />
            Rescue Officer
          </span>
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <span className="w-2.5 h-2.5 rounded-full bg-red-600 ring-2 ring-red-200" />
            Assigned Citizen SOS
          </span>
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <span className="w-4 h-1 rounded-full bg-emerald-600" />
            Safe Route
          </span>
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <span className="w-2.5 h-2.5 bg-orange-600 rotate-45 inline-block scale-75" />
            Verified Hazard
          </span>
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <span className="w-3.5 h-3.5 rounded-full bg-[#0B1F3A] text-white text-[9px] font-bold inline-flex items-center justify-center">
              ×
            </span>
            Blocked Road
          </span>
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-slate-600">
            <span className="w-3.5 h-3.5 rounded-xs bg-[#15803D] text-white text-[8px] font-bold inline-flex items-center justify-center">
              S
            </span>
            Relief Shelter
          </span>
        </div>

        {route && route.ignoredPendingReportsCount > 0 && (
          <span className="text-slate-500 inline-flex items-center gap-1 whitespace-nowrap">
            <Info className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
            {route.ignoredPendingReportsCount} pending citizen report
            {route.ignoredPendingReportsCount === 1 ? '' : 's'} excluded
          </span>
        )}
      </div>
    </section>
  );
};
