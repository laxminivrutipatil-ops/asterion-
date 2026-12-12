import { useEffect, useState } from 'react';
import { Siren, MapPin, Users, X, CheckCircle2 } from 'lucide-react';
import type { CitizenLocationState, SOSUrgency } from '../types/citizen';

interface SOSConfirmationModalProps {
  isOpen: boolean;
  location: CitizenLocationState;
  onConfirm: (data: {
    citizenName?: string;
    urgency: SOSUrgency;
    peopleCount: number;
    note: string;
  }) => void;
  onCancel: () => void;
}

const URGENCY_OPTIONS: Array<{
  id: SOSUrgency;
  label: string;
  detail: string;
}> = [
  {
    id: 'trapped',
    label: 'Trapped / Rising Flood',
    detail: 'Immediate rescue extraction needed',
  },
  {
    id: 'medical',
    label: 'Medical Emergency',
    detail: 'Injury, trauma, or urgent care',
  },
  {
    id: 'fire',
    label: 'Fire / Gas / Collapse',
    detail: 'Structural danger or fire hazard',
  },
  {
    id: 'evacuation',
    label: 'Evacuation Support',
    detail: 'Elderly, disabled, or stranded group',
  },
  {
    id: 'other',
    label: 'Other Critical Help',
    detail: 'General emergency assistance',
  },
];

export function SOSConfirmationModal({
  isOpen,
  location,
  onConfirm,
  onCancel,
}: SOSConfirmationModalProps) {
  const [citizenName, setCitizenName] = useState('');
  const [urgency, setUrgency] = useState<SOSUrgency>('trapped');
  const [peopleCount, setPeopleCount] = useState(1);
  const [note, setNote] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onCancel]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onConfirm({
      citizenName: citizenName.trim() || undefined,
      urgency,
      peopleCount,
      note,
    });
    setCitizenName('');
    setNote('');
    setPeopleCount(1);
  };

  return (
    <div
      className="fixed inset-0 z-[1400] flex items-center justify-center p-4 bg-[#091529]/60 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sos-confirm-title"
    >
      <div className="w-full max-w-md bg-white rounded-xl shadow-2xl border border-slate-300 overflow-hidden">
        {/* Header */}
        <div className="bg-[#0B1F3A] text-white px-5 py-3.5 border-b-2 border-[#B91C1C] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-md bg-[#B91C1C] flex items-center justify-center shrink-0">
              <Siren className="w-4 h-4 text-white" aria-hidden="true" />
            </span>
            <div>
              <h2 id="sos-confirm-title" className="font-display font-bold text-base">
                Confirm Emergency SOS Dispatch
              </h2>
              <p className="text-[11px] text-slate-300">
                Priority Coastal &amp; Civic Rescue Alert
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Cancel SOS request"
            className="w-9 h-9 rounded-lg flex items-center justify-center hover:bg-white/15 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <p className="text-sm text-slate-700 leading-relaxed">
            Confirm your emergency details below to dispatch an SOS alert with
            your coordinates. Cancel if triggered accidentally.
          </p>

          {/* Location Summary */}
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 flex items-start gap-2.5 text-xs">
            <MapPin
              className={`w-4 h-4 shrink-0 mt-0.5 ${
                location.status === 'live'
                  ? 'text-emerald-600'
                  : 'text-amber-600'
              }`}
              aria-hidden="true"
            />
            <div>
              <div className="font-semibold text-[#0F2342]">
                {location.status === 'live'
                  ? 'Live GPS Coordinates Attached'
                  : 'Fallback Sector Coordinates Attached'}
              </div>
              <div className="font-mono text-slate-600 tabular-nums mt-0.5">
                {location.coords.lat.toFixed(5)}, {location.coords.lng.toFixed(5)}
              </div>
            </div>
          </div>

          {/* Citizen Name (optional) */}
          <div>
            <label
              htmlFor="sos-citizen-name"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              Your Name (optional)
            </label>
            <input
              id="sos-citizen-name"
              type="text"
              value={citizenName}
              onChange={(e) => setCitizenName(e.target.value)}
              placeholder="e.g., Ramesh Nair or Household Unit"
              className="w-full h-10 rounded-xl border border-slate-200 px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-red-600/30 focus:border-red-600"
            />
          </div>

          {/* Urgency Selector */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-2">
              Emergency Situation
            </label>
            <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
              {URGENCY_OPTIONS.map((opt) => {
                const selected = urgency === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setUrgency(opt.id)}
                    className={`w-full px-3 py-2 rounded-xl border text-left flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                      selected
                        ? 'border-red-600 bg-red-50 text-red-950'
                        : 'border-slate-200 bg-white text-slate-800 hover:bg-slate-50'
                    }`}
                  >
                    <div>
                      <div className="text-sm font-semibold">{opt.label}</div>
                      <div className="text-xs text-slate-500">{opt.detail}</div>
                    </div>
                    {selected && (
                      <CheckCircle2
                        className="w-4 h-4 text-red-600 shrink-0"
                        aria-hidden="true"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* People Count */}
          <div className="flex items-center justify-between gap-3">
            <label
              htmlFor="sos-people-count"
              className="text-xs font-semibold text-slate-700 flex items-center gap-1.5"
            >
              <Users className="w-4 h-4 text-slate-500" aria-hidden="true" />
              <span>People needing assistance</span>
            </label>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setPeopleCount((c) => Math.max(1, c - 1))}
                className="w-9 h-9 rounded-lg border border-slate-200 bg-slate-50 font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
                aria-label="Decrease people count"
              >
                -
              </button>
              <input
                id="sos-people-count"
                type="number"
                min={1}
                max={99}
                value={peopleCount}
                onChange={(e) =>
                  setPeopleCount(Math.max(1, Number(e.target.value) || 1))
                }
                className="w-14 h-9 text-center font-mono font-bold text-sm border border-slate-200 rounded-lg tabular-nums"
              />
              <button
                type="button"
                onClick={() => setPeopleCount((c) => Math.min(99, c + 1))}
                className="w-9 h-9 rounded-lg border border-slate-200 bg-slate-50 font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
                aria-label="Increase people count"
              >
                +
              </button>
            </div>
          </div>

          {/* Note */}
          <div>
            <label
              htmlFor="sos-note"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              Landmark or condition details (optional)
            </label>
            <textarea
              id="sos-note"
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Floor number, medical need, water level..."
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-red-600/30 focus:border-red-600"
            />
          </div>

          {/* Actions */}
          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <button
              type="button"
              onClick={onCancel}
              className="min-h-[44px] rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-semibold text-sm transition-colors cursor-pointer"
            >
              Cancel &amp; Reset
            </button>
            <button
              type="submit"
              className="min-h-[44px] rounded-xl bg-red-600 hover:bg-red-700 text-white font-display font-bold text-sm shadow-sm transition-colors cursor-pointer"
            >
              Confirm SOS Alert
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
