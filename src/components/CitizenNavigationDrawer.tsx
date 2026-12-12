import { useEffect } from 'react';
import {
  Map as MapIcon,
  Home,
  AlertTriangle,
  ClipboardCheck,
  X,
  PhoneCall,
} from 'lucide-react';
import type { CitizenNavTab } from '../types/citizen';

interface CitizenNavigationDrawerProps {
  isOpen: boolean;
  activeTab: CitizenNavTab;
  onSelectTab: (tab: CitizenNavTab) => void;
  onClose: () => void;
  hasActiveSOS: boolean;
  citizenReportCount: number;
  emergencyContacts: import('../types/citizen').EmergencyContact[];
  onOpenAdmin: () => void;
  onOpenRescue: () => void;
}

const NAV_ITEMS: Array<{
  id: CitizenNavTab;
  label: string;
  description: string;
  icon: typeof MapIcon;
}> = [
  {
    id: 'map',
    label: 'MAP',
    description: 'Live crisis map & safe routes',
    icon: MapIcon,
  },
  {
    id: 'shelter',
    label: 'SHELTER',
    description: 'Nearby relief camps & capacity',
    icon: Home,
  },
  {
    id: 'report',
    label: 'REPORT',
    description: 'Report road & area hazards',
    icon: AlertTriangle,
  },
  {
    id: 'status',
    label: 'MY STATUS',
    description: 'SOS alerts & submitted reports',
    icon: ClipboardCheck,
  },
];

export function CitizenNavigationDrawer({
  isOpen,
  activeTab,
  onSelectTab,
  onClose,
  hasActiveSOS,
  citizenReportCount,
  emergencyContacts,
  onOpenAdmin,
  onOpenRescue,
}: CitizenNavigationDrawerProps) {
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const handleNavigate = (tab: CitizenNavTab) => {
    onSelectTab(tab);
    onClose();
  };

  return (
    <div
      className={`fixed inset-0 z-[1300] transition-opacity duration-200 ${
        isOpen
          ? 'opacity-100 pointer-events-auto'
          : 'opacity-0 pointer-events-none'
      }`}
      aria-hidden={!isOpen}
    >
      {/* Backdrop overlay — click outside closes drawer */}
      <div
        className="fixed inset-0 bg-[#091529]/45 backdrop-blur-[2px]"
        onClick={onClose}
      />

      {/* Left-side Navigation Drawer */}
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Citizen portal navigation"
        className={`fixed inset-y-0 left-0 w-72 max-w-[82vw] bg-white text-slate-900 shadow-2xl border-r border-slate-200 flex flex-col transition-transform duration-200 ease-out ${
          isOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Drawer Header with Close / Hamburger Icon */}
        <div className="h-14 px-4 bg-[#0B1F3A] text-white border-b-2 border-[#0D9488] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <svg
              width="28"
              height="28"
              viewBox="0 0 36 36"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-hidden="true"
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
            <div className="leading-tight">
              <span className="font-display font-bold text-base text-white block">
                Jeevsetu
              </span>
              <span className="text-[10px] font-medium text-teal-200/90 tracking-wide block">
                Coastal &amp; Civic Response
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close navigation menu"
            className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-lg text-slate-200 hover:text-white hover:bg-white/10 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Exact Four Main Navigation Items */}
        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isSelected = activeTab === item.id;

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavigate(item.id)}
                className={`w-full min-h-[52px] px-3 py-2.5 rounded-lg flex items-center gap-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B1F3A] cursor-pointer ${
                  isSelected
                    ? 'bg-[#0B1F3A] text-white shadow-xs'
                    : 'text-slate-800 hover:bg-slate-100'
                }`}
              >
                <div
                  className={`w-8 h-8 rounded-md flex items-center justify-center shrink-0 ${
                    isSelected
                      ? 'bg-teal-400/20 text-teal-200'
                      : 'bg-slate-100 text-[#0B1F3A]'
                  }`}
                >
                  <Icon className="w-4 h-4" aria-hidden="true" />
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display font-bold text-sm tracking-wide">
                      {item.label}
                    </span>
                    {item.id === 'status' && hasActiveSOS && (
                      <span
                        className={`text-[11px] font-semibold tabular-nums ${
                          isSelected ? 'text-red-300' : 'text-red-600'
                        }`}
                      >
                        SOS Active
                      </span>
                    )}
                    {item.id === 'status' &&
                      !hasActiveSOS &&
                      citizenReportCount > 0 && (
                        <span
                          className={`text-xs font-mono tabular-nums ${
                            isSelected ? 'text-slate-200' : 'text-slate-500'
                          }`}
                        >
                          {citizenReportCount}
                        </span>
                      )}
                  </div>
                  <p
                    className={`text-xs truncate ${
                      isSelected ? 'text-slate-200' : 'text-slate-500'
                    }`}
                  >
                    {item.description}
                  </p>
                </div>
              </button>
            );
          })}
        </nav>

        {/* Emergency Helplines Footer inside Drawer */}
        <div className="p-4 border-t border-slate-200 bg-slate-50 space-y-3">
          <div>
            <div className="flex items-center justify-between text-xs font-semibold text-[#0B1F3A] mb-2">
              <span className="flex items-center gap-1.5">
                <PhoneCall className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Emergency Helplines</span>
              </span>
              {emergencyContacts.some((c) => c.isDemo) && (
                <span className="text-[10px] font-medium text-slate-500">
                  Demo Data
                </span>
              )}
            </div>
            <div className="space-y-1.5 max-h-36 overflow-y-auto pr-0.5">
              {emergencyContacts.slice(0, 4).map((c) => (
                <a
                  key={c.id}
                  href={`tel:${c.phone}`}
                  className="px-2.5 py-1.5 rounded-md bg-white border border-slate-200 hover:border-[#0B1F3A] flex items-center justify-between gap-2 text-xs transition-colors"
                >
                  <span className="truncate text-slate-700 font-medium">
                    {c.label}
                    {c.isDemo ? ' (Demo)' : ''}
                  </span>
                  <span className="font-mono font-bold text-[#0B1F3A] tabular-nums shrink-0">
                    {c.phone}
                  </span>
                </a>
              ))}
            </div>
          </div>

          <div className="pt-2 border-t border-slate-200 space-y-1.5">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenRescue();
              }}
              className="w-full text-left text-[11px] font-semibold text-[#0D9488] hover:text-[#0B1F3A] transition-colors cursor-pointer block"
            >
              Rescue Officer Portal →
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenAdmin();
              }}
              className="w-full text-left text-[11px] font-medium text-slate-500 hover:text-[#0B1F3A] transition-colors cursor-pointer block"
            >
              Authorized Administrator Portal →
            </button>
          </div>
        </div>
      </aside>
    </div>
  );
}
