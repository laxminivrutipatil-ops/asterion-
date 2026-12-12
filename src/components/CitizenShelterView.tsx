import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Home,
  Navigation,
  Phone,
  Search,
  ShieldCheck,
} from 'lucide-react';
import type {
  CitizenLocationState,
  HazardReport,
  Shelter,
} from '../types/citizen';
import {
  computeDijkstraSafeRoute,
  formatDistance,
} from '../utils/dijkstraRouting';
import type { Coordinates } from '../types/citizen';

interface CitizenShelterViewProps {
  shelters: Array<
    Shelter & { distanceMeters: number; availableSpots: number }
  >;
  location: CitizenLocationState;
  hazards: HazardReport[];
  sectorAnchor: Coordinates;
  selectedShelterId: string | null;
  onSelectSafeRoute: (shelterId: string) => void;
  onBackToMap: () => void;
}

type ShelterFilter = 'all' | 'open' | 'limited';

export function CitizenShelterView({
  shelters,
  location,
  hazards,
  sectorAnchor,
  selectedShelterId,
  onSelectSafeRoute,
  onBackToMap,
}: CitizenShelterViewProps) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<ShelterFilter>('all');

  const filteredShelters = useMemo(() => {
    return shelters.filter((shelter) => {
      if (filter === 'open' && shelter.status !== 'open') return false;
      if (filter === 'limited' && shelter.status !== 'limited') return false;
      if (!query.trim()) return true;
      const q = query.toLowerCase();
      return (
        shelter.name.toLowerCase().includes(q) ||
        shelter.address.toLowerCase().includes(q) ||
        shelter.facilities.some((f) => f.toLowerCase().includes(q))
      );
    });
  }, [shelters, filter, query]);

  return (
    <main className="flex-1 overflow-y-auto bg-[#F5F7FA] px-3 sm:px-6 py-4 sm:py-6">
      <div className="max-w-5xl mx-auto space-y-4">
        {/* Top Context Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onBackToMap}
              className="min-h-[40px] px-3 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-[#0F2342] text-sm font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              <span>Map</span>
            </button>
            <div>
              <h1 className="font-display font-bold text-lg sm:text-xl text-[#0F2342]">
                Nearby Relief Shelters
              </h1>
              <p className="text-xs text-slate-500">
                Sorted by distance from{' '}
                {location.status === 'live'
                  ? 'your live GPS location'
                  : 'the active fallback sector'}
              </p>
            </div>
          </div>

          {/* Interactive Filter Controls */}
          <div className="flex items-center gap-1 p-1 bg-slate-200/75 rounded-xl">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'open', label: 'Open' },
                { id: 'limited', label: 'Limited' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                  filter === tab.id
                    ? 'bg-white text-[#0F2342] shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Search Input */}
        <div className="relative">
          <Search
            className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search shelters by name, area, or facility (e.g. Medical, Water)..."
            className="w-full h-11 pl-10 pr-4 rounded-xl bg-white border border-slate-200 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0F2342]/20 focus:border-[#0F2342]"
          />
        </div>

        {/* Shelter List */}
        {filteredShelters.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center">
            <Home
              className="w-8 h-8 text-slate-300 mx-auto mb-2"
              aria-hidden="true"
            />
            <p className="font-display font-semibold text-slate-800">
              No matching shelters found
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Clear your search filter to view all emergency relief centers.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {filteredShelters.map((shelter) => {
              const occupancyPct = Math.min(
                100,
                Math.round((shelter.occupied / shelter.capacity) * 100)
              );
              const routePreview = computeDijkstraSafeRoute(
                location.coords,
                shelter,
                hazards,
                sectorAnchor
              );
              const isSelected = selectedShelterId === shelter.id;

              const isClosed =
                shelter.isOpen === false || shelter.status === 'closed';

              const statusColor = isClosed
                ? 'text-slate-500'
                : shelter.status === 'open'
                  ? 'text-emerald-700'
                  : shelter.status === 'limited'
                    ? 'text-amber-700'
                    : 'text-red-700';

              const barColor = isClosed
                ? 'bg-slate-400'
                : shelter.status === 'open'
                  ? 'bg-emerald-600'
                  : shelter.status === 'limited'
                    ? 'bg-amber-500'
                    : 'bg-red-600';

              return (
                <article
                  key={shelter.id}
                  className={`bg-white rounded-xl border p-4 shadow-xs flex flex-col justify-between gap-3 ${
                    isSelected
                      ? 'border-[#0B1F3A] ring-1 ring-[#0B1F3A]'
                      : 'border-slate-200'
                  }`}
                >
                  <div className="space-y-2.5">
                    {/* Title & Status Line (Zero-Pill clean typography) */}
                    <div>
                      <div className="flex items-center justify-between gap-2 text-xs mb-1">
                        <span className={`font-bold uppercase ${statusColor}`}>
                          {isClosed
                            ? 'Closed · Not Accepting'
                            : shelter.status === 'open'
                              ? 'Open · Accepting Citizens'
                              : shelter.status === 'limited'
                                ? 'Limited Capacity'
                                : 'At Full Capacity'}
                        </span>
                        <span className="font-mono tabular-nums font-semibold text-[#0B1F3A]">
                          {formatDistance(shelter.distanceMeters)}
                        </span>
                      </div>
                      <h2 className="font-display font-bold text-base text-[#0B1F3A]">
                        {shelter.name}
                      </h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {shelter.address} · {shelter.elevationNote}
                      </p>
                    </div>

                    {/* Capacity Bar */}
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-xs font-mono tabular-nums">
                        <span className="text-slate-600">
                          Occupied: {shelter.occupied} / {shelter.capacity}
                        </span>
                        <span className="font-semibold text-slate-900">
                          {shelter.availableSpots} spots available
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${barColor}`}
                          style={{ width: `${occupancyPct}%` }}
                        />
                      </div>
                    </div>

                    {/* Facilities & Supplies as clean unboxed text */}
                    <p className="text-xs text-slate-600 leading-relaxed">
                      <span className="font-semibold text-slate-800">
                        Facilities:{' '}
                      </span>
                      {shelter.facilities.join(' · ')}
                      {shelter.foodStock ? ` · Food: ${shelter.foodStock}` : ''}
                      {shelter.medicalSupplies
                        ? ` · Medical: ${shelter.medicalSupplies}`
                        : ''}
                    </p>
                  </div>

                  {/* Action Row */}
                  <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                    <a
                      href={`tel:${shelter.contactPhone}`}
                      className="min-h-[40px] px-3 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors font-mono tabular-nums"
                    >
                      <Phone className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{shelter.contactPhone}</span>
                    </a>

                    <button
                      type="button"
                      disabled={isClosed || !routePreview.isReachable}
                      onClick={() => onSelectSafeRoute(shelter.id)}
                      className={`flex-1 min-h-[40px] px-3.5 rounded-lg font-display font-semibold text-xs sm:text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                        isClosed || !routePreview.isReachable
                          ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                          : 'bg-[#0B1F3A] hover:bg-[#132E54] text-white'
                      }`}
                    >
                      {isClosed ? (
                        <span>Shelter Closed</span>
                      ) : routePreview.isReachable ? (
                        <>
                          <Navigation className="w-4 h-4" aria-hidden="true" />
                          <span>
                            Safe Route (~{routePreview.estimatedWalkMinutes}{' '}
                            min)
                          </span>
                        </>
                      ) : (
                        <>
                          <ShieldCheck
                            className="w-4 h-4"
                            aria-hidden="true"
                          />
                          <span>Corridor Blocked</span>
                        </>
                      )}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </main>
  );
}
