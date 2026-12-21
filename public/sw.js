// ThiBoost Service Worker for Web Push Notifications & Offline Resilience
// Handles background order completion alerts even when the browser or app is closed.

const BUILD_ID = '__THIBOOST_BUILD_ID__';
const CACHE_NAME = `thiboost-cache-${BUILD_ID}`;
const PRECACHE_ASSETS = [
  './manifest.json',
  './pwa-192x192.png',
  './pwa-512x512.png',
  './apple-touch-icon.png',
  './favicon.svg',
];

// Service Worker Installation
self.addEventListener('install', (event) => {
  // Activate immediately without waiting for existing tabs to close
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(PRECACHE_ASSETS).catch((err) => {
        console.warn('[Service Worker] Non-blocking precache notice:', err);
      });
    })
  );
});

// Service Worker Activation & Claim Clients
self.addEventListener('activate', (event) => {
  event.waitUntil(
    Promise.all([
      // Claim all clients immediately so push & update events can be processed right away
      self.clients.claim(),
      // Delete ALL caches from previous app versions
      caches.keys().then((keys) => {
        return Promise.all(
          keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
        );
      }),
    ]).then(() => {
      if (!BUILD_ID || BUILD_ID.includes('THIBOOST_BUILD_ID')) {
        return;
      }
      return self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
        for (const client of clients) {
          client.postMessage({
            type: 'THIBOOST_APP_UPDATED',
            buildId: BUILD_ID,
          });
        }
      });
    })
  );
});

// Web Push Notification Event - Receives background push payload from server
self.addEventListener('push', (event) => {
  let data = {};
  if (event.data) {
    try {
      data = event.data.json();
    } catch (_e) {
      data = {
        title: 'ThiBoost - Commande Terminée 🎉',
        body: event.data.text(),
      };
    }
  } else {
    data = {
      title: 'ThiBoost - Commande Terminée 🎉',
      body: 'Une de vos commandes vient de se terminer avec succès !',
    };
  }

  const title = data.title || '🎉 Commande Terminée - ThiBoost';
  const options = {
    body: data.body || 'Votre commande ThiBoost est maintenant 100% livrée et terminée.',
    icon: data.icon || '/pwa-192x192.png',
    badge: data.badge || '/apple-touch-icon.png',
    image: data.image || undefined,
    tag: data.tag || (data.orderId ? `thiboost-order-${data.orderId}` : `thiboost-push-${Date.now()}`),
    renotify: true,
    requireInteraction: true,
    vibrate: [250, 100, 250, 100, 250],
    data: {
      url: data.url || '/?tab=orders',
      orderId: data.orderId,
      timestamp: Date.now(),
      ...data.data,
    },
    actions: data.actions || [
      { action: 'view', title: '👀 Voir ma commande' },
      { action: 'dismiss', title: 'Ignorer' },
    ],
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

// Notification Click Event - Focuses or opens app on orders tab
self.addEventListener('notificationclick', (event) => {
  event.notification.close();

  if (event.action === 'dismiss') {
    return;
  }

  const targetUrl = (event.notification.data && event.notification.data.url) || '/?tab=orders';

  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then((clientList) => {
        // Look for an existing open window/tab of ThiBoost
        for (const client of clientList) {
          if ('focus' in client) {
            client.focus();
            if ('postMessage' in client && event.notification.data) {
              client.postMessage({
                type: 'PUSH_NOTIFICATION_CLICK',
                data: event.notification.data,
              });
            }
            if ('navigate' in client && targetUrl) {
              return client.navigate(targetUrl);
            }
            return;
          }
        }
        // If no tab is open (app was closed), open a new window to the target URL
        if (self.clients.openWindow) {
          return self.clients.openWindow(targetUrl);
        }
      })
  );
});

// Optional Network-First caching strategy for offline resiliency (same-origin assets only)
self.addEventListener('fetch', (event) => {
  // Skip non-GET requests
  if (event.request.method !== 'GET') {
    return;
  }

  let requestUrl;
  try {
    requestUrl = new URL(event.request.url);
  } catch (_e) {
    return;
  }

  // Never intercept cross-origin requests (Firestore WebChannel, Firebase Auth, Google APIs, CDNs)
  if (requestUrl.origin !== self.location.origin) {
    return;
  }

  // Skip API calls, navigation HTML, and Vite dev module requests so stale HTML never breaks hashed bundles
  if (
    event.request.mode === 'navigate' ||
    requestUrl.pathname === '/' ||
    requestUrl.pathname.endsWith('.html') ||
    requestUrl.pathname.startsWith('/api/') ||
    requestUrl.pathname.includes('/@vite') ||
    requestUrl.pathname.includes('/node_modules/')
  ) {
    return;
  }

  event.respondWith(
    fetch(event.request)
      .then((response) => {
        const contentType = response?.headers?.get('content-type') || '';
        const isAssetJsOrCss =
          requestUrl.pathname.startsWith('/assets/') && /\.(js|mjs|css)$/i.test(requestUrl.pathname);
        const isWrongMimeForAsset = isAssetJsOrCss && contentType.includes('text/html');

        // Cache only valid same-origin static responses
        if (response && response.status === 200 && response.type === 'basic' && !isWrongMimeForAsset) {
          const responseToCache = response.clone();
          caches.open(CACHE_NAME).then((cache) => {
            cache.put(event.request, responseToCache);
          });
        }
        return response;
      })
      .catch(() => {
        // Fallback to cache if network fails
        return caches.match(event.request).then((cachedResponse) => {
          if (cachedResponse) return cachedResponse;
          return new Response('Réseau indisponible (Mode hors-ligne ThiBoost)', {
            status: 503,
            statusText: 'Service Unavailable',
            headers: { 'Content-Type': 'text/plain; charset=utf-8' },
          });
        });
      })
  );
});
