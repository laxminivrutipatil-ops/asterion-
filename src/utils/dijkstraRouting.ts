import type {
  Coordinates,
  HazardReport,
  RoadEdge,
  RoadNode,
  SafeRouteResult,
  Shelter,
} from '../types/citizen';

const EARTH_RADIUS_METERS = 6371000;

export function calculateDistanceMeters(a: Coordinates, b: Coordinates): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);

  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat + Math.cos(lat1) * Math.cos(lat2) * sinLng * sinLng;
  return 2 * EARTH_RADIUS_METERS * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function formatDistance(meters: number): string {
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

export interface RoadNetwork {
  nodes: Map<string, RoadNode>;
  edges: RoadEdge[];
  adjacency: Map<string, RoadEdge[]>;
}

/**
 * Generates an interconnected local road network around the sector center
 * and applies hazard weights (blocking or risk penalties) to affected segments.
 */
export function buildRoadNetwork(
  center: Coordinates,
  hazards: HazardReport[]
): RoadNetwork {
  const nodes = new Map<string, RoadNode>();
  const edges: RoadEdge[] = [];
  const adjacency = new Map<string, RoadEdge[]>();

  const gridRows = 6;
  const gridCols = 6;
  const latStep = 0.0038;
  const lngStep = 0.0038 / Math.max(0.3, Math.cos((center.lat * Math.PI) / 180));

  const halfR = (gridRows - 1) / 2;
  const halfC = (gridCols - 1) / 2;

  for (let r = 0; r < gridRows; r++) {
    for (let c = 0; c < gridCols; c++) {
      const jitterLat = (((r * 7 + c * 13) % 5) - 2) * 0.00022;
      const jitterLng = (((r * 11 + c * 3) % 5) - 2) * 0.00022;
      const id = `n_${r}_${c}`;
      nodes.set(id, {
        id,
        lat: center.lat + (r - halfR) * latStep + jitterLat,
        lng: center.lng + (c - halfC) * lngStep + jitterLng,
      });
      adjacency.set(id, []);
    }
  }

  const activeHazards = hazards.filter((h) => h.status === 'verified');

  const addBidirectionalEdge = (idA: string, idB: string) => {
    const nodeA = nodes.get(idA);
    const nodeB = nodes.get(idB);
    if (!nodeA || !nodeB) return;

    const distanceMeters = calculateDistanceMeters(nodeA, nodeB);
    let blocked = false;
    let penaltyMultiplier = 1;
    const nearbyHazardIds: string[] = [];

    for (const hazard of activeHazards) {
      const dist = pointToSegmentDistanceMeters(hazard, nodeA, nodeB);
      if (dist <= 185) {
        nearbyHazardIds.push(hazard.id);
        if (
          hazard.type === 'blocked_road' ||
          hazard.severity === 'critical' ||
          (hazard.type === 'structural_collapse' && hazard.severity === 'high')
        ) {
          blocked = true;
        } else if (hazard.severity === 'high') {
          penaltyMultiplier = Math.max(penaltyMultiplier, 5.5);
        } else if (hazard.severity === 'medium') {
          penaltyMultiplier = Math.max(penaltyMultiplier, 2.8);
        } else {
          penaltyMultiplier = Math.max(penaltyMultiplier, 1.5);
        }
      }
    }

    const forward: RoadEdge = {
      id: `${idA}__${idB}`,
      from: idA,
      to: idB,
      distanceMeters,
      blocked,
      penaltyMultiplier,
      nearbyHazardIds,
    };
    const reverse: RoadEdge = {
      id: `${idB}__${idA}`,
      from: idB,
      to: idA,
      distanceMeters,
      blocked,
      penaltyMultiplier,
      nearbyHazardIds,
    };

    edges.push(forward);
    adjacency.get(idA)?.push(forward);
    adjacency.get(idB)?.push(reverse);
  };

  for (let r = 0; r < gridRows; r++) {
    for (let c = 0; c < gridCols; c++) {
      if (c + 1 < gridCols) {
        addBidirectionalEdge(`n_${r}_${c}`, `n_${r}_${c + 1}`);
      }
      if (r + 1 < gridRows) {
        addBidirectionalEdge(`n_${r}_${c}`, `n_${r + 1}_${c}`);
      }
      if (r + 1 < gridRows && c + 1 < gridCols && (r + c) % 2 === 0) {
        addBidirectionalEdge(`n_${r}_${c}`, `n_${r + 1}_${c + 1}`);
      }
    }
  }

  return { nodes, edges, adjacency };
}

function findNearestNodeId(
  point: Coordinates,
  nodes: Map<string, RoadNode>
): string | null {
  let bestId: string | null = null;
  let bestDist = Infinity;
  for (const [id, node] of nodes.entries()) {
    const dist = calculateDistanceMeters(point, node);
    if (dist < bestDist) {
      bestDist = dist;
      bestId = id;
    }
  }
  return bestId;
}

/**
 * Offline / local Dijkstra hazard-aware safe routing fallback.
 */
export function computeDijkstraSafeRoute(
  origin: Coordinates,
  shelter: Shelter,
  hazards: HazardReport[],
  sectorCenter: Coordinates
): SafeRouteResult {
  const network = buildRoadNetwork(sectorCenter, hazards);
  const startId = findNearestNodeId(origin, network.nodes);
  const endId = findNearestNodeId(shelter, network.nodes);

  if (!startId || !endId) {
    const directDist = calculateDistanceMeters(origin, shelter);
    return {
      shelterId: shelter.id,
      shelterName: shelter.name,
      path: [origin, { lat: shelter.lat, lng: shelter.lng }],
      totalDistanceMeters: directDist,
      estimatedWalkMinutes: Math.max(1, Math.round(directDist / 75)),
      avoidedHazardsCount: 0,
      isReachable: true,
      hasCautionSegments: false,
      routeSource: 'offline-dijkstra',
    };
  }

  const dist = new Map<string, number>();
  const prev = new Map<string, string | null>();
  const edgeUsed = new Map<string, RoadEdge | null>();
  const unvisited = new Set<string>();

  for (const id of network.nodes.keys()) {
    dist.set(id, Infinity);
    prev.set(id, null);
    edgeUsed.set(id, null);
    unvisited.add(id);
  }
  dist.set(startId, 0);

  while (unvisited.size > 0) {
    let currentId: string | null = null;
    let smallestDist = Infinity;

    for (const id of unvisited) {
      const d = dist.get(id) ?? Infinity;
      if (d < smallestDist) {
        smallestDist = d;
        currentId = id;
      }
    }

    if (currentId === null || smallestDist === Infinity) break;
    if (currentId === endId) break;

    unvisited.delete(currentId);
    const neighbors = network.adjacency.get(currentId) ?? [];

    for (const edge of neighbors) {
      if (!unvisited.has(edge.to) || edge.blocked) continue;
      const weightedCost = edge.distanceMeters * edge.penaltyMultiplier;
      const alt = smallestDist + weightedCost;
      if (alt < (dist.get(edge.to) ?? Infinity)) {
        dist.set(edge.to, alt);
        prev.set(edge.to, currentId);
        edgeUsed.set(edge.to, edge);
      }
    }
  }

  const pathNodes: Coordinates[] = [];
  let totalDistanceMeters = 0;
  let hasCautionSegments = false;

  if ((dist.get(endId) ?? Infinity) === Infinity) {
    return {
      shelterId: shelter.id,
      shelterName: shelter.name,
      path: [],
      totalDistanceMeters: 0,
      estimatedWalkMinutes: 0,
      avoidedHazardsCount: hazards.filter((h) => h.status === 'verified').length,
      isReachable: false,
      hasCautionSegments: false,
      routeSource: 'offline-dijkstra',
    };
  }

  let step: string | null = endId;
  const reversed: Coordinates[] = [];
  while (step !== null) {
    const node = network.nodes.get(step);
    if (node) {
      reversed.push({ lat: node.lat, lng: node.lng });
    }
    const usedEdge = edgeUsed.get(step);
    if (usedEdge) {
      totalDistanceMeters += usedEdge.distanceMeters;
      if (usedEdge.penaltyMultiplier > 1) {
        hasCautionSegments = true;
      }
    }
    step = prev.get(step) ?? null;
  }

  reversed.reverse();
  pathNodes.push(origin, ...reversed, { lat: shelter.lat, lng: shelter.lng });

  const startNode = network.nodes.get(startId);
  const endNode = network.nodes.get(endId);
  if (startNode) totalDistanceMeters += calculateDistanceMeters(origin, startNode);
  if (endNode) totalDistanceMeters += calculateDistanceMeters(endNode, shelter);

  const blockedOrPenalized = network.edges.filter(
    (e) => e.blocked || e.penaltyMultiplier > 1
  ).length;

  return {
    shelterId: shelter.id,
    shelterName: shelter.name,
    path: pathNodes,
    totalDistanceMeters,
    estimatedWalkMinutes: Math.max(1, Math.round(totalDistanceMeters / 75)),
    avoidedHazardsCount: blockedOrPenalized,
    isReachable: true,
    hasCautionSegments,
    routeSource: 'offline-dijkstra',
  };
}

interface OsrmRouteResponse {
  code: string;
  routes?: Array<{
    distance: number;
    duration: number;
    geometry: {
      coordinates: Array<[number, number]>;
    };
  }>;
}

function evaluateStreetPathAgainstHazards(
  path: Coordinates[],
  hazards: HazardReport[]
): {
  blockedHits: HazardReport[];
  cautionHits: HazardReport[];
  scorePenalty: number;
} {
  const active = hazards.filter((h) => h.status === 'verified');
  const blockedHits: HazardReport[] = [];
  const cautionHits: HazardReport[] = [];

  for (const hazard of active) {
    let minDist = Infinity;
    for (let i = 0; i < path.length - 1; i++) {
      const d = pointToSegmentDistanceMeters(hazard, path[i], path[i + 1]);
      if (d < minDist) minDist = d;
    }

    const isCriticalBlock =
      hazard.type === 'blocked_road' ||
      hazard.severity === 'critical' ||
      (hazard.type === 'structural_collapse' && hazard.severity === 'high');

    if (isCriticalBlock && minDist <= 95) {
      blockedHits.push(hazard);
    } else if (minDist <= 85) {
      cautionHits.push(hazard);
    }
  }

  const scorePenalty =
    blockedHits.length * 100000 + cautionHits.length * 2500;
  return { blockedHits, cautionHits, scorePenalty };
}

function buildPerpendicularDetours(
  origin: Coordinates,
  destination: Coordinates,
  hazard: Coordinates,
  offsetMeters = 280
): [Coordinates, Coordinates] {
  const cosLat = Math.max(0.3, Math.cos((hazard.lat * Math.PI) / 180));
  const dx = (destination.lng - origin.lng) * cosLat;
  const dy = destination.lat - origin.lat;
  const len = Math.hypot(dx, dy) || 1;
  // Perpendicular unit vector
  const nx = -dy / len;
  const ny = dx / len;

  const dLat = (ny * offsetMeters) / 111320;
  const dLng = (nx * offsetMeters) / (111320 * cosLat);

  return [
    { lat: hazard.lat + dLat, lng: hazard.lng + dLng },
    { lat: hazard.lat - dLat, lng: hazard.lng - dLng },
  ];
}

async function queryOsrmRoutes(
  waypoints: Coordinates[],
  signal?: AbortSignal,
  alternatives = true
): Promise<OsrmRouteResponse['routes']> {
  const coordStr = waypoints.map((p) => `${p.lng},${p.lat}`).join(';');
  const url = `https://router.project-osrm.org/route/v1/foot/${coordStr}?overview=full&geometries=geojson&alternatives=${alternatives ? 'true' : 'false'}`;

  const res = await fetch(url, { signal });
  if (!res.ok) return [];
  const data = (await res.json()) as OsrmRouteResponse;
  if (data.code !== 'Ok' || !data.routes?.length) return [];
  return data.routes;
}

/**
 * Fetches an accurate real-street route via OSRM, evaluates all alternatives
 * against active hazards, and computes a safe street detour if a road is blocked.
 * Falls back cleanly to local Dijkstra routing if offline or unreachable.
 */
export async function fetchStreetAccurateSafeRoute(
  origin: Coordinates,
  shelter: Shelter,
  hazards: HazardReport[],
  sectorCenter: Coordinates,
  signal?: AbortSignal
): Promise<SafeRouteResult> {
  const activeHazards = hazards.filter((h) => h.status === 'verified');

  try {
    const primaryRoutes = await queryOsrmRoutes(
      [origin, { lat: shelter.lat, lng: shelter.lng }],
      signal,
      true
    );

    if (!primaryRoutes || primaryRoutes.length === 0) {
      return computeDijkstraSafeRoute(origin, shelter, hazards, sectorCenter);
    }

    const candidates: Array<{
      path: Coordinates[];
      distance: number;
      blockedCount: number;
      cautionCount: number;
      totalScore: number;
    }> = [];

    const evaluateAndPush = (
      route: NonNullable<OsrmRouteResponse['routes']>[number]
    ) => {
      const streetPts: Coordinates[] = route.geometry.coordinates.map(
        ([lng, lat]) => ({ lat, lng })
      );
      if (streetPts.length === 0) return;

      const fullPath: Coordinates[] = [
        origin,
        ...streetPts,
        { lat: shelter.lat, lng: shelter.lng },
      ];
      const evalRes = evaluateStreetPathAgainstHazards(fullPath, activeHazards);
      candidates.push({
        path: fullPath,
        distance: route.distance,
        blockedCount: evalRes.blockedHits.length,
        cautionCount: evalRes.cautionHits.length,
        totalScore: route.distance + evalRes.scorePenalty,
      });
      return evalRes;
    };

    let firstBlockedHazard: HazardReport | null = null;
    for (const r of primaryRoutes) {
      const ev = evaluateAndPush(r);
      if (ev && ev.blockedHits.length > 0 && !firstBlockedHazard) {
        firstBlockedHazard = ev.blockedHits[0];
      }
    }

    // If all direct OSRM routes intersect a blocked hazard, try detouring around it
    const hasCleanRoute = candidates.some((c) => c.blockedCount === 0);
    if (!hasCleanRoute && firstBlockedHazard) {
      const [detourA, detourB] = buildPerpendicularDetours(
        origin,
        shelter,
        firstBlockedHazard,
        300
      );

      const detourResponses = await Promise.allSettled([
        queryOsrmRoutes(
          [origin, detourA, { lat: shelter.lat, lng: shelter.lng }],
          signal,
          false
        ),
        queryOsrmRoutes(
          [origin, detourB, { lat: shelter.lat, lng: shelter.lng }],
          signal,
          false
        ),
      ]);

      for (const res of detourResponses) {
        if (res.status === 'fulfilled' && res.value) {
          for (const r of res.value) {
            evaluateAndPush(r);
          }
        }
      }
    }

    if (candidates.length === 0) {
      return computeDijkstraSafeRoute(origin, shelter, hazards, sectorCenter);
    }

    candidates.sort((a, b) => a.totalScore - b.totalScore);
    const best = candidates[0];

    const avoidedCount = activeHazards.length - best.blockedCount - best.cautionCount;

    return {
      shelterId: shelter.id,
      shelterName: shelter.name,
      path: best.path,
      totalDistanceMeters: best.distance,
      estimatedWalkMinutes: Math.max(1, Math.round(best.distance / 75)),
      avoidedHazardsCount: Math.max(0, avoidedCount),
      isReachable: true,
      hasCautionSegments: best.cautionCount > 0 || best.blockedCount > 0,
      routeSource: 'street',
    };
  } catch {
    return computeDijkstraSafeRoute(origin, shelter, hazards, sectorCenter);
  }
}
