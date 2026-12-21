import type { User } from 'firebase/auth';
import type { UserAccount } from '../types';
import { auth } from '../firebase';

const SESSION_TOKEN_STORAGE_KEY = 'thiboost_session_token';
export const ADMIN_SESSION_TOKEN_STORAGE_KEY = 'thiboost_admin_session_token';

/**
 * Decodes only the role claim for client-side storage routing (never used for authorization;
 * the server always verifies the HMAC signature).
 */
function isAdminRoleToken(token: string): boolean {
  try {
    const parts = token.split('.');
    if (parts.length !== 3 || !parts[1]) return false;
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    const parsed = JSON.parse(atob(padded));
    return parsed?.role === 'admin' || parsed?.role === 'sub_admin';
  } catch {
    return false;
  }
}

function readStoredSessionToken(): string | null {
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      const tok = window.sessionStorage.getItem(SESSION_TOKEN_STORAGE_KEY);
      if (tok && tok.startsWith('tb.')) return tok;
    }
  } catch {
    // ignore storage access issues
  }
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const adminTok = window.localStorage.getItem(ADMIN_SESSION_TOKEN_STORAGE_KEY);
      if (adminTok && adminTok.startsWith('tb.')) return adminTok;
    }
  } catch {
    // ignore storage access issues
  }
  return null;
}

/**
 * Signed session token holder.
 * - Regular user tokens stay in memory + per-tab sessionStorage.
 * - Admin / sub-admin tokens are ALSO persisted in localStorage so the admin session remains permanent
 *   across closed tabs, browser restarts, and app updates until explicit sign-out.
 */
let inMemorySessionToken: string | null = readStoredSessionToken();
let inMemoryFirebaseToken: string | null = null;

export function setInMemorySessionToken(token?: string | null): void {
  if (token && token.startsWith('tb.')) {
    inMemorySessionToken = token;
    try {
      if (typeof window !== 'undefined' && window.sessionStorage) {
        window.sessionStorage.setItem(SESSION_TOKEN_STORAGE_KEY, token);
      }
    } catch {
      // ignore
    }
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        if (isAdminRoleToken(token)) {
          window.localStorage.setItem(ADMIN_SESSION_TOKEN_STORAGE_KEY, token);
        } else {
          window.localStorage.removeItem(ADMIN_SESSION_TOKEN_STORAGE_KEY);
        }
      }
    } catch {
      // ignore
    }
  } else if (token === null) {
    inMemorySessionToken = null;
    try {
      if (typeof window !== 'undefined' && window.sessionStorage) {
        window.sessionStorage.removeItem(SESSION_TOKEN_STORAGE_KEY);
      }
    } catch {
      // ignore
    }
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.removeItem(ADMIN_SESSION_TOKEN_STORAGE_KEY);
      }
    } catch {
      // ignore
    }
  }
}

export function getInMemorySessionToken(): string | null {
  if (!inMemorySessionToken) {
    inMemorySessionToken = readStoredSessionToken();
  }
  return inMemorySessionToken;
}

export function setInMemoryFirebaseToken(token?: string | null): void {
  inMemoryFirebaseToken = token ? token.trim() : null;
}

export function clearInMemoryAuthTokens(): void {
  setInMemorySessionToken(null);
  inMemoryFirebaseToken = null;
}

/**
 * Builds authenticated headers for all /api/* requests.
 */
export function getAuthHeaders(extra?: Record<string, string>): Record<string, string> {
  const headers: Record<string, string> = {
    'X-Requested-With': 'XMLHttpRequest',
    ...(extra || {}),
  };
  const activeSessionToken = getInMemorySessionToken();
  if (activeSessionToken) {
    headers['Authorization'] = `Bearer ${activeSessionToken}`;
    headers['x-session-token'] = activeSessionToken;
  } else if (inMemoryFirebaseToken) {
    headers['Authorization'] = `Bearer ${inMemoryFirebaseToken}`;
    headers['x-firebase-token'] = inMemoryFirebaseToken;
  }
  return headers;
}

/**
 * Exchanges a verified Firebase User ID token for a server-signed HMAC session cookie & memory token.
 */
export async function exchangeFirebaseUserForServerSession(
  firebaseUser: User | null,
  referralCode?: string | null
): Promise<{
  token: string | null;
  account: UserAccount | null;
}> {
  if (!firebaseUser) {
    return { token: null, account: null };
  }
  const existingToken = getInMemorySessionToken();
  if (existingToken && isAdminRoleToken(existingToken)) {
    return { token: existingToken, account: null };
  }
  try {
    const idToken = await firebaseUser.getIdToken();
    setInMemoryFirebaseToken(idToken);
    const cleanReferral = typeof referralCode === 'string' && referralCode.trim().length >= 3
      ? referralCode.trim().toUpperCase()
      : undefined;
    const res = await fetch('/api/auth/session', {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
      },
      body: JSON.stringify({
        firebaseIdToken: idToken,
        ...(cleanReferral ? { referralCode: cleanReferral } : {}),
      }),
    });
    if (!res.ok) {
      return { token: null, account: null };
    }
    const data = await res.json().catch(() => null);
    if (data?.success && data?.token) {
      setInMemorySessionToken(data.token);
      return { token: data.token, account: data.account || null };
    }
  } catch {
    // non-blocking
  }
  return { token: null, account: null };
}

/**
 * Wrapper around fetch() that automatically attaches signed session / Firebase auth headers,
 * hydrates from Firebase Auth if needed, and retries once after refreshing on 401.
 */
export async function authFetch(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  const existingHeaders =
    init.headers instanceof Headers
      ? Object.fromEntries(init.headers.entries())
      : Array.isArray(init.headers)
      ? Object.fromEntries(init.headers)
      : (init.headers as Record<string, string> | undefined);

  const activeTokBefore = getInMemorySessionToken();
  if (!activeTokBefore && !inMemoryFirebaseToken && auth.currentUser) {
    try {
      const idToken = await auth.currentUser.getIdToken();
      if (idToken) setInMemoryFirebaseToken(idToken);
    } catch {
      // ignore
    }
  }

  let response = await fetch(input, {
    ...init,
    credentials: init.credentials || 'same-origin',
    headers: getAuthHeaders(existingHeaders),
  });

  if (response.status === 401 && !getInMemorySessionToken() && auth.currentUser) {
    const refreshed = await exchangeFirebaseUserForServerSession(auth.currentUser);
    if (refreshed.token || inMemoryFirebaseToken) {
      response = await fetch(input, {
        ...init,
        credentials: init.credentials || 'same-origin',
        headers: getAuthHeaders(existingHeaders),
      });
    }
  }

  return response;
}
