import type {
  Coordinates,
  HazardReport,
  SafeZone,
  Shelter,
} from '../types/citizen';
import type {
  CalculatedRoute,
  RouteStep,
  SectorRoadEdge,
  SectorRoadNode,
} from '../types/rescue';
import { calculateDistanceMeters } from './dijkstraRouting.ts';

export const MODERATE_HAZARD_COST_MULTIPLIER = 2.8;
export const LOW_HAZARD_COST_MULTIPLIER = 1.5;
export const HIGH_HAZARD_COST_MULTIPLIER = 5.5;

export function calculateHaversineMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  return Math.round(
    calculateDistanceMeters({ lat: lat1, lng: lng1 }, { lat: lat2, lng: lng2 })
  );
}

export function formatDistanceKm(meters: number): string {
  if (meters < 1000) {
    return `${Math.round(meters)} m`;
  }
  return `${(meters / 1000).toFixed(2)} km`;
}

function pointToSegmentDistanceMeters(
  p: Coordinates,
  a: Coordinates,
  b: Coordinates
): number {
  const cosLat = Math.cos((a.lat * Math.PI) / 180);
  const px = p.lng * cosLat;
  const py = p.lat;
  const ax = a.lng * cosLat;
  const ay = a.lat;
  const bx = b.lng * cosLat;
  const by = b.lat;

  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;

  if (lenSq === 0) {
    return calculateDistanceMeters(p, a);
  }

  let t = ((px - ax) * dx + (py - ay) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));

  const closest: Coordinates = {
    lat: a.lat + t * (b.lat - a.lat),
    lng: a.lng + t * (b.lng - a.lng),
  };

  return calculateDistanceMeters(p, closest);
}

function getCompassDirection(from: Coordinates, to: Coordinates): string {
  const dx = to.lng - from.lng;
  const dy = to.lat - from.lat;
  const angleDeg = (Math.atan2(dy, dx) * 180) / Math.PI;

  if (angleDeg >= -22.5 && angleDeg < 22.5) return 'east';
  if (angleDeg >= 22.5 && angleDeg < 67.5) return 'northeast';
  if (angleDeg >= 67.5 && angleDeg < 112.5) return 'north';
  if (angleDeg >= 112.5 && angleDeg < 157.5) return 'northwest';
  if (angleDeg >= 157.5 || angleDeg < -157.5) return 'west';
  if (angleDeg >= -157.5 && angleDeg < -112.5) return 'southwest';
  if (angleDeg >= -112.5 && angleDeg < -67.5) return 'south';
  return 'southeast';
}

function getTurnVerb(prev: Coordinates, curr: Coordinates, next: Coordinates): string {
  const v1x = curr.lng - prev.lng;
  const v1y = curr.lat - prev.lat;
  const v2x = next.lng - curr.lng;
  const v2y = next.lat - curr.lat;

  const cross = v1x * v2y - v1y * v2x;
  const dot = v1x * v2x + v1y * v2y;
  const angleDeg = (Math.atan2(cross, dot) * 180) / Math.PI;

  if (Math.abs(angleDeg) < 28) return 'Continue straight onto';
  if (angleDeg < -28) return 'Turn right onto';
  return 'Turn left onto';
}

export function isBlockingHazard(h: HazardReport): boolean {
  return (
    h.type === 'blocked_road' ||
    h.severity === 'critical' ||
    (h.type === 'structural_collapse' && h.severity === 'high')
  );
}

/**
 * Generates an interconnected sector road corridor network centered on sectorCenter,
 * enriched with human-readable street/intersection labels and verified hazard weights.
 * Pending citizen reports are strictly excluded from official routing weights.
 */
export function buildSectorCorridors(
  center: Coordinates,
  hazards: HazardReport[],
  shelters: Shelter[] = [],
  safeZones: SafeZone[] = []
): {
  nodes: SectorRoadNode[];
  nodeMap: Map<string, SectorRoadNode>;
  edges: SectorRoadEdge[];
  adjacency: Map<string, Array<{ to: string; edge: SectorRoadEdge }>>;
  ignoredPendingCount: number;
} {
  const nodes: SectorRoadNode[] = [];
  const nodeMap = new Map<string, SectorRoadNode>();
  const edges: SectorRoadEdge[] = [];
  const adjacency = new Map<string, Array<{ to: string; edge: SectorRoadEdge }>>();

  const gridRows = 6;
  const gridCols = 6;
  const latStep = 0.0038;
  const lngStep = 0.0038 / Math.max(0.3, Math.cos((center.lat * Math.PI) / 180));
  const halfR = (gridRows - 1) / 2;
  const halfC = (gridCols - 1) / 2;

  const rowLabels = ['South 3rd', 'South 2nd', 'South 1st', 'Central', 'North 1st', 'North 2nd'];
  const colLabels = ['West 3rd', 'West 2nd', 'West 1st', 'Civic Ave', 'East 1st', 'East 2nd'];

  for (let r = 0; r < gridRows; r++) {
    for (let c = 0; c < gridCols; c++) {
      const jitterLat = (((r * 7 + c * 13) % 5) - 2) * 0.00022;
      const jitterLng = (((r * 11 + c * 3) % 5) - 2) * 0.00022;
      const lat = center.lat + (r - halfR) * latStep + jitterLat;
      const lng = center.lng + (c - halfC) * lngStep + jitterLng;
      const id = `n_${r}_${c}`;

      let label = `${colLabels[c]} & ${rowLabels[r]}`;
      let landmarkType: SectorRoadNode['landmarkType'] = 'intersection';
      let landmarkCapacity: string | undefined;

      for (const s of shelters) {
        if (calculateDistanceMeters({ lat, lng }, s) <= 220) {
          label = `Near ${s.name}`;
          landmarkType = 'shelter';
          landmarkCapacity = `${Math.max(0, s.capacity - s.occupied)} / ${s.capacity} beds free`;
          break;
        }
      }
      if (landmarkType === 'intersection') {
        for (const z of safeZones) {
          if (calculateDistanceMeters({ lat, lng }, z) <= 220) {
            label = z.name;
            landmarkType = 'safe_zone';
            break;
          }
        }
      }

      const node: SectorRoadNode = {
        id,
        label,
        lat,
        lng,
        landmarkType,
        landmarkCapacity,
      };
      nodes.push(node);
      nodeMap.set(id, node);
      adjacency.set(id, []);
    }
  }

  // Strictly exclude pending/rejected/resolved hazards from official routing
  const verifiedHazards = hazards.filter((h) => h.status === 'verified');
  const ignoredPendingCount = hazards.filter((h) => h.status === 'pending').length;

  const addEdge = (idA: string, idB: string, streetName: string) => {
    const nodeA = nodeMap.get(idA);
    const nodeB = nodeMap.get(idB);
    if (!nodeA || !nodeB) return;

    const distanceMeters = calculateDistanceMeters(nodeA, nodeB);
    let blocked = false;
    let penaltyMultiplier = 1;
    const nearbyHazards: HazardReport[] = [];

    for (const hazard of verifiedHazards) {
      const dist = pointToSegmentDistanceMeters(hazard, nodeA, nodeB);
      if (dist <= 185) {
        nearbyHazards.push(hazard);
        if (isBlockingHazard(hazard)) {
          blocked = true;
        } else if (hazard.severity === 'high') {
          penaltyMultiplier = Math.max(penaltyMultiplier, HIGH_HAZARD_COST_MULTIPLIER);
        } else if (hazard.severity === 'medium') {
          penaltyMultiplier = Math.max(penaltyMultiplier, MODERATE_HAZARD_COST_MULTIPLIER);
        } else {
          penaltyMultiplier = Math.max(penaltyMultiplier, LOW_HAZARD_COST_MULTIPLIER);
        }
      }
    }

    const edge: SectorRoadEdge = {
      id: `${idA}__${idB}`,
      from: idA,
      to: idB,
      streetName,
      distanceMeters,
      baseSpeedKmh: 28,
      blocked,
      penaltyMultiplier,
      nearbyHazards,
    };

    edges.push(edge);
    adjacency.get(idA)?.push({ to: idB, edge });
    adjacency.get(idB)?.push({ to: idA, edge });
  };

  for (let r = 0; r < gridRows; r++) {
    for (let c = 0; c < gridCols; c++) {
      if (c + 1 < gridCols) {
        addEdge(`n_${r}_${c}`, `n_${r}_${c + 1}`, `${rowLabels[r]} Corridor`);
      }
      if (r + 1 < gridRows) {
        addEdge(`n_${r}_${c}`, `n_${r + 1}_${c}`, `${colLabels[c]} Arterial`);
      }
      if (r + 1 < gridRows && c + 1 < gridCols && (r + c) % 2 === 0) {
        addEdge(`n_${r}_${c}`, `n_${r + 1}_${c + 1}`, `Sector Link ${r + 1}-${c + 1}`);
      }
    }
  }

  return { nodes, nodeMap, edges, adjacency, ignoredPendingCount };
}

export function findNearestRoadNode(
  nodes: SectorRoadNode[],
  lat: number,
  lng: number
): SectorRoadNode | null {
  if (nodes.length === 0) return null;
  let nearest = nodes[0];
  let bestDist = Infinity;
  for (const node of nodes) {
    const dist = calculateDistanceMeters({ lat, lng }, node);
    if (dist < bestDist) {
      bestDist = dist;
      nearest = node;
    }
  }
  return nearest;
}

export function findNearestCitizenToPoint<T extends { lat: number; lng: number }>(
  assignments: T[],
  lat: number,
  lng: number
): { assignment: T; distanceMeters: number } | null {
  let best: { assignment: T; distanceMeters: number } | null = null;
  for (const assignment of assignments) {
    const distanceMeters = calculateHaversineMeters(
      lat,
      lng,
      assignment.lat,
      assignment.lng
    );
    if (!best || distanceMeters < best.distanceMeters) {
      best = { assignment, distanceMeters };
    }
  }
  return best;
}

/**
 * Computes offline / corridor Dijkstra safe route with turn-by-turn steps
 * and hazard avoidance audit.
 */
export function calculateOfflineDijkstraRescueRoute(
  origin: Coordinates,
  destination: Coordinates,
  hazards: HazardReport[],
  sectorCenter: Coordinates,
  shelters: Shelter[] = [],
  safeZones: SafeZone[] = [],
  timestampIso: string = new Date().toISOString()
): CalculatedRoute {
  const { nodes, nodeMap, edges, adjacency, ignoredPendingCount } =
    buildSectorCorridors(sectorCenter, hazards, shelters, safeZones);

  const verifiedHazards = hazards.filter((h) => h.status === 'verified');
  const startNode = findNearestRoadNode(nodes, origin.lat, origin.lng);
  const endNode = findNearestRoadNode(nodes, destination.lat, destination.lng);

  if (!startNode || !endNode) {
    return {
      reachable: false,
      safetyStatus: 'no_safe_route',
      safetyLabel: 'No Safe Route Available',
      path: [],
      edgeIds: [],
      totalDistanceMeters: 0,
      estimatedTimeMinutes: null,
      steps: [],
      hazardsOnRoute: [],
      hazardsAvoided: verifiedHazards,
      ignoredPendingReportsCount: ignoredPendingCount,
      routeSource: 'offline-dijkstra',
      calculatedAt: timestampIso,
      warningMessage: 'Road network unavailable for this sector.',
    };
  }

  if (calculateDistanceMeters(origin, destination) < 35) {
    return {
      reachable: true,
      safetyStatus: 'safe',
      safetyLabel: 'At Citizen Location',
      path: [origin, destination],
      edgeIds: [],
      totalDistanceMeters: Math.round(calculateDistanceMeters(origin, destination)),
      estimatedTimeMinutes: 1,
      steps: [
        {
          stepNumber: 1,
          edgeId: 'arrival',
          streetName: startNode.label,
          instruction: `You are within immediate reach of the citizen near ${startNode.label}.`,
          distanceMeters: Math.round(calculateDistanceMeters(origin, destination)),
          estimatedSeconds: 30,
        },
      ],
      hazardsOnRoute: [],
      hazardsAvoided: verifiedHazards,
      ignoredPendingReportsCount: ignoredPendingCount,
      routeSource: 'offline-dijkstra',
      calculatedAt: timestampIso,
    };
  }

  const dist = new Map<string, number>();
  const prevNode = new Map<string, string>();
  const prevEdge = new Map<string, SectorRoadEdge>();
  const unvisited = new Set<string>(nodes.map((n) => n.id));

  for (const n of nodes) dist.set(n.id, Infinity);
  dist.set(startNode.id, 0);

  while (unvisited.size > 0) {
    let currentId: string | null = null;
    let smallestCost = Infinity;

    for (const candidate of unvisited) {
      const d = dist.get(candidate) ?? Infinity;
      if (d < smallestCost) {
        smallestCost = d;
        currentId = candidate;
      }
    }

    if (currentId === null || smallestCost === Infinity) break;
    if (currentId === endNode.id) break;

    unvisited.delete(currentId);
    const neighbors = adjacency.get(currentId) ?? [];

    for (const neighbor of neighbors) {
      if (!unvisited.has(neighbor.to) || neighbor.edge.blocked) continue;
      const altCost =
        smallestCost +
        neighbor.edge.distanceMeters * neighbor.edge.penaltyMultiplier;
      if (altCost < (dist.get(neighbor.to) ?? Infinity)) {
        dist.set(neighbor.to, altCost);
        prevNode.set(neighbor.to, currentId);
        prevEdge.set(neighbor.to, neighbor.edge);
      }
    }
  }

  if (startNode.id !== endNode.id && !prevNode.has(endNode.id)) {
    return {
      reachable: false,
      safetyStatus: 'no_safe_route',
      safetyLabel: 'No Safe Route Available',
      path: [],
      edgeIds: [],
      totalDistanceMeters: 0,
      estimatedTimeMinutes: null,
      steps: [],
      hazardsOnRoute: [],
      hazardsAvoided: verifiedHazards.filter(
        (h) => isBlockingHazard(h) || h.severity === 'high'
      ),
      ignoredPendingReportsCount: ignoredPendingCount,
      routeSource: 'offline-dijkstra',
      calculatedAt: timestampIso,
      warningMessage:
        'All connecting road corridors are blocked by verified hazards. Report location inaccessible if boat or airlift rescue is needed.',
    };
  }

  const pathNodes: SectorRoadNode[] = [];
  const pathEdges: Array<{
    from: SectorRoadNode;
    to: SectorRoadNode;
    edge: SectorRoadEdge;
  }> = [];

  let cursor: string | undefined = endNode.id;
  while (cursor) {
    const node = nodeMap.get(cursor);
    if (node) pathNodes.unshift(node);
    const parent = prevNode.get(cursor);
    const edge = prevEdge.get(cursor);
    if (parent && edge) {
      const pNode = nodeMap.get(parent);
      if (pNode && node) {
        pathEdges.unshift({ from: pNode, to: node, edge });
      }
    }
    cursor = parent;
  }

  const fullPath: Coordinates[] = [
    origin,
    ...pathNodes.map((n) => ({ lat: n.lat, lng: n.lng })),
    destination,
  ];

  let totalDistanceMeters =
    calculateDistanceMeters(origin, startNode) +
    calculateDistanceMeters(endNode, destination);
  let totalSeconds = totalDistanceMeters / 7.5; // ~27 km/h emergency response speed
  const hazardsOnRouteMap = new Map<string, HazardReport>();
  const steps: RouteStep[] = [];

  for (let i = 0; i < pathEdges.length; i++) {
    const seg = pathEdges[i];
    totalDistanceMeters += seg.edge.distanceMeters;
    const speedFactor = seg.edge.penaltyMultiplier > 1 ? 0.55 : 1;
    const segSeconds = seg.edge.distanceMeters / (7.5 * speedFactor);
    totalSeconds += segSeconds;

    let cautionHazard: HazardReport | undefined;
    for (const h of seg.edge.nearbyHazards) {
      hazardsOnRouteMap.set(h.id, h);
      if (!cautionHazard) cautionHazard = h;
    }

    let instruction: string;
    if (i === 0) {
      const dir = getCompassDirection(seg.from, seg.to);
      instruction = `Head ${dir} on ${seg.edge.streetName} toward ${seg.to.label}`;
    } else {
      const turnVerb = getTurnVerb(pathEdges[i - 1].from, seg.from, seg.to);
      instruction = `${turnVerb} ${seg.edge.streetName} toward ${seg.to.label}`;
    }

    steps.push({
      stepNumber: i + 1,
      edgeId: seg.edge.id,
      streetName: seg.edge.streetName,
      instruction,
      distanceMeters: Math.round(seg.edge.distanceMeters),
      estimatedSeconds: Math.round(segSeconds),
      cautionHazard,
    });
  }

  if (steps.length === 0) {
    steps.push({
      stepNumber: 1,
      edgeId: 'direct-approach',
      streetName: endNode.label,
      instruction: `Proceed directly to citizen location near ${endNode.label}`,
      distanceMeters: Math.round(totalDistanceMeters),
      estimatedSeconds: Math.round(totalSeconds),
    });
  }

  const hazardsOnRoute = Array.from(hazardsOnRouteMap.values());
  const onRouteIds = new Set(hazardsOnRoute.map((h) => h.id));
  const hazardsAvoided = verifiedHazards.filter((h) => !onRouteIds.has(h.id));

  const hasCaution = hazardsOnRoute.length > 0;
  const safetyStatus = hasCaution ? 'caution' : 'safe';
  const safetyLabel = hasCaution
    ? 'Caution — Hazard Nearby'
    : 'Safe (Verified Roads)';

  // Ensure edges list isn't unused in static checks
  void edges;

  return {
    reachable: true,
    safetyStatus,
    safetyLabel,
    path: fullPath,
    edgeIds: pathEdges.map((p) => p.edge.id),
    totalDistanceMeters: Math.round(totalDistanceMeters),
    estimatedTimeMinutes: Math.max(1, Math.ceil(totalSeconds / 60)),
    steps,
    hazardsOnRoute,
    hazardsAvoided,
    ignoredPendingReportsCount: ignoredPendingCount,
    routeSource: 'offline-dijkstra',
    calculatedAt: timestampIso,
  };
}

interface OsrmStep {
  distance: number;
  duration: number;
  name?: string;
  maneuver?: {
    type?: string;
    modifier?: string;
  };
}

interface OsrmRoute {
  distance: number;
  duration: number;
  geometry: {
    coordinates: Array<[number, number]>;
  };
  legs?: Array<{
    steps?: OsrmStep[];
  }>;
}

interface OsrmResponse {
  code: string;
  routes?: OsrmRoute[];
}

function formatOsrmInstruction(step: OsrmStep): string {
  const street = step.name?.trim() ? step.name.trim() : 'road corridor';
  const mType = step.maneuver?.type ?? 'continue';
  const mod = step.maneuver?.modifier ? step.maneuver.modifier.replace('_', ' ') : '';

  if (mType === 'depart') {
    return `Depart ${mod ? `heading ${mod} ` : ''}onto ${street}`;
  }
  if (mType === 'arrive') {
    return `Arrive at citizen SOS location`;
  }
  if (mType === 'turn' || mType === 'end of road' || mType === 'fork') {
    return `Turn ${mod || 'onto'} ${street}`;
  }
  if (mType === 'roundabout' || mType === 'rotary') {
    return `Enter roundabout onto ${street}`;
  }
  return `Continue ${mod ? `${mod} ` : ''}on ${street}`;
}

function evaluateStreetPath(
  path: Coordinates[],
  verifiedHazards: HazardReport[]
): {
  blockedHits: HazardReport[];
  cautionHits: HazardReport[];
  scorePenalty: number;
} {
  const blockedHits: HazardReport[] = [];
  const cautionHits: HazardReport[] = [];

  for (const hazard of verifiedHazards) {
    let minDist = Infinity;
    for (let i = 0; i < path.length - 1; i++) {
      const d = pointToSegmentDistanceMeters(hazard, path[i], path[i + 1]);
      if (d < minDist) minDist = d;
    }

    if (isBlockingHazard(hazard) && minDist <= 95) {
      blockedHits.push(hazard);
    } else if (minDist <= 85) {
      cautionHits.push(hazard);
    }
  }

  return {
    blockedHits,
    cautionHits,
    scorePenalty: blockedHits.length * 100000 + cautionHits.length * 2500,
  };
}

function buildPerpendicularDetours(
  origin: Coordinates,
  destination: Coordinates,
  hazard: Coordinates,
  offsetMeters = 300
): [Coordinates, Coordinates] {
  const cosLat = Math.max(0.3, Math.cos((hazard.lat * Math.PI) / 180));
  const dx = (destination.lng - origin.lng) * cosLat;
  const dy = destination.lat - origin.lat;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;

  const dLat = (ny * offsetMeters) / 111320;
  const dLng = (nx * offsetMeters) / (111320 * cosLat);

  return [
    { lat: hazard.lat + dLat, lng: hazard.lng + dLng },
    { lat: hazard.lat - dLat, lng: hazard.lng - dLng },
  ];
}

async function queryOsrm(
  waypoints: Coordinates[],
  signal?: AbortSignal,
  alternatives = true
): Promise<OsrmRoute[]> {
  const coordStr = waypoints.map((p) => `${p.lng},${p.lat}`).join(';');
  const url = `https://router.project-osrm.org/route/v1/driving/${coordStr}?overview=full&geometries=geojson&steps=true&alternatives=${alternatives ? 'true' : 'false'}`;

  const res = await fetch(url, { signal });
  if (!res.ok) return [];
  const data = (await res.json()) as OsrmResponse;
  if (data.code !== 'Ok' || !data.routes?.length) return [];
  return data.routes;
}

/**
 * Computes a street-accurate safe rescue route via OSRM when online, evaluating all
 * candidate paths and detours against verified hazards. Seamlessly falls back to
 * offline Dijkstra road-corridor routing when offline or unreachable.
 */
export async function fetchStreetSafeRescueRoute(
  origin: Coordinates,
  destination: Coordinates,
  hazards: HazardReport[],
  sectorCenter: Coordinates,
  shelters: Shelter[] = [],
  safeZones: SafeZone[] = [],
  signal?: AbortSignal
): Promise<CalculatedRoute> {
  const offlineFallback = calculateOfflineDijkstraRescueRoute(
    origin,
    destination,
    hazards,
    sectorCenter,
    shelters,
    safeZones
  );

  const verifiedHazards = hazards.filter((h) => h.status === 'verified');
  const ignoredPendingCount = hazards.filter((h) => h.status === 'pending').length;

  try {
    const primaryRoutes = await queryOsrm([origin, destination], signal, true);
    if (!primaryRoutes.length) return offlineFallback;

    const candidates: Array<{
      route: OsrmRoute;
      path: Coordinates[];
      blockedHits: HazardReport[];
      cautionHits: HazardReport[];
      totalScore: number;
    }> = [];

    const pushRoute = (r: OsrmRoute) => {
      const pts: Coordinates[] = r.geometry.coordinates.map(([lng, lat]) => ({
        lat,
        lng,
      }));
      if (!pts.length) return null;
      const fullPath: Coordinates[] = [origin, ...pts, destination];
      const ev = evaluateStreetPath(fullPath, verifiedHazards);
      candidates.push({
        route: r,
        path: fullPath,
        blockedHits: ev.blockedHits,
        cautionHits: ev.cautionHits,
        totalScore: r.distance + ev.scorePenalty,
      });
      return ev;
    };

    let firstBlocked: HazardReport | null = null;
    for (const r of primaryRoutes) {
      const ev = pushRoute(r);
      if (ev && ev.blockedHits.length > 0 && !firstBlocked) {
        firstBlocked = ev.blockedHits[0];
      }
    }

    const hasClean = candidates.some((c) => c.blockedHits.length === 0);
    if (!hasClean && firstBlocked) {
      const [detourA, detourB] = buildPerpendicularDetours(
        origin,
        destination,
        firstBlocked,
        320
      );
      const detours = await Promise.allSettled([
        queryOsrm([origin, detourA, destination], signal, false),
        queryOsrm([origin, detourB, destination], signal, false),
      ]);
      for (const res of detours) {
        if (res.status === 'fulfilled') {
          for (const r of res.value) pushRoute(r);
        }
      }
    }

    if (!candidates.length) return offlineFallback;

    candidates.sort((a, b) => a.totalScore - b.totalScore);
    const best = candidates[0];

    // If every real-street path hits a confirmed blocked road while Dijkstra found a corridor detour, prefer the clean Dijkstra path
    if (best.blockedHits.length > 0 && offlineFallback.reachable) {
      return offlineFallback;
    }

    const rawSteps = best.route.legs?.flatMap((leg) => leg.steps ?? []) ?? [];
    const steps: RouteStep[] = rawSteps.map((s, idx) => ({
      stepNumber: idx + 1,
      edgeId: `osrm-step-${idx + 1}`,
      streetName: s.name?.trim() || 'Sector Road',
      instruction: formatOsrmInstruction(s),
      distanceMeters: Math.round(s.distance),
      estimatedSeconds: Math.round(s.duration),
    }));

    if (steps.length === 0) {
      steps.push(...offlineFallback.steps);
    }

    const hazardsOnRoute = [...best.blockedHits, ...best.cautionHits];
    const onRouteIds = new Set(hazardsOnRoute.map((h) => h.id));
    const hazardsAvoided = verifiedHazards.filter((h) => !onRouteIds.has(h.id));
    const hasCaution = hazardsOnRoute.length > 0;

    return {
      reachable: true,
      safetyStatus: hasCaution ? 'caution' : 'safe',
      safetyLabel: hasCaution
        ? 'Caution — Verified Hazard Nearby'
        : 'Safe (Verified Street Route)',
      path: best.path,
      edgeIds: offlineFallback.edgeIds,
      totalDistanceMeters: Math.round(best.route.distance),
      estimatedTimeMinutes: Math.max(
        1,
        Math.ceil(Math.max(best.route.duration, best.route.distance / 8.5) / 60)
      ),
      steps,
      hazardsOnRoute,
      hazardsAvoided,
      ignoredPendingReportsCount: ignoredPendingCount,
      routeSource: 'street',
      calculatedAt: new Date().toISOString(),
    };
  } catch {
    return offlineFallback;
  }
}
