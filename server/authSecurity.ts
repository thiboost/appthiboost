import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import path from 'path';

export const SUPER_ADMIN_EMAIL = 'paulgoliath79@gmail.com';
export const SUPER_ADMIN_UID = 'admin_paulgoliath79';
export const SUPER_ADMIN_CORE9 = '690376452';
export const SUPER_ADMIN_PHONE = '+237690376452';

const PHONE_REGISTRY_FILE = path.resolve(process.cwd(), 'server', 'phone_registry.json');
const SESSION_COOKIE_NAME = 'thiboost_auth_session';
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;

// Signed session secret: env var first, ephemeral cryptographic random fallback (never written to disk)
const SESSION_SIGNING_SECRET: string =
  (process.env.AUTH_SESSION_SECRET || '').trim() || crypto.randomBytes(32).toString('hex');

// Load Firebase web config for ID token verification and Firestore REST lookup
let firebaseWebConfig: { projectId?: string; apiKey?: string; firestoreDatabaseId?: string } = {};
try {
  const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
  if (fs.existsSync(cfgPath)) {
    firebaseWebConfig = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
  }
} catch {
  // ignore
}

export interface CanonicalPhoneInfo {
  rawDigits: string;
  cleanDigits: string;
  core9: string;
  internationalDigits: string;
  formattedPlus: string;
  allVariants: string[];
}

export interface RegisteredAccountRecord {
  uid: string;
  phoneNumber?: string | null;
  phoneClean?: string | null;
  core9?: string | null;
  variants: string[];
  email?: string | null;
  displayName: string;
  role: 'user' | 'sub_admin' | 'admin';
  passwordHash?: string | null;
  isVIP?: boolean;
  referralCode?: string;
  referredBy?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface VerifiedSessionPayload {
  sid: string;
  uid: string;
  email: string | null;
  phoneNumber: string | null;
  displayName: string;
  role: 'user' | 'sub_admin' | 'admin';
  iat: number;
  exp: number;
}

const registryByUid = new Map<string, RegisteredAccountRecord>();
const registryByVariant = new Map<string, string>(); // variant -> uid
const registryByEmail = new Map<string, string>(); // lowercase email -> uid
const activeSessions = new Map<string, { account: any; updatedAt: number; exp: number }>();
const firebaseTokenCache = new Map<string, { uid: string; email: string | null; emailVerified: boolean; phoneNumber: string | null; displayName: string | null; exp: number }>();
const phoneLockChains = new Map<string, Promise<void>>();

/**
 * Normalizes any raw phone number into canonical digits, Cameroon/international variants, and core9.
 */
export function canonicalizePhone(rawPhone?: string | null, defaultCountryCode = '+237'): CanonicalPhoneInfo {
  const stripped = String(rawPhone || '').replace(/^phone_/i, '').trim();
  let digits = stripped.replace(/\D/g, '');
  if (!digits) {
    return {
      rawDigits: '',
      cleanDigits: '',
      core9: '',
      internationalDigits: '',
      formattedPlus: '',
      allVariants: [],
    };
  }

  const ccDigits = defaultCountryCode.replace(/\D/g, '') || '237';
  const hadExplicitIntlPrefix = stripped.startsWith('+') || digits.startsWith('00');

  if (digits.startsWith('00')) {
    digits = digits.slice(2);
  }
  while (digits.startsWith('0') && digits.length > 8) {
    digits = digits.slice(1);
  }

  if (digits.length < 6) {
    return {
      rawDigits: digits,
      cleanDigits: digits,
      core9: digits,
      internationalDigits: digits,
      formattedPlus: `+${digits}`,
      allVariants: [digits],
    };
  }

  let internationalDigits = digits;
  let core9 = digits;

  if (digits.length === 9 && (digits.startsWith('6') || digits.startsWith('2'))) {
    internationalDigits = `237${digits}`;
    core9 = digits;
  } else if (digits.length === 12 && digits.startsWith('237')) {
    internationalDigits = digits;
    core9 = digits.slice(3);
  } else if (!hadExplicitIntlPrefix && !digits.startsWith(ccDigits) && digits.length <= 10) {
    internationalDigits = `${ccDigits}${digits}`;
    core9 = digits.length >= 9 ? digits.slice(-9) : digits;
  } else if (digits.length > 9) {
    core9 = digits.slice(-9);
  }

  const variants = new Set<string>();
  variants.add(digits);
  if (internationalDigits) variants.add(internationalDigits);
  if (core9 && core9.length >= 8) {
    variants.add(core9);
    variants.add(`0${core9}`);
    if (core9.startsWith('6') || core9.startsWith('2')) {
      variants.add(`237${core9}`);
    }
  }
  if (!digits.startsWith('0')) {
    variants.add(`0${digits}`);
  }

  return {
    rawDigits: digits,
    cleanDigits: internationalDigits || digits,
    core9,
    internationalDigits: internationalDigits || digits,
    formattedPlus: internationalDigits ? `+${internationalDigits}` : `+${digits}`,
    allVariants: Array.from(variants).filter((v) => v.length >= 6),
  };
}

/**
 * Serializes operations on any phone number variants to eliminate concurrent duplicate-registration races.
 */
export async function withPhoneLock<T>(variants: string[], fn: () => Promise<T>): Promise<T> {
  const keys = Array.from(new Set(variants.map((v) => v.replace(/\D/g, '')).filter(Boolean))).sort();
  if (keys.length === 0) return fn();

  // Acquire locks sequentially in sorted canonical order to prevent deadlocks
  const releases: Array<() => void> = [];
  for (const key of keys) {
    const prev = phoneLockChains.get(key) || Promise.resolve();
    let release!: () => void;
    const next = new Promise<void>((resolve) => {
      release = resolve;
    });
    const chained = prev.then(() => next);
    phoneLockChains.set(key, chained);
    await prev;
    releases.push(() => {
      release();
      if (phoneLockChains.get(key) === chained) {
        phoneLockChains.delete(key);
      }
    });
  }

  try {
    return await fn();
  } finally {
    for (const rel of releases.reverse()) {
      rel();
    }
  }
}

export function hashSecret(plain: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(plain, salt, 64).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

export function verifySecret(plain: string, storedHash?: string | null): boolean {
  if (!plain || !storedHash) return false;
  if (storedHash.startsWith('scrypt:')) {
    const parts = storedHash.split(':');
    if (parts.length !== 3) return false;
    const [, salt, hexHash] = parts;
    if (!salt || !hexHash) return false;
    try {
      const derived = crypto.scryptSync(plain, salt, 64);
      const expected = Buffer.from(hexHash, 'hex');
      if (derived.length !== expected.length) return false;
      return crypto.timingSafeEqual(derived, expected);
    } catch {
      return false;
    }
  }
  // Constant-time fallback ONLY for migrating legacy plaintext hashes in memory
  const a = Buffer.from(plain, 'utf8');
  const b = Buffer.from(storedHash, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function indexRecord(rec: RegisteredAccountRecord) {
  registryByUid.set(rec.uid.toLowerCase(), rec);
  if (rec.email) {
    const cleanEmail = rec.email.trim().toLowerCase();
    if (cleanEmail && !cleanEmail.endsWith('@thiboost.user') && !cleanEmail.endsWith('@client.thiboost')) {
      registryByEmail.set(cleanEmail, rec.uid);
    }
  }
  const allVars = new Set<string>(rec.variants || []);
  if (rec.phoneNumber) {
    for (const v of canonicalizePhone(rec.phoneNumber).allVariants) allVars.add(v);
  }
  if (rec.phoneClean) {
    for (const v of canonicalizePhone(rec.phoneClean).allVariants) allVars.add(v);
  }
  if (rec.uid.toLowerCase().startsWith('phone_')) {
    for (const v of canonicalizePhone(rec.uid).allVariants) allVars.add(v);
  }
  rec.variants = Array.from(allVars);
  for (const v of rec.variants) {
    registryByVariant.set(v, rec.uid);
  }
}

export function loadPhoneRegistry(): void {
  try {
    const dir = path.dirname(PHONE_REGISTRY_FILE);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    if (fs.existsSync(PHONE_REGISTRY_FILE)) {
      const raw = JSON.parse(fs.readFileSync(PHONE_REGISTRY_FILE, 'utf8'));
      const records = Array.isArray(raw?.records) ? raw.records : Array.isArray(raw) ? raw : [];
      for (const rec of records) {
        if (rec && rec.uid) {
          indexRecord(rec);
        }
      }
    }
  } catch {
    // non-blocking
  }
}

export function savePhoneRegistry(): void {
  try {
    const dir = path.dirname(PHONE_REGISTRY_FILE);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    const payload = {
      updatedAt: new Date().toISOString(),
      records: Array.from(registryByUid.values()),
    };
    fs.writeFileSync(PHONE_REGISTRY_FILE, JSON.stringify(payload, null, 2), 'utf8');
  } catch {
    // non-blocking
  }
}

loadPhoneRegistry();

export function findRegisteredByPhone(rawPhone?: string | null, defaultCountryCode = '+237'): RegisteredAccountRecord | null {
  const info = canonicalizePhone(rawPhone, defaultCountryCode);
  for (const v of info.allVariants) {
    const uid = registryByVariant.get(v);
    if (uid) {
      const rec = registryByUid.get(uid.toLowerCase());
      if (rec) return rec;
    }
  }
  if (info.internationalDigits) {
    const direct = registryByUid.get(`phone_${info.internationalDigits}`.toLowerCase());
    if (direct) return direct;
  }
  return null;
}

export function findRegisteredByEmail(rawEmail?: string | null): RegisteredAccountRecord | null {
  const clean = String(rawEmail || '').trim().toLowerCase();
  if (!clean) return null;
  const uid = registryByEmail.get(clean);
  if (uid) {
    return registryByUid.get(uid.toLowerCase()) || null;
  }
  return null;
}

export function findRegisteredByUid(uid?: string | null): RegisteredAccountRecord | null {
  const clean = String(uid || '').trim().toLowerCase();
  if (!clean) return null;
  return registryByUid.get(clean) || null;
}

export function listAllRegisteredAccounts(): RegisteredAccountRecord[] {
  return Array.from(registryByUid.values());
}

export function upsertRegisteredAccount(rec: RegisteredAccountRecord): RegisteredAccountRecord {
  indexRecord(rec);
  savePhoneRegistry();
  return rec;
}

export function removeRegisteredAccount(criteria: { uid?: string | null; email?: string | null; phoneNumber?: string | null }): void {
  const cleanUid = String(criteria.uid || '').trim().toLowerCase();
  const cleanEmail = String(criteria.email || '').trim().toLowerCase();
  if (cleanEmail === SUPER_ADMIN_EMAIL || cleanUid === SUPER_ADMIN_UID.toLowerCase()) {
    return;
  }

  let target: RegisteredAccountRecord | null = null;
  if (cleanUid) target = registryByUid.get(cleanUid) || null;
  if (!target && cleanEmail) target = findRegisteredByEmail(cleanEmail);
  if (!target && criteria.phoneNumber) target = findRegisteredByPhone(criteria.phoneNumber);

  if (target) {
    if (target.email?.toLowerCase() === SUPER_ADMIN_EMAIL || target.uid === SUPER_ADMIN_UID) {
      return;
    }
    registryByUid.delete(target.uid.toLowerCase());
    if (target.email) {
      registryByEmail.delete(target.email.trim().toLowerCase());
    }
    for (const v of target.variants || []) {
      if (registryByVariant.get(v)?.toLowerCase() === target.uid.toLowerCase()) {
        registryByVariant.delete(v);
      }
    }
    savePhoneRegistry();
  }
}

export function clearNonAdminPhoneRegistry(): void {
  for (const [k, rec] of Array.from(registryByUid.entries())) {
    if (rec.email?.toLowerCase() === SUPER_ADMIN_EMAIL || rec.uid === SUPER_ADMIN_UID) {
      continue;
    }
    registryByUid.delete(k);
    if (rec.email) registryByEmail.delete(rec.email.trim().toLowerCase());
    for (const v of rec.variants || []) {
      registryByVariant.delete(v);
    }
  }
  savePhoneRegistry();
}

export function isSuperAdminIdentifier(opts: { uid?: string | null; email?: string | null; phoneNumber?: string | null }): boolean {
  const email = String(opts.email || '').trim().toLowerCase();
  if (email === SUPER_ADMIN_EMAIL) return true;
  const uid = String(opts.uid || '').trim().toLowerCase();
  if (uid === SUPER_ADMIN_UID || uid === SUPER_ADMIN_EMAIL) return true;
  const info = canonicalizePhone(opts.phoneNumber || (uid.startsWith('phone_') ? uid : ''));
  if (info.core9 === SUPER_ADMIN_CORE9) return true;
  return false;
}

export function isFirstRunAdminClaimRequired(): boolean {
  const envPass = (process.env.ADMIN_ACCESS_PASSCODE || '').trim();
  if (envPass.length >= 6) return false;
  const adminRec = registryByUid.get(SUPER_ADMIN_UID);
  if (adminRec?.passwordHash) return false;
  return true;
}

export function verifySuperAdminPasscode(candidatePassword: string): { ok: boolean; needsSetup: boolean } {
  const envPass = (process.env.ADMIN_ACCESS_PASSCODE || '').trim();
  if (envPass.length >= 6) {
    const ok = envPass.startsWith('scrypt:')
      ? verifySecret(candidatePassword, envPass)
      : verifySecret(candidatePassword, envPass);
    return { ok, needsSetup: false };
  }

  const adminRec = registryByUid.get(SUPER_ADMIN_UID);
  if (adminRec?.passwordHash) {
    return { ok: verifySecret(candidatePassword, adminRec.passwordHash), needsSetup: false };
  }

  return { ok: false, needsSetup: true };
}

export function setSuperAdminPasscodeHash(newPasscode: string): RegisteredAccountRecord {
  const now = new Date().toISOString();
  const existing = registryByUid.get(SUPER_ADMIN_UID);
  const rec: RegisteredAccountRecord = {
    uid: SUPER_ADMIN_UID,
    email: SUPER_ADMIN_EMAIL,
    phoneNumber: SUPER_ADMIN_PHONE,
    phoneClean: '237690376452',
    core9: SUPER_ADMIN_CORE9,
    variants: canonicalizePhone(SUPER_ADMIN_PHONE).allVariants,
    displayName: existing?.displayName || 'Paul Goliath (Admin Principal)',
    role: 'admin',
    passwordHash: hashSecret(newPasscode),
    isVIP: true,
    referralCode: 'TB-ADMIN',
    createdAt: existing?.createdAt || '2026-01-01T00:00:00.000Z',
    updatedAt: now,
  };
  return upsertRegisteredAccount(rec);
}

/**
 * Checks Firestore via REST API whether a phone variant already has an existing lock/account.
 * Safe non-throwing best-effort check to complement local persistent registry.
 */
export async function checkPhoneExistsInFirestoreRest(variants: string[], idToken?: string | null): Promise<{
  exists: boolean;
  uid?: string;
  hasPasswordField?: boolean;
  legacyPassword?: string;
  role?: string;
  displayName?: string;
  email?: string;
  phoneNumber?: string;
  walletBalanceUSD?: number;
}> {
  const projectId = firebaseWebConfig.projectId;
  const dbId = firebaseWebConfig.firestoreDatabaseId || '(default)';
  if (!projectId || variants.length === 0) {
    return { exists: false };
  }

  const headers: Record<string, string> = {};
  if (idToken) {
    headers['Authorization'] = `Bearer ${idToken}`;
  }

  const base = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/${encodeURIComponent(dbId)}/documents`;

  const extractString = (field: any): string | undefined =>
    typeof field?.stringValue === 'string' ? field.stringValue : undefined;
  const extractNum = (field: any): number | undefined =>
    typeof field?.doubleValue === 'number'
      ? field.doubleValue
      : typeof field?.integerValue === 'string'
      ? Number(field.integerValue)
      : undefined;

  for (const variant of variants.slice(0, 6)) {
    const cleanVar = variant.replace(/\D/g, '');
    if (!cleanVar) continue;

    // 1. Check immutable phone_registry/{variant}
    try {
      const regRes = await fetch(`${base}/phone_registry/${encodeURIComponent(cleanVar)}`, {
        headers,
        signal: AbortSignal.timeout(2500),
      });
      if (regRes.ok) {
        const regJson: any = await regRes.json().catch(() => null);
        if (regJson?.fields) {
          return {
            exists: true,
            uid: extractString(regJson.fields.uid) || extractString(regJson.fields.uidRef) || `phone_${cleanVar}`,
          };
        }
      }
    } catch {
      // ignore timeout/network
    }

    // 2. Check phone_accounts/{variant}
    try {
      const pRes = await fetch(`${base}/phone_accounts/${encodeURIComponent(cleanVar)}`, {
        headers,
        signal: AbortSignal.timeout(2500),
      });
      if (pRes.ok) {
        const pJson: any = await pRes.json().catch(() => null);
        if (pJson?.fields) {
          const f = pJson.fields;
          const legacyPass = extractString(f.password);
          return {
            exists: true,
            uid: extractString(f.uid) || `phone_${cleanVar}`,
            hasPasswordField: Boolean(legacyPass || extractString(f.passwordHash)),
            legacyPassword: legacyPass,
            role: extractString(f.role),
            displayName: extractString(f.displayName),
            email: extractString(f.email),
            phoneNumber: extractString(f.phoneNumber),
            walletBalanceUSD: extractNum(f.walletBalanceUSD),
          };
        }
      }
    } catch {
      // ignore
    }

    // 3. Check users/phone_{variant}
    try {
      const uRes = await fetch(`${base}/users/${encodeURIComponent(`phone_${cleanVar}`)}`, {
        headers,
        signal: AbortSignal.timeout(2500),
      });
      if (uRes.ok) {
        const uJson: any = await uRes.json().catch(() => null);
        if (uJson?.fields) {
          const f = uJson.fields;
          const legacyPass = extractString(f.password);
          return {
            exists: true,
            uid: `phone_${cleanVar}`,
            hasPasswordField: Boolean(legacyPass || extractString(f.passwordHash)),
            legacyPassword: legacyPass,
            role: extractString(f.role),
            displayName: extractString(f.displayName),
            email: extractString(f.email),
            phoneNumber: extractString(f.phoneNumber),
            walletBalanceUSD: extractNum(f.walletBalanceUSD),
          };
        }
      }
    } catch {
      // ignore
    }
  }

  return { exists: false };
}

/**
 * Verifies a Firebase Auth ID Token via official Identity Toolkit accounts:lookup endpoint.
 */
export async function verifyFirebaseIdToken(idToken: string): Promise<{
  uid: string;
  email: string | null;
  emailVerified: boolean;
  phoneNumber: string | null;
  displayName: string | null;
} | null> {
  const cleanToken = (idToken || '').trim();
  if (!cleanToken || cleanToken.length < 40 || cleanToken.startsWith('tb.')) {
    return null;
  }

  const cached = firebaseTokenCache.get(cleanToken);
  if (cached && cached.exp > Date.now()) {
    return {
      uid: cached.uid,
      email: cached.email,
      emailVerified: cached.emailVerified,
      phoneNumber: cached.phoneNumber,
      displayName: cached.displayName,
    };
  }

  const apiKey = firebaseWebConfig.apiKey;
  if (!apiKey) return null;

  try {
    const res = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken: cleanToken }),
        signal: AbortSignal.timeout(5000),
      }
    );
    if (!res.ok) return null;
    const data: any = await res.json().catch(() => null);
    const user = Array.isArray(data?.users) ? data.users[0] : null;
    if (!user?.localId) return null;

    const verified = {
      uid: String(user.localId),
      email: user.email ? String(user.email).trim().toLowerCase() : null,
      emailVerified: Boolean(user.emailVerified),
      phoneNumber: user.phoneNumber ? String(user.phoneNumber).trim() : null,
      displayName: user.displayName ? String(user.displayName).trim() : null,
    };

    firebaseTokenCache.set(cleanToken, {
      ...verified,
      exp: Date.now() + 5 * 60 * 1000,
    });
    if (firebaseTokenCache.size > 500) {
      const oldestKey = firebaseTokenCache.keys().next().value;
      if (oldestKey) firebaseTokenCache.delete(oldestKey);
    }

    return verified;
  } catch {
    return null;
  }
}

export function createSignedSessionToken(account: {
  uid: string;
  email?: string | null;
  phoneNumber?: string | null;
  displayName?: string | null;
  role?: 'user' | 'sub_admin' | 'admin';
}): { token: string; payload: VerifiedSessionPayload } {
  const now = Date.now();
  const payload: VerifiedSessionPayload = {
    sid: crypto.randomBytes(16).toString('hex'),
    uid: account.uid,
    email: account.email ? String(account.email).trim().toLowerCase() : null,
    phoneNumber: account.phoneNumber ? String(account.phoneNumber).trim() : null,
    displayName: account.displayName || 'Membre ThiBoost',
    role: account.role === 'admin' || account.role === 'sub_admin' ? account.role : 'user',
    iat: now,
    exp: now + SESSION_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SIGNING_SECRET).update(encoded).digest('hex');
  const token = `tb.${encoded}.${sig}`;

  activeSessions.set(payload.sid, {
    account: {
      uid: payload.uid,
      email: payload.email,
      phoneNumber: payload.phoneNumber,
      displayName: payload.displayName,
      role: payload.role,
    },
    updatedAt: now,
    exp: payload.exp,
  });

  return { token, payload };
}

const revokedSessionIds = new Set<string>();

export function verifySignedSessionToken(rawToken?: string | null): VerifiedSessionPayload | null {
  const token = (rawToken || '').trim();
  if (!token || !token.startsWith('tb.')) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [, encoded, sig] = parts;
  if (!encoded || !sig) return null;

  try {
    const expectedSig = crypto.createHmac('sha256', SESSION_SIGNING_SECRET).update(encoded).digest('hex');
    const a = Buffer.from(sig, 'utf8');
    const b = Buffer.from(expectedSig, 'utf8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return null;
    }
    const decoded = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as VerifiedSessionPayload;
    if (!decoded?.uid || !decoded?.sid || typeof decoded.exp !== 'number' || decoded.exp < Date.now()) {
      return null;
    }
    if (revokedSessionIds.has(decoded.sid)) {
      return null;
    }
    return decoded;
  } catch {
    return null;
  }
}

export function revokeSessionByToken(rawToken?: string | null): void {
  const verified = verifySignedSessionToken(rawToken);
  if (verified?.sid) {
    activeSessions.delete(verified.sid);
    revokedSessionIds.add(verified.sid);
    if (revokedSessionIds.size > 5000) {
      const oldest = revokedSessionIds.values().next().value;
      if (oldest) revokedSessionIds.delete(oldest);
    }
  }
}

export function parseRequestCookies(req: express.Request): Record<string, string> {
  const list: Record<string, string> = {};
  const rc = req.headers.cookie;
  if (rc) {
    rc.split(';').forEach((cookie) => {
      const idx = cookie.indexOf('=');
      if (idx > 0) {
        const key = cookie.slice(0, idx).trim();
        const val = cookie.slice(idx + 1).trim();
        try {
          list[key] = decodeURIComponent(val);
        } catch {
          list[key] = val;
        }
      }
    });
  }
  return list;
}

export function extractRawSessionToken(req: express.Request): string | null {
  const authHeader = String(req.headers.authorization || '').trim();
  if (/^Bearer\s+/i.test(authHeader)) {
    const tok = authHeader.replace(/^Bearer\s+/i, '').trim();
    if (tok.startsWith('tb.')) return tok;
  }
  const sessionHeader = String(req.headers['x-session-token'] || '').trim();
  if (sessionHeader.startsWith('tb.')) return sessionHeader;

  const cookies = parseRequestCookies(req);
  if (cookies[SESSION_COOKIE_NAME] && cookies[SESSION_COOKIE_NAME].startsWith('tb.')) {
    return cookies[SESSION_COOKIE_NAME];
  }
  return null;
}

export function extractRawFirebaseToken(req: express.Request): string | null {
  const fbHeader = String(req.headers['x-firebase-token'] || '').trim();
  if (fbHeader && !fbHeader.startsWith('tb.')) return fbHeader;
  const authHeader = String(req.headers.authorization || '').trim();
  if (/^Bearer\s+/i.test(authHeader)) {
    const tok = authHeader.replace(/^Bearer\s+/i, '').trim();
    if (tok && !tok.startsWith('tb.')) return tok;
  }
  return null;
}

export function setSessionCookie(req: express.Request, res: express.Response, token: string): void {
  const protoHeader = String(req.headers['x-forwarded-proto'] || '').toLowerCase();
  const isHttps = req.secure || protoHeader.includes('https');
  const maxAgeSec = Math.floor(SESSION_TTL_MS / 1000);
  if (isHttps) {
    res.setHeader(
      'Set-Cookie',
      `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; Max-Age=${maxAgeSec}; Path=/; HttpOnly; Secure; SameSite=None; Partitioned`
    );
  } else {
    res.setHeader(
      'Set-Cookie',
      `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; Max-Age=${maxAgeSec}; Path=/; HttpOnly; SameSite=Lax`
    );
  }
}

export function clearSessionCookie(req: express.Request, res: express.Response): void {
  const protoHeader = String(req.headers['x-forwarded-proto'] || '').toLowerCase();
  const isHttps = req.secure || protoHeader.includes('https');
  if (isHttps) {
    res.setHeader(
      'Set-Cookie',
      `${SESSION_COOKIE_NAME}=; Max-Age=0; Path=/; HttpOnly; Secure; SameSite=None; Partitioned`
    );
  } else {
    res.setHeader(
      'Set-Cookie',
      `${SESSION_COOKIE_NAME}=; Max-Age=0; Path=/; HttpOnly; SameSite=Lax`
    );
  }
}

export function getPublicSafeAccount(rec: Partial<RegisteredAccountRecord> & { uid: string }) {
  return {
    uid: rec.uid,
    email: rec.email || null,
    phoneNumber: rec.phoneNumber || undefined,
    displayName: rec.displayName || 'Membre ThiBoost',
    role: rec.role || 'user',
    isVIP: Boolean(rec.isVIP),
    referralCode: rec.referralCode,
    referredBy: rec.referredBy || null,
    createdAt: rec.createdAt || new Date().toISOString(),
  };
}
