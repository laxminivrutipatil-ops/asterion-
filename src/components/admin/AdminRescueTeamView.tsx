import { useMemo, useState } from 'react';
import {
  Eye,
  KeyRound,
  Plus,
  Power,
  ShieldCheck,
  UserPlus,
  X,
} from 'lucide-react';
import type {
  AdminDashboardState,
  OfficerAccountStatus,
  OfficerAvailability,
  OfficerRescueStatus,
  RescueOfficerPublic,
} from '../../types/admin';
import type { MapFocusTarget } from './AdminCrisisMapView';

interface AdminRescueTeamViewProps {
  dashboard: AdminDashboardState;
  onCreateOfficer: (payload: {
    name: string;
    email: string;
    temporaryPassword: string;
  }) => Promise<void>;
  onUpdateOfficer: (
    id: string,
    payload: {
      accountStatus?: OfficerAccountStatus;
      availability?: OfficerAvailability;
      rescueStatus?: OfficerRescueStatus;
      temporaryPassword?: string;
    }
  ) => Promise<void>;
  onAssignSosToOfficer: (sosId: string, officerId: string) => Promise<void>;
  onViewOnMap: (target: MapFocusTarget) => void;
}

export function AdminRescueTeamView({
  dashboard,
  onCreateOfficer,
  onUpdateOfficer,
  onAssignSosToOfficer,
  onViewOnMap,
}: AdminRescueTeamViewProps) {
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [resetOfficer, setResetOfficer] = useState<RescueOfficerPublic | null>(
    null
  );
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [tempPassword, setTempPassword] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const openSosRequests = useMemo(
    () =>
      dashboard.sosRequests.filter(
        (s) =>
          s.status !== 'completed' &&
          s.status !== 'cancelled' &&
          s.status !== 'resolved'
      ),
    [dashboard.sosRequests]
  );

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!name.trim()) {
      setFormError('Officer name is required.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setFormError('Please provide a valid officer email address.');
      return;
    }
    if (tempPassword.length < 8) {
      setFormError('Temporary password must be at least 8 characters long.');
      return;
    }

    setSaving(true);
    try {
      await onCreateOfficer({
        name: name.trim(),
        email: email.trim().toLowerCase(),
        temporaryPassword: tempPassword,
      });
      setName('');
      setEmail('');
      setTempPassword('');
      setShowCreateModal(false);
      setFeedback('Rescue officer account created and password hashed securely.');
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Unable to create officer account.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleResetPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetOfficer) return;
    setFormError(null);
    if (tempPassword.length < 8) {
      setFormError('New temporary password must be at least 8 characters.');
      return;
    }
    setSaving(true);
    try {
      await onUpdateOfficer(resetOfficer.id, {
        temporaryPassword: tempPassword,
      });
      setTempPassword('');
      setResetOfficer(null);
      setFeedback(`Issued new temporary password hash for ${resetOfficer.name}.`);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Unable to reset password.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Header Bar */}
      <div className="bg-white rounded-lg border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display font-bold text-sm text-[#0B1F3A]">
            Rescue Team Roster ({dashboard.officers.length})
          </h2>
          <p className="text-xs text-slate-500">
            Officer credentials are hashed server-side and never stored or
            displayed in plaintext. Rescue accounts cannot sign into the Admin
            Portal.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setName('');
            setEmail('');
            setTempPassword('');
            setFormError(null);
            setShowCreateModal(true);
          }}
          className="min-h-[38px] px-3.5 rounded-md bg-[#0B1F3A] hover:bg-[#132E54] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          <span>Add Rescue Officer</span>
        </button>
      </div>

      {feedback && (
        <div className="bg-teal-50 border border-teal-200 rounded-lg px-4 py-2.5 text-xs text-teal-950 flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-[#0D9488]" aria-hidden="true" />
          <span>{feedback}</span>
        </div>
      )}

      {/* Officers Table */}
      <div className="bg-white rounded-lg border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                <th className="py-3 px-4">Officer &amp; Email</th>
                <th className="py-3 px-3">Account</th>
                <th className="py-3 px-3">Availability</th>
                <th className="py-3 px-3">Rescue Status</th>
                <th className="py-3 px-3">Current SOS Assignment</th>
                <th className="py-3 px-3">Shared Location</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {dashboard.officers.map((officer) => {
                const isActive = officer.accountStatus === 'active';
                return (
                  <tr
                    key={officer.id}
                    className={`align-middle ${
                      isActive ? 'hover:bg-slate-50/70' : 'bg-slate-50/60 opacity-80'
                    }`}
                  >
                    <td className="py-3 px-4">
                      <div className="font-semibold text-[#0B1F3A]">
                        {officer.name}
                      </div>
                      <div className="text-[11px] text-slate-500 font-mono">
                        {officer.email} · {officer.id}
                      </div>
                    </td>

                    <td className="py-3 px-3">
                      <span
                        className={`font-bold uppercase ${
                          isActive ? 'text-[#15803D]' : 'text-slate-500'
                        }`}
                      >
                        {officer.accountStatus}
                      </span>
                    </td>

                    <td className="py-3 px-3">
                      <select
                        aria-label={`Availability for ${officer.name}`}
                        disabled={!isActive}
                        value={officer.availability}
                        onChange={(e) =>
                          onUpdateOfficer(officer.id, {
                            availability: e.target.value as OfficerAvailability,
                          })
                        }
                        className="h-8 px-2 rounded border border-slate-200 bg-white text-xs font-medium capitalize text-slate-800"
                      >
                        <option value="available">Available</option>
                        <option value="busy">Busy</option>
                        <option value="off_duty">Off Duty</option>
                      </select>
                    </td>

                    <td className="py-3 px-3">
                      <select
                        aria-label={`Rescue status for ${officer.name}`}
                        disabled={!isActive}
                        value={officer.rescueStatus}
                        onChange={(e) =>
                          onUpdateOfficer(officer.id, {
                            rescueStatus: e.target.value as OfficerRescueStatus,
                          })
                        }
                        className="h-8 px-2 rounded border border-slate-200 bg-white text-xs font-medium capitalize text-slate-800"
                      >
                        <option value="standby">Standby</option>
                        <option value="dispatched">Dispatched</option>
                        <option value="on_site">On Site</option>
                        <option value="returning">Returning</option>
                      </select>
                    </td>

                    <td className="py-3 px-3">
                      {officer.currentAssignmentId ? (
                        <span className="font-mono font-bold text-[#0B1F3A]">
                          {officer.currentAssignmentId}
                        </span>
                      ) : openSosRequests.length > 0 && isActive ? (
                        <select
                          aria-label={`Assign SOS to ${officer.name}`}
                          value=""
                          onChange={(e) => {
                            if (!e.target.value) return;
                            onAssignSosToOfficer(e.target.value, officer.id);
                          }}
                          className="h-8 px-2 rounded border border-slate-300 bg-white text-xs font-medium text-[#0B1F3A]"
                        >
                          <option value="">Assign to SOS...</option>
                          {openSosRequests.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.id} ({s.urgency})
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span className="text-slate-400">None</span>
                      )}
                    </td>

                    <td className="py-3 px-3">
                      {officer.lastSharedLocation ? (
                        <button
                          type="button"
                          onClick={() =>
                            onViewOnMap({
                              lat: officer.lastSharedLocation!.lat,
                              lng: officer.lastSharedLocation!.lng,
                              label: `${officer.name} (Shared Location)`,
                            })
                          }
                          className="text-[#0D9488] hover:underline font-mono tabular-nums inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>
                            {officer.lastSharedLocation.lat.toFixed(4)},{' '}
                            {officer.lastSharedLocation.lng.toFixed(4)}
                          </span>
                        </button>
                      ) : (
                        <span className="text-slate-400">Not shared</span>
                      )}
                    </td>

                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setTempPassword('');
                            setFormError(null);
                            setResetOfficer(officer);
                          }}
                          className="h-8 px-2.5 rounded border border-slate-200 hover:bg-slate-100 text-slate-700 font-semibold inline-flex items-center gap-1 cursor-pointer"
                          title="Set new temporary password"
                        >
                          <KeyRound className="w-3 h-3" aria-hidden="true" />
                          <span>Reset PW</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateOfficer(officer.id, {
                              accountStatus: isActive ? 'inactive' : 'active',
                            })
                          }
                          className={`h-8 px-2.5 rounded border font-semibold inline-flex items-center gap-1 cursor-pointer ${
                            isActive
                              ? 'border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900'
                              : 'border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-900'
                          }`}
                        >
                          <Power className="w-3 h-3" aria-hidden="true" />
                          <span>{isActive ? 'Deactivate' : 'Activate'}</span>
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

      {/* Create Officer Modal */}
      {showCreateModal && (
        <div
          className="fixed inset-0 z-[1200] bg-[#0B1F3A]/55 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white rounded-xl border border-slate-200 shadow-2xl max-w-md w-full overflow-hidden">
            <div className="px-5 py-3.5 bg-[#0B1F3A] text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-teal-300" aria-hidden="true" />
                <h3 className="font-display font-bold text-sm">
                  Create Rescue Officer Account
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="text-slate-300 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <form
              onSubmit={handleCreateSubmit}
              className="p-5 space-y-3.5 text-xs"
            >
              {formError && (
                <div className="rounded-md bg-red-50 border border-red-200 px-3 py-2 text-red-900">
                  {formError}
                </div>
              )}

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Officer Full Name
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g., Insp. Kavita Menon"
                  className="w-full h-9 px-3 rounded-md border border-slate-300"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Official Email
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="officer@rescue.jeevsetu.org"
                  className="w-full h-9 px-3 rounded-md border border-slate-300"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Temporary Password (min. 8 chars, hashed on server)
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={tempPassword}
                  onChange={(e) => setTempPassword(e.target.value)}
                  placeholder="Share securely offline with officer"
                  className="w-full h-9 px-3 rounded-md border border-slate-300"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="h-9 px-4 rounded-md border border-slate-300 text-slate-700 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="h-9 px-4 rounded-md bg-[#0B1F3A] hover:bg-[#132E54] text-white font-semibold cursor-pointer disabled:opacity-60"
                >
                  {saving ? 'Creating...' : 'Create Officer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reset Temporary Password Modal */}
      {resetOfficer && (
        <div
          className="fixed inset-0 z-[1200] bg-[#0B1F3A]/55 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white rounded-xl border border-slate-200 shadow-2xl max-w-md w-full overflow-hidden">
            <div className="px-5 py-3.5 bg-[#0B1F3A] text-white flex items-center justify-between">
              <h3 className="font-display font-bold text-sm">
                Reset Password · {resetOfficer.name}
              </h3>
              <button
                type="button"
                onClick={() => setResetOfficer(null)}
                className="text-slate-300 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
            <form
              onSubmit={handleResetPasswordSubmit}
              className="p-5 space-y-3.5 text-xs"
            >
              {formError && (
                <div className="rounded-md bg-red-50 border border-red-200 px-3 py-2 text-red-900">
                  {formError}
                </div>
              )}
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  New Temporary Password (min. 8 characters)
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={tempPassword}
                  onChange={(e) => setTempPassword(e.target.value)}
                  className="w-full h-9 px-3 rounded-md border border-slate-300"
                />
              </div>
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setResetOfficer(null)}
                  className="h-9 px-4 rounded-md border border-slate-300 text-slate-700 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="h-9 px-4 rounded-md bg-[#0B1F3A] text-white font-semibold cursor-pointer"
                >
                  {saving ? 'Updating...' : 'Update Password Hash'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
