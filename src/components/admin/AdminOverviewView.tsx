import {
  AlertTriangle,
  ArrowRight,
  BedDouble,
  Building2,
  CheckCircle2,
  DoorClosed,
  ShieldAlert,
  Siren,
  UserCheck,
  Users,
} from 'lucide-react';
import type { AdminDashboardState, AdminNavSection } from '../../types/admin';

interface AdminOverviewViewProps {
  dashboard: AdminDashboardState;
  onNavigate: (section: AdminNavSection) => void;
}

function formatTime(iso: string): string {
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

export function AdminOverviewView({
  dashboard,
  onNavigate,
}: AdminOverviewViewProps) {
  const { metrics, shelters, sosRequests, hazards, activities } = dashboard;

  const kpiCards: Array<{
    label: string;
    value: number;
    icon: typeof Users;
    accent: string;
    section: AdminNavSection;
    subtext: string;
  }> = [
    {
      label: 'Registered Rescue Officers',
      value: metrics.totalOfficers,
      icon: Users,
      accent: 'text-[#0B1F3A]',
      section: 'rescue_team',
      subtext: 'Total roster accounts',
    },
    {
      label: 'Available Rescue Officers',
      value: metrics.availableOfficers,
      icon: UserCheck,
      accent: 'text-[#0D9488]',
      section: 'rescue_team',
      subtext: 'Active & ready for dispatch',
    },
    {
      label: 'Active SOS Requests',
      value: metrics.activeSosRequests,
      icon: Siren,
      accent: metrics.activeSosRequests > 0 ? 'text-[#B91C1C]' : 'text-slate-700',
      section: 'sos_requests',
      subtext: `${metrics.unassignedSosRequests} unassigned`,
    },
    {
      label: 'Pending Hazard Reports',
      value: metrics.pendingHazardReports,
      icon: AlertTriangle,
      accent:
        metrics.pendingHazardReports > 0 ? 'text-[#B45309]' : 'text-slate-700',
      section: 'hazard_reports',
      subtext: 'Awaiting verification',
    },
    {
      label: 'Confirmed Road Hazards',
      value: metrics.confirmedRoadHazards,
      icon: ShieldAlert,
      accent: 'text-[#B91C1C]',
      section: 'hazard_reports',
      subtext: 'Active in safe routing',
    },
    {
      label: 'Total Shelters',
      value: metrics.totalShelters,
      icon: Building2,
      accent: 'text-[#0B1F3A]',
      section: 'shelters',
      subtext: `${metrics.totalShelters - metrics.closedShelters} operational`,
    },
    {
      label: 'Available Shelter Beds',
      value: metrics.availableShelterBeds,
      icon: BedDouble,
      accent: 'text-[#15803D]',
      section: 'shelters',
      subtext: 'Across open shelters',
    },
    {
      label: 'Closed Shelters',
      value: metrics.closedShelters,
      icon: DoorClosed,
      accent: metrics.closedShelters > 0 ? 'text-slate-600' : 'text-slate-500',
      section: 'shelters',
      subtext: 'Not accepting citizens',
    },
  ];

  // Live operational alerts derived strictly from application state
  const alerts: Array<{
    id: string;
    severity: 'critical' | 'warning' | 'info';
    title: string;
    detail: string;
    target: AdminNavSection;
    cta: string;
  }> = [];

  if (metrics.unassignedSosRequests > 0) {
    alerts.push({
      id: 'alert-unassigned-sos',
      severity: 'critical',
      title: `${metrics.unassignedSosRequests} Unassigned SOS Request${
        metrics.unassignedSosRequests === 1 ? '' : 's'
      }`,
      detail:
        'Citizen distress signals require immediate rescue officer assignment.',
      target: 'sos_requests',
      cta: 'Assign Officers',
    });
  }

  if (metrics.pendingHazardReports > 0) {
    alerts.push({
      id: 'alert-pending-hazards',
      severity: 'warning',
      title: `${metrics.pendingHazardReports} Citizen Hazard Report${
        metrics.pendingHazardReports === 1 ? '' : 's'
      } Pending Review`,
      detail:
        'Verify or reject pending reports to update official road routing weights.',
      target: 'hazard_reports',
      cta: 'Review Queue',
    });
  }

  const lowSupplyShelters = shelters.filter(
    (s) =>
      s.isOpen !== false &&
      (s.foodStock === 'critical' || s.medicalSupplies === 'unavailable')
  );
  if (lowSupplyShelters.length > 0) {
    alerts.push({
      id: 'alert-shelter-supplies',
      severity: 'warning',
      title: `${lowSupplyShelters.length} Open Shelter${
        lowSupplyShelters.length === 1 ? '' : 's'
      } Low on Critical Supplies`,
      detail: lowSupplyShelters.map((s) => s.name).join(', '),
      target: 'shelters',
      cta: 'Manage Shelters',
    });
  }

  const highUrgencySos = sosRequests.filter(
    (s) =>
      s.priority === 'critical' &&
      s.status !== 'completed' &&
      s.status !== 'cancelled' &&
      s.status !== 'resolved'
  );
  if (highUrgencySos.length > 0) {
    alerts.push({
      id: 'alert-critical-sos',
      severity: 'critical',
      title: `${highUrgencySos.length} Critical Priority SOS Active`,
      detail: 'View active coordinates and safest dispatch routes.',
      target: 'crisis_map',
      cta: 'Open Crisis Map',
    });
  }

  const recentPendingHazards = hazards.filter((h) => h.status === 'pending');

  return (
    <div className="space-y-6">
      {/* 8 Live KPI Cards */}
      <section aria-label="Operational summary metrics">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {kpiCards.map((card) => {
            const Icon = card.icon;
            return (
              <button
                key={card.label}
                type="button"
                onClick={() => onNavigate(card.section)}
                className="bg-white rounded-lg border border-slate-200 p-4 text-left hover:border-[#0B1F3A]/40 hover:shadow-xs transition-all cursor-pointer group"
              >
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="text-xs font-medium text-slate-600">
                    {card.label}
                  </span>
                  <Icon
                    className={`w-4 h-4 ${card.accent} shrink-0`}
                    aria-hidden="true"
                  />
                </div>
                <div className="font-mono font-bold text-2xl text-[#0B1F3A] tabular-nums">
                  {card.value}
                </div>
                <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500">
                  <span>{card.subtext}</span>
                  <ArrowRight
                    className="w-3.5 h-3.5 text-slate-400 group-hover:text-[#0B1F3A] transition-colors"
                    aria-hidden="true"
                  />
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Two-Column Operational Alerts & Recent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-5">
        {/* Operational Alerts */}
        <section className="lg:col-span-2 bg-white rounded-lg border border-slate-200 overflow-hidden flex flex-col">
          <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
            <h2 className="font-display font-bold text-sm text-[#0B1F3A]">
              Operational Alerts
            </h2>
            <span className="text-xs font-mono tabular-nums text-slate-500">
              {alerts.length} active
            </span>
          </div>

          <div className="p-4 space-y-3 flex-1">
            {alerts.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-500 space-y-1.5">
                <CheckCircle2
                  className="w-6 h-6 text-[#0D9488] mx-auto"
                  aria-hidden="true"
                />
                <p className="font-semibold text-slate-700">
                  All Operations Nominal
                </p>
                <p>No unassigned SOS requests or pending hazard alerts.</p>
              </div>
            ) : (
              alerts.map((alert) => (
                <div
                  key={alert.id}
                  className={`rounded-lg border p-3 space-y-2 ${
                    alert.severity === 'critical'
                      ? 'bg-red-50/70 border-red-200'
                      : 'bg-amber-50/70 border-amber-200'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="font-semibold text-xs text-[#0B1F3A]">
                      {alert.title}
                    </div>
                    <span
                      className={`text-[10px] font-bold uppercase shrink-0 ${
                        alert.severity === 'critical'
                          ? 'text-[#B91C1C]'
                          : 'text-[#B45309]'
                      }`}
                    >
                      {alert.severity}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600">{alert.detail}</p>
                  <button
                    type="button"
                    onClick={() => onNavigate(alert.target)}
                    className="text-xs font-semibold text-[#0B1F3A] hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    <span>{alert.cta}</span>
                    <ArrowRight className="w-3 h-3" aria-hidden="true" />
                  </button>
                </div>
              ))
            )}

            {recentPendingHazards.length > 0 && (
              <div className="pt-2 border-t border-slate-100">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-2">
                  Latest Pending Citizen Reports
                </div>
                <div className="space-y-1.5">
                  {recentPendingHazards.slice(0, 3).map((h) => (
                    <div
                      key={h.id}
                      className="text-xs flex items-center justify-between gap-2 text-slate-700"
                    >
                      <span className="truncate font-medium">{h.title}</span>
                      <span className="font-mono text-[11px] text-[#B45309] uppercase shrink-0">
                        {h.severity}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Recent Activities */}
        <section className="lg:col-span-3 bg-white rounded-lg border border-slate-200 overflow-hidden flex flex-col">
          <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
            <h2 className="font-display font-bold text-sm text-[#0B1F3A]">
              Recent Control Room Activity
            </h2>
            <span className="text-xs font-mono tabular-nums text-slate-500">
              {activities.length} entries
            </span>
          </div>

          <div className="divide-y divide-slate-100 max-h-[420px] overflow-y-auto">
            {activities.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                No recorded control room actions yet.
              </div>
            ) : (
              activities.slice(0, 15).map((entry) => {
                const dotColor =
                  entry.severity === 'critical'
                    ? 'text-[#B91C1C]'
                    : entry.severity === 'warning'
                      ? 'text-[#B45309]'
                      : entry.severity === 'success'
                        ? 'text-[#15803D]'
                        : 'text-[#0B1F3A]';
                return (
                  <div
                    key={entry.id}
                    className="px-4 py-3 flex items-start justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className={`font-semibold ${dotColor}`}>
                          {entry.title}
                        </span>
                        <span className="text-slate-300" aria-hidden="true">
                          ·
                        </span>
                        <span className="text-slate-500 truncate">
                          {entry.actor}
                        </span>
                      </div>
                      <p className="text-slate-600 mt-0.5 leading-snug">
                        {entry.detail}
                      </p>
                    </div>
                    <span className="font-mono text-[11px] text-slate-500 tabular-nums shrink-0">
                      {formatTime(entry.timestamp)}
                    </span>
                  </div>
                );
              })
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
