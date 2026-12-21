import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  X,
  Send,
  Clock,
  Trash2,
  ExternalLink,
  RefreshCw,
  Check,
  CheckCheck,
  ArrowRight,
  Globe,
} from 'lucide-react';
import { MaleAIIcon } from './MaleAIIcon';
import { Currency, Platform, SMMOrder, UserAccount } from '../types';
import { VIPDiscountStatus } from '../lib/loyaltyDiscount';
import { db, doc, onSnapshot, setDoc } from '../firebase';
import { authFetch } from '../lib/authSession';
import { sanitizeSafeHttpUrl } from '../lib/urlSafety';

interface ChatAction {
  label: string;
  tab: string;
  serviceId?: number;
}

interface ChatSource {
  title: string;
  uri: string;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
  status?: 'sent' | 'read';
  actions?: ChatAction[];
  sources?: ChatSource[];
}

interface FloatingAIAssistantProps {
  currentUser?: UserAccount | null;
  balanceUSD?: number;
  orders?: SMMOrder[];
  currency: Currency;
  vipStatus?: VIPDiscountStatus;
  onNavigateTab?: (tabId: string) => void;
  onSelectService?: (serviceId: number) => void;
}

const stripAsterisks = (str: string) => (str || '').replace(/\*+/g, '');

const getCurrentClockTime = () =>
  new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });

const getTimeBasedGreeting = (date: Date = new Date()): string => {
  const hour = date.getHours();
  if (hour >= 5 && hour < 12) return 'Bonjour';
  if (hour >= 12 && hour < 18) return 'Bon après-midi';
  return 'Bonsoir';
};

const formatDisplayClockTime = (rawTimestamp?: string, fallback?: string) => {
  if (rawTimestamp) {
    const timeMatch = rawTimestamp.match(/(\d{1,2}[:h]\d{2})/);
    if (timeMatch) return timeMatch[1].replace('h', ':');
    const parsed = new Date(rawTimestamp);
    if (!isNaN(parsed.getTime())) {
      return parsed.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
    }
    if (rawTimestamp !== 'À l’instant' && rawTimestamp !== 'Synchronisé en direct') {
      return rawTimestamp;
    }
  }
  return fallback || getCurrentClockTime();
};

const isSafeWebUri = (uri: string) =>
  typeof uri === 'string' && (uri.startsWith('https://') || uri.startsWith('http://'));

export const FloatingAIAssistant: React.FC<FloatingAIAssistantProps> = ({
  currentUser,
  balanceUSD = 0,
  orders = [],
  vipStatus,
  onNavigateTab,
  onSelectService,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const [lastSyncTime, setLastSyncTime] = useState<string>(() => getCurrentClockTime());
  const bottomRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const launcherRef = useRef<HTMLButtonElement>(null);

  const userStorageKey = currentUser?.uid
    ? `thiboost_ai_conv_${currentUser.uid}`
    : 'thiboost_ai_conv_guest';
  const userNameLabel =
    currentUser?.displayName || currentUser?.phoneNumber || currentUser?.email || 'Visiteur Invité';
  const userLoyaltyTier = currentUser?.loyaltyTier || 'Bronze';
  const isUserVIP = Boolean(
    vipStatus?.isEligibleForDiscount ||
      vipStatus?.isPrivilegedVIP ||
      currentUser?.isVIP ||
      currentUser?.vipGrantedByAdmin
  );

  const orderInsights = useMemo(() => {
    if (!orders || orders.length === 0) {
      return {
        favoritePlatform: 'tiktok' as Platform,
        recentServicesSummary: 'Aucune commande récente',
        ordersDigest: [],
      };
    }
    const counts: Record<string, number> = {};
    orders.forEach((o) => {
      counts[o.platform] = (counts[o.platform] || 0) + 1;
    });
    const topPlat = (Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0] ||
      'tiktok') as Platform;
    const recentSummary = orders
      .slice(0, 3)
      .map((o) => `${o.quantity}x ${o.serviceName} (${o.platform})`)
      .join(', ');
    const ordersDigest = orders.slice(0, 15).map((o) => ({
      id: o.id,
      serviceName: o.serviceName,
      platform: o.platform,
      quantity: o.quantity,
      priceUSD: o.chargeUSD,
      status: o.status,
      createdAt: o.createdAt,
    }));
    return {
      favoritePlatform: topPlat,
      recentServicesSummary: recentSummary,
      ordersDigest,
    };
  }, [orders]);

  const buildWelcomeMessage = useCallback((): ChatMessage => {
    const nowTime = getCurrentClockTime();
    const greeting = getTimeBasedGreeting();
    return {
      id: 'welcome-msg',
      role: 'assistant',
      text: currentUser ? `${greeting} ${userNameLabel}, posez votre question.` : `${greeting}, posez votre question.`,
      timestamp: nowTime,
    };
  }, [currentUser, userNameLabel]);

  const [messages, setMessages] = useState<ChatMessage[]>(() => [buildWelcomeMessage()]);

  // Load saved conversation for active user from localStorage
  useEffect(() => {
    try {
      const cached = localStorage.getItem(userStorageKey);
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed.messages) && parsed.messages.length > 0) {
          if (
            parsed.messages.length === 1 &&
            typeof parsed.messages[0]?.id === 'string' &&
            parsed.messages[0].id.startsWith('welcome-')
          ) {
            setMessages([buildWelcomeMessage()]);
            return;
          }
          setMessages(
            parsed.messages.map((m: ChatMessage) => ({
              ...m,
              text: stripAsterisks(m.text),
              status: m.role === 'user' ? m.status || 'read' : undefined,
            }))
          );
          if (parsed.updatedAt) {
            setLastSyncTime(formatDisplayClockTime(parsed.updatedAt));
          }
          return;
        }
      }
    } catch {
      // ignore storage read error
    }
    setMessages([buildWelcomeMessage()]);
  }, [userStorageKey, buildWelcomeMessage]);

  // Real-time Firestore sync when authenticated
  useEffect(() => {
    if (!currentUser?.uid) return;
    const convDocRef = doc(db, 'ai_conversations', currentUser.uid);
    const unsub = onSnapshot(
      convDocRef,
      (snap) => {
        if (snap.exists()) {
          const data = snap.data();
          if (Array.isArray(data.messages) && data.messages.length > 0) {
            if (
              data.messages.length === 1 &&
              typeof data.messages[0]?.id === 'string' &&
              data.messages[0].id.startsWith('welcome-')
            ) {
              setMessages([buildWelcomeMessage()]);
            } else {
              setMessages(
                data.messages.map((m: ChatMessage) => ({
                  ...m,
                  text: stripAsterisks(m.text),
                  status: m.role === 'user' ? m.status || 'read' : undefined,
                }))
              );
            }
          }
          if (data.updatedAt) {
            setLastSyncTime(formatDisplayClockTime(data.updatedAt));
          }
        }
      },
      (err) => console.warn('Floating AI conversation sync notice:', err)
    );
    return () => unsub();
  }, [currentUser?.uid, buildWelcomeMessage]);

  useEffect(() => {
    if (isOpen) {
      setMessages((prev) => {
        if (prev.length === 1 && prev[0]?.id?.startsWith('welcome-')) {
          return [buildWelcomeMessage()];
        }
        return prev;
      });
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [isOpen, buildWelcomeMessage]);

  useEffect(() => {
    if (isOpen) {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages.length, isOpen, chatLoading]);

  // Close panel automatically when clicking/tapping outside or pressing Escape
  useEffect(() => {
    if (!isOpen) return;

    const handleOutsideClick = (event: MouseEvent | TouchEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (panelRef.current?.contains(target)) return;
      if (launcherRef.current?.contains(target)) return;
      setIsOpen(false);
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('touchstart', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('touchstart', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const persistMessages = useCallback(
    async (nextMessages: ChatMessage[]) => {
      const nowIso = new Date().toISOString();
      const clock = getCurrentClockTime();
      setLastSyncTime(clock);
      const payload = {
        userId: currentUser?.uid || 'guest',
        userName: userNameLabel,
        messages: nextMessages.slice(-30),
        updatedAt: nowIso,
      };
      try {
        localStorage.setItem(userStorageKey, JSON.stringify(payload));
      } catch {
        // ignore storage quota errors
      }
      if (currentUser?.uid) {
        try {
          await setDoc(doc(db, 'ai_conversations', currentUser.uid), payload, { merge: true });
        } catch (err) {
          console.warn('Firestore floating AI save notice:', err);
        }
      }
    },
    [currentUser?.uid, userNameLabel, userStorageKey]
  );

  const handleSendMessage = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const textToSend = chatInput.trim();
    if (!textToSend || chatLoading) return;

    const nowTime = getCurrentClockTime();
    const userMsgId = `user-${Date.now()}`;
    const userMsg: ChatMessage = {
      id: userMsgId,
      role: 'user',
      text: textToSend,
      timestamp: nowTime,
      status: 'sent',
    };

    const updatedWithUser = [...messages, userMsg];
    setMessages(updatedWithUser);
    setChatInput('');
    setChatLoading(true);

    try {
      const res = await authFetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: textToSend,
          history: updatedWithUser.slice(-8).map((m) => ({
            role: m.role === 'user' ? 'user' : 'model',
            text: m.text,
          })),
          context: {
            userName: userNameLabel,
            loyaltyTier: userLoyaltyTier,
            balanceUSD,
            ordersCount: orders.length,
            isVIP: isUserVIP,
            favoritePlatform: orderInsights.favoritePlatform,
            recentOrdersSummary: orderInsights.recentServicesSummary,
            ordersDigest: orderInsights.ordersDigest,
            clientHour: new Date().getHours(),
            clientClockTime: nowTime,
            timeGreeting: getTimeBasedGreeting(),
          },
        }),
      });
      const data = await res.json();
      const replyTime = getCurrentClockTime();
      const assistantMsg: ChatMessage = {
        id: `ai-${Date.now()}`,
        role: 'assistant',
        text: stripAsterisks(
          data.reply || 'Réponse indisponible pour le moment. Réessayez.'
        ),
        timestamp: replyTime,
        actions: Array.isArray(data.actions) ? data.actions : undefined,
        sources: Array.isArray(data.sources)
          ? data.sources.filter((s: ChatSource) => isSafeWebUri(s?.uri))
          : undefined,
      };

      const readMessages = updatedWithUser.map((m) =>
        m.id === userMsgId ? { ...m, status: 'read' as const } : m
      );
      const finalMessages = [...readMessages, assistantMsg];
      setMessages(finalMessages);
      await persistMessages(finalMessages);
    } catch {
      const errorTime = getCurrentClockTime();
      const errorMsg: ChatMessage = {
        id: `err-${Date.now()}`,
        role: 'assistant',
        text: 'Erreur de connexion. Veuillez réessayer.',
        timestamp: errorTime,
      };
      const finalMessages = [...updatedWithUser, errorMsg];
      setMessages(finalMessages);
      await persistMessages(finalMessages);
    } finally {
      setChatLoading(false);
    }
  };

  const handleResetConversation = async () => {
    const fresh = [buildWelcomeMessage()];
    setMessages(fresh);
    await persistMessages(fresh);
  };

  const handleActionClick = (action: ChatAction) => {
    setIsOpen(false);
    if (action.serviceId && onSelectService) {
      onSelectService(action.serviceId);
    } else if (onNavigateTab) {
      onNavigateTab(action.tab);
    }
  };

  return (
    <>
      {/* Floating ThiBoost AI Assistant Panel */}
      {isOpen && (
        <div
          ref={panelRef}
          id="floating-ai-panel"
          className="fixed bottom-[7.5rem] lg:bottom-20 right-3 sm:right-5 z-50 w-[calc(100vw-1.5rem)] sm:w-[410px] max-h-[72dvh] sm:h-[550px] bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl flex flex-col overflow-hidden transition-all"
        >
          {/* Header */}
          <div className="px-4 py-3.5 border-b border-amber-500/25 bg-gradient-to-r from-slate-950 via-slate-900 to-slate-950 text-white flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="relative shrink-0">
                <div className="absolute -inset-0.5 rounded-xl bg-gradient-to-tr from-amber-400 via-yellow-500 to-amber-600 opacity-75 blur-[2px]" />
                <div className="w-9 h-9 relative rounded-xl overflow-hidden border border-amber-300/80 bg-slate-950 flex items-center justify-center shadow-md shadow-amber-500/20">
                  <MaleAIIcon className="w-full h-full" bare />
                </div>
              </div>
              <div className="min-w-0">
                <div className="text-sm font-black tracking-tight text-white truncate flex items-center gap-1">
                  <span>ThiBoost</span>
                  <span className="text-transparent bg-clip-text bg-gradient-to-r from-amber-300 via-amber-400 to-yellow-500">
                    AI
                  </span>
                </div>
                <div className="text-[11px] text-slate-400 truncate">
                  {currentUser ? `${userNameLabel} · Recherche App & Web` : 'Recherche App & Web'}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {onNavigateTab && (
                <button
                  type="button"
                  onClick={() => {
                    setIsOpen(false);
                    onNavigateTab('ai-optimizer');
                  }}
                  className="min-h-[36px] px-2.5 py-1.5 rounded-lg text-[11px] font-semibold text-amber-300 hover:bg-amber-500/15 border border-amber-500/25 transition flex items-center gap-1 cursor-pointer whitespace-nowrap"
                  title="Ouvrir le Studio IA complet"
                >
                  <span>Studio IA</span>
                  <ExternalLink className="w-3 h-3" />
                </button>
              )}

              <button
                type="button"
                onClick={handleResetConversation}
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-400 hover:bg-white/10 transition cursor-pointer"
                title="Réinitialiser la conversation"
                aria-label="Réinitialiser la conversation"
              >
                <Trash2 className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition cursor-pointer"
                title="Fermer"
                aria-label="Fermer l'assistant"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Messages List */}
          <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4 bg-slate-50/40 dark:bg-slate-950/30">
            {messages.map((msg) => {
              const isUser = msg.role === 'user';
              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[86%] rounded-2xl px-3.5 py-2.5 text-xs sm:text-[13px] leading-relaxed whitespace-pre-line ${
                      isUser
                        ? 'bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 font-medium rounded-br-md shadow-xs'
                        : 'bg-white dark:bg-slate-800/90 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700/80 rounded-bl-md shadow-2xs'
                    }`}
                  >
                    {stripAsterisks(msg.text)}
                  </div>

                  {/* In-app deep links returned by search */}
                  {!isUser && msg.actions && msg.actions.length > 0 && (
                    <div className="mt-1.5 flex flex-wrap gap-1.5 max-w-[88%]">
                      {msg.actions.map((act, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => handleActionClick(act)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-600/10 hover:bg-indigo-600 text-indigo-700 dark:text-indigo-300 hover:text-white border border-indigo-500/25 text-[11px] font-bold transition cursor-pointer"
                        >
                          <span>{act.label}</span>
                          <ArrowRight className="w-3 h-3" />
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Web Grounding Sources */}
                  {!isUser && msg.sources && msg.sources.length > 0 && (
                    <div className="mt-1.5 flex flex-wrap gap-1.5 max-w-[88%]">
                      {msg.sources
                        .map((src) => ({ ...src, safeUri: sanitizeSafeHttpUrl(src.uri) }))
                        .filter((src) => Boolean(src.safeUri))
                        .map((src, idx) => (
                          <a
                            key={idx}
                            href={src.safeUri}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-[10px] font-semibold text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-amber-400 border border-slate-200 dark:border-slate-700"
                          >
                            <Globe className="w-2.5 h-2.5 shrink-0" />
                            <span className="truncate max-w-[140px]">{src.title}</span>
                            <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                          </a>
                        ))}
                    </div>
                  )}

                  {/* Timestamp + Sent/Read Checkmark for User Messages */}
                  <div className="mt-1 px-1 flex items-center gap-1.5 text-[10px] text-slate-500 dark:text-slate-400 tabular-nums-data">
                    <Clock className="w-2.5 h-2.5 shrink-0" />
                    <span>{formatDisplayClockTime(msg.timestamp, lastSyncTime)}</span>
                    {isUser && (
                      <span
                        className="inline-flex items-center gap-0.5 font-semibold"
                        title={msg.status === 'read' ? 'Message lu et traité' : 'Message envoyé'}
                        aria-label={msg.status === 'read' ? 'Message lu' : 'Message envoyé'}
                      >
                        {msg.status === 'read' ? (
                          <CheckCheck className="w-3.5 h-3.5 text-emerald-500" />
                        ) : (
                          <Check className="w-3.5 h-3.5 text-emerald-500" />
                        )}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}

            {chatLoading && (
              <div className="flex flex-col items-start">
                <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl rounded-bl-md px-3.5 py-2.5 text-xs text-slate-500 dark:text-slate-300 flex items-center gap-2">
                  <RefreshCw className="w-3.5 h-3.5 animate-spin text-amber-500" />
                  <span>Recherche dans l’app et sur le web...</span>
                </div>
              </div>
            )}
            <div ref={bottomRef} />
          </div>

          {/* Input Bar */}
          <form
            onSubmit={handleSendMessage}
            className="p-3 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shrink-0"
          >
            <div className="flex items-center gap-2">
              <input
                id="floating-ai-input"
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="Recherchez dans l'app ou sur le web..."
                disabled={chatLoading}
                className="flex-1 min-w-0 min-h-[44px] bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 text-xs sm:text-sm px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
              <button
                id="floating-ai-send-btn"
                type="submit"
                disabled={!chatInput.trim() || chatLoading}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 disabled:opacity-40 text-slate-950 font-bold transition active:scale-95 cursor-pointer shrink-0 shadow-xs"
                title="Envoyer"
                aria-label="Envoyer la question"
              >
                <Send className="w-4 h-4" />
              </button>
            </div>
            <div className="mt-1.5 flex items-center justify-end gap-1 text-[10px] text-slate-400 dark:text-slate-500 tabular-nums-data">
              <Clock className="w-2.5 h-2.5" />
              <span>Dernière activité : {lastSyncTime}</span>
            </div>
          </form>
        </div>
      )}

      {/* Floating Launcher Button (Bottom-Right) */}
      <button
        ref={launcherRef}
        id="floating-ai-launcher-btn"
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className="fixed bottom-[84px] lg:bottom-5 right-3 sm:right-5 z-45 min-h-[44px] min-w-[44px] flex items-center gap-2 pl-2 pr-2 sm:pr-4 py-1.5 bg-slate-950 hover:bg-slate-900 text-white rounded-full shadow-xl shadow-slate-950/30 border border-amber-400/50 transition-all active:scale-95 cursor-pointer group"
        title="Poser une question à ThiBoost AI"
        aria-label="Ouvrir l'assistant ThiBoost AI"
      >
        {isOpen ? (
          <span className="w-8 h-8 rounded-full bg-slate-900 border border-amber-400/40 flex items-center justify-center text-amber-300 shrink-0">
            <X className="w-4 h-4" />
          </span>
        ) : (
          <span className="relative w-8 h-8 rounded-full overflow-hidden border border-amber-400/80 shadow-xs shadow-amber-500/30 shrink-0 bg-slate-950">
            <MaleAIIcon className="w-full h-full group-hover:scale-105 transition-transform" bare />
          </span>
        )}
        <span className="text-xs font-black tracking-tight hidden sm:inline whitespace-nowrap">
          <span>ThiBoost </span>
          <span className="text-amber-400">AI</span>
        </span>
      </button>
    </>
  );
};
