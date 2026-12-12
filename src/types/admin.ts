import type {
  Coordinates,
  EmergencyContact,
  HazardReport,
  SafeZone,
  Shelter,
  SOSRequest,
} from './citizen';

export type AdminNavSection =
  | 'overview'
  | 'crisis_map'
  | 'hazard_reports'
  | 'shelters'
  | 'sos_requests'
  | 'rescue_team'
  | 'emergency_contacts';

export type OfficerAccountStatus = 'active' | 'inactive';
export type OfficerAvailability = 'available' | 'busy' | 'off_duty';
export type OfficerRescueStatus =
  | 'standby'
  | 'dispatched'
  | 'on_site'
  | 'returning';

export interface RescueOfficerPublic {
  id: string;
  name: string;
  email: string;
  accountStatus: OfficerAccountStatus;
  availability: OfficerAvailability;
  currentAssignmentId: string | null;
  lastSharedLocation: (Coordinates & { sharedAt: string }) | null;
  rescueStatus: OfficerRescueStatus;
  rank?: string;
  badgeNumber?: string;
  unit?: string;
  vehicleType?: string;
  station?: string;
  radioChannel?: string;
  phone?: string;
  shiftWindow?: string;
  certifications?: string[];
  createdAt: string;
  updatedAt: string;
}

export interface ActivityLogEntry {
  id: string;
  type:
    | 'sos_created'
    | 'sos_updated'
    | 'hazard_reported'
    | 'hazard_verified'
    | 'hazard_rejected'
    | 'hazard_cleared'
    | 'shelter_updated'
    | 'officer_created'
    | 'officer_updated'
    | 'contacts_updated';
  title: string;
  detail: string;
  severity: 'info' | 'warning' | 'critical' | 'success';
  actor: string;
  timestamp: string;
}

export interface AdminOverviewMetrics {
  totalOfficers: number;
  availableOfficers: number;
  activeSosRequests: number;
  unassignedSosRequests: number;
  pendingHazardReports: number;
  confirmedRoadHazards: number;
  totalShelters: number;
  availableShelterBeds: number;
  closedShelters: number;
}

export interface AdminAuthStatus {
  configured: boolean;
  needsFirstRunSetup: boolean;
  envConfigured: boolean;
}

export interface AdminSessionInfo {
  email: string;
  role: 'admin';
  token: string;
}

export interface AdminDashboardState {
  sectorCenter: Coordinates;
  metrics: AdminOverviewMetrics;
  shelters: Shelter[];
  safeZones: SafeZone[];
  hazards: HazardReport[];
  sosRequests: SOSRequest[];
  officers: RescueOfficerPublic[];
  emergencyContacts: EmergencyContact[];
  activities: ActivityLogEntry[];
}
