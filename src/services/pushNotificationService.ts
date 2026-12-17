/**
 * Web Push Notification Client Service
 * Manages Service Worker registration, VAPID subscription, and Push Notifications
 */
import { authFetch } from '../lib/authSession';

export interface PushStatus {
  supported: boolean;
  permission: NotificationPermission | 'unsupported';
  isSubscribed: boolean;
  endpoint?: string;
  error?: string;
}

/**
 * Converts a base64 string to a Uint8Array buffer for applicationServerKey
 */
function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

/**
 * Checks if Service Worker and Push API are supported in the current browser
 */
export function isPushNotificationSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
}

/**
 * Registers the Service Worker at /sw.js
 */
export async function registerServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (!isPushNotificationSupported()) {
    console.warn('[Push] Service Worker or PushManager is not supported in this browser.');
    return null;
  }

  try {
    const registration = await navigator.serviceWorker.register('./sw.js', {
      scope: './',
    });
    console.log('[Push] Service Worker registered with scope:', registration.scope);
    return registration;
  } catch (err) {
    console.error('[Push] Service Worker registration failed:', err);
    return null;
  }
}

/**
 * Gets the current Web Push subscription status
 */
export async function getPushSubscriptionStatus(): Promise<PushStatus> {
  if (!isPushNotificationSupported()) {
    return {
      supported: false,
      permission: 'unsupported',
      isSubscribed: false,
    };
  }

  const permission = Notification.permission;
  try {
    const registration = await navigator.serviceWorker.getRegistration('./sw.js');
    if (!registration) {
      return {
        supported: true,
        permission,
        isSubscribed: false,
      };
    }

    const subscription = await registration.pushManager.getSubscription();
    return {
      supported: true,
      permission,
      isSubscribed: !!subscription,
      endpoint: subscription?.endpoint,
    };
  } catch (err: any) {
    return {
      supported: true,
      permission,
      isSubscribed: false,
      error: err.message,
    };
  }
}

/**
 * Subscribes the current device to Web Push notifications
 */
export async function subscribeToPushNotifications(
  userId?: string,
  userEmail?: string
): Promise<{ success: boolean; message: string; subscription?: PushSubscription }> {
  if (!isPushNotificationSupported()) {
    return {
      success: false,
      message: 'Les notifications push Web ne sont pas supportées par ce navigateur.',
    };
  }

  try {
    // 1. Request user permission
    const permission = await Notification.requestPermission();
    if (permission !== 'granted') {
      return {
        success: false,
        message:
          permission === 'denied'
            ? 'Vous avez bloqué les notifications dans votre navigateur. Veuillez les autoriser dans les paramètres du site.'
            : 'Autorisation refusée pour les notifications.',
      };
    }

    // 2. Ensure Service Worker is registered and active
    let registration = await navigator.serviceWorker.getRegistration('/sw.js');
    if (!registration) {
      registration = await registerServiceWorker();
    }
    if (!registration) {
      return {
        success: false,
        message: 'Impossible d’enregistrer le Service Worker.',
      };
    }

    // Wait until the service worker is active
    if (!registration.active) {
      await new Promise<void>((resolve) => {
        const interval = setInterval(() => {
          if (registration && registration.active) {
            clearInterval(interval);
            resolve();
          }
        }, 100);
        setTimeout(() => {
          clearInterval(interval);
          resolve();
        }, 3000);
      });
    }

    // 3. Fetch the VAPID public key from backend
    const vapidRes = await authFetch('/api/push/vapid-public-key');
    const vapidData = await vapidRes.json();
    if (!vapidData.success || !vapidData.publicKey) {
      return {
        success: false,
        message: 'Impossible de récupérer la clé VAPID publique.',
      };
    }

    // 4. Subscribe with PushManager
    const applicationServerKey = urlBase64ToUint8Array(vapidData.publicKey);
    let subscription = await registration.pushManager.getSubscription();
    if (!subscription) {
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: applicationServerKey as any,
      });
    }

    // 5. Send subscription to server
    const response = await authFetch('/api/push/subscribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        subscription: subscription.toJSON(),
        userId,
        userEmail,
        userAgent: navigator.userAgent,
      }),
    });

    const resData = await response.json();
    if (resData.success) {
      return {
        success: true,
        message: 'Notifications push activées avec succès ! Vous recevrez une alerte dès la fin de vos commandes.',
        subscription,
      };
    } else {
      return {
        success: false,
        message: resData.error || 'Erreur lors de l’enregistrement de l’abonnement.',
      };
    }
  } catch (err: any) {
    console.error('[Push Subscription Error]:', err);
    return {
      success: false,
      message: err.message || 'Une erreur est survenue lors de l’activation des notifications.',
    };
  }
}

/**
 * Unsubscribes from Web Push notifications
 */
export async function unsubscribeFromPushNotifications(): Promise<{ success: boolean; message: string }> {
  if (!isPushNotificationSupported()) {
    return { success: false, message: 'Non supporté.' };
  }

  try {
    const registration = await navigator.serviceWorker.getRegistration('/sw.js');
    if (!registration) {
      return { success: true, message: 'Non abonné.' };
    }

    const subscription = await registration.pushManager.getSubscription();
    if (subscription) {
      const endpoint = subscription.endpoint;
      await subscription.unsubscribe();

      await authFetch('/api/push/unsubscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ endpoint }),
      }).catch((e) => console.warn('Unsubscribe API notice:', e));
    }

    return {
      success: true,
      message: 'Notifications push désactivées.',
    };
  } catch (err: any) {
    return {
      success: false,
      message: err.message || 'Erreur lors de la désinscription.',
    };
  }
}

/**
 * Triggers an immediate test push notification
 */
export async function triggerTestPushNotification(
  userId?: string,
  userEmail?: string
): Promise<{ success: boolean; message: string }> {
  try {
    const registration = await navigator.serviceWorker.getRegistration('/sw.js');
    const subscription = await registration?.pushManager.getSubscription();

    const response = await authFetch('/api/push/test', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userId,
        userEmail,
        endpoint: subscription?.endpoint,
      }),
    });

    const data = await response.json();
    return {
      success: data.success,
      message: data.message || (data.success ? 'Notification de test transmise !' : data.error),
    };
  } catch (err: any) {
    return {
      success: false,
      message: err.message || 'Erreur réseau lors de l’envoi de la notification test.',
    };
  }
}
