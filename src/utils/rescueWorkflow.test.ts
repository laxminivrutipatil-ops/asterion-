import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getActionAvailability,
  getAssignmentsForOfficer,
  mapAvailabilityToUi,
  mapSosStatusToRescueStatus,
  mapUiToAvailability,
  validateReasonInput,
} from './rescueWorkflow.ts';
import type { SOSRequest } from '../types/citizen.ts';

const SAMPLE_SOS: SOSRequest[] = [
  {
    id: 'SOS-1001',
    citizenName: 'Kavita Rao',
    urgency: 'medical',
    priority: 'critical',
    peopleCount: 3,
    note: 'Diabetic senior stranded on 1st floor',
    lat: 19.072,
    lng: 72.874,
    isGpsLive: true,
    status: 'assigned',
    assignedOfficerId: 'OFF-101',
    assignedOfficerName: 'Inspector Vikram Deshmukh',
    createdAt: '2026-12-12T01:20:00Z',
    updatedAt: '2026-12-12T01:25:00Z',
  },
  {
    id: 'SOS-1002',
    citizenName: 'Other Officer Citizen',
    urgency: 'evacuation',
    priority: 'medium',
    peopleCount: 1,
    note: 'Stranded vehicle',
    lat: 19.08,
    lng: 72.882,
    isGpsLive: true,
    status: 'assigned',
    assignedOfficerId: 'OFF-102',
    assignedOfficerName: 'Officer Ananya Sharma',
    createdAt: '2026-12-12T01:15:00Z',
    updatedAt: '2026-12-12T01:16:00Z',
  },
  {
    id: 'SOS-1003',
    citizenName: 'Unassigned Citizen',
    urgency: 'trapped',
    priority: 'high',
    peopleCount: 4,
    note: 'Awaiting dispatch',
    lat: 19.075,
    lng: 72.875,
    isGpsLive: true,
    status: 'unassigned',
    assignedOfficerId: null,
    assignedOfficerName: null,
    createdAt: '2026-12-12T01:10:00Z',
    updatedAt: '2026-12-12T01:10:00Z',
  },
];

test('strictly scopes SOS assignments to logged-in officer only', () => {
  const off1 = getAssignmentsForOfficer(SAMPLE_SOS, 'OFF-101');
  assert.equal(off1.length, 1);
  assert.equal(off1[0].requestId, 'SOS-1001');
  assert.equal(off1[0].status, 'Assigned');
  assert.equal(off1[0].priority, 'High');

  const offEmpty = getAssignmentsForOfficer(SAMPLE_SOS, 'OFF-999');
  assert.equal(offEmpty.length, 0);
});

test('maps SOS statuses and availability cleanly between backend and Rescue UI', () => {
  assert.equal(mapSosStatusToRescueStatus('assigned'), 'Assigned');
  assert.equal(mapSosStatusToRescueStatus('acknowledged'), 'Accepted');
  assert.equal(mapSosStatusToRescueStatus('en_route'), 'Rescue In Progress');
  assert.equal(mapSosStatusToRescueStatus('completed'), 'Rescued');

  assert.equal(mapAvailabilityToUi('available'), 'Available');
  assert.equal(mapAvailabilityToUi('busy'), 'Busy');
  assert.equal(mapAvailabilityToUi('off_duty'), 'Offline');
  assert.equal(mapUiToAvailability('Offline'), 'off_duty');
});

test('computes correct bottom action bar availability across rescue workflow states', () => {
  assert.equal(getActionAvailability(null).mode, 'none');

  const assigned = getAssignmentsForOfficer(SAMPLE_SOS, 'OFF-101')[0];
  const assignedAvail = getActionAvailability(assigned);
  assert.equal(assignedAvail.mode, 'decision');
  assert.equal(assignedAvail.canAccept, true);
  assert.equal(assignedAvail.canReject, true);

  const accepted = { ...assigned, status: 'Accepted' as const };
  const acceptedAvail = getActionAvailability(accepted);
  assert.equal(acceptedAvail.mode, 'progress');
  assert.equal(acceptedAvail.canStartRescue, true);
  assert.equal(acceptedAvail.canReportUnsafeRoute, true);
  assert.equal(acceptedAvail.canReportInaccessible, true);
  assert.equal(acceptedAvail.canMarkRescued, true);

  const inProgress = { ...assigned, status: 'Rescue In Progress' as const };
  const progressAvail = getActionAvailability(inProgress);
  assert.equal(progressAvail.canStartRescue, false);
  assert.equal(progressAvail.canMarkRescued, true);

  const rescued = { ...assigned, status: 'Rescued' as const };
  assert.equal(getActionAvailability(rescued).mode, 'terminal');
});

test('validates rejection and hazard explanations', () => {
  assert.notEqual(validateReasonInput('  '), null);
  assert.notEqual(validateReasonInput('abc'), null);
  assert.equal(validateReasonInput('Road submerged under 1.2m water'), null);
});
