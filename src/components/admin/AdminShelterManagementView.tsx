import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import {
  Building2,
  Edit3,
  Eye,
  Plus,
  Power,
  X,
} from 'lucide-react';
import type { AdminDashboardState } from '../../types/admin';
import type {
  FoodStockLevel,
  MedicalSupplyStatus,
  Shelter,
} from '../../types/citizen';
import type { MapFocusTarget } from './AdminCrisisMapView';

interface AdminShelterManagementViewProps {
  dashboard: AdminDashboardState;
  onCreateShelter: (payload: {
    name: string;
    address: string;
    lat: number;
    lng: number;
    capacity: number;
    occupied: number;
    foodStock: FoodStockLevel;
    medicalSupplies: MedicalSupplyStatus;
    isOpen: boolean;
    facilities: string[];
    contactPhone: string;
    elevationNote: string;
  }) => Promise<void>;
  onUpdateShelter: (
    id: string,
    payload: Partial<{
      name: string;
      address: string;
      lat: number;
      lng: number;
      capacity: number;
      occupied: number;
      foodStock: FoodStockLevel;
      medicalSupplies: MedicalSupplyStatus;
      isOpen: boolean;
      facilities: string[];
      contactPhone: string;
      elevationNote: string;
    }>
  ) => Promise<void>;
  onViewOnMap: (target: MapFocusTarget) => void;
}

function formatTime(iso?: string): string {
  if (!iso) return 'Just now';
  try {
    return new Date(iso).toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export function AdminShelterManagementView({
  dashboard,
  onCreateShelter,
  onUpdateShelter,
  onViewOnMap,
}: AdminShelterManagementViewProps) {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markersRef = useRef<L.LayerGroup | null>(null);

  const [showModal, setShowModal] = useState(false);
  const [editingShelter, setEditingShelter] = useState<Shelter | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [lat, setLat] = useState(String(dashboard.sectorCenter.lat));
  const [lng, setLng] = useState(String(dashboard.sectorCenter.lng));
  const [capacity, setCapacity] = useState('250');
  const [occupied, setOccupied] = useState('0');
  const [foodStock, setFoodStock] = useState<FoodStockLevel>('adequate');
  const [medicalSupplies, setMedicalSupplies] =
    useState<MedicalSupplyStatus>('available');
  const [isOpen, setIsOpen] = useState(true);
  const [contactPhone, setContactPhone] = useState('1077');
  const [elevationNote, setElevationNote] = useState('Verified safe elevation');
  const [facilitiesText, setFacilitiesText] = useState(
    'Drinking Water, First Aid, Backup Power'
  );

  // Initialize shelter overview map
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;
    const map = L.map(mapContainerRef.current, {
      center: [dashboard.sectorCenter.lat, dashboard.sectorCenter.lng],
      zoom: 14,
    });
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap',
    }).addTo(map);
    markersRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    const observer = new ResizeObserver(() => {
      map.invalidateSize({ animate: false });
    });
    observer.observe(mapContainerRef.current);

    return () => {
      observer.disconnect();
      map.remove();
      mapRef.current = null;
      markersRef.current = null;
    };
  }, []);

  useEffect(() => {
    const group = markersRef.current;
    if (!group) return;
    group.clearLayers();
    for (const s of dashboard.shelters) {
      const openFlag = s.isOpen !== false && s.status !== 'closed';
      const color = !openFlag
        ? '#64748B'
        : s.status === 'open'
          ? '#15803D'
          : s.status === 'limited'
            ? '#D97706'
            : '#991B1B';
      const icon = L.divIcon({
        className: 'admin-shelter-table-pin',
        html: `<div style="width:28px;height:28px;border-radius:8px;background:${color};border:2px solid #FFF;box-shadow:0 2px 6px rgba(0,0,0,0.28);display:flex;align-items:center;justify-content:center;color:#FFF;">
                 <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>
               </div>`,
        iconSize: [28, 28],
        iconAnchor: [14, 14],
      });
      L.marker([s.lat, s.lng], { icon })
        .bindPopup(
          `<div style="min-width:185px;">
             <div style="font-weight:700;color:#0B1F3A;">${s.name}</div>
             <div style="font-size:12px;margin-top:2px;">Beds: <strong>${s.occupied}/${s.capacity}</strong> (${openFlag ? `${Math.max(0, s.capacity - s.occupied)} free` : 'Closed'})</div>
             <div style="font-size:11px;color:#475569;margin-top:2px;">Food: ${s.foodStock ?? 'adequate'} · Medical: ${s.medicalSupplies ?? 'available'}</div>
           </div>`
        )
        .addTo(group);
    }
  }, [dashboard.shelters]);

  const openCreateModal = () => {
    setEditingShelter(null);
    setName('');
    setAddress('');
    setLat(dashboard.sectorCenter.lat.toFixed(5));
    setLng(dashboard.sectorCenter.lng.toFixed(5));
    setCapacity('250');
    setOccupied('0');
    setFoodStock('adequate');
    setMedicalSupplies('available');
    setIsOpen(true);
    setContactPhone('1077');
    setElevationNote('Verified safe elevation');
    setFacilitiesText('Drinking Water, First Aid, Backup Power');
    setFormError(null);
    setShowModal(true);
  };

  const openEditModal = (s: Shelter) => {
    setEditingShelter(s);
    setName(s.name);
    setAddress(s.address);
    setLat(s.lat.toFixed(5));
    setLng(s.lng.toFixed(5));
    setCapacity(String(s.capacity));
    setOccupied(String(s.occupied));
    setFoodStock(s.foodStock ?? 'adequate');
    setMedicalSupplies(s.medicalSupplies ?? 'available');
    setIsOpen(s.isOpen !== false && s.status !== 'closed');
    setContactPhone(s.contactPhone);
    setElevationNote(s.elevationNote);
    setFacilitiesText(s.facilities.join(', '));
    setFormError(null);
    setShowModal(true);
  };

  const handleSaveModal = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const parsedCap = Number(capacity);
    const parsedOcc = Number(occupied);
    const parsedLat = Number(lat);
    const parsedLng = Number(lng);

    if (!name.trim()) {
      setFormError('Shelter name is required.');
      return;
    }
    if (!Number.isFinite(parsedLat) || !Number.isFinite(parsedLng)) {
      setFormError('Please provide valid numeric latitude and longitude.');
      return;
    }
    if (!Number.isInteger(parsedCap) || parsedCap < 1) {
      setFormError('Total bed capacity must be an integer of at least 1.');
      return;
    }
    if (!Number.isInteger(parsedOcc) || parsedOcc < 0) {
      setFormError('Occupied beds cannot be negative.');
      return;
    }
    if (parsedOcc > parsedCap) {
      setFormError('Occupied beds cannot exceed total bed capacity.');
      return;
    }

    const facilities = facilitiesText
      .split(',')
      .map((f) => f.trim())
      .filter(Boolean);

    setSaving(true);
    try {
      const payload = {
        name: name.trim(),
        address: address.trim() || 'Emergency Relief Sector',
        lat: parsedLat,
        lng: parsedLng,
        capacity: parsedCap,
        occupied: parsedOcc,
        foodStock,
        medicalSupplies,
        isOpen,
        facilities: facilities.length ? facilities : ['Drinking Water'],
        contactPhone: contactPhone.trim() || '1077',
        elevationNote: elevationNote.trim() || 'Verified safe elevation',
      };

      if (editingShelter) {
        await onUpdateShelter(editingShelter.id, payload);
      } else {
        await onCreateShelter(payload);
      }
      setShowModal(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save shelter.');
    } finally {
      setSaving(false);
    }
  };

  const adjustOccupancy = async (shelter: Shelter, delta: number) => {
    const next = shelter.occupied + delta;
    if (next < 0 || next > shelter.capacity) return;
    await onUpdateShelter(shelter.id, { occupied: next });
  };

  return (
    <div className="space-y-4">
      {/* Top Action Bar */}
      <div className="bg-white rounded-lg border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display font-bold text-sm text-[#0B1F3A]">
            Relief Shelter Network ({dashboard.shelters.length})
          </h2>
          <p className="text-xs text-slate-500">
            Changes update bed capacity, supplies, and open/closed status on the
            Citizen Portal immediately.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="min-h-[38px] px-3.5 rounded-md bg-[#0B1F3A] hover:bg-[#132E54] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          <span>Add New Shelter</span>
        </button>
      </div>

      {/* Shelter Table */}
      <div className="bg-white rounded-lg border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                <th className="py-3 px-4">Shelter &amp; Location</th>
                <th className="py-3 px-3">Total Beds</th>
                <th className="py-3 px-3">Occupied</th>
                <th className="py-3 px-3">Available</th>
                <th className="py-3 px-3">Food Stock</th>
                <th className="py-3 px-3">Medical Supplies</th>
                <th className="py-3 px-3">Status</th>
                <th className="py-3 px-3">Last Updated</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {dashboard.shelters.map((s) => {
                const openFlag = s.isOpen !== false && s.status !== 'closed';
                const availableBeds = openFlag
                  ? Math.max(0, s.capacity - s.occupied)
                  : 0;
                return (
                  <tr key={s.id} className="hover:bg-slate-50/70 align-middle">
                    <td className="py-3 px-4">
                      <div className="font-semibold text-[#0B1F3A] flex items-center gap-1.5">
                        <Building2
                          className="w-3.5 h-3.5 text-slate-400 shrink-0"
                          aria-hidden="true"
                        />
                        <span>{s.name}</span>
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        {s.address} ·{' '}
                        <span className="font-mono tabular-nums">
                          {s.lat.toFixed(4)}, {s.lng.toFixed(4)}
                        </span>
                      </div>
                    </td>

                    <td className="py-3 px-3 font-mono font-semibold text-[#0B1F3A] tabular-nums">
                      {s.capacity}
                    </td>

                    <td className="py-3 px-3">
                      <div className="inline-flex items-center gap-1.5 font-mono tabular-nums">
                        <button
                          type="button"
                          disabled={s.occupied <= 0}
                          onClick={() => adjustOccupancy(s, -5)}
                          className="w-6 h-6 rounded border border-slate-200 hover:bg-slate-100 disabled:opacity-40 text-slate-700 font-bold cursor-pointer"
                          title="Decrease occupied by 5"
                        >
                          -
                        </button>
                        <span className="w-9 text-center font-semibold">
                          {s.occupied}
                        </span>
                        <button
                          type="button"
                          disabled={s.occupied >= s.capacity}
                          onClick={() => adjustOccupancy(s, 5)}
                          className="w-6 h-6 rounded border border-slate-200 hover:bg-slate-100 disabled:opacity-40 text-slate-700 font-bold cursor-pointer"
                          title="Increase occupied by 5"
                        >
                          +
                        </button>
                      </div>
                    </td>

                    <td className="py-3 px-3 font-mono font-bold tabular-nums">
                      <span
                        className={
                          !openFlag
                            ? 'text-slate-400'
                            : availableBeds === 0
                              ? 'text-[#B91C1C]'
                              : 'text-[#15803D]'
                        }
                      >
                        {availableBeds}
                      </span>
                    </td>

                    <td className="py-3 px-3">
                      <select
                        aria-label={`Food stock for ${s.name}`}
                        value={s.foodStock ?? 'adequate'}
                        onChange={(e) =>
                          onUpdateShelter(s.id, {
                            foodStock: e.target.value as FoodStockLevel,
                          })
                        }
                        className="h-8 px-2 rounded border border-slate-200 bg-white text-xs font-medium capitalize text-slate-800"
                      >
                        <option value="adequate">Adequate</option>
                        <option value="low">Low</option>
                        <option value="critical">Critical</option>
                      </select>
                    </td>

                    <td className="py-3 px-3">
                      <select
                        aria-label={`Medical supplies for ${s.name}`}
                        value={s.medicalSupplies ?? 'available'}
                        onChange={(e) =>
                          onUpdateShelter(s.id, {
                            medicalSupplies: e.target
                              .value as MedicalSupplyStatus,
                          })
                        }
                        className="h-8 px-2 rounded border border-slate-200 bg-white text-xs font-medium capitalize text-slate-800"
                      >
                        <option value="available">Available</option>
                        <option value="limited">Limited</option>
                        <option value="unavailable">Unavailable</option>
                      </select>
                    </td>

                    <td className="py-3 px-3">
                      <span
                        className={`font-bold uppercase ${
                          !openFlag
                            ? 'text-slate-500'
                            : s.status === 'open'
                              ? 'text-[#15803D]'
                              : s.status === 'limited'
                                ? 'text-[#B45309]'
                                : 'text-[#B91C1C]'
                        }`}
                      >
                        {openFlag ? `Open (${s.status})` : 'Closed'}
                      </span>
                    </td>

                    <td className="py-3 px-3 font-mono text-[11px] text-slate-500 tabular-nums whitespace-nowrap">
                      {formatTime(s.updatedAt)}
                    </td>

                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditModal(s)}
                          className="h-8 px-2.5 rounded border border-slate-200 hover:bg-slate-100 text-slate-700 font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Edit3 className="w-3 h-3" aria-hidden="true" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateShelter(s.id, { isOpen: !openFlag })
                          }
                          className={`h-8 px-2.5 rounded border font-semibold inline-flex items-center gap-1 cursor-pointer ${
                            openFlag
                              ? 'border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900'
                              : 'border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-900'
                          }`}
                        >
                          <Power className="w-3 h-3" aria-hidden="true" />
                          <span>{openFlag ? 'Close' : 'Open'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onViewOnMap({
                              lat: s.lat,
                              lng: s.lng,
                              label: s.name,
                            })
                          }
                          className="h-8 px-2.5 rounded border border-slate-200 hover:bg-slate-100 text-[#0B1F3A] font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Eye className="w-3 h-3" aria-hidden="true" />
                          <span>Map</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Shelter Locations Map */}
      <div className="bg-white rounded-lg border border-slate-200 overflow-hidden">
        <div className="px-4 py-2.5 border-b border-slate-200 flex items-center justify-between text-xs">
          <span className="font-display font-bold text-[#0B1F3A]">
            Shelter Distribution Map
          </span>
          <span className="text-slate-500">
            Green = Open · Amber = Limited · Grey = Closed
          </span>
        </div>
        <div ref={mapContainerRef} className="w-full h-72 bg-slate-100" />
      </div>

      {/* Add / Edit Shelter Modal */}
      {showModal && (
        <div
          className="fixed inset-0 z-[1200] bg-[#0B1F3A]/55 backdrop-blur-[1px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white rounded-xl border border-slate-200 shadow-2xl max-w-lg w-full overflow-hidden">
            <div className="px-5 py-3.5 bg-[#0B1F3A] text-white flex items-center justify-between">
              <h3 className="font-display font-bold text-sm">
                {editingShelter ? `Edit Shelter · ${editingShelter.id}` : 'Add New Relief Shelter'}
              </h3>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="text-slate-300 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleSaveModal} className="p-5 space-y-3.5 text-xs">
              {formError && (
                <div className="rounded-md bg-red-50 border border-red-200 px-3 py-2 text-red-900">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">
                    Shelter Name
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full h-9 px-3 rounded-md border border-slate-300"
                    placeholder="e.g., Harbor Relief Center"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">
                    Address / Sector Location
                  </label>
                  <input
                    type="text"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    className="w-full h-9 px-3 rounded-md border border-slate-300"
                    placeholder="Street or landmark"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Latitude
                  </label>
                  <input
                    type="number"
                    step="0.00001"
                    required
                    value={lat}
                    onChange={(e) => setLat(e.target.value)}
                    className="w-full h-9 px-3 rounded-md border border-slate-300 font-mono"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Longitude
                  </label>
                  <input
                    type="number"
                    step="0.00001"
                    required
                    value={lng}
                    onChange={(e) => setLng(e.target.value)}
                    className="w-full h-9 px-3 rounded-md border border-slate-300 font-mono"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Total Bed Capacity
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={capacity}
                    onChange={(e) => setCapacity(e.target.value)}
                    className="w-full h-9 px-3 rounded-md border border-slate-300 font-mono"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Occupied Beds (0 to {capacity || 0})
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={Number(capacity) || 0}
                    required
                    value={occupied}
                    onChange={(e) => setOccupied(e.target.value)}
                    className="w-full h-9 px-3 rounded-md border border-slate-300 font-mono"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Food Stock
                  </label>
                  <select
                    value={foodStock}
                    onChange={(e) =>
                      setFoodStock(e.target.value as FoodStockLevel)
                    }
                    className="w-full h-9 px-2.5 rounded-md border border-slate-300 bg-white"
                  >
                    <option value="adequate">Adequate</option>
                    <option value="low">Low</option>
                    <option value="critical">Critical</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Medical Supplies
                  </label>
                  <select
                    value={medicalSupplies}
                    onChange={(e) =>
                      setMedicalSupplies(e.target.value as MedicalSupplyStatus)
                    }
                    className="w-full h-9 px-2.5 rounded-md border border-slate-300 bg-white"
                  >
                    <option value="available">Available</option>
                    <option value="limited">Limited</option>
                    <option value="unavailable">Unavailable</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Contact Phone
                  </label>
                  <input
                    type="text"
                    value={contactPhone}
                    onChange={(e) => setContactPhone(e.target.value)}
                    className="w-full h-9 px-3 rounded-md border border-slate-300 font-mono"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Operational Status
                  </label>
                  <select
                    value={isOpen ? 'open' : 'closed'}
                    onChange={(e) => setIsOpen(e.target.value === 'open')}
                    className="w-full h-9 px-2.5 rounded-md border border-slate-300 bg-white"
                  >
                    <option value="open">Open &amp; Accepting</option>
                    <option value="closed">Closed</option>
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">
                    Facilities (comma separated)
                  </label>
                  <input
                    type="text"
                    value={facilitiesText}
                    onChange={(e) => setFacilitiesText(e.target.value)}
                    className="w-full h-9 px-3 rounded-md border border-slate-300"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="h-9 px-4 rounded-md border border-slate-300 text-slate-700 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="h-9 px-4 rounded-md bg-[#0B1F3A] hover:bg-[#132E54] text-white font-semibold cursor-pointer disabled:opacity-60"
                >
                  {saving ? 'Saving...' : 'Save Shelter'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
