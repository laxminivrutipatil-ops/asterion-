import type { OfficerAvailability } from '../types/admin';
import type { SOSPriority, SOSRequest, SOSStatus, SOSUrgency } from '../types/citizen';
import type {
  CitizenAssignment,
  PriorityLevel,
  RescueStatus,
  RescueUiAvailability,
} from '../types/rescue';

export const STATUS_PROGRESSION_STEPS: RescueStatus[] = [
  'Pending',
  'Assigned',
  'Accepted',
  'Rescue In Progress',
  'Rescued',
];

const PRIORITY_WEIGHT: Record<PriorityLevel, number> = {
  High: 3,
  Medium: 2,
  Low: 1,
};

const ACTIVE_STATUS_SET = new Set<RescueStatus>([
  'Pending',
  'Assigned',
  'Accepted',
  'Rescue In Progress',
]);

const URGENCY_LABELS: Record<SOSUrgency, string> = {
  medical: 'Medical Emergency — Urgent clinical care & evacuation required',
  trapped: 'Trapped / Rising Floodwater — Immediate extraction required',
  fire: 'Fire / Structural Collapse — Hazardous extraction zone',
  evacuation: 'Evacuation Support — Elderly, disabled, or stranded group',
  other: 'Critical Assistance — Urgent responder check needed',
};

export function mapSosStatusToRescueStatus(status: SOSStatus): RescueStatus {
  switch (status) {
    case 'unassigned':
      return 'Pending';
    case 'assigned':
      return 'Assigned';
    case 'acknowledged':
      return 'Accepted';
    case 'en_route':
    case 'dispatched':
      return 'Rescue In Progress';
    case 'completed':
    case 'resolved':
      return 'Rescued';
    case 'cancelled':
      return 'Rejected';
    default:
      return 'Assigned';
  }
}

export function mapPriorityLevel(
  priority?: SOSPriority,
  urgency?: SOSUrgency
): PriorityLevel {
  if (priority === 'critical' || priority === 'high') return 'High';
  if (priority === 'medium') return 'Medium';
  if (priority === 'low') return 'Low';
  if (urgency === 'medical' || urgency === 'trapped' || urgency === 'fire') {
    return 'High';
  }
  return 'Medium';
}

export function mapAvailabilityToUi(
  availability: OfficerAvailability
): RescueUiAvailability {
  if (availability === 'busy') return 'Busy';
  if (availability === 'off_duty') return 'Offline';
  return 'Available';
}

export function mapUiToAvailability(
  ui: RescueUiAvailability
): OfficerAvailability {
  if (ui === 'Busy') return 'busy';
  if (ui === 'Offline') return 'off_duty';
  return 'available';
}

export function sosToAssignment(sos: SOSRequest): CitizenAssignment {
  const priority = mapPriorityLevel(sos.priority, sos.urgency);
  const status = mapSosStatusToRescueStatus(sos.status);

  return {
    id: sos.id,
    requestId: sos.id,
    assignedOfficerId: sos.assignedOfficerId ?? null,
    citizenName: sos.citizenName?.trim() || 'Citizen Distress Signal',
    peopleCount: sos.peopleCount,
    medicalNeeds: sos.medicalNeeds?.trim() || URGENCY_LABELS[sos.urgency],
    urgencySummary:
      sos.note?.trim() ||
      `Urgent ${sos.urgency.replace('_', ' ')} distress signal reported from Citizen Portal.`,
    priority,
    rawPriority: sos.priority ?? 'high',
    urgency: sos.urgency,
    submittedAt: sos.createdAt,
    status,
    rawStatus: sos.status,
    lat: sos.lat,
    lng: sos.lng,
    isGpsLive: sos.isGpsLive,
    address:
      sos.address?.trim() ||
      `Sector Coordinates ${sos.lat.toFixed(5)}, ${sos.lng.toFixed(5)}`,
    contactPhone: sos.contactPhone?.trim() || '112 (Citizen Dispatch)',
    accessibilityNotes:
      sos.accessibilityNotes?.trim() ||
      (sos.isGpsLive
        ? 'Live device GPS pin verified on Citizen Portal.'
        : 'Fallback sector coordinates attached by Citizen Portal.'),
    statusUpdatedAt: sos.updatedAt,
    rejectionReason: sos.rejectionReason,
    inaccessibleReason: sos.inaccessibleReason,
  };
}

/**
 * Strictly filters SOS requests to only those assigned to the logged-in officer.
 * Never exposes unassigned SOS requests or requests belonging to other officers.
 */
export function getAssignmentsForOfficer(
  allSosRequests: SOSRequest[],
  officerId: string
): CitizenAssignment[] {
  if (!officerId) return [];
  return allSosRequests
    .filter((item) => item.assignedOfficerId === officerId)
    .map(sosToAssignment)
    .sort((a, b) => {
      const aActive = ACTIVE_STATUS_SET.has(a.status) ? 1 : 0;
      const bActive = ACTIVE_STATUS_SET.has(b.status) ? 1 : 0;
      if (aActive !== bActive) return bActive - aActive;

      const priDiff = PRIORITY_WEIGHT[b.priority] - PRIORITY_WEIGHT[a.priority];
      if (priDiff !== 0) return priDiff;

      return a.submittedAt.localeCompare(b.submittedAt);
    });
}

export interface ActionAvailability {
  mode: 'none' | 'decision' | 'progress' | 'terminal';
  canAccept: boolean;
  canReject: boolean;
  canStartRescue: boolean;
  canReportUnsafeRoute: boolean;
  canReportInaccessible: boolean;
  canMarkRescued: boolean;
  statusMessage?: string;
}

export function getActionAvailability(
  assignment: CitizenAssignment | null
): ActionAvailability {
  if (!assignment) {
    return {
      mode: 'none',
      canAccept: false,
      canReject: false,
      canStartRescue: false,
      canReportUnsafeRoute: false,
      canReportInaccessible: false,
      canMarkRescued: false,
      statusMessage:
        'Select an assigned citizen SOS request to enable rescue actions.',
    };
  }

  if (assignment.status === 'Pending' || assignment.status === 'Assigned') {
    return {
      mode: 'decision',
      canAccept: true,
      canReject: true,
      canStartRescue: false,
      canReportUnsafeRoute: false,
      canReportInaccessible: false,
      canMarkRescued: false,
    };
  }

  if (assignment.status === 'Accepted') {
    return {
      mode: 'progress',
      canAccept: false,
      canReject: false,
      canStartRescue: true,
      canReportUnsafeRoute: true,
      canReportInaccessible: true,
      canMarkRescued: true,
    };
  }

  if (assignment.status === 'Rescue In Progress') {
    return {
      mode: 'progress',
      canAccept: false,
      canReject: false,
      canStartRescue: false,
      canReportUnsafeRoute: true,
      canReportInaccessible: true,
      canMarkRescued: true,
    };
  }

  if (assignment.status === 'Rescued') {
    return {
      mode: 'terminal',
      canAccept: false,
      canReject: false,
      canStartRescue: false,
      canReportUnsafeRoute: false,
      canReportInaccessible: false,
      canMarkRescued: false,
      statusMessage:
        'Citizen marked Rescued. Administrator Control Room and Citizen Portal notified.',
    };
  }

  return {
    mode: 'terminal',
    canAccept: false,
    canReject: false,
    canStartRescue: false,
    canReportUnsafeRoute: false,
    canReportInaccessible: false,
    canMarkRescued: false,
    statusMessage:
      assignment.status === 'Rejected'
        ? 'Assignment rejected and returned to dispatch.'
        : 'Reassignment required. Administrator Control Room has been notified.',
  };
}

export function validateReasonInput(reason: string, minLength = 5): string | null {
  const trimmed = reason.trim();
  if (!trimmed) {
    return 'Please enter a brief explanation before submitting.';
  }
  if (trimmed.length < minLength) {
    return `Please provide at least ${minLength} characters so dispatch can act on this report.`;
  }
  return null;
}
