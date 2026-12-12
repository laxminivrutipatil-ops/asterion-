import type {
  Coordinates,
  HazardReport,
  SafeZone,
  Shelter,
} from '../types/citizen';

// Default emergency fallback sector (Mumbai Central Civic Grid) used ONLY when browser GPS permission is unavailable
export const FALLBACK_SECTOR_CENTER: Coordinates = {
  lat: 19.076,
  lng: 72.8777,
};

export const FALLBACK_SECTOR_LABEL = 'Mumbai Central Emergency Sector';

function offsetCoords(
  center: Coordinates,
  dLatMeters: number,
  dLngMeters: number
): Coordinates {
  const latOffset = dLatMeters / 111320;
  const lngOffset =
    dLngMeters / (111320 * Math.max(0.3, Math.cos((center.lat * Math.PI) / 180)));
  return {
    lat: Number((center.lat + latOffset).toFixed(6)),
    lng: Number((center.lng + lngOffset).toFixed(6)),
  };
}

export function generateSectorShelters(center: Coordinates): Shelter[] {
  const p1 = offsetCoords(center, 620, -480);
  const p2 = offsetCoords(center, -540, 720);
  const p3 = offsetCoords(center, 880, 610);
  const p4 = offsetCoords(center, -810, -520);
  const p5 = offsetCoords(center, 190, 960);

  return [
    {
      id: 'shelter-civic-hall',
      name: 'Municipal Relief Hall & Medical Camp',
      address: 'Sector 2 Civic Ground, Elevated Wing',
      lat: p1.lat,
      lng: p1.lng,
      capacity: 320,
      occupied: 184,
      status: 'open',
      facilities: ['First Aid', 'Drinking Water', 'Backup Power', 'Dry Rations'],
      contactPhone: '1077',
      elevationNote: '2nd floor flood-safe elevation',
    },
    {
      id: 'shelter-high-school',
      name: 'Government Polytechnic Relief Center',
      address: 'East Arterial Road, Block B',
      lat: p2.lat,
      lng: p2.lng,
      capacity: 450,
      occupied: 392,
      status: 'limited',
      facilities: ['Medical Unit', 'Water', 'Charging Station', 'Sanitation'],
      contactPhone: '1070',
      elevationNote: 'Reinforced multi-story assembly hall',
    },
    {
      id: 'shelter-sports-complex',
      name: 'District Indoor Stadium Shelter',
      address: 'North Ring Road, Gate 3',
      lat: p3.lat,
      lng: p3.lng,
      capacity: 600,
      occupied: 215,
      status: 'open',
      facilities: ['Triage Desk', 'Food Kitchen', 'Blankets', 'Family Zones'],
      contactPhone: '112',
      elevationNote: 'Raised plinth drainage perimeter',
    },
    {
      id: 'shelter-community-hub',
      name: 'South Ward Community Shelter',
      address: 'Station Avenue, Ward 14',
      lat: p4.lat,
      lng: p4.lng,
      capacity: 180,
      occupied: 180,
      status: 'full',
      facilities: ['Water', 'Emergency Radio'],
      contactPhone: '1077',
      elevationNote: 'At maximum occupancy — redirect advised',
    },
    {
      id: 'shelter-college-annex',
      name: 'Science College Safe Annex',
      address: 'University Crossroad, East Wing',
      lat: p5.lat,
      lng: p5.lng,
      capacity: 260,
      occupied: 94,
      status: 'open',
      facilities: ['Drinking Water', 'Solar Backup', 'Accessibility Ramp'],
      contactPhone: '1070',
      elevationNote: 'Elevated campus terrace access',
    },
  ];
}

export function generateSectorSafeZones(center: Coordinates): SafeZone[] {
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

export function generateSectorVerifiedHazards(center: Coordinates): HazardReport[] {
  const h1 = offsetCoords(center, 290, -210);
  const h2 = offsetCoords(center, -240, 310);
  const h3 = offsetCoords(center, 410, 260);
  const h4 = offsetCoords(center, -460, -220);

  const now = Date.now();
  return [
    {
      id: 'hazard-seed-1',
      type: 'blocked_road',
      severity: 'critical',
      title: 'Underpass Submergence — Road Blocked',
      description:
        'Waist-deep waterlogging beneath railway culvert. Vehicles and pedestrians strictly advised to detour.',
      lat: h1.lat,
      lng: h1.lng,
      status: 'verified',
      reportedByCitizen: false,
      createdAt: new Date(now - 42 * 60 * 1000).toISOString(),
    },
    {
      id: 'hazard-seed-2',
      type: 'power_line',
      severity: 'high',
      title: 'Downed High-Tension Line',
      description:
        'Utility pole tilted across east lane near junction. Keep 20m clearance until power grid isolation is confirmed.',
      lat: h2.lat,
      lng: h2.lng,
      status: 'verified',
      reportedByCitizen: false,
      createdAt: new Date(now - 28 * 60 * 1000).toISOString(),
    },
    {
      id: 'hazard-seed-3',
      type: 'fallen_tree',
      severity: 'medium',
      title: 'Fallen Banyan Tree — Single Lane Passable',
      description:
        'Large branch obstructing northbound carriageway. Foot passage available along sidewalk.',
      lat: h3.lat,
      lng: h3.lng,
      status: 'verified',
      reportedByCitizen: false,
      createdAt: new Date(now - 65 * 60 * 1000).toISOString(),
    },
    {
      id: 'hazard-seed-4',
      type: 'waterlogging',
      severity: 'high',
      title: 'Severe Storm Drain Overflow',
      description:
        'Fast-moving surface runoff across South Ward crossroad. Avoid low-lying footpaths.',
      lat: h4.lat,
      lng: h4.lng,
      status: 'verified',
      reportedByCitizen: false,
      createdAt: new Date(now - 18 * 60 * 1000).toISOString(),
    },
  ];
}
