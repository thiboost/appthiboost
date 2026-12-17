import webpush from 'web-push';
import fs from 'fs';
import path from 'path';
import { SMMOrder } from '../src/types';

// Default generated VAPID keys for instantaneous zero-configuration operation
const DEFAULT_VAPID_PUBLIC_KEY =
  process.env.VAPID_PUBLIC_KEY ||
  'BPM3jCp_-koTUcfJNJ9v9ABsWN07WiyUdVkOD1c2zSOR27vhVVVbNbHK23fcyMgYPoTp-vJ1-_m17U94yt6vfLg';
const DEFAULT_VAPID_PRIVATE_KEY =
  process.env.VAPID_PRIVATE_KEY || 'ULgteIqUgsHGbP61gMzTKx7WtrYV3oiTYlP7VE29xFg';
const DEFAULT_VAPID_SUBJECT =
  process.env.VAPID_SUBJECT || 'mailto:paulgoliath79@gmail.com';

// Configure web-push with VAPID credentials
webpush.setVapidDetails(
  DEFAULT_VAPID_SUBJECT,
  DEFAULT_VAPID_PUBLIC_KEY,
  DEFAULT_VAPID_PRIVATE_KEY
);

export interface StoredSubscription {
  id: string;
  subscription: webpush.PushSubscription;
  userId?: string;
  userEmail?: string;
  userAgent?: string;
  createdAt: string;
  lastNotifiedAt?: string;
}

// In-memory subscription store with optional JSON file backup
const SUBSCRIPTIONS_FILE = path.resolve(process.cwd(), 'data_push_subscriptions.json');
let subscriptions: StoredSubscription[] = [];

// Load subscriptions from file on startup
function loadSubscriptions(): void {
  try {
    if (fs.existsSync(SUBSCRIPTIONS_FILE)) {
      const data = fs.readFileSync(SUBSCRIPTIONS_FILE, 'utf-8');
      subscriptions = JSON.parse(data);
      console.log(`[Web Push] Loaded ${subscriptions.length} active push subscription(s).`);
    }
  } catch (err) {
    console.warn('[Web Push] Notice loading subscriptions file:', err);
    subscriptions = [];
  }
}

// Persist subscriptions to file
function saveSubscriptionsToFile(): void {
  try {
    fs.writeFileSync(SUBSCRIPTIONS_FILE, JSON.stringify(subscriptions, null, 2), 'utf-8');
  } catch (err) {
    console.warn('[Web Push] Notice saving subscriptions file:', err);
  }
}

loadSubscriptions();

/**
 * Returns the public VAPID key needed by the browser to subscribe to push
 */
export function getVapidPublicKey(): string {
  return DEFAULT_VAPID_PUBLIC_KEY;
}

/**
 * Registers or updates a user's Web Push subscription
 */
export function registerPushSubscription(
  subscription: webpush.PushSubscription,
  userId?: string,
  userEmail?: string,
  userAgent?: string
): StoredSubscription {
  const endpoint = subscription.endpoint;
  const existingIndex = subscriptions.findIndex((s) => s.subscription.endpoint === endpoint);

  const subRecord: StoredSubscription = {
    id: `sub_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
    subscription,
    userId: userId || undefined,
    userEmail: userEmail || undefined,
    userAgent,
    createdAt: new Date().toISOString(),
  };

  if (existingIndex >= 0) {
    subscriptions[existingIndex] = {
      ...subscriptions[existingIndex],
      ...subRecord,
      id: subscriptions[existingIndex].id,
    };
  } else {
    subscriptions.push(subRecord);
  }

  saveSubscriptionsToFile();
  console.log(
    `[Web Push] Registered subscription for user: ${userId || userEmail || 'anonymous'} (Total: ${subscriptions.length})`
  );
  return subRecord;
}

/**
 * Unsubscribes an endpoint
 */
export function unregisterPushSubscription(endpoint: string): boolean {
  const initialCount = subscriptions.length;
  subscriptions = subscriptions.filter((s) => s.subscription.endpoint !== endpoint);
  const removed = subscriptions.length < initialCount;
  if (removed) {
    saveSubscriptionsToFile();
    console.log(`[Web Push] Unregistered endpoint. Remaining: ${subscriptions.length}`);
  }
  return removed;
}

/**
 * Sends a push payload to a specific subscription
 */
async function sendToSubscription(
  record: StoredSubscription,
  payload: Record<string, any>
): Promise<{ success: boolean; error?: string; expired?: boolean }> {
  try {
    const payloadString = JSON.stringify(payload);
    await webpush.sendNotification(record.subscription, payloadString);
    record.lastNotifiedAt = new Date().toISOString();
    return { success: true };
  } catch (err: any) {
    console.error(`[Web Push] Error sending to ${record.id}:`, err.statusCode || err.message);
    // HTTP 404 or 410 means subscription has expired or unsubscribed
    if (err.statusCode === 404 || err.statusCode === 410) {
      unregisterPushSubscription(record.subscription.endpoint);
      return { success: false, expired: true, error: 'Subscription expired/unregistered' };
    }
    return { success: false, error: err.message };
  }
}

/**
 * Dispatches Web Push alert when an order status reaches 'Completed'
 * Works even when the user has closed the app or browser tab!
 */
export async function notifyOrderCompleted(order: SMMOrder): Promise<{
  sentCount: number;
  totalSubscribers: number;
}> {
  console.log(`[Web Push] Dispatching order completed notification for Order #${order.id}`);

  // Find target subscribers: match userId or userEmail; if none match, send to all registered clients for this browser
  let targets = subscriptions.filter((sub) => {
    if (order.userId && sub.userId && sub.userId === order.userId) return true;
    if (order.userEmail && sub.userEmail && sub.userEmail.toLowerCase() === order.userEmail.toLowerCase())
      return true;
    return false;
  });

  // Fallback: If order has no userId or no matches found, notify active devices (single user or demo user)
  if (targets.length === 0 && subscriptions.length > 0) {
    targets = subscriptions.slice(-3); // Notify recent subscriptions
  }

  if (targets.length === 0) {
    console.log('[Web Push] No active push subscriptions found for this order.');
    return { sentCount: 0, totalSubscribers: subscriptions.length };
  }

  const payload = {
    title: `🎉 Commande #${order.id} terminée !`,
    body: `Votre commande ThiBoost pour "${order.serviceName}" (${order.quantity.toLocaleString('fr-FR')} unités) est 100% livrée et terminée !`,
    icon: '/pwa-192x192.png',
    badge: '/apple-touch-icon.png',
    orderId: order.id,
    url: `/?tab=orders&orderId=${encodeURIComponent(order.id)}`,
    tag: `thiboost-order-${order.id}`,
    data: {
      orderId: order.id,
      serviceName: order.serviceName,
      quantity: order.quantity,
      completedAt: new Date().toISOString(),
      url: `/?tab=orders&orderId=${encodeURIComponent(order.id)}`,
    },
    actions: [
      { action: 'view', title: '👀 Voir ma commande' },
      { action: 'dismiss', title: 'Fermer' },
    ],
  };

  let sentCount = 0;
  for (const target of targets) {
    const res = await sendToSubscription(target, payload);
    if (res.success) {
      sentCount++;
    }
  }

  saveSubscriptionsToFile();
  console.log(`[Web Push] Successfully sent completed notification to ${sentCount}/${targets.length} subscriber(s).`);
  return { sentCount, totalSubscribers: targets.length };
}

/**
 * Sends a test push notification to verify the Service Worker & browser delivery
 */
export async function sendTestNotification(
  userId?: string,
  userEmail?: string,
  endpoint?: string
): Promise<{ success: boolean; sentCount: number; message: string }> {
  let targets = subscriptions;

  if (endpoint) {
    targets = subscriptions.filter((s) => s.subscription.endpoint === endpoint);
  } else if (userId || userEmail) {
    const matched = subscriptions.filter((s) => {
      if (userId && s.userId === userId) return true;
      if (userEmail && s.userEmail && s.userEmail.toLowerCase() === userEmail.toLowerCase()) return true;
      return false;
    });
    if (matched.length > 0) targets = matched;
  }

  if (targets.length === 0) {
    return {
      success: false,
      sentCount: 0,
      message: 'Aucun abonnement push trouvé sur cet appareil. Activez d’abord les notifications push.',
    };
  }

  const testPayload = {
    title: '🚀 ThiBoost Push Opérationnel !',
    body: 'Le Service Worker reçoit bien vos notifications push Web en arrière-plan, même avec l’application fermée.',
    icon: '/pwa-192x192.png',
    badge: '/apple-touch-icon.png',
    url: '/?tab=orders',
    tag: `thiboost-test-${Date.now()}`,
    data: {
      type: 'test',
      timestamp: Date.now(),
      url: '/?tab=orders',
    },
    actions: [
      { action: 'view', title: 'Ouvrir ThiBoost' },
      { action: 'dismiss', title: 'Compris' },
    ],
  };

  let sentCount = 0;
  for (const target of targets) {
    const res = await sendToSubscription(target, testPayload);
    if (res.success) {
      sentCount++;
    }
  }

  return {
    success: sentCount > 0,
    sentCount,
    message:
      sentCount > 0
        ? `Notification push de test envoyée avec succès à ${sentCount} appareil(s) !`
        : 'Échec de transmission de la notification push de test.',
  };
}

/**
 * Returns current status & count of Web Push subscriptions
 */
export function getPushStatus() {
  return {
    enabled: true,
    totalSubscriptions: subscriptions.length,
    vapidSubject: DEFAULT_VAPID_SUBJECT,
    hasPublicKey: Boolean(DEFAULT_VAPID_PUBLIC_KEY),
    hasPrivateKey: Boolean(DEFAULT_VAPID_PRIVATE_KEY),
    recentSubscriptions: subscriptions.slice(-5).map((s) => ({
      id: s.id,
      userId: s.userId,
      userEmail: s.userEmail,
      createdAt: s.createdAt,
      lastNotifiedAt: s.lastNotifiedAt,
    })),
  };
}
