// ThiBoost Service Worker for Web Push Notifications & Offline Resilience
// Handles background order completion alerts even when the browser or app is closed.

const CACHE_NAME = 'thiboost-cache-v1';
const PRECACHE_ASSETS = [
  './',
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
      // Claim all clients immediately so push events can be processed right away
      self.clients.claim(),
      // Clean up old caches
      caches.keys().then((keys) => {
        return Promise.all(
          keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
        );
      }),
    ])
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

// Optional Network-First caching strategy for offline resiliency
self.addEventListener('fetch', (event) => {
  // Skip non-GET requests and API calls
  if (event.request.method !== 'GET' || event.request.url.includes('/api/')) {
    return;
  }

  event.respondWith(
    fetch(event.request)
      .then((response) => {
        // Cache successful responses for offline support
        if (response && response.status === 200 && response.type === 'basic') {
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
          if (event.request.mode === 'navigate') {
            return caches.match('/');
          }
          return new Response('Réseau indisponible (Mode hors-ligne ThiBoost)', {
            status: 503,
            statusText: 'Service Unavailable',
            headers: { 'Content-Type': 'text/plain; charset=utf-8' },
          });
        });
      })
  );
});
