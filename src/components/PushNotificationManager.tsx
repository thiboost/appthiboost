import React, { useState, useEffect } from 'react';
import {
  Bell,
  BellRing,
  BellOff,
  CheckCircle2,
  AlertCircle,
  Smartphone,
  Loader2,
} from 'lucide-react';
import {
  isPushNotificationSupported,
  getPushSubscriptionStatus,
  subscribeToPushNotifications,
  unsubscribeFromPushNotifications,
  PushStatus,
} from '../services/pushNotificationService';
import { UserAccount } from '../types';

interface PushNotificationManagerProps {
  currentUser?: UserAccount | null;
  compact?: boolean;
  onNotificationClickOrder?: (orderId: string) => void;
}

export const PushNotificationManager: React.FC<PushNotificationManagerProps> = ({
  currentUser,
  compact = false,
  onNotificationClickOrder,
}) => {
  const [status, setStatus] = useState<PushStatus>({
    supported: false,
    permission: 'default',
    isSubscribed: false,
  });
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Check status on mount
  useEffect(() => {
    refreshStatus();

    // Listen for messages from Service Worker (e.g. notificationclick events)
    if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
      const handleMessage = (event: MessageEvent) => {
        if (event.data?.type === 'PUSH_NOTIFICATION_CLICK' && event.data?.data?.orderId) {
          if (onNotificationClickOrder) {
            onNotificationClickOrder(event.data.data.orderId);
          }
        }
      };

      navigator.serviceWorker.addEventListener('message', handleMessage);
      return () => {
        navigator.serviceWorker.removeEventListener('message', handleMessage);
      };
    }
  }, [currentUser]);

  const refreshStatus = async () => {
    const s = await getPushSubscriptionStatus();
    setStatus(s);
  };

  const handleSubscribe = async () => {
    setLoading(true);
    setFeedback(null);
    try {
      const res = await subscribeToPushNotifications(currentUser?.uid, currentUser?.email || undefined);
      await refreshStatus();
      if (res.success) {
        setFeedback({ type: 'success', text: res.message });
      } else {
        setFeedback({ type: 'error', text: res.message });
      }
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Erreur d’activation' });
    } finally {
      setLoading(false);
      setTimeout(() => setFeedback(null), 6000);
    }
  };

  const handleUnsubscribe = async () => {
    setLoading(true);
    setFeedback(null);
    try {
      const res = await unsubscribeFromPushNotifications();
      await refreshStatus();
      setFeedback({ type: 'success', text: res.message });
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Erreur lors de la désactivation' });
    } finally {
      setLoading(false);
      setTimeout(() => setFeedback(null), 4000);
    }
  };

  if (!isPushNotificationSupported()) {
    if (compact) return null;
    return (
      <div className="bg-slate-100 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/50 rounded-2xl p-4 text-xs text-slate-600 dark:text-slate-400 flex items-center gap-3">
        <Smartphone className="w-5 h-5 text-slate-500 shrink-0" />
        <span>
          Les notifications push Web du Service Worker ne sont pas disponibles sur ce navigateur ou dans cette vue intégrée.
        </span>
      </div>
    );
  }

  // Compact Header Bell or Button
  if (compact) {
    if (status.isSubscribed) {
      return (
        <span
          title="Notifications push actives"
          className="relative inline-flex items-center justify-center min-w-[40px] min-h-[40px] p-2 rounded-xl text-emerald-500 dark:text-emerald-400 bg-emerald-500/10 border border-emerald-500/30"
        >
          <BellRing className="w-4 h-4 text-emerald-500 dark:text-emerald-400" />
        </span>
      );
    }

    return (
      <button
        type="button"
        onClick={handleSubscribe}
        disabled={loading}
        title="Activer les alertes de commandes terminées"
        className="relative inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-semibold text-amber-600 dark:text-amber-300 bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/30 transition-all duration-200 cursor-pointer"
      >
        {loading ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin" />
        ) : (
          <Bell className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400" />
        )}
        <span className="hidden sm:inline whitespace-nowrap">Alertes Push</span>
      </button>
    );
  }

  // Full Banner (ideal for OrdersTab)
  return (
    <div className="bg-gradient-to-r from-slate-900 via-indigo-950/40 to-slate-900 border border-indigo-500/30 rounded-2xl p-4 sm:p-5 shadow-xl relative overflow-hidden mb-6">
      {/* Background ambient glow */}
      <div className="absolute top-0 right-0 w-64 h-32 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none -mr-16 -mt-8" />

      <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div
            className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 border shadow-lg ${
              status.isSubscribed
                ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-400 shadow-emerald-500/10'
                : status.permission === 'denied'
                ? 'bg-rose-500/15 border-rose-500/40 text-rose-400 shadow-rose-500/10'
                : 'bg-indigo-500/15 border-indigo-500/40 text-indigo-400 shadow-indigo-500/10'
            }`}
          >
            {status.isSubscribed ? (
              <BellRing className="w-6 h-6" />
            ) : status.permission === 'denied' ? (
              <BellOff className="w-6 h-6" />
            ) : (
              <Bell className="w-6 h-6" />
            )}
          </div>

          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h4 className="text-sm sm:text-base font-bold text-white flex items-center gap-1.5">
                Notifications Push Web & Service Worker
                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold tracking-wide uppercase bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                  En Arrière-Plan
                </span>
              </h4>
              {status.isSubscribed && (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-400 bg-emerald-500/10 border border-emerald-500/30 px-2 py-0.5 rounded-full">
                  <CheckCircle2 className="w-3 h-3" /> Actif sur cet appareil
                </span>
              )}
            </div>

            <p className="text-xs sm:text-sm text-slate-300 mt-1 max-w-2xl leading-relaxed">
              {status.isSubscribed
                ? "Votre Service Worker surveille l'avancement de vos boosts. Vous recevrez une alerte sonore et visuelle dès qu'une commande est terminée, même si vous quittez ou fermez cette page."
                : status.permission === 'denied'
                ? "Les notifications sont bloquées dans votre navigateur. Veuillez cliquer sur l'icône de cadenas ou de réglages du site dans votre barre d'URL pour autoriser les notifications."
                : "Activez les alertes Web Push pour être immédiatement notifié sur votre smartphone ou PC dès que vos commandes (vues, abonnés, likes) sont 100% livrées, même si l'application est fermée."}
            </p>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-2.5 shrink-0 self-end md:self-center">
          {status.isSubscribed ? (
            <button
              type="button"
              onClick={handleUnsubscribe}
              disabled={loading}
              className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-semibold text-slate-300 hover:text-rose-400 bg-slate-800/80 hover:bg-rose-500/10 border border-slate-700/60 hover:border-rose-500/30 transition-all cursor-pointer"
            >
              {loading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <BellOff className="w-3.5 h-3.5" />
              )}
              <span>Désactiver les alertes</span>
            </button>
          ) : status.permission === 'denied' ? (
            <div className="inline-flex items-center gap-1.5 min-h-[44px] px-3 py-1.5 rounded-xl text-xs text-rose-300 bg-rose-500/10 border border-rose-500/20">
              <AlertCircle className="w-4 h-4 text-rose-400" />
              <span>Autorisation bloquée</span>
            </div>
          ) : (
            <button
              type="button"
              onClick={handleSubscribe}
              disabled={loading}
              className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold text-white bg-gradient-to-r from-indigo-600 to-indigo-500 hover:from-indigo-500 hover:to-indigo-400 shadow-lg shadow-indigo-600/30 active:scale-95 transition-all cursor-pointer"
            >
              {loading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <BellRing className="w-4 h-4 text-amber-300" />
              )}
              <span>Activer les alertes de fin</span>
            </button>
          )}
        </div>
      </div>

      {/* Feedback Toast Notice */}
      {feedback && (
        <div
          className={`mt-3 px-3.5 py-2 rounded-xl text-xs flex items-center gap-2 border animate-fadeIn ${
            feedback.type === 'success'
              ? 'bg-emerald-950/40 text-emerald-300 border-emerald-500/40'
              : 'bg-rose-950/40 text-rose-300 border-rose-500/40'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}
    </div>
  );
};
