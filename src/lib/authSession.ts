import type { User } from 'firebase/auth';
import type { UserAccount } from '../types';

/**
 * In-memory signed session token holder (never stored in localStorage to protect against XSS).
 * Restored automatically via HttpOnly cookie (/api/auth/session) or Firebase ID token on reload.
 */
let inMemorySessionToken: string | null = null;
let inMemoryFirebaseToken: string | null = null;

export function setInMemorySessionToken(token?: string | null): void {
  if (token && token.startsWith('tb.')) {
    inMemorySessionToken = token;
  } else if (token === null) {
    inMemorySessionToken = null;
  }
}

export function getInMemorySessionToken(): string | null {
  return inMemorySessionToken;
}

export function setInMemoryFirebaseToken(token?: string | null): void {
  inMemoryFirebaseToken = token ? token.trim() : null;
}

export function clearInMemoryAuthTokens(): void {
  inMemorySessionToken = null;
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
  if (inMemorySessionToken) {
    headers['Authorization'] = `Bearer ${inMemorySessionToken}`;
    headers['x-session-token'] = inMemorySessionToken;
  } else if (inMemoryFirebaseToken) {
    headers['Authorization'] = `Bearer ${inMemoryFirebaseToken}`;
  }
  if (inMemoryFirebaseToken) {
    headers['x-firebase-token'] = inMemoryFirebaseToken;
  }
  return headers;
}

/**
 * Wrapper around fetch() that automatically attaches signed session / Firebase auth headers.
 */
export async function authFetch(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  const existingHeaders =
    init.headers instanceof Headers
      ? Object.fromEntries(init.headers.entries())
      : Array.isArray(init.headers)
      ? Object.fromEntries(init.headers)
      : (init.headers as Record<string, string> | undefined);

  return fetch(input, {
    ...init,
    credentials: init.credentials || 'same-origin',
    headers: getAuthHeaders(existingHeaders),
  });
}

/**
 * Exchanges a verified Firebase User ID token for a server-signed HMAC session cookie & memory token.
 */
export async function exchangeFirebaseUserForServerSession(firebaseUser: User | null): Promise<{
  token: string | null;
  account: UserAccount | null;
}> {
  if (!firebaseUser) {
    return { token: null, account: null };
  }
  try {
    const idToken = await firebaseUser.getIdToken();
    setInMemoryFirebaseToken(idToken);
    const res = await fetch('/api/auth/session', {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
      },
      body: JSON.stringify({ firebaseIdToken: idToken }),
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
