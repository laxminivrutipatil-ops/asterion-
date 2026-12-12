import crypto from 'node:crypto';

const SESSION_SECRET =
  process.env.SESSION_SECRET?.trim() || crypto.randomBytes(32).toString('hex');

const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours
const revokedTokenIds = new Set<string>();

export interface AdminTokenPayload {
  jti: string;
  email: string;
  role: 'admin';
  exp: number;
}

export interface RescueTokenPayload {
  jti: string;
  officerId: string;
  email: string;
  role: 'rescue';
  exp: number;
}

type AnyTokenPayload = AdminTokenPayload | RescueTokenPayload;

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  const keyBuf = Buffer.from(keyHex, 'hex');
  const derivedBuf = crypto.scryptSync(password, salt, 64);
  if (keyBuf.length !== derivedBuf.length) return false;
  return crypto.timingSafeEqual(keyBuf, derivedBuf);
}

export function safeEqualSecret(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

export function getEnvAdminCredentials(): {
  email: string;
  password: string;
} | null {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD?.trim();
  if (email && password) {
    return { email, password };
  }
  return null;
}

export function computeEnvFingerprint(creds: {
  email: string;
  password: string;
}): string {
  return crypto
    .createHash('sha256')
    .update(`${creds.email}\0${creds.password}`)
    .digest('hex');
}

function signTokenPayload(payload: AnyTokenPayload): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString(
    'base64url'
  );
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

function verifySignedToken(token: string): AnyTokenPayload | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;

  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');

  if (!safeEqualSecret(sig, expectedSig)) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8')
    ) as AnyTokenPayload;
    if (
      !parsed ||
      typeof parsed.email !== 'string' ||
      typeof parsed.jti !== 'string' ||
      typeof parsed.exp !== 'number'
    ) {
      return null;
    }
    if (Date.now() > parsed.exp) return null;
    if (revokedTokenIds.has(parsed.jti)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function createAdminToken(email: string): string {
  return signTokenPayload({
    jti: crypto.randomUUID(),
    email: email.toLowerCase(),
    role: 'admin',
    exp: Date.now() + SESSION_TTL_MS,
  });
}

export function verifyAdminToken(token: string): AdminTokenPayload | null {
  const parsed = verifySignedToken(token);
  if (!parsed || parsed.role !== 'admin') return null;
  return parsed;
}

export function revokeAdminToken(token: string): void {
  const verified = verifyAdminToken(token);
  if (verified) {
    revokedTokenIds.add(verified.jti);
  }
}

export function createRescueToken(officerId: string, email: string): string {
  return signTokenPayload({
    jti: crypto.randomUUID(),
    officerId,
    email: email.toLowerCase(),
    role: 'rescue',
    exp: Date.now() + SESSION_TTL_MS,
  });
}

export function verifyRescueToken(token: string): RescueTokenPayload | null {
  const parsed = verifySignedToken(token);
  if (
    !parsed ||
    parsed.role !== 'rescue' ||
    typeof parsed.officerId !== 'string'
  ) {
    return null;
  }
  return parsed;
}

export function revokeRescueToken(token: string): void {
  const verified = verifyRescueToken(token);
  if (verified) {
    revokedTokenIds.add(verified.jti);
  }
}
