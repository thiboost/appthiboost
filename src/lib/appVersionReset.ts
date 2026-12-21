export const APP_BUILD_STORAGE_KEY = 'thiboost_app_build_id';
const RELOAD_PARAM = '_cb';
const WATCH_INTERVAL_MS = 5 * 60 * 1000;
const CLEANUP_TIMEOUT_MS = 2500;

const KNOWN_INDEXED_DBS = [
  'firebaseLocalStorageDb',
  'firebase-heartbeat-database',
  'firebase-installations-database',
  'firebase-messaging-database',
];

let isResettingAndReloading = false;
let watcherStarted = false;

function isValidBuildId(value?: string | null): value is string {
  const clean = String(value || '').trim();
  return Boolean(clean && !clean.includes('__THIBOOST_BUILD_ID__') && clean.length <= 128);
}

/**
 * Returns the build ID of the currently loaded HTML / bundle.
 * Prefers the dynamically injected HTML value so live edits in dev and prod always stay accurate.
 */
export function getActiveBuildId(): string {
  if (typeof window !== 'undefined') {
    if (isValidBuildId(window.__THIBOOST_BUILD_ID__)) {
      return window.__THIBOOST_BUILD_ID__!.trim();
    }
    try {
      const meta = document.querySelector('meta[name="thiboost-build-id"]');
      const metaVal = meta?.getAttribute('content');
      if (isValidBuildId(metaVal)) {
        return metaVal!.trim();
      }
    } catch {
      // ignore DOM access issues
    }
  }

  try {
    if (typeof __THIBOOST_BUILD_ID__ !== 'undefined' && isValidBuildId(__THIBOOST_BUILD_ID__)) {
      return __THIBOOST_BUILD_ID__!.trim();
    }
  } catch {
    // ignore undefined global
  }

  return '';
}

function clearAllAccessibleCookies(): void {
  if (typeof document === 'undefined' || !document.cookie) return;
  try {
    const rawCookies = document.cookie.split(';');
    const host = window.location.hostname;
    const hostParts = host.split('.');
    const rootDomain = hostParts.length > 2 ? hostParts.slice(-2).join('.') : host;
    const past = 'expires=Thu, 01 Jan 1970 00:00:00 GMT; Max-Age=0';

    const domains = new Set<string>(['', host, `.${host}`]);
    if (rootDomain && rootDomain !== host) {
      domains.add(rootDomain);
      domains.add(`.${rootDomain}`);
    }

    const paths = ['/', window.location.pathname || '/'];

    for (const entry of rawCookies) {
      const eqIdx = entry.indexOf('=');
      const name = (eqIdx >= 0 ? entry.slice(0, eqIdx) : entry).trim();
      if (!name) continue;

      for (const p of paths) {
        for (const d of domains) {
          const domainAttr = d ? `; domain=${d}` : '';
          document.cookie = `${name}=; ${past}; path=${p}${domainAttr}`;
        }
      }
    }
  } catch {
    // ignore cookie clearing errors
  }
}

function deleteDatabaseSafe(dbName: string): Promise<void> {
  return new Promise((resolve) => {
    try {
      const req = indexedDB.deleteDatabase(dbName);
      req.onsuccess = () => resolve();
      req.onerror = () => resolve();
      req.onblocked = () => resolve();
    } catch {
      resolve();
    }
  });
}

async function clearAllIndexedDBs(): Promise<void> {
  if (typeof indexedDB === 'undefined') return;
  const dbNames = new Set<string>(KNOWN_INDEXED_DBS);
  try {
    const idbWithList = indexedDB as IDBFactory & {
      databases?: () => Promise<Array<{ name?: string | null }>>;
    };
    if (typeof idbWithList.databases === 'function') {
      const dbs = await idbWithList.databases();
      for (const db of dbs) {
        if (db?.name) dbNames.add(db.name);
      }
    }
  } catch {
    // some browsers (e.g. older Safari / Firefox) do not support indexedDB.databases()
  }

  await Promise.all(Array.from(dbNames).map((name) => deleteDatabaseSafe(name)));
}

async function clearAllCaches(): Promise<void> {
  if (typeof window === 'undefined' || !('caches' in window)) return;
  try {
    const keys = await caches.keys();
    await Promise.all(keys.map((key) => caches.delete(key)));
  } catch {
    // ignore Cache API errors
  }
}

async function unregisterAllServiceWorkers(): Promise<void> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
  try {
    const registrations = await navigator.serviceWorker.getRegistrations();
    await Promise.all(registrations.map((reg) => reg.unregister()));
  } catch {
    // ignore SW unregister errors
  }
}

async function clearServerAuthCookie(): Promise<void> {
  try {
    await fetch('/api/auth/clear-session', {
      method: 'POST',
      credentials: 'same-origin',
      cache: 'no-store',
      headers: {
        'X-Requested-With': 'XMLHttpRequest',
      },
    });
  } catch {
    // non-blocking (offline or server restart)
  }
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T | void> {
  return Promise.race([
    promise,
    new Promise<void>((resolve) => {
      setTimeout(resolve, timeoutMs);
    }),
  ]);
}

function hasAnyExistingBrowserData(): boolean {
  try {
    if (window.localStorage && window.localStorage.length > 0) return true;
  } catch {
    // ignore
  }
  try {
    if (window.sessionStorage && window.sessionStorage.length > 0) return true;
  } catch {
    // ignore
  }
  try {
    if (document.cookie && document.cookie.trim().length > 0) return true;
  } catch {
    // ignore
  }
  return false;
}

function stripReloadParamFromUrl(): void {
  try {
    const url = new URL(window.location.href);
    if (url.searchParams.has(RELOAD_PARAM)) {
      url.searchParams.delete(RELOAD_PARAM);
      const nextUrl = url.pathname + url.search + url.hash;
      window.history.replaceState(window.history.state, '', nextUrl);
    }
  } catch {
    // ignore URL manipulation errors
  }
}

function readPreservedAdminSession(): {
  adminToken: string | null;
  adminAccountJson: string | null;
  adminActiveTab: string | null;
} {
  try {
    const adminTokenRaw = window.localStorage.getItem('thiboost_admin_session_token');
    const adminToken = adminTokenRaw && adminTokenRaw.startsWith('tb.') ? adminTokenRaw : null;

    const sessionRaw = window.localStorage.getItem('thiboost_phone_user_session');
    let isAdminAccount = false;
    if (sessionRaw) {
      try {
        const parsed = JSON.parse(sessionRaw);
        isAdminAccount = parsed?.role === 'admin' || parsed?.role === 'sub_admin';
      } catch {
        isAdminAccount = false;
      }
    }

    if (adminToken || isAdminAccount) {
      const adminActiveTab =
        window.sessionStorage.getItem('thiboost_admin_active_tab') ||
        window.localStorage.getItem('thiboost_admin_active_tab');
      return {
        adminToken,
        adminAccountJson: isAdminAccount ? sessionRaw : null,
        adminActiveTab: adminActiveTab || null,
      };
    }
  } catch {
    // ignore storage read issues
  }
  return { adminToken: null, adminAccountJson: null, adminActiveTab: null };
}

/**
 * Completely resets all browser-side data (localStorage, sessionStorage, cookies,
 * Cache Storage, IndexedDB, Service Workers, and server HttpOnly session cookie),
 * then records the new build ID so the reset happens once per app modification.
 * Preserves an active permanent admin/sub_admin session unless explicitly disabled.
 */
export async function resetAllBrowserData(
  targetBuildId?: string,
  options?: { clearServerSession?: boolean; unregisterSw?: boolean; preserveAdminSession?: boolean }
): Promise<void> {
  const preserveAdminSession = options?.preserveAdminSession ?? true;
  const preservedAdmin = preserveAdminSession ? readPreservedAdminSession() : {
    adminToken: null,
    adminAccountJson: null,
    adminActiveTab: null,
  };
  const hasPreservedAdmin = Boolean(preservedAdmin.adminToken || preservedAdmin.adminAccountJson);
  const clearServerSession = hasPreservedAdmin ? false : (options?.clearServerSession ?? true);
  const unregisterSw = options?.unregisterSw ?? true;

  try {
    window.localStorage.clear();
  } catch {
    // ignore
  }

  try {
    window.sessionStorage.clear();
  } catch {
    // ignore
  }

  clearAllAccessibleCookies();

  if (hasPreservedAdmin) {
    try {
      if (preservedAdmin.adminToken) {
        window.localStorage.setItem('thiboost_admin_session_token', preservedAdmin.adminToken);
        window.sessionStorage.setItem('thiboost_session_token', preservedAdmin.adminToken);
      }
      if (preservedAdmin.adminAccountJson) {
        window.localStorage.setItem('thiboost_phone_user_session', preservedAdmin.adminAccountJson);
      }
      if (preservedAdmin.adminActiveTab) {
        window.localStorage.setItem('thiboost_admin_active_tab', preservedAdmin.adminActiveTab);
        window.sessionStorage.setItem('thiboost_admin_active_tab', preservedAdmin.adminActiveTab);
      }
    } catch {
      // ignore storage write errors
    }
  }

  if (isValidBuildId(targetBuildId)) {
    try {
      window.localStorage.setItem(APP_BUILD_STORAGE_KEY, targetBuildId.trim());
    } catch {
      // ignore storage quota / private mode restrictions
    }
  }

  const asyncTasks: Array<Promise<unknown>> = [
    clearAllCaches(),
    clearAllIndexedDBs(),
  ];

  if (unregisterSw) {
    asyncTasks.push(unregisterAllServiceWorkers());
  }
  if (clearServerSession) {
    asyncTasks.push(clearServerAuthCookie());
  }

  await withTimeout(Promise.allSettled(asyncTasks), CLEANUP_TIMEOUT_MS);
}

/**
 * Runs before React/Firebase boot.
 * If the stored build ID does not match the current build ID (or legacy pre-versioning data exists),
 * wipes all previous browser data so users always start fresh after an application modification.
 */
export async function bootstrapAppVersionReset(): Promise<{ didReset: boolean; buildId: string }> {
  if (typeof window === 'undefined') {
    return { didReset: false, buildId: '' };
  }

  stripReloadParamFromUrl();

  const currentBuildId = getActiveBuildId();
  if (!currentBuildId) {
    return { didReset: false, buildId: '' };
  }

  let storedBuildId: string | null = null;
  try {
    storedBuildId = window.localStorage.getItem(APP_BUILD_STORAGE_KEY);
  } catch {
    return { didReset: false, buildId: currentBuildId };
  }

  if (storedBuildId === currentBuildId) {
    return { didReset: false, buildId: currentBuildId };
  }

  // First time seeing this build ID: if user had an older version OR any pre-existing browser data, reset all
  const shouldReset = storedBuildId !== null || hasAnyExistingBrowserData();

  if (!shouldReset) {
    try {
      window.localStorage.setItem(APP_BUILD_STORAGE_KEY, currentBuildId);
    } catch {
      // ignore
    }
    return { didReset: false, buildId: currentBuildId };
  }

  await resetAllBrowserData(currentBuildId, {
    clearServerSession: true,
    unregisterSw: true,
    preserveAdminSession: true,
  });

  return { didReset: true, buildId: currentBuildId };
}

async function fetchServerBuildId(): Promise<string | null> {
  try {
    const res = await fetch(`/api/app/version?t=${Date.now()}`, {
      method: 'GET',
      cache: 'no-store',
      headers: {
        'Cache-Control': 'no-cache, no-store, must-revalidate',
        Pragma: 'no-cache',
      },
    });
    if (!res.ok) return null;
    const data = await res.json().catch(() => null);
    if (isValidBuildId(data?.buildId)) {
      return data.buildId.trim();
    }
  } catch {
    // ignore offline/network error
  }
  return null;
}

async function applyLiveUpdateAndReload(nextBuildId: string): Promise<void> {
  if (isResettingAndReloading) return;

  // Guard against reload loops if storage is unavailable or proxy serves cached HTML
  try {
    const currentUrl = new URL(window.location.href);
    if (currentUrl.searchParams.get(RELOAD_PARAM) === nextBuildId) {
      stripReloadParamFromUrl();
      return;
    }
  } catch {
    // ignore
  }

  isResettingAndReloading = true;

  await resetAllBrowserData(nextBuildId, {
    clearServerSession: true,
    unregisterSw: true,
  });

  try {
    const targetUrl = new URL(window.location.href);
    targetUrl.searchParams.set(RELOAD_PARAM, nextBuildId);
    window.location.replace(targetUrl.toString());
  } catch {
    window.location.reload();
  }
}

/**
 * Watches for newly deployed/modified versions while the app is open or when the user returns to the tab.
 * Upon detecting a newer build ID from the server or Service Worker, clears all browser data and reloads once.
 */
export function startAppVersionWatcher(): () => void {
  if (typeof window === 'undefined' || watcherStarted) {
    return () => {};
  }
  watcherStarted = true;

  const activeBuildId = getActiveBuildId();
  if (!activeBuildId) {
    return () => {};
  }

  const checkForUpdate = async () => {
    if (isResettingAndReloading) return;
    const serverBuildId = await fetchServerBuildId();
    if (serverBuildId && serverBuildId !== activeBuildId) {
      await applyLiveUpdateAndReload(serverBuildId);
    }
  };

  const handleVisibilityChange = () => {
    if (document.visibilityState === 'visible') {
      void checkForUpdate();
    }
  };

  const handleFocus = () => {
    void checkForUpdate();
  };

  const handleSwMessage = (event: MessageEvent) => {
    const msg = event?.data;
    if (
      msg?.type === 'THIBOOST_APP_UPDATED' &&
      isValidBuildId(msg.buildId) &&
      msg.buildId.trim() !== activeBuildId
    ) {
      void applyLiveUpdateAndReload(msg.buildId.trim());
    }
  };

  document.addEventListener('visibilitychange', handleVisibilityChange);
  window.addEventListener('focus', handleFocus);
  const intervalId = window.setInterval(() => {
    void checkForUpdate();
  }, WATCH_INTERVAL_MS);

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener('message', handleSwMessage);
  }

  // Non-blocking initial server check right after boot
  void checkForUpdate();

  return () => {
    watcherStarted = false;
    document.removeEventListener('visibilitychange', handleVisibilityChange);
    window.removeEventListener('focus', handleFocus);
    window.clearInterval(intervalId);
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.removeEventListener('message', handleSwMessage);
    }
  };
}
