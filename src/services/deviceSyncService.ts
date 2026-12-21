import { db, doc, setDoc, getDoc, deleteDoc, auth } from '../firebase';
import { UserAccount } from '../types';
import { authFetch, getInMemorySessionToken, setInMemorySessionToken } from '../lib/authSession';
import QRCode from 'qrcode';

export interface SyncSessionData {
  code: string;
  uid: string;
  account: UserAccount;
  createdAt: string;
  expiresAt: string;
  status: 'active' | 'claimed';
}

const BROADCAST_CHANNEL_NAME = 'thiboost_device_auth_channel';

/**
 * Normalizes a 6-character pairing code
 */
export function normalizeSyncCode(rawCode: string): string {
  return rawCode
    .toUpperCase()
    .replace(/\s+/g, '')
    .trim();
}

/**
 * Generates an easy-to-read 6-character sync PIN (e.g. TB-8429)
 */
export function generateRandomPin(): string {
  const digits = Math.floor(1000 + Math.random() * 9000);
  return `TB-${digits}`;
}

/**
 * Broadcasts an authentication change across tabs and windows
 */
export function broadcastSession(account: UserAccount | null) {
  try {
    if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
      const channel = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
      channel.postMessage({ type: 'THIBOOST_AUTH_SYNC', account });
      channel.close();
    }
  } catch {
    // ignore
  }
}

/**
 * Synchronizes the active user session locally and refreshes the server HMAC cookie when authenticated.
 * Never posts raw unverified account objects to /api/auth/session.
 */
export async function persistActiveSessionAcrossDevices(account: UserAccount): Promise<void> {
  if (!account || !account.uid) return;

  // 1. Local browser storage & cross-tab broadcast (sanitize any password field)
  const safeAccount = { ...account } as UserAccount & { password?: unknown };
  delete safeAccount.password;
  try {
    localStorage.setItem('thiboost_phone_user_session', JSON.stringify(safeAccount));
    broadcastSession(safeAccount);
  } catch {}

  // 2. Refresh or exchange signed server session only via matching Firebase token or active HMAC token
  try {
    const existingSessionToken = getInMemorySessionToken();
    const isAdminOrSubAdmin = account.role === 'admin' || account.role === 'sub_admin';
    const canUseFirebaseToken = Boolean(
      !isAdminOrSubAdmin &&
      !existingSessionToken &&
      auth.currentUser &&
      auth.currentUser.uid.toLowerCase() === account.uid.toLowerCase()
    );
    const firebaseIdToken = canUseFirebaseToken
      ? await auth.currentUser!.getIdToken().catch(() => null)
      : null;
    if (!firebaseIdToken && !existingSessionToken) {
      return;
    }
    const res = await authFetch('/api/auth/session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(firebaseIdToken ? { firebaseIdToken } : {}),
    });
    if (res.ok) {
      const data = await res.json().catch(() => null);
      if (data?.token) {
        setInMemorySessionToken(data.token);
      }
    }
  } catch (e) {
    console.warn('[Sync] Server session save notice:', e);
  }
}

/**
 * Checks if a verified session is available from the server (e.g. HttpOnly cookie or bearer token),
 * distinguishing explicit unauthenticated responses from temporary network/server errors.
 */
export async function checkServerSessionStatus(): Promise<{
  account: UserAccount | null;
  networkError: boolean;
}> {
  try {
    const res = await authFetch('/api/auth/session');
    if (res.status >= 500) {
      return { account: null, networkError: true };
    }
    if (res.ok) {
      const data = await res.json();
      if (data?.token) {
        setInMemorySessionToken(data.token);
      }
      if (data.success && data.account) {
        return { account: data.account as UserAccount, networkError: false };
      }
    }
    return { account: null, networkError: false };
  } catch {
    return { account: null, networkError: true };
  }
}

/**
 * Checks if a verified session is available from the server (e.g. HttpOnly cookie or bearer token)
 */
export async function checkServerSession(): Promise<UserAccount | null> {
  const { account } = await checkServerSessionStatus();
  return account;
}

/**
 * Creates a pairing code & QR code payload for the user
 */
export async function createDeviceSyncSession(account: UserAccount): Promise<{
  code: string;
  directUrl: string;
  qrDataUrl: string;
  expiresInMinutes: number;
}> {
  const pin = generateRandomPin();
  const cleanPin = normalizeSyncCode(pin);
  const now = new Date();
  const expires = new Date(now.getTime() + 20 * 60 * 1000); // 20 minutes validity

  const safeAccount = { ...account } as UserAccount & { password?: unknown };
  delete safeAccount.password;

  const sessionData: SyncSessionData = {
    code: cleanPin,
    uid: safeAccount.uid,
    account: safeAccount,
    createdAt: now.toISOString(),
    expiresAt: expires.toISOString(),
    status: 'active',
  };

  // 1. Save on Server API first (authenticated)
  try {
    await authFetch('/api/auth/sync-code', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: cleanPin, expiresAt: expires.toISOString() }),
    });
  } catch (err) {
    console.warn('[Sync] Server sync code save note:', err);
  }

  // 2. Mirror in Firestore /sync_sessions (without secret tokens)
  try {
    await setDoc(doc(db, 'sync_sessions', cleanPin), sessionData);
  } catch (err) {
    console.warn('[Sync] Firestore sync session save note:', err);
  }

  // 3. Build Direct Sync URL
  const baseUrl = typeof window !== 'undefined' ? window.location.origin : '';
  const directUrl = `${baseUrl}/?sync=${encodeURIComponent(cleanPin)}`;

  // 4. Generate QR Code image data URL
  let qrDataUrl = '';
  try {
    qrDataUrl = await QRCode.toDataURL(directUrl, {
      width: 320,
      margin: 2,
      color: {
        dark: '#0f172a',
        light: '#ffffff',
      },
    });
  } catch (qrErr) {
    console.warn('[Sync] QRCode generation fallback:', qrErr);
  }

  return {
    code: cleanPin,
    directUrl,
    qrDataUrl,
    expiresInMinutes: 20,
  };
}

/**
 * Claims a pairing code and resolves the associated UserAccount + server-signed session token
 */
export async function claimDeviceSyncSession(rawCode: string): Promise<UserAccount> {
  const cleanPin = normalizeSyncCode(rawCode);
  if (!cleanPin || cleanPin.length < 3) {
    throw new Error('Veuillez saisir un code de synchronisation valide (ex: TB-4821).');
  }

  let resolvedAccount: UserAccount | null = null;

  // 1. Claim securely via Server API to obtain HttpOnly cookie & in-memory HMAC token
  try {
    const claimRes = await authFetch('/api/auth/claim-sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: cleanPin }),
    });
    if (claimRes.ok) {
      const claimData = await claimRes.json().catch(() => null);
      if (claimData?.success && claimData?.account) {
        if (claimData.token) {
          setInMemorySessionToken(claimData.token);
        }
        resolvedAccount = claimData.account as UserAccount;
      }
    }
  } catch (srvErr) {
    console.warn('[Sync] Server claim notice:', srvErr);
  }

  // 2. Fallback: Try resolving via Server GET or Firestore /sync_sessions
  if (!resolvedAccount) {
    try {
      const res = await authFetch(`/api/auth/sync-code/${encodeURIComponent(cleanPin)}`);
      if (res.ok) {
        const srvData = await res.json();
        if (srvData.success && srvData.account) {
          resolvedAccount = srvData.account;
        }
      }
    } catch {}
  }

  if (!resolvedAccount) {
    try {
      const sessionSnap = await getDoc(doc(db, 'sync_sessions', cleanPin));
      if (sessionSnap.exists()) {
        const data = sessionSnap.data() as SyncSessionData;
        if (data.expiresAt && new Date(data.expiresAt).getTime() < Date.now()) {
          throw new Error('Ce code de synchronisation a expiré. Veuillez générer un nouveau code depuis votre navigateur.');
        }
        if (data.account && data.account.uid) {
          resolvedAccount = data.account;
        }
      }
    } catch (fsErr: any) {
      if (fsErr.message?.includes('expiré')) throw fsErr;
      console.warn('[Sync] Firestore lookup notice:', fsErr);
    }
  }

  if (!resolvedAccount) {
    throw new Error('Code de synchronisation introuvable ou déjà expiré. Vérifiez le code affiché sur votre navigateur.');
  }

  // Persist locally & broadcast
  await persistActiveSessionAcrossDevices(resolvedAccount);

  // Clean up Firestore pairing session
  try {
    await deleteDoc(doc(db, 'sync_sessions', cleanPin));
  } catch {}

  return resolvedAccount;
}
