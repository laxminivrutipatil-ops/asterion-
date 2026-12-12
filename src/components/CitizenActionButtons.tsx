import { Home, AlertTriangle } from 'lucide-react';

interface CitizenActionButtonsProps {
  onFindShelter: () => void;
  onReportHazard: () => void;
}

export function CitizenActionButtons({
  onFindShelter,
  onReportHazard,
}: CitizenActionButtonsProps) {
  return (
    <section
      aria-label="Primary citizen emergency actions"
      className="bg-white border-b border-slate-300/80 px-3 sm:px-5 py-2 shrink-0"
    >
      <div className="max-w-7xl mx-auto grid grid-cols-2 gap-2.5 sm:gap-3">
        {/* 1. FIND SHELTER */}
        <button
          type="button"
          onClick={onFindShelter}
          className="min-h-[46px] px-3 sm:px-4 py-2 rounded-lg bg-[#0B1F3A] hover:bg-[#132E54] active:scale-[0.99] text-white border border-[#0B1F3A] flex items-center justify-center gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B1F3A] focus-visible:ring-offset-1 cursor-pointer"
        >
          <Home className="w-4 h-4 text-teal-300 shrink-0" aria-hidden="true" />
          <span className="font-display font-semibold text-xs sm:text-sm tracking-wide uppercase whitespace-nowrap">
            Find Shelter
          </span>
        </button>

        {/* 2. REPORT HAZARD */}
        <button
          type="button"
          onClick={onReportHazard}
          className="min-h-[46px] px-3 sm:px-4 py-2 rounded-lg bg-slate-50 hover:bg-amber-50/80 active:scale-[0.99] text-[#0B1F3A] border border-slate-300 hover:border-amber-500 flex items-center justify-center gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B45309] focus-visible:ring-offset-1 cursor-pointer"
        >
          <AlertTriangle
            className="w-4 h-4 text-[#B45309] shrink-0"
            aria-hidden="true"
          />
          <span className="font-display font-semibold text-xs sm:text-sm tracking-wide uppercase whitespace-nowrap">
            Report Hazard
          </span>
        </button>
      </div>
    </section>
  );
}
