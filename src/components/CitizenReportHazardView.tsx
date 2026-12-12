import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  MapPin,
  Send,
} from 'lucide-react';
import type {
  CitizenLocationState,
  Coordinates,
  HazardSeverity,
  HazardType,
} from '../types/citizen';

interface CitizenReportHazardViewProps {
  location: CitizenLocationState;
  onSubmitReport: (input: {
    citizenName?: string;
    type: HazardType;
    severity: HazardSeverity;
    title: string;
    description: string;
    coords: Coordinates;
    imageUrl?: string | null;
  }) => void;
  onBackToMap: () => void;
  onViewMyStatus: () => void;
}

const HAZARD_TYPES: Array<{ id: HazardType; label: string }> = [
  { id: 'waterlogging', label: 'Waterlogging / Flooding' },
  { id: 'blocked_road', label: 'Blocked Road' },
  { id: 'fallen_tree', label: 'Fallen Tree' },
  { id: 'power_line', label: 'Downed Power Line' },
  { id: 'structural_collapse', label: 'Structural Collapse' },
  { id: 'landslide', label: 'Landslide / Mudslide' },
];

const SEVERITIES: Array<{
  id: HazardSeverity;
  label: string;
  hint: string;
  activeClass: string;
}> = [
  {
    id: 'low',
    label: 'Low',
    hint: 'Passable with caution',
    activeClass: 'border-amber-400 bg-amber-50 text-amber-900',
  },
  {
    id: 'medium',
    label: 'Medium',
    hint: 'Partial obstruction',
    activeClass: 'border-amber-600 bg-amber-100 text-amber-950',
  },
  {
    id: 'high',
    label: 'High',
    hint: 'Dangerous — detour advised',
    activeClass: 'border-red-500 bg-red-50 text-red-900',
  },
  {
    id: 'critical',
    label: 'Critical',
    hint: 'Road completely blocked',
    activeClass: 'border-red-700 bg-red-600 text-white',
  },
];

export function CitizenReportHazardView({
  location,
  onSubmitReport,
  onBackToMap,
  onViewMyStatus,
}: CitizenReportHazardViewProps) {
  const [citizenName, setCitizenName] = useState('');
  const [type, setType] = useState<HazardType>('waterlogging');
  const [severity, setSeverity] = useState<HazardSeverity>('high');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [pinCoords, setPinCoords] = useState<Coordinates>(location.coords);
  const [hasCustomPin, setHasCustomPin] = useState(false);
  const [submittedSuccess, setSubmittedSuccess] = useState(false);

  const pickerMapRef = useRef<HTMLDivElement | null>(null);
  const leafletMapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);

  useEffect(() => {
    if (!hasCustomPin) {
      setPinCoords(location.coords);
    }
  }, [location.coords, hasCustomPin]);

  useEffect(() => {
    if (!pickerMapRef.current || leafletMapRef.current) return;

    const map = L.map(pickerMapRef.current, {
      center: [pinCoords.lat, pinCoords.lng],
      zoom: 16,
      zoomControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap',
    }).addTo(map);

    const pinIcon = L.divIcon({
      className: 'jeevsetu-picker-pin',
      html: `<div style="width:28px;height:28px;border-radius:9999px;background:#D97706;border:3px solid #FFFFFF;box-shadow:0 3px 10px rgba(0,0,0,0.35);display:flex;align-items:center;justify-content:center;color:#FFFFFF;">
               <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M12 9v4"/><path d="M12 17h.01"/></svg>
             </div>`,
      iconSize: [28, 28],
      iconAnchor: [14, 14],
    });

    const marker = L.marker([pinCoords.lat, pinCoords.lng], {
      icon: pinIcon,
      draggable: true,
    }).addTo(map);

    marker.on('dragend', () => {
      const pos = marker.getLatLng();
      setHasCustomPin(true);
      setPinCoords({ lat: pos.lat, lng: pos.lng });
    });

    map.on('click', (ev: L.LeafletMouseEvent) => {
      marker.setLatLng(ev.latlng);
      setHasCustomPin(true);
      setPinCoords({ lat: ev.latlng.lat, lng: ev.latlng.lng });
    });

    leafletMapRef.current = map;
    markerRef.current = marker;

    const observer = new ResizeObserver(() => {
      map.invalidateSize({ animate: false });
    });
    observer.observe(pickerMapRef.current);

    return () => {
      observer.disconnect();
      map.remove();
      leafletMapRef.current = null;
      markerRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (markerRef.current && leafletMapRef.current && !hasCustomPin) {
      markerRef.current.setLatLng([pinCoords.lat, pinCoords.lng]);
      leafletMapRef.current.setView([pinCoords.lat, pinCoords.lng]);
    }
  }, [pinCoords, hasCustomPin]);

  const handleUseCurrentGps = () => {
    setHasCustomPin(false);
    setPinCoords(location.coords);
    if (markerRef.current && leafletMapRef.current) {
      markerRef.current.setLatLng([location.coords.lat, location.coords.lng]);
      leafletMapRef.current.setView(
        [location.coords.lat, location.coords.lng],
        16,
        { animate: true }
      );
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const defaultLabel =
      HAZARD_TYPES.find((t) => t.id === type)?.label ?? 'Road Hazard';
    onSubmitReport({
      citizenName: citizenName.trim() || undefined,
      type,
      severity,
      title: title.trim() || defaultLabel,
      description:
        description.trim() ||
        `${defaultLabel} reported by citizen. Exercise caution in this corridor.`,
      coords: pinCoords,
      imageUrl,
    });
    setTitle('');
    setDescription('');
    setImageUrl(null);
    setSubmittedSuccess(true);
  };

  return (
    <main className="flex-1 overflow-y-auto bg-[#F5F7FA] px-3 sm:px-6 py-4 sm:py-6">
      <div className="max-w-3xl mx-auto space-y-4">
        {/* Header Bar */}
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
              Report Road or Area Hazard
            </h1>
            <p className="text-xs text-slate-500">
              Reports immediately update the crisis map and hazard-aware safe
              routing.
            </p>
          </div>
        </div>

        {submittedSuccess && (
          <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <CheckCircle2
                className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <div>
                <p className="font-display font-bold text-sm text-emerald-950">
                  Hazard Report Submitted
                </p>
                <p className="text-xs text-emerald-800 mt-0.5">
                  Added to the crisis map and factored into Dijkstra safe route
                  calculations.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onViewMyStatus}
                className="px-3 py-2 rounded-xl bg-white border border-emerald-300 text-emerald-900 text-xs font-semibold hover:bg-emerald-100 cursor-pointer"
              >
                My Status
              </button>
              <button
                type="button"
                onClick={onBackToMap}
                className="px-3 py-2 rounded-xl bg-[#0F2342] text-white text-xs font-semibold hover:bg-[#16325C] cursor-pointer"
              >
                View on Map
              </button>
            </div>
          </div>
        )}

        <form
          onSubmit={handleSubmit}
          className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 shadow-xs space-y-5"
        >
          {/* Hazard Type */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-2">
              Hazard Category
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {HAZARD_TYPES.map((item) => {
                const selected = type === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setType(item.id)}
                    className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs sm:text-sm font-semibold text-left transition-colors cursor-pointer ${
                      selected
                        ? 'border-[#0F2342] bg-[#0F2342] text-white'
                        : 'border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Severity */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-2">
              Severity Level
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {SEVERITIES.map((sev) => {
                const selected = severity === sev.id;
                return (
                  <button
                    key={sev.id}
                    type="button"
                    onClick={() => setSeverity(sev.id)}
                    className={`p-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                      selected
                        ? sev.activeClass
                        : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-800'
                    }`}
                  >
                    <div className="font-display font-bold text-xs sm:text-sm">
                      {sev.label}
                    </div>
                    <div
                      className={`text-[11px] mt-0.5 ${
                        selected && sev.id === 'critical'
                          ? 'text-red-100'
                          : 'text-slate-500'
                      }`}
                    >
                      {sev.hint}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Title, Reporter & Description */}
          <div className="grid grid-cols-1 gap-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="hazard-title"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Short Location / Hazard Title
                </label>
                <input
                  id="hazard-title"
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Knee-deep waterlogging near Main Junction"
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0F2342]/20 focus:border-[#0F2342]"
                />
              </div>

              <div>
                <label
                  htmlFor="hazard-citizen-name"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Your Name (optional)
                </label>
                <input
                  id="hazard-citizen-name"
                  type="text"
                  value={citizenName}
                  onChange={(e) => setCitizenName(e.target.value)}
                  placeholder="Anonymous Citizen"
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0F2342]/20 focus:border-[#0F2342]"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="hazard-desc"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Details for Rescue Teams &amp; Citizens
              </label>
              <textarea
                id="hazard-desc"
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe road passability, depth of water, fallen cables, or alternative lanes..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0F2342]/20 focus:border-[#0F2342]"
              />
            </div>

            <div>
              <label
                htmlFor="hazard-photo"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Hazard Photo Evidence (optional, PNG/JPG)
              </label>
              <input
                id="hazard-photo"
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) {
                    setImageUrl(null);
                    return;
                  }
                  if (file.size > 1_200_000) return;
                  const reader = new FileReader();
                  reader.onload = () => {
                    if (typeof reader.result === 'string') {
                      setImageUrl(reader.result);
                    }
                  };
                  reader.readAsDataURL(file);
                }}
                className="block w-full text-xs text-slate-600 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border file:border-slate-300 file:text-xs file:font-semibold file:bg-slate-50 file:text-slate-800 hover:file:bg-slate-100"
              />
            </div>
          </div>

          {/* Interactive Location Picker */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                <MapPin className="w-4 h-4 text-amber-600" aria-hidden="true" />
                <span>
                  Hazard Pin (tap map or drag marker to adjust)
                </span>
              </label>
              <button
                type="button"
                onClick={handleUseCurrentGps}
                className="text-xs font-semibold text-[#0F2342] hover:underline cursor-pointer"
              >
                Snap to my current position
              </button>
            </div>

            <div
              ref={pickerMapRef}
              className="w-full h-52 rounded-xl border border-slate-200 overflow-hidden bg-slate-100"
            />

            <p className="text-xs font-mono text-slate-500 tabular-nums">
              Selected coordinates: {pinCoords.lat.toFixed(5)},{' '}
              {pinCoords.lng.toFixed(5)}
            </p>
          </div>

          {/* Submit */}
          <div className="pt-2 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onBackToMap}
              className="min-h-[44px] px-4 rounded-xl border border-slate-300 text-slate-700 text-sm font-semibold hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-[44px] px-5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-display font-bold text-sm inline-flex items-center gap-2 shadow-sm transition-colors cursor-pointer"
            >
              <AlertTriangle className="w-4 h-4" aria-hidden="true" />
              <span>Submit Hazard Report</span>
              <Send className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </form>
      </div>
    </main>
  );
}
