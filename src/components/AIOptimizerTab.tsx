import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  Sparkles,
  Zap,
  Copy,
  Check,
  CheckCheck,
  ExternalLink,
  Flame,
  Clock,
  Target,
  ArrowRight,
  Search,
  Send,
  RefreshCw,
  ChevronRight,
  AlertTriangle,
  CheckCircle2,
  Calendar,
  Video,
  Layers,
  FileText,
  BarChart3,
  Globe,
  Bookmark,
  SlidersHorizontal,
  MessageSquare,
  User,
  Trash2,
  TrendingUp,
  Activity,
  ShieldCheck,
} from 'lucide-react';
import { MaleAIIcon } from './MaleAIIcon';
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
} from 'recharts';
import {
  Platform,
  GrowthAIResult,
  Currency,
  ContentSuggestionItem,
  UserAccount,
  SMMOrder,
} from '../types';
import { PLATFORMS_META } from '../data/servicesData';
import { PlatformIcon } from './PlatformIcon';
import { formatCurrency } from '../lib/formatters';
import { VIPDiscountStatus } from '../lib/loyaltyDiscount';
import { db, doc, onSnapshot, setDoc } from '../firebase';
import { authFetch } from '../lib/authSession';
import { sanitizeSafeHttpUrl } from '../lib/urlSafety';

export interface AISearchResult {
  title: string;
  category: 'app' | 'social' | 'both';
  summary: string;
  keyPoints: string[];
  proTip?: string;
  suggestedActions?: { label: string; tab: string }[];
  relatedQueries?: string[];
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
  status?: 'sent' | 'read';
  actions?: { label: string; tab: string; serviceId?: number }[];
  sources?: { title: string; uri: string }[];
}

interface AIOptimizerTabProps {
  currency: Currency;
  onSelectService: (serviceId: number) => void;
  onNavigateTab?: (tabId: string) => void;
  currentUser?: UserAccount | null;
  balanceUSD?: number;
  orders?: SMMOrder[];
  vipStatus?: VIPDiscountStatus;
  onOpenAuth?: () => void;
}

const ACCOUNT_STAGES = [
  { id: 'debutant', label: 'Débutant (< 1 000 abonnés)', desc: 'Lancement de marque ou profil récent' },
  { id: 'croissance', label: 'En croissance (1K - 10K)', desc: 'Recherche de viralité et de régularité' },
  { id: 'etabli', label: 'Établi (10K - 50K)', desc: 'Conversion, monétisation et autorité' },
  { id: 'leader', label: 'Marque Leader (50K+)', desc: 'Scale, partenariats et communauté engagée' },
];

const MAIN_CHALLENGES = [
  { id: 'vues_bloquees', label: 'Vues bloquées sous 500 (Frein algorithmique)' },
  { id: 'manque_engagement', label: 'Peu de commentaires, likes et partages' },
  { id: 'retention_faible', label: 'Faible rétention (les gens zappent après 2s)' },
  { id: 'conversion_bio', label: 'Visiteurs nombreux mais peu de ventes / abonnés' },
  { id: 'lancement', label: 'Nouveau compte partant de zéro' },
];

export const AIOptimizerTab: React.FC<AIOptimizerTabProps> = ({
  currency,
  onSelectService,
  onNavigateTab,
  currentUser,
  balanceUSD = 0,
  orders = [],
  vipStatus,
  onOpenAuth,
}) => {
  // Mode selection: 'strategy' (Audit & Content Suggestions), 'chat' (Interactive AI Coach), 'search' (Search Assistant)
  const [activeMode, setActiveMode] = useState<'strategy' | 'chat' | 'search'>(() => {
    try {
      const saved = sessionStorage.getItem('thiboost_ai_active_mode');
      if (saved === 'strategy' || saved === 'chat' || saved === 'search') {
        return saved;
      }
    } catch {
      // ignore
    }
    return 'strategy';
  });

  // Strategy Subview: 'all' | 'audit' | 'content' | 'hooks'
  const [strategyView, setStrategyView] = useState<'all' | 'audit' | 'content' | 'hooks'>('all');

  // Scroll to top when switching internal sub-tabs so the user always starts at the beginning
  const handleModeSwitch = (newMode: 'strategy' | 'chat' | 'search') => {
    setActiveMode(newMode);
    try {
      sessionStorage.setItem('thiboost_ai_active_mode', newMode);
    } catch {
      // ignore
    }
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    if (document.documentElement) document.documentElement.scrollTop = 0;
  };

  const handleStrategyViewSwitch = (newView: 'all' | 'audit' | 'content' | 'hooks') => {
    setStrategyView(newView);
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  };

  // Detect favorite platform & recent link/handle from the user's orders
  const userOrderInsights = React.useMemo(() => {
    if (!orders || orders.length === 0) {
      return {
        favoritePlatform: 'tiktok' as Platform,
        detectedHandle: '',
        recentServicesSummary: 'Aucune commande récente',
      };
    }
    const counts: Record<string, number> = {};
    orders.forEach((o) => {
      counts[o.platform] = (counts[o.platform] || 0) + 1;
    });
    const topPlat = (Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0] || 'tiktok') as Platform;
    const latestLink = orders[0]?.link || '';
    const recentSummary = orders
      .slice(0, 3)
      .map((o) => `${o.quantity}x ${o.serviceName} (${o.platform})`)
      .join(', ');

    return {
      favoritePlatform: topPlat,
      detectedHandle: latestLink,
      recentServicesSummary: recentSummary,
    };
  }, [orders]);

  // Growth Generator / Account Analysis State (auto-adapted to user profile)
  const [platform, setPlatform] = useState<Platform>('tiktok');
  const [accountHandle, setAccountHandle] = useState('');
  const [niche, setNiche] = useState('');
  const [accountStage, setAccountStage] = useState('En croissance (1K - 10K)');
  const [mainChallenge, setMainChallenge] = useState('Vues bloquées sous 500 (Frein algorithmique)');
  const [targetGoal, setTargetGoal] = useState('');

  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<GrowthAIResult | null>(null);
  const [copiedIndex, setCopiedIndex] = useState<string | null>(null);
  const [selectedDayIndex, setSelectedDayIndex] = useState<number>(0);

  // Search Assistant State
  const [searchQuery, setSearchQuery] = useState('');
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchResult, setSearchResult] = useState<AISearchResult | null>(null);
  const [copiedSearch, setCopiedSearch] = useState(false);

  // Chat Assistant & Live Sync State
  const userStorageKey = currentUser?.uid ? `thiboost_ai_conv_${currentUser.uid}` : 'thiboost_ai_conv_guest';
  const userNameLabel = currentUser?.displayName || currentUser?.phoneNumber || currentUser?.email || 'Visiteur Invité';
  const userLoyaltyTier = currentUser?.loyaltyTier || 'Bronze';
  const isUserVIP = Boolean(
    vipStatus?.isEligibleForDiscount ||
    vipStatus?.isPrivilegedVIP ||
    currentUser?.isVIP ||
    currentUser?.vipGrantedByAdmin
  );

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

  const buildPersonalizedWelcome = React.useCallback((): ChatMessage => {
    const nowTime = new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
    const greeting = getTimeBasedGreeting();
    return {
      id: 'welcome-msg',
      role: 'assistant',
      text: currentUser ? `${greeting} ${userNameLabel}, posez votre question.` : `${greeting}, posez votre question.`,
      timestamp: nowTime,
    };
  }, [currentUser, userNameLabel]);

  const [chatMessages, setChatMessages] = useState<ChatMessage[]>(() => [buildPersonalizedWelcome()]);
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const [refreshingConv, setRefreshingConv] = useState(false);
  const [lastSyncTime, setLastSyncTime] = useState<string>(() =>
    new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
  );
  const chatBottomRef = useRef<HTMLDivElement>(null);
  const adaptedUserRef = useRef<string | null>(null);

  // Auto-adapt form parameters when user logs in or switches account
  useEffect(() => {
    const uidKey = currentUser?.uid || 'guest';
    if (adaptedUserRef.current !== uidKey) {
      adaptedUserRef.current = uidKey;

      if (currentUser) {
        if (userOrderInsights.favoritePlatform) {
          setPlatform(userOrderInsights.favoritePlatform);
        }
        if (userOrderInsights.detectedHandle) {
          setAccountHandle(userOrderInsights.detectedHandle);
        } else if (currentUser.displayName) {
          setAccountHandle(`@${currentUser.displayName.toLowerCase().replace(/\s+/g, '_')}`);
        }
        if (orders.length >= 10) {
          setAccountStage('Établi (10K - 50K)');
        } else if (orders.length >= 2) {
          setAccountStage('En croissance (1K - 10K)');
        }
      }

      // Load saved conversation from localStorage for this user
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
              setChatMessages([buildPersonalizedWelcome()]);
            } else {
            setChatMessages(
                parsed.messages.map((m: ChatMessage) => ({
                  ...m,
                  text: stripAsterisks(m.text),
                  status: m.role === 'user' ? m.status || 'read' : undefined,
                }))
              );
            }
          } else {
            setChatMessages([buildPersonalizedWelcome()]);
          }
          if (parsed.auditResult) setResult(parsed.auditResult);
          if (parsed.platform) setPlatform(parsed.platform);
          if (parsed.accountHandle) setAccountHandle(parsed.accountHandle);
          if (parsed.niche) setNiche(parsed.niche);
          return;
        }
      } catch {
        // ignore
      }
      setChatMessages([buildPersonalizedWelcome()]);
    }
  }, [currentUser, userStorageKey, userOrderInsights, orders.length, buildPersonalizedWelcome]);

  // Real-time Firestore listener to keep user's AI conversation updated across sessions/devices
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
              setChatMessages([buildPersonalizedWelcome()]);
            } else {
              setChatMessages(
                data.messages.map((m: ChatMessage) => ({
                  ...m,
                  text: stripAsterisks(m.text),
                  status: m.role === 'user' ? m.status || 'read' : undefined,
                }))
              );
            }
          }
          if (data.auditResult && !result) {
            setResult(data.auditResult);
          }
          if (data.updatedAt) {
            setLastSyncTime(
              new Date(data.updatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
            );
          }
        }
      },
      (err) => console.warn('AI conversation live sync note:', err)
    );
    return () => unsub();
  }, [currentUser?.uid]);

  // Helper to persist conversation to localStorage & Firestore
  const persistConversation = useCallback(
    async (messagesToSave: ChatMessage[], auditToSave?: GrowthAIResult | null) => {
      const nowIso = new Date().toISOString();
      setLastSyncTime(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
      const payload = {
        userId: currentUser?.uid || 'guest',
        userName: userNameLabel,
        platform,
        accountHandle,
        niche,
        messages: messagesToSave.slice(-30),
        auditResult: auditToSave !== undefined ? auditToSave : result,
        updatedAt: nowIso,
      };
      try {
        localStorage.setItem(userStorageKey, JSON.stringify(payload));
      } catch {
        // ignore
      }
      if (currentUser?.uid) {
        try {
          await setDoc(doc(db, 'ai_conversations', currentUser.uid), payload, { merge: true });
        } catch (e) {
          console.warn('Firestore AI conversation save notice:', e);
        }
      }
    },
    [currentUser?.uid, userNameLabel, platform, accountHandle, niche, result, userStorageKey]
  );

  // Actively refresh & adapt the conversation to the user's current real-time state
  const handleRefreshConversation = async () => {
    setRefreshingConv(true);
    const currentUserContext = {
      userName: userNameLabel,
      loyaltyTier: userLoyaltyTier,
      balanceUSD,
      ordersCount: orders.length,
      isVIP: isUserVIP,
      favoritePlatform: userOrderInsights.favoritePlatform,
      recentOrdersSummary: userOrderInsights.recentServicesSummary,
      platform,
      accountHandle,
      niche,
      accountStage,
      mainChallenge,
      targetGoal,
      auditScore: result?.audit?.score,
      clientHour: new Date().getHours(),
      clientClockTime: getCurrentClockTime(),
      timeGreeting: getTimeBasedGreeting(),
    };

    try {
      const refreshPrompt = `Actualise mon diagnostic et mes conseils en fonction de mon profil actuel (${userNameLabel}, Solde: ${formatCurrency(balanceUSD, currency)}, ${orders.length} commandes, Rang ${userLoyaltyTier}) pour mon compte ${accountHandle} sur ${platform.toUpperCase()} (${niche}). Donne-moi les 3 prochaines actions prioritaires.`;
      const res = await authFetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: refreshPrompt,
          history: chatMessages.slice(-6).map((m) => ({
            role: m.role === 'user' ? 'user' : 'model',
            text: m.text,
          })),
          context: currentUserContext,
        }),
      });
      const data = await res.json();
      const clockNow = getCurrentClockTime();
      const updatedMsg: ChatMessage = {
        id: `refresh-${Date.now()}`,
        role: 'assistant',
        text: stripAsterisks(
          data.reply || `Profil actualisé (${clockNow}). Posez votre question.`
        ),
        timestamp: clockNow,
      };
      const nextMessages = [buildPersonalizedWelcome(), ...chatMessages.slice(1), updatedMsg];
      setChatMessages(nextMessages);
      await persistConversation(nextMessages);
    } catch (e) {
      const clockNow = getCurrentClockTime();
      const fallbackRefresh: ChatMessage = {
        id: `refresh-${Date.now()}`,
        role: 'assistant',
        text: 'Profil actualisé. Posez votre question.',
        timestamp: clockNow,
      };
      const nextMessages = [buildPersonalizedWelcome(), ...chatMessages.slice(1), fallbackRefresh];
      setChatMessages(nextMessages);
      await persistConversation(nextMessages);
    } finally {
      setRefreshingConv(false);
    }
  };

  useEffect(() => {
    if (activeMode === 'chat' && chatMessages.length > 1) {
      chatBottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [chatMessages.length, activeMode]);

  // Execute Search
  const handleSearch = async (queryToRun?: string) => {
    const q = (queryToRun !== undefined ? queryToRun : searchQuery).trim();
    if (!q) return;

    if (queryToRun !== undefined) {
      setSearchQuery(queryToRun);
    }

    setSearchLoading(true);

    try {
      const res = await authFetch('/api/ai/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: q,
          userProfile: {
            displayName: userNameLabel,
            loyaltyTier: userLoyaltyTier,
            balanceUSD,
            ordersCount: orders.length,
            isVIP: isUserVIP,
          },
        }),
      });

      const data = await res.json();
      if (data.success && data.data) {
        setSearchResult(data.data);
      }
    } catch (err) {
      console.error('Search error:', err);
    } finally {
      setSearchLoading(false);
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    handleSearch();
  };

  const handleCopySearchResult = () => {
    if (!searchResult) return;
    const text = `${searchResult.title}\n\n${searchResult.summary}\n\nPoints Clés:\n${searchResult.keyPoints.map((k) => `• ${k}`).join('\n')}${
      searchResult.proTip ? `\n\nAstuce Pro: ${searchResult.proTip}` : ''
    }`;
    navigator.clipboard.writeText(text);
    setCopiedSearch(true);
    setTimeout(() => setCopiedSearch(false), 2000);
  };

  // Execute Account Audit & Viral Strategy Generator
  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      const res = await authFetch('/api/ai/growth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          platform,
          niche,
          targetGoal,
          accountHandle,
          accountStage,
          mainChallenge,
          userProfile: {
            displayName: userNameLabel,
            loyaltyTier: userLoyaltyTier,
            balanceUSD,
            ordersCount: orders.length,
            isVIP: isUserVIP,
            favoritePlatform: userOrderInsights.favoritePlatform,
          },
        }),
      });

      const data = await res.json();
      if (data.success && data.data) {
        const receivedData = data.data;
        if (Array.isArray(receivedData.hashtags)) {
          const cleanTags = receivedData.hashtags
            .map((h: string) => (h.startsWith('#') ? h : `#${h}`))
            .filter((h: string) => !h.toLowerCase().includes('amarboost'));
          const setTags = new Set<string>();
          setTags.add('#thiboost');
          setTags.add('#thiboostnp');
          cleanTags.forEach((t: string) => {
            if (t !== '#thiboost' && t !== '#thiboostnp') {
              setTags.add(t);
            }
          });
          receivedData.hashtags = Array.from(setTags);
        }
        setResult(receivedData);
        setSelectedDayIndex(0);

        const syncMsg: ChatMessage = {
          id: `audit-sync-${Date.now()}`,
          role: 'assistant',
          text: `🎯 Audit mis à jour pour ${userNameLabel} — Compte ${accountHandle || userNameLabel} (${platform.toUpperCase()}) avec un score algorithmique de ${receivedData.audit?.score || 82}/100.\n\nVos 5 scripts de la semaine et vos recommandations adaptées à votre solde (${formatCurrency(balanceUSD, currency)}) sont prêts !`,
          timestamp: getCurrentClockTime(),
        };
        const updatedChat = [...chatMessages, syncMsg];
        setChatMessages(updatedChat);
        await persistConversation(updatedChat, receivedData);
      }
    } catch (err) {
      console.error('Growth generate error:', err);
    } finally {
      setLoading(false);
    }
  };

  // Execute Chat Send
  const handleSendChat = async (promptToSend?: string) => {
    const textToSend = (promptToSend || chatInput).trim();
    if (!textToSend || chatLoading) return;

    const userMsgId = `usr-${Date.now()}`;
    const userMessage: ChatMessage = {
      id: userMsgId,
      role: 'user',
      text: textToSend,
      timestamp: getCurrentClockTime(),
      status: 'sent',
    };

    const nextMessagesWithUser = [...chatMessages, userMessage];
    setChatMessages(nextMessagesWithUser);
    setChatInput('');
    setChatLoading(true);

    try {
      const history = chatMessages.map((m) => ({
        role: m.role === 'user' ? 'user' : 'model',
        text: m.text,
      }));

      const ordersDigest = orders.slice(0, 15).map((o) => ({
        id: o.id,
        serviceName: o.serviceName,
        platform: o.platform,
        quantity: o.quantity,
        priceUSD: o.chargeUSD,
        status: o.status,
        createdAt: o.createdAt,
      }));

      const res = await authFetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: textToSend,
          history,
          context: {
            userName: userNameLabel,
            loyaltyTier: userLoyaltyTier,
            balanceUSD,
            ordersCount: orders.length,
            isVIP: isUserVIP,
            recentOrdersSummary: userOrderInsights.recentServicesSummary,
            ordersDigest,
            platform,
            accountHandle,
            niche,
            accountStage,
            mainChallenge,
            targetGoal,
            auditScore: result?.audit?.score,
            clientHour: new Date().getHours(),
            clientClockTime: getCurrentClockTime(),
            timeGreeting: getTimeBasedGreeting(),
          },
        }),
      });

      const data = await res.json();
      const replyText = stripAsterisks(
        data.reply || 'Réponse indisponible pour le moment. Veuillez réessayer.'
      );

      const safeSources = Array.isArray(data.sources)
        ? data.sources.filter(
            (s: any) =>
              typeof s?.uri === 'string' &&
              (s.uri.startsWith('https://') || s.uri.startsWith('http://'))
          )
        : undefined;

      const aiMessage: ChatMessage = {
        id: `ai-${Date.now()}`,
        role: 'assistant',
        text: replyText,
        timestamp: getCurrentClockTime(),
        actions: Array.isArray(data.actions) ? data.actions : undefined,
        sources: safeSources,
      };

      const readMessages = nextMessagesWithUser.map((m) =>
        m.id === userMsgId ? { ...m, status: 'read' as const } : m
      );
      const finalMessages = [...readMessages, aiMessage];
      setChatMessages(finalMessages);
      await persistConversation(finalMessages);
    } catch (err) {
      console.error('Chat error:', err);
      const errMessage: ChatMessage = {
        id: `ai-err-${Date.now()}`,
        role: 'assistant',
        text: 'Erreur de connexion. Veuillez réessayer.',
        timestamp: getCurrentClockTime(),
      };
      const finalMessages = [...nextMessagesWithUser, errMessage];
      setChatMessages(finalMessages);
      await persistConversation(finalMessages);
    } finally {
      setChatLoading(false);
    }
  };

  const copyText = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedIndex(id);
    setTimeout(() => setCopiedIndex(null), 2000);
  };

  const handleCopyFullPost = (item: ContentSuggestionItem) => {
    const fullText = `📱 [PLAN DE CONTENU THIBOOST IA]\nJour: ${item.day}\nFormat: ${item.format}\nSujet: ${item.title}\n\n⚡ ACCROCHE (3 PREMIÈRES SECONDES) :\n"${item.hook}"\n\n🎬 DÉROULÉ DU SCRIPT :\n${item.scriptOutline}\n\n📝 LÉGENDE À COLLER :\n${item.caption}\n\n🎯 CALL TO ACTION :\n${item.cta}\n\n#thiboost #thiboostnp`;
    copyText(fullText, `full-${item.id}`);
  };

  // Recharts Data for Dynamic Gauge & Projections
  const currentScore = result?.audit?.score || 82;
  const gaugeChartData = [
    { name: 'Score', value: currentScore, fill: currentScore >= 80 ? '#10b981' : currentScore >= 65 ? '#6366f1' : '#f59e0b' },
    { name: 'Reste', value: 100 - currentScore, fill: 'rgba(148, 163, 184, 0.15)' },
  ];

  const viralMetrics = [
    { label: 'Rétention 3s & Hook', value: 88, color: 'from-indigo-500 to-indigo-600', text: 'Excellent' },
    { label: 'Vélocité & Partages DM', value: 78, color: 'from-purple-500 to-pink-500', text: 'Fort Potentiel' },
    { label: 'Indice de Confiance Profil', value: 84, color: 'from-emerald-500 to-teal-500', text: 'Optimisé' },
    { label: 'Impulsion & Démarrage', value: 72, color: 'from-amber-500 to-orange-500', text: 'À accélérer' },
  ];

  const reachProjectionData = [
    { jour: 'J1', naturel: 420, avecBoost: 3200 },
    { jour: 'J2', naturel: 550, avecBoost: 5800 },
    { jour: 'J3', naturel: 610, avecBoost: 8900 },
    { jour: 'J4', naturel: 740, avecBoost: 14200 },
    { jour: 'J5', naturel: 890, avecBoost: 23500 },
  ];

  return (
    <div id="ai-optimizer-container" className="space-y-6">
      {/* Top Banner & Header with Glassmorphism */}
      <div className="relative overflow-hidden rounded-3xl bg-white/70 dark:bg-slate-900/70 backdrop-blur-xl border border-white/60 dark:border-slate-800/80 p-5 sm:p-7 shadow-[0_8px_32px_rgba(0,0,0,0.05)] dark:shadow-[0_8px_32px_rgba(0,0,0,0.3)]">
        <div className="absolute -top-24 -right-24 w-72 h-72 bg-gradient-to-br from-indigo-500/20 via-purple-500/20 to-pink-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-24 -left-24 w-72 h-72 bg-gradient-to-tr from-teal-500/15 to-indigo-500/10 rounded-full blur-3xl pointer-events-none" />

        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="px-3 py-1 rounded-full bg-gradient-to-r from-amber-500/15 via-yellow-500/10 to-slate-900/10 text-amber-700 dark:text-amber-300 border border-amber-400/40 font-extrabold text-[11px] shadow-xs flex items-center gap-1.5">
                <MaleAIIcon className="w-4 h-4" />
                <span>ThiBoost IA • Social Intelligence 2026</span>
              </span>
              <span className="text-xs text-slate-500 dark:text-slate-400 font-semibold flex items-center gap-1">
                <Zap className="w-3.5 h-3.5 text-amber-500" />
                <span>Audit de Compte, Calendrier Viral & Coach Dédié</span>
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-slate-100 mt-2 tracking-tight flex items-center gap-2.5">
              <span>Centre Stratégique ThiBoost IA</span>
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-1 max-w-2xl leading-relaxed">
              Propulsez votre présence sur TikTok, Instagram, YouTube et Facebook avec l'audit algorithmique, des plans éditoriaux clés en main et l'assistant interactif.
            </p>
          </div>

          {/* Primary View Switcher with Glassmorphism */}
          <div className="flex items-center bg-slate-200/60 dark:bg-slate-800/70 p-1.5 rounded-2xl border border-white/50 dark:border-slate-700/60 backdrop-blur-md w-full sm:w-auto shrink-0 shadow-inner">
            <button
              type="button"
              onClick={() => handleModeSwitch('strategy')}
              className={`flex-1 sm:flex-none flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
                activeMode === 'strategy'
                  ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-md scale-102'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <BarChart3 className="w-4 h-4" />
              <span>Diagnostic & Calendrier</span>
            </button>
            <button
              type="button"
              onClick={() => handleModeSwitch('chat')}
              className={`flex-1 sm:flex-none flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-black transition-all cursor-pointer relative ${
                activeMode === 'chat'
                  ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-md scale-102'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <MessageSquare className="w-4 h-4 text-purple-500" />
              <span>Coach ThiBoost IA</span>
            </button>
            <button
              type="button"
              onClick={() => handleModeSwitch('search')}
              className={`flex-1 sm:flex-none flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
                activeMode === 'search'
                  ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-md scale-102'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <Search className="w-4 h-4" />
              <span>Recherche & FAQ</span>
            </button>
          </div>
        </div>

        {/* User-Adaptive AI Context & Live Conversation Refresh Bar */}
        <div className="relative z-10 mt-5 pt-4 border-t border-slate-200/60 dark:border-slate-800/80 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 flex-wrap">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-indigo-600 to-purple-600 text-white flex items-center justify-center font-black text-xs shadow-xs shrink-0">
              {currentUser ? userNameLabel.charAt(0).toUpperCase() : <User className="w-4 h-4" />}
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-black text-slate-900 dark:text-slate-100">
                  IA Adaptée à : {userNameLabel}
                </span>
                <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-500/20">
                  Rang {userLoyaltyTier} {isUserVIP ? '• VIP -15%' : ''}
                </span>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20">
                  Solde : {formatCurrency(balanceUSD, currency)}
                </span>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/20">
                  {orders.length} commande(s)
                </span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                {currentUser
                  ? `Synchronisation temps réel active (Dernière actualisation : ${lastSyncTime}) • L'IA ajuste ses stratégies selon vos commandes et votre budget.`
                  : `Mode visiteur actif • Inscrivez-vous pour sauvegarder et synchroniser vos conversations IA sur tous vos appareils.`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto justify-end shrink-0">
            {!currentUser && onOpenAuth && (
              <button
                type="button"
                onClick={onOpenAuth}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-indigo-600 hover:bg-black dark:hover:bg-indigo-500 text-white text-xs font-bold transition cursor-pointer shadow-xs"
              >
                <User className="w-3.5 h-3.5" />
                <span>S'inscrire pour synchroniser</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleRefreshConversation}
              disabled={refreshingConv}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-50 dark:bg-indigo-950/70 hover:bg-indigo-100 dark:hover:bg-indigo-900 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 text-xs font-extrabold transition cursor-pointer shadow-2xs disabled:opacity-50"
              title="Actualiser la conversation et adapter l'IA à vos dernières données"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshingConv ? 'animate-spin' : ''}`} />
              <span>{refreshingConv ? 'Actualisation...' : 'Actualiser la conversation'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* SECTION 1: STRATÉGIE SOCIAL MEDIA & AUDIT DE COMPTE */}
      {activeMode === 'strategy' && (
        <div className="space-y-6">
          {/* Account Configuration Glass Card */}
          <div className="relative overflow-hidden rounded-3xl bg-white/75 dark:bg-slate-900/75 backdrop-blur-xl border border-white/60 dark:border-slate-800/80 p-5 sm:p-7 shadow-[0_8px_32px_rgba(0,0,0,0.05)] dark:shadow-[0_8px_32px_rgba(0,0,0,0.3)] space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200/50 dark:border-slate-800/60 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center border border-indigo-500/20 backdrop-blur-xs">
                  <SlidersHorizontal className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-sm sm:text-base font-black text-slate-900 dark:text-slate-100">
                    Paramètres de l'Audit & Diagnostic du Compte
                  </h2>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Renseignez vos identifiants pour calculer le score algorithmique et générer vos contenus de la semaine
                  </p>
                </div>
              </div>
              <span className="text-[11px] font-extrabold text-indigo-600 dark:text-indigo-400 bg-indigo-500/10 px-3 py-1 rounded-xl border border-indigo-500/20 self-start sm:self-auto backdrop-blur-xs">
                Moteur Algorithmique 2026
              </span>
            </div>

            <form onSubmit={handleGenerate} className="space-y-5">
              {/* Row 1: Platform & Handle */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Target Platform */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                    Plateforme Sociale à Débloquer
                  </label>
                  <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                    {(Object.keys(PLATFORMS_META) as Platform[]).map((p) => {
                      const isSelected = platform === p;
                      return (
                        <button
                          key={p}
                          type="button"
                          onClick={() => setPlatform(p)}
                          className={`py-2 px-2 rounded-xl text-xs font-bold transition-all flex flex-col items-center justify-center gap-1.5 border cursor-pointer group ${
                            isSelected
                              ? 'bg-gradient-to-b from-indigo-500/20 to-purple-500/20 text-indigo-700 dark:text-indigo-300 border-indigo-500/50 shadow-xs scale-102'
                              : 'bg-white/40 dark:bg-slate-800/40 text-slate-600 dark:text-slate-400 border-slate-200/60 dark:border-slate-700/60 hover:border-slate-300'
                          }`}
                        >
                          <PlatformIcon platform={p} className="w-5 h-5 rounded-md shadow-2xs shrink-0 transition group-hover:scale-110" />
                          <span className="capitalize text-[11px] font-bold">{PLATFORMS_META[p].name.split(' ')[0]}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Handle / Link */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                    Nom d'utilisateur ou Lien de la Page
                  </label>
                  <div className="relative">
                    <Globe className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={accountHandle}
                      onChange={(e) => setAccountHandle(e.target.value)}
                      placeholder="Nom d'utilisateur ou lien de la page"
                      className="w-full bg-white/60 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 text-slate-900 dark:text-slate-100 text-sm rounded-xl pl-10 pr-3.5 py-2.5 focus:ring-2 focus:ring-indigo-500 focus:outline-none placeholder-slate-400 shadow-inner font-mono font-medium"
                    />
                  </div>
                </div>
              </div>

              {/* Row 2: Niche */}
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                  Thématique & Niche d'Activité
                </label>
                <input
                  type="text"
                  value={niche}
                  onChange={(e) => setNiche(e.target.value)}
                  placeholder="Votre thématique ou niche d'activité"
                  className="w-full bg-white/60 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 text-slate-900 dark:text-slate-100 text-sm rounded-xl px-3.5 py-2.5 focus:ring-2 focus:ring-indigo-500 focus:outline-none placeholder-slate-400 shadow-inner"
                />
              </div>

              {/* Row 3: Account Stage & Main Challenge */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Stage */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                    Stade Actuel de la Page
                  </label>
                  <select
                    value={accountStage}
                    onChange={(e) => setAccountStage(e.target.value)}
                    className="w-full bg-white/70 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/80 text-slate-900 dark:text-slate-100 text-xs sm:text-sm rounded-xl px-3.5 py-2.5 focus:ring-2 focus:ring-indigo-500 focus:outline-none shadow-inner"
                  >
                    {ACCOUNT_STAGES.map((st) => (
                      <option key={st.id} value={st.label}>
                        {st.label} — {st.desc}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Challenge */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                    Défi ou Frein Majeur à Débloquer
                  </label>
                  <select
                    value={mainChallenge}
                    onChange={(e) => setMainChallenge(e.target.value)}
                    className="w-full bg-white/70 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/80 text-slate-900 dark:text-slate-100 text-xs sm:text-sm rounded-xl px-3.5 py-2.5 focus:ring-2 focus:ring-indigo-500 focus:outline-none shadow-inner"
                  >
                    {MAIN_CHALLENGES.map((mc) => (
                      <option key={mc.id} value={mc.label}>
                        {mc.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Row 4: Goal & Submit Button */}
              <div className="pt-2 flex flex-col sm:flex-row items-center justify-between gap-3">
                <div className="w-full sm:w-2/3">
                  <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1">
                    Objectif Prioritaire
                  </label>
                  <input
                    type="text"
                    value={targetGoal}
                    onChange={(e) => setTargetGoal(e.target.value)}
                    placeholder="Votre objectif prioritaire"
                    className="w-full bg-white/60 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 text-slate-900 dark:text-slate-100 text-xs rounded-xl px-3 py-2 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                  />
                </div>

                <button
                  id="thiboost-ai-analyze-btn"
                  type="submit"
                  disabled={loading}
                  className="w-full sm:w-auto bg-gradient-to-r from-indigo-600 via-indigo-700 to-purple-600 hover:from-indigo-700 hover:to-purple-700 active:scale-98 text-white font-black text-xs sm:text-sm px-7 py-3 rounded-xl shadow-lg transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 shrink-0"
                >
                  {loading ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>Analyse en cours...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4" />
                      <span>Analyser le Compte & Générer les Contenus</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>

          {/* DYNAMIC PERFORMANCE GAUGE & AUDIT RESULTS */}
          {result && (
            <div className="space-y-6 animate-in fade-in duration-300">
              {/* Navigation View Sub-tabs */}
              <div className="flex items-center justify-between flex-wrap gap-3 bg-white/70 dark:bg-slate-900/70 backdrop-blur-xl p-3 rounded-2xl border border-white/60 dark:border-slate-800/80 shadow-[0_8px_32px_rgba(0,0,0,0.04)]">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <button
                    type="button"
                    onClick={() => handleStrategyViewSwitch('all')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                      strategyView === 'all'
                        ? 'bg-indigo-600 text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100/50 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    Vue Complète
                  </button>
                  <button
                    type="button"
                    onClick={() => handleStrategyViewSwitch('audit')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer flex items-center gap-1 ${
                      strategyView === 'audit'
                        ? 'bg-indigo-600 text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100/50 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    <BarChart3 className="w-3.5 h-3.5" />
                    <span>Jauge & Diagnostic</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleStrategyViewSwitch('content')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer flex items-center gap-1 ${
                      strategyView === 'content'
                        ? 'bg-indigo-600 text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100/50 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    <Calendar className="w-3.5 h-3.5" />
                    <span>Plan de Contenus ({result.contentPlan?.length || 5})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleStrategyViewSwitch('hooks')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer flex items-center gap-1 ${
                      strategyView === 'hooks'
                        ? 'bg-indigo-600 text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100/50 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    <Flame className="w-3.5 h-3.5 text-orange-500" />
                    <span>Accroches & Légendes</span>
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleModeSwitch('chat')}
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-600 dark:text-indigo-400 bg-indigo-500/10 hover:bg-indigo-500/20 px-3 py-1.5 rounded-xl border border-indigo-500/20 transition cursor-pointer"
                  >
                    <MessageSquare className="w-3.5 h-3.5 text-purple-500" />
                    <span>Poser une question au Coach IA</span>
                  </button>
                </div>
              </div>

              {/* GLASSMORPHISM HERO AUDIT & RECHARTS GAUGE */}
              {(strategyView === 'all' || strategyView === 'audit') && (
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                  {/* Gauge Card with Recharts Semi-Donut */}
                  <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-indigo-900/90 via-slate-900/90 to-slate-950/90 backdrop-blur-xl border border-indigo-500/30 p-6 text-white shadow-xl flex flex-col justify-between">
                    <div className="absolute top-0 right-0 w-48 h-48 bg-indigo-500/10 rounded-full blur-2xl pointer-events-none" />

                    <div>
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-md bg-indigo-500/30 border border-indigo-400/30 text-indigo-200">
                          Jauge Algorithmique
                        </span>
                        <span className="text-xs text-emerald-400 font-extrabold flex items-center gap-1">
                          <Activity className="w-3.5 h-3.5" />
                          <span>Temps Réel</span>
                        </span>
                      </div>

                      <div className="mt-4 flex flex-col items-center justify-center">
                        <div className="w-[180px] h-[110px] relative flex items-center justify-center">
                          <ResponsiveContainer width={180} height={110}>
                            <PieChart>
                              <Pie
                                data={gaugeChartData}
                                cx={90}
                                cy={95}
                                startAngle={180}
                                endAngle={0}
                                innerRadius={62}
                                outerRadius={85}
                                paddingAngle={0}
                                dataKey="value"
                                stroke="none"
                              >
                                {gaugeChartData.map((entry, index) => (
                                  <Cell key={`cell-${index}`} fill={entry.fill} />
                                ))}
                              </Pie>
                            </PieChart>
                          </ResponsiveContainer>
                          <div className="absolute top-12 left-0 right-0 text-center pointer-events-none">
                            <span className="text-3xl font-black tracking-tight text-white">
                              {currentScore}
                            </span>
                            <span className="text-sm font-bold text-slate-400">/100</span>
                          </div>
                        </div>

                        <div className="text-center mt-1">
                          <div className="text-sm font-black text-transparent bg-clip-text bg-gradient-to-r from-emerald-400 to-teal-300">
                            {result.audit?.grade || 'B+ • Fort Potentiel'}
                          </div>
                          <p className="text-[11px] text-slate-300 mt-1 max-w-[220px]">
                            {result.audit?.statusSummary?.slice(0, 95)}...
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 pt-4 border-t border-white/10 flex items-center justify-between text-xs text-slate-300">
                      <span>Cible : <strong className="text-white">{accountHandle || userNameLabel}</strong></span>
                      <span className="capitalize">{platform}</span>
                    </div>
                  </div>

                  {/* Multi-Metric Breakdown Glass Card */}
                  <div className="relative overflow-hidden rounded-3xl bg-white/75 dark:bg-slate-900/75 backdrop-blur-xl border border-white/60 dark:border-slate-800/80 p-6 shadow-md flex flex-col justify-between space-y-4">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <BarChart3 className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                        <h3 className="text-xs font-black text-slate-900 dark:text-slate-100 uppercase tracking-wider">
                          Détail des 4 Dimensions Clés
                        </h3>
                      </div>
                      <span className="text-[10px] font-bold text-slate-400">Scores d'indice</span>
                    </div>

                    <div className="space-y-3.5">
                      {viralMetrics.map((m, idx) => (
                        <div key={idx} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-semibold text-slate-700 dark:text-slate-300">{m.label}</span>
                            <span className="font-mono font-bold text-slate-900 dark:text-slate-100">
                              {m.value}% <span className="text-[10px] text-slate-400 font-normal">({m.text})</span>
                            </span>
                          </div>
                          <div className="w-full bg-slate-200/60 dark:bg-slate-800/80 h-2 rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full bg-gradient-to-r ${m.color} transition-all duration-500`}
                              style={{ width: `${m.value}%` }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>

                    <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed border-t border-slate-100 dark:border-slate-800 pt-3">
                      💡 Le score d'impulsion peut être instantanément maximisé en déclenchant un premier paquet de signaux sociaux ThiBoost dès les 15 premières minutes.
                    </p>
                  </div>

                  {/* Recharts Area Chart Projection: Natural vs Boost */}
                  <div className="relative overflow-hidden rounded-3xl bg-white/75 dark:bg-slate-900/75 backdrop-blur-xl border border-white/60 dark:border-slate-800/80 p-6 shadow-md flex flex-col justify-between space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <TrendingUp className="w-4 h-4 text-emerald-500" />
                        <h3 className="text-xs font-black text-slate-900 dark:text-slate-100 uppercase tracking-wider">
                          Simulation de Portée (5 Jours)
                        </h3>
                      </div>
                      <div className="flex items-center gap-3 text-[10px] font-bold">
                        <span className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
                          <span className="w-3 h-0.5 bg-slate-400 dark:bg-slate-500 rounded-xs" /> Naturel
                        </span>
                        <span className="flex items-center gap-1.5 text-indigo-600 dark:text-indigo-400">
                          <span className="w-3 h-0.5 bg-indigo-500 rounded-xs" /> Avec ThiBoost
                        </span>
                      </div>
                    </div>

                    <div className="w-full h-36">
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={reachProjectionData} margin={{ top: 10, right: 10, left: -25, bottom: 0 }}>
                          <defs>
                            <linearGradient id="colorBoost" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="5%" stopColor="#6366f1" stopOpacity={0.4} />
                              <stop offset="95%" stopColor="#6366f1" stopOpacity={0.0} />
                            </linearGradient>
                          </defs>
                          <XAxis dataKey="jour" stroke="#94a3b8" fontSize={10} tickLine={false} />
                          <YAxis stroke="#94a3b8" fontSize={10} tickLine={false} />
                          <Tooltip
                            contentStyle={{
                              backgroundColor: 'rgba(15, 23, 42, 0.9)',
                              borderRadius: '12px',
                              border: '1px solid rgba(255, 255, 255, 0.1)',
                              fontSize: '11px',
                              color: '#fff',
                            }}
                          />
                          <Area type="monotone" dataKey="naturel" stroke="#94a3b8" fillOpacity={0} strokeWidth={1.5} />
                          <Area type="monotone" dataKey="avecBoost" stroke="#6366f1" fillOpacity={1} fill="url(#colorBoost)" strokeWidth={2.5} />
                        </AreaChart>
                      </ResponsiveContainer>
                    </div>

                    <div className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 flex items-center justify-between">
                      <span>Multiplicateur d'impact estimé :</span>
                      <strong className="text-sm font-black">+480% d'impressions</strong>
                    </div>
                  </div>
                </div>
              )}

              {/* AUDIT DETAILS: STRENGTHS, WEAKNESSES, BIO OPTIMIZATION (GLASS CARDS) */}
              {(strategyView === 'all' || strategyView === 'audit') && result.audit && (
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                  {/* Strengths Card */}
                  <div className="rounded-3xl bg-white/75 dark:bg-slate-900/75 backdrop-blur-xl border border-white/60 dark:border-slate-800/80 p-5 shadow-sm space-y-3">
                    <div className="flex items-center gap-2">
                      <div className="w-7 h-7 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center border border-emerald-500/20">
                        <CheckCircle2 className="w-4 h-4" />
                      </div>
                      <h3 className="text-xs sm:text-sm font-black text-slate-900 dark:text-slate-100 uppercase tracking-wider">
                        Forces & Atouts du Compte
                      </h3>
                    </div>
                    <div className="space-y-2 pt-1">
                      {result.audit.strengths.map((st, idx) => (
                        <div
                          key={idx}
                          className="p-2.5 rounded-xl bg-slate-100/50 dark:bg-slate-800/40 border border-slate-200/60 dark:border-slate-700/60 text-xs text-slate-700 dark:text-slate-300 flex items-start gap-2"
                        >
                          <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                          <span className="font-medium leading-snug">{st}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Weaknesses Card */}
                  <div className="rounded-3xl bg-white/75 dark:bg-slate-900/75 backdrop-blur-xl border border-white/60 dark:border-slate-800/80 p-5 shadow-sm space-y-3">
                    <div className="flex items-center gap-2">
                      <div className="w-7 h-7 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center border border-amber-500/20">
                        <AlertTriangle className="w-4 h-4" />
                      </div>
                      <h3 className="text-xs sm:text-sm font-black text-slate-900 dark:text-slate-100 uppercase tracking-wider">
                        Freins & Blocages à Corriger
                      </h3>
                    </div>
                    <div className="space-y-2 pt-1">
                      {result.audit.weaknesses.map((wk, idx) => (
                        <div
                          key={idx}
                          className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-xs text-amber-950 dark:text-amber-200 flex items-start gap-2"
                        >
                          <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
                          <span className="font-medium leading-snug">{wk}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Bio Refonte Card */}
                  <div className="rounded-3xl bg-white/75 dark:bg-slate-900/75 backdrop-blur-xl border border-white/60 dark:border-slate-800/80 p-5 shadow-sm space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <div className="w-7 h-7 rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center border border-indigo-500/20">
                          <Bookmark className="w-4 h-4" />
                        </div>
                        <h3 className="text-xs sm:text-sm font-black text-slate-900 dark:text-slate-100 uppercase tracking-wider">
                          Refonte de la Bio de Page
                        </h3>
                      </div>
                      <button
                        type="button"
                        onClick={() => copyText(result.audit!.recommendedBio, 'rec-bio')}
                        className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1 cursor-pointer"
                      >
                        {copiedIndex === 'rec-bio' ? (
                          <>
                            <Check className="w-3 h-3 text-emerald-500" />
                            <span>Copiée !</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" />
                            <span>Copier</span>
                          </>
                        )}
                      </button>
                    </div>

                    <div className="p-3 bg-white/50 dark:bg-slate-800/60 rounded-xl border border-slate-200/80 dark:border-slate-700/80 text-xs font-mono text-slate-800 dark:text-slate-200 whitespace-pre-line leading-relaxed shadow-inner">
                      {result.audit.recommendedBio}
                    </div>

                    <div className="text-[11px] text-slate-500 dark:text-slate-400 bg-indigo-500/5 p-2.5 rounded-lg border border-indigo-500/15 leading-snug">
                      <strong className="text-indigo-900 dark:text-indigo-300">Lien en bio : </strong>
                      {result.audit.linkInBioTip}
                    </div>
                  </div>
                </div>
              )}

              {/* READY-TO-POST CONTENT SUGGESTIONS (EDITORIAL CALENDAR) */}
              {(strategyView === 'all' || strategyView === 'content') && result.contentPlan && result.contentPlan.length > 0 && (
                <div className="rounded-3xl bg-white/75 dark:bg-slate-900/75 backdrop-blur-xl border border-white/60 dark:border-slate-800/80 p-5 sm:p-7 shadow-sm space-y-5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200/60 dark:border-slate-800/60 pb-3">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-pink-500 to-rose-500 text-white flex items-center justify-center font-bold shadow-xs">
                        <Calendar className="w-4 h-4" />
                      </div>
                      <div>
                        <h3 className="text-sm sm:text-base font-black text-slate-900 dark:text-slate-100">
                          Plan de Contenus Clés en Main (Semaine)
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Des concepts complets avec hooks, scripts détaillés, légendes et appels à l'action prêts à copier-coller
                        </p>
                      </div>
                    </div>

                    {/* Day selector pills */}
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {result.contentPlan.map((planItem, idx) => (
                        <button
                          key={planItem.id || idx}
                          type="button"
                          onClick={() => setSelectedDayIndex(idx)}
                          className={`px-3 py-1 rounded-xl text-xs font-bold transition-all cursor-pointer border ${
                            selectedDayIndex === idx
                              ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs scale-102'
                              : 'bg-white/50 dark:bg-slate-800/50 text-slate-600 dark:text-slate-400 border-slate-200/60 dark:border-slate-700/60 hover:border-slate-300'
                          }`}
                        >
                          {planItem.day.split('•')[0] || `Jour ${idx + 1}`}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Active Selected Content Card */}
                  {(() => {
                    const currentPost = result.contentPlan[selectedDayIndex] || result.contentPlan[0];
                    if (!currentPost) return null;

                    return (
                      <div className="rounded-2xl border border-indigo-200/60 dark:border-indigo-900/60 bg-gradient-to-b from-indigo-500/5 via-white/50 to-white/50 dark:from-slate-900/50 dark:via-slate-900/50 dark:to-slate-900/50 p-5 sm:p-6 shadow-sm space-y-5">
                        {/* Post Header */}
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200/50 dark:border-slate-800/60 pb-3">
                          <div className="space-y-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="px-2.5 py-0.5 rounded-md bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 font-black text-xs">
                                {currentPost.day}
                              </span>
                              <span className="px-2.5 py-0.5 rounded-md bg-purple-500/10 text-purple-700 dark:text-purple-300 border border-purple-500/20 font-bold text-xs flex items-center gap-1">
                                <Video className="w-3 h-3" />
                                <span>{currentPost.format}</span>
                              </span>
                            </div>
                            <h4 className="text-base sm:text-lg font-black text-slate-900 dark:text-slate-100">
                              {currentPost.title}
                            </h4>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleCopyFullPost(currentPost)}
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 active:scale-95 text-white font-bold text-xs shadow-xs transition cursor-pointer self-start sm:self-auto shrink-0"
                          >
                            {copiedIndex === `full-${currentPost.id}` ? (
                              <>
                                <Check className="w-4 h-4 text-emerald-300" />
                                <span>Pack Post Copié !</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-4 h-4" />
                                <span>Copier Tout le Post</span>
                              </>
                            )}
                          </button>
                        </div>

                        {/* Grid: Hook & Script Outline */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          {/* Hook */}
                          <div className="p-4 rounded-2xl bg-orange-500/10 border border-orange-500/20 space-y-2">
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-1.5 text-orange-700 dark:text-orange-400 font-black text-xs uppercase tracking-wider">
                                <Flame className="w-4 h-4" />
                                <span>Accroche 3 secondes (Hook)</span>
                              </div>
                              <button
                                type="button"
                                onClick={() => copyText(currentPost.hook, `hook-${currentPost.id}`)}
                                className="p-1 rounded-md bg-white/80 dark:bg-slate-800 border border-orange-200 dark:border-orange-800 text-orange-600 dark:text-orange-300 hover:bg-orange-50 cursor-pointer shadow-xs"
                              >
                                {copiedIndex === `hook-${currentPost.id}` ? (
                                  <Check className="w-3.5 h-3.5 text-emerald-500" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5" />
                                )}
                              </button>
                            </div>
                            <p className="text-xs sm:text-sm font-bold text-orange-950 dark:text-orange-100 leading-relaxed italic">
                              "{currentPost.hook}"
                            </p>
                          </div>

                          {/* CTA */}
                          <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 space-y-2">
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400 font-black text-xs uppercase tracking-wider">
                                <Target className="w-4 h-4" />
                                <span>Appel à l'action (Call-to-Action)</span>
                              </div>
                              <button
                                type="button"
                                onClick={() => copyText(currentPost.cta, `cta-${currentPost.id}`)}
                                className="p-1 rounded-md bg-white/80 dark:bg-slate-800 border border-emerald-200 dark:border-emerald-800 text-emerald-600 dark:text-emerald-300 hover:bg-emerald-50 cursor-pointer shadow-xs"
                              >
                                {copiedIndex === `cta-${currentPost.id}` ? (
                                  <Check className="w-3.5 h-3.5 text-emerald-500" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5" />
                                )}
                              </button>
                            </div>
                            <p className="text-xs sm:text-sm font-bold text-emerald-950 dark:text-emerald-100 leading-relaxed">
                              {currentPost.cta}
                            </p>
                          </div>
                        </div>

                        {/* Script Outline */}
                        <div className="p-4 rounded-2xl bg-white/60 dark:bg-slate-800/50 border border-slate-200/60 dark:border-slate-700/60 space-y-2">
                          <div className="flex items-center justify-between">
                            <h5 className="text-xs font-black text-slate-800 dark:text-slate-200 uppercase tracking-wider flex items-center gap-1.5">
                              <Layers className="w-4 h-4 text-indigo-500" />
                              <span>Déroulé Étape par Étape du Script</span>
                            </h5>
                            <button
                              type="button"
                              onClick={() => copyText(currentPost.scriptOutline, `script-${currentPost.id}`)}
                              className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1 cursor-pointer"
                            >
                              {copiedIndex === `script-${currentPost.id}` ? (
                                <>
                                  <Check className="w-3 h-3 text-emerald-500" />
                                  <span>Copié !</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3 h-3" />
                                  <span>Copier le script</span>
                                </>
                              )}
                            </button>
                          </div>
                          <div className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-line font-medium">
                            {currentPost.scriptOutline}
                          </div>
                        </div>

                        {/* Caption Preview & Copy */}
                        <div className="p-4 rounded-2xl bg-white/60 dark:bg-slate-800/50 border border-slate-200/60 dark:border-slate-700/60 space-y-2">
                          <div className="flex items-center justify-between">
                            <h5 className="text-xs font-black text-slate-800 dark:text-slate-200 uppercase tracking-wider flex items-center gap-1.5">
                              <FileText className="w-4 h-4 text-sky-500" />
                              <span>Légende Complète Prête à Poster</span>
                            </h5>
                            <button
                              type="button"
                              onClick={() => copyText(currentPost.caption, `cap-${currentPost.id}`)}
                              className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1 cursor-pointer"
                            >
                              {copiedIndex === `cap-${currentPost.id}` ? (
                                <>
                                  <Check className="w-3 h-3 text-emerald-500" />
                                  <span>Légende Copiée !</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3 h-3" />
                                  <span>Copier la légende</span>
                                </>
                              )}
                            </button>
                          </div>
                          <div className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-line bg-white/90 dark:bg-slate-900/90 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 font-sans">
                            {currentPost.caption}
                          </div>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              )}

              {/* VIRAL HOOKS & CAPTIONS LIBRARY */}
              {(strategyView === 'all' || strategyView === 'hooks') && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {/* Hooks Library */}
                  <div className="rounded-3xl bg-white/75 dark:bg-slate-900/75 backdrop-blur-xl border border-white/60 dark:border-slate-800/80 p-5 sm:p-6 shadow-sm space-y-4">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Flame className="w-5 h-5 text-orange-500" />
                        <h3 className="text-sm sm:text-base font-black text-slate-900 dark:text-slate-100">
                          Accroches Virales Scroll-Stopper
                        </h3>
                      </div>
                      <span className="text-[11px] text-slate-400 font-semibold">
                        {result.hooks.length} hooks
                      </span>
                    </div>

                    <div className="space-y-2">
                      {result.hooks.map((hook, idx) => (
                        <div
                          key={idx}
                          className="bg-white/50 dark:bg-slate-800/40 p-3 rounded-2xl border border-slate-200/60 dark:border-slate-700/60 flex items-start justify-between gap-3 text-xs text-slate-800 dark:text-slate-200"
                        >
                          <span className="font-semibold leading-relaxed">"{hook}"</span>
                          <button
                            type="button"
                            onClick={() => copyText(hook, `extra-hook-${idx}`)}
                            className="text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 p-1.5 rounded-lg bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 shrink-0 shadow-xs cursor-pointer transition"
                          >
                            {copiedIndex === `extra-hook-${idx}` ? (
                              <Check className="w-3.5 h-3.5 text-emerald-500" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Hashtags & Strategy Card */}
                  <div className="rounded-3xl bg-white/75 dark:bg-slate-900/75 backdrop-blur-xl border border-white/60 dark:border-slate-800/80 p-5 sm:p-6 shadow-sm space-y-4">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <ShieldCheck className="w-5 h-5 text-indigo-500" />
                        <h3 className="text-sm sm:text-base font-black text-slate-900 dark:text-slate-100">
                          Pack Hashtags & Accélération
                        </h3>
                      </div>
                      <button
                        type="button"
                        onClick={() => copyText(result.hashtags.join(' '), 'all-tags')}
                        className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1 cursor-pointer"
                      >
                        {copiedIndex === 'all-tags' ? (
                          <>
                            <Check className="w-3 h-3 text-emerald-500" />
                            <span>Copiés !</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" />
                            <span>Copier Tout</span>
                          </>
                        )}
                      </button>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {result.hashtags.map((tag, idx) => (
                        <span
                          key={idx}
                          className="px-2.5 py-1 rounded-xl bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 font-mono text-xs font-bold border border-indigo-500/20"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>

                    <div className="pt-2 border-t border-slate-200/60 dark:border-slate-800/60 space-y-2">
                      <div className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5 text-amber-500" />
                        <span>Créneaux Horaires Optimaux :</span>
                      </div>
                      <div className="space-y-1 text-xs text-slate-600 dark:text-slate-400">
                        {result.postingTimes.map((pt, idx) => (
                          <div key={idx} className="p-2 rounded-xl bg-slate-100/50 dark:bg-slate-800/50 border border-slate-200/60 dark:border-slate-700/60">
                            • {pt}
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* SECTION 2: CHAT COACH THIBOOST IA INTERACTIF */}
      {activeMode === 'chat' && (
        <div className="relative overflow-hidden rounded-3xl bg-white/75 dark:bg-slate-900/75 backdrop-blur-xl border border-white/60 dark:border-slate-800/80 shadow-[0_8px_32px_rgba(0,0,0,0.06)] dark:shadow-[0_8px_32px_rgba(0,0,0,0.3)] flex flex-col h-[650px]">
          {/* Chat Header */}
          <div className="p-4 sm:p-5 border-b border-slate-200/60 dark:border-slate-800/60 flex items-center justify-between bg-white/40 dark:bg-slate-900/40 backdrop-blur-md">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl overflow-hidden bg-slate-950 border border-amber-400/70 flex items-center justify-center shadow-md shadow-amber-500/20 shrink-0">
                <MaleAIIcon className="w-full h-full" bare />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-sm sm:text-base font-black text-slate-900 dark:text-slate-100">
                    Coach Stratégique ThiBoost IA
                  </h3>
                  <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                    En ligne
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Assistant dédié pour {accountHandle || userNameLabel} ({platform.toUpperCase()}{niche ? ` • ${niche}` : ''})
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleRefreshConversation}
                disabled={refreshingConv}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-500/20 border border-indigo-500/20 transition cursor-pointer disabled:opacity-50"
                title="Actualiser la conversation avec vos dernières commandes et votre solde"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${refreshingConv ? 'animate-spin' : ''}`} />
                <span className="hidden sm:inline">Actualiser</span>
              </button>
              <button
                type="button"
                onClick={async () => {
                  const greeting = getTimeBasedGreeting();
                  const resetMsg: ChatMessage = {
                    id: `welcome-reset-${Date.now()}`,
                    role: 'assistant',
                    text: currentUser ? `${greeting} ${userNameLabel}, posez votre question.` : `${greeting}, posez votre question.`,
                    timestamp: getCurrentClockTime(),
                  };
                  setChatMessages([resetMsg]);
                  await persistConversation([resetMsg]);
                }}
                className="p-2 rounded-xl text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 transition cursor-pointer"
                title="Effacer et réinitialiser l'historique"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Messages Scroll Area */}
          <div className="flex-1 p-4 sm:p-6 overflow-y-auto space-y-5">
            {chatMessages.map((msg) => {
              const isUser = msg.role === 'user';
              const displayTime = formatDisplayClockTime(msg.timestamp, lastSyncTime);
              return (
                <div
                  key={msg.id}
                  className={`flex items-start gap-3 ${isUser ? 'flex-row-reverse' : 'flex-row'}`}
                >
                  <div
                    className={`w-8 h-8 rounded-xl overflow-hidden flex items-center justify-center shrink-0 shadow-xs ${
                      isUser
                        ? 'bg-indigo-600 text-white'
                        : 'bg-slate-950 border border-amber-400/60'
                    }`}
                  >
                    {isUser ? <User className="w-4 h-4" /> : <MaleAIIcon className="w-full h-full" bare />}
                  </div>

                  <div className={`flex flex-col max-w-[85%] sm:max-w-[75%] ${isUser ? 'items-end' : 'items-start'}`}>
                    <div
                      className={`relative w-full rounded-2xl p-4 text-xs sm:text-sm leading-relaxed shadow-sm ${
                        isUser
                          ? 'bg-indigo-600 text-white rounded-tr-xs'
                          : 'bg-white/80 dark:bg-slate-800/80 backdrop-blur-md border border-white/60 dark:border-slate-700/60 text-slate-800 dark:text-slate-100 rounded-tl-xs'
                      }`}
                    >
                      <div className="whitespace-pre-line font-sans">{stripAsterisks(msg.text)}</div>
                    </div>

                    {!isUser && msg.actions && msg.actions.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {msg.actions.map((act, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => {
                              if (act.serviceId) {
                                onSelectService(act.serviceId);
                              } else if (onNavigateTab) {
                                onNavigateTab(act.tab);
                              }
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-600/10 hover:bg-indigo-600 text-indigo-700 dark:text-indigo-300 hover:text-white border border-indigo-500/25 text-[11px] font-bold transition cursor-pointer"
                          >
                            <span>{act.label}</span>
                            <ArrowRight className="w-3 h-3" />
                          </button>
                        ))}
                      </div>
                    )}

                    {!isUser && msg.sources && msg.sources.length > 0 && (
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {msg.sources
                          .map((src) => ({ ...src, safeUri: sanitizeSafeHttpUrl(src.uri) }))
                          .filter((src) => Boolean(src.safeUri))
                          .map((src, idx) => (
                            <a
                              key={idx}
                              href={src.safeUri}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/80 dark:bg-slate-800 text-[10px] font-semibold text-slate-600 dark:text-slate-300 hover:text-indigo-600 border border-slate-200 dark:border-slate-700"
                            >
                              <Globe className="w-2.5 h-2.5 shrink-0" />
                              <span className="truncate max-w-[150px]">{src.title}</span>
                              <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                            </a>
                          ))}
                      </div>
                    )}

                    {/* Time + Sent/Read Checkmark displayed underneath the bubble */}
                    <div
                      className={`mt-1.5 px-1 flex items-center gap-2.5 text-[11px] font-medium text-slate-500 dark:text-slate-400 ${
                        isUser ? 'justify-end' : 'justify-start'
                      }`}
                    >
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3 h-3 text-slate-400" />
                        <span>{displayTime}</span>
                      </span>
                      {isUser && (
                        <span
                          className="inline-flex items-center"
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
                      {!isUser && (
                        <button
                          type="button"
                          onClick={() => copyText(stripAsterisks(msg.text), `chat-${msg.id}`)}
                          className="hover:text-indigo-600 dark:hover:text-indigo-400 flex items-center gap-1 cursor-pointer transition-colors"
                        >
                          {copiedIndex === `chat-${msg.id}` ? (
                            <>
                              <Check className="w-3 h-3 text-emerald-500" />
                              <span>Copié</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" />
                              <span>Copier</span>
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}

            {chatLoading && (
              <div className="flex items-start gap-3">
                <div className="w-8 h-8 rounded-xl overflow-hidden bg-slate-950 border border-amber-400/60 flex items-center justify-center shrink-0 shadow-xs">
                  <MaleAIIcon className="w-full h-full" bare />
                </div>
                <div className="bg-white/80 dark:bg-slate-800/80 backdrop-blur-md border border-slate-200/70 dark:border-slate-700/60 p-4 rounded-2xl rounded-tl-xs shadow-sm flex items-center gap-2">
                  <RefreshCw className="w-4 h-4 text-indigo-500 animate-spin shrink-0" />
                  <span className="text-xs text-slate-500 dark:text-slate-300 font-medium">
                    ThiBoost IA élabore sa recommandation...
                  </span>
                </div>
              </div>
            )}
            <div ref={chatBottomRef} />
          </div>

          {/* Chat Input Bar & Conversation Time Footer */}
          <div className="p-3 sm:p-4 border-t border-slate-200/60 dark:border-slate-800/60 bg-white/60 dark:bg-slate-900/60 backdrop-blur-md space-y-2">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSendChat();
              }}
              className="flex items-center gap-2"
            >
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder={accountHandle ? `Posez votre question pour ${accountHandle}...` : 'Écrivez votre message à ThiBoost IA...'}
                className="flex-1 bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700/80 text-slate-900 dark:text-slate-100 text-xs sm:text-sm rounded-xl px-4 py-3 focus:ring-2 focus:ring-indigo-500 focus:outline-none placeholder-slate-400 shadow-inner"
              />
              <button
                type="submit"
                disabled={!chatInput.trim() || chatLoading}
                className="bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 active:scale-95 text-white p-3 rounded-xl transition cursor-pointer shadow-md shrink-0 flex items-center justify-center"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
            <div className="flex items-center justify-between px-1 text-[11px] text-slate-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1.5 font-medium">
                <Clock className="w-3 h-3 text-indigo-500" />
                <span>
                  Dernière activité :{' '}
                  {formatDisplayClockTime(
                    chatMessages[chatMessages.length - 1]?.timestamp,
                    lastSyncTime
                  )}
                </span>
              </span>
            </div>
          </div>
        </div>
      )}

      {/* SECTION 3: RECHERCHE & FAQ IA */}
      {activeMode === 'search' && (
        <div className="space-y-6">
          {/* Search Box Glass Card */}
          <div className="rounded-3xl bg-white/75 dark:bg-slate-900/75 backdrop-blur-xl border border-white/60 dark:border-slate-800/80 p-5 sm:p-7 shadow-[0_8px_32px_rgba(0,0,0,0.05)] dark:shadow-[0_8px_32px_rgba(0,0,0,0.3)] space-y-4">
            <div className="flex items-center gap-2.5 border-b border-slate-200/50 dark:border-slate-800/60 pb-3">
              <div className="w-8 h-8 rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center border border-indigo-500/20">
                <Search className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm sm:text-base font-black text-slate-900 dark:text-slate-100">
                  Assistant Intelligent ThiBoost & Réseaux Sociaux
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Posez n'importe quelle question sur l'application (recharges, commandes, parrainage) ou sur les algorithmes
                </p>
              </div>
            </div>

            <form onSubmit={handleSearchSubmit} className="relative">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Posez votre question sur l'application ou les réseaux sociaux..."
                className="w-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 text-xs sm:text-sm rounded-2xl pl-4 pr-24 py-3.5 focus:ring-2 focus:ring-indigo-500 focus:outline-none placeholder-slate-400 shadow-inner"
              />
              <button
                type="submit"
                disabled={searchLoading || !searchQuery.trim()}
                className="absolute right-2 top-1/2 -translate-y-1/2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs px-4 py-2 rounded-xl transition cursor-pointer shadow-xs disabled:opacity-50 flex items-center gap-1.5"
              >
                {searchLoading ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
                <span>Chercher</span>
              </button>
            </form>
          </div>

          {/* Search Result Display */}
          {searchResult && (
            <div className="rounded-3xl bg-white/75 dark:bg-slate-900/75 backdrop-blur-xl border border-white/60 dark:border-slate-800/80 p-5 sm:p-7 shadow-sm space-y-4 animate-in fade-in duration-300">
              <div className="flex items-center justify-between border-b border-slate-200/60 dark:border-slate-800/60 pb-3">
                <h3 className="text-base sm:text-lg font-black text-slate-900 dark:text-slate-100">
                  {searchResult.title}
                </h3>
                <button
                  type="button"
                  onClick={handleCopySearchResult}
                  className="text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1 cursor-pointer"
                >
                  {copiedSearch ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-500" />
                      <span>Copié !</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copier la réponse</span>
                    </>
                  )}
                </button>
              </div>

              <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                {searchResult.summary}
              </p>

              <div className="space-y-2">
                <div className="text-xs font-bold text-slate-900 dark:text-slate-100 uppercase tracking-wider">
                  Points Clés & Déroulement :
                </div>
                {searchResult.keyPoints.map((kp, idx) => (
                  <div
                    key={idx}
                    className="p-2.5 rounded-xl bg-slate-100/50 dark:bg-slate-800/50 border border-slate-200/60 dark:border-slate-700/60 text-xs text-slate-700 dark:text-slate-300 flex items-start gap-2"
                  >
                    <Check className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" />
                    <span>{kp}</span>
                  </div>
                ))}
              </div>

              {searchResult.proTip && (
                <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-xs text-amber-950 dark:text-amber-200">
                  <strong>Astuce Pro ThiBoost :</strong> {searchResult.proTip}
                </div>
              )}

              {searchResult.suggestedActions && searchResult.suggestedActions.length > 0 && onNavigateTab && (
                <div className="pt-2 border-t border-slate-200/60 dark:border-slate-800/60 space-y-2">
                  <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                    Actions Recommandées :
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {searchResult.suggestedActions.map((action, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => onNavigateTab(action.tab)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-xs active:scale-95 transition cursor-pointer"
                      >
                        <span>{action.label}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
