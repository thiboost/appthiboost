import React, { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import {
  Smartphone,
  Mail,
  Globe,
  Check,
  Copy,
  RefreshCw,
  ShoppingBag,
  ShieldCheck,
  Search,
  AlertCircle,
  MessageSquare,
  Inbox,
  Lock,
  ArrowLeftRight,
  RotateCcw,
  CheckCircle2,
  XCircle,
  ExternalLink,
  Clock,
  Sparkles,
  ChevronDown,
} from 'lucide-react';
import { Currency, UserAccount } from '../types';
import { formatCurrency } from '../lib/formatters';
import { VIPDiscountStatus } from '../lib/loyaltyDiscount';
import { IconSimMailVault, IconWalletGold, IconEncryptedLock } from './ThiBoostIcons';
import { PlatformIcon } from './PlatformIcon';
import { authFetch } from '../lib/authSession';
import { sanitizeSafeHttpUrl } from '../lib/urlSafety';

const KNOWN_PLATFORM_ICONS = [
  'tiktok',
  'instagram',
  'facebook',
  'youtube',
  'snapchat',
  'whatsapp',
  'telegram',
  'spotify',
  'threads',
  'twitter',
  'twitch',
  'kick',
  'soundcloud',
  'audiomack',
  'linkedin',
  'discord',
  'pinterest',
];

const TelecomBrandIcon: React.FC<{ name: string; className?: string }> = ({
  name,
  className = 'w-5 h-5 rounded-[6px] shrink-0',
}) => {
  const n = (name || '').toLowerCase();

  for (const plt of KNOWN_PLATFORM_ICONS) {
    if (n.includes(plt) || (plt === 'twitter' && /\bx\b/.test(n))) {
      return <PlatformIcon platform={plt} className={className} />;
    }
  }

  if (n.includes('gmail')) {
    return (
      <svg viewBox="0 0 48 48" className={className} fill="none" aria-label="Gmail">
        <rect width="48" height="48" rx="12" fill="#FFFFFF" stroke="#E2E8F0" strokeWidth="1.5" />
        <path d="M10 34V16l14 10.5L38 16v18h-5V25l-9 6.8L15 25v9h-5z" fill="#EA4335" />
        <path d="M10 16c0-2 2.2-3.1 3.8-1.9L24 21.8 34.2 14.1C35.8 12.9 38 14 38 16v2.2L24 28.7 10 18.2V16z" fill="#C5221F" />
        <path d="M33 34h5V18.2l-5 3.8V34z" fill="#34A853" />
        <path d="M10 34h5V22l-5-3.8V34z" fill="#4285F4" />
      </svg>
    );
  }

  if (n.includes('google') || n.includes('g-suite')) {
    return (
      <svg viewBox="0 0 48 48" className={className} fill="none" aria-label="Google">
        <rect width="48" height="48" rx="12" fill="#FFFFFF" stroke="#E2E8F0" strokeWidth="1.5" />
        <path fill="#4285F4" d="M35.6 24.3c0-.8-.1-1.7-.2-2.5H24v4.7h6.5c-.3 1.5-1.1 2.8-2.4 3.7v3h3.9c2.3-2.1 3.6-5.2 3.6-8.9z" />
        <path fill="#34A853" d="M24 36c3.2 0 6-1.1 8-2.9l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.1 0-5.8-2.1-6.7-4.9h-4v3.1C15.3 33.4 19.3 36 24 36z" />
        <path fill="#FBBC05" d="M17.3 26.4c-.2-.7-.4-1.5-.4-2.4s.2-1.7.4-2.4v-3.1h-4c-.8 1.6-1.3 3.5-1.3 5.5s.5 3.9 1.3 5.5l4-3.1z" />
        <path fill="#EA4335" d="M24 16.7c1.8 0 3.4.6 4.6 1.8l3.4-3.4C29.9 13.1 27.2 12 24 12c-4.7 0-8.7 2.6-10.7 6.5l4 3.1c.9-2.8 3.6-4.9 6.7-4.9z" />
      </svg>
    );
  }

  if (n.includes('paypal')) {
    return (
      <svg viewBox="0 0 48 48" className={className} fill="none" aria-label="PayPal">
        <rect width="48" height="48" rx="12" fill="#003087" />
        <path d="M17.5 35l3.2-20h8.6c4.2 0 6.8 2 6.2 6.1-.6 4.2-3.4 6.5-7.7 6.5h-4.1l-1.2 7.4h-5z" fill="#0079C1" />
        <path d="M14.8 32.5l3.2-20h8.6c4.2 0 6.8 2 6.2 6.1-.6 4.2-3.4 6.5-7.7 6.5H21l-1.2 7.4h-5z" fill="#FFFFFF" />
      </svg>
    );
  }

  if (n.includes('apple') || n.includes('icloud')) {
    return (
      <svg viewBox="0 0 48 48" className={className} fill="none" aria-label="Apple">
        <rect width="48" height="48" rx="12" fill="#111827" />
        <path d="M29.9 25.1c0-2.8 2.3-4.2 2.4-4.3-1.3-1.9-3.4-2.2-4.1-2.2-1.7-.2-3.4 1-4.3 1-.9 0-2.2-1-3.7-1-1.9 0-3.6 1.1-4.6 2.8-2 3.4-.5 8.5 1.4 11.3.9 1.3 2 2.8 3.5 2.8 1.4-.1 1.9-.9 3.6-.9s2.2.9 3.7.9c1.5 0 2.5-1.3 3.4-2.7 1.1-1.6 1.5-3.1 1.5-3.2-.1-.1-2.8-1.1-2.8-4.5zM27.1 16.5c.8-.9 1.3-2.2 1.1-3.5-1.1 0-2.5.7-3.3 1.7-.7.8-1.3 2.1-1.2 3.4 1.3.1 2.6-.7 3.4-1.6z" fill="#FFFFFF" />
      </svg>
    );
  }

  if (n.includes('microsoft') || n.includes('outlook') || n.includes('hotmail') || n.includes('live')) {
    return (
      <svg viewBox="0 0 48 48" className={className} fill="none" aria-label="Microsoft">
        <rect width="48" height="48" rx="12" fill="#F8FAFC" stroke="#E2E8F0" strokeWidth="1.5" />
        <rect x="11" y="11" width="12" height="12" rx="1.5" fill="#F25022" />
        <rect x="25" y="11" width="12" height="12" rx="1.5" fill="#7FBA00" />
        <rect x="11" y="25" width="12" height="12" rx="1.5" fill="#00A4EF" />
        <rect x="25" y="25" width="12" height="12" rx="1.5" fill="#FFB900" />
      </svg>
    );
  }

  if (n.includes('amazon')) {
    return (
      <svg viewBox="0 0 48 48" className={className} fill="none" aria-label="Amazon">
        <rect width="48" height="48" rx="12" fill="#131921" />
        <path d="M13 30c6 4.5 15.5 4.5 21.5 0" stroke="#FF9900" strokeWidth="3" strokeLinecap="round" />
        <path d="M31.5 28.5l4.2.5-1.2 4" stroke="#FF9900" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        <text x="24" y="25" textAnchor="middle" fill="#FFFFFF" fontSize="18" fontWeight="900" fontFamily="sans-serif">a</text>
      </svg>
    );
  }

  if (n.includes('netflix')) {
    return (
      <svg viewBox="0 0 48 48" className={className} fill="none" aria-label="Netflix">
        <rect width="48" height="48" rx="12" fill="#111111" />
        <path d="M15 11h5.2l7.6 20V11H33v26h-5.2l-7.6-20v20H15V11z" fill="#E50914" />
      </svg>
    );
  }

  if (n.includes('yahoo')) {
    return (
      <svg viewBox="0 0 48 48" className={className} fill="none" aria-label="Yahoo">
        <rect width="48" height="48" rx="12" fill="#6001D2" />
        <text x="24" y="31" textAnchor="middle" fill="#FFFFFF" fontSize="22" fontWeight="900" fontFamily="sans-serif">Y!</text>
      </svg>
    );
  }

  if (n.includes('openai') || n.includes('chatgpt')) {
    return (
      <svg viewBox="0 0 48 48" className={className} fill="none" aria-label="OpenAI">
        <rect width="48" height="48" rx="12" fill="#10A37F" />
        <circle cx="24" cy="24" r="9.5" stroke="#FFFFFF" strokeWidth="2.8" fill="none" />
        <circle cx="24" cy="24" r="3.5" fill="#FFFFFF" />
      </svg>
    );
  }

  if (n.includes('uber')) {
    return (
      <svg viewBox="0 0 48 48" className={className} fill="none" aria-label="Uber">
        <rect width="48" height="48" rx="12" fill="#000000" />
        <text x="24" y="29" textAnchor="middle" fill="#FFFFFF" fontSize="14" fontWeight="800" fontFamily="sans-serif">Uber</text>
      </svg>
    );
  }

  if (n.includes('github')) {
    return (
      <svg viewBox="0 0 48 48" className={className} fill="none" aria-label="GitHub">
        <rect width="48" height="48" rx="12" fill="#181717" />
        <path fill="#FFFFFF" d="M24 10c-7.7 0-14 6.3-14 14 0 6.2 4 11.4 9.6 13.3.7.1 1-.3 1-.7v-2.4c-3.9.8-4.7-1.9-4.7-1.9-.6-1.6-1.6-2-1.6-2-1.3-.9.1-.9.1-.9 1.4.1 2.2 1.5 2.2 1.5 1.3 2.2 3.3 1.5 4.1 1.2.1-.9.5-1.5.9-1.9-3.1-.4-6.4-1.6-6.4-6.9 0-1.5.5-2.8 1.4-3.7-.1-.4-.6-1.8.1-3.7 0 0 1.2-.4 3.9 1.4 1.1-.3 2.3-.5 3.5-.5s2.4.2 3.5.5c2.7-1.8 3.9-1.4 3.9-1.4.8 1.9.3 3.3.1 3.7.9 1 1.4 2.2 1.4 3.7 0 5.4-3.3 6.5-6.4 6.9.5.4 1 1.3 1 2.6v3.9c0 .4.3.8 1 .7 5.6-1.9 9.6-7.1 9.6-13.3 0-7.7-6.3-14-14-14z" />
      </svg>
    );
  }

  if (n.includes('viber')) {
    return (
      <svg viewBox="0 0 48 48" className={className} fill="none" aria-label="Viber">
        <rect width="48" height="48" rx="12" fill="#7360F2" />
        <path d="M16 14c-2 0-3.5 1.5-3.5 3.5v10c0 2 1.5 3.5 3.5 3.5h2v4l4.5-4H32c2 0 3.5-1.5 3.5-3.5v-10c0-2-1.5-3.5-3.5-3.5H16z" stroke="#FFFFFF" strokeWidth="2.4" fill="none" />
        <path d="M21 20.5c1.5 3 3.5 4.8 6.5 6" stroke="#FFFFFF" strokeWidth="2.4" strokeLinecap="round" />
      </svg>
    );
  }

  if (n.includes('signal')) {
    return (
      <svg viewBox="0 0 48 48" className={className} fill="none" aria-label="Signal">
        <rect width="48" height="48" rx="12" fill="#3A76F0" />
        <circle cx="24" cy="24" r="9.5" fill="#FFFFFF" />
        <circle cx="24" cy="24" r="12.5" stroke="#FFFFFF" strokeWidth="1.8" strokeDasharray="3 3" fill="none" />
      </svg>
    );
  }

  if (n.includes('tinder')) {
    return (
      <svg viewBox="0 0 48 48" className={className} fill="none" aria-label="Tinder">
        <rect width="48" height="48" rx="12" fill="#FE3C72" />
        <path d="M26 11c2.5 5 8 8.5 8 15a10 10 0 1 1-20 0c0-4 2.5-7 5-9-.5 2.5 1 4 2.5 4 0-4 2-7.5 4.5-10z" fill="#FFFFFF" />
      </svg>
    );
  }

  if (n.includes('binance') || n.includes('crypto') || n.includes('coinbase')) {
    return (
      <svg viewBox="0 0 48 48" className={className} fill="none" aria-label={name}>
        <rect width="48" height="48" rx="12" fill={n.includes('coinbase') ? '#0052FF' : '#F3BA2F'} />
        <polygon points="24,13 33,24 24,35 15,24" stroke={n.includes('coinbase') ? '#FFFFFF' : '#111827'} strokeWidth="2.8" fill="none" />
      </svg>
    );
  }

  if (n.includes('steam')) {
    return (
      <svg viewBox="0 0 48 48" className={className} fill="none" aria-label="Steam">
        <rect width="48" height="48" rx="12" fill="#171A21" />
        <circle cx="29" cy="19" r="5" stroke="#FFFFFF" strokeWidth="2.5" fill="none" />
        <circle cx="19" cy="29" r="4" fill="#FFFFFF" />
        <line x1="22" y1="26" x2="26" y2="22" stroke="#FFFFFF" strokeWidth="3" />
      </svg>
    );
  }

  return (
    <div className={`${className} bg-indigo-100 dark:bg-indigo-900/60 text-indigo-700 dark:text-indigo-200 flex items-center justify-center`}>
      <Smartphone className="w-3 h-3" />
    </div>
  );
};

export type TelecomCategory = 'number' | 'esim' | 'email';

export interface TelecomSmsMessage {
  code?: string | null;
  text?: string | null;
  received_at?: string | null;
}

export interface TelecomEmailMessage {
  subject?: string | null;
  from?: string | null;
  text?: string | null;
  received_at?: string | null;
  verification_link?: string | null;
}

export interface TelecomOrderRecord {
  id: string;
  category: TelecomCategory;
  providerKind?: 'enumo';
  title: string;
  country?: string;
  countryCode?: string;
  appId?: string;
  site?: string;
  domain?: string;
  appOrProvider: string;
  planLabel: string;
  quantity: number;
  amountUSD: number;
  status: 'En attente API' | 'Actif' | 'Livré' | 'Expiré' | 'Annulé';
  assignedValue?: string;
  secondaryValue?: string;
  smsCode?: string;
  smsMessages?: TelecomSmsMessage[];
  emailMessage?: TelecomEmailMessage | null;
  smdpAddress?: string;
  activationCode?: string;
  expiresAt?: string;
  cancelAvailableAt?: string;
  refundedToWallet?: boolean;
  createdAt: string;
  customNote?: string;
}

interface CatalogApp {
  id: string;
  name: string;
  popular: boolean;
  countries: number;
  fromPriceUSD: number;
}

interface AppCountryOption {
  country: string;
  name: string;
  priceUSD: number;
  available: boolean;
  successRate?: number;
  notWorking?: boolean;
}

interface EmailSitePreset {
  site: string;
  label: string;
}

interface EmailDomainOption {
  domain: string;
  priceUSD: number;
  available: number;
  popular?: boolean;
}

interface VirtualTelecomTabProps {
  balanceUSD: number;
  currency: Currency;
  currentUser: UserAccount | null;
  vipStatus?: VIPDiscountStatus;
  onRequireAuth: () => void;
  onOpenDeposit: (missingAmountUSD?: number) => void;
  onPurchaseCompleted: (
    newBalanceUSD: number,
    amountUSD: number,
    summaryTitle: string,
    options?: { isRefund?: boolean }
  ) => Promise<void> | void;
}

const FALLBACK_EMAIL_SITES: EmailSitePreset[] = [
  { site: 'tiktok.com', label: 'TikTok' },
  { site: 'instagram.com', label: 'Instagram' },
  { site: 'google.com', label: 'Google / Gmail' },
  { site: 'facebook.com', label: 'Facebook' },
  { site: 'whatsapp.com', label: 'WhatsApp' },
  { site: 'x.com', label: 'X (Twitter)' },
  { site: 'discord.com', label: 'Discord' },
  { site: 'paypal.com', label: 'PayPal' },
  { site: 'openai.com', label: 'OpenAI / ChatGPT' },
  { site: 'snapchat.com', label: 'Snapchat' },
  { site: 'telegram.org', label: 'Telegram' },
  { site: 'amazon.com', label: 'Amazon' },
];

function isSafeHttpUrl(url?: string | null): boolean {
  return Boolean(sanitizeSafeHttpUrl(url));
}

function formatRemainingTime(expiresAt?: string, nowMs = Date.now()): string | null {
  if (!expiresAt) return null;
  const target = new Date(expiresAt).getTime();
  if (!Number.isFinite(target)) return null;
  const diffSec = Math.floor((target - nowMs) / 1000);
  if (diffSec <= 0) return 'Expiré';
  const min = Math.floor(diffSec / 60);
  const sec = diffSec % 60;
  return `${min}m ${String(sec).padStart(2, '0')}s`;
}

export const VirtualTelecomTab: React.FC<VirtualTelecomTabProps> = ({
  balanceUSD,
  currency,
  currentUser,
  vipStatus,
  onRequireAuth,
  onOpenDeposit,
  onPurchaseCompleted,
}) => {
  const [activeCategory, setActiveCategory] = useState<'number' | 'email'>('number');

  // Catalog state
  const [apiConnected, setApiConnected] = useState<boolean>(false);
  const [isLoadingCatalog, setIsLoadingCatalog] = useState<boolean>(true);
  const [apps, setApps] = useState<CatalogApp[]>([]);
  const [emailSites, setEmailSites] = useState<EmailSitePreset[]>(FALLBACK_EMAIL_SITES);

  // Number configurator state
  const [appSearch, setAppSearch] = useState('');
  const [popularOnly, setPopularOnly] = useState(false);
  const [selectedApp, setSelectedApp] = useState<CatalogApp | null>(null);
  const [appCountries, setAppCountries] = useState<AppCountryOption[]>([]);
  const [isLoadingCountries, setIsLoadingCountries] = useState(false);
  const [countrySearch, setCountrySearch] = useState('');
  const [selectedCountry, setSelectedCountry] = useState<AppCountryOption | null>(null);
  const [acceptHigher, setAcceptHigher] = useState(false);

  // Email configurator state
  const [selectedSite, setSelectedSite] = useState<string>('instagram.com');
  const [useCustomSiteInput, setUseCustomSiteInput] = useState<boolean>(false);
  const [customSiteInput, setCustomSiteInput] = useState<string>('instagram.com');
  const [emailDomains, setEmailDomains] = useState<EmailDomainOption[]>([]);
  const [isLoadingDomains, setIsLoadingDomains] = useState(false);
  const [selectedDomain, setSelectedDomain] = useState<EmailDomainOption | null>(null);

  const [customNote, setCustomNote] = useState('');

  // Orders & lifecycle actions
  const storageKey = `thiboost_telecom_orders_${currentUser?.uid || 'guest'}`;
  const [orders, setOrders] = useState<TelecomOrderRecord[]>(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [busyActionKey, setBusyActionKey] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [nowTick, setNowTick] = useState<number>(() => Date.now());

  const saveOrdersLocal = useCallback(
    (list: TelecomOrderRecord[]) => {
      try {
        localStorage.setItem(storageKey, JSON.stringify(list));
      } catch {
        // ignore storage quota errors
      }
    },
    [storageKey]
  );

  // 1-second timer for live expiration countdowns
  useEffect(() => {
    const hasActive = orders.some((o) => o.status === 'Actif' || o.status === 'En attente API');
    if (!hasActive) return;
    const timer = setInterval(() => setNowTick(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [orders]);

  // Load catalog + orders on mount / user switch
  const loadCatalog = useCallback(async (force = false) => {
    setIsLoadingCatalog(true);
    try {
      const res = await authFetch(`/api/telecom/catalog${force ? '?refresh=1' : ''}`);
      const data = await res.json().catch(() => null);
      if (data?.success) {
        setApiConnected(Boolean(data.apiConfigured));
        if (Array.isArray(data.apps) && data.apps.length > 0) {
          setApps(data.apps);
          setSelectedApp((prev) => {
            if (prev && data.apps.some((a: CatalogApp) => a.id === prev.id)) return prev;
            return (
              data.apps.find((a: CatalogApp) => a.id === 'whatsapp') ||
              data.apps.find((a: CatalogApp) => a.popular) ||
              data.apps[0]
            );
          });
        }
        if (Array.isArray(data.emailSites) && data.emailSites.length > 0) {
          setEmailSites(data.emailSites);
        }
      }
    } catch {
      // silent
    } finally {
      setIsLoadingCatalog(false);
    }
  }, []);

  useEffect(() => {
    loadCatalog(false);
  }, [loadCatalog]);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) setOrders(JSON.parse(saved));
    } catch {
      // ignore
    }

    const uidParam = currentUser?.uid ? `?userId=${encodeURIComponent(currentUser.uid)}` : '';
    authFetch(`/api/telecom/orders${uidParam}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.success && Array.isArray(data.orders)) {
          setOrders((prev) => {
            const merged = [
              ...data.orders,
              ...prev.filter((lo) => !data.orders.some((so: TelecomOrderRecord) => so.id === lo.id)),
            ];
            saveOrdersLocal(merged);
            return merged;
          });
        }
      })
      .catch(() => null);
  }, [currentUser?.uid, storageKey, saveOrdersLocal]);

  // Fetch countries whenever selectedApp changes
  const fetchAppCountries = useCallback(async (appId: string, force = false) => {
    if (!appId) return;
    setIsLoadingCountries(true);
    try {
      const res = await authFetch(
        `/api/telecom/apps/${encodeURIComponent(appId)}/countries${force ? '?refresh=1' : ''}`
      );
      const data = await res.json().catch(() => null);
      if (data?.success && Array.isArray(data.countries)) {
        const sorted = [...data.countries].sort((a, b) => {
          if (a.available !== b.available) return a.available ? -1 : 1;
          return a.priceUSD - b.priceUSD;
        });
        setAppCountries(sorted);
        setSelectedCountry((prev) => {
          if (prev) {
            const still = sorted.find((c) => c.country === prev.country);
            if (still) return still;
          }
          return sorted.find((c) => c.available) || sorted[0] || null;
        });
      } else {
        setAppCountries([]);
        setSelectedCountry(null);
      }
    } catch {
      setAppCountries([]);
      setSelectedCountry(null);
    } finally {
      setIsLoadingCountries(false);
    }
  }, []);

  useEffect(() => {
    if (activeCategory === 'number' && selectedApp?.id) {
      fetchAppCountries(selectedApp.id, false);
    }
  }, [activeCategory, selectedApp?.id, fetchAppCountries]);

  // Fetch email domains whenever selectedSite changes
  const fetchEmailDomains = useCallback(async (site: string, force = false) => {
    const clean = site.trim();
    if (!clean) return;
    setIsLoadingDomains(true);
    try {
      const res = await authFetch(
        `/api/telecom/emails/domains?site=${encodeURIComponent(clean)}${force ? '&refresh=1' : ''}`
      );
      const data = await res.json().catch(() => null);
      if (data?.success && Array.isArray(data.domains)) {
        const sorted = [...data.domains].sort((a, b) => {
          if ((a.available > 0) !== (b.available > 0)) return a.available > 0 ? -1 : 1;
          return a.priceUSD - b.priceUSD;
        });
        setEmailDomains(sorted);
        setSelectedDomain((prev) => {
          if (prev) {
            const still = sorted.find((d) => d.domain === prev.domain);
            if (still) return still;
          }
          return sorted.find((d) => d.available > 0) || sorted[0] || null;
        });
      } else {
        setEmailDomains([]);
        setSelectedDomain(null);
      }
    } catch {
      setEmailDomains([]);
      setSelectedDomain(null);
    } finally {
      setIsLoadingDomains(false);
    }
  }, []);

  useEffect(() => {
    if (activeCategory === 'email' && selectedSite) {
      fetchEmailDomains(selectedSite, false);
    }
  }, [activeCategory, selectedSite, fetchEmailDomains]);

  // Filtered apps & countries
  const filteredApps = useMemo(() => {
    const q = appSearch.trim().toLowerCase();
    return apps
      .filter((a) => (!popularOnly || a.popular))
      .filter((a) => !q || a.name.toLowerCase().includes(q) || a.id.toLowerCase().includes(q))
      .sort((a, b) => {
        if (a.popular !== b.popular) return a.popular ? -1 : 1;
        return a.name.localeCompare(b.name);
      });
  }, [apps, appSearch, popularOnly]);

  const filteredCountries = useMemo(() => {
    const q = countrySearch.trim().toLowerCase();
    if (!q) return appCountries;
    return appCountries.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.country.toLowerCase().includes(q)
    );
  }, [appCountries, countrySearch]);

  // Pricing
  const basePriceUSD = useMemo(() => {
    if (activeCategory === 'number') {
      return selectedCountry ? selectedCountry.priceUSD : 0;
    }
    return selectedDomain ? selectedDomain.priceUSD : 0;
  }, [activeCategory, selectedCountry, selectedDomain]);

  const vipDiscountPercent = vipStatus?.isEligibleForDiscount ? vipStatus.discountPercent : 0;
  const finalPriceUSD = useMemo(() => {
    if (basePriceUSD <= 0) return 0;
    const raw = vipDiscountPercent > 0 ? basePriceUSD * (1 - vipDiscountPercent / 100) : basePriceUSD;
    return Math.max(0.2, Number(raw.toFixed(2)));
  }, [basePriceUSD, vipDiscountPercent]);

  const selectionSummary = useMemo(() => {
    if (activeCategory === 'number') {
      return {
        title: selectedApp && selectedCountry
          ? `Numéro ${selectedCountry.name} · ${selectedApp.name}`
          : 'Sélectionnez une application et un pays',
        zone: selectedCountry ? `${selectedCountry.name} (${selectedCountry.country})` : '—',
        plan: 'Activation SMS / OTP en direct',
      };
    }
    return {
      title: selectedDomain
        ? `Email @${selectedDomain.domain} · ${selectedSite}`
        : `Email temporaire · ${selectedSite || 'Site cible'}`,
      zone: selectedSite || '—',
      plan: selectedDomain ? `Domaine @${selectedDomain.domain}` : 'Boîte réception OTP + lien',
    };
  }, [activeCategory, selectedApp, selectedCountry, selectedDomain, selectedSite]);

  const handleCopy = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  // Helper to update a single order in state + localStorage
  const upsertOrderLocal = useCallback(
    (nextOrder: TelecomOrderRecord) => {
      setOrders((prev) => {
        const exists = prev.some((o) => o.id === nextOrder.id);
        const updated = exists
          ? prev.map((o) => (o.id === nextOrder.id ? nextOrder : o))
          : [nextOrder, ...prev];
        saveOrdersLocal(updated);
        return updated;
      });
    },
    [saveOrdersLocal]
  );

  // Order submission (Number or Email)
  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    if (!currentUser) {
      onRequireAuth();
      return;
    }

    if (activeCategory === 'number' && (!selectedApp || !selectedCountry)) {
      setFeedback({ type: 'error', text: 'Veuillez choisir une application et un pays disponible.' });
      return;
    }
    if (activeCategory === 'email' && (!selectedSite || !selectedDomain)) {
      setFeedback({ type: 'error', text: 'Veuillez indiquer le site cible et sélectionner un domaine disponible.' });
      return;
    }
    if (finalPriceUSD <= 0) {
      setFeedback({ type: 'error', text: 'Tarif indisponible pour cette sélection.' });
      return;
    }
    if (balanceUSD < finalPriceUSD) {
      setFeedback({
        type: 'error',
        text: `Solde insuffisant (${formatCurrency(balanceUSD, currency)} disponible pour ${formatCurrency(finalPriceUSD, currency)} requis). Rechargez votre compte pour continuer.`,
      });
      return;
    }

    setIsSubmitting(true);
    try {
      const endpoint =
        activeCategory === 'number' ? '/api/telecom/numbers/buy' : '/api/telecom/emails/buy';

      const payload =
        activeCategory === 'number'
          ? {
              app: selectedApp!.id,
              appName: selectedApp!.name,
              country: selectedCountry!.country,
              countryName: selectedCountry!.name,
              acceptHigher,
              discountMultiplier: vipDiscountPercent > 0 ? 0.85 : 1.0,
              userId: currentUser.uid,
              userEmail: currentUser.email || currentUser.phoneNumber || undefined,
              customNote: customNote.trim() || undefined,
            }
          : {
              site: selectedSite,
              domain: selectedDomain!.domain,
              discountMultiplier: vipDiscountPercent > 0 ? 0.85 : 1.0,
              userId: currentUser.uid,
              userEmail: currentUser.email || currentUser.phoneNumber || undefined,
              customNote: customNote.trim() || undefined,
            };

      const res = await authFetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || 'Impossible de finaliser la commande.');
      }

      const newOrder: TelecomOrderRecord = data.order;
      upsertOrderLocal(newOrder);

      const nextBal =
        typeof data.remainingBalanceUSD === 'number'
          ? data.remainingBalanceUSD
          : Number(Math.max(0, balanceUSD - newOrder.amountUSD).toFixed(4));

      await onPurchaseCompleted(nextBal, newOrder.amountUSD, newOrder.title);
      setCustomNote('');
      setFeedback({
        type: 'success',
        text:
          activeCategory === 'number'
            ? `Numéro attribué (${newOrder.assignedValue || 'prêt'}) ! En attente du code SMS.`
            : `Adresse email créée (${newOrder.assignedValue || 'prête'}) ! En attente du message de vérification.`,
      });
    } catch (err: any) {
      setFeedback({
        type: 'error',
        text: err?.message || 'Erreur lors de la création de la commande.',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  // Refresh a single order (number or email)
  const handleRefreshOrder = useCallback(
    async (ord: TelecomOrderRecord, silent = false) => {
      const actionKey = `refresh-${ord.id}`;
      if (!silent) setBusyActionKey(actionKey);
      try {
        const endpoint =
          ord.category === 'email'
            ? `/api/telecom/emails/${encodeURIComponent(ord.id)}/refresh`
            : ord.category === 'number'
            ? `/api/telecom/numbers/${encodeURIComponent(ord.id)}/refresh`
            : `/api/telecom/check-sms/${encodeURIComponent(ord.id)}`;

        const res = await authFetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ userId: currentUser?.uid }),
        });
        const data = await res.json().catch(() => null);
        if (data?.success && data.order) {
          upsertOrderLocal(data.order);
          if (
            typeof data.refundedAmountUSD === 'number' &&
            data.refundedAmountUSD > 0 &&
            typeof data.remainingBalanceUSD === 'number'
          ) {
            await onPurchaseCompleted(
              data.remainingBalanceUSD,
              data.refundedAmountUSD,
              `Remboursement auto · ${data.order.title}`,
              { isRefund: true }
            );
            setFeedback({
              type: 'success',
              text: `${data.order.title} expiré sans code : ${formatCurrency(data.refundedAmountUSD, currency)} remboursé automatiquement sur votre solde.`,
            });
          } else if (!silent && data.message) {
            setFeedback({ type: 'success', text: data.message });
          }
        } else if (!silent && data?.error) {
          setFeedback({ type: 'error', text: data.error });
        }
      } catch {
        // ignore network hiccup during auto-poll
      } finally {
        if (!silent) setBusyActionKey((prev) => (prev === actionKey ? null : prev));
      }
    },
    [currentUser?.uid, currency, onPurchaseCompleted, upsertOrderLocal]
  );

  // Auto-poll active orders every 4 seconds
  const ordersRef = useRef(orders);
  ordersRef.current = orders;
  useEffect(() => {
    if (!hasActiveOrWaiting(orders)) return;

    const interval = setInterval(() => {
      const targets = ordersRef.current
        .filter(
          (o) =>
            (o.category === 'number' || o.category === 'email') &&
            (o.status === 'Actif' || o.status === 'En attente API')
        )
        .slice(0, 5);
      targets.forEach((o) => {
        handleRefreshOrder(o, true);
      });
    }, 4500);

    return () => clearInterval(interval);
  }, [orders, handleRefreshOrder]);

  // Lifecycle Actions: Switch, Resend, Finish, Cancel, Reuse
  const handleOrderAction = async (
    ord: TelecomOrderRecord,
    action: 'cancel' | 'switch' | 'resend' | 'finish' | 'reuse'
  ) => {
    const key = `${action}-${ord.id}`;
    setBusyActionKey(key);
    setFeedback(null);
    try {
      const base = ord.category === 'email' ? '/api/telecom/emails' : '/api/telecom/numbers';

      if (action === 'switch') {
        const checkRes = await authFetch(
          `${base}/${encodeURIComponent(ord.id)}/switch`
        );
        const checkData = await checkRes.json().catch(() => null);
        if (!checkRes.ok || checkData?.switchable === false) {
          throw new Error(checkData?.error || 'Changement de ligne indisponible pour cette commande.');
        }
      }

      const res = await authFetch(`${base}/${encodeURIComponent(ord.id)}/${action}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: currentUser?.uid,
          discountMultiplier: vipDiscountPercent > 0 ? 0.85 : 1.0,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || 'Opération impossible actuellement.');
      }

      if (data.order) {
        upsertOrderLocal(data.order);
      }

      if (
        action === 'cancel' &&
        typeof data.refundedAmountUSD === 'number' &&
        data.refundedAmountUSD > 0 &&
        typeof data.remainingBalanceUSD === 'number'
      ) {
        await onPurchaseCompleted(
          data.remainingBalanceUSD,
          data.refundedAmountUSD,
          `Annulation · ${ord.title}`,
          { isRefund: true }
        );
      }

      if (
        action === 'reuse' &&
        typeof data.chargedUSD === 'number' &&
        data.chargedUSD > 0 &&
        typeof data.remainingBalanceUSD === 'number'
      ) {
        await onPurchaseCompleted(
          data.remainingBalanceUSD,
          data.chargedUSD,
          `Réutilisation · ${ord.title}`
        );
      }

      setFeedback({
        type: 'success',
        text: data.message || 'Action effectuée avec succès.',
      });
    } catch (err: any) {
      setFeedback({
        type: 'error',
        text: err?.message || 'Action impossible actuellement.',
      });
    } finally {
      setBusyActionKey((prev) => (prev === key ? null : prev));
    }
  };

  const hasEnoughBalance = finalPriceUSD > 0 ? balanceUSD >= finalPriceUSD : true;

  return (
    <div id="telecom-shop-container" className="space-y-6">
      {/* Header & Category Switcher */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-xs flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
        <div className="space-y-1.5 max-w-2xl">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-slate-950 text-white border border-amber-400/50 flex items-center justify-center shrink-0">
              <IconSimMailVault className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
                Achat Numéro &amp; Email
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                Numéros virtuels SMS/OTP multi-pays et adresses emails de vérification en direct avec réception instantanée.
              </p>
            </div>
          </div>
        </div>

        {/* 2-Tab Segmented Switcher */}
        <div
          role="tablist"
          aria-label="Choisir Numéro ou Email"
          className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 dark:bg-slate-800/90 rounded-xl border border-slate-200/80 dark:border-slate-700/80 shrink-0 min-w-[260px]"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeCategory === 'number'}
            onClick={() => {
              setActiveCategory('number');
              setFeedback(null);
            }}
            className={`flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-xs sm:text-sm font-bold transition whitespace-nowrap cursor-pointer min-h-[40px] ${
              activeCategory === 'number'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Smartphone className="w-4 h-4 shrink-0" />
            <span>Achat Numéro</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeCategory === 'email'}
            onClick={() => {
              setActiveCategory('email');
              setFeedback(null);
            }}
            className={`flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-xs sm:text-sm font-bold transition whitespace-nowrap cursor-pointer min-h-[40px] ${
              activeCategory === 'email'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Mail className="w-4 h-4 shrink-0" />
            <span>Achat Email</span>
          </button>
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`rounded-2xl p-4 border flex items-start gap-3 text-xs sm:text-sm ${
            feedback.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
              : 'bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
          }`}
        >
          {feedback.type === 'success' ? (
            <ShieldCheck className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
          ) : (
            <AlertCircle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
          )}
          <div className="flex-1 font-medium">{feedback.text}</div>
        </div>
      )}

      {/* Main 2-Column Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Configurator (7 cols) */}
        <form
          onSubmit={handleSubmitOrder}
          className="lg:col-span-7 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-6 shadow-xs"
        >
          {/* TAB 1: BUY VIRTUAL NUMBER */}
          {activeCategory === 'number' && (
            <>
              {/* Step 1: Select Application */}
              <div className="space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <label className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    1. Application ou service à vérifier ({apps.length})
                  </label>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setPopularOnly((v) => !v)}
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition cursor-pointer flex items-center gap-1 ${
                        popularOnly
                          ? 'bg-amber-50 dark:bg-amber-950/60 border-amber-400 text-amber-700 dark:text-amber-300'
                          : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <Sparkles className="w-3 h-3" />
                      <span>Populaires</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => loadCatalog(true)}
                      disabled={isLoadingCatalog}
                      title="Actualiser le catalogue"
                      className="p-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-indigo-600 cursor-pointer"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${isLoadingCatalog ? 'animate-spin' : ''}`} />
                    </button>
                  </div>
                </div>

                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={appSearch}
                    onChange={(e) => setAppSearch(e.target.value)}
                    placeholder="Rechercher WhatsApp, Telegram, TikTok, Instagram, Google, PayPal..."
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl pl-9 pr-3 py-2.5 text-xs sm:text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                {isLoadingCatalog && apps.length === 0 ? (
                  <div className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                    Chargement des applications en direct...
                  </div>
                ) : filteredApps.length === 0 ? (
                  <div className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                    Aucune application trouvée pour « {appSearch} ».
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-60 overflow-y-auto pr-1">
                    {filteredApps.map((app) => {
                      const active = selectedApp?.id === app.id;
                      return (
                        <button
                          key={app.id}
                          type="button"
                          onClick={() => setSelectedApp(app)}
                          className={`flex flex-col justify-between px-3 py-2.5 rounded-xl border text-left transition cursor-pointer min-h-[56px] ${
                            active
                              ? 'bg-indigo-50 dark:bg-indigo-950/70 border-indigo-600 text-indigo-800 dark:text-indigo-200'
                              : 'bg-slate-50/70 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700/80 text-slate-700 dark:text-slate-200 hover:border-slate-300 dark:hover:border-slate-600'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1.5 w-full">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <TelecomBrandIcon name={`${app.id} ${app.name}`} className="w-5 h-5 rounded-[6px] shrink-0 shadow-2xs" />
                              <span className="text-xs font-bold truncate">{app.name}</span>
                            </div>
                            {app.popular && (
                              <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/60 text-amber-700 dark:text-amber-300 shrink-0">
                                TOP
                              </span>
                            )}
                          </div>
                          <div className="flex items-center justify-between gap-1 mt-1 text-[11px] tabular-nums-data">
                            <span className="text-emerald-600 dark:text-emerald-400 font-semibold font-mono">
                              dès {formatCurrency(app.fromPriceUSD, currency)}
                            </span>
                            <span className="text-slate-400 text-[10px]">{app.countries} pays</span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Step 2: Select Country & Live Price */}
              <div className="border-t border-slate-100 dark:border-slate-800 pt-5 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <label className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    2. Pays du numéro {selectedApp ? `pour ${selectedApp.name}` : ''}
                  </label>
                  <div className="flex items-center gap-2">
                    <div className="relative w-full sm:w-52">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={countrySearch}
                        onChange={(e) => setCountrySearch(e.target.value)}
                        placeholder="Filtrer un pays (CM, FR, US...)"
                        className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl pl-8 pr-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                    </div>
                    {selectedApp && (
                      <button
                        type="button"
                        onClick={() => fetchAppCountries(selectedApp.id, true)}
                        disabled={isLoadingCountries}
                        title="Actualiser les pays et stocks"
                        className="p-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-indigo-600 cursor-pointer"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${isLoadingCountries ? 'animate-spin' : ''}`} />
                      </button>
                    )}
                  </div>
                </div>

                {isLoadingCountries ? (
                  <div className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                    Vérification des stocks et tarifs en direct...
                  </div>
                ) : filteredCountries.length === 0 ? (
                  <div className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                    Aucun pays disponible pour cette sélection.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-60 overflow-y-auto pr-1">
                    {filteredCountries.map((c) => {
                      const active = selectedCountry?.country === c.country;
                      return (
                        <button
                          key={c.country}
                          type="button"
                          disabled={!c.available}
                          onClick={() => setSelectedCountry(c)}
                          className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border text-left transition min-h-[52px] ${
                            !c.available
                              ? 'opacity-50 cursor-not-allowed bg-slate-100 dark:bg-slate-800/30 border-slate-200 dark:border-slate-800 text-slate-400'
                              : active
                              ? 'bg-indigo-50 dark:bg-indigo-950/70 border-indigo-600 text-indigo-800 dark:text-indigo-200 cursor-pointer'
                              : 'bg-slate-50/70 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700/80 text-slate-700 dark:text-slate-200 hover:border-slate-300 cursor-pointer'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="text-[11px] font-mono font-bold px-1.5 py-0.5 rounded bg-slate-200/80 dark:bg-slate-700 text-slate-700 dark:text-slate-200 shrink-0">
                                {c.country}
                              </span>
                              <span className="text-xs font-bold truncate">{c.name}</span>
                            </div>
                            <div className="text-[10px] mt-1 flex items-center gap-2 text-slate-500 dark:text-slate-400">
                              <span>{c.available ? 'En stock' : 'Rupture'}</span>
                              {typeof c.successRate === 'number' && c.successRate > 0 && (
                                <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                                  · {Math.round(c.successRate)}% succès
                                </span>
                              )}
                            </div>
                          </div>
                          <span className="text-xs font-mono font-bold text-emerald-600 dark:text-emerald-400 shrink-0 tabular-nums-data">
                            {formatCurrency(c.priceUSD, currency)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}

                <label className="flex items-center gap-2.5 pt-1 text-xs text-slate-600 dark:text-slate-300 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={acceptHigher}
                    onChange={(e) => setAcceptHigher(e.target.checked)}
                    className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  <span>
                    Accepter automatiquement une ligne alternative fiable si la ligne standard est saturée
                  </span>
                </label>
              </div>
            </>
          )}

          {/* TAB 2: BUY EMAIL */}
          {activeCategory === 'email' && (
            <>
              <div className="space-y-3">
                <label
                  htmlFor="telecom-email-site-select"
                  className="block text-sm font-bold text-slate-900 dark:text-slate-100"
                >
                  1. Site ou application cible pour cet email
                </label>
                <div className="relative flex items-center gap-2">
                  <TelecomBrandIcon
                    name={useCustomSiteInput ? customSiteInput : selectedSite}
                    className="w-7 h-7 rounded-lg shrink-0 shadow-2xs"
                  />
                  <div className="relative flex-1 min-w-0">
                  <select
                    id="telecom-email-site-select"
                    value={
                      useCustomSiteInput
                        ? '__custom__'
                        : emailSites.some((s) => s.site.toLowerCase() === selectedSite.toLowerCase())
                        ? emailSites.find((s) => s.site.toLowerCase() === selectedSite.toLowerCase())!.site
                        : '__custom__'
                    }
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val === '__custom__') {
                        setUseCustomSiteInput(true);
                        if (!customSiteInput.trim()) {
                          setCustomSiteInput(selectedSite);
                        }
                      } else {
                        setUseCustomSiteInput(false);
                        setSelectedSite(val);
                        setCustomSiteInput(val);
                      }
                    }}
                    className="w-full min-h-[44px] appearance-none bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl pl-3.5 pr-10 py-2.5 text-sm font-semibold text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer"
                  >
                    {emailSites.map((preset) => (
                      <option
                        key={preset.site}
                        value={preset.site}
                        className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                      >
                        {preset.label} ({preset.site})
                      </option>
                    ))}
                    <option
                      value="__custom__"
                      className="bg-white dark:bg-slate-900 text-indigo-700 dark:text-indigo-300 font-semibold"
                    >
                      Autre site / domaine personnalisé...
                    </option>
                  </select>
                  <ChevronDown className="w-4 h-4 text-slate-400 pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2" />
                  </div>
                </div>

                {(useCustomSiteInput ||
                  !emailSites.some((s) => s.site.toLowerCase() === selectedSite.toLowerCase())) && (
                  <div className="flex flex-col sm:flex-row gap-2 pt-1">
                    <input
                      id="telecom-email-custom-site-input"
                      type="text"
                      value={customSiteInput}
                      onChange={(e) => setCustomSiteInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          const clean = customSiteInput.trim().toLowerCase();
                          if (clean) {
                            setSelectedSite(clean);
                            fetchEmailDomains(clean, true);
                          }
                        }
                      }}
                      placeholder="Entrez le domaine cible (ex: github.com, netflix.com)"
                      className="flex-1 min-h-[44px] bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const clean = customSiteInput.trim().toLowerCase();
                        if (clean) {
                          setSelectedSite(clean);
                          fetchEmailDomains(clean, true);
                        }
                      }}
                      className="min-h-[44px] px-4 py-2.5 rounded-xl bg-slate-900 dark:bg-slate-700 text-white text-xs sm:text-sm font-bold hover:opacity-90 transition cursor-pointer whitespace-nowrap"
                    >
                      Vérifier domaines
                    </button>
                  </div>
                )}
              </div>

              <div className="border-t border-slate-100 dark:border-slate-800 pt-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="telecom-email-domain-select"
                    className="text-sm font-bold text-slate-900 dark:text-slate-100"
                  >
                    2. Domaine email disponible ({emailDomains.length})
                  </label>
                  <button
                    type="button"
                    onClick={() => fetchEmailDomains(selectedSite, true)}
                    disabled={isLoadingDomains}
                    className="min-h-[40px] px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-indigo-600 inline-flex items-center gap-1.5 cursor-pointer"
                    title="Actualiser les domaines"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isLoadingDomains ? 'animate-spin' : ''}`} />
                    <span className="hidden sm:inline">Actualiser</span>
                  </button>
                </div>

                {isLoadingDomains ? (
                  <div className="min-h-[44px] flex items-center px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs text-slate-500 dark:text-slate-400">
                    Chargement des domaines disponibles pour {selectedSite}...
                  </div>
                ) : emailDomains.length === 0 ? (
                  <div className="min-h-[44px] flex items-center px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs text-slate-500 dark:text-slate-400">
                    Aucun domaine disponible actuellement pour {selectedSite}. Essayez un autre site cible.
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div className="relative">
                      <select
                        id="telecom-email-domain-select"
                        value={selectedDomain?.domain || ''}
                        onChange={(e) => {
                          const found = emailDomains.find((d) => d.domain === e.target.value) || null;
                          setSelectedDomain(found);
                        }}
                        className="w-full min-h-[44px] appearance-none bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl pl-3.5 pr-10 py-2.5 text-sm font-semibold text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer tabular-nums-data"
                      >
                        {emailDomains.map((dom) => {
                          const outOfStock = dom.available <= 0;
                          const popLabel = dom.popular ? ' ★' : '';
                          return (
                            <option
                              key={dom.domain}
                              value={dom.domain}
                              disabled={outOfStock}
                              className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                            >
                              @{dom.domain}{popLabel} — {formatCurrency(dom.priceUSD, currency)} ·{' '}
                              {dom.available > 0 ? `${dom.available} en stock` : 'Rupture'}
                            </option>
                          );
                        })}
                      </select>
                      <ChevronDown className="w-4 h-4 text-slate-400 pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2" />
                    </div>

                    {selectedDomain && (
                      <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums-data">
                        <span>
                          Domaine sélectionné :{' '}
                          <strong className="font-mono text-slate-800 dark:text-slate-200">
                            @{selectedDomain.domain}
                          </strong>{' '}
                          · {selectedDomain.available > 0 ? `${selectedDomain.available} en stock` : 'Rupture'}
                        </span>
                        <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                          {formatCurrency(selectedDomain.priceUSD, currency)}
                        </span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </>
          )}

          {/* Optional note & Checkout CTA */}
          <div className="border-t border-slate-100 dark:border-slate-800 pt-5 space-y-4">
            <div>
              <label
                htmlFor="telecom-custom-note"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Libellé personnel / Mémo (optionnel)
              </label>
              <input
                id="telecom-custom-note"
                type="text"
                value={customNote}
                onChange={(e) => setCustomNote(e.target.value)}
                placeholder="Ex : Compte client boutique, projet pub..."
                className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2">
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Total à payer {vipDiscountPercent > 0 ? `(VIP -${vipDiscountPercent}% inclus)` : ''}
                </div>
                <div className="flex items-baseline gap-2 mt-0.5 tabular-nums-data">
                  <span className="text-2xl font-extrabold text-slate-900 dark:text-white">
                    {finalPriceUSD > 0 ? formatCurrency(finalPriceUSD, currency) : '—'}
                  </span>
                  {vipDiscountPercent > 0 && basePriceUSD > finalPriceUSD && (
                    <span className="text-xs line-through text-slate-400">
                      {formatCurrency(basePriceUSD, currency)}
                    </span>
                  )}
                </div>
              </div>

              {currentUser && !hasEnoughBalance ? (
                <button
                  type="button"
                  onClick={() => onOpenDeposit(Math.max(0, finalPriceUSD - balanceUSD))}
                  className="flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-sm font-bold transition cursor-pointer min-h-[44px] whitespace-nowrap"
                >
                  <IconWalletGold className="w-4 h-4" />
                  <span>Recharger mon solde</span>
                </button>
              ) : (
                <button
                  id="telecom-submit-order-btn"
                  type="submit"
                  disabled={isSubmitting || finalPriceUSD <= 0}
                  className="flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold shadow-xs transition cursor-pointer disabled:opacity-60 min-h-[44px] whitespace-nowrap"
                >
                  {isSubmitting ? (
                    <RefreshCw className="w-4 h-4 animate-spin" />
                  ) : (
                    <ShoppingBag className="w-4 h-4" />
                  )}
                  <span>
                    {currentUser
                      ? isSubmitting
                        ? 'Attribution en cours...'
                        : activeCategory === 'number'
                        ? 'Acheter ce numéro'
                        : 'Acheter cet email'
                      : 'Se connecter pour acheter'}
                  </span>
                </button>
              )}
            </div>
          </div>
        </form>

        {/* Right Summary & Live Inbox / Lifecycle Actions (5 cols) */}
        <div className="lg:col-span-5 space-y-5">
          {/* Order Summary Card */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-4 shadow-xs">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Récapitulatif en direct
              </h2>
              <span className="text-xs font-mono font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums-data">
                Solde : {formatCurrency(balanceUSD, currency)}
              </span>
            </div>

            <div className="space-y-2.5 text-xs border-t border-slate-100 dark:border-slate-800 pt-3">
              <div className="flex items-center justify-between gap-3">
                <span className="text-slate-500 dark:text-slate-400">Sélection</span>
                <span className="font-semibold text-slate-900 dark:text-slate-100 text-right">
                  {selectionSummary.title}
                </span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-slate-500 dark:text-slate-400">
                  {activeCategory === 'number' ? 'Pays' : 'Site cible'}
                </span>
                <span className="font-semibold text-slate-900 dark:text-slate-100 text-right">
                  {selectionSummary.zone}
                </span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-slate-500 dark:text-slate-400">Type</span>
                <span className="font-semibold text-slate-900 dark:text-slate-100 text-right">
                  {selectionSummary.plan}
                </span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-slate-500 dark:text-slate-400">Réception</span>
                <span className="font-semibold text-emerald-600 dark:text-emerald-400 text-right">
                  {apiConnected ? 'Automatique en temps réel' : 'En attente de liaison'}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400 border-t border-slate-100 dark:border-slate-800 pt-3">
              <IconEncryptedLock className="w-3.5 h-3.5 shrink-0 text-slate-500" />
              <span>Remboursement automatique sur votre solde si aucun code n&apos;est reçu.</span>
            </div>
          </div>

          {/* Active & Historical Purchases / Live Inbox */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-4 shadow-xs">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Inbox className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                <span>Mes Numéros &amp; Emails</span>
              </h2>
              <span className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums-data">
                {orders.length}
              </span>
            </div>

            {orders.length === 0 ? (
              <div className="py-8 text-center space-y-2 border-t border-slate-100 dark:border-slate-800">
                <Globe className="w-8 h-8 text-slate-300 dark:text-slate-700 mx-auto" />
                <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Aucun achat pour le moment
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 max-w-xs mx-auto">
                  Vos numéros virtuels avec codes SMS en direct et vos adresses emails apparaîtront ici immédiatement après achat.
                </p>
              </div>
            ) : (
              <div className="space-y-4 max-h-[560px] overflow-y-auto pr-1 divide-y divide-slate-100 dark:divide-slate-800">
                {orders.map((ord) => {
                  const isWaiting = ord.status === 'Actif' || ord.status === 'En attente API';
                  const isNumber = ord.category === 'number';
                  const isEmail = ord.category === 'email';
                  const countdown = isWaiting ? formatRemainingTime(ord.expiresAt, nowTick) : null;
                  const statusTone =
                    ord.status === 'Livré'
                      ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                      : ord.status === 'Annulé' || ord.status === 'Expiré'
                      ? 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-700'
                      : 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800';

                  return (
                    <div key={ord.id} className="pt-3.5 first:pt-0 space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                            {ord.title}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 flex flex-wrap items-center gap-1.5">
                            <span className="font-mono">#{ord.id}</span>
                            <span className={`px-1.5 py-0.5 rounded border text-[10px] font-bold ${statusTone}`}>
                              {ord.status}
                            </span>
                            <span className="tabular-nums-data font-mono">
                              {formatCurrency(ord.amountUSD, currency)}
                            </span>
                            {countdown && (
                              <span className="inline-flex items-center gap-1 text-[10px] text-amber-600 dark:text-amber-400 font-mono">
                                <Clock className="w-3 h-3" />
                                {countdown}
                              </span>
                            )}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRefreshOrder(ord, false)}
                          disabled={busyActionKey === `refresh-${ord.id}`}
                          className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 transition cursor-pointer shrink-0"
                          title="Actualiser les codes reçus"
                        >
                          <RefreshCw
                            className={`w-3 h-3 ${busyActionKey === `refresh-${ord.id}` ? 'animate-spin' : ''}`}
                          />
                          <span>Actualiser</span>
                        </button>
                      </div>

                      {/* Assigned Phone Number or Email Address */}
                      {ord.assignedValue ? (
                        <div className="flex items-center justify-between gap-2 bg-slate-50 dark:bg-slate-800/80 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs">
                          <span className="font-mono font-bold text-slate-900 dark:text-slate-100 truncate select-all">
                            {ord.assignedValue}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleCopy(ord.assignedValue!, `val-${ord.id}`)}
                            className="text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1 text-[11px] font-semibold cursor-pointer shrink-0"
                          >
                            {copiedKey === `val-${ord.id}` ? (
                              <Check className="w-3 h-3" />
                            ) : (
                              <Copy className="w-3 h-3" />
                            )}
                            <span>{copiedKey === `val-${ord.id}` ? 'Copié' : 'Copier'}</span>
                          </button>
                        </div>
                      ) : (
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                          <Lock className="w-3 h-3 shrink-0" />
                          <span>En attente d&apos;attribution de la ligne...</span>
                        </div>
                      )}

                      {/* Received OTP Code Highlight */}
                      {ord.smsCode && (
                        <div className="flex items-center justify-between gap-2 bg-emerald-50 dark:bg-emerald-950/40 px-3 py-2 rounded-xl border border-emerald-200 dark:border-emerald-800 text-xs">
                          <div className="flex items-center gap-1.5 text-emerald-800 dark:text-emerald-200 font-semibold">
                            <MessageSquare className="w-3.5 h-3.5 shrink-0" />
                            <span>Code OTP :</span>
                            <span className="font-mono font-extrabold text-sm tracking-wider select-all">
                              {ord.smsCode}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleCopy(ord.smsCode!, `sms-${ord.id}`)}
                            className="text-emerald-700 dark:text-emerald-300 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                          >
                            {copiedKey === `sms-${ord.id}` ? (
                              <Check className="w-3 h-3" />
                            ) : (
                              <Copy className="w-3 h-3" />
                            )}
                            <span>{copiedKey === `sms-${ord.id}` ? 'Copié' : 'Copier'}</span>
                          </button>
                        </div>
                      )}

                      {/* Full SMS list for Numbers */}
                      {isNumber && Array.isArray(ord.smsMessages) && ord.smsMessages.length > 0 && (
                        <div className="space-y-1.5">
                          {ord.smsMessages.map((msg, idx) => (
                            <div
                              key={idx}
                              className="text-[11px] bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl p-2.5 text-slate-700 dark:text-slate-300"
                            >
                              {msg.text || `Code : ${msg.code}`}
                            </div>
                          ))}
                        </div>
                      )}

                      {/* Full Email Message & Verification Link */}
                      {isEmail && ord.emailMessage && (
                        <div className="bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl p-3 space-y-2 text-[11px]">
                          {ord.emailMessage.from && (
                            <div className="text-slate-500 dark:text-slate-400">
                              <span className="font-semibold">De :</span> {ord.emailMessage.from}
                            </div>
                          )}
                          {ord.emailMessage.subject && (
                            <div className="font-bold text-slate-900 dark:text-slate-100">
                              {ord.emailMessage.subject}
                            </div>
                          )}
                          {ord.emailMessage.text && (
                            <div className="text-slate-700 dark:text-slate-300 whitespace-pre-wrap break-words max-h-28 overflow-y-auto">
                              {ord.emailMessage.text}
                            </div>
                          )}
                          {isSafeHttpUrl(ord.emailMessage.verification_link) && (
                            <a
                              href={sanitizeSafeHttpUrl(ord.emailMessage.verification_link) || '#'}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 text-white font-bold hover:bg-indigo-700 transition"
                            >
                              <ExternalLink className="w-3 h-3" />
                              <span>Ouvrir le lien de vérification</span>
                            </a>
                          )}
                        </div>
                      )}

                      {/* Legacy eSIM details if any */}
                      {ord.activationCode && (
                        <div className="text-[11px] font-mono bg-slate-50 dark:bg-slate-800/70 p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 space-y-1 text-slate-700 dark:text-slate-300">
                          {ord.smdpAddress && <div>SM-DP+ : {ord.smdpAddress}</div>}
                          <div>Activation : {ord.activationCode}</div>
                        </div>
                      )}

                      {/* Lifecycle Action Buttons */}
                      {(isNumber || isEmail) && ord.status !== 'Annulé' && (
                        <div className="flex flex-wrap items-center gap-1.5 pt-1">
                          {isNumber && isWaiting && !ord.smsCode && (
                            <button
                              type="button"
                              onClick={() => handleOrderAction(ord, 'switch')}
                              disabled={busyActionKey !== null}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:border-indigo-500 cursor-pointer disabled:opacity-50"
                            >
                              <ArrowLeftRight className="w-3 h-3" />
                              <span>Changer ligne</span>
                            </button>
                          )}

                          {isNumber && ord.smsCode && (
                            <button
                              type="button"
                              onClick={() => handleOrderAction(ord, 'resend')}
                              disabled={busyActionKey !== null}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:border-indigo-500 cursor-pointer disabled:opacity-50"
                            >
                              <RotateCcw className="w-3 h-3" />
                              <span>Nouveau SMS</span>
                            </button>
                          )}

                          {isEmail && (ord.status === 'Livré' || Boolean(ord.smsCode)) && (
                            <button
                              type="button"
                              onClick={() => handleOrderAction(ord, 'reuse')}
                              disabled={busyActionKey !== null}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/50 text-[11px] font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 cursor-pointer disabled:opacity-50"
                            >
                              <RotateCcw className="w-3 h-3" />
                              <span>Réutiliser</span>
                            </button>
                          )}

                          {isWaiting && (
                            <button
                              type="button"
                              onClick={() => handleOrderAction(ord, 'cancel')}
                              disabled={busyActionKey !== null}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-[11px] font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-100 cursor-pointer disabled:opacity-50"
                            >
                              <XCircle className="w-3 h-3" />
                              <span>Annuler &amp; Rembourser</span>
                            </button>
                          )}

                          {ord.status === 'Actif' && Boolean(ord.smsCode) && (
                            <button
                              type="button"
                              onClick={() => handleOrderAction(ord, 'finish')}
                              disabled={busyActionKey !== null}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 cursor-pointer disabled:opacity-50"
                            >
                              <CheckCircle2 className="w-3 h-3" />
                              <span>Terminer</span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

function hasActiveOrWaiting(orders: TelecomOrderRecord[]): boolean {
  return orders.some(
    (o) =>
      (o.category === 'number' || o.category === 'email') &&
      (o.status === 'Actif' || o.status === 'En attente API')
  );
}
