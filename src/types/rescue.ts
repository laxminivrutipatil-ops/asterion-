import type {
  Coordinates,
  HazardReport,
  SafeZone,
  Shelter,
  SOSRequest,
} from './citizen';
import type { RescueOfficerPublic } from './admin';

export type RescueUiAvailability = 'Available' | 'Busy' | 'Offline';

export type PriorityLevel = 'High' | 'Medium' | 'Low';

export type RescueStatus =
  | 'Pending'
  | 'Assigned'
  | 'Accepted'
  | 'Rescue In Progress'
  | 'Rescued'
  | 'Rejected'
  | 'Reassignment Required';

export type LocationSource = 'gps_live' | 'manual' | 'last_known' | 'unavailable';

export interface RescueSessionInfo {
  officer: RescueOfficerPublic;
  role: 'rescue';
  token: string;
}

export interface SectorRoadNode {
  id: string;
  label: string;
  lat: number;
  lng: number;
  landmarkType?: 'shelter' | 'safe_zone' | 'intersection';
  landmarkCapacity?: string;
}

export interface SectorRoadEdge {
  id: string;
  from: string;
  to: string;
  streetName: string;
  distanceMeters: number;
  baseSpeedKmh: number;
  blocked: boolean;
  penaltyMultiplier: number;
  nearbyHazards: HazardReport[];
}

export interface CitizenAssignment {
  id: string;
  requestId: string;
  assignedOfficerId: string | null;
  citizenName: string;
  peopleCount: number;
  medicalNeeds: string;
  urgencySummary: string;
  priority: PriorityLevel;
  rawPriority: SOSRequest['priority'];
  urgency: SOSRequest['urgency'];
  submittedAt: string;
  status: RescueStatus;
  rawStatus: SOSRequest['status'];
  lat: number;
  lng: number;
  isGpsLive: boolean;
  address: string;
  contactPhone: string;
  accessibilityNotes: string;
  statusUpdatedAt: string;
  rejectionReason?: string;
  inaccessibleReason?: string;
}

export interface RouteStep {
  stepNumber: number;
  edgeId: string;
  streetName: string;
  instruction: string;
  distanceMeters: number;
  estimatedSeconds: number;
  cautionHazard?: HazardReport;
}

export type RouteSafetyStatus = 'safe' | 'caution' | 'no_safe_route';

export interface CalculatedRoute {
  reachable: boolean;
  safetyStatus: RouteSafetyStatus;
  safetyLabel: string;
  path: Coordinates[];
  edgeIds: string[];
  totalDistanceMeters: number;
  estimatedTimeMinutes: number | null;
  steps: RouteStep[];
  hazardsOnRoute: HazardReport[];
  hazardsAvoided: HazardReport[];
  ignoredPendingReportsCount: number;
  routeSource: 'street' | 'offline-dijkstra';
  calculatedAt: string;
  warningMessage?: string;
}

export interface OfficerLocationState {
  source: LocationSource;
  nodeId: string;
  label: string;
  lat: number | null;
  lng: number | null;
  accuracyMeters: number | null;
  updatedAt: string | null;
  permissionState: 'prompt' | 'granted' | 'denied' | 'unsupported';
  sharedWithAdmin: boolean;
  errorMessage?: string;
}

export type DispatchEventTarget = 'Administrator Dashboard' | 'Citizen Portal' | 'Both';

export type DispatchActionType =
  | 'ACCEPT_REQUEST'
  | 'REJECT_REQUEST'
  | 'START_RESCUE'
  | 'REPORT_ROUTE_UNSAFE'
  | 'REPORT_INACCESSIBLE'
  | 'MARK_RESCUED'
  | 'AVAILABILITY_CHANGE'
  | 'LOCATION_UPDATE'
  | 'PROFILE_UPDATE';

export interface QueuedSyncAction {
  id: string;
  actionType: DispatchActionType;
  target: DispatchEventTarget;
  officerId: string;
  officerName: string;
  requestId?: string;
  summary: string;
  payload: Record<string, unknown>;
  createdAt: string;
  status: 'queued_offline' | 'synced';
  syncedAt?: string;
}

export interface RescueDashboardState {
  sectorCenter: Coordinates;
  officer: RescueOfficerPublic;
  sosRequests: SOSRequest[];
  shelters: Shelter[];
  safeZones: SafeZone[];
  hazards: HazardReport[];
  syncLog: QueuedSyncAction[];
}
