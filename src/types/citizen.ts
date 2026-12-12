export type CitizenNavTab = 'map' | 'shelter' | 'report' | 'status';

export interface Coordinates {
  lat: number;
  lng: number;
}

export type FoodStockLevel = 'adequate' | 'low' | 'critical';
export type MedicalSupplyStatus = 'available' | 'limited' | 'unavailable';

export interface Shelter {
  id: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
  capacity: number;
  occupied: number;
  status: 'open' | 'limited' | 'full' | 'closed';
  isOpen?: boolean;
  foodStock?: FoodStockLevel;
  medicalSupplies?: MedicalSupplyStatus;
  facilities: string[];
  contactPhone: string;
  elevationNote: string;
  updatedAt?: string;
}

export type HazardType =
  | 'waterlogging'
  | 'blocked_road'
  | 'fallen_tree'
  | 'power_line'
  | 'structural_collapse'
  | 'landslide';

export type HazardSeverity = 'low' | 'medium' | 'high' | 'critical';

export interface HazardVerificationEntry {
  action: 'verified' | 'rejected' | 'cleared' | 'severity_updated' | 'note_added';
  byEmail: string;
  note: string;
  previousStatus: string;
  newStatus: string;
  timestamp: string;
}

export interface HazardReport {
  id: string;
  citizenName?: string;
  type: HazardType;
  severity: HazardSeverity;
  title: string;
  description: string;
  lat: number;
  lng: number;
  imageUrl?: string | null;
  status: 'verified' | 'pending' | 'rejected' | 'resolved';
  adminNotes?: string;
  reportedByCitizen: boolean;
  createdAt: string;
  updatedAt?: string;
  verificationHistory?: HazardVerificationEntry[];
}

export interface SafeZone {
  id: string;
  name: string;
  lat: number;
  lng: number;
  radiusMeters: number;
  description: string;
}

export interface RoadNode {
  id: string;
  lat: number;
  lng: number;
}

export interface RoadEdge {
  id: string;
  from: string;
  to: string;
  distanceMeters: number;
  blocked: boolean;
  penaltyMultiplier: number;
  nearbyHazardIds: string[];
}

export interface SafeRouteResult {
  shelterId: string;
  shelterName: string;
  path: Coordinates[];
  totalDistanceMeters: number;
  estimatedWalkMinutes: number;
  avoidedHazardsCount: number;
  isReachable: boolean;
  hasCautionSegments: boolean;
  routeSource?: 'street' | 'offline-dijkstra';
}

export type SOSUrgency = 'medical' | 'trapped' | 'fire' | 'evacuation' | 'other';
export type SOSPriority = 'low' | 'medium' | 'high' | 'critical';
export type SOSStatus =
  | 'unassigned'
  | 'assigned'
  | 'en_route'
  | 'completed'
  | 'cancelled'
  | 'dispatched'
  | 'acknowledged'
  | 'resolved';

export interface SOSRequest {
  id: string;
  citizenName?: string;
  urgency: SOSUrgency;
  priority?: SOSPriority;
  peopleCount: number;
  note: string;
  lat: number;
  lng: number;
  isGpsLive: boolean;
  status: SOSStatus;
  assignedOfficerId?: string | null;
  assignedOfficerName?: string | null;
  address?: string;
  contactPhone?: string;
  medicalNeeds?: string;
  accessibilityNotes?: string;
  rejectionReason?: string;
  inaccessibleReason?: string;
  acceptedAt?: string;
  rescueStartedAt?: string;
  completedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export type EmergencyContactCategory =
  | 'emergency_call'
  | 'local_relief_admin'
  | 'supply_distribution';

export interface EmergencyContact {
  id: string;
  category: EmergencyContactCategory;
  label: string;
  organization: string;
  phone: string;
  notes: string;
  isDemo: boolean;
  updatedAt: string;
}

export type GpsStatus = 'locating' | 'live' | 'fallback' | 'error';

export interface CitizenLocationState {
  coords: Coordinates;
  accuracy: number | null;
  status: GpsStatus;
  isFallback: boolean;
  errorMessage: string | null;
  lastUpdated: number | null;
}
