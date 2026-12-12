import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  ChevronDown,
  CloudOff,
  ExternalLink,
  LogOut,
  MapPin,
  Radio,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
  Wifi,
  WifiOff,
} from 'lucide-react';
import type { RescueOfficerPublic } from '../../types/admin';
import type {
  OfficerLocationState,
  RescueUiAvailability,
} from '../../types/rescue';
import { formatClockTime } from '../../utils/time';

interface RescueHeaderProps {
  currentOfficer: RescueOfficerPublic;
  onOpenProfile: () => void;
  availability: RescueUiAvailability;
  onChangeAvailability: (status: RescueUiAvailability) => void;
  isOffline: boolean;
  isManualOffline: boolean;
  onToggleManualOffline: () => void;
  location: OfficerLocationState;
  onOpenLocationModal: () => void;
  queuedCount: number;
  lastSyncedAt: string;
  onOpenSyncDrawer: () => void;
  onRefreshLive: () => void;
  isRefreshing: boolean;
  onResetCache: () => void;
  onReturnToCitizen: () => void;
  onLogout: () => void;
}

const AVAILABILITY_OPTIONS: RescueUiAvailability[] = [
  'Available',
  'Busy',
  'Offline',
];

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  }
  return name.slice(0, 2).toUpperCase() || 'RO';
}

export const RescueHeader: React.FC<RescueHeaderProps> = ({
  currentOfficer,
  onOpenProfile,
  availability,
  onChangeAvailability,
  isOffline,
  isManualOffline,
  onToggleManualOffline,
  location,
  onOpenLocationModal,
  queuedCount,
  lastSyncedAt,
  onOpenSyncDrawer,
  onRefreshLive,
  isRefreshing,
  onResetCache,
  onReturnToCitizen,
  onLogout,
}) => {
  const [opsMenuOpen, setOpsMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!opsMenuOpen) return;
    const handleOutside = (e: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpsMenuOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpsMenuOpen(false);
    };
    document.addEventListener('pointerdown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('pointerdown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [opsMenuOpen]);

  const locationStatusText =
    location.source === 'gps_live' &&
    location.lat !== null &&
    location.lng !== null
      ? `GPS Live · ${location.lat.toFixed(4)}, ${location.lng.toFixed(4)}${
          location.accuracyMeters !== null
            ? ` (±${location.accuracyMeters}m)`
            : ''
        }`
      : location.source === 'manual'
        ? `Staging · ${location.label}`
        : location.source === 'last_known'
          ? `Last Known · ${location.label}`
          : 'Location Unavailable';

  const statusDotColor =
    availability === 'Available'
      ? 'bg-emerald-500'
      : availability === 'Busy'
        ? 'bg-amber-500'
        : 'bg-slate-400';

  const initials = getInitials(currentOfficer.name);

  return (
    <header className="bg-white border-b border-[#DCE6F2] shadow-[0_2px_10px_rgba(15,41,74,0.04)] sticky top-0 z-[600]">
      <div className="relative max-w-[1440px] mx-auto px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-2.5 sm:gap-3">
        {/* Left: JEEVSETU Brand + RESCUE Title + Rescue Officer Profile Trigger */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <div className="flex items-center gap-2.5">
            <div className="leading-none">
              <div className="text-[10px] font-bold tracking-[0.14em] uppercase text-[#0D9488] font-display">
                JEEVSETU
              </div>
              <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-[#0B1F3A] leading-tight whitespace-nowrap shrink-0 font-display">
                RESCUE
              </h1>
            </div>
            <span
              className="hidden sm:inline-block h-7 w-px bg-[#DCE6F2]"
              aria-hidden="true"
            />
          </div>

          <button
            type="button"
            onClick={onOpenProfile}
            data-testid="officer-profile-trigger"
            aria-label={`Open profile for Officer ${currentOfficer.name}`}
            className="inline-flex items-center gap-2.5 pl-1.5 pr-3 py-1 rounded-xl border border-[#DCE6F2] bg-[#F4F7FB]/90 hover:bg-blue-50/70 hover:border-blue-300 transition-colors text-left min-h-[40px] cursor-pointer"
          >
            <div className="relative shrink-0">
              <div className="w-8 h-8 rounded-full bg-[#0B1F3A] text-white text-xs font-bold flex items-center justify-center">
                {initials}
              </div>
              <span
                aria-hidden="true"
                className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 border-white ${statusDotColor}`}
              />
            </div>
            <div className="leading-tight">
              <div className="text-xs sm:text-sm font-bold text-[#0B1F3A] whitespace-nowrap">
                {currentOfficer.name}
              </div>
              <div className="text-[11px] text-slate-500 whitespace-nowrap">
                {currentOfficer.unit || 'Rescue Unit'} ·{' '}
                {currentOfficer.badgeNumber || currentOfficer.id}
              </div>
            </div>
            <ChevronDown
              className="w-3.5 h-3.5 text-slate-400 shrink-0 ml-0.5"
              aria-hidden="true"
            />
          </button>
        </div>

        {/* Right: Availability, Connectivity, Location & Operations Sync Menu */}
        <div className="w-full sm:w-auto flex flex-wrap items-center gap-2 sm:gap-3">
          {/* Availability Switch */}
          <div
            className="inline-flex items-center p-0.5 bg-slate-100 rounded-lg border border-slate-200"
            role="group"
            aria-label="Officer availability status"
          >
            {AVAILABILITY_OPTIONS.map((option) => {
              const isActive = availability === option;
              const activeClasses =
                option === 'Available'
                  ? 'bg-emerald-700 text-white shadow-xs'
                  : option === 'Busy'
                    ? 'bg-amber-600 text-white shadow-xs'
                    : 'bg-slate-800 text-white shadow-xs';
              return (
                <button
                  key={option}
                  type="button"
                  onClick={() => onChangeAvailability(option)}
                  aria-pressed={isActive}
                  className={`px-2.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 min-h-[34px] cursor-pointer ${
                    isActive
                      ? activeClasses
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {option}
                </button>
              );
            })}
          </div>

          {/* Connection Status */}
          <div
            className="flex items-center text-xs font-semibold"
            data-testid="connection-status"
          >
            {isOffline ? (
              <span className="inline-flex items-center gap-1.5 text-red-700 whitespace-nowrap">
                <WifiOff className="w-4 h-4 shrink-0" aria-hidden="true" />
                Offline
                {queuedCount > 0 && (
                  <span className="font-mono-tabular text-amber-800">
                    ({queuedCount})
                  </span>
                )}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-emerald-700 whitespace-nowrap">
                <Wifi className="w-4 h-4 shrink-0" aria-hidden="true" />
                Online
              </span>
            )}
          </div>

          {/* Location Status */}
          <button
            type="button"
            onClick={onOpenLocationModal}
            className="inline-flex items-center gap-2 text-left px-2.5 py-1.5 rounded-lg border border-[#DCE6F2] bg-[#F4F7FB] hover:bg-blue-50/70 transition-colors min-h-[38px] min-w-[180px] flex-1 sm:min-w-0 sm:flex-initial max-w-full cursor-pointer"
            aria-label="Manage officer GPS and location sharing"
          >
            <MapPin
              className={`w-4 h-4 shrink-0 ${
                location.source === 'gps_live'
                  ? 'text-blue-600'
                  : location.source === 'unavailable'
                    ? 'text-red-600'
                    : 'text-[#0B1F3A]/70'
              }`}
              aria-hidden="true"
            />
            <div className="leading-tight min-w-0">
              <div className="text-xs font-semibold text-[#0B1F3A] truncate">
                {locationStatusText}
              </div>
              <div className="text-[11px] text-slate-500 font-mono-tabular truncate">
                {formatClockTime(location.updatedAt)} ·{' '}
                {location.sharedWithAdmin ? 'Sharing GPS' : 'Not shared'}
              </div>
            </div>
          </button>

          {/* Compact Dispatch & Sync Menu */}
          <div className="sm:relative shrink-0" ref={menuRef}>
            <button
              type="button"
              onClick={() => setOpsMenuOpen((v) => !v)}
              aria-expanded={opsMenuOpen}
              aria-haspopup="menu"
              data-testid="sync-menu-trigger"
              className={`inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 min-h-[38px] cursor-pointer ${
                isManualOffline || queuedCount > 0
                  ? 'border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100'
                  : opsMenuOpen
                    ? 'border-blue-400 bg-blue-50 text-[#0B1F3A]'
                    : 'border-[#DCE6F2] bg-white text-[#0B1F3A] hover:bg-[#F4F7FB]'
              }`}
            >
              <SlidersHorizontal
                className="w-3.5 h-3.5 shrink-0"
                aria-hidden="true"
              />
              <span>Sync</span>
              {queuedCount > 0 && (
                <span className="font-mono-tabular text-amber-800">
                  ({queuedCount})
                </span>
              )}
              <ChevronDown
                className={`w-3.5 h-3.5 shrink-0 opacity-75 transition-transform duration-150 ${
                  opsMenuOpen ? 'rotate-180' : ''
                }`}
                aria-hidden="true"
              />
            </button>

            {opsMenuOpen && (
              <div
                role="menu"
                aria-label="Dispatch synchronization and field operations menu"
                className="absolute inset-x-3 top-full mt-1.5 sm:inset-x-auto sm:right-0 sm:mt-2 sm:w-72 bg-white rounded-xl border border-[#DCE6F2] shadow-[0_14px_34px_rgba(15,41,74,0.18)] p-2 z-[650] text-sm sm:text-xs space-y-1 max-h-[75vh] overflow-y-auto"
              >
                <div className="px-2.5 py-2 border-b border-[#DCE6F2]/70 text-slate-500">
                  <div className="font-bold text-[#0B1F3A]">
                    Dispatch &amp; Offline Sync
                  </div>
                  <div className="font-mono-tabular mt-0.5 text-xs">
                    Last Sync: {formatClockTime(lastSyncedAt)}
                  </div>
                </div>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onOpenSyncDrawer();
                    setOpsMenuOpen(false);
                  }}
                  className="w-full flex items-center gap-2.5 px-2.5 py-2.5 sm:py-2 rounded-lg text-left font-medium text-blue-800 hover:bg-blue-50 min-h-[42px] sm:min-h-0 cursor-pointer"
                >
                  <Activity className="w-4 h-4 text-blue-700 shrink-0" />
                  View Dispatch Sync Feed
                </button>

                <button
                  type="button"
                  role="menuitem"
                  disabled={isOffline || isRefreshing}
                  onClick={() => {
                    onRefreshLive();
                    setOpsMenuOpen(false);
                  }}
                  className="w-full flex items-center gap-2.5 px-2.5 py-2.5 sm:py-2 rounded-lg text-left font-medium text-slate-800 hover:bg-slate-100 disabled:opacity-45 min-h-[42px] sm:min-h-0 cursor-pointer"
                >
                  <RefreshCw
                    className={`w-4 h-4 text-[#0D9488] shrink-0 ${
                      isRefreshing ? 'animate-spin' : ''
                    }`}
                  />
                  Refresh Live Dispatch Queue
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onToggleManualOffline();
                    setOpsMenuOpen(false);
                  }}
                  className="w-full flex items-center gap-2.5 px-2.5 py-2.5 sm:py-2 rounded-lg text-left font-medium text-slate-800 hover:bg-slate-100 min-h-[42px] sm:min-h-0 cursor-pointer"
                >
                  {isManualOffline ? (
                    <>
                      <Radio className="w-4 h-4 text-emerald-700 shrink-0" />
                      Reconnect Online Sync
                    </>
                  ) : (
                    <>
                      <CloudOff className="w-4 h-4 text-amber-700 shrink-0" />
                      Work Offline (Queue Locally)
                    </>
                  )}
                </button>

                <div className="pt-1 border-t border-slate-100 space-y-1">
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onResetCache();
                      setOpsMenuOpen(false);
                    }}
                    className="w-full flex items-center gap-2.5 px-2.5 py-2.5 sm:py-2 rounded-lg text-left font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 min-h-[42px] sm:min-h-0 cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4 shrink-0" />
                    Reset Local Cache
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setOpsMenuOpen(false);
                      onReturnToCitizen();
                    }}
                    className="w-full flex items-center gap-2.5 px-2.5 py-2.5 sm:py-2 rounded-lg text-left font-medium text-slate-700 hover:bg-slate-100 min-h-[42px] sm:min-h-0 cursor-pointer"
                  >
                    <ExternalLink className="w-4 h-4 shrink-0" />
                    Citizen Portal
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setOpsMenuOpen(false);
                      onLogout();
                    }}
                    className="w-full flex items-center gap-2.5 px-2.5 py-2.5 sm:py-2 rounded-lg text-left font-semibold text-red-700 hover:bg-red-50 min-h-[42px] sm:min-h-0 cursor-pointer"
                  >
                    <LogOut className="w-4 h-4 shrink-0" />
                    Sign Out
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
};
