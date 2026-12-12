import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSectorCorridors,
  calculateHaversineMeters,
  calculateOfflineDijkstraRescueRoute,
  findNearestCitizenToPoint,
} from './rescueRouting.ts';
import type { Coordinates, HazardReport } from '../types/citizen.ts';

const CENTER: Coordinates = { lat: 19.076, lng: 72.8777 };

test('calculates safe offline Dijkstra route with steps when no hazards exist', () => {
  const origin: Coordinates = { lat: 19.070, lng: 72.872 };
  const dest: Coordinates = { lat: 19.082, lng: 72.883 };

  const route = calculateOfflineDijkstraRescueRoute(origin, dest, [], CENTER);
  assert.equal(route.reachable, true);
  assert.equal(route.safetyStatus, 'safe');
  assert.ok(route.path.length >= 3);
  assert.ok(route.steps.length >= 1);
  assert.ok(route.totalDistanceMeters > 500);
});

test('pending citizen reports NEVER block or affect official rescue routing', () => {
  const origin: Coordinates = { lat: 19.070, lng: 72.872 };
  const dest: Coordinates = { lat: 19.082, lng: 72.883 };

  const baseline = calculateOfflineDijkstraRescueRoute(origin, dest, [], CENTER);

  const pendingHazard: HazardReport = {
    id: 'HAZ-PENDING',
    type: 'blocked_road',
    severity: 'critical',
    title: 'Unverified Citizen Report',
    description: 'Pending review',
    lat: CENTER.lat,
    lng: CENTER.lng,
    status: 'pending',
    reportedByCitizen: true,
    createdAt: '2026-12-12T01:00:00Z',
  };

  const withPending = calculateOfflineDijkstraRescueRoute(
    origin,
    dest,
    [pendingHazard],
    CENTER
  );
  assert.equal(withPending.reachable, true);
  assert.deepEqual(withPending.edgeIds, baseline.edgeIds);
  assert.equal(withPending.ignoredPendingReportsCount, 1);
});

test('avoids verified critical roadblocks and detours cleanly', () => {
  const origin: Coordinates = { lat: 19.070, lng: 72.872 };
  const dest: Coordinates = { lat: 19.082, lng: 72.883 };

  const baseline = calculateOfflineDijkstraRescueRoute(origin, dest, [], CENTER);
  const { nodes, edges } = buildSectorCorridors(CENTER, []);
  const firstEdge = edges.find((e) => e.id === baseline.edgeIds[0]);
  assert.ok(firstEdge);
  const nA = nodes.find((n) => n.id === firstEdge.from)!;
  const nB = nodes.find((n) => n.id === firstEdge.to)!;

  const verifiedBlock: HazardReport = {
    id: 'HAZ-BLOCK-1',
    type: 'blocked_road',
    severity: 'critical',
    title: 'Confirmed Roadblock',
    description: 'Flooded culvert',
    lat: (nA.lat + nB.lat) / 2,
    lng: (nA.lng + nB.lng) / 2,
    status: 'verified',
    reportedByCitizen: false,
    createdAt: '2026-12-12T01:00:00Z',
  };

  const detoured = calculateOfflineDijkstraRescueRoute(
    origin,
    dest,
    [verifiedBlock],
    CENTER
  );
  assert.equal(detoured.reachable, true);
  assert.equal(detoured.edgeIds.includes(firstEdge.id), false);
  assert.ok(detoured.hazardsAvoided.some((h) => h.id === 'HAZ-BLOCK-1'));
});

test('computes Haversine distance and finds nearest assigned citizen', () => {
  assert.equal(calculateHaversineMeters(19.076, 72.8777, 19.076, 72.8777), 0);

  const match = findNearestCitizenToPoint(
    [
      { id: 'c1', lat: 19.070, lng: 72.870 },
      { id: 'c2', lat: 19.082, lng: 72.883 },
    ],
    19.0818,
    72.8829
  );
  assert.ok(match);
  assert.equal(match.assignment.id, 'c2');
  assert.ok(match.distanceMeters < 100);
});
