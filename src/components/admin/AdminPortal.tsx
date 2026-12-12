import { useState } from 'react';
import {
  AlertTriangle,
  Building2,
  ExternalLink,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Map as MapIcon,
  Menu,
  PhoneCall,
  RefreshCw,
  Siren,
  Users,
  X,
} from 'lucide-react';
import { useAdminSession } from '../../hooks/useAdminSession';
import type { AdminNavSection } from '../../types/admin';
import { AdminCrisisMapView, type MapFocusTarget } from './AdminCrisisMapView';
import { AdminEmergencyContactsView } from './AdminEmergencyContactsView';
import { AdminHazardVerificationView } from './AdminHazardVerificationView';
import { AdminLoginView } from './AdminLoginView';
import { AdminOverviewView } from './AdminOverviewView';
import { AdminRescueTeamView } from './AdminRescueTeamView';
import { AdminShelterManagementView } from './AdminShelterManagementView';
import { AdminSOSManagementView } from './AdminSOSManagementView';

interface AdminPortalProps {
  onReturnToCitizen: () => void;
  onOpenRescue?: () => void;
}

const SIDEBAR_ITEMS: Array<{
  id: AdminNavSection;
  label: string;
  icon: typeof LayoutDashboard;
}> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'crisis_map', label: 'Crisis Map', icon: MapIcon },
  { id: 'hazard_reports', label: 'Hazard Reports', icon: AlertTriangle },
  { id: 'shelters', label: 'Shelter Management', icon: Building2 },
  { id: 'sos_requests', label: 'SOS Requests', icon: Siren },
  { id: 'rescue_team', label: 'Rescue Team Management', icon: Users },
  { id: 'emergency_contacts', label: 'Emergency Contacts', icon: PhoneCall },
];

export function AdminPortal({
  onReturnToCitizen,
  onOpenRescue,
}: AdminPortalProps) {
  const admin = useAdminSession();
  const [activeSection, setActiveSection] = useState<AdminNavSection>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [mapFocusTarget, setMapFocusTarget] = useState<MapFocusTarget | null>(
    null
  );
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordSuccess, setPasswordSuccess] = useState<string | null>(null);
  const [savingPassword, setSavingPassword] = useState(false);

  if (!admin.session) {
    return (
      <AdminLoginView
        authStatus={admin.authStatus}
        loadingStatus={admin.authStatusLoading}
        onLogin={admin.login}
        onSetupFirstRun={admin.setupFirstRunAdmin}
        onRotatePassword={admin.rotatePassword}
        onReturnToCitizen={onReturnToCitizen}
        onOpenRescue={onOpenRescue}
      />
    );
  }

  const openChangePasswordModal = () => {
    setNewEmail(admin.session?.email ?? '');
    setCurrentPassword('');
    setNewPassword('');
    setConfirmNewPassword('');
    setPasswordError(null);
    setPasswordSuccess(null);
    setShowPasswordModal(true);
  };

  const handleChangePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError(null);
    setPasswordSuccess(null);
    if (!currentPassword) {
      setPasswordError('Please enter your current password.');
      return;
    }
    if (newPassword.length < 8) {
      setPasswordError('New password must be at least 8 characters long.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setPasswordError('New passwords do not match.');
      return;
    }
    setSavingPassword(true);
    try {
      await admin.changePassword({
        currentPassword,
        newEmail: newEmail.trim() || undefined,
        newPassword,
      });
      setPasswordSuccess('Administrator password updated securely.');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      window.setTimeout(() => setShowPasswordModal(false), 900);
    } catch (err) {
      setPasswordError(
        err instanceof Error ? err.message : 'Unable to update password.'
      );
    } finally {
      setSavingPassword(false);
    }
  };

  const handleViewOnMap = (target: MapFocusTarget) => {
    setMapFocusTarget(target);
    setActiveSection('crisis_map');
  };

  const activeNavMeta =
    SIDEBAR_ITEMS.find((i) => i.id === activeSection) ?? SIDEBAR_ITEMS[0];

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full bg-[#0B1F3A] text-white">
      {/* Authority Header */}
      <div className="h-14 px-4 border-b border-white/10 flex items-center justify-between">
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
          </svg>
          <div className="leading-tight">
            <div className="font-display font-bold text-sm">Jeevsetu Admin</div>
            <div className="text-[10px] text-teal-200/85">
              Command Control Room
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setMobileNavOpen(false)}
          className="lg:hidden p-1.5 rounded text-slate-300 hover:text-white"
          aria-label="Close navigation"
        >
          <X className="w-5 h-5" aria-hidden="true" />
        </button>
      </div>

      {/* Exact 7 Navigation Sections + 8th Logout */}
      <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
        {SIDEBAR_ITEMS.map((item) => {
          const Icon = item.icon;
          const isSelected = activeSection === item.id;
          const badge =
            item.id === 'sos_requests' &&
            admin.dashboard?.metrics.unassignedSosRequests
              ? admin.dashboard.metrics.unassignedSosRequests
              : item.id === 'hazard_reports' &&
                  admin.dashboard?.metrics.pendingHazardReports
                ? admin.dashboard.metrics.pendingHazardReports
                : null;

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setActiveSection(item.id);
                setMobileNavOpen(false);
              }}
              className={`w-full min-h-[42px] px-3 py-2 rounded-lg flex items-center justify-between gap-2 text-left text-xs font-semibold transition-colors cursor-pointer ${
                isSelected
                  ? 'bg-[#0D9488] text-white'
                  : 'text-slate-200 hover:bg-white/10'
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span className="truncate">{item.label}</span>
              </span>
              {badge !== null && (
                <span
                  className={`font-mono text-[11px] font-bold tabular-nums px-1.5 py-0.5 rounded ${
                    isSelected
                      ? 'bg-white/20 text-white'
                      : item.id === 'sos_requests'
                        ? 'bg-[#B91C1C] text-white'
                        : 'bg-[#B45309] text-white'
                  }`}
                >
                  {badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Footer & 8th Item: Logout */}
      <div className="p-3 border-t border-white/10 space-y-2">
        <div className="px-2 text-[11px] text-slate-300 truncate">
          Signed in: <strong className="text-white">{admin.session?.email}</strong>
        </div>

        <button
          type="button"
          onClick={() => {
            setMobileNavOpen(false);
            openChangePasswordModal();
          }}
          className="w-full min-h-[38px] px-3 rounded-lg bg-white/10 hover:bg-white/15 text-slate-100 text-xs font-semibold flex items-center gap-2 cursor-pointer"
        >
          <KeyRound className="w-3.5 h-3.5 text-teal-300" aria-hidden="true" />
          <span>Create New Password</span>
        </button>

        {onOpenRescue && (
          <button
            type="button"
            onClick={onOpenRescue}
            className="w-full min-h-[38px] px-3 rounded-lg bg-white/10 hover:bg-white/15 text-slate-100 text-xs font-semibold flex items-center gap-2 cursor-pointer"
          >
            <ExternalLink className="w-3.5 h-3.5 text-teal-300" aria-hidden="true" />
            <span>Rescue Officer Portal</span>
          </button>
        )}

        <button
          type="button"
          onClick={onReturnToCitizen}
          className="w-full min-h-[38px] px-3 rounded-lg bg-white/10 hover:bg-white/15 text-slate-100 text-xs font-semibold flex items-center gap-2 cursor-pointer"
        >
          <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Citizen Portal</span>
        </button>

        <button
          type="button"
          onClick={admin.logout}
          className="w-full min-h-[40px] px-3 rounded-lg bg-red-900/60 hover:bg-[#B91C1C] text-white text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer"
        >
          <LogOut className="w-4 h-4" aria-hidden="true" />
          <span>Logout</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-[100dvh] bg-[#F4F7FA] flex">
      {/* Desktop Fixed Sidebar (256px) */}
      <aside className="hidden lg:block w-64 shrink-0 border-r border-slate-200 sticky top-0 h-[100dvh]">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-[1300] lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#0B1F3A]/50"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative z-10 w-64 max-w-[82vw] h-full shadow-2xl">
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      {/* Main Content Workspace */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-14 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-3 sticky top-0 z-20">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open administrator menu"
              className="lg:hidden w-9 h-9 rounded-md border border-slate-200 flex items-center justify-center text-[#0B1F3A] cursor-pointer"
            >
              <Menu className="w-5 h-5" aria-hidden="true" />
            </button>
            <div className="min-w-0">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                Jeevsetu Control Room
              </div>
              <h1 className="font-display font-bold text-base text-[#0B1F3A] truncate">
                {activeNavMeta.label}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={openChangePasswordModal}
              className="h-9 px-3 rounded-md border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-[#0B1F3A] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <KeyRound className="w-3.5 h-3.5 text-[#0D9488]" aria-hidden="true" />
              <span className="hidden sm:inline">Change Password</span>
            </button>

            <button
              type="button"
              onClick={admin.refreshDashboard}
              disabled={admin.dashboardLoading}
              className="h-9 px-3 rounded-md border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-[#0B1F3A] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${
                  admin.dashboardLoading ? 'animate-spin' : ''
                }`}
                aria-hidden="true"
              />
              <span className="hidden sm:inline">Refresh Live Data</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto">
          {admin.actionError && (
            <div className="mb-4 rounded-lg bg-red-50 border border-red-200 px-4 py-2.5 text-xs text-red-900">
              {admin.actionError}
            </div>
          )}

          {!admin.dashboard ? (
            <div className="bg-white rounded-lg border border-slate-200 p-10 text-center text-xs text-slate-500">
              Loading Control Room state...
            </div>
          ) : (
            <>
              {activeSection === 'overview' && (
                <AdminOverviewView
                  dashboard={admin.dashboard}
                  onNavigate={setActiveSection}
                />
              )}

              {activeSection === 'crisis_map' && (
                <AdminCrisisMapView
                  dashboard={admin.dashboard}
                  focusTarget={mapFocusTarget}
                  onClearFocus={() => setMapFocusTarget(null)}
                  onNavigate={setActiveSection}
                />
              )}

              {activeSection === 'hazard_reports' && (
                <AdminHazardVerificationView
                  dashboard={admin.dashboard}
                  onUpdateHazard={async (id, payload) => {
                    await admin.adminFetch(
                      `/api/admin/hazards/${encodeURIComponent(id)}`,
                      {
                        method: 'PATCH',
                        body: JSON.stringify(payload),
                      }
                    );
                  }}
                  onViewOnMap={handleViewOnMap}
                />
              )}

              {activeSection === 'shelters' && (
                <AdminShelterManagementView
                  dashboard={admin.dashboard}
                  onCreateShelter={async (payload) => {
                    await admin.adminFetch('/api/admin/shelters', {
                      method: 'POST',
                      body: JSON.stringify(payload),
                    });
                  }}
                  onUpdateShelter={async (id, payload) => {
                    await admin.adminFetch(
                      `/api/admin/shelters/${encodeURIComponent(id)}`,
                      {
                        method: 'PATCH',
                        body: JSON.stringify(payload),
                      }
                    );
                  }}
                  onViewOnMap={handleViewOnMap}
                />
              )}

              {activeSection === 'sos_requests' && (
                <AdminSOSManagementView
                  dashboard={admin.dashboard}
                  onUpdateSos={async (id, payload) => {
                    await admin.adminFetch(
                      `/api/admin/sos/${encodeURIComponent(id)}`,
                      {
                        method: 'PATCH',
                        body: JSON.stringify(payload),
                      }
                    );
                  }}
                  onViewOnMap={handleViewOnMap}
                />
              )}

              {activeSection === 'rescue_team' && (
                <AdminRescueTeamView
                  dashboard={admin.dashboard}
                  onCreateOfficer={async (payload) => {
                    await admin.adminFetch('/api/admin/officers', {
                      method: 'POST',
                      body: JSON.stringify(payload),
                    });
                  }}
                  onUpdateOfficer={async (id, payload) => {
                    await admin.adminFetch(
                      `/api/admin/officers/${encodeURIComponent(id)}`,
                      {
                        method: 'PATCH',
                        body: JSON.stringify(payload),
                      }
                    );
                  }}
                  onAssignSosToOfficer={async (sosId, officerId) => {
                    await admin.adminFetch(
                      `/api/admin/sos/${encodeURIComponent(sosId)}`,
                      {
                        method: 'PATCH',
                        body: JSON.stringify({
                          assignedOfficerId: officerId,
                          status: 'assigned',
                        }),
                      }
                    );
                  }}
                  onViewOnMap={handleViewOnMap}
                />
              )}

              {activeSection === 'emergency_contacts' && (
                <AdminEmergencyContactsView
                  dashboard={admin.dashboard}
                  onUpsertContact={async (payload) => {
                    await admin.adminFetch('/api/admin/contacts', {
                      method: 'POST',
                      body: JSON.stringify(payload),
                    });
                  }}
                  onDeleteContact={async (id) => {
                    await admin.adminFetch(
                      `/api/admin/contacts/${encodeURIComponent(id)}`,
                      {
                        method: 'DELETE',
                      }
                    );
                  }}
                />
              )}
            </>
          )}
        </main>
      </div>

      {/* Create / Change Administrator Password Modal */}
      {showPasswordModal && (
        <div
          className="fixed inset-0 z-[1400] bg-[#0B1F3A]/55 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white rounded-xl border border-slate-200 shadow-2xl max-w-md w-full overflow-hidden">
            <div className="px-5 py-3.5 bg-[#0B1F3A] text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-teal-300" aria-hidden="true" />
                <h3 className="font-display font-bold text-sm">
                  Create New Administrator Password
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowPasswordModal(false)}
                className="text-slate-300 hover:text-white cursor-pointer"
                aria-label="Close password dialog"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <form
              onSubmit={handleChangePasswordSubmit}
              className="p-5 space-y-3.5 text-xs"
            >
              {passwordError && (
                <div className="rounded-md bg-red-50 border border-red-200 px-3 py-2 text-red-900">
                  {passwordError}
                </div>
              )}
              {passwordSuccess && (
                <div className="rounded-md bg-emerald-50 border border-emerald-200 px-3 py-2 text-emerald-900">
                  {passwordSuccess}
                </div>
              )}

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Administrator Email
                </label>
                <input
                  type="email"
                  required
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  className="w-full h-9 px-3 rounded-md border border-slate-300"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Current Password
                </label>
                <input
                  type="password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="Enter current password"
                  className="w-full h-9 px-3 rounded-md border border-slate-300"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  New Password (min. 8 characters)
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Enter new strong password"
                  className="w-full h-9 px-3 rounded-md border border-slate-300"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Confirm New Password
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={confirmNewPassword}
                  onChange={(e) => setConfirmNewPassword(e.target.value)}
                  placeholder="Repeat new password"
                  className="w-full h-9 px-3 rounded-md border border-slate-300"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowPasswordModal(false)}
                  className="h-9 px-4 rounded-md border border-slate-300 text-slate-700 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingPassword}
                  className="h-9 px-4 rounded-md bg-[#0D9488] hover:bg-[#0F766E] text-white font-semibold cursor-pointer disabled:opacity-60"
                >
                  {savingPassword ? 'Saving...' : 'Save New Password'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
