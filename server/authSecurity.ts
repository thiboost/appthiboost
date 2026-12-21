import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import path from 'path';

export const SUPER_ADMIN_EMAIL = '';
export const SUPER_ADMIN_UID = 'phone_237681356639';
export const SUPER_ADMIN_CORE9 = '681356639';
export const SUPER_ADMIN_PHONE = '+237681356639';

const PHONE_REGISTRY_FILE = path.resolve(process.cwd(), 'server', 'phone_registry.json');
const ADMIN_CREDENTIAL_FILE = path.resolve(process.cwd(), 'server', '.admin_credential.json');
const SESSION_COOKIE_NAME = 'thiboost_auth_session';
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const ADMIN_SESSION_TTL_MS = 10 * 365 * 24 * 60 * 60 * 1000;
const COOKIE_MAX_AGE_ADMIN_SEC = 400 * 24 * 60 * 60; // Max allowed by modern browsers (auto-renewed on every session check)

interface AdminCredentialStore {
  uid: string;
  phoneNumber: string;
  displayName: string;
  passwordHash: string;
  updatedAt: string;
}
let isolatedAdminCred: AdminCredentialStore | null = null;

// Signed session secret: env var first, persistent gitignored runtime secret fallback (0o600) so server restarts keep sessions valid
const AUTH_SECRET_FILE = path.resolve(process.cwd(), 'server', '.auth_session_secret');
function loadOrCreateAuthSessionSecret(): string {
  const fromEnv = (process.env.AUTH_SESSION_SECRET || '').trim();
  if (fromEnv.length >= 16) return fromEnv;
  try {
    if (fs.existsSync(AUTH_SECRET_FILE)) {
      const fromDisk = fs.readFileSync(AUTH_SECRET_FILE, 'utf8').trim();
      if (fromDisk.length >= 32) return fromDisk;
    }
    fs.mkdirSync(path.dirname(AUTH_SECRET_FILE), { recursive: true });
    const generated = crypto.randomBytes(32).toString('hex');
    fs.writeFileSync(AUTH_SECRET_FILE, generated, { encoding: 'utf8', mode: 0o600 });
    return generated;
  } catch {
    return crypto.randomBytes(32).toString('hex');
  }
}
const SESSION_SIGNING_SECRET: string = loadOrCreateAuthSessionSecret();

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

function loadAdminCredential(): void {
  try {
    if (fs.existsSync(ADMIN_CREDENTIAL_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(ADMIN_CREDENTIAL_FILE, 'utf8'));
      if (parsed && typeof parsed.passwordHash === 'string' && parsed.passwordHash.trim().length > 0) {
        isolatedAdminCred = {
          uid: SUPER_ADMIN_UID,
          phoneNumber: SUPER_ADMIN_PHONE,
          displayName: typeof parsed.displayName === 'string' && parsed.displayName.trim() ? parsed.displayName.trim() : 'Thibault (Admin Principal)',
          passwordHash: parsed.passwordHash.trim(),
          updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
        };
      }
    }
  } catch {
    // non-blocking
  }
}

function saveAdminCredential(store: AdminCredentialStore): void {
  try {
    const dir = path.dirname(ADMIN_CREDENTIAL_FILE);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(ADMIN_CREDENTIAL_FILE, JSON.stringify(store, null, 2), { encoding: 'utf8', mode: 0o600 });
    isolatedAdminCred = store;
  } catch {
    isolatedAdminCred = store;
  }
}

function isProtectedSuperAdminRecord(rec: Partial<RegisteredAccountRecord>): boolean {
  const cleanUid = String(rec.uid || '').trim().toLowerCase();
  if (cleanUid === SUPER_ADMIN_UID.toLowerCase()) return true;
  if (rec.core9 === SUPER_ADMIN_CORE9) return true;
  const info = canonicalizePhone(rec.phoneNumber || rec.phoneClean || (cleanUid.startsWith('phone_') ? cleanUid : ''));
  return info.core9 === SUPER_ADMIN_CORE9;
}

function indexRecord(rec: RegisteredAccountRecord) {
  // Never store or index the Super Admin inside the mutable client/user registry
  if (isProtectedSuperAdminRecord(rec)) {
    return;
  }
  // No regular/user registry entry may ever hold role='admin'
  if (rec.role === 'admin') {
    rec.role = 'user';
  }
  registryByUid.set(rec.uid.toLowerCase(), rec);
  if (rec.email) {
    const cleanEmail = rec.email.trim().toLowerCase();
    if (cleanEmail && !cleanEmail.endsWith('@thiboost.user') && !cleanEmail.endsWith('@client.thiboost')) {
      registryByEmail.set(cleanEmail, rec.uid);
    }
  }
  const superAdminVars = new Set(canonicalizePhone(SUPER_ADMIN_PHONE).allVariants);
  const allVars = new Set<string>();
  for (const v of rec.variants || []) {
    if (!superAdminVars.has(v)) allVars.add(v);
  }
  if (rec.phoneNumber) {
    for (const v of canonicalizePhone(rec.phoneNumber).allVariants) {
      if (!superAdminVars.has(v)) allVars.add(v);
    }
  }
  if (rec.phoneClean) {
    for (const v of canonicalizePhone(rec.phoneClean).allVariants) {
      if (!superAdminVars.has(v)) allVars.add(v);
    }
  }
  if (rec.uid.toLowerCase().startsWith('phone_')) {
    for (const v of canonicalizePhone(rec.uid).allVariants) {
      if (!superAdminVars.has(v)) allVars.add(v);
    }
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
        if (!rec || !rec.uid) continue;
        // One-time migration: if legacy phone_registry.json held the Super Admin passwordHash, move it to isolatedAdminCred
        if (isProtectedSuperAdminRecord(rec)) {
          if (!isolatedAdminCred && typeof rec.passwordHash === 'string' && rec.passwordHash.trim().length > 0) {
            saveAdminCredential({
              uid: SUPER_ADMIN_UID,
              phoneNumber: SUPER_ADMIN_PHONE,
              displayName: rec.displayName || 'Thibault (Admin Principal)',
              passwordHash: rec.passwordHash.trim(),
              updatedAt: rec.updatedAt || new Date().toISOString(),
            });
          }
          continue;
        }
        indexRecord(rec);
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
      records: Array.from(registryByUid.values()).filter((rec) => !isProtectedSuperAdminRecord(rec)),
    };
    fs.writeFileSync(PHONE_REGISTRY_FILE, JSON.stringify(payload, null, 2), 'utf8');
  } catch {
    // non-blocking
  }
}

loadAdminCredential();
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
  if (isProtectedSuperAdminRecord(rec)) {
    // Never write or overwrite Super Admin inside the client user registry
    return getSuperAdminPublicRecord();
  }
  if (rec.role === 'admin') {
    rec = { ...rec, role: 'user' };
  }
  indexRecord(rec);
  savePhoneRegistry();
  return rec;
}

export function removeRegisteredAccount(criteria: { uid?: string | null; email?: string | null; phoneNumber?: string | null }): number {
  const cleanUid = String(criteria.uid || '').trim().toLowerCase();
  const cleanEmail = String(criteria.email || '').trim().toLowerCase();
  if (
    (SUPER_ADMIN_EMAIL && cleanEmail === SUPER_ADMIN_EMAIL) ||
    cleanUid === SUPER_ADMIN_UID.toLowerCase()
  ) {
    return 0;
  }

  const targetVariants = new Set<string>();
  const addPhoneVars = (raw?: string | null) => {
    if (!raw) return;
    const info = canonicalizePhone(raw);
    for (const v of info.allVariants) targetVariants.add(v);
    if (info.core9) targetVariants.add(info.core9);
  };
  addPhoneVars(criteria.phoneNumber);
  if (cleanUid.startsWith('phone_')) addPhoneVars(cleanUid);

  const toDelete = new Set<string>();
  for (const [key, rec] of registryByUid.entries()) {
    if (
      rec.uid === SUPER_ADMIN_UID ||
      rec.core9 === SUPER_ADMIN_CORE9 ||
      (SUPER_ADMIN_EMAIL && rec.email?.toLowerCase() === SUPER_ADMIN_EMAIL)
    ) {
      continue;
    }
    const recUid = rec.uid.trim().toLowerCase();
    const recEmail = rec.email ? rec.email.trim().toLowerCase() : '';
    const matchesUid = Boolean(cleanUid && (recUid === cleanUid || key === cleanUid));
    const matchesEmail = Boolean(cleanEmail && recEmail === cleanEmail);
    const matchesPhone =
      targetVariants.size > 0 &&
      (
        (rec.core9 && targetVariants.has(rec.core9)) ||
        (rec.variants || []).some((v) => targetVariants.has(v)) ||
        (rec.phoneClean && canonicalizePhone(rec.phoneClean).allVariants.some((v) => targetVariants.has(v)))
      );

    if (matchesUid || matchesEmail || matchesPhone) {
      toDelete.add(key);
    }
  }

  for (const key of toDelete) {
    const rec = registryByUid.get(key);
    if (!rec) continue;
    registryByUid.delete(key);
    if (rec.email) {
      const em = rec.email.trim().toLowerCase();
      if (registryByEmail.get(em)?.toLowerCase() === rec.uid.toLowerCase()) {
        registryByEmail.delete(em);
      }
    }
    for (const v of rec.variants || []) {
      if (registryByVariant.get(v)?.toLowerCase() === rec.uid.toLowerCase()) {
        registryByVariant.delete(v);
      }
    }
  }

  if (toDelete.size > 0) {
    savePhoneRegistry();
  }
  return toDelete.size;
}

export function clearNonAdminPhoneRegistry(): void {
  for (const [k, rec] of Array.from(registryByUid.entries())) {
    if (
      rec.uid === SUPER_ADMIN_UID ||
      rec.core9 === SUPER_ADMIN_CORE9 ||
      (SUPER_ADMIN_EMAIL && rec.email?.toLowerCase() === SUPER_ADMIN_EMAIL)
    ) {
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
  if (SUPER_ADMIN_EMAIL && email === SUPER_ADMIN_EMAIL) return true;
  const uid = String(opts.uid || '').trim().toLowerCase();
  if (uid === SUPER_ADMIN_UID.toLowerCase()) return true;
  const info = canonicalizePhone(opts.phoneNumber || (uid.startsWith('phone_') ? uid : ''));
  if (info.core9 === SUPER_ADMIN_CORE9) return true;
  return false;
}

export function getSuperAdminPublicRecord(): RegisteredAccountRecord {
  return {
    uid: SUPER_ADMIN_UID,
    email: null,
    phoneNumber: SUPER_ADMIN_PHONE,
    phoneClean: '237681356639',
    core9: SUPER_ADMIN_CORE9,
    variants: canonicalizePhone(SUPER_ADMIN_PHONE).allVariants,
    displayName: isolatedAdminCred?.displayName || 'Thibault (Admin Principal)',
    role: 'admin',
    isVIP: true,
    referralCode: 'TB-ADMIN',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: isolatedAdminCred?.updatedAt || new Date().toISOString(),
  };
}

export function isFirstRunAdminClaimRequired(): boolean {
  const envPass = (process.env.ADMIN_ACCESS_PASSCODE || '').trim();
  if (envPass.length >= 6) return false;
  if (isolatedAdminCred?.passwordHash) return false;
  return true;
}

export function verifySuperAdminPasscode(candidatePassword: string): { ok: boolean; needsSetup: boolean } {
  const envPass = (process.env.ADMIN_ACCESS_PASSCODE || '').trim();
  if (envPass.length >= 6) {
    return { ok: verifySecret(candidatePassword, envPass), needsSetup: false };
  }

  if (isolatedAdminCred?.passwordHash) {
    return { ok: verifySecret(candidatePassword, isolatedAdminCred.passwordHash), needsSetup: false };
  }

  return { ok: false, needsSetup: true };
}

export function setSuperAdminPasscodeHash(newPasscode: string): RegisteredAccountRecord {
  const now = new Date().toISOString();
  saveAdminCredential({
    uid: SUPER_ADMIN_UID,
    phoneNumber: SUPER_ADMIN_PHONE,
    displayName: isolatedAdminCred?.displayName || 'Thibault (Admin Principal)',
    passwordHash: hashSecret(newPasscode),
    updatedAt: now,
  });
  return getSuperAdminPublicRecord();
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
  referralCode?: string;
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

  const checkVariant = async (rawVariant: string) => {
    const cleanVar = rawVariant.replace(/\D/g, '');
    if (!cleanVar) return null;

    const fetchDoc = async (collectionName: string, docId: string) => {
      try {
        const res = await fetch(`${base}/${collectionName}/${encodeURIComponent(docId)}`, {
          headers,
          signal: AbortSignal.timeout(2500),
        });
        if (!res.ok) return null;
        const json: any = await res.json().catch(() => null);
        return json?.fields ? json.fields : null;
      } catch {
        return null;
      }
    };

    const [pFields, uFields, regFields] = await Promise.all([
      fetchDoc('phone_accounts', cleanVar),
      fetchDoc('users', `phone_${cleanVar}`),
      fetchDoc('phone_registry', cleanVar),
    ]);

    if (pFields) {
      const legacyPass = extractString(pFields.password);
      return {
        exists: true,
        uid: extractString(pFields.uid) || `phone_${cleanVar}`,
        hasPasswordField: Boolean(legacyPass || extractString(pFields.passwordHash)),
        legacyPassword: legacyPass,
        role: extractString(pFields.role),
        displayName: extractString(pFields.displayName),
        email: extractString(pFields.email),
        phoneNumber: extractString(pFields.phoneNumber),
        referralCode: extractString(pFields.referralCode),
        walletBalanceUSD: extractNum(pFields.walletBalanceUSD),
      };
    }

    if (uFields) {
      const legacyPass = extractString(uFields.password);
      return {
        exists: true,
        uid: extractString(uFields.uid) || `phone_${cleanVar}`,
        hasPasswordField: Boolean(legacyPass || extractString(uFields.passwordHash)),
        legacyPassword: legacyPass,
        role: extractString(uFields.role),
        displayName: extractString(uFields.displayName),
        email: extractString(uFields.email),
        phoneNumber: extractString(uFields.phoneNumber),
        referralCode: extractString(uFields.referralCode),
        walletBalanceUSD: extractNum(uFields.walletBalanceUSD),
      };
    }

    // Ignore orphaned phone_registry entries whose referenced user doc was already deleted
    if (regFields) {
      const matchedUid = extractString(regFields.uid) || extractString(regFields.uidRef);
      if (matchedUid && matchedUid !== `phone_${cleanVar}`) {
        const refUserFields = await fetchDoc('users', matchedUid);
        if (refUserFields) {
          const legacyPass = extractString(refUserFields.password);
          return {
            exists: true,
            uid: matchedUid,
            hasPasswordField: Boolean(legacyPass || extractString(refUserFields.passwordHash)),
            legacyPassword: legacyPass,
            role: extractString(refUserFields.role),
            displayName: extractString(refUserFields.displayName),
            email: extractString(refUserFields.email),
            phoneNumber: extractString(refUserFields.phoneNumber),
            referralCode: extractString(refUserFields.referralCode),
            walletBalanceUSD: extractNum(refUserFields.walletBalanceUSD),
          };
        }
      }
    }

    return null;
  };

  const results = await Promise.all(variants.slice(0, 6).map(checkVariant));
  const match = results.find((r) => r && r.exists);
  if (match) {
    return match;
  }

  return { exists: false };
}

export async function checkEmailExistsInFirestoreRest(email: string): Promise<{
  exists: boolean;
  uid?: string;
  role?: string;
  displayName?: string;
  email?: string;
  phoneNumber?: string;
  referralCode?: string;
  walletBalanceUSD?: number;
}> {
  const cleanEmail = String(email || '').trim().toLowerCase();
  const projectId = firebaseWebConfig.projectId;
  const dbId = firebaseWebConfig.firestoreDatabaseId || '(default)';
  if (!projectId || !cleanEmail || !cleanEmail.includes('@')) {
    return { exists: false };
  }

  const base = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/${encodeURIComponent(dbId)}/documents`;
  const emailUid = `email_${crypto.createHash('sha256').update(cleanEmail).digest('hex').slice(0, 16)}`;

  const extractString = (field: any): string | undefined =>
    typeof field?.stringValue === 'string' ? field.stringValue : undefined;
  const extractNum = (field: any): number | undefined =>
    typeof field?.doubleValue === 'number'
      ? field.doubleValue
      : typeof field?.integerValue === 'string'
      ? Number(field.integerValue)
      : undefined;

  try {
    const docRes = await fetch(`${base}/users/${encodeURIComponent(emailUid)}`, {
      signal: AbortSignal.timeout(2500),
    });
    if (docRes.ok) {
      const docJson: any = await docRes.json().catch(() => null);
      if (docJson?.fields) {
        const f = docJson.fields;
        return {
          exists: true,
          uid: emailUid,
          role: extractString(f.role),
          displayName: extractString(f.displayName),
          email: extractString(f.email) || cleanEmail,
          phoneNumber: extractString(f.phoneNumber),
          referralCode: extractString(f.referralCode),
          walletBalanceUSD: extractNum(f.walletBalanceUSD),
        };
      }
    }
  } catch {
    // ignore
  }

  try {
    const queryRes = await fetch(`${base}:runQuery`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId: 'users' }],
          where: {
            fieldFilter: {
              field: { fieldPath: 'email' },
              op: 'EQUAL',
              value: { stringValue: cleanEmail },
            },
          },
          limit: 1,
        },
      }),
      signal: AbortSignal.timeout(3000),
    });
    if (queryRes.ok) {
      const rows: any[] = await queryRes.json().catch(() => []);
      const firstDoc = Array.isArray(rows) ? rows.find((r) => r?.document?.fields) : null;
      if (firstDoc?.document) {
        const docPath = String(firstDoc.document.name || '');
        const docId = docPath.split('/').pop() || emailUid;
        const f = firstDoc.document.fields;
        return {
          exists: true,
          uid: docId,
          role: extractString(f.role),
          displayName: extractString(f.displayName),
          email: extractString(f.email) || cleanEmail,
          phoneNumber: extractString(f.phoneNumber),
          referralCode: extractString(f.referralCode),
          walletBalanceUSD: extractNum(f.walletBalanceUSD),
        };
      }
    }
  } catch {
    // ignore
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
  const normalizedRole: 'user' | 'sub_admin' | 'admin' =
    account.role === 'admin' || account.role === 'sub_admin' ? account.role : 'user';
  const ttlMs =
    normalizedRole === 'admin' || normalizedRole === 'sub_admin'
      ? ADMIN_SESSION_TTL_MS
      : SESSION_TTL_MS;
  const payload: VerifiedSessionPayload = {
    sid: crypto.randomBytes(16).toString('hex'),
    uid: account.uid,
    email: account.email ? String(account.email).trim().toLowerCase() : null,
    phoneNumber: account.phoneNumber ? String(account.phoneNumber).trim() : null,
    displayName: account.displayName || 'Membre ThiBoost',
    role: normalizedRole,
    iat: now,
    exp: now + ttlMs,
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
  const verified = verifySignedSessionToken(token);
  const isAdminSession = verified?.role === 'admin' || verified?.role === 'sub_admin';
  const maxAgeSec = isAdminSession
    ? COOKIE_MAX_AGE_ADMIN_SEC
    : Math.floor(SESSION_TTL_MS / 1000);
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
