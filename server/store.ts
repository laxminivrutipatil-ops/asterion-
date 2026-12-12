import fs from 'node:fs';
import path from 'node:path';
import type {
  Coordinates,
  EmergencyContact,
  FoodStockLevel,
  HazardReport,
  HazardSeverity,
  HazardType,
  MedicalSupplyStatus,
  SafeZone,
  Shelter,
  SOSPriority,
  SOSRequest,
  SOSStatus,
  SOSUrgency,
} from '../src/types/citizen.ts';
import type {
  ActivityLogEntry,
  AdminDashboardState,
  AdminOverviewMetrics,
  OfficerAccountStatus,
  OfficerAvailability,
  OfficerRescueStatus,
  RescueOfficerPublic,
} from '../src/types/admin.ts';
import type {
  DispatchActionType,
  DispatchEventTarget,
  QueuedSyncAction,
  RescueDashboardState,
} from '../src/types/rescue.ts';
import { hashPassword } from './auth.ts';

export interface StoredAdminCredential {
  email: string;
  passwordHash: string;
  overrodeEnvFingerprint?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface StoredRescueOfficer extends RescueOfficerPublic {
  passwordHash: string;
}

interface PersistedDatabase {
  version: number;
  hasAdminCustomized: boolean;
  sectorCenter: Coordinates;
  adminCredential: StoredAdminCredential | null;
  shelters: Shelter[];
  safeZones: SafeZone[];
  hazards: HazardReport[];
  sosRequests: SOSRequest[];
  officers: StoredRescueOfficer[];
  emergencyContacts: EmergencyContact[];
  activities: ActivityLogEntry[];
  rescueSyncLog: QueuedSyncAction[];
}

const DATA_DIR = path.resolve(process.cwd(), 'server', 'data');
const DB_FILE = path.resolve(DATA_DIR, 'jeevsetu-db.json');

const DEFAULT_SECTOR_CENTER: Coordinates = {
  lat: 19.076,
  lng: 72.8777,
};

function offsetCoords(
  center: Coordinates,
  dLatMeters: number,
  dLngMeters: number
): Coordinates {
  const latOffset = dLatMeters / 111320;
  const lngOffset =
    dLngMeters /
    (111320 * Math.max(0.3, Math.cos((center.lat * Math.PI) / 180)));
  return {
    lat: Number((center.lat + latOffset).toFixed(6)),
    lng: Number((center.lng + lngOffset).toFixed(6)),
  };
}

export function deriveShelterStatus(
  isOpen: boolean,
  capacity: number,
  occupied: number
): Shelter['status'] {
  if (!isOpen) return 'closed';
  if (occupied >= capacity) return 'full';
  if ((capacity - occupied) / capacity <= 0.2) return 'limited';
  return 'open';
}

function createSeedShelters(center: Coordinates): Shelter[] {
  const p1 = offsetCoords(center, 620, -480);
  const p2 = offsetCoords(center, -540, 720);
  const p3 = offsetCoords(center, 880, 610);
  const p4 = offsetCoords(center, -810, -520);
  const p5 = offsetCoords(center, 190, 960);
  const now = new Date().toISOString();

  return [
    {
      id: 'shelter-civic-hall',
      name: 'Municipal Relief Hall & Medical Camp',
      address: 'Sector 2 Civic Ground, Elevated Wing',
      lat: p1.lat,
      lng: p1.lng,
      capacity: 320,
      occupied: 184,
      isOpen: true,
      foodStock: 'adequate',
      medicalSupplies: 'available',
      status: deriveShelterStatus(true, 320, 184),
      facilities: ['First Aid', 'Drinking Water', 'Backup Power', 'Dry Rations'],
      contactPhone: '1077',
      elevationNote: '2nd floor flood-safe elevation',
      updatedAt: now,
    },
    {
      id: 'shelter-high-school',
      name: 'Government Polytechnic Relief Center',
      address: 'East Arterial Road, Block B',
      lat: p2.lat,
      lng: p2.lng,
      capacity: 450,
      occupied: 392,
      isOpen: true,
      foodStock: 'low',
      medicalSupplies: 'limited',
      status: deriveShelterStatus(true, 450, 392),
      facilities: ['Medical Unit', 'Water', 'Charging Station', 'Sanitation'],
      contactPhone: '1070',
      elevationNote: 'Reinforced multi-story assembly hall',
      updatedAt: now,
    },
    {
      id: 'shelter-sports-complex',
      name: 'District Indoor Stadium Shelter',
      address: 'North Ring Road, Gate 3',
      lat: p3.lat,
      lng: p3.lng,
      capacity: 600,
      occupied: 215,
      isOpen: true,
      foodStock: 'adequate',
      medicalSupplies: 'available',
      status: deriveShelterStatus(true, 600, 215),
      facilities: ['Triage Desk', 'Food Kitchen', 'Blankets', 'Family Zones'],
      contactPhone: '112',
      elevationNote: 'Raised plinth drainage perimeter',
      updatedAt: now,
    },
    {
      id: 'shelter-community-hub',
      name: 'South Ward Community Shelter',
      address: 'Station Avenue, Ward 14',
      lat: p4.lat,
      lng: p4.lng,
      capacity: 180,
      occupied: 180,
      isOpen: false,
      foodStock: 'critical',
      medicalSupplies: 'unavailable',
      status: 'closed',
      facilities: ['Water', 'Emergency Radio'],
      contactPhone: '1077',
      elevationNote: 'Temporarily closed for structural drainage check',
      updatedAt: now,
    },
    {
      id: 'shelter-college-annex',
      name: 'Science College Safe Annex',
      address: 'University Crossroad, East Wing',
      lat: p5.lat,
      lng: p5.lng,
      capacity: 260,
      occupied: 94,
      isOpen: true,
      foodStock: 'adequate',
      medicalSupplies: 'available',
      status: deriveShelterStatus(true, 260, 94),
      facilities: ['Drinking Water', 'Solar Backup', 'Accessibility Ramp'],
      contactPhone: '1070',
      elevationNote: 'Elevated campus terrace access',
      updatedAt: now,
    },
  ];
}

function createSeedSafeZones(center: Coordinates): SafeZone[] {
  const z1 = offsetCoords(center, 620, -480);
  const z2 = offsetCoords(center, 880, 610);
  const z3 = offsetCoords(center, 190, 960);

  return [
    {
      id: 'safe-zone-1',
      name: 'Civic Ground Safe Assembly Zone',
      lat: z1.lat,
      lng: z1.lng,
      radiusMeters: 210,
      description: 'High-elevation assembly perimeter with active rescue corridor.',
    },
    {
      id: 'safe-zone-2',
      name: 'North Stadium Evacuation Zone',
      lat: z2.lat,
      lng: z2.lng,
      radiusMeters: 240,
      description: 'Clear emergency access for ambulances and relief supplies.',
    },
    {
      id: 'safe-zone-3',
      name: 'East Campus Safe Corridor',
      lat: z3.lat,
      lng: z3.lng,
      radiusMeters: 180,
      description: 'Verified clear zone with backup power and clean water.',
    },
  ];
}

function createSeedHazards(center: Coordinates): HazardReport[] {
  const h1 = offsetCoords(center, 290, -210);
  const h2 = offsetCoords(center, -240, 310);
  const h3 = offsetCoords(center, 410, 260);
  const h4 = offsetCoords(center, -460, -220);
  const h5 = offsetCoords(center, 150, -640);
  const now = Date.now();

  return [
    {
      id: 'HAZ-1001',
      citizenName: 'Control Room Dispatch',
      type: 'blocked_road',
      severity: 'critical',
      title: 'Underpass Submergence — Road Blocked',
      description:
        'Waist-deep waterlogging beneath railway culvert. Vehicles and pedestrians strictly advised to detour.',
      lat: h1.lat,
      lng: h1.lng,
      status: 'verified',
      adminNotes: 'Confirmed by municipal traffic unit. Barricades deployed.',
      reportedByCitizen: false,
      createdAt: new Date(now - 42 * 60 * 1000).toISOString(),
      updatedAt: new Date(now - 35 * 60 * 1000).toISOString(),
      verificationHistory: [
        {
          action: 'verified',
          byEmail: 'system-control@jeevsetu.gov',
          note: 'Confirmed by municipal traffic unit.',
          previousStatus: 'pending',
          newStatus: 'verified',
          timestamp: new Date(now - 35 * 60 * 1000).toISOString(),
        },
      ],
    },
    {
      id: 'HAZ-1002',
      citizenName: 'Grid Operations',
      type: 'power_line',
      severity: 'high',
      title: 'Downed High-Tension Line',
      description:
        'Utility pole tilted across east lane near junction. Keep 20m clearance until power grid isolation is confirmed.',
      lat: h2.lat,
      lng: h2.lng,
      status: 'verified',
      adminNotes: 'Electricity utility crew dispatched for isolation.',
      reportedByCitizen: false,
      createdAt: new Date(now - 28 * 60 * 1000).toISOString(),
      updatedAt: new Date(now - 22 * 60 * 1000).toISOString(),
      verificationHistory: [],
    },
    {
      id: 'HAZ-1003',
      citizenName: 'Ward Patrol',
      type: 'fallen_tree',
      severity: 'medium',
      title: 'Fallen Banyan Tree — Single Lane Passable',
      description:
        'Large branch obstructing northbound carriageway. Foot passage available along sidewalk.',
      lat: h3.lat,
      lng: h3.lng,
      status: 'verified',
      adminNotes: 'Clearance crew scheduled.',
      reportedByCitizen: false,
      createdAt: new Date(now - 65 * 60 * 1000).toISOString(),
      updatedAt: new Date(now - 55 * 60 * 1000).toISOString(),
      verificationHistory: [],
    },
    {
      id: 'HAZ-1004',
      citizenName: 'Rohan Kulkarni',
      type: 'waterlogging',
      severity: 'high',
      title: 'Severe Storm Drain Overflow',
      description:
        'Fast-moving surface runoff across South Ward crossroad. Avoid low-lying footpaths.',
      lat: h4.lat,
      lng: h4.lng,
      status: 'pending',
      adminNotes: '',
      reportedByCitizen: true,
      createdAt: new Date(now - 14 * 60 * 1000).toISOString(),
      updatedAt: new Date(now - 14 * 60 * 1000).toISOString(),
      verificationHistory: [],
    },
    {
      id: 'HAZ-1005',
      citizenName: 'Meera Nair',
      type: 'landslide',
      severity: 'critical',
      title: 'Retaining Wall Debris on West Approach',
      description:
        'Loose soil and concrete blocks covering right lane near embankment.',
      lat: h5.lat,
      lng: h5.lng,
      status: 'pending',
      adminNotes: '',
      reportedByCitizen: true,
      createdAt: new Date(now - 7 * 60 * 1000).toISOString(),
      updatedAt: new Date(now - 7 * 60 * 1000).toISOString(),
      verificationHistory: [],
    },
  ];
}

function createSeedOfficers(center: Coordinates): StoredRescueOfficer[] {
  const o1 = offsetCoords(center, 350, -140);
  const o2 = offsetCoords(center, -190, 460);
  const o3 = offsetCoords(center, 520, 410);
  const now = Date.now();

  return [
    {
      id: 'OFF-101',
      name: 'Inspector Vikram Deshmukh',
      email: 'v.deshmukh@rescue.jeevsetu.gov',
      passwordHash: hashPassword('unclaimed-seed-placeholder-1'),
      accountStatus: 'active',
      availability: 'available',
      currentAssignmentId: null,
      lastSharedLocation: {
        lat: o1.lat,
        lng: o1.lng,
        sharedAt: new Date(now - 4 * 60 * 1000).toISOString(),
      },
      rescueStatus: 'standby',
      rank: 'Senior Rescue Lead',
      badgeNumber: 'RT-101',
      unit: 'Rescue Unit R-14',
      vehicleType: 'High-Clearance 4x4 Rescue Truck',
      station: 'Central Fire & Flood Depot · Sector 1',
      radioChannel: 'TAC-4 VHF · 154.280 MHz',
      phone: '+91 98201 11402',
      shiftWindow: '00:00 – 12:00 (Flood Watch)',
      certifications: ['Swiftwater Rescue L3', 'EMT-Paramedic', 'High-Water Vehicle Ops'],
      createdAt: new Date(now - 86400000).toISOString(),
      updatedAt: new Date(now - 4 * 60 * 1000).toISOString(),
    },
    {
      id: 'OFF-102',
      name: 'Officer Ananya Sharma',
      email: 'a.sharma@rescue.jeevsetu.gov',
      passwordHash: hashPassword('unclaimed-seed-placeholder-2'),
      accountStatus: 'active',
      availability: 'busy',
      currentAssignmentId: 'SOS-482190',
      lastSharedLocation: {
        lat: o2.lat,
        lng: o2.lng,
        sharedAt: new Date(now - 2 * 60 * 1000).toISOString(),
      },
      rescueStatus: 'dispatched',
      rank: 'Emergency Medical Officer',
      badgeNumber: 'RT-102',
      unit: 'Rescue Unit R-22',
      vehicleType: 'Medical Evacuation SUV',
      station: 'Municipal Relief Hub · Triage Unit',
      radioChannel: 'MED-1 VHF · 155.340 MHz',
      phone: '+91 98201 22091',
      shiftWindow: '00:00 – 12:00 (Flood Watch)',
      certifications: ['Critical Care EMT', 'Swiftwater Rescue L2', 'ICS-200'],
      createdAt: new Date(now - 86400000).toISOString(),
      updatedAt: new Date(now - 2 * 60 * 1000).toISOString(),
    },
    {
      id: 'OFF-103',
      name: 'Sgt. Arjun Menon',
      email: 'a.menon@rescue.jeevsetu.gov',
      passwordHash: hashPassword('unclaimed-seed-placeholder-3'),
      accountStatus: 'active',
      availability: 'available',
      currentAssignmentId: null,
      lastSharedLocation: {
        lat: o3.lat,
        lng: o3.lng,
        sharedAt: new Date(now - 6 * 60 * 1000).toISOString(),
      },
      rescueStatus: 'standby',
      rank: 'Swiftwater Specialist',
      badgeNumber: 'RT-103',
      unit: 'Rescue Unit R-07',
      vehicleType: 'Amphibious Utility Response Van',
      station: 'North Stadium Staging Post · Sector 3',
      radioChannel: 'TAC-2 VHF · 154.265 MHz',
      phone: '+91 98201 07184',
      shiftWindow: '00:00 – 12:00 (Flood Watch)',
      certifications: ['Swiftwater Rescue L2', 'Boat Operations', 'Wilderness First Responder'],
      createdAt: new Date(now - 86400000).toISOString(),
      updatedAt: new Date(now - 6 * 60 * 1000).toISOString(),
    },
  ];
}

function createSeedSosRequests(center: Coordinates): SOSRequest[] {
  const s1 = offsetCoords(center, -360, -290);
  const s2 = offsetCoords(center, 440, -510);
  const now = Date.now();

  return [
    {
      id: 'SOS-482190',
      citizenName: 'Kavita Rao',
      urgency: 'medical',
      priority: 'critical',
      peopleCount: 3,
      note: 'Elderly diabetic patient stranded on 1st floor with rising water outside.',
      medicalNeeds: 'Insulin-dependent senior; medical kit & elevated evacuation required',
      address: 'South Ward Lane 4, 1st Floor Landing',
      contactPhone: '+91 98200 44120',
      accessibilityNotes: 'Exterior staircase clear; stretcher transfer needed at curb',
      lat: s1.lat,
      lng: s1.lng,
      isGpsLive: true,
      status: 'en_route',
      assignedOfficerId: 'OFF-102',
      assignedOfficerName: 'Officer Ananya Sharma',
      createdAt: new Date(now - 19 * 60 * 1000).toISOString(),
      updatedAt: new Date(now - 8 * 60 * 1000).toISOString(),
    },
    {
      id: 'SOS-519044',
      citizenName: 'Suresh Patil',
      urgency: 'trapped',
      priority: 'high',
      peopleCount: 5,
      note: 'Family of 5 on rooftop near West Canal road; water rising near ground gate.',
      medicalNeeds: 'Two children and one senior requiring dry shelter transfer',
      address: 'West Canal Crossroad, Plot 18',
      contactPhone: '+91 98200 77319',
      accessibilityNotes: 'High-clearance vehicle or inflatable craft advised',
      lat: s2.lat,
      lng: s2.lng,
      isGpsLive: true,
      status: 'unassigned',
      assignedOfficerId: null,
      assignedOfficerName: null,
      createdAt: new Date(now - 5 * 60 * 1000).toISOString(),
      updatedAt: new Date(now - 5 * 60 * 1000).toISOString(),
    },
  ];
}

function createSeedEmergencyContacts(): EmergencyContact[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'CNT-101',
      category: 'emergency_call',
      label: 'National Emergency Response',
      organization: 'Unified Emergency Dispatch (Demo)',
      phone: '112',
      notes: '24/7 Police, Fire & Disaster Rescue',
      isDemo: true,
      updatedAt: now,
    },
    {
      id: 'CNT-102',
      category: 'emergency_call',
      label: 'Disaster Medical Ambulance',
      organization: 'Coastal EMS Dispatch (Demo)',
      phone: '108',
      notes: 'Urgent medical evacuation and trauma care',
      isDemo: true,
      updatedAt: now,
    },
    {
      id: 'CNT-201',
      category: 'local_relief_admin',
      label: 'District Control Room',
      organization: 'Coastal Relief Administration (Demo)',
      phone: '1077',
      notes: 'Shelter coordination and missing person desk',
      isDemo: true,
      updatedAt: now,
    },
    {
      id: 'CNT-301',
      category: 'supply_distribution',
      label: 'Food & Water Relief Desk',
      organization: 'Civic Supply Logistics Hub (Demo)',
      phone: '1800-555-0199',
      notes: 'Bulk drinking water, dry rations & medical kits',
      isDemo: true,
      updatedAt: now,
    },
  ];
}

function createSeedActivities(): ActivityLogEntry[] {
  const now = Date.now();
  return [
    {
      id: 'ACT-1',
      type: 'sos_created',
      title: 'Incoming Unassigned SOS Alert',
      detail: 'SOS-519044 (Trapped · 5 people) awaiting officer dispatch.',
      severity: 'critical',
      actor: 'Citizen Portal',
      timestamp: new Date(now - 5 * 60 * 1000).toISOString(),
    },
    {
      id: 'ACT-2',
      type: 'hazard_reported',
      title: 'New Citizen Hazard Report',
      detail: 'HAZ-1005: Retaining Wall Debris awaiting verification.',
      severity: 'warning',
      actor: 'Meera Nair',
      timestamp: new Date(now - 7 * 60 * 1000).toISOString(),
    },
    {
      id: 'ACT-3',
      type: 'sos_updated',
      title: 'Officer Dispatched to SOS-482190',
      detail: 'Officer Ananya Sharma marked En Route for medical extraction.',
      severity: 'info',
      actor: 'Control Room',
      timestamp: new Date(now - 8 * 60 * 1000).toISOString(),
    },
  ];
}

function createInitialDb(center: Coordinates): PersistedDatabase {
  return {
    version: 1,
    hasAdminCustomized: false,
    sectorCenter: center,
    adminCredential: null,
    shelters: createSeedShelters(center),
    safeZones: createSeedSafeZones(center),
    hazards: createSeedHazards(center),
    sosRequests: createSeedSosRequests(center),
    officers: createSeedOfficers(center),
    emergencyContacts: createSeedEmergencyContacts(),
    activities: createSeedActivities(),
    rescueSyncLog: [],
  };
}

function haversineMeters(a: Coordinates, b: Coordinates): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.min(1, Math.sqrt(h)));
}

class JeevsetuStore {
  private db: PersistedDatabase;

  constructor() {
    this.db = this.load();
  }

  private load(): PersistedDatabase {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      if (fs.existsSync(DB_FILE)) {
        const raw = fs.readFileSync(DB_FILE, 'utf8');
        const parsed = JSON.parse(raw) as PersistedDatabase;
        if (parsed && typeof parsed === 'object' && Array.isArray(parsed.shelters)) {
          if (!Array.isArray(parsed.rescueSyncLog)) {
            parsed.rescueSyncLog = [];
          }
          return parsed;
        }
      }
    } catch {
      // Fall back to fresh seed
    }
    const fresh = createInitialDb(DEFAULT_SECTOR_CENTER);
    this.save(fresh);
    return fresh;
  }

  private save(data: PersistedDatabase = this.db): void {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const tmpFile = `${DB_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(data, null, 2), 'utf8');
    fs.renameSync(tmpFile, DB_FILE);
  }

  private addActivity(entry: Omit<ActivityLogEntry, 'id' | 'timestamp'>): void {
    const item: ActivityLogEntry = {
      ...entry,
      id: `ACT-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      timestamp: new Date().toISOString(),
    };
    this.db.activities = [item, ...this.db.activities].slice(0, 60);
  }

  private addRescueSyncEvent(params: {
    actionType: DispatchActionType;
    target: DispatchEventTarget;
    officer: StoredRescueOfficer;
    requestId?: string;
    summary: string;
    payload: Record<string, unknown>;
  }): void {
    const now = new Date().toISOString();
    const item: QueuedSyncAction = {
      id: `evt-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      actionType: params.actionType,
      target: params.target,
      officerId: params.officer.id,
      officerName: params.officer.name,
      requestId: params.requestId,
      summary: params.summary,
      payload: params.payload,
      createdAt: now,
      status: 'synced',
      syncedAt: now,
    };
    this.db.rescueSyncLog = [item, ...this.db.rescueSyncLog].slice(0, 100);
  }

  private syncOfficerAssignmentState(
    officer: StoredRescueOfficer,
    now: string
  ): void {
    const nextActive = this.db.sosRequests.find(
      (s) =>
        s.assignedOfficerId === officer.id &&
        s.status !== 'completed' &&
        s.status !== 'cancelled' &&
        s.status !== 'resolved'
    );
    if (nextActive) {
      officer.currentAssignmentId = nextActive.id;
      if (officer.availability !== 'off_duty') {
        officer.availability = 'busy';
      }
      officer.rescueStatus =
        nextActive.status === 'en_route' ? 'on_site' : 'dispatched';
    } else {
      officer.currentAssignmentId = null;
      if (officer.availability !== 'off_duty') {
        officer.availability = 'available';
      }
      officer.rescueStatus = 'standby';
    }
    officer.updatedAt = now;
  }

  public sanitizeOfficer(officer: StoredRescueOfficer): RescueOfficerPublic {
    const { passwordHash: _ignored, ...pub } = officer;
    return pub;
  }

  public getAdminCredential(): StoredAdminCredential | null {
    return this.db.adminCredential;
  }

  public claimFirstRunAdmin(
    email: string,
    password: string,
    overrodeEnvFingerprint?: string
  ): StoredAdminCredential {
    const now = new Date().toISOString();
    const cred: StoredAdminCredential = {
      email: email.trim().toLowerCase(),
      passwordHash: hashPassword(password),
      overrodeEnvFingerprint,
      createdAt: this.db.adminCredential?.createdAt ?? now,
      updatedAt: now,
    };
    this.db.adminCredential = cred;
    this.save();
    return cred;
  }

  public setAdminCredential(
    email: string,
    password: string,
    overrodeEnvFingerprint?: string
  ): StoredAdminCredential {
    return this.claimFirstRunAdmin(email, password, overrodeEnvFingerprint);
  }

  public findOfficerByEmail(email: string): StoredRescueOfficer | undefined {
    const normalized = email.trim().toLowerCase();
    return this.db.officers.find((o) => o.email.toLowerCase() === normalized);
  }

  public findOfficerById(id: string): StoredRescueOfficer | undefined {
    return this.db.officers.find((o) => o.id === id);
  }

  public isAdminEmail(email: string, envAdminEmail?: string | null): boolean {
    const normalized = email.trim().toLowerCase();
    if (envAdminEmail && envAdminEmail.trim().toLowerCase() === normalized) {
      return true;
    }
    if (
      this.db.adminCredential &&
      this.db.adminCredential.email.trim().toLowerCase() === normalized
    ) {
      return true;
    }
    return false;
  }

  public updateOfficerPasswordBySelf(
    officerId: string,
    newPassword: string
  ): RescueOfficerPublic | null {
    const officer = this.db.officers.find((o) => o.id === officerId);
    if (!officer) return null;
    officer.passwordHash = hashPassword(newPassword);
    officer.updatedAt = new Date().toISOString();
    this.save();
    return this.sanitizeOfficer(officer);
  }

  public getPublicSosByIds(ids: string[]): SOSRequest[] {
    if (!ids.length) return [];
    const allowed = new Set(ids);
    return this.db.sosRequests.filter((s) => allowed.has(s.id));
  }

  /**
   * Aligns untouched initial seed data to the user's real live GPS region on first launch
   * so Citizen and Administrator portals operate in the user's real geography.
   */
  public maybeAnchorInitialSeed(coords: Coordinates): void {
    if (this.db.hasAdminCustomized) return;
    if (haversineMeters(coords, this.db.sectorCenter) < 2000) return;

    const preservedAdmin = this.db.adminCredential;
    const reseeded = createInitialDb(coords);
    reseeded.adminCredential = preservedAdmin;
    reseeded.hasAdminCustomized = true; // Lock once anchored to real GPS sector
    this.db = reseeded;
    this.save();
  }

  public getPublicPortalData() {
    // Public Citizen view receives official shelters, safe zones, active verified & pending hazards
    // (Rejected hazards are excluded from public routing/map), and emergency contacts.
    return {
      sectorCenter: this.db.sectorCenter,
      shelters: this.db.shelters,
      safeZones: this.db.safeZones,
      hazards: this.db.hazards.filter((h) => h.status !== 'rejected'),
      emergencyContacts: this.db.emergencyContacts,
    };
  }

  public computeOverviewMetrics(): AdminOverviewMetrics {
    const totalOfficers = this.db.officers.length;
    const availableOfficers = this.db.officers.filter(
      (o) => o.accountStatus === 'active' && o.availability === 'available'
    ).length;

    const activeSos = this.db.sosRequests.filter(
      (s) =>
        s.status !== 'completed' &&
        s.status !== 'cancelled' &&
        s.status !== 'resolved'
    );
    const unassignedSosRequests = activeSos.filter(
      (s) => s.status === 'unassigned' || !s.assignedOfficerId
    ).length;

    const pendingHazardReports = this.db.hazards.filter(
      (h) => h.status === 'pending'
    ).length;
    const confirmedRoadHazards = this.db.hazards.filter(
      (h) => h.status === 'verified'
    ).length;

    const totalShelters = this.db.shelters.length;
    const closedShelters = this.db.shelters.filter(
      (s) => s.isOpen === false || s.status === 'closed'
    ).length;
    const availableShelterBeds = this.db.shelters
      .filter((s) => s.isOpen !== false && s.status !== 'closed')
      .reduce((sum, s) => sum + Math.max(0, s.capacity - s.occupied), 0);

    return {
      totalOfficers,
      availableOfficers,
      activeSosRequests: activeSos.length,
      unassignedSosRequests,
      pendingHazardReports,
      confirmedRoadHazards,
      totalShelters,
      availableShelterBeds,
      closedShelters,
    };
  }

  public getAdminDashboardState(): AdminDashboardState {
    return {
      sectorCenter: this.db.sectorCenter,
      metrics: this.computeOverviewMetrics(),
      shelters: this.db.shelters,
      safeZones: this.db.safeZones,
      hazards: this.db.hazards,
      sosRequests: this.db.sosRequests,
      officers: this.db.officers.map((o) => this.sanitizeOfficer(o)),
      emergencyContacts: this.db.emergencyContacts,
      activities: this.db.activities,
    };
  }

  // --- Public Citizen Mutations ---

  public createCitizenHazard(input: {
    citizenName?: string;
    type: HazardType;
    severity: HazardSeverity;
    title: string;
    description: string;
    lat: number;
    lng: number;
    imageUrl?: string | null;
  }): HazardReport {
    const now = new Date().toISOString();
    const report: HazardReport = {
      id: `HAZ-${Math.floor(1000 + Math.random() * 9000)}`,
      citizenName: input.citizenName?.trim() || 'Anonymous Citizen',
      type: input.type,
      severity: input.severity,
      title: input.title.trim(),
      description: input.description.trim(),
      lat: input.lat,
      lng: input.lng,
      imageUrl: input.imageUrl ?? null,
      status: 'pending',
      adminNotes: '',
      reportedByCitizen: true,
      createdAt: now,
      updatedAt: now,
      verificationHistory: [],
    };
    this.db.hasAdminCustomized = true;
    this.db.hazards = [report, ...this.db.hazards];
    this.addActivity({
      type: 'hazard_reported',
      title: `Hazard Reported (${report.id})`,
      detail: `${report.title} · Severity: ${report.severity}`,
      severity: report.severity === 'critical' ? 'critical' : 'warning',
      actor: report.citizenName || 'Citizen',
    });
    this.save();
    return report;
  }

  public createCitizenSos(input: {
    citizenName?: string;
    urgency: SOSUrgency;
    peopleCount: number;
    note: string;
    lat: number;
    lng: number;
    isGpsLive: boolean;
  }): SOSRequest {
    const now = new Date().toISOString();
    const priority: SOSPriority =
      input.urgency === 'medical' ||
      input.urgency === 'trapped' ||
      input.urgency === 'fire'
        ? 'critical'
        : 'high';

    const sos: SOSRequest = {
      id: `SOS-${Math.floor(100000 + Math.random() * 900000)}`,
      citizenName: input.citizenName?.trim() || 'Citizen Distress Signal',
      urgency: input.urgency,
      priority,
      peopleCount: input.peopleCount,
      note: input.note.trim(),
      lat: input.lat,
      lng: input.lng,
      isGpsLive: input.isGpsLive,
      status: 'unassigned',
      assignedOfficerId: null,
      assignedOfficerName: null,
      createdAt: now,
      updatedAt: now,
    };

    this.db.hasAdminCustomized = true;
    this.db.sosRequests = [sos, ...this.db.sosRequests];
    this.addActivity({
      type: 'sos_created',
      title: `New SOS Alert (${sos.id})`,
      detail: `${sos.citizenName} · ${sos.urgency.toUpperCase()} (${sos.peopleCount} people)`,
      severity: 'critical',
      actor: sos.citizenName || 'Citizen',
    });
    this.save();
    return sos;
  }

  public updateCitizenSosStatus(
    id: string,
    nextStatus: 'resolved' | 'cancelled'
  ): SOSRequest | null {
    const sos = this.db.sosRequests.find((s) => s.id === id);
    if (!sos) return null;

    const mappedStatus: SOSStatus =
      nextStatus === 'resolved' ? 'completed' : 'cancelled';
    sos.status = mappedStatus;
    sos.updatedAt = new Date().toISOString();

    if (sos.assignedOfficerId) {
      const officer = this.db.officers.find(
        (o) => o.id === sos.assignedOfficerId
      );
      if (officer && officer.currentAssignmentId === sos.id) {
        officer.currentAssignmentId = null;
        officer.availability = 'available';
        officer.rescueStatus = 'standby';
        officer.updatedAt = sos.updatedAt;
      }
    }

    this.addActivity({
      type: 'sos_updated',
      title: `SOS ${sos.id} ${mappedStatus === 'completed' ? 'Marked Safe' : 'Cancelled'}`,
      detail: `Updated from Citizen Portal.`,
      severity: 'success',
      actor: sos.citizenName || 'Citizen',
    });
    this.save();
    return sos;
  }

  // --- Admin Hazard Verification ---

  public updateHazardByAdmin(
    id: string,
    adminEmail: string,
    patch: {
      action:
        | 'verified'
        | 'rejected'
        | 'cleared'
        | 'severity_updated'
        | 'note_added';
      severity?: HazardSeverity;
      adminNotes?: string;
    }
  ): HazardReport | null {
    const hazard = this.db.hazards.find((h) => h.id === id);
    if (!hazard) return null;

    const now = new Date().toISOString();
    const prevStatus = hazard.status;

    if (patch.action === 'verified') {
      hazard.status = 'verified';
    } else if (patch.action === 'rejected') {
      hazard.status = 'rejected';
    } else if (patch.action === 'cleared') {
      hazard.status = 'resolved';
    }

    if (patch.severity) {
      hazard.severity = patch.severity;
    }
    if (typeof patch.adminNotes === 'string') {
      hazard.adminNotes = patch.adminNotes.trim();
    }
    hazard.updatedAt = now;

    hazard.verificationHistory = [
      {
        action: patch.action,
        byEmail: adminEmail,
        note: patch.adminNotes?.trim() || '',
        previousStatus: prevStatus,
        newStatus: hazard.status,
        timestamp: now,
      },
      ...(hazard.verificationHistory ?? []),
    ];

    this.db.hasAdminCustomized = true;

    const actType =
      patch.action === 'verified'
        ? 'hazard_verified'
        : patch.action === 'rejected'
          ? 'hazard_rejected'
          : 'hazard_cleared';

    this.addActivity({
      type: actType,
      title: `Hazard ${hazard.id} ${patch.action.replace('_', ' ')}`,
      detail: `${hazard.title} · Status: ${hazard.status} (${hazard.severity})`,
      severity:
        patch.action === 'verified'
          ? 'warning'
          : patch.action === 'cleared'
            ? 'success'
            : 'info',
      actor: adminEmail,
    });

    this.save();
    return hazard;
  }

  // --- Admin Shelter Management ---

  public createShelter(
    adminEmail: string,
    input: {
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
    }
  ): Shelter {
    const now = new Date().toISOString();
    const shelter: Shelter = {
      id: `shelter-${Date.now()}`,
      name: input.name.trim(),
      address: input.address.trim(),
      lat: input.lat,
      lng: input.lng,
      capacity: input.capacity,
      occupied: input.occupied,
      isOpen: input.isOpen,
      foodStock: input.foodStock,
      medicalSupplies: input.medicalSupplies,
      status: deriveShelterStatus(input.isOpen, input.capacity, input.occupied),
      facilities: input.facilities,
      contactPhone: input.contactPhone.trim() || '1077',
      elevationNote: input.elevationNote.trim() || 'Verified relief shelter',
      updatedAt: now,
    };

    this.db.hasAdminCustomized = true;
    this.db.shelters = [shelter, ...this.db.shelters];
    this.addActivity({
      type: 'shelter_updated',
      title: `Shelter Added: ${shelter.name}`,
      detail: `${shelter.capacity} total beds · Status: ${shelter.status}`,
      severity: 'success',
      actor: adminEmail,
    });
    this.save();
    return shelter;
  }

  public updateShelter(
    id: string,
    adminEmail: string,
    patch: Partial<{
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
  ): { shelter?: Shelter; error?: string } {
    const shelter = this.db.shelters.find((s) => s.id === id);
    if (!shelter) return { error: 'Shelter not found' };

    const nextCapacity =
      patch.capacity !== undefined ? patch.capacity : shelter.capacity;
    const nextOccupied =
      patch.occupied !== undefined ? patch.occupied : shelter.occupied;

    if (nextCapacity < 1) {
      return { error: 'Total bed capacity must be at least 1.' };
    }
    if (nextOccupied < 0) {
      return { error: 'Occupied beds cannot be negative.' };
    }
    if (nextOccupied > nextCapacity) {
      return {
        error: `Occupied beds (${nextOccupied}) cannot exceed total capacity (${nextCapacity}).`,
      };
    }

    if (patch.name !== undefined) shelter.name = patch.name.trim();
    if (patch.address !== undefined) shelter.address = patch.address.trim();
    if (patch.lat !== undefined) shelter.lat = patch.lat;
    if (patch.lng !== undefined) shelter.lng = patch.lng;
    shelter.capacity = nextCapacity;
    shelter.occupied = nextOccupied;
    if (patch.foodStock !== undefined) shelter.foodStock = patch.foodStock;
    if (patch.medicalSupplies !== undefined)
      shelter.medicalSupplies = patch.medicalSupplies;
    if (patch.isOpen !== undefined) shelter.isOpen = patch.isOpen;
    if (patch.facilities !== undefined) shelter.facilities = patch.facilities;
    if (patch.contactPhone !== undefined)
      shelter.contactPhone = patch.contactPhone.trim();
    if (patch.elevationNote !== undefined)
      shelter.elevationNote = patch.elevationNote.trim();

    const isOpen = shelter.isOpen !== false;
    shelter.status = deriveShelterStatus(isOpen, nextCapacity, nextOccupied);
    shelter.updatedAt = new Date().toISOString();

    this.db.hasAdminCustomized = true;
    this.addActivity({
      type: 'shelter_updated',
      title: `Shelter Updated: ${shelter.name}`,
      detail: `${nextCapacity - nextOccupied} available beds · Status: ${shelter.status}`,
      severity: shelter.status === 'closed' ? 'warning' : 'info',
      actor: adminEmail,
    });
    this.save();
    return { shelter };
  }

  // --- Admin SOS Management ---

  public updateSosByAdmin(
    id: string,
    adminEmail: string,
    patch: {
      assignedOfficerId?: string | null;
      priority?: SOSPriority;
      status?: SOSStatus;
    }
  ): { sos?: SOSRequest; error?: string } {
    const sos = this.db.sosRequests.find((s) => s.id === id);
    if (!sos) return { error: 'SOS request not found' };

    const now = new Date().toISOString();

    if (patch.priority) {
      sos.priority = patch.priority;
    }

    if (patch.assignedOfficerId !== undefined) {
      // Release previous officer if reassigned
      if (sos.assignedOfficerId && sos.assignedOfficerId !== patch.assignedOfficerId) {
        const prevOfficer = this.db.officers.find(
          (o) => o.id === sos.assignedOfficerId
        );
        sos.assignedOfficerId = null;
        sos.assignedOfficerName = null;
        if (prevOfficer) {
          this.syncOfficerAssignmentState(prevOfficer, now);
        }
      }

      if (patch.assignedOfficerId === null || patch.assignedOfficerId === '') {
        sos.assignedOfficerId = null;
        sos.assignedOfficerName = null;
        if (
          sos.status === 'assigned' ||
          sos.status === 'acknowledged' ||
          sos.status === 'en_route'
        ) {
          sos.status = 'unassigned';
        }
      } else {
        const officer = this.db.officers.find(
          (o) => o.id === patch.assignedOfficerId
        );
        if (!officer) return { error: 'Selected rescue officer not found.' };
        if (officer.accountStatus !== 'active') {
          return { error: 'Cannot assign an inactive rescue officer.' };
        }

        sos.assignedOfficerId = officer.id;
        sos.assignedOfficerName = officer.name;
        sos.rejectionReason = undefined;
        if (sos.status === 'unassigned') {
          sos.status = 'assigned';
        }
        officer.currentAssignmentId = sos.id;
        officer.availability = 'busy';
        officer.rescueStatus = 'dispatched';
        officer.updatedAt = now;
      }
    }

    if (patch.status) {
      sos.status = patch.status;
      if (sos.assignedOfficerId) {
        const officer = this.db.officers.find(
          (o) => o.id === sos.assignedOfficerId
        );
        if (officer) {
          this.syncOfficerAssignmentState(officer, now);
        }
      }
    }

    sos.updatedAt = now;
    this.db.hasAdminCustomized = true;

    this.addActivity({
      type: 'sos_updated',
      title: `SOS ${sos.id} Updated (${sos.status})`,
      detail: sos.assignedOfficerName
        ? `Assigned to ${sos.assignedOfficerName} · Priority: ${sos.priority || 'high'}`
        : `Unassigned · Priority: ${sos.priority || 'high'}`,
      severity: sos.status === 'completed' ? 'success' : 'info',
      actor: adminEmail,
    });

    this.save();
    return { sos };
  }

  // --- Admin Rescue Team Management ---

  public createRescueOfficer(
    adminEmail: string,
    input: { name: string; email: string; temporaryPassword: string }
  ): { officer?: RescueOfficerPublic; error?: string } {
    const normalizedEmail = input.email.trim().toLowerCase();
    const envAdminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
    if (this.isAdminEmail(normalizedEmail, envAdminEmail)) {
      return {
        error: 'Cannot register an administrator email as a rescue officer.',
      };
    }
    if (this.db.officers.some((o) => o.email.toLowerCase() === normalizedEmail)) {
      return { error: 'A rescue officer with this email already exists.' };
    }

    const now = new Date().toISOString();
    const numSuffix = Math.floor(100 + Math.random() * 900);
    const officer: StoredRescueOfficer = {
      id: `OFF-${numSuffix}`,
      name: input.name.trim(),
      email: normalizedEmail,
      passwordHash: hashPassword(input.temporaryPassword),
      accountStatus: 'active',
      availability: 'available',
      currentAssignmentId: null,
      lastSharedLocation: null,
      rescueStatus: 'standby',
      rank: 'Field Rescue Officer',
      badgeNumber: `RT-${numSuffix}`,
      unit: `Rescue Unit R-${numSuffix}`,
      vehicleType: 'High-Clearance 4x4 Rescue Vehicle',
      station: 'District Emergency Staging Hub',
      radioChannel: 'TAC-1 VHF · 154.250 MHz',
      phone: '1077',
      shiftWindow: 'Active Emergency Deployment',
      certifications: ['Flood Rescue Operations', 'First Aid & Triage'],
      createdAt: now,
      updatedAt: now,
    };

    this.db.hasAdminCustomized = true;
    this.db.officers = [officer, ...this.db.officers];
    this.addActivity({
      type: 'officer_created',
      title: `Rescue Officer Registered: ${officer.name}`,
      detail: `Account provisioned (${officer.email}) with hashed credentials.`,
      severity: 'success',
      actor: adminEmail,
    });
    this.save();
    return { officer: this.sanitizeOfficer(officer) };
  }

  public updateRescueOfficer(
    id: string,
    adminEmail: string,
    patch: {
      accountStatus?: OfficerAccountStatus;
      availability?: OfficerAvailability;
      rescueStatus?: OfficerRescueStatus;
      temporaryPassword?: string;
    }
  ): { officer?: RescueOfficerPublic; error?: string } {
    const officer = this.db.officers.find((o) => o.id === id);
    if (!officer) return { error: 'Rescue officer not found' };

    const now = new Date().toISOString();
    if (patch.accountStatus) {
      officer.accountStatus = patch.accountStatus;
      if (patch.accountStatus === 'inactive') {
        officer.availability = 'off_duty';
      }
    }
    if (patch.availability) officer.availability = patch.availability;
    if (patch.rescueStatus) officer.rescueStatus = patch.rescueStatus;
    if (patch.temporaryPassword && patch.temporaryPassword.length >= 8) {
      officer.passwordHash = hashPassword(patch.temporaryPassword);
    }
    officer.updatedAt = now;

    this.db.hasAdminCustomized = true;
    this.addActivity({
      type: 'officer_updated',
      title: `Officer Updated: ${officer.name}`,
      detail: `Account: ${officer.accountStatus} · Availability: ${officer.availability}`,
      severity: 'info',
      actor: adminEmail,
    });
    this.save();
    return { officer: this.sanitizeOfficer(officer) };
  }

  // --- Admin Emergency Contacts ---

  public upsertEmergencyContact(
    adminEmail: string,
    input: {
      id?: string;
      category: EmergencyContact['category'];
      label: string;
      organization: string;
      phone: string;
      notes: string;
      isDemo?: boolean;
    }
  ): EmergencyContact {
    const now = new Date().toISOString();
    if (input.id) {
      const existing = this.db.emergencyContacts.find((c) => c.id === input.id);
      if (existing) {
        existing.category = input.category;
        existing.label = input.label.trim();
        existing.organization = input.organization.trim();
        existing.phone = input.phone.trim();
        existing.notes = input.notes.trim();
        existing.isDemo = input.isDemo ?? false;
        existing.updatedAt = now;
        this.db.hasAdminCustomized = true;
        this.addActivity({
          type: 'contacts_updated',
          title: `Contact Updated: ${existing.label}`,
          detail: `${existing.phone} (${existing.organization})`,
          severity: 'info',
          actor: adminEmail,
        });
        this.save();
        return existing;
      }
    }

    const created: EmergencyContact = {
      id: `CNT-${Date.now()}`,
      category: input.category,
      label: input.label.trim(),
      organization: input.organization.trim(),
      phone: input.phone.trim(),
      notes: input.notes.trim(),
      isDemo: input.isDemo ?? false,
      updatedAt: now,
    };
    this.db.hasAdminCustomized = true;
    this.db.emergencyContacts = [...this.db.emergencyContacts, created];
    this.addActivity({
      type: 'contacts_updated',
      title: `Contact Added: ${created.label}`,
      detail: `${created.phone} (${created.organization})`,
      severity: 'success',
      actor: adminEmail,
    });
    this.save();
    return created;
  }

  public deleteEmergencyContact(id: string, adminEmail: string): boolean {
    const before = this.db.emergencyContacts.length;
    this.db.emergencyContacts = this.db.emergencyContacts.filter(
      (c) => c.id !== id
    );
    if (this.db.emergencyContacts.length === before) return false;
    this.db.hasAdminCustomized = true;
    this.addActivity({
      type: 'contacts_updated',
      title: `Emergency Contact Removed`,
      detail: `Contact ID ${id} deleted from citizen directory.`,
      severity: 'info',
      actor: adminEmail,
    });
    this.save();
    return true;
  }

  // --- Authenticated Rescue Officer Operations ---

  public getRescueDashboardState(officerId: string): RescueDashboardState | null {
    const officer = this.db.officers.find((o) => o.id === officerId);
    if (!officer) return null;

    // Strict officer scoping: expose ONLY SOS requests assigned to this officer.
    const assignedSos = this.db.sosRequests.filter(
      (s) => s.assignedOfficerId === officer.id
    );

    return {
      sectorCenter: this.db.sectorCenter,
      officer: this.sanitizeOfficer(officer),
      sosRequests: assignedSos,
      shelters: this.db.shelters,
      safeZones: this.db.safeZones,
      hazards: this.db.hazards.filter((h) => h.status !== 'rejected'),
      syncLog: this.db.rescueSyncLog
        .filter((e) => e.officerId === officer.id)
        .slice(0, 50),
    };
  }

  public updateOfficerAvailabilityBySelf(
    officerId: string,
    availability: OfficerAvailability
  ): { officer?: RescueOfficerPublic; error?: string } {
    const officer = this.db.officers.find((o) => o.id === officerId);
    if (!officer) return { error: 'Rescue officer not found.' };

    const now = new Date().toISOString();
    officer.availability = availability;
    if (availability === 'off_duty') {
      officer.rescueStatus = 'standby';
    }
    officer.updatedAt = now;
    this.db.hasAdminCustomized = true;

    this.addActivity({
      type: 'officer_updated',
      title: `Responder Availability: ${officer.name}`,
      detail: `Marked ${availability.replace('_', ' ')} from Rescue Portal.`,
      severity: 'info',
      actor: officer.name,
    });
    this.addRescueSyncEvent({
      actionType: 'AVAILABILITY_CHANGE',
      target: 'Administrator Dashboard',
      officer,
      summary: `Availability changed to ${availability.replace('_', ' ')}`,
      payload: { availability, unit: officer.unit ?? officer.id },
    });
    this.save();
    return { officer: this.sanitizeOfficer(officer) };
  }

  public updateOfficerProfileBySelf(
    officerId: string,
    patch: Partial<{ phone: string; radioChannel: string; vehicleType: string }>
  ): { officer?: RescueOfficerPublic; error?: string } {
    const officer = this.db.officers.find((o) => o.id === officerId);
    if (!officer) return { error: 'Rescue officer not found.' };

    if (typeof patch.phone === 'string' && patch.phone.trim()) {
      officer.phone = patch.phone.trim();
    }
    if (typeof patch.radioChannel === 'string' && patch.radioChannel.trim()) {
      officer.radioChannel = patch.radioChannel.trim();
    }
    if (typeof patch.vehicleType === 'string' && patch.vehicleType.trim()) {
      officer.vehicleType = patch.vehicleType.trim();
    }
    officer.updatedAt = new Date().toISOString();
    this.db.hasAdminCustomized = true;

    this.addRescueSyncEvent({
      actionType: 'PROFILE_UPDATE',
      target: 'Administrator Dashboard',
      officer,
      summary: `Updated unit contact & equipment details`,
      payload: {
        phone: officer.phone,
        radioChannel: officer.radioChannel,
        vehicleType: officer.vehicleType,
      },
    });
    this.save();
    return { officer: this.sanitizeOfficer(officer) };
  }

  public updateOfficerLocationBySelf(
    officerId: string,
    coords: { lat: number; lng: number }
  ): { officer?: RescueOfficerPublic; error?: string } {
    const officer = this.db.officers.find((o) => o.id === officerId);
    if (!officer) return { error: 'Rescue officer not found.' };
    if (officer.accountStatus !== 'active') {
      return { error: 'Inactive officer account cannot share location.' };
    }
    if (officer.availability === 'off_duty') {
      return { error: 'Off-duty officers do not broadcast live GPS.' };
    }

    const now = new Date().toISOString();
    officer.lastSharedLocation = {
      lat: coords.lat,
      lng: coords.lng,
      sharedAt: now,
    };
    officer.updatedAt = now;
    this.db.hasAdminCustomized = true;

    this.addRescueSyncEvent({
      actionType: 'LOCATION_UPDATE',
      target: 'Administrator Dashboard',
      officer,
      summary: `Live GPS shared (${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)})`,
      payload: { lat: coords.lat, lng: coords.lng },
    });
    this.save();
    return { officer: this.sanitizeOfficer(officer) };
  }

  public acceptSosByOfficer(
    sosId: string,
    officerId: string
  ): { sos?: SOSRequest; error?: string } {
    const officer = this.db.officers.find((o) => o.id === officerId);
    const sos = this.db.sosRequests.find((s) => s.id === sosId);
    if (!officer || !sos) return { error: 'Assignment not found.' };
    if (sos.assignedOfficerId !== officer.id) {
      return { error: 'This SOS request is not assigned to your account.' };
    }
    if (
      sos.status === 'completed' ||
      sos.status === 'cancelled' ||
      sos.status === 'resolved'
    ) {
      return { error: 'Cannot accept a closed SOS request.' };
    }

    const now = new Date().toISOString();
    if (sos.status === 'assigned' || sos.status === 'unassigned') {
      sos.status = 'acknowledged';
      sos.acceptedAt = now;
    }
    sos.updatedAt = now;
    officer.currentAssignmentId = sos.id;
    if (officer.availability !== 'off_duty') {
      officer.availability = 'busy';
    }
    officer.rescueStatus = 'dispatched';
    officer.updatedAt = now;
    this.db.hasAdminCustomized = true;

    this.addActivity({
      type: 'sos_updated',
      title: `Assignment Accepted (${sos.id})`,
      detail: `${officer.name} accepted dispatch for ${sos.citizenName || 'Citizen'} (${sos.peopleCount} people).`,
      severity: 'info',
      actor: officer.name,
    });
    this.addRescueSyncEvent({
      actionType: 'ACCEPT_REQUEST',
      target: 'Administrator Dashboard',
      officer,
      requestId: sos.id,
      summary: `Accepted rescue assignment ${sos.id} (${sos.citizenName || 'Citizen'})`,
      payload: { requestId: sos.id, status: 'Accepted' },
    });
    this.save();
    return { sos };
  }

  public rejectSosByOfficer(
    sosId: string,
    officerId: string,
    reason: string
  ): { sos?: SOSRequest; error?: string } {
    const officer = this.db.officers.find((o) => o.id === officerId);
    const sos = this.db.sosRequests.find((s) => s.id === sosId);
    if (!officer || !sos) return { error: 'Assignment not found.' };
    if (sos.assignedOfficerId !== officer.id) {
      return { error: 'This SOS request is not assigned to your account.' };
    }
    if (sos.status !== 'assigned' && sos.status !== 'acknowledged') {
      return { error: 'Only newly assigned SOS requests can be rejected.' };
    }

    const now = new Date().toISOString();
    const cleanReason = reason.trim();
    sos.assignedOfficerId = null;
    sos.assignedOfficerName = null;
    sos.status = 'unassigned';
    sos.rejectionReason = cleanReason;
    sos.updatedAt = now;

    this.syncOfficerAssignmentState(officer, now);
    this.db.hasAdminCustomized = true;

    this.addActivity({
      type: 'sos_updated',
      title: `SOS ${sos.id} Rejected — Reassignment Needed`,
      detail: `${officer.name} returned dispatch: "${cleanReason}"`,
      severity: 'warning',
      actor: officer.name,
    });
    this.addRescueSyncEvent({
      actionType: 'REJECT_REQUEST',
      target: 'Administrator Dashboard',
      officer,
      requestId: sos.id,
      summary: `Rejected ${sos.id} — returned for administrator reassignment`,
      payload: { requestId: sos.id, reason: cleanReason },
    });
    this.save();
    return { sos };
  }

  public startSosRescueByOfficer(
    sosId: string,
    officerId: string
  ): { sos?: SOSRequest; error?: string } {
    const officer = this.db.officers.find((o) => o.id === officerId);
    const sos = this.db.sosRequests.find((s) => s.id === sosId);
    if (!officer || !sos) return { error: 'Assignment not found.' };
    if (sos.assignedOfficerId !== officer.id) {
      return { error: 'This SOS request is not assigned to your account.' };
    }
    if (sos.status !== 'acknowledged' && sos.status !== 'assigned') {
      return { error: 'SOS must be accepted before starting rescue.' };
    }

    const now = new Date().toISOString();
    sos.status = 'en_route';
    sos.rescueStartedAt = now;
    sos.updatedAt = now;

    officer.currentAssignmentId = sos.id;
    if (officer.availability !== 'off_duty') {
      officer.availability = 'busy';
    }
    officer.rescueStatus = 'on_site';
    officer.updatedAt = now;
    this.db.hasAdminCustomized = true;

    this.addActivity({
      type: 'sos_updated',
      title: `Rescue In Progress (${sos.id})`,
      detail: `${officer.name} is actively en route / executing rescue for ${sos.citizenName || 'Citizen'}.`,
      severity: 'info',
      actor: officer.name,
    });
    this.addRescueSyncEvent({
      actionType: 'START_RESCUE',
      target: 'Both',
      officer,
      requestId: sos.id,
      summary: `Started rescue operation for ${sos.id}`,
      payload: { requestId: sos.id, status: 'Rescue In Progress' },
    });
    this.save();
    return { sos };
  }

  public reportInaccessibleByOfficer(
    sosId: string,
    officerId: string,
    reason: string
  ): { sos?: SOSRequest; error?: string } {
    const officer = this.db.officers.find((o) => o.id === officerId);
    const sos = this.db.sosRequests.find((s) => s.id === sosId);
    if (!officer || !sos) return { error: 'Assignment not found.' };
    if (sos.assignedOfficerId !== officer.id) {
      return { error: 'This SOS request is not assigned to your account.' };
    }
    if (
      sos.status === 'completed' ||
      sos.status === 'cancelled' ||
      sos.status === 'resolved'
    ) {
      return { error: 'Closed SOS requests cannot be marked inaccessible.' };
    }

    const now = new Date().toISOString();
    const cleanReason = reason.trim();
    sos.assignedOfficerId = null;
    sos.assignedOfficerName = null;
    sos.status = 'unassigned';
    sos.priority = 'critical';
    sos.inaccessibleReason = cleanReason;
    sos.updatedAt = now;

    this.syncOfficerAssignmentState(officer, now);
    this.db.hasAdminCustomized = true;

    this.addActivity({
      type: 'sos_updated',
      title: `Inaccessible Alert (${sos.id}) — Specialized Rescue Required`,
      detail: `${officer.name} reported location inaccessible: "${cleanReason}"`,
      severity: 'critical',
      actor: officer.name,
    });
    this.addRescueSyncEvent({
      actionType: 'REPORT_INACCESSIBLE',
      target: 'Administrator Dashboard',
      officer,
      requestId: sos.id,
      summary: `Reported ${sos.id} inaccessible — specialized support requested`,
      payload: { requestId: sos.id, reason: cleanReason },
    });
    this.save();
    return { sos };
  }

  public completeSosByOfficer(
    sosId: string,
    officerId: string
  ): { sos?: SOSRequest; error?: string } {
    const officer = this.db.officers.find((o) => o.id === officerId);
    const sos = this.db.sosRequests.find((s) => s.id === sosId);
    if (!officer || !sos) return { error: 'Assignment not found.' };
    if (sos.assignedOfficerId !== officer.id) {
      return { error: 'This SOS request is not assigned to your account.' };
    }
    if (
      sos.status === 'completed' ||
      sos.status === 'cancelled' ||
      sos.status === 'resolved'
    ) {
      return { error: 'SOS request is already closed.' };
    }

    const now = new Date().toISOString();
    sos.status = 'completed';
    sos.completedAt = now;
    sos.updatedAt = now;

    this.syncOfficerAssignmentState(officer, now);
    this.db.hasAdminCustomized = true;

    this.addActivity({
      type: 'sos_updated',
      title: `Citizen Rescued (${sos.id})`,
      detail: `${officer.name} completed rescue for ${sos.citizenName || 'Citizen'} (${sos.peopleCount} people).`,
      severity: 'success',
      actor: officer.name,
    });
    this.addRescueSyncEvent({
      actionType: 'MARK_RESCUED',
      target: 'Both',
      officer,
      requestId: sos.id,
      summary: `Marked ${sos.id} (${sos.citizenName || 'Citizen'}) as Rescued`,
      payload: {
        requestId: sos.id,
        status: 'Rescued',
        peopleRescued: sos.peopleCount,
      },
    });
    this.save();
    return { sos };
  }

  public reportHazardByOfficer(
    officerId: string,
    input: {
      sosId?: string;
      type: HazardType;
      severity: HazardSeverity;
      title: string;
      description: string;
      lat: number;
      lng: number;
    }
  ): { hazard?: HazardReport; error?: string } {
    const officer = this.db.officers.find((o) => o.id === officerId);
    if (!officer) return { error: 'Rescue officer not found.' };

    const now = new Date().toISOString();
    const report: HazardReport = {
      id: `HAZ-${Math.floor(1000 + Math.random() * 9000)}`,
      citizenName: `${officer.name} (${officer.unit ?? officer.id})`,
      type: input.type,
      severity: input.severity,
      title: input.title.trim(),
      description: input.description.trim(),
      lat: input.lat,
      lng: input.lng,
      status: 'verified',
      adminNotes: `Field-verified by Rescue Officer ${officer.name} (${officer.email})`,
      reportedByCitizen: false,
      createdAt: now,
      updatedAt: now,
      verificationHistory: [
        {
          action: 'verified',
          byEmail: officer.email,
          note: input.description.trim() || 'Reported unsafe by field rescue unit',
          previousStatus: 'pending',
          newStatus: 'verified',
          timestamp: now,
        },
      ],
    };

    this.db.hasAdminCustomized = true;
    this.db.hazards = [report, ...this.db.hazards];

    this.addActivity({
      type: 'hazard_verified',
      title: `Field Hazard Verified (${report.id})`,
      detail: `${report.title} · Reported by ${officer.name} (${report.severity})`,
      severity: report.severity === 'critical' ? 'critical' : 'warning',
      actor: officer.name,
    });
    this.addRescueSyncEvent({
      actionType: 'REPORT_ROUTE_UNSAFE',
      target: 'Both',
      officer,
      requestId: input.sosId,
      summary: `Reported road unsafe: ${report.title}`,
      payload: {
        hazardId: report.id,
        severity: report.severity,
        lat: report.lat,
        lng: report.lng,
      },
    });
    this.save();
    return { hazard: report };
  }
}

export const jeevsetuStore = new JeevsetuStore();
