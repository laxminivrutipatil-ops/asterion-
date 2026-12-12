import 'dotenv/config';
import express, {
  type NextFunction,
  type Request,
  type Response,
} from 'express';
import path from 'node:path';
import type {
  EmergencyContactCategory,
  FoodStockLevel,
  HazardSeverity,
  HazardType,
  MedicalSupplyStatus,
  SOSPriority,
  SOSStatus,
  SOSUrgency,
} from './src/types/citizen.ts';
import type {
  OfficerAccountStatus,
  OfficerAvailability,
  OfficerRescueStatus,
} from './src/types/admin.ts';
import {
  computeEnvFingerprint,
  createAdminToken,
  createRescueToken,
  getEnvAdminCredentials,
  revokeAdminToken,
  revokeRescueToken,
  safeEqualSecret,
  verifyAdminToken,
  verifyPassword,
  verifyRescueToken,
} from './server/auth.ts';
import { jeevsetuStore } from './server/store.ts';

const PORT = Number(process.env.PORT) || 3000;
const IS_PRODUCTION = process.env.NODE_ENV === 'production';

const VALID_HAZARD_TYPES = new Set<HazardType>([
  'waterlogging',
  'blocked_road',
  'fallen_tree',
  'power_line',
  'structural_collapse',
  'landslide',
]);
const VALID_SEVERITIES = new Set<HazardSeverity>([
  'low',
  'medium',
  'high',
  'critical',
]);
const VALID_SOS_URGENCIES = new Set<SOSUrgency>([
  'medical',
  'trapped',
  'fire',
  'evacuation',
  'other',
]);
const VALID_SOS_PRIORITIES = new Set<SOSPriority>([
  'low',
  'medium',
  'high',
  'critical',
]);
const VALID_SOS_STATUSES = new Set<SOSStatus>([
  'unassigned',
  'assigned',
  'acknowledged',
  'en_route',
  'completed',
  'cancelled',
]);
const VALID_FOOD_STOCKS = new Set<FoodStockLevel>([
  'adequate',
  'low',
  'critical',
]);
const VALID_MEDICAL_SUPPLIES = new Set<MedicalSupplyStatus>([
  'available',
  'limited',
  'unavailable',
]);
const VALID_CONTACT_CATEGORIES = new Set<EmergencyContactCategory>([
  'emergency_call',
  'local_relief_admin',
  'supply_distribution',
]);

function isValidCoord(lat: unknown, lng: unknown): boolean {
  return (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

function sanitizeImageUrl(url: unknown): string | null {
  if (typeof url !== 'string' || !url.trim()) return null;
  const trimmed = url.trim();
  if (/^https?:\/\/[^\s<>"]+$/i.test(trimmed)) {
    return trimmed;
  }
  if (/^data:image\/(png|jpeg|jpg|webp);base64,[a-z0-9+/=]+$/i.test(trimmed)) {
    return trimmed.length <= 1_800_000 ? trimmed : null;
  }
  return null;
}

interface AdminAuthenticatedRequest extends Request {
  adminEmail?: string;
}

interface RescueAuthenticatedRequest extends Request {
  officerId?: string;
  officerEmail?: string;
}

function requireAdminAuth(
  req: AdminAuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Administrator authentication required.' });
    return;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  const payload = verifyAdminToken(token);
  if (!payload || payload.role !== 'admin') {
    res
      .status(403)
      .json({ error: 'Forbidden: authorized administrator access only.' });
    return;
  }
  req.adminEmail = payload.email;
  next();
}

function requireRescueAuth(
  req: RescueAuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Rescue officer authentication required.' });
    return;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  const payload = verifyRescueToken(token);
  if (!payload || payload.role !== 'rescue') {
    res
      .status(403)
      .json({ error: 'Forbidden: authorized rescue officer access only.' });
    return;
  }
  const officer = jeevsetuStore.findOfficerById(payload.officerId);
  if (!officer || officer.accountStatus !== 'active') {
    res.status(403).json({
      error:
        'Rescue officer account is inactive or unavailable. Contact the Control Room.',
    });
    return;
  }
  req.officerId = officer.id;
  req.officerEmail = officer.email;
  next();
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  // --- Public Citizen Endpoints (No Login Required) ---

  app.get('/api/public/portal-data', (req, res) => {
    const latParam = Number(req.query.lat);
    const lngParam = Number(req.query.lng);
    if (
      req.query.lat !== undefined &&
      req.query.lng !== undefined &&
      isValidCoord(latParam, lngParam)
    ) {
      jeevsetuStore.maybeAnchorInitialSeed({ lat: latParam, lng: lngParam });
    }
    res.json(jeevsetuStore.getPublicPortalData());
  });

  app.post('/api/public/hazards', (req, res) => {
    const body = req.body ?? {};
    const { type, severity, title, description, lat, lng, citizenName, imageUrl } =
      body;

    if (!VALID_HAZARD_TYPES.has(type) || !VALID_SEVERITIES.has(severity)) {
      res.status(400).json({ error: 'Invalid hazard category or severity.' });
      return;
    }
    if (typeof title !== 'string' || !title.trim()) {
      res.status(400).json({ error: 'Hazard title is required.' });
      return;
    }
    if (!isValidCoord(lat, lng)) {
      res.status(400).json({ error: 'Valid coordinates are required.' });
      return;
    }

    const created = jeevsetuStore.createCitizenHazard({
      citizenName: typeof citizenName === 'string' ? citizenName : undefined,
      type,
      severity,
      title,
      description: typeof description === 'string' ? description : '',
      lat,
      lng,
      imageUrl: sanitizeImageUrl(imageUrl),
    });
    res.status(201).json({ hazard: created });
  });

  app.post('/api/public/sos', (req, res) => {
    const body = req.body ?? {};
    const { urgency, peopleCount, note, lat, lng, isGpsLive, citizenName } =
      body;

    if (!VALID_SOS_URGENCIES.has(urgency)) {
      res.status(400).json({ error: 'Invalid SOS urgency type.' });
      return;
    }
    const count = Number(peopleCount);
    if (!Number.isInteger(count) || count < 1 || count > 99) {
      res.status(400).json({ error: 'People count must be between 1 and 99.' });
      return;
    }
    if (!isValidCoord(lat, lng)) {
      res.status(400).json({ error: 'Valid coordinates are required.' });
      return;
    }

    const sos = jeevsetuStore.createCitizenSos({
      citizenName: typeof citizenName === 'string' ? citizenName : undefined,
      urgency,
      peopleCount: count,
      note: typeof note === 'string' ? note : '',
      lat,
      lng,
      isGpsLive: Boolean(isGpsLive),
    });
    res.status(201).json({ sos });
  });

  app.patch('/api/public/sos/:id/citizen-status', (req, res) => {
    const status = req.body?.status;
    if (status !== 'resolved' && status !== 'cancelled') {
      res.status(400).json({ error: 'Status must be resolved or cancelled.' });
      return;
    }
    const updated = jeevsetuStore.updateCitizenSosStatus(req.params.id, status);
    if (!updated) {
      res.status(404).json({ error: 'SOS request not found.' });
      return;
    }
    res.json({ sos: updated });
  });

  app.get('/api/public/sos-status', (req, res) => {
    const rawIds = typeof req.query.ids === 'string' ? req.query.ids : '';
    const ids = rawIds
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 25);
    res.json({ sosRequests: jeevsetuStore.getPublicSosByIds(ids) });
  });

  // --- Administrator Authentication Endpoints ---

  app.get('/api/admin/auth/status', (_req, res) => {
    const envCreds = getEnvAdminCredentials();
    const dbCreds = jeevsetuStore.getAdminCredential();
    const configured = Boolean(envCreds || dbCreds);
    res.json({
      configured,
      needsFirstRunSetup: !configured,
      envConfigured: Boolean(envCreds),
    });
  });

  app.post('/api/admin/auth/setup', (req, res) => {
    const envCreds = getEnvAdminCredentials();
    const dbCreds = jeevsetuStore.getAdminCredential();
    if (envCreds || dbCreds) {
      res.status(409).json({
        error: 'Administrator credentials are already configured.',
      });
      return;
    }

    const email =
      typeof req.body?.email === 'string'
        ? req.body.email.trim().toLowerCase()
        : '';
    const password =
      typeof req.body?.password === 'string' ? req.body.password : '';

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: 'Please provide a valid email address.' });
      return;
    }
    if (password.length < 8) {
      res
        .status(400)
        .json({ error: 'Password must be at least 8 characters long.' });
      return;
    }
    if (jeevsetuStore.findOfficerByEmail(email)) {
      res.status(403).json({
        error: 'Cannot claim a rescue officer email as an administrator account.',
      });
      return;
    }

    const cred = jeevsetuStore.claimFirstRunAdmin(email, password);
    const token = createAdminToken(cred.email);
    res.status(201).json({
      email: cred.email,
      role: 'admin',
      token,
    });
  });

  function verifyCurrentAdminCredentials(
    email: string,
    password: string
  ): { ok: true; activeEmail: string; envFingerprint?: string } | { ok: false; status: number; error: string } {
    const normalizedEmail = email.trim().toLowerCase();

    // Explicitly block rescue officer accounts from logging into Administrator Portal
    const rescueMatch = jeevsetuStore.findOfficerByEmail(normalizedEmail);
    if (rescueMatch) {
      return {
        ok: false,
        status: 403,
        error:
          'Access denied. Rescue officers cannot access the Administrator Portal.',
      };
    }

    const envCreds = getEnvAdminCredentials();
    const dbCreds = jeevsetuStore.getAdminCredential();
    const envFingerprint = envCreds ? computeEnvFingerprint(envCreds) : undefined;

    // Prefer in-app updated credential unless env credentials were changed after the override
    const useDbCreds =
      Boolean(dbCreds) &&
      (!envCreds || dbCreds?.overrodeEnvFingerprint === envFingerprint);

    if (useDbCreds && dbCreds) {
      const emailMatches = safeEqualSecret(normalizedEmail, dbCreds.email);
      const passMatches = verifyPassword(password, dbCreds.passwordHash);
      if (!emailMatches || !passMatches) {
        return {
          ok: false,
          status: 401,
          error: 'Invalid administrator credentials.',
        };
      }
      return { ok: true, activeEmail: dbCreds.email, envFingerprint };
    }

    if (envCreds) {
      const emailMatches = safeEqualSecret(normalizedEmail, envCreds.email);
      const passMatches = safeEqualSecret(password, envCreds.password);
      if (!emailMatches || !passMatches) {
        return {
          ok: false,
          status: 401,
          error: 'Invalid administrator credentials.',
        };
      }
      return { ok: true, activeEmail: envCreds.email, envFingerprint };
    }

    return {
      ok: false,
      status: 403,
      error: 'Administrator account not configured yet. Complete setup first.',
    };
  }

  app.post('/api/admin/auth/login', (req, res) => {
    const email =
      typeof req.body?.email === 'string'
        ? req.body.email.trim().toLowerCase()
        : '';
    const password =
      typeof req.body?.password === 'string' ? req.body.password : '';

    if (!email || !password) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }

    const check = verifyCurrentAdminCredentials(email, password);
    if (!check.ok) {
      res.status(check.status).json({ error: check.error });
      return;
    }

    const token = createAdminToken(check.activeEmail);
    res.json({ email: check.activeEmail, role: 'admin', token });
  });

  app.post('/api/admin/auth/rotate-password', (req, res) => {
    const currentEmail =
      typeof req.body?.currentEmail === 'string'
        ? req.body.currentEmail.trim().toLowerCase()
        : '';
    const currentPassword =
      typeof req.body?.currentPassword === 'string'
        ? req.body.currentPassword
        : '';
    const newEmailInput =
      typeof req.body?.newEmail === 'string' && req.body.newEmail.trim()
        ? req.body.newEmail.trim().toLowerCase()
        : currentEmail;
    const newPassword =
      typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

    if (!currentEmail || !currentPassword) {
      res
        .status(400)
        .json({ error: 'Current administrator email and password are required.' });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newEmailInput)) {
      res.status(400).json({ error: 'Please provide a valid new email address.' });
      return;
    }
    if (newPassword.length < 8) {
      res
        .status(400)
        .json({ error: 'New password must be at least 8 characters long.' });
      return;
    }
    if (jeevsetuStore.findOfficerByEmail(newEmailInput)) {
      res.status(403).json({
        error: 'Cannot assign a rescue officer email as an administrator account.',
      });
      return;
    }

    const check = verifyCurrentAdminCredentials(currentEmail, currentPassword);
    if (!check.ok) {
      res.status(check.status).json({ error: check.error });
      return;
    }

    const updated = jeevsetuStore.setAdminCredential(
      newEmailInput,
      newPassword,
      check.envFingerprint
    );
    const token = createAdminToken(updated.email);
    res.json({ email: updated.email, role: 'admin', token });
  });

  app.post(
    '/api/admin/auth/change-password',
    requireAdminAuth,
    (req: AdminAuthenticatedRequest, res) => {
      const currentEmail = req.adminEmail || '';
      const currentPassword =
        typeof req.body?.currentPassword === 'string'
          ? req.body.currentPassword
          : '';
      const newEmailInput =
        typeof req.body?.newEmail === 'string' && req.body.newEmail.trim()
          ? req.body.newEmail.trim().toLowerCase()
          : currentEmail;
      const newPassword =
        typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

      if (!currentPassword) {
        res.status(400).json({ error: 'Current password is required.' });
        return;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newEmailInput)) {
        res.status(400).json({ error: 'Please provide a valid email address.' });
        return;
      }
      if (newPassword.length < 8) {
        res
          .status(400)
          .json({ error: 'New password must be at least 8 characters long.' });
        return;
      }
      if (jeevsetuStore.findOfficerByEmail(newEmailInput)) {
        res.status(403).json({
          error: 'Cannot assign a rescue officer email as an administrator account.',
        });
        return;
      }

      const check = verifyCurrentAdminCredentials(currentEmail, currentPassword);
      if (!check.ok) {
        res.status(check.status).json({ error: check.error });
        return;
      }

      const authHeader = req.headers.authorization;
      if (authHeader?.startsWith('Bearer ')) {
        revokeAdminToken(authHeader.slice('Bearer '.length).trim());
      }

      const updated = jeevsetuStore.setAdminCredential(
        newEmailInput,
        newPassword,
        check.envFingerprint
      );
      const token = createAdminToken(updated.email);
      res.json({ email: updated.email, role: 'admin', token });
    }
  );

  app.post('/api/admin/auth/logout', (req, res) => {
    const authHeader = req.headers.authorization;
    if (authHeader?.startsWith('Bearer ')) {
      revokeAdminToken(authHeader.slice('Bearer '.length).trim());
    }
    res.json({ ok: true });
  });

  app.get(
    '/api/admin/auth/me',
    requireAdminAuth,
    (req: AdminAuthenticatedRequest, res) => {
      res.json({ email: req.adminEmail, role: 'admin' });
    }
  );

  // --- Protected Administrator Operations ---

  app.get('/api/admin/dashboard', requireAdminAuth, (_req, res) => {
    res.json(jeevsetuStore.getAdminDashboardState());
  });

  app.patch(
    '/api/admin/hazards/:id',
    requireAdminAuth,
    (req: AdminAuthenticatedRequest, res) => {
      const { action, severity, adminNotes } = req.body ?? {};
      const allowedActions = new Set([
        'verified',
        'rejected',
        'cleared',
        'severity_updated',
        'note_added',
      ]);
      if (!allowedActions.has(action)) {
        res.status(400).json({ error: 'Invalid verification action.' });
        return;
      }
      if (severity !== undefined && !VALID_SEVERITIES.has(severity)) {
        res.status(400).json({ error: 'Invalid hazard severity.' });
        return;
      }

      const updated = jeevsetuStore.updateHazardByAdmin(
        req.params.id,
        req.adminEmail || 'admin',
        { action, severity, adminNotes }
      );
      if (!updated) {
        res.status(404).json({ error: 'Hazard report not found.' });
        return;
      }
      res.json({ hazard: updated, dashboard: jeevsetuStore.getAdminDashboardState() });
    }
  );

  app.post(
    '/api/admin/shelters',
    requireAdminAuth,
    (req: AdminAuthenticatedRequest, res) => {
      const b = req.body ?? {};
      const capacity = Number(b.capacity);
      const occupied = Number(b.occupied ?? 0);
      if (typeof b.name !== 'string' || !b.name.trim()) {
        res.status(400).json({ error: 'Shelter name is required.' });
        return;
      }
      if (!isValidCoord(Number(b.lat), Number(b.lng))) {
        res.status(400).json({ error: 'Valid shelter coordinates are required.' });
        return;
      }
      if (!Number.isInteger(capacity) || capacity < 1) {
        res.status(400).json({ error: 'Total bed capacity must be at least 1.' });
        return;
      }
      if (!Number.isInteger(occupied) || occupied < 0 || occupied > capacity) {
        res.status(400).json({
          error: 'Occupied beds must be between 0 and total bed capacity.',
        });
        return;
      }

      const foodStock: FoodStockLevel = VALID_FOOD_STOCKS.has(b.foodStock)
        ? b.foodStock
        : 'adequate';
      const medicalSupplies: MedicalSupplyStatus = VALID_MEDICAL_SUPPLIES.has(
        b.medicalSupplies
      )
        ? b.medicalSupplies
        : 'available';

      const shelter = jeevsetuStore.createShelter(req.adminEmail || 'admin', {
        name: b.name,
        address: typeof b.address === 'string' ? b.address : 'Emergency Relief Sector',
        lat: Number(b.lat),
        lng: Number(b.lng),
        capacity,
        occupied,
        foodStock,
        medicalSupplies,
        isOpen: b.isOpen !== false,
        facilities: Array.isArray(b.facilities)
          ? b.facilities.filter((f: unknown): f is string => typeof f === 'string')
          : ['Drinking Water', 'First Aid'],
        contactPhone: typeof b.contactPhone === 'string' ? b.contactPhone : '1077',
        elevationNote:
          typeof b.elevationNote === 'string'
            ? b.elevationNote
            : 'Verified safe shelter',
      });

      res
        .status(201)
        .json({ shelter, dashboard: jeevsetuStore.getAdminDashboardState() });
    }
  );

  app.patch(
    '/api/admin/shelters/:id',
    requireAdminAuth,
    (req: AdminAuthenticatedRequest, res) => {
      const b = req.body ?? {};
      const patch: Record<string, unknown> = {};

      if (typeof b.name === 'string') patch.name = b.name;
      if (typeof b.address === 'string') patch.address = b.address;
      if (b.lat !== undefined && b.lng !== undefined) {
        if (!isValidCoord(Number(b.lat), Number(b.lng))) {
          res.status(400).json({ error: 'Invalid coordinates.' });
          return;
        }
        patch.lat = Number(b.lat);
        patch.lng = Number(b.lng);
      }
      if (b.capacity !== undefined) {
        const cap = Number(b.capacity);
        if (!Number.isInteger(cap) || cap < 1) {
          res.status(400).json({ error: 'Total capacity must be at least 1.' });
          return;
        }
        patch.capacity = cap;
      }
      if (b.occupied !== undefined) {
        const occ = Number(b.occupied);
        if (!Number.isInteger(occ) || occ < 0) {
          res.status(400).json({ error: 'Occupied beds cannot be negative.' });
          return;
        }
        patch.occupied = occ;
      }
      if (b.foodStock !== undefined) {
        if (!VALID_FOOD_STOCKS.has(b.foodStock)) {
          res.status(400).json({ error: 'Invalid food stock value.' });
          return;
        }
        patch.foodStock = b.foodStock;
      }
      if (b.medicalSupplies !== undefined) {
        if (!VALID_MEDICAL_SUPPLIES.has(b.medicalSupplies)) {
          res.status(400).json({ error: 'Invalid medical supply status.' });
          return;
        }
        patch.medicalSupplies = b.medicalSupplies;
      }
      if (typeof b.isOpen === 'boolean') patch.isOpen = b.isOpen;
      if (Array.isArray(b.facilities)) {
        patch.facilities = b.facilities.filter(
          (f: unknown): f is string => typeof f === 'string'
        );
      }
      if (typeof b.contactPhone === 'string') patch.contactPhone = b.contactPhone;
      if (typeof b.elevationNote === 'string')
        patch.elevationNote = b.elevationNote;

      const result = jeevsetuStore.updateShelter(
        req.params.id,
        req.adminEmail || 'admin',
        patch
      );
      if (result.error) {
        res.status(400).json({ error: result.error });
        return;
      }
      res.json({
        shelter: result.shelter,
        dashboard: jeevsetuStore.getAdminDashboardState(),
      });
    }
  );

  app.patch(
    '/api/admin/sos/:id',
    requireAdminAuth,
    (req: AdminAuthenticatedRequest, res) => {
      const { assignedOfficerId, priority, status } = req.body ?? {};
      if (priority !== undefined && !VALID_SOS_PRIORITIES.has(priority)) {
        res.status(400).json({ error: 'Invalid SOS priority.' });
        return;
      }
      if (status !== undefined && !VALID_SOS_STATUSES.has(status)) {
        res.status(400).json({ error: 'Invalid SOS status.' });
        return;
      }

      const result = jeevsetuStore.updateSosByAdmin(
        req.params.id,
        req.adminEmail || 'admin',
        { assignedOfficerId, priority, status }
      );
      if (result.error) {
        res.status(400).json({ error: result.error });
        return;
      }
      res.json({
        sos: result.sos,
        dashboard: jeevsetuStore.getAdminDashboardState(),
      });
    }
  );

  app.post(
    '/api/admin/officers',
    requireAdminAuth,
    (req: AdminAuthenticatedRequest, res) => {
      const { name, email, temporaryPassword } = req.body ?? {};
      if (typeof name !== 'string' || !name.trim()) {
        res.status(400).json({ error: 'Officer name is required.' });
        return;
      }
      if (
        typeof email !== 'string' ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
      ) {
        res.status(400).json({ error: 'Valid officer email is required.' });
        return;
      }
      if (typeof temporaryPassword !== 'string' || temporaryPassword.length < 8) {
        res.status(400).json({
          error: 'Temporary password must be at least 8 characters long.',
        });
        return;
      }

      const result = jeevsetuStore.createRescueOfficer(
        req.adminEmail || 'admin',
        { name, email, temporaryPassword }
      );
      if (result.error) {
        res.status(409).json({ error: result.error });
        return;
      }
      res.status(201).json({
        officer: result.officer,
        dashboard: jeevsetuStore.getAdminDashboardState(),
      });
    }
  );

  app.patch(
    '/api/admin/officers/:id',
    requireAdminAuth,
    (req: AdminAuthenticatedRequest, res) => {
      const { accountStatus, availability, rescueStatus, temporaryPassword } =
        req.body ?? {};
      const validAccount = new Set<OfficerAccountStatus>(['active', 'inactive']);
      const validAvail = new Set<OfficerAvailability>([
        'available',
        'busy',
        'off_duty',
      ]);
      const validRescue = new Set<OfficerRescueStatus>([
        'standby',
        'dispatched',
        'on_site',
        'returning',
      ]);

      if (accountStatus !== undefined && !validAccount.has(accountStatus)) {
        res.status(400).json({ error: 'Invalid account status.' });
        return;
      }
      if (availability !== undefined && !validAvail.has(availability)) {
        res.status(400).json({ error: 'Invalid availability status.' });
        return;
      }
      if (rescueStatus !== undefined && !validRescue.has(rescueStatus)) {
        res.status(400).json({ error: 'Invalid rescue status.' });
        return;
      }
      if (
        temporaryPassword !== undefined &&
        (typeof temporaryPassword !== 'string' || temporaryPassword.length < 8)
      ) {
        res.status(400).json({
          error: 'New temporary password must be at least 8 characters.',
        });
        return;
      }

      const result = jeevsetuStore.updateRescueOfficer(
        req.params.id,
        req.adminEmail || 'admin',
        { accountStatus, availability, rescueStatus, temporaryPassword }
      );
      if (result.error) {
        res.status(404).json({ error: result.error });
        return;
      }
      res.json({
        officer: result.officer,
        dashboard: jeevsetuStore.getAdminDashboardState(),
      });
    }
  );

  app.post(
    '/api/admin/contacts',
    requireAdminAuth,
    (req: AdminAuthenticatedRequest, res) => {
      const b = req.body ?? {};
      if (!VALID_CONTACT_CATEGORIES.has(b.category)) {
        res.status(400).json({ error: 'Invalid contact category.' });
        return;
      }
      if (typeof b.label !== 'string' || !b.label.trim()) {
        res.status(400).json({ error: 'Contact label is required.' });
        return;
      }
      if (typeof b.phone !== 'string' || !b.phone.trim()) {
        res.status(400).json({ error: 'Phone number is required.' });
        return;
      }

      const contact = jeevsetuStore.upsertEmergencyContact(
        req.adminEmail || 'admin',
        {
          id: typeof b.id === 'string' ? b.id : undefined,
          category: b.category,
          label: b.label,
          organization:
            typeof b.organization === 'string' ? b.organization : 'Relief Agency',
          phone: b.phone,
          notes: typeof b.notes === 'string' ? b.notes : '',
          isDemo: Boolean(b.isDemo),
        }
      );
      res.json({ contact, dashboard: jeevsetuStore.getAdminDashboardState() });
    }
  );

  app.delete(
    '/api/admin/contacts/:id',
    requireAdminAuth,
    (req: AdminAuthenticatedRequest, res) => {
      const ok = jeevsetuStore.deleteEmergencyContact(
        req.params.id,
        req.adminEmail || 'admin'
      );
      if (!ok) {
        res.status(404).json({ error: 'Contact not found.' });
        return;
      }
      res.json({ dashboard: jeevsetuStore.getAdminDashboardState() });
    }
  );

  // --- Rescue Officer Authentication Endpoints ---

  function verifyRescueOfficerLogin(
    email: string,
    password: string
  ):
    | { ok: true; officerId: string; email: string }
    | { ok: false; status: number; error: string } {
    const normalizedEmail = email.trim().toLowerCase();
    const envCreds = getEnvAdminCredentials();
    if (jeevsetuStore.isAdminEmail(normalizedEmail, envCreds?.email)) {
      return {
        ok: false,
        status: 403,
        error:
          'Access denied. Administrator accounts cannot access the Rescue Officer Portal.',
      };
    }

    const officer = jeevsetuStore.findOfficerByEmail(normalizedEmail);
    if (!officer || !verifyPassword(password, officer.passwordHash)) {
      return {
        ok: false,
        status: 401,
        error: 'Invalid rescue officer email or password.',
      };
    }

    if (officer.accountStatus !== 'active') {
      return {
        ok: false,
        status: 403,
        error:
          'This rescue officer account has been deactivated by the Administrator Control Room.',
      };
    }

    return { ok: true, officerId: officer.id, email: officer.email };
  }

  app.post('/api/rescue/auth/login', (req, res) => {
    const email =
      typeof req.body?.email === 'string'
        ? req.body.email.trim().toLowerCase()
        : '';
    const password =
      typeof req.body?.password === 'string' ? req.body.password : '';

    if (!email || !password) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }

    const check = verifyRescueOfficerLogin(email, password);
    if (!check.ok) {
      res.status(check.status).json({ error: check.error });
      return;
    }

    const officer = jeevsetuStore.findOfficerById(check.officerId)!;
    const token = createRescueToken(officer.id, officer.email);
    res.json({
      officer: jeevsetuStore.sanitizeOfficer(officer),
      role: 'rescue',
      token,
    });
  });

  app.post('/api/rescue/auth/rotate-password', (req, res) => {
    const email =
      typeof req.body?.email === 'string'
        ? req.body.email.trim().toLowerCase()
        : '';
    const currentPassword =
      typeof req.body?.currentPassword === 'string'
        ? req.body.currentPassword
        : '';
    const newPassword =
      typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

    if (!email || !currentPassword) {
      res
        .status(400)
        .json({ error: 'Officer email and current password are required.' });
      return;
    }
    if (newPassword.length < 8) {
      res
        .status(400)
        .json({ error: 'New password must be at least 8 characters long.' });
      return;
    }

    const check = verifyRescueOfficerLogin(email, currentPassword);
    if (!check.ok) {
      res.status(check.status).json({ error: check.error });
      return;
    }

    const updated = jeevsetuStore.updateOfficerPasswordBySelf(
      check.officerId,
      newPassword
    );
    if (!updated) {
      res.status(404).json({ error: 'Rescue officer not found.' });
      return;
    }

    const token = createRescueToken(updated.id, updated.email);
    res.json({ officer: updated, role: 'rescue', token });
  });

  app.post(
    '/api/rescue/auth/change-password',
    requireRescueAuth,
    (req: RescueAuthenticatedRequest, res) => {
      const currentPassword =
        typeof req.body?.currentPassword === 'string'
          ? req.body.currentPassword
          : '';
      const newPassword =
        typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

      if (!currentPassword) {
        res.status(400).json({ error: 'Current password is required.' });
        return;
      }
      if (newPassword.length < 8) {
        res
          .status(400)
          .json({ error: 'New password must be at least 8 characters long.' });
        return;
      }

      const check = verifyRescueOfficerLogin(
        req.officerEmail || '',
        currentPassword
      );
      if (!check.ok) {
        res.status(check.status).json({ error: check.error });
        return;
      }

      const authHeader = req.headers.authorization;
      if (authHeader?.startsWith('Bearer ')) {
        revokeRescueToken(authHeader.slice('Bearer '.length).trim());
      }

      const updated = jeevsetuStore.updateOfficerPasswordBySelf(
        check.officerId,
        newPassword
      );
      if (!updated) {
        res.status(404).json({ error: 'Rescue officer not found.' });
        return;
      }
      const token = createRescueToken(updated.id, updated.email);
      res.json({ officer: updated, role: 'rescue', token });
    }
  );

  app.post('/api/rescue/auth/logout', (req, res) => {
    const authHeader = req.headers.authorization;
    if (authHeader?.startsWith('Bearer ')) {
      revokeRescueToken(authHeader.slice('Bearer '.length).trim());
    }
    res.json({ ok: true });
  });

  app.get(
    '/api/rescue/auth/me',
    requireRescueAuth,
    (req: RescueAuthenticatedRequest, res) => {
      const officer = jeevsetuStore.findOfficerById(req.officerId || '');
      if (!officer) {
        res.status(404).json({ error: 'Officer not found.' });
        return;
      }
      res.json({
        officer: jeevsetuStore.sanitizeOfficer(officer),
        role: 'rescue',
      });
    }
  );

  // --- Protected Rescue Officer Operations (Strictly Officer-Scoped) ---

  app.get(
    '/api/rescue/dashboard',
    requireRescueAuth,
    (req: RescueAuthenticatedRequest, res) => {
      const dashboard = jeevsetuStore.getRescueDashboardState(
        req.officerId || ''
      );
      if (!dashboard) {
        res.status(404).json({ error: 'Officer session unavailable.' });
        return;
      }
      res.json(dashboard);
    }
  );

  app.patch(
    '/api/rescue/availability',
    requireRescueAuth,
    (req: RescueAuthenticatedRequest, res) => {
      const availability = req.body?.availability;
      const valid = new Set<OfficerAvailability>([
        'available',
        'busy',
        'off_duty',
      ]);
      if (!valid.has(availability)) {
        res.status(400).json({ error: 'Invalid availability status.' });
        return;
      }
      const result = jeevsetuStore.updateOfficerAvailabilityBySelf(
        req.officerId || '',
        availability
      );
      if (result.error) {
        res.status(400).json({ error: result.error });
        return;
      }
      res.json({
        officer: result.officer,
        dashboard: jeevsetuStore.getRescueDashboardState(req.officerId || ''),
      });
    }
  );

  app.patch(
    '/api/rescue/profile',
    requireRescueAuth,
    (req: RescueAuthenticatedRequest, res) => {
      const { phone, radioChannel, vehicleType } = req.body ?? {};
      const result = jeevsetuStore.updateOfficerProfileBySelf(
        req.officerId || '',
        { phone, radioChannel, vehicleType }
      );
      if (result.error) {
        res.status(400).json({ error: result.error });
        return;
      }
      res.json({
        officer: result.officer,
        dashboard: jeevsetuStore.getRescueDashboardState(req.officerId || ''),
      });
    }
  );

  app.post(
    '/api/rescue/location',
    requireRescueAuth,
    (req: RescueAuthenticatedRequest, res) => {
      const { lat, lng } = req.body ?? {};
      if (!isValidCoord(lat, lng)) {
        res.status(400).json({ error: 'Valid GPS coordinates are required.' });
        return;
      }
      const result = jeevsetuStore.updateOfficerLocationBySelf(
        req.officerId || '',
        { lat, lng }
      );
      if (result.error) {
        res.status(400).json({ error: result.error });
        return;
      }
      res.json({
        officer: result.officer,
        dashboard: jeevsetuStore.getRescueDashboardState(req.officerId || ''),
      });
    }
  );

  app.post(
    '/api/rescue/hazards',
    requireRescueAuth,
    (req: RescueAuthenticatedRequest, res) => {
      const b = req.body ?? {};
      const type: HazardType = VALID_HAZARD_TYPES.has(b.type)
        ? b.type
        : 'blocked_road';
      const severity: HazardSeverity = VALID_SEVERITIES.has(b.severity)
        ? b.severity
        : 'critical';
      if (typeof b.title !== 'string' || !b.title.trim()) {
        res.status(400).json({ error: 'Hazard title is required.' });
        return;
      }
      if (
        typeof b.description !== 'string' ||
        b.description.trim().length < 5
      ) {
        res.status(400).json({
          error: 'Please enter a hazard description (at least 5 characters).',
        });
        return;
      }
      if (!isValidCoord(Number(b.lat), Number(b.lng))) {
        res.status(400).json({ error: 'Valid coordinates are required.' });
        return;
      }

      const result = jeevsetuStore.reportHazardByOfficer(req.officerId || '', {
        sosId: typeof b.sosId === 'string' ? b.sosId : undefined,
        type,
        severity,
        title: b.title,
        description: b.description,
        lat: Number(b.lat),
        lng: Number(b.lng),
      });
      if (result.error) {
        res.status(400).json({ error: result.error });
        return;
      }
      res.status(201).json({
        hazard: result.hazard,
        dashboard: jeevsetuStore.getRescueDashboardState(req.officerId || ''),
      });
    }
  );

  app.post(
    '/api/rescue/sos/:id/accept',
    requireRescueAuth,
    (req: RescueAuthenticatedRequest, res) => {
      const result = jeevsetuStore.acceptSosByOfficer(
        req.params.id,
        req.officerId || ''
      );
      if (result.error) {
        res.status(400).json({ error: result.error });
        return;
      }
      res.json({
        sos: result.sos,
        dashboard: jeevsetuStore.getRescueDashboardState(req.officerId || ''),
      });
    }
  );

  app.post(
    '/api/rescue/sos/:id/reject',
    requireRescueAuth,
    (req: RescueAuthenticatedRequest, res) => {
      const reason =
        typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';
      if (reason.length < 5) {
        res.status(400).json({
          error: 'Please provide a brief rejection reason (min. 5 characters).',
        });
        return;
      }
      const result = jeevsetuStore.rejectSosByOfficer(
        req.params.id,
        req.officerId || '',
        reason
      );
      if (result.error) {
        res.status(400).json({ error: result.error });
        return;
      }
      res.json({
        sos: result.sos,
        dashboard: jeevsetuStore.getRescueDashboardState(req.officerId || ''),
      });
    }
  );

  app.post(
    '/api/rescue/sos/:id/start',
    requireRescueAuth,
    (req: RescueAuthenticatedRequest, res) => {
      const result = jeevsetuStore.startSosRescueByOfficer(
        req.params.id,
        req.officerId || ''
      );
      if (result.error) {
        res.status(400).json({ error: result.error });
        return;
      }
      res.json({
        sos: result.sos,
        dashboard: jeevsetuStore.getRescueDashboardState(req.officerId || ''),
      });
    }
  );

  app.post(
    '/api/rescue/sos/:id/inaccessible',
    requireRescueAuth,
    (req: RescueAuthenticatedRequest, res) => {
      const reason =
        typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';
      if (reason.length < 5) {
        res.status(400).json({
          error:
            'Please explain why this location is inaccessible (min. 5 characters).',
        });
        return;
      }
      const result = jeevsetuStore.reportInaccessibleByOfficer(
        req.params.id,
        req.officerId || '',
        reason
      );
      if (result.error) {
        res.status(400).json({ error: result.error });
        return;
      }
      res.json({
        sos: result.sos,
        dashboard: jeevsetuStore.getRescueDashboardState(req.officerId || ''),
      });
    }
  );

  app.post(
    '/api/rescue/sos/:id/complete',
    requireRescueAuth,
    (req: RescueAuthenticatedRequest, res) => {
      const result = jeevsetuStore.completeSosByOfficer(
        req.params.id,
        req.officerId || ''
      );
      if (result.error) {
        res.status(400).json({ error: result.error });
        return;
      }
      res.json({
        sos: result.sos,
        dashboard: jeevsetuStore.getRescueDashboardState(req.officerId || ''),
      });
    }
  );

  // --- Vite Dev Middleware or Production Static Serving ---
  if (!IS_PRODUCTION) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Jeevsetu full-stack server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
