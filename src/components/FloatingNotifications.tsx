import React, { useState, useEffect } from 'react';
import {
  CheckCircle2,
  X,
  Sparkles,
  ArrowRight,
  Volume2,
  VolumeX,
  ChevronDown,
  ChevronUp,
  Eye,
  Trash2,
} from 'lucide-react';
import { FloatingNotification, Currency, Platform } from '../types';
import { formatCurrency, formatDate } from '../lib/formatters';
import { PlatformIcon } from './PlatformIcon';
import {
  IconBellAlert,
  IconRefillShield,
  IconReferralGift,
  IconWalletGold,
} from './ThiBoostIcons';

interface FloatingNotificationsProps {
  notifications: FloatingNotification[];
  onDismiss: (id: string) => void;
  onClearAll: () => void;
  currency: Currency;
  onNavigateToTab: (tabId: string) => void;
  onViewInvoice?: (txnId: string) => void;
  soundEnabled?: boolean;
  onToggleSound?: () => void;
  onTriggerDemoDeposit?: () => void;
  onTriggerDemoOrder?: () => void;
}

export const FloatingNotifications: React.FC<FloatingNotificationsProps> = ({
  notifications,
  onDismiss,
  onClearAll,
  currency,
  onNavigateToTab,
  onViewInvoice,
  soundEnabled = true,
  onToggleSound,
  onTriggerDemoDeposit,
  onTriggerDemoOrder,
}) => {
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [visibleToasts, setVisibleToasts] = useState<FloatingNotification[]>([]);

  // Keep up to 3 most recent toasts floating on screen
  useEffect(() => {
    const unread = notifications.filter((n) => !n.read).slice(0, 3);
    setVisibleToasts(unread);
  }, [notifications]);

  const getPlatformIcon = (platform?: Platform) => {
    if (!platform) return <Sparkles className="w-4 h-4 text-indigo-500" />;
    return <PlatformIcon platform={platform} className="w-4 h-4 rounded-xs shadow-2xs shrink-0" />;
  };

  const getTypeStyles = (type: FloatingNotification['type']) => {
    switch (type) {
      case 'deposit_success':
        return {
          bg: 'bg-slate-900/95 backdrop-blur-md',
          border: 'border-emerald-500/60 shadow-lg shadow-emerald-950/20',
          badgeBg: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
          icon: <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />,
          accentText: 'text-emerald-400',
          progressColor: 'bg-emerald-500',
        };
      case 'order_completed':
        return {
          bg: 'bg-slate-900/95 backdrop-blur-md',
          border: 'border-indigo-500/60 shadow-lg shadow-indigo-950/20',
          badgeBg: 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40',
          icon: <CheckCircle2 className="w-5 h-5 text-indigo-400 shrink-0" />,
          accentText: 'text-indigo-400',
          progressColor: 'bg-indigo-500',
        };
      case 'referral_bonus':
        return {
          bg: 'bg-slate-900/95 backdrop-blur-md',
          border: 'border-amber-500/60 shadow-lg shadow-amber-950/20',
          badgeBg: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
          icon: <IconReferralGift className="w-5 h-5 text-white shrink-0" />,
          accentText: 'text-amber-400',
          progressColor: 'bg-amber-500',
        };
      case 'trial_activated':
        return {
          bg: 'bg-slate-900/95 backdrop-blur-md',
          border: 'border-rose-500/60 shadow-lg shadow-rose-950/20',
          badgeBg: 'bg-rose-500/20 text-rose-300 border-rose-500/40',
          icon: <Sparkles className="w-5 h-5 text-rose-400 shrink-0" />,
          accentText: 'text-rose-400',
          progressColor: 'bg-rose-500',
        };
      default:
        return {
          bg: 'bg-slate-900/95 backdrop-blur-md',
          border: 'border-slate-700 shadow-lg',
          badgeBg: 'bg-slate-800 text-slate-300 border-slate-700',
          icon: <IconRefillShield className="w-5 h-5 text-white shrink-0" />,
          accentText: 'text-slate-300',
          progressColor: 'bg-slate-500',
        };
    }
  };

  const unreadCount = notifications.filter((n) => !n.read).length;

  useEffect(() => {
    if (notifications.length === 0) {
      setIsHistoryOpen(false);
    }
  }, [notifications.length]);

  if (notifications.length === 0) {
    return null;
  }

  return (
    <>
      {/* Floating Notification History / Status Button (Stacked cleanly above FloatingAIAssistant) */}
      <div className="fixed bottom-[8.25rem] lg:bottom-[4.75rem] right-3 sm:right-5 z-40 flex flex-col items-end gap-2 pointer-events-auto max-w-[calc(100vw-1.5rem)]">
        {/* Toggle Panel Button */}
        <div className="flex items-center gap-2">
          {soundEnabled !== undefined && onToggleSound && (
            <button
              id="notif-toggle-sound-btn"
              onClick={onToggleSound}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center bg-white/95 dark:bg-slate-900/95 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 rounded-full border border-slate-200 dark:border-slate-700 shadow-md backdrop-blur-md transition-all active:scale-95 cursor-pointer"
              title={soundEnabled ? 'Désactiver les alertes sonores' : 'Activer les alertes sonores'}
              aria-label={soundEnabled ? 'Désactiver les alertes sonores' : 'Activer les alertes sonores'}
            >
              {soundEnabled ? <Volume2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" /> : <VolumeX className="w-4 h-4 text-slate-400 dark:text-slate-500" />}
            </button>
          )}

          <button
            id="notif-history-toggle-btn"
            onClick={() => setIsHistoryOpen(!isHistoryOpen)}
            className="min-h-[44px] min-w-[44px] flex items-center gap-2 px-3.5 py-2 bg-white/95 dark:bg-slate-900/95 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-white rounded-full border border-slate-200 dark:border-slate-700 shadow-lg backdrop-blur-md transition-all active:scale-95 cursor-pointer group"
          >
            <div className="relative">
              <IconBellAlert className="w-4.5 h-4.5 text-slate-800 dark:text-white group-hover:rotate-12 transition-transform" />
              {unreadCount > 0 && (
                <span className="absolute -top-1.5 -right-1.5 w-4 h-4 bg-rose-600 text-white text-[9px] font-bold rounded-full flex items-center justify-center tabular-nums-data">
                  {unreadCount}
                </span>
              )}
            </div>
            <span className="text-xs font-semibold hidden sm:inline whitespace-nowrap">
              {unreadCount > 0 ? `${unreadCount} alerte${unreadCount > 1 ? 's' : ''}` : 'Alertes'}
            </span>
            {isHistoryOpen ? <ChevronDown className="w-3.5 h-3.5 text-slate-400" /> : <ChevronUp className="w-3.5 h-3.5 text-slate-400" />}
          </button>
        </div>

        {/* History Drawer Panel */}
        {isHistoryOpen && (
          <div
            id="notif-history-panel"
            className="w-[calc(100vw-1.5rem)] max-w-[360px] sm:max-w-[384px] max-h-[60dvh] sm:max-h-[440px] bg-white/95 dark:bg-slate-900/95 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl backdrop-blur-xl flex flex-col overflow-hidden animate-in fade-in slide-in-from-bottom-4 duration-200 z-50"
          >
            {/* Header */}
            <div className="p-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50/80 dark:bg-slate-950/60">
              <div className="flex items-center gap-2">
                <IconBellAlert className="w-4 h-4 text-slate-900 dark:text-white" />
                <span className="text-xs font-bold text-slate-900 dark:text-slate-100">Alertes en Direct</span>
                <span className="text-[10px] text-slate-500 dark:text-slate-400 font-mono tabular-nums-data">
                  · {notifications.length}
                </span>
              </div>
              <div className="flex items-center gap-1">
                {notifications.length > 0 && (
                  <button
                    onClick={onClearAll}
                    className="text-[11px] text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 px-2 py-1 rounded transition flex items-center gap-1 cursor-pointer"
                    title="Effacer tout"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>Vider</span>
                  </button>
                )}
                <button
                  onClick={() => setIsHistoryOpen(false)}
                  className="text-slate-400 hover:text-slate-800 dark:hover:text-white p-1.5 rounded-lg transition cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Quick Test / Demo Actions */}
            <div className="px-3.5 py-2 bg-slate-50/60 dark:bg-slate-950/30 border-b border-slate-200 dark:border-slate-800/80 flex items-center gap-2 text-[11px]">
              <span className="text-slate-500 dark:text-slate-400 text-[10px]">Aperçu rapide :</span>
              {onTriggerDemoDeposit && (
                <button
                  onClick={onTriggerDemoDeposit}
                  className="px-2.5 py-1 bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-100 dark:hover:bg-emerald-900/80 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60 rounded-lg font-semibold transition cursor-pointer"
                >
                  Test Dépôt
                </button>
              )}
              {onTriggerDemoOrder && (
                <button
                  onClick={onTriggerDemoOrder}
                  className="px-2.5 py-1 bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 dark:hover:bg-indigo-900/80 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800/60 rounded-lg font-semibold transition cursor-pointer"
                >
                  Test Commande
                </button>
              )}
            </div>

            {/* Notifications List */}
            <div className="flex-1 overflow-y-auto p-3.5 space-y-3 divide-y divide-slate-100 dark:divide-slate-800/60">
              {notifications.length === 0 ? (
                <div className="py-8 text-center text-slate-500 dark:text-slate-400 text-xs">
                  <IconBellAlert className="w-8 h-8 mx-auto text-slate-400 dark:text-slate-600 mb-2" />
                  <p className="font-semibold text-slate-700 dark:text-slate-300">Aucune notification récente</p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                    Les validations de dépôts et fins de commandes s'afficheront ici en temps réel.
                  </p>
                </div>
              ) : (
                notifications.map((notif) => {
                  const style = getTypeStyles(notif.type);
                  return (
                    <div
                      key={notif.id}
                      className="pt-3 first:pt-0 flex items-start gap-3 group"
                    >
                      <div className="mt-0.5">{style.icon}</div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-1">
                          <h4 className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">{notif.title}</h4>
                          <span className="text-[10px] text-slate-500 dark:text-slate-400 shrink-0 tabular-nums-data">
                            {formatDate(notif.timestamp)}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5 leading-relaxed">{notif.message}</p>
                        
                        {/* Specific details */}
                        {notif.type === 'deposit_success' && notif.amountUSD && (
                          <div className="mt-1.5 flex items-center gap-2">
                            <span className="text-xs font-mono font-bold text-emerald-600 dark:text-emerald-400 tabular-nums-data">
                              +{formatCurrency(notif.amountUSD, currency)}
                            </span>
                            {notif.txId && (
                              <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded">
                                {notif.txId}
                              </span>
                            )}
                          </div>
                        )}

                        {notif.type === 'order_completed' && notif.serviceName && (
                          <div className="mt-1 flex items-center gap-1.5 text-[10px] text-indigo-600 dark:text-indigo-300">
                            {getPlatformIcon(notif.platform)}
                            <span className="truncate">{notif.serviceName}</span>
                          </div>
                        )}

                        {/* Interactive button in history */}
                        <div className="mt-2 flex items-center gap-2">
                          {notif.type === 'deposit_success' && (
                            <button
                              onClick={() => {
                                onNavigateToTab('new-order');
                                setIsHistoryOpen(false);
                              }}
                              className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 hover:underline flex items-center gap-1 cursor-pointer"
                            >
                              <span>Passer une commande</span>
                              <ArrowRight className="w-3 h-3" />
                            </button>
                          )}

                          {notif.type === 'order_completed' && (
                            <button
                              onClick={() => {
                                onNavigateToTab('orders');
                                setIsHistoryOpen(false);
                              }}
                              className="text-[10px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1 cursor-pointer"
                            >
                              <span>Voir mes commandes</span>
                              <ArrowRight className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}
      </div>

      {/* Floating Active Toasts Stack (Fixed top-right or bottom-right above history button) */}
      <div
        id="floating-toast-container"
        className="fixed top-16 sm:top-20 left-2.5 right-2.5 sm:left-auto sm:right-6 z-50 flex flex-col gap-2.5 sm:gap-3 sm:max-w-md w-auto sm:w-full pointer-events-none"
      >
        {visibleToasts.map((toast) => {
          const style = getTypeStyles(toast.type);

          return (
            <div
              key={toast.id}
              id={`floating-toast-${toast.id}`}
              className={`pointer-events-auto w-full ${style.bg} ${style.border} border rounded-2xl p-4 shadow-2xl relative overflow-hidden transition-all duration-300 animate-in fade-in slide-in-from-top-6`}
            >
              {/* Top Progress Bar Auto-Dismiss indicator */}
              <div className="absolute top-0 left-0 right-0 h-1 bg-slate-800">
                <div
                  className={`h-full ${style.progressColor} animate-[shrink_6s_linear_forwards]`}
                  style={{
                    animationDuration: '6000ms',
                  }}
                />
              </div>

              <div className="flex items-start gap-3 pt-1">
                {/* Icon Circle */}
                <div className="p-2 rounded-xl bg-slate-800/80 border border-slate-700/60 shrink-0">
                  {style.icon}
                </div>

                {/* Content */}
                <div className="flex-1 min-w-0 pr-4">
                  <div className="flex items-center gap-2">
                    <span className={`text-[10px] uppercase font-black tracking-wider px-2 py-0.5 rounded-full border ${style.badgeBg}`}>
                      {toast.type === 'deposit_success'
                        ? 'Dépôt Validé'
                        : toast.type === 'order_completed'
                        ? 'Commande Livrée'
                        : toast.type === 'referral_bonus'
                        ? 'Bonus Parrainage'
                        : toast.type === 'trial_activated'
                        ? 'Essai Activé'
                        : 'Information'}
                    </span>
                    <span className="text-[10px] text-slate-400 font-mono">
                      {new Date(toast.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                    </span>
                  </div>

                  <h3 className="text-sm font-bold text-white mt-1 leading-snug">
                    {toast.title}
                  </h3>

                  <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                    {toast.message}
                  </p>

                  {/* Dynamic Payload Preview */}
                  {toast.type === 'deposit_success' && toast.amountUSD !== undefined && (
                    <div className="mt-2.5 p-2 bg-emerald-950/50 border border-emerald-800/40 rounded-xl flex items-center justify-between">
                      <div>
                        <span className="text-[10px] text-emerald-400/80 uppercase font-semibold block">Crédité au solde</span>
                        <span className="text-sm font-mono font-black text-emerald-300">
                          +{formatCurrency(toast.amountUSD, currency)}
                        </span>
                      </div>
                      {toast.txId && (
                        <span className="text-[11px] font-mono text-emerald-200/70 bg-emerald-900/60 px-2 py-1 rounded-lg border border-emerald-700/50">
                          {toast.txId}
                        </span>
                      )}
                    </div>
                  )}

                  {toast.type === 'order_completed' && (
                    <div className="mt-2.5 p-2 bg-indigo-950/50 border border-indigo-800/40 rounded-xl flex items-center justify-between">
                      <div className="flex items-center gap-2 min-w-0">
                        {getPlatformIcon(toast.platform)}
                        <span className="text-xs font-semibold text-indigo-200 truncate">
                          {toast.serviceName || 'Service SMM'}
                        </span>
                      </div>
                      {toast.orderId && (
                        <span className="text-[10px] font-mono text-indigo-300 bg-indigo-900/60 px-1.5 py-0.5 rounded border border-indigo-700/50 shrink-0">
                          {toast.orderId}
                        </span>
                      )}
                    </div>
                  )}

                  {/* Actions */}
                  <div className="mt-3 flex items-center gap-2">
                    {toast.type === 'deposit_success' && (
                      <button
                        onClick={() => {
                          onDismiss(toast.id);
                          onNavigateToTab('new-order');
                        }}
                        className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-bold rounded-lg shadow-sm transition active:scale-95 cursor-pointer"
                      >
                        <IconWalletGold className="w-4 h-4 text-white" />
                        <span>Commander maintenant</span>
                      </button>
                    )}

                    {toast.type === 'order_completed' && (
                      <button
                        onClick={() => {
                          onDismiss(toast.id);
                          onNavigateToTab('orders');
                        }}
                        className="flex items-center gap-1.5 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold rounded-lg shadow-sm transition active:scale-95 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Voir le statut</span>
                      </button>
                    )}

                    {toast.type === 'referral_bonus' && (
                      <button
                        onClick={() => {
                          onDismiss(toast.id);
                          onNavigateToTab('referral');
                        }}
                        className="flex items-center gap-1.5 px-3 py-1.5 bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-black rounded-lg shadow-sm transition active:scale-95 cursor-pointer"
                      >
                        <IconReferralGift className="w-4 h-4 text-slate-950" accentColor="#0F172A" />
                        <span>Voir mes filleuls</span>
                      </button>
                    )}

                    <button
                      onClick={() => onDismiss(toast.id)}
                      className="text-xs text-slate-400 hover:text-white px-2 py-1.5 rounded-lg hover:bg-slate-800 transition cursor-pointer"
                    >
                      Masquer
                    </button>
                  </div>
                </div>

                {/* Dismiss X button */}
                <button
                  onClick={() => onDismiss(toast.id)}
                  className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800 transition cursor-pointer shrink-0"
                  aria-label="Fermer l'alerte"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
};
