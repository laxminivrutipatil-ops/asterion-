import React, { useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ClipboardList,
  HeartPulse,
  MapPin,
  Navigation,
  Phone,
  ShieldAlert,
  Users,
} from 'lucide-react';
import type {
  CalculatedRoute,
  CitizenAssignment,
  PriorityLevel,
  RescueStatus,
} from '../../types/rescue';
import { formatDistanceKm, isBlockingHazard } from '../../utils/rescueRouting';
import { STATUS_PROGRESSION_STEPS } from '../../utils/rescueWorkflow';
import { formatShortTime } from '../../utils/time';

export type InspectorTab = 'overview' | 'directions' | 'hazards';

interface AssignedCitizensPanelProps {
  officerName: string;
  assignments: CitizenAssignment[];
  selectedAssignmentId: string | null;
  route: CalculatedRoute | null;
  activeTab: InspectorTab;
  onChangeTab: (tab: InspectorTab) => void;
  onSelectAssignment: (assignmentId: string) => void;
}

type FilterMode = 'all' | 'active' | 'resolved';

const PRIORITY_STYLE: Record<PriorityLevel, { text: string; label: string }> = {
  High: { text: 'text-red-700', label: 'High Priority' },
  Medium: { text: 'text-amber-700', label: 'Medium Priority' },
  Low: { text: 'text-blue-700', label: 'Low Priority' },
};

const STATUS_TEXT_STYLE: Record<RescueStatus, string> = {
  Pending: 'text-slate-700',
  Assigned: 'text-blue-700',
  Accepted: 'text-indigo-700',
  'Rescue In Progress': 'text-amber-700',
  Rescued: 'text-emerald-700',
  Rejected: 'text-red-700',
  'Reassignment Required': 'text-orange-700',
};

export const AssignedCitizensPanel: React.FC<AssignedCitizensPanelProps> = ({
  officerName,
  assignments,
  selectedAssignmentId,
  route,
  activeTab,
  onChangeTab,
  onSelectAssignment,
}) => {
  const [filter, setFilter] = useState<FilterMode>('all');

  const filteredAssignments = assignments.filter((item) => {
    const isResolved =
      item.status === 'Rescued' ||
      item.status === 'Rejected' ||
      item.status === 'Reassignment Required';
    if (filter === 'active') return !isResolved;
    if (filter === 'resolved') return isResolved;
    return true;
  });

  const selectedAssignment =
    assignments.find((item) => item.id === selectedAssignmentId) ?? null;

  const activeStepIndex = selectedAssignment
    ? STATUS_PROGRESSION_STEPS.indexOf(selectedAssignment.status)
    : -1;

  const verifiedHazardCount =
    (route?.hazardsOnRoute.length ?? 0) + (route?.hazardsAvoided.length ?? 0);

  return (
    <div className="flex flex-col gap-4">
      {/* 1. SELECTED RESCUE INSPECTOR */}
      {selectedAssignment && (
        <section
          aria-labelledby="selected-briefing-heading"
          className="bg-white rounded-2xl border border-[#DCE6F2] shadow-[0_2px_12px_rgba(15,41,74,0.06)] overflow-hidden"
          data-testid="selected-citizen-details"
        >
          {/* Dark Navy Citizen Header */}
          <div className="px-5 py-3.5 bg-[#0B1F3A] text-white flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs text-slate-300">
                <span className="font-mono-tabular font-semibold text-white">
                  {selectedAssignment.requestId}
                </span>
                <span aria-hidden="true">·</span>
                <span>{PRIORITY_STYLE[selectedAssignment.priority].label}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-tabular">
                  {formatShortTime(selectedAssignment.submittedAt)}
                </span>
              </div>
              <h2
                id="selected-briefing-heading"
                className="text-lg font-bold tracking-tight text-white mt-0.5 leading-snug font-display"
              >
                {selectedAssignment.citizenName}
              </h2>
            </div>

            <div className="text-right shrink-0">
              <div className="text-[11px] text-slate-300">Status</div>
              <div className="text-sm font-bold text-teal-300">
                {selectedAssignment.status}
              </div>
            </div>
          </div>

          {/* Clean Underline Tabs: Overview | Directions | Hazards */}
          <div
            className="grid grid-cols-3 border-b border-slate-200 bg-slate-50/60"
            role="tablist"
            aria-label="Selected rescue inspection views"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'overview'}
              onClick={() => onChangeTab('overview')}
              className={`py-2.5 text-xs font-bold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'overview'
                  ? 'border-blue-700 text-blue-800 bg-white'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              Overview
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'directions'}
              onClick={() => onChangeTab('directions')}
              className={`py-2.5 text-xs font-bold border-b-2 transition-colors whitespace-nowrap inline-flex items-center justify-center gap-1 cursor-pointer ${
                activeTab === 'directions'
                  ? 'border-blue-700 text-blue-800 bg-white'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              <Navigation className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              Directions
              {route && route.reachable && (
                <span className="font-mono-tabular">({route.steps.length})</span>
              )}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'hazards'}
              onClick={() => onChangeTab('hazards')}
              className={`py-2.5 text-xs font-bold border-b-2 transition-colors whitespace-nowrap inline-flex items-center justify-center gap-1 cursor-pointer ${
                activeTab === 'hazards'
                  ? 'border-blue-700 text-blue-800 bg-white'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              Hazards
              {route && (
                <span className="font-mono-tabular">({verifiedHazardCount})</span>
              )}
            </button>
          </div>

          {/* TAB 1: OVERVIEW */}
          {activeTab === 'overview' && (
            <div className="p-4 sm:p-5 space-y-3.5">
              {/* Status Progression Bar */}
              <div aria-label="Rescue status progression">
                {activeStepIndex >= 0 ? (
                  <ol className="grid grid-cols-5 gap-1.5">
                    {STATUS_PROGRESSION_STEPS.map((step, index) => {
                      const isCompleted = index < activeStepIndex;
                      const isCurrent = index === activeStepIndex;
                      return (
                        <li key={step} className="flex flex-col">
                          <div
                            className={`h-1.5 rounded-full ${
                              isCompleted
                                ? 'bg-emerald-600'
                                : isCurrent
                                  ? 'bg-blue-600'
                                  : 'bg-slate-200'
                            }`}
                          />
                          <span
                            className={`text-[10px] mt-1 leading-tight ${
                              isCurrent
                                ? 'font-bold text-[#0B1F3A]'
                                : isCompleted
                                  ? 'font-medium text-emerald-700'
                                  : 'text-slate-400'
                            }`}
                          >
                            {step === 'Rescue In Progress' ? 'In Progress' : step}
                          </span>
                        </li>
                      );
                    })}
                  </ol>
                ) : (
                  <div className="p-2.5 rounded-lg bg-orange-50 border border-orange-200 text-xs text-orange-950 flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 text-orange-700 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-bold">
                        {selectedAssignment.status}:{' '}
                      </span>
                      {selectedAssignment.rejectionReason ??
                        selectedAssignment.inaccessibleReason ??
                        'Returned to Administrator Control Room for reassignment.'}
                    </div>
                  </div>
                )}
              </div>

              {/* Medical & Urgency Problem Callout */}
              <div className="p-3 rounded-lg bg-red-50/75 border border-red-200/90">
                <div className="flex items-center gap-1.5 text-xs font-bold text-red-900">
                  <HeartPulse
                    className="w-4 h-4 text-red-600 shrink-0"
                    aria-hidden="true"
                  />
                  Problem Facing Citizen (Medical &amp; Urgency)
                </div>
                <p className="text-sm font-semibold text-[#0B1F3A] mt-1 leading-snug">
                  {selectedAssignment.medicalNeeds}
                </p>
                <p className="text-xs text-slate-700 mt-0.5 leading-relaxed">
                  {selectedAssignment.urgencySummary}
                </p>
              </div>

              {/* Structured Details */}
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="space-y-0.5">
                  <dt className="font-semibold text-slate-500 flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    Location / Address
                  </dt>
                  <dd className="text-xs sm:text-sm font-semibold text-[#0B1F3A] leading-snug">
                    {selectedAssignment.address}
                  </dd>
                </div>

                <div className="space-y-0.5">
                  <dt className="font-semibold text-slate-500 flex items-center gap-1">
                    <Users className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    People &amp; Contact
                  </dt>
                  <dd className="text-xs sm:text-sm font-semibold text-[#0B1F3A] font-mono-tabular">
                    {selectedAssignment.peopleCount}{' '}
                    {selectedAssignment.peopleCount === 1 ? 'person' : 'people'} ·{' '}
                    <span className="inline-flex items-center gap-1 text-blue-800">
                      <Phone className="w-3 h-3 shrink-0" aria-hidden="true" />
                      {selectedAssignment.contactPhone}
                    </span>
                  </dd>
                </div>

                <div className="sm:col-span-2 pt-2 border-t border-slate-100 space-y-0.5">
                  <dt className="font-semibold text-slate-500">
                    Access &amp; GPS Telemetry Notes
                  </dt>
                  <dd className="text-xs text-slate-800 leading-relaxed">
                    {selectedAssignment.accessibilityNotes} (
                    <span className="font-mono-tabular">
                      {selectedAssignment.lat.toFixed(5)},{' '}
                      {selectedAssignment.lng.toFixed(5)}
                    </span>
                    )
                  </dd>
                </div>
              </dl>

              {selectedAssignment.status === 'Rescued' && (
                <div className="pt-2 border-t border-slate-200 flex items-center gap-2 text-xs font-semibold text-emerald-700">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  Administrator Control Room &amp; Citizen Portal notified of
                  Rescued status.
                </div>
              )}
            </div>
          )}

          {/* TAB 2: STEP-BY-STEP DIRECTIONS */}
          {activeTab === 'directions' && (
            <div className="p-4 max-h-[280px] overflow-y-auto">
              {route && !route.reachable ? (
                <div
                  role="alert"
                  className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-900 text-xs"
                >
                  <div className="font-bold flex items-center gap-1.5">
                    <ShieldAlert className="w-4 h-4 text-red-700 shrink-0" />
                    No Safe Road Corridor Available
                  </div>
                  <p className="mt-1 leading-relaxed">{route.warningMessage}</p>
                </div>
              ) : route && route.reachable ? (
                <ol className="divide-y divide-slate-100">
                  {route.steps.map((step) => (
                    <li
                      key={`${step.edgeId}-${step.stepNumber}`}
                      className="py-2 flex items-start justify-between gap-2.5"
                    >
                      <div className="flex items-start gap-2 min-w-0">
                        <span className="w-5 h-5 rounded-full bg-slate-100 text-slate-800 font-mono-tabular text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                          {step.stepNumber}
                        </span>
                        <div className="min-w-0">
                          <div className="text-xs sm:text-sm font-medium text-slate-900 leading-snug">
                            {step.instruction}
                          </div>
                          {step.cautionHazard && (
                            <div className="mt-1 text-[11px] text-amber-800 font-medium flex items-center gap-1">
                              <AlertTriangle className="w-3.5 h-3.5 text-orange-600 shrink-0" />
                              <span>
                                Caution ({step.cautionHazard.severity}):{' '}
                                {step.cautionHazard.title}
                              </span>
                            </div>
                          )}
                        </div>
                      </div>
                      <span className="text-[11px] text-slate-500 font-mono-tabular whitespace-nowrap shrink-0 mt-0.5">
                        {formatDistanceKm(step.distanceMeters)}
                      </span>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="text-xs text-slate-500">No route calculated yet.</p>
              )}
            </div>
          )}

          {/* TAB 3: VERIFIED HAZARDS */}
          {activeTab === 'hazards' && (
            <div className="p-4 max-h-[280px] overflow-y-auto space-y-2 text-xs">
              {route ? (
                <>
                  {route.hazardsOnRoute.length === 0 &&
                    route.hazardsAvoided.length === 0 && (
                      <p className="text-slate-500">
                        No verified hazards recorded in this sector.
                      </p>
                    )}
                  {route.hazardsOnRoute.map((h) => (
                    <div
                      key={h.id}
                      className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 flex items-start justify-between gap-2"
                    >
                      <div>
                        <div className="font-bold text-amber-950">{h.title}</div>
                        <div className="text-amber-900 mt-0.5">
                          {h.description}
                        </div>
                      </div>
                      <span className="font-bold text-amber-800 whitespace-nowrap shrink-0 uppercase">
                        On Route · {h.severity}
                      </span>
                    </div>
                  ))}
                  {route.hazardsAvoided.map((h) => (
                    <div
                      key={h.id}
                      className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 flex items-start justify-between gap-2"
                    >
                      <div>
                        <div className="font-bold text-[#0B1F3A]">{h.title}</div>
                        <div className="text-slate-600 mt-0.5">
                          {h.description}
                        </div>
                      </div>
                      <span
                        className={`font-bold whitespace-nowrap shrink-0 uppercase ${
                          isBlockingHazard(h)
                            ? 'text-slate-900'
                            : h.severity === 'high'
                              ? 'text-red-700'
                              : 'text-orange-700'
                        }`}
                      >
                        {isBlockingHazard(h) ? 'Blocked' : h.severity}
                      </span>
                    </div>
                  ))}
                </>
              ) : (
                <p className="text-slate-500">
                  Select an assigned citizen to evaluate hazards.
                </p>
              )}
            </div>
          )}
        </section>
      )}

      {/* 2. ASSIGNED CITIZENS QUEUE */}
      <section
        aria-labelledby="assigned-citizens-heading"
        className="bg-white rounded-2xl border border-[#DCE6F2] shadow-[0_2px_12px_rgba(15,41,74,0.05)] flex flex-col overflow-hidden"
      >
        <div className="px-4 sm:px-5 py-3 border-b border-[#DCE6F2] flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2
              id="assigned-citizens-heading"
              className="text-sm font-bold tracking-tight text-[#0B1F3A] uppercase font-display"
            >
              Assigned Citizens ({assignments.length})
            </h2>
            <p className="text-[11px] text-slate-500">
              Scoped strictly to {officerName}
            </p>
          </div>

          <div
            className="inline-flex items-center p-0.5 bg-slate-100 rounded-lg border border-slate-200"
            role="group"
            aria-label="Filter assigned citizens"
          >
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'active', label: 'Active' },
                { id: 'resolved', label: 'Closed' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                aria-pressed={filter === tab.id}
                className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 min-h-[28px] cursor-pointer ${
                  filter === tab.id
                    ? 'bg-white text-[#0B1F3A] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="p-3 space-y-2" data-testid="assigned-citizens-list">
          {filteredAssignments.length === 0 ? (
            <div
              className="py-10 px-6 text-center rounded-lg border border-dashed border-slate-300 bg-slate-50/70"
              data-testid="empty-assignments-state"
            >
              <ClipboardList
                className="w-8 h-8 text-slate-400 mx-auto mb-2.5"
                aria-hidden="true"
              />
              <h3 className="text-sm font-bold text-[#0B1F3A]">
                {assignments.length === 0
                  ? 'No Rescue Requests Assigned'
                  : 'No Matching Requests in This Filter'}
              </h3>
              <p className="text-xs text-slate-600 mt-1 max-w-xs mx-auto leading-relaxed">
                {assignments.length === 0
                  ? `${officerName} currently has zero assigned SOS emergencies. Keep availability set to Available so Control Room can dispatch you.`
                  : 'Switch the filter above to All to view your other assigned rescue requests.'}
              </p>
            </div>
          ) : (
            filteredAssignments.map((item) => {
              const isSelected = item.id === selectedAssignmentId;
              const priorityMeta = PRIORITY_STYLE[item.priority];
              const statusColor = STATUS_TEXT_STYLE[item.status];

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectAssignment(item.id)}
                  aria-pressed={isSelected}
                  aria-label={`Select rescue request ${item.requestId} for ${item.citizenName}, ${priorityMeta.label}, status ${item.status}`}
                  className={`w-full text-left px-3.5 py-2.5 rounded-lg border transition-all cursor-pointer block ${
                    isSelected
                      ? 'border-blue-600 ring-2 ring-blue-600/20 bg-blue-50/50'
                      : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-[#0B1F3A] leading-snug truncate">
                        {item.citizenName}
                      </div>
                      <div className="flex flex-wrap items-center gap-x-2 text-[11px] text-slate-500 mt-0.5">
                        <span className="font-mono-tabular font-semibold text-slate-700">
                          {item.requestId}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-tabular">
                          {item.peopleCount}{' '}
                          {item.peopleCount === 1 ? 'person' : 'people'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-tabular">
                          {formatShortTime(item.submittedAt)}
                        </span>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <div
                        className={`text-[11px] font-bold ${priorityMeta.text} whitespace-nowrap`}
                      >
                        {priorityMeta.label}
                      </div>
                      <div
                        className={`text-[11px] font-semibold mt-0.5 ${statusColor} whitespace-nowrap`}
                      >
                        {item.status}
                      </div>
                    </div>
                  </div>

                  <p className="text-xs text-slate-600 mt-1 truncate">
                    {item.urgencySummary}
                  </p>
                </button>
              );
            })
          )}
        </div>
      </section>
    </div>
  );
};
