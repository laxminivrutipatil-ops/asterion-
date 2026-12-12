import {
  Menu,
  MapPin,
  MapPinOff,
  Loader2,
  Wifi,
  WifiOff,
  RefreshCw,
} from 'lucide-react';
import type { CitizenLocationState } from '../types/citizen';

interface CitizenHeaderProps {
  onOpenMenu: () => void;
  location: CitizenLocationState;
  isOnline: boolean;
  onRetryGps: () => void;
}

export function CitizenHeader({
  onOpenMenu,
  location,
  isOnline,
  onRetryGps,
}: CitizenHeaderProps) {
  const formatAccuracy = (meters: number | null): string => {
    if (meters === null) return '';
    if (meters <= 500) return ` (±${meters}m)`;
    return '';
  };

  const gpsShortLabel =
    location.status === 'live'
      ? 'GPS Active'
      : location.status === 'locating'
        ? 'Acquiring…'
        : 'Fallback Sector';

  const gpsAccuracyText =
    location.status === 'live' ? formatAccuracy(location.accuracy) : '';

  return (
    <header className="sticky top-0 z-[1000] bg-[#0B1F3A] text-white border-b-2 border-[#0D9488] shadow-sm">
      <div className="max-w-7xl mx-auto px-3 sm:px-5 h-14 flex items-center justify-between gap-2">
        {/* Left: Navigation Drawer Trigger + Agency Emblem & Title */}
        <div className="flex items-center gap-2 sm:gap-3 min-w-0 shrink-0">
          <button
            type="button"
            onClick={onOpenMenu}
            aria-label="Open navigation menu"
            className="min-h-[42px] min-w-[42px] -ml-1.5 flex items-center justify-center rounded-lg text-slate-100 hover:bg-white/10 active:bg-white/15 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white cursor-pointer shrink-0"
          >
            <Menu className="w-5 h-5 sm:w-6 sm:h-6" aria-hidden="true" />
          </button>

          <div className="flex items-center gap-2.5 min-w-0">
            {/* Coastal & Civic Emergency Authority Emblem */}
            <svg
              width="30"
              height="30"
              viewBox="0 0 36 36"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-hidden="true"
              className="shrink-0"
            >
              <rect
                width="36"
                height="36"
                rx="7"
                fill="#122C50"
                stroke="#2DD4BF"
                strokeOpacity="0.45"
                strokeWidth="1.2"
              />
              <path
                d="M18 6.5L8.5 10.6V17.5C8.5 23.8 12.6 29.4 18 31C23.4 29.4 27.5 23.8 27.5 17.5V10.6L18 6.5Z"
                stroke="#FFFFFF"
                strokeWidth="1.8"
                strokeLinejoin="round"
              />
              <path
                d="M11.5 20.5C13.3 18.8 15.3 18.8 17 20.1C18.7 21.4 20.7 21.4 24.5 19.3"
                stroke="#2DD4BF"
                strokeWidth="2"
                strokeLinecap="round"
              />
              <path
                d="M18 11.5V16.5M15.5 14H20.5"
                stroke="#FFFFFF"
                strokeWidth="2"
                strokeLinecap="round"
              />
            </svg>

            <div className="min-w-0 leading-tight">
              <span className="font-display text-base sm:text-lg font-bold tracking-tight text-white whitespace-nowrap block">
                Jeevsetu
              </span>
              <span className="hidden sm:block text-[11px] font-medium text-teal-200/90 tracking-wide whitespace-nowrap">
                Coastal &amp; Civic Emergency Portal
              </span>
            </div>
          </div>
        </div>

        {/* Right: Clean Unboxed Operational Telemetry */}
        <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0 shrink-0 text-xs">
          {location.status === 'fallback' || location.status === 'error' ? (
            <button
              type="button"
              onClick={onRetryGps}
              title="Retry live GPS location"
              className="flex items-center gap-1.5 font-semibold text-amber-300 hover:text-amber-200 transition-colors h-8 px-1.5 rounded-md hover:bg-white/10 whitespace-nowrap cursor-pointer"
            >
              <MapPinOff className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{gpsShortLabel}</span>
              <RefreshCw className="w-3 h-3 shrink-0 opacity-80" aria-hidden="true" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onRetryGps}
              className={`flex items-center gap-1.5 font-medium whitespace-nowrap h-8 px-1.5 rounded-md hover:bg-white/10 transition-colors cursor-pointer ${
                location.status === 'live' ? 'text-teal-200' : 'text-slate-200'
              }`}
              title={
                location.status === 'live'
                  ? `Live coordinates: ${location.coords.lat.toFixed(5)}, ${location.coords.lng.toFixed(5)} — Click to refresh GPS`
                  : 'Acquiring GPS position'
              }
            >
              {location.status === 'locating' ? (
                <Loader2
                  className="w-3.5 h-3.5 animate-spin shrink-0"
                  aria-hidden="true"
                />
              ) : (
                <MapPin className="w-3.5 h-3.5 text-teal-300 shrink-0" aria-hidden="true" />
              )}
              <span>{gpsShortLabel}</span>
              {gpsAccuracyText && (
                <span className="hidden md:inline font-mono tabular-nums text-slate-300">
                  {gpsAccuracyText}
                </span>
              )}
            </button>
          )}

          <span className="h-4 w-px bg-white/20 shrink-0" aria-hidden="true" />

          <div
            className={`flex items-center gap-1.5 font-medium whitespace-nowrap ${
              isOnline ? 'text-slate-100' : 'text-red-300 font-semibold'
            }`}
            aria-live="polite"
          >
            {isOnline ? (
              <Wifi className="w-3.5 h-3.5 text-teal-300 shrink-0" aria-hidden="true" />
            ) : (
              <WifiOff className="w-3.5 h-3.5 text-red-400 shrink-0" aria-hidden="true" />
            )}
            <span>{isOnline ? 'Online' : 'Offline'}</span>
          </div>
        </div>
      </div>
    </header>
  );
}
