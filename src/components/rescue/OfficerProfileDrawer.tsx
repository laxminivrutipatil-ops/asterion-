import React, { useEffect, useState } from 'react';
import {
  Award,
  Building2,
  Clock,
  Edit3,
  ExternalLink,
  KeyRound,
  LogOut,
  MapPin,
  Phone,
  Radio,
  Shield,
  Truck,
  X,
} from 'lucide-react';
import type { RescueOfficerPublic } from '../../types/admin';
import type {
  CitizenAssignment,
  OfficerLocationState,
  RescueUiAvailability,
} from '../../types/rescue';
import { formatClockTime } from '../../utils/time';

interface OfficerProfileDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  currentOfficer: RescueOfficerPublic;
  onUpdateOfficerProfile: (updates: {
    phone: string;
    radioChannel: string;
    vehicleType: string;
  }) => Promise<void>;
  availability: RescueUiAvailability;
  onChangeAvailability: (status: RescueUiAvailability) => void;
  location: OfficerLocationState;
  onOpenLocationModal: () => void;
  onOpenChangePassword: () => void;
  onReturnToCitizen: () => void;
  onLogout: () => void;
  officerAssignments: CitizenAssignment[];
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

export const OfficerProfileDrawer: React.FC<OfficerProfileDrawerProps> = ({
  isOpen,
  onClose,
  currentOfficer,
  onUpdateOfficerProfile,
  availability,
  onChangeAvailability,
  location,
  onOpenLocationModal,
  onOpenChangePassword,
  onReturnToCitizen,
  onLogout,
  officerAssignments,
}) => {
  const [isEditing, setIsEditing] = useState(false);
  const [phoneInput, setPhoneInput] = useState(currentOfficer.phone || '1077');
  const [radioInput, setRadioInput] = useState(
    currentOfficer.radioChannel || 'TAC-1 VHF'
  );
  const [vehicleInput, setVehicleInput] = useState(
    currentOfficer.vehicleType || 'Rescue 4x4 Vehicle'
  );
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setPhoneInput(currentOfficer.phone || '1077');
    setRadioInput(currentOfficer.radioChannel || 'TAC-1 VHF');
    setVehicleInput(currentOfficer.vehicleType || 'Rescue 4x4 Vehicle');
    setIsEditing(false);
  }, [currentOfficer, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const activeCount = officerAssignments.filter(
    (a) =>
      a.status === 'Pending' ||
      a.status === 'Assigned' ||
      a.status === 'Accepted' ||
      a.status === 'Rescue In Progress'
  ).length;
  const rescuedCount = officerAssignments.filter(
    (a) => a.status === 'Rescued'
  ).length;
  const totalCitizensCount = officerAssignments.reduce(
    (sum, a) => sum + a.peopleCount,
    0
  );

  const availabilityDotClass =
    availability === 'Available'
      ? 'bg-emerald-400'
      : availability === 'Busy'
        ? 'bg-amber-400'
        : 'bg-slate-400';

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onUpdateOfficerProfile({
        phone: phoneInput.trim() || currentOfficer.phone || '1077',
        radioChannel:
          radioInput.trim() || currentOfficer.radioChannel || 'TAC-1 VHF',
        vehicleType:
          vehicleInput.trim() ||
          currentOfficer.vehicleType ||
          'Rescue 4x4 Vehicle',
      });
      setIsEditing(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[1000] flex justify-end bg-slate-900/50 backdrop-blur-[1px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="officer-profile-title"
        data-testid="officer-profile-drawer"
        className="w-full max-w-md bg-white h-full shadow-2xl border-l border-slate-200 flex flex-col overflow-hidden"
      >
        {/* Dark Navy Officer Identity Header */}
        <div className="bg-[#0B1F3A] text-white px-5 py-5 shrink-0">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="relative shrink-0">
                <div className="w-13 h-13 rounded-full bg-teal-500/20 border-2 border-teal-400/60 flex items-center justify-center text-base font-extrabold tracking-tight text-white">
                  {getInitials(currentOfficer.name)}
                </div>
                <span
                  aria-label={`Status: ${availability}`}
                  className={`absolute bottom-0 right-0 w-3.5 h-3.5 rounded-full border-2 border-[#0B1F3A] ${availabilityDotClass}`}
                />
              </div>
              <div className="min-w-0">
                <div className="text-[11px] font-semibold text-teal-300 uppercase tracking-wider">
                  {currentOfficer.rank || 'Field Rescue Officer'}
                </div>
                <h2
                  id="officer-profile-title"
                  className="text-lg font-extrabold tracking-tight truncate font-display"
                >
                  {currentOfficer.name}
                </h2>
                <div className="text-xs text-slate-300 font-mono-tabular mt-0.5 truncate">
                  {currentOfficer.badgeNumber || currentOfficer.id} ·{' '}
                  {currentOfficer.unit || 'Rescue Unit'}
                </div>
                <div className="text-[11px] text-slate-400 font-mono truncate">
                  {currentOfficer.email}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close officer profile"
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors shrink-0 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Shift Workload KPI Strip */}
          <div className="grid grid-cols-3 gap-2 mt-4 pt-4 border-t border-white/10 text-center">
            <div className="bg-white/5 rounded-lg py-2 px-2">
              <div className="text-base font-extrabold font-mono-tabular text-white">
                {activeCount}
              </div>
              <div className="text-[11px] text-slate-300">Active Queue</div>
            </div>
            <div className="bg-white/5 rounded-lg py-2 px-2">
              <div className="text-base font-extrabold font-mono-tabular text-emerald-400">
                {rescuedCount}
              </div>
              <div className="text-[11px] text-slate-300">Rescued</div>
            </div>
            <div className="bg-white/5 rounded-lg py-2 px-2">
              <div className="text-base font-extrabold font-mono-tabular text-teal-300">
                {totalCitizensCount}
              </div>
              <div className="text-[11px] text-slate-300">Citizens</div>
            </div>
          </div>
        </div>

        {/* Scrollable Profile Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5 text-xs">
          {/* Duty Availability Control */}
          <section aria-label="Duty availability">
            <div className="flex items-center justify-between mb-2">
              <h3 className="font-bold text-[#0B1F3A] uppercase tracking-wide text-[11px]">
                Duty Availability
              </h3>
              <span className="text-[11px] text-slate-500">
                Synced with Control Room
              </span>
            </div>
            <div
              className="grid grid-cols-3 gap-1.5 p-1 bg-slate-100 rounded-xl border border-slate-200"
              role="group"
              aria-label="Profile availability status"
            >
              {AVAILABILITY_OPTIONS.map((option) => {
                const active = availability === option;
                const activeCls =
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
                    aria-pressed={active}
                    className={`py-2 px-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                      active ? activeCls : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {option}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Officer Field Details & Editable Unit Info */}
          <section aria-label="Officer details">
            <div className="flex items-center justify-between mb-2.5">
              <h3 className="font-bold text-[#0B1F3A] uppercase tracking-wide text-[11px]">
                Responder Details &amp; Equipment
              </h3>
              {!isEditing && (
                <button
                  type="button"
                  onClick={() => setIsEditing(true)}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 hover:text-blue-800 cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  Edit Contact / Unit
                </button>
              )}
            </div>

            {isEditing ? (
              <form
                onSubmit={handleSaveProfile}
                className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-3"
              >
                <div>
                  <label
                    htmlFor="profile-vehicle"
                    className="block text-[11px] font-semibold text-slate-700 mb-1"
                  >
                    Assigned Rescue Vehicle
                  </label>
                  <input
                    id="profile-vehicle"
                    type="text"
                    value={vehicleInput}
                    onChange={(e) => setVehicleInput(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                  />
                </div>
                <div>
                  <label
                    htmlFor="profile-radio"
                    className="block text-[11px] font-semibold text-slate-700 mb-1"
                  >
                    Tactical Radio Channel
                  </label>
                  <input
                    id="profile-radio"
                    type="text"
                    value={radioInput}
                    onChange={(e) => setRadioInput(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                  />
                </div>
                <div>
                  <label
                    htmlFor="profile-phone"
                    className="block text-[11px] font-semibold text-slate-700 mb-1"
                  >
                    Direct Dispatch Line
                  </label>
                  <input
                    id="profile-phone"
                    type="text"
                    value={phoneInput}
                    onChange={(e) => setPhoneInput(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                  />
                </div>
                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setIsEditing(false)}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 font-semibold hover:bg-slate-100 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-3 py-1.5 rounded-lg bg-blue-700 text-white font-semibold hover:bg-blue-800 cursor-pointer disabled:opacity-60"
                  >
                    {saving ? 'Saving...' : 'Save Changes'}
                  </button>
                </div>
              </form>
            ) : (
              <dl className="rounded-xl border border-slate-200 divide-y divide-slate-100 bg-white">
                <div className="px-3.5 py-2.5 flex items-start gap-2.5">
                  <Truck className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <dt className="text-[11px] text-slate-500">
                      Assigned Vehicle
                    </dt>
                    <dd className="font-semibold text-[#0B1F3A] mt-0.5">
                      {currentOfficer.vehicleType || 'High-Clearance 4x4 Rescue'}
                    </dd>
                  </div>
                </div>

                <div className="px-3.5 py-2.5 flex items-start gap-2.5">
                  <Building2 className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <dt className="text-[11px] text-slate-500">Home Station</dt>
                    <dd className="font-semibold text-[#0B1F3A] mt-0.5">
                      {currentOfficer.station || 'District Emergency Staging Hub'}
                    </dd>
                  </div>
                </div>

                <div className="px-3.5 py-2.5 flex items-start gap-2.5">
                  <Radio className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <dt className="text-[11px] text-slate-500">
                      Tactical Radio
                    </dt>
                    <dd className="font-semibold text-[#0B1F3A] font-mono-tabular mt-0.5">
                      {currentOfficer.radioChannel || 'TAC-1 VHF · 154.250 MHz'}
                    </dd>
                  </div>
                </div>

                <div className="px-3.5 py-2.5 flex items-start gap-2.5">
                  <Phone className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <dt className="text-[11px] text-slate-500">
                      Direct Contact
                    </dt>
                    <dd className="font-semibold text-[#0B1F3A] font-mono-tabular mt-0.5">
                      {currentOfficer.phone || '1077'}
                    </dd>
                  </div>
                </div>

                <div className="px-3.5 py-2.5 flex items-start gap-2.5">
                  <Clock className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <dt className="text-[11px] text-slate-500">Active Shift</dt>
                    <dd className="font-semibold text-[#0B1F3A] mt-0.5">
                      {currentOfficer.shiftWindow || 'Active Emergency Watch'}
                    </dd>
                  </div>
                </div>
              </dl>
            )}
          </section>

          {/* Current Position & GPS Telemetry */}
          <section aria-label="Current location">
            <h3 className="font-bold text-[#0B1F3A] uppercase tracking-wide text-[11px] mb-2">
              Current Field Position
            </h3>
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="font-bold text-[#0B1F3A] flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                  <span className="truncate">{location.label}</span>
                </div>
                <div className="text-[11px] text-slate-500 font-mono-tabular mt-0.5">
                  {location.source === 'gps_live'
                    ? 'Device GPS Live'
                    : location.source === 'manual'
                      ? 'Manual Staging'
                      : location.source === 'last_known'
                        ? 'Last Known'
                        : 'Unavailable'}{' '}
                  · Updated {formatClockTime(location.updatedAt)}
                </div>
                <div className="text-[11px] text-slate-600 mt-0.5">
                  Admin GPS Sharing:{' '}
                  <strong>{location.sharedWithAdmin ? 'Active' : 'Off'}</strong>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenLocationModal();
                }}
                className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-800 font-semibold hover:bg-slate-100 whitespace-nowrap shrink-0 cursor-pointer"
              >
                GPS Settings
              </button>
            </div>
          </section>

          {/* Verified Certifications */}
          <section aria-label="Field certifications">
            <h3 className="font-bold text-[#0B1F3A] uppercase tracking-wide text-[11px] mb-2 flex items-center gap-1.5">
              <Award className="w-3.5 h-3.5 text-slate-500" />
              Verified Certifications
            </h3>
            <div className="flex flex-wrap gap-1.5">
              {(
                currentOfficer.certifications ?? [
                  'Flood Rescue Operations',
                  'First Aid & Triage',
                ]
              ).map((cert) => (
                <span
                  key={cert}
                  className="px-2.5 py-1 rounded-md bg-slate-100 border border-slate-200 text-slate-800 font-medium text-[11px]"
                >
                  {cert}
                </span>
              ))}
            </div>
          </section>

          {/* Account Security & Portal Navigation */}
          <section
            aria-label="Account security and portal links"
            className="pt-4 border-t border-slate-200 space-y-2"
          >
            <div className="flex items-center justify-between mb-1">
              <h3 className="font-bold text-[#0B1F3A] uppercase tracking-wide text-[11px] flex items-center gap-1.5">
                <Shield className="w-3.5 h-3.5 text-slate-500" />
                Officer Session
              </h3>
              <span className="text-[11px] text-slate-500">
                Strictly Scoped Queue
              </span>
            </div>

            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenChangePassword();
              }}
              className="w-full min-h-[38px] px-3 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[#0B1F3A] font-semibold flex items-center gap-2 cursor-pointer"
            >
              <KeyRound className="w-4 h-4 text-[#0D9488]" />
              <span>Change Officer Password</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onClose();
                onReturnToCitizen();
              }}
              className="w-full min-h-[38px] px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-semibold flex items-center gap-2 cursor-pointer"
            >
              <ExternalLink className="w-4 h-4 text-slate-500" />
              <span>Return to Citizen Portal</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onClose();
                onLogout();
              }}
              className="w-full min-h-[40px] px-3 rounded-lg bg-red-600 hover:bg-red-700 text-white font-semibold flex items-center gap-2 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>Sign Out</span>
            </button>
          </section>
        </div>
      </aside>
    </div>
  );
};
