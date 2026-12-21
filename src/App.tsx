import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Header } from './components/Header';
import { NewOrderTab } from './components/NewOrderTab';
import { OrdersTab } from './components/OrdersTab';
import { ServicesCatalogTab } from './components/ServicesCatalogTab';
import { AddFundsTab } from './components/AddFundsTab';
import { ReferralTab } from './components/ReferralTab';
import { LoyaltyTab } from './components/LoyaltyTab';
import { FreeTrialFacebookModal } from './components/FreeTrialFacebookModal';
import { AIOptimizerTab } from './components/AIOptimizerTab';
import { ResellerAPITab } from './components/ResellerAPITab';
import { AnalyticsTab } from './components/AnalyticsTab';
import { SupportTab } from './components/SupportTab';
import { VirtualTelecomTab } from './components/VirtualTelecomTab';
import { VirtualCardsTab } from './components/VirtualCardsTab';
import { AdminDashboard } from './components/AdminDashboard';
import { InvoiceModal } from './components/InvoiceModal';
import { AuthModal } from './components/AuthModal';
import { ApkDownloadModal } from './components/ApkDownloadModal';
import { SplashScreen } from './components/SplashScreen';
import { FloatingNotifications } from './components/FloatingNotifications';
import { WhatsAppFloatingButton } from './components/WhatsAppFloatingButton';
import { FloatingAIAssistant } from './components/FloatingAIAssistant';
import { MaleAIIcon } from './components/MaleAIIcon';
import { InteractiveTour } from './components/InteractiveTour';
import { LandingPageTab } from './components/LandingPageTab';
import { TranslationModal } from './components/TranslationModal';
import { DeviceSyncModal } from './components/DeviceSyncModal';
import {
  checkServerSession,
  checkServerSessionStatus,
  claimDeviceSyncSession,
  persistActiveSessionAcrossDevices,
} from './services/deviceSyncService';
import { initGoogleTranslate, getSavedLanguage } from './services/translationService';
import { INITIAL_SERVICES } from './data/servicesData';
import { playNotificationSound } from './lib/sound';
import { formatCurrency } from './lib/formatters';
import { getVIPDiscountStatus } from './lib/loyaltyDiscount';
import { useTheme } from './lib/theme';
import { canonicalizeAndDeduplicateTransactions } from './lib/transactionUtils';
import { getPhoneVariants, resolveEffectiveUserRole, isSuperAdminAccount, isSuperAdminIdentity } from './lib/subAdminUtils';
import { registerServiceWorker } from './services/pushNotificationService';
import { syncDocumentSeo } from './lib/seo';
import {
  authFetch,
  clearInMemoryAuthTokens,
  exchangeFirebaseUserForServerSession,
  getInMemorySessionToken,
} from './lib/authSession';
import {
  auth,
  signOut,
  onAuthStateChanged,
  db,
  doc,
  onSnapshot,
  setDoc,
  getDoc,
  collection,
  query,
  where,
  addDoc,
  updateDoc,
  handleFirestoreError,
  OperationType,
} from './firebase';
import {
  SMMService,
  SMMOrder,
  Currency,
  WalletTransaction,
  SupportTicket,
  ProviderAPIStatus,
  UserAccount,
  FloatingNotification,
} from './types';
import { ArrowRight, Zap, LayoutGrid, ClipboardList, Smartphone, ShieldCheck, Plus } from 'lucide-react';
import {
  IconQuickOrder,
  IconCatalogGrid,
  IconWalletGold,
  IconReferralGift,
  IconSupportHeadset,
  IconAdminVault,
  IconRefillShield,
  IconEncryptedLock,
  IconSimMailVault,
  IconBankCard,
  IconDepositPlus,
} from './components/ThiBoostIcons';
import { BrandLogo } from './components/BrandLogo';

// Check if running in installed mobile app context (Android APK, PWA standalone, or iOS Home Screen Web App)
const checkIsInstalledMobileApp = (): boolean => {
  if (typeof window === 'undefined') return false;
  try {
    // 1. iOS Safari standalone mode (Add to Home Screen)
    if ((window.navigator as any)?.standalone === true) {
      return true;
    }
    // 2. Android / standard standalone display mode (PWA / APK Webview)
    if (
      window.matchMedia?.('(display-mode: standalone)').matches ||
      window.matchMedia?.('(display-mode: fullscreen)').matches
    ) {
      return true;
    }
    // 3. App query flags passed by APK wrapper or PWA shortcut
    const params = new URLSearchParams(window.location.search);
    if (
      params.get('source') === 'app' ||
      params.get('source') === 'apk' ||
      params.get('platform') === 'apk' ||
      params.get('platform') === 'ios' ||
      params.get('mode') === 'app'
    ) {
      return true;
    }
    // 4. Android APK WebView referrer
    if (typeof document !== 'undefined' && document.referrer?.startsWith('android-app://')) {
      return true;
    }
  } catch {
    // ignore
  }
  return false;
};

// Helpers for User-Centric Local Storage Persistence
// (Preserves user transactions & orders locally on user devices so they never disappear even if pruned from central DB)
import { getUserLocalTransactions, saveUserLocalTransactions } from './lib/transactionUtils';
export { getUserLocalTransactions, saveUserLocalTransactions };

export const getUserLocalOrders = (uid?: string): SMMOrder[] => {
  try {
    const key = uid ? `thiboost_user_orders_${uid}` : 'thiboost_orders_cache';
    const raw = localStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
    const fallback = localStorage.getItem('thiboost_orders_cache');
    if (fallback) {
      const parsed = JSON.parse(fallback);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch (e) {}
  return [];
};

export const saveUserLocalOrders = (uid: string | undefined, ordersList: SMMOrder[]) => {
  try {
    const key = uid ? `thiboost_user_orders_${uid}` : 'thiboost_orders_cache';
    localStorage.setItem(key, JSON.stringify(ordersList));
    localStorage.setItem('thiboost_orders_cache', JSON.stringify(ordersList));
  } catch (e) {}
};

const ACTIVE_TAB_STORAGE_KEY = 'thiboost_active_tab';
const VALID_APP_TABS = new Set([
  'landing',
  'new-order',
  'orders',
  'services',
  'telecom-shop',
  'virtual-cards',
  'wallet',
  'loyalty',
  'referral',
  'ai-optimizer',
  'api-reseller',
  'analytics',
  'support',
  'admin',
]);

const getInitialActiveTab = (): string => {
  if (typeof window === 'undefined') return 'new-order';
  try {
    const params = new URLSearchParams(window.location.search);
    const tabParam = params.get('tab');
    if (tabParam && VALID_APP_TABS.has(tabParam) && tabParam !== 'admin') {
      return tabParam === 'landing' ? 'new-order' : tabParam;
    }
    const sessionTab = sessionStorage.getItem(ACTIVE_TAB_STORAGE_KEY);
    if (sessionTab && VALID_APP_TABS.has(sessionTab) && sessionTab !== 'landing') {
      return sessionTab;
    }
    const localTab = localStorage.getItem(ACTIVE_TAB_STORAGE_KEY);
    if (localTab && VALID_APP_TABS.has(localTab) && localTab !== 'landing') {
      return localTab;
    }
  } catch {
    // ignore storage errors
  }
  return 'new-order';
};

export default function App() {
  const { isDark, toggleTheme, dayThemeConfig } = useTheme();
  const [activeTab, setActiveTab] = useState<string>(() => getInitialActiveTab());
  const [currency, setCurrency] = useState<Currency>('XAF');
  const [lang, setLang] = useState<string>(() => getSavedLanguage());
  const [isTranslationModalOpen, setIsTranslationModalOpen] = useState(false);

  // Silently remember current tab so page refreshes stay on the active page & sync SEO tags
  useEffect(() => {
    try {
      sessionStorage.setItem(ACTIVE_TAB_STORAGE_KEY, activeTab);
      localStorage.setItem(ACTIVE_TAB_STORAGE_KEY, activeTab);
    } catch {
      // ignore storage errors
    }
    syncDocumentSeo(activeTab, lang);
  }, [activeTab, lang]);

  // Initialize multilingual translation engine on app startup & listen for sync events
  useEffect(() => {
    initGoogleTranslate();

    const handleLangSync = (e: any) => {
      if (e.detail?.lang) {
        setLang(e.detail.lang);
      }
    };
    window.addEventListener('thiboost_language_changed', handleLangSync);
    return () => {
      window.removeEventListener('thiboost_language_changed', handleLangSync);
    };
  }, []);

  // Authentication State
  const [currentUser, setCurrentUser] = useState<UserAccount | null>(null);
  const [authHydrated, setAuthHydrated] = useState<boolean>(false);
  const [isClaimingSync, setIsClaimingSync] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return Boolean(new URLSearchParams(window.location.search).get('sync')?.trim());
    } catch {
      return false;
    }
  });
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'signin' | 'signup' | 'reset_secret'>('signup');
  const [pendingAuthTab, setPendingAuthTab] = useState<string | null>(null);
  const [tabSessionKey, setTabSessionKey] = useState<number>(0);

  // Interactive Guided Tour State (react-joyride)
  const [runTour, setRunTour] = useState<boolean>(false);

  // Welcome Trial & Referral Modals
  const [isTrialModalOpen, setIsTrialModalOpen] = useState(false);
  const [isApkModalOpen, setIsApkModalOpen] = useState(false);
  const [isDeviceSyncModalOpen, setIsDeviceSyncModalOpen] = useState(false);
  const [deviceSyncInitialTab, setDeviceSyncInitialTab] = useState<'share' | 'claim'>('share');
  // Splash screen with spinning logo only runs in installed mobile apps (iOS & Android APK), never on the web app
  const [showSplashScreen, setShowSplashScreen] = useState<boolean>(() => checkIsInstalledMobileApp());
  const [referralBannerNotice, setReferralBannerNotice] = useState<string | null>(null);
  const [isLoadingServices, setIsLoadingServices] = useState<boolean>(false);

  // Application Data States (Pre-populated from local user storage for instant display)
  const [services, setServices] = useState<SMMService[]>(INITIAL_SERVICES);
  const [orders, setOrders] = useState<SMMOrder[]>(() => getUserLocalOrders());
  const [balanceUSD, setBalanceUSD] = useState<number>(0.0);
  const [transactions, setTransactions] = useState<WalletTransaction[]>(() => getUserLocalTransactions());
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [providerStatus, setProviderStatus] = useState<ProviderAPIStatus | null>(null);
  const [syncingProvider, setSyncingProvider] = useState(false);
  const prevBalanceUSDRef = useRef<number | null>(null);

  // Navigation & Modal triggers
  const [preSelectedServiceId, setPreSelectedServiceId] = useState<number | null>(null);
  const [catalogSelectionTimestamp, setCatalogSelectionTimestamp] = useState<number>(0);
  const [invoiceTxn, setInvoiceTxn] = useState<WalletTransaction | null>(null);
  const [depositPrefillFCFA, setDepositPrefillFCFA] = useState<number | null>(null);
  const [depositContextNote, setDepositContextNote] = useState<string | null>(null);
  const [reorderRequest, setReorderRequest] = useState<{
    serviceId: number;
    link: string;
    quantity: number;
    comments?: string;
    timestamp: number;
  } | null>(null);

  // VIP Discount Status calculation (>10 recharges in last 2 months = 25% discount, or admin privileged VIP)
  const vipStatus = React.useMemo(() => {
    return getVIPDiscountStatus(transactions, currentUser);
  }, [transactions, currentUser]);

  // Admin permissions check: ONLY phone account 681356639 is Master / Principal Admin
  const isSuperAdmin = isSuperAdminAccount(currentUser);
  const isSubAdmin = Boolean(currentUser && !isSuperAdmin && currentUser.role === 'sub_admin');
  const isAdmin = isSuperAdmin || isSubAdmin;

  // Filter services for non-admins based on admin-defined restrictions
  const visibleServices = React.useMemo(() => {
    if (!currentUser || isAdmin) return services;
    const restricted = Array.isArray(currentUser.restrictedServiceIds) ? currentUser.restrictedServiceIds : [];
    if (restricted.length === 0) return services;
    const restrictedSet = new Set(restricted);
    return services.filter((s) => !restrictedSet.has(s.id));
  }, [services, currentUser, isAdmin]);

  // Real-Time Floating Notifications & Audio state
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [notifications, setNotifications] = useState<FloatingNotification[]>([]);

  // Push Notification helper
  const pushNotification = useCallback(
    (notif: Omit<FloatingNotification, 'id' | 'timestamp' | 'read'>) => {
      const id = `notif-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
      const newNotif: FloatingNotification = {
        ...notif,
        id,
        timestamp: new Date().toISOString(),
        read: false,
      };

      setNotifications((prev) => [newNotif, ...prev]);

      // Play audio chime if enabled
      if (soundEnabled) {
        if (notif.type === 'deposit_success') {
          playNotificationSound('deposit');
        } else if (notif.type === 'order_completed') {
          playNotificationSound('order');
        } else if (notif.type === 'referral_bonus' || notif.type === 'trial_activated') {
          playNotificationSound('bonus');
        } else {
          playNotificationSound('info');
        }
      }

      // Auto-hide floating banner after 6.5s while keeping it in the notification center
      setTimeout(() => {
        setNotifications((prev) =>
          prev.map((n) => (n.id === id ? { ...n, read: true } : n))
        );
      }, 6500);
    },
    [soundEnabled]
  );

  const handleDismissNotification = (id: string) => {
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, read: true } : n))
    );
  };

  const handleClearAllNotifications = () => {
    setNotifications([]);
  };

  // Register Service Worker for Web Push notifications (runs in background even if app is closed)
  useEffect(() => {
    registerServiceWorker().catch((err) => {
      console.warn('[PWA] Service Worker registration notice:', err);
    });
  }, []);

  // Detect URL Tab and Referral Code (?tab=orders, ?ref=THIB123 or ?code=...)
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const tabParam = params.get('tab');
      if (tabParam && ['orders', 'new-order', 'services', 'telecom-shop', 'virtual-cards', 'wallet', 'referral', 'loyalty', 'support', 'ai-optimizer', 'analytics'].includes(tabParam)) {
        setActiveTab(tabParam);
      }

      const refCode = params.get('ref') || params.get('code');
      if (refCode && refCode.trim().length > 0) {
        const cleanRef = refCode.trim().toUpperCase();
        localStorage.setItem('thiboost_pending_referral', cleanRef);
        setReferralBannerNotice(`Vous êtes invité par le parrain [${cleanRef}] ! Profitez de 10% de bonus à chaque recharge.`);
      }

      // Multi-device sync: check if URL contains ?sync=CODE (from QR Code scan or direct link)
      const syncCode = params.get('sync');
      if (syncCode && syncCode.trim().length > 0) {
        claimDeviceSyncSession(syncCode)
          .then((syncedAccount) => {
            setCurrentUser(syncedAccount);
            setBalanceUSD(syncedAccount.walletBalanceUSD || 0);
            try {
              localStorage.setItem('thiboost_phone_user_session', JSON.stringify(syncedAccount));
            } catch (e) {}
            pushNotification({
              type: 'info',
              title: 'Téléphone Synchronisé ! 📲',
              message: `Votre compte (${syncedAccount.displayName || syncedAccount.phoneNumber}) a été synchronisé avec succès.`,
            });
            const cleanUrl = window.location.pathname;
            window.history.replaceState({}, document.title, cleanUrl);
          })
          .catch((err) => {
            console.warn('[Sync] Claim sync code error:', err);
          })
          .finally(() => {
            setIsClaimingSync(false);
          });
      }
    } catch (e) {
      console.warn('URL params parsing notice:', e);
      setIsClaimingSync(false);
    }
  }, [pushNotification]);

  // Listen for device synchronization modals and post-registration sync prompts
  useEffect(() => {
    const handleOpenDeviceSync = (e: any) => {
      setDeviceSyncInitialTab(e.detail?.initialTab || (currentUser ? 'share' : 'claim'));
      setIsDeviceSyncModalOpen(true);
    };

    const handleAccountRegistered = (e: any) => {
      const acc = e.detail;
      pushNotification({
        type: 'info',
        title: 'Compte Prêt pour votre Mobile ! 📲',
        message: `Votre compte (${acc?.displayName || acc?.phoneNumber}) est actif. Cliquez pour le synchroniser sur votre application mobile via QR Code.`,
      });
    };

    const handleOpenResetSecret = () => {
      setAuthModalMode('reset_secret');
      setIsAuthModalOpen(true);
    };

    window.addEventListener('thiboost_open_device_sync', handleOpenDeviceSync);
    window.addEventListener('thiboost_account_registered', handleAccountRegistered);
    window.addEventListener('thiboost_open_auth_reset_secret', handleOpenResetSecret);

    return () => {
      window.removeEventListener('thiboost_open_device_sync', handleOpenDeviceSync);
      window.removeEventListener('thiboost_account_registered', handleAccountRegistered);
      window.removeEventListener('thiboost_open_auth_reset_secret', handleOpenResetSecret);
    };
  }, [currentUser, pushNotification]);

  // Scroll to top whenever activeTab or tabSessionKey changes so the user always starts at the beginning of the section
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    if (document.documentElement) document.documentElement.scrollTop = 0;
    if (document.body) document.body.scrollTop = 0;
    const mainEl = document.querySelector('main');
    if (mainEl) mainEl.scrollTop = 0;
  }, [activeTab, tabSessionKey]);

  // Automatically open registration or login modal on app launch for any unauthenticated visitor
  useEffect(() => {
    if (!authHydrated || showSplashScreen || isClaimingSync) return;
    if (!currentUser && !isDeviceSyncModalOpen && !isTranslationModalOpen && !isAuthModalOpen) {
      let hasRememberedAccount = false;
      try {
        hasRememberedAccount = Boolean(localStorage.getItem('thiboost_last_login_identifier'));
      } catch {}
      setAuthModalMode(hasRememberedAccount ? 'signin' : 'signup');
      setIsAuthModalOpen(true);
    }
  }, [
    authHydrated,
    showSplashScreen,
    isClaimingSync,
    currentUser,
    isDeviceSyncModalOpen,
    isTranslationModalOpen,
    isAuthModalOpen,
  ]);

  // Launch interactive onboarding tour once authenticated & modal closed
  useEffect(() => {
    if (!authHydrated || showSplashScreen || !currentUser || isAuthModalOpen) return;
    const hasSeenTour = localStorage.getItem('thiboost_np_tour_completed');
    if (!hasSeenTour) {
      const timer = setTimeout(() => {
        setRunTour(true);
      }, 1200);
      return () => clearTimeout(timer);
    }
  }, [authHydrated, showSplashScreen, currentUser, isAuthModalOpen]);

  const handleStartTour = useCallback(() => {
    if (activeTab === 'landing') {
      setActiveTab('new-order');
      setTimeout(() => {
        setRunTour(true);
      }, 250);
    } else {
      setRunTour(true);
    }
  }, [activeTab]);

  const handleFinishTour = useCallback(() => {
    localStorage.setItem('thiboost_np_tour_completed', 'true');
    setRunTour(false);
  }, []);

  // Firebase Auth Listener
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (firebaseUser) {
        // Prevent a lingering Firebase Google user from overwriting an active Admin / phone / email HMAC session
        try {
          const activeTok = getInMemorySessionToken();
          let savedAdminCandidate: UserAccount | null = null;
          try {
            const rawSaved = localStorage.getItem('thiboost_phone_user_session');
            if (rawSaved) {
              const parsed = JSON.parse(rawSaved);
              if (
                parsed?.uid &&
                (parsed.role === 'admin' || parsed.role === 'sub_admin' || isSuperAdminIdentity(parsed))
              ) {
                savedAdminCandidate = parsed;
              }
            }
          } catch {}

          if (activeTok) {
            const { account: activeServerAccount, networkError } = await checkServerSessionStatus();
            if (
              activeServerAccount &&
              activeServerAccount.uid &&
              activeServerAccount.uid.toLowerCase() !== firebaseUser.uid.toLowerCase()
            ) {
              const keptRole: 'user' | 'admin' | 'sub_admin' =
                activeServerAccount.role === 'admin' && isSuperAdminIdentity(activeServerAccount)
                  ? 'admin'
                  : activeServerAccount.role === 'sub_admin'
                  ? 'sub_admin'
                  : await resolveEffectiveUserRole(activeServerAccount);
              const keptAccount: UserAccount = { ...activeServerAccount, role: keptRole };
              setCurrentUser(keptAccount);
              setBalanceUSD(Number(keptAccount.walletBalanceUSD || 0));
              setAuthHydrated(true);
              try {
                localStorage.setItem('thiboost_phone_user_session', JSON.stringify(keptAccount));
              } catch {}
              // Sign out the lingering Firebase user so it cannot hijack future reloads on mobile
              if (keptRole === 'admin' || keptRole === 'sub_admin') {
                signOut(auth).catch(() => {});
              }
              return;
            }
            if (
              networkError &&
              savedAdminCandidate &&
              savedAdminCandidate.uid.toLowerCase() !== firebaseUser.uid.toLowerCase()
            ) {
              setCurrentUser(savedAdminCandidate);
              setBalanceUSD(Number(savedAdminCandidate.walletBalanceUSD || 0));
              setAuthHydrated(true);
              return;
            }
          }
        } catch {}

        let pendingReferralCode: string | null = null;
        try {
          const rawRef = (localStorage.getItem('thiboost_pending_referral') || '').trim().toUpperCase();
          if (rawRef.length >= 3) pendingReferralCode = rawRef;
        } catch {}
        await exchangeFirebaseUserForServerSession(firebaseUser, pendingReferralCode).catch(() => {});
        const userDocRef = doc(db, 'users', firebaseUser.uid);
        let userSnap;
        try {
          userSnap = await getDoc(userDocRef);
        } catch (e) {
          console.warn('Firestore getDoc notice:', e);
        }

        let userData = userSnap?.exists() ? userSnap.data() : null;
        const isInternalPhone = Boolean(firebaseUser.email?.endsWith('@thiboost.user'));
        const extractedPhoneNum = isInternalPhone
          ? '+' + firebaseUser.email!.replace('phone_', '').replace('@thiboost.user', '')
          : (firebaseUser.phoneNumber || '');

        const resolvedRole = await resolveEffectiveUserRole({
          uid: firebaseUser.uid,
          email: isInternalPhone ? (userData?.email || null) : firebaseUser.email,
          phoneNumber: userData?.phoneNumber || extractedPhoneNum || null,
          role: userData?.role,
        });

        const isSuperAdmin = isSuperAdminAccount({
          uid: firebaseUser.uid,
          email: isInternalPhone ? (userData?.email || null) : firebaseUser.email,
          phoneNumber: userData?.phoneNumber || extractedPhoneNum || null,
          role: resolvedRole,
        });
        const isSubAdmin = !isSuperAdmin && resolvedRole === 'sub_admin';

        // Guaranteed sync: if user document does not exist in Firestore yet, provision it immediately
        if (!userData) {
          const generatedRefCode = `TB-${firebaseUser.uid.slice(0, 6).toUpperCase()}`;
          let pendingRef = '';
          try {
            pendingRef = (localStorage.getItem('thiboost_pending_referral') || '').trim().toUpperCase();
          } catch (e) {}

          const newUserData = {
            email: isInternalPhone ? '' : (firebaseUser.email || ''),
            phoneNumber: extractedPhoneNum,
            displayName: firebaseUser.displayName || (extractedPhoneNum ? `Membre ${extractedPhoneNum}` : (firebaseUser.isAnonymous ? 'Invité Sécurisé' : 'Utilisateur')),
            role: isSuperAdmin ? 'admin' : isSubAdmin ? 'sub_admin' : 'user',
            walletBalanceUSD: 0.0,
            referralCode: generatedRefCode,
            referredBy: pendingRef || null,
            referralEarningsUSD: 0.0,
            referralsCount: 0,
            referralHistory: [],
            isPhoneAuth: isInternalPhone,
            createdAt: new Date().toISOString(),
          };

          try {
            await setDoc(userDocRef, newUserData, { merge: true });
            userData = newUserData;
          } catch (err) {
            console.warn('Auto-provisioning user doc in Firestore note:', err);
          }
        }

        const initialBalance = userData?.walletBalanceUSD ?? 0.0;
        const initialRole: 'user' | 'admin' | 'sub_admin' = isSuperAdmin
          ? 'admin'
          : isSubAdmin
          ? 'sub_admin'
          : 'user';
        const userPhoneNum =
          userData?.phoneNumber ||
          extractedPhoneNum ||
          undefined;

        const account: UserAccount = {
          uid: firebaseUser.uid,
          email: isInternalPhone ? (userData?.email || null) : firebaseUser.email,
          phoneNumber: userPhoneNum,
          displayName:
            userData?.displayName ||
            (userPhoneNum ? `Membre ${userPhoneNum}` : (firebaseUser.displayName || (firebaseUser.isAnonymous ? 'Invité Sécurisé' : 'Utilisateur'))),
          role: initialRole,
          walletBalanceUSD: initialBalance,
          createdAt: new Date().toISOString(),
          isAnonymous: firebaseUser.isAnonymous,
          hasClaimedFbTrial: userData?.hasClaimedFbTrial || false,
          referralCode: userData?.referralCode,
          referredBy: userData?.referredBy,
          referralEarningsUSD: userData?.referralEarningsUSD,
          referralWithdrawableUSD: userData?.referralWithdrawableUSD !== undefined
            ? userData?.referralWithdrawableUSD
            : Math.max(0, (userData?.referralEarningsUSD || 0) - (userData?.referralTotalWithdrawnUSD || 0)),
          referralTotalWithdrawnUSD: userData?.referralTotalWithdrawnUSD || 0,
          referralWithdrawals: Array.isArray(userData?.referralWithdrawals) ? userData?.referralWithdrawals : [],
          referralHistory: Array.isArray(userData?.referralHistory) ? userData?.referralHistory : [],
          referralsCount: userData?.referralsCount || userData?.referralCount,
          isVIP: userData?.isVIP || false,
          vipGrantedByAdmin: userData?.vipGrantedByAdmin || false,
        };

        setCurrentUser(account);
        setBalanceUSD(initialBalance);
        setAuthHydrated(true);
        try {
          localStorage.setItem('thiboost_phone_user_session', JSON.stringify(account));
          persistActiveSessionAcrossDevices(account);
        } catch (e) {}
      } else {
        // Verify server session (cookie or per-tab token) before restoring local profile cache
        let parsedSaved: UserAccount | null = null;
        try {
          const savedPhoneSession = localStorage.getItem('thiboost_phone_user_session');
          if (savedPhoneSession) {
            const candidate = JSON.parse(savedPhoneSession);
            if (candidate && candidate.uid) {
              parsedSaved = candidate;
            }
          }
        } catch {}

        try {
          const { account: serverAccount, networkError } = await checkServerSessionStatus();
          if (serverAccount && serverAccount.uid) {
            const mergedAccount: UserAccount = parsedSaved && parsedSaved.uid === serverAccount.uid
              ? { ...parsedSaved, ...serverAccount }
              : serverAccount;
            // Trust authoritative role from /api/auth/session directly (never downgrade via flaky mobile check)
            const authoritativeRole: 'user' | 'admin' | 'sub_admin' =
              serverAccount.role === 'admin' && isSuperAdminIdentity(serverAccount)
                ? 'admin'
                : serverAccount.role === 'sub_admin'
                ? 'sub_admin'
                : await resolveEffectiveUserRole(mergedAccount);
            const verifiedAccount: UserAccount = { ...mergedAccount, role: authoritativeRole };

            setCurrentUser(verifiedAccount);
            setBalanceUSD(Number(verifiedAccount.walletBalanceUSD || 0));
            setAuthHydrated(true);
            try {
              localStorage.setItem('thiboost_phone_user_session', JSON.stringify(verifiedAccount));
            } catch {}
            return;
          }

          // Keep permanent admin session intact during temporary network/server errors
          const savedIsAdmin = Boolean(
            parsedSaved &&
            (isSuperAdminAccount(parsedSaved) || parsedSaved.role === 'admin' || parsedSaved.role === 'sub_admin')
          );
          if (networkError && savedIsAdmin && parsedSaved && getInMemorySessionToken()) {
            setCurrentUser(parsedSaved);
            setBalanceUSD(Number(parsedSaved.walletBalanceUSD || 0));
            setAuthHydrated(true);
            return;
          }
        } catch {}

        // If local cache existed without a valid server session, remember identifier and prompt clean re-login
        if (parsedSaved) {
          try {
            const rememberedId = parsedSaved.phoneNumber || parsedSaved.email || '';
            if (rememberedId) {
              localStorage.setItem('thiboost_last_login_identifier', rememberedId);
            }
            localStorage.removeItem('thiboost_phone_user_session');
          } catch {}
          if (getInMemorySessionToken()) {
            clearInMemoryAuthTokens();
          }
          setAuthModalMode('signin');
        }

        setCurrentUser(null);
        setOrders([]);
        setTransactions([]);
        setBalanceUSD(0);
        setAuthHydrated(true);
      }
    });

    const handlePhoneLoginEvent = (e: any) => {
      if (e.detail) {
        const account = e.detail;
        setCurrentUser((prev) => {
          if (prev && prev.uid && account.uid && prev.uid.toLowerCase() !== account.uid.toLowerCase()) {
            setOrders([]);
            setTransactions([]);
            setTickets([]);
            prevOrdersStatusRef.current = {};
            prevBalanceUSDRef.current = null;
            try {
              sessionStorage.removeItem('thiboost_admin_active_tab');
              localStorage.removeItem('thiboost_admin_active_tab');
            } catch {}
          }
          return account;
        });
        setBalanceUSD(account.walletBalanceUSD || 0);
        // Only run background role check for non-privileged accounts (never downgrade a verified admin/sub_admin on login)
        if (account.role !== 'admin' && account.role !== 'sub_admin') {
          resolveEffectiveUserRole(account).then((effectiveRole) => {
            if (effectiveRole !== account.role) {
              const updatedAccount = { ...account, role: effectiveRole };
              setCurrentUser((prev) =>
                prev && prev.uid === account.uid ? updatedAccount : prev
              );
              try {
                localStorage.setItem('thiboost_phone_user_session', JSON.stringify(updatedAccount));
              } catch (err) {}
            }
          });
        }
      }
    };
    window.addEventListener('thiboost_phone_login', handlePhoneLoginEvent);

    let authChannel: BroadcastChannel | null = null;
    try {
      if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
        authChannel = new BroadcastChannel('thiboost_device_auth_channel');
        authChannel.onmessage = (event) => {
          if (event.data?.type === 'THIBOOST_AUTH_SYNC' && event.data?.account) {
            const incoming = event.data.account as UserAccount;
            setCurrentUser((prev) => {
              // Never let a background/secondary tab overwrite an active admin/sub_admin session with a regular user account
              const prevIsAdmin = Boolean(
                prev && (isSuperAdminAccount(prev) || prev.role === 'sub_admin')
              );
              const incomingIsAdmin = Boolean(
                incoming && (isSuperAdminAccount(incoming) || incoming.role === 'sub_admin')
              );
              if (prevIsAdmin && !incomingIsAdmin) {
                return prev;
              }
              setBalanceUSD(incoming.walletBalanceUSD || 0);
              return incoming;
            });
          }
        };
      }
    } catch (e) {}

    return () => {
      unsubscribe();
      window.removeEventListener('thiboost_phone_login', handlePhoneLoginEvent);
      if (authChannel) {
        try { authChannel.close(); } catch (e) {}
      }
    };
  }, []);

  // Listen to Firestore real-time User Profile & Orders when logged in
  useEffect(() => {
    if (!currentUser?.uid) return;

    // Listen to user document for live balance and profile changes
    const userDocRef = doc(db, 'users', currentUser.uid);
    const unsubUser = onSnapshot(
      userDocRef,
      (snap) => {
        if (snap.exists()) {
          const data = snap.data();
          if (data.walletBalanceUSD !== undefined) {
            const newBal = data.walletBalanceUSD;
            setBalanceUSD(newBal);

            // Detect real-time credit increase (e.g. admin validation or cross-tab sync)
            if (prevBalanceUSDRef.current !== null && newBal > prevBalanceUSDRef.current) {
              const diffUSD = Number((newBal - prevBalanceUSDRef.current).toFixed(2));
              if (diffUSD > 0 && currentUser?.uid) {
                const currentLocals = getUserLocalTransactions(currentUser.uid);
                const nowMs = Date.now();
                const alreadyAutoCredited = currentLocals.some((t) => {
                  if (t.status !== 'Completed') return false;
                  const tTime = new Date(t.validatedAt || t.date).getTime();
                  const isRecent = Number.isFinite(tTime) && nowMs - tTime < 60_000;
                  return isRecent && Math.abs(Math.abs(t.amountUSD) - diffUSD) < 0.02;
                });

                if (!alreadyAutoCredited) {
                  let updatedPending = false;
                  const updatedList = currentLocals.map((t) => {
                    if (!updatedPending && (t.status === 'Pending' || (t.status as any) === 'PENDING_USER_ACTION')) {
                      updatedPending = true;
                      return {
                        ...t,
                        status: 'Completed' as const,
                        amountUSD: diffUSD,
                        notes: 'Paiement validé avec succès (ThiBoost Trésorerie)',
                        validatedAt: new Date().toISOString(),
                      };
                    }
                    return t;
                  });
                  if (updatedPending) {
                    saveUserLocalTransactions(currentUser.uid, updatedList);
                    setTransactions(updatedList);
                  }
                  pushNotification({
                    type: 'deposit_success',
                    title: 'Recharge Validée et Créditée ! 💰',
                    message: `Votre recharge de ${formatCurrency(diffUSD, currency)} a été confirmée et créditée avec succès sur votre portefeuille.`,
                    amountUSD: diffUSD,
                    currency: currency,
                  });
                }
              }
            }
            prevBalanceUSDRef.current = newBal;
          }
          setCurrentUser((prev) => {
            if (!prev) return prev;
            const isSuperAdmin = isSuperAdminIdentity(prev) && prev.role === 'admin';
            // Never let a stale/missing Firestore doc role field downgrade an active admin or sub_admin session
            const nextRole: 'user' | 'admin' | 'sub_admin' = isSuperAdmin
              ? 'admin'
              : data.role === 'sub_admin' || prev.role === 'sub_admin'
              ? 'sub_admin'
              : 'user';
            const updated: UserAccount = {
              ...prev,
              walletBalanceUSD: data.walletBalanceUSD !== undefined ? data.walletBalanceUSD : prev.walletBalanceUSD,
              role: nextRole,
              hasClaimedFbTrial: data.hasClaimedFbTrial !== undefined ? data.hasClaimedFbTrial : prev.hasClaimedFbTrial,
              referralCode: data.referralCode || prev.referralCode,
              referredBy: data.referredBy || prev.referredBy,
              referralEarningsUSD: data.referralEarningsUSD !== undefined ? data.referralEarningsUSD : prev.referralEarningsUSD,
              referralWithdrawableUSD: data.referralWithdrawableUSD !== undefined
                ? data.referralWithdrawableUSD
                : (data.referralEarningsUSD !== undefined ? Math.max(0, data.referralEarningsUSD - (data.referralTotalWithdrawnUSD || 0)) : prev.referralWithdrawableUSD),
              referralTotalWithdrawnUSD: data.referralTotalWithdrawnUSD !== undefined ? data.referralTotalWithdrawnUSD : prev.referralTotalWithdrawnUSD,
              referralWithdrawals: Array.isArray(data.referralWithdrawals) ? data.referralWithdrawals : prev.referralWithdrawals,
              referralHistory: Array.isArray(data.referralHistory) ? data.referralHistory : prev.referralHistory,
              referralsCount: data.referralsCount !== undefined ? data.referralsCount : prev.referralsCount,
              totalSpentUSD: data.totalSpentUSD !== undefined ? data.totalSpentUSD : prev.totalSpentUSD,
              loyaltyPoints: data.loyaltyPoints !== undefined ? data.loyaltyPoints : prev.loyaltyPoints,
              loyaltyTier: data.loyaltyTier || prev.loyaltyTier,
              pointsRedeemedUSD: data.pointsRedeemedUSD !== undefined ? data.pointsRedeemedUSD : prev.pointsRedeemedUSD,
              loyaltyHistory: data.loyaltyHistory || prev.loyaltyHistory,
              isVIP: data.isVIP !== undefined ? data.isVIP : prev.isVIP,
              vipGrantedByAdmin: data.vipGrantedByAdmin !== undefined ? data.vipGrantedByAdmin : prev.vipGrantedByAdmin,
              subAdminGrantedBy: data.subAdminGrantedBy !== undefined ? data.subAdminGrantedBy : prev.subAdminGrantedBy,
              subAdminGrantedAt: data.subAdminGrantedAt !== undefined ? data.subAdminGrantedAt : prev.subAdminGrantedAt,
              apiKey: data.apiKey !== undefined ? data.apiKey : prev.apiKey,
              apiKeyCreatedAt: data.apiKeyCreatedAt || prev.apiKeyCreatedAt,
              restrictedServiceIds: Array.isArray(data.restrictedServiceIds) ? data.restrictedServiceIds : prev.restrictedServiceIds,
            };
            // Keep local phone session in sync
            try {
              const saved = localStorage.getItem('thiboost_phone_user_session');
              if (saved) {
                localStorage.setItem('thiboost_phone_user_session', JSON.stringify(updated));
              }
            } catch (e) {}
            return updated;
          });
        }
      },
      (err) => console.warn('User snapshot error:', err)
    );

    // If this is a phone user, also subscribe to phone_accounts collection
    let unsubPhoneAccount = () => {};
    const phoneInfo = getPhoneVariants(currentUser.phoneNumber || (currentUser.uid.startsWith('phone_') ? currentUser.uid : ''));
    const cleanPhoneDigits = phoneInfo.internationalDigits || phoneInfo.cleanDigits;
    if (cleanPhoneDigits) {
      try {
        const phoneDocRef = doc(db, 'phone_accounts', cleanPhoneDigits);
        unsubPhoneAccount = onSnapshot(
          phoneDocRef,
          (phoneSnap) => {
            if (phoneSnap.exists()) {
              const phoneData = phoneSnap.data();
              if (phoneData.walletBalanceUSD !== undefined) {
                setBalanceUSD(phoneData.walletBalanceUSD);
              }
              setCurrentUser((prev) => {
                if (!prev) return prev;
                const newBal =
                  phoneData.walletBalanceUSD !== undefined
                    ? phoneData.walletBalanceUSD
                    : prev.walletBalanceUSD;
                const isSuperAdmin = isSuperAdminIdentity(prev) && prev.role === 'admin';
                const nextPhoneRole: 'user' | 'admin' | 'sub_admin' = isSuperAdmin
                  ? 'admin'
                  : phoneData.role === 'sub_admin' || prev.role === 'sub_admin'
                  ? 'sub_admin'
                  : 'user';
                const updated: UserAccount = {
                  ...prev,
                  walletBalanceUSD: newBal,
                  role: nextPhoneRole,
                  isVIP: phoneData.isVIP !== undefined ? phoneData.isVIP : prev.isVIP,
                  restrictedServiceIds: Array.isArray(phoneData.restrictedServiceIds) ? phoneData.restrictedServiceIds : prev.restrictedServiceIds,
                };
                try {
                  localStorage.setItem('thiboost_phone_user_session', JSON.stringify(updated));
                } catch (e) {}
                return updated;
              });
            }
          },
          (pErr) => console.warn('Phone account snapshot note:', pErr)
        );
      } catch (phoneSubErr) {
        console.warn('phone_accounts subscription error:', phoneSubErr);
      }
    }

    // Periodically verify effective sub-admin role with server & Firestore (skip immutable Super Admin session)
    const roleSyncInterval = isSuperAdminAccount(currentUser)
      ? null
      : setInterval(() => {
          resolveEffectiveUserRole({
            uid: currentUser.uid,
            email: currentUser.email,
            phoneNumber: currentUser.phoneNumber,
            role: currentUser.role,
          }).then((effectiveRole) => {
            setCurrentUser((prev) => {
              if (!prev || prev.role === effectiveRole) return prev;
              const updated = { ...prev, role: effectiveRole };
              try {
                const saved = localStorage.getItem('thiboost_phone_user_session');
                if (saved) {
                  localStorage.setItem('thiboost_phone_user_session', JSON.stringify(updated));
                }
              } catch (e) {}
              return updated;
            });
          });
        }, 6000);

    // Listen to user orders in Firestore (with local-first preservation)
    let unsubOrders = () => {};
    try {
      const ordersCol = collection(db, 'orders');
      const qOrders = query(ordersCol, where('userId', '==', currentUser.uid));
      unsubOrders = onSnapshot(
        qOrders,
        (snap) => {
          if (!snap.empty) {
            const fsOrders = snap.docs.map((d) => ({ id: d.id, ...d.data() } as SMMOrder));
            const localOrders = getUserLocalOrders(currentUser.uid);
            const merged = [...fsOrders, ...localOrders.filter((lo) => !fsOrders.some((fo) => fo.id === lo.id))];
            setOrders(merged);
            saveUserLocalOrders(currentUser.uid, merged);
          } else {
            // Keep local orders intact even if central database is empty or pruned
            const localOrders = getUserLocalOrders(currentUser.uid);
            if (localOrders.length > 0) {
              setOrders(localOrders);
            }
          }
        },
        (err) => console.warn('Orders snapshot error:', err)
      );
    } catch (e) {
      console.warn('Orders query listener notice:', e);
    }

    // Listen to user transactions in Firestore (with local-first preservation)
    let unsubTransactions = () => {};
    try {
      const txCol = collection(db, 'transactions');
      const qTx = query(txCol, where('userId', '==', currentUser.uid));
      unsubTransactions = onSnapshot(
        qTx,
        (snap) => {
          const localTx = getUserLocalTransactions(currentUser.uid);
          if (!snap.empty) {
            const fsTx = snap.docs.map((d) => ({ id: d.id, ...d.data() } as WalletTransaction));
            const merged = canonicalizeAndDeduplicateTransactions([...fsTx, ...localTx]);
            setTransactions(merged);
            saveUserLocalTransactions(currentUser.uid, merged);
          } else {
            // Keep user local transactions intact even if central DB transactions are deleted
            if (localTx.length > 0) {
              setTransactions(localTx);
            }
          }
        },
        (err) => console.warn('Transactions snapshot error:', err)
      );
    } catch (e) {
      console.warn('Transactions query listener notice:', e);
    }

    return () => {
      unsubUser();
      unsubPhoneAccount();
      clearInterval(roleSyncInterval);
      unsubOrders();
      unsubTransactions();
    };
  }, [currentUser?.uid, currentUser?.phoneNumber]);

  const hasLoadedServicesRef = useRef(false);

  // Fetch initial data from server
  const fetchAllData = useCallback(async (isSilent = false) => {
    // Only show skeleton/loading if we haven't fetched live services yet
    if (!isSilent && !hasLoadedServicesRef.current) {
      setIsLoadingServices(true);
    }
    try {
      const userParam = currentUser?.uid ? `?userId=${encodeURIComponent(currentUser.uid)}` : '';

      const [srvRes, ordRes, walRes, tckRes, abRes] = await Promise.all([
        authFetch('/api/services').catch(() => null),
        authFetch(`/api/orders${userParam}`).catch(() => null),
        authFetch(`/api/wallet${userParam}`).catch(() => null),
        authFetch('/api/tickets').catch(() => null),
        authFetch('/api/amarboost/status').catch(() => null),
      ]);

      if (srvRes?.ok) {
        const srvData = await srvRes.json();
        if (srvData.services) {
          setServices(srvData.services);
          hasLoadedServicesRef.current = true;
        }
      }

      if (ordRes?.ok) {
        const ordData = await ordRes.json();
        const userUid = currentUser?.uid;
        const localOrders = getUserLocalOrders(userUid);
        if (Array.isArray(ordData.orders) && ordData.orders.length > 0) {
          const merged = [...ordData.orders, ...localOrders.filter((lo) => !ordData.orders.some((so: any) => so.id === lo.id))];
          setOrders(merged);
          saveUserLocalOrders(userUid, merged);
        } else if (localOrders.length > 0) {
          setOrders(localOrders);
        }
      }

      if (walRes?.ok) {
        const walData = await walRes.json();
        if (!currentUser && walData.balanceUSD !== undefined) {
          setBalanceUSD(walData.balanceUSD);
        }
        const userUid = currentUser?.uid;
        const localTx = getUserLocalTransactions(userUid);
        if (Array.isArray(walData.transactions) && walData.transactions.length > 0) {
          const merged = canonicalizeAndDeduplicateTransactions([...walData.transactions, ...localTx]);
          setTransactions(merged);
          saveUserLocalTransactions(userUid, merged);
        } else if (localTx.length > 0) {
          setTransactions(localTx);
        }
      }

      if (tckRes?.ok) {
        const tckData = await tckRes.json().catch(() => ({}));
        if (tckData.tickets) setTickets(tckData.tickets);
      }

      if (abRes?.ok) {
        const abData = await abRes.json().catch(() => ({}));
        if (abData.success) {
          setProviderStatus(abData.status || abData);
        }
      }
    } catch (e) {
      console.error('Error fetching data:', e);
    } finally {
      setIsLoadingServices(false);
    }
  }, [currentUser?.uid]);

  useEffect(() => {
    fetchAllData();
  }, [fetchAllData]);

  // Instant transition to the platform (always starts at the beginning)
  const handleEnterPlatform = (targetTab: string = 'new-order', serviceId?: number) => {
    if (serviceId) setPreSelectedServiceId(serviceId);
    setActiveTab(targetTab);
    setTabSessionKey((prev) => prev + 1);
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  };

  // Handle Manual Catalog Sync
  const handleSyncProvider = async () => {
    setSyncingProvider(true);
    try {
      const res = await authFetch('/api/amarboost/sync-services', { method: 'POST' });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success && data.services) {
        setServices(data.services);
        fetchAllData();
      }
    } catch (err) {
      console.error('Failed to sync services:', err);
    } finally {
      setSyncingProvider(false);
    }
  };

  // Sync active orders with AmarBoost provider API periodically
  useEffect(() => {
    const hasActiveOrders = orders.some(
      (o) => o.providerOrderId && (o.status === 'In Progress' || o.status === 'Pending' || o.status === 'Processing')
    );
    if (!hasActiveOrders) return;

    const interval = setInterval(async () => {
      try {
        const res = await authFetch('/api/orders/sync-all', { method: 'POST' });
        if (res.ok) {
          const data = await res.json();
          if (data.success && data.orders) {
            setOrders(data.orders);
          }
        }
      } catch (err) {
        console.warn('Background sync error:', err);
      }
    }, 15000);

    return () => clearInterval(interval);
  }, [orders]);

  // Watch for newly completed orders to trigger floating completion alerts
  const prevOrdersStatusRef = useRef<Record<string, string>>({});
  useEffect(() => {
    orders.forEach((ord) => {
      const prevStatus = prevOrdersStatusRef.current[ord.id];
      if (prevStatus && prevStatus !== 'Completed' && ord.status === 'Completed') {
        pushNotification({
          type: 'order_completed',
          title: 'Commande Terminée & Livrée ! 🚀',
          message: `Votre commande #${ord.id} (${ord.quantity.toLocaleString()} ${ord.serviceName}) a été finalisée avec succès.`,
          serviceName: ord.serviceName,
          platform: ord.platform,
          orderId: ord.id,
        });
      }
      prevOrdersStatusRef.current[ord.id] = ord.status;
    });
  }, [orders, pushNotification]);

    // Handlers
  const handleOrderCreated = async (newOrderOrList: SMMOrder | SMMOrder[], newBalanceUSD: number) => {
    const createdOrders = Array.isArray(newOrderOrList) ? newOrderOrList : [newOrderOrList];
    if (createdOrders.length === 0) return;

    // 1. Immediately preserve all orders in user's local storage
    const userUid = currentUser?.uid;
    const currentLocals = getUserLocalOrders(userUid);
    const createdIds = new Set(createdOrders.map((o) => o.id));
    const updatedOrders = [...createdOrders, ...currentLocals.filter((o) => !createdIds.has(o.id))];
    saveUserLocalOrders(userUid, updatedOrders);
    setOrders(updatedOrders);
    setBalanceUSD(newBalanceUSD);

    const primaryOrder = createdOrders[0];
    const totalChargeUSD = createdOrders.reduce((sum, o) => sum + Number(o.chargeUSD || 0), 0);

    // Calculate ThiboosT Loyalty Points earned
    const currentSpent = currentUser?.totalSpentUSD ?? 0;
    const currentPts = currentUser?.loyaltyPoints ?? 0;
    const tierMultiplier = currentSpent >= 250 ? 20 : currentSpent >= 100 ? 15 : currentSpent >= 25 ? 12 : 10;
    const earnedPoints = totalChargeUSD > 0 ? Math.max(1, Math.round(totalChargeUSD * tierMultiplier)) : 0;
    const newTotalSpent = Number((currentSpent + totalChargeUSD).toFixed(2));
    const newLoyaltyPoints = currentPts + earnedPoints;

    const newTier: 'Bronze' | 'Silver' | 'Gold' | 'Diamond' = newTotalSpent >= 250
      ? 'Diamond'
      : newTotalSpent >= 100
      ? 'Gold'
      : newTotalSpent >= 25
      ? 'Silver'
      : 'Bronze';

    if (totalChargeUSD === 0) {
      pushNotification({
        type: 'trial_activated',
        title: '10 Followers Facebook Offerts ! 🎁',
        message: `Votre commande de bonus #${primaryOrder.id} (10 Followers Facebook) a été envoyée vers nos serveurs haute vitesse.`,
        platform: 'facebook',
        serviceName: primaryOrder.serviceName,
        orderId: primaryOrder.id,
      });
    } else if (earnedPoints > 0) {
      pushNotification({
        type: 'referral_bonus',
        title: `+${earnedPoints} ThiboosT Points Gagnés ! ⭐`,
        message:
          createdOrders.length > 1
            ? `Votre lot de ${createdOrders.length} commandes vous rapporte ${earnedPoints} ThiboosT Points !`
            : `Votre commande #${primaryOrder.id} vous rapporte ${earnedPoints} ThiboosT Points, échangeables contre du solde portefeuille !`,
        amountUSD: totalChargeUSD,
        currency: currency,
      });
    }

    // Update user profile balance and loyalty in Firestore
    if (currentUser?.uid) {
      try {
        const newEvent = earnedPoints > 0 ? {
          id: `earn-${Date.now()}`,
          type: 'earned' as const,
          points: earnedPoints,
          amountUSD: totalChargeUSD,
          date: new Date().toISOString(),
          description:
            createdOrders.length > 1
              ? `Points gagnés sur lot de ${createdOrders.length} commandes`
              : `Points gagnés sur commande #${primaryOrder.id} (${primaryOrder.serviceName})`,
        } : null;

        const updatedHistory = newEvent
          ? [newEvent, ...(currentUser.loyaltyHistory || [])]
          : (currentUser.loyaltyHistory || []);

        const userRef = doc(db, 'users', currentUser.uid);
        await setDoc(
          userRef,
          {
            walletBalanceUSD: newBalanceUSD,
            totalSpentUSD: newTotalSpent,
            loyaltyPoints: newLoyaltyPoints,
            loyaltyTier: newTier,
            loyaltyHistory: updatedHistory,
          },
          { merge: true }
        );

        // Also update phone_accounts if phone user to maintain 100% balance parity across devices
        const cleanPhoneDigits = (currentUser.phoneNumber || currentUser.uid).replace(/^phone_/i, '').replace(/\D/g, '');
        if (cleanPhoneDigits && cleanPhoneDigits.length >= 8) {
          try {
            await setDoc(
              doc(db, 'phone_accounts', cleanPhoneDigits),
              {
                walletBalanceUSD: newBalanceUSD,
                totalSpentUSD: newTotalSpent,
                loyaltyPoints: newLoyaltyPoints,
                loyaltyTier: newTier,
              },
              { merge: true }
            );
          } catch (phoneErr) {
            console.warn('phone_accounts balance sync notice on order:', phoneErr);
          }
        }

        const updatedAccount: UserAccount = {
          ...currentUser,
          walletBalanceUSD: newBalanceUSD,
          totalSpentUSD: newTotalSpent,
          loyaltyPoints: newLoyaltyPoints,
          loyaltyTier: newTier,
          loyaltyHistory: updatedHistory,
        };

        setCurrentUser(updatedAccount);
        try {
          localStorage.setItem('thiboost_phone_user_session', JSON.stringify(updatedAccount));
        } catch (e) {}
      } catch (err) {
        console.warn('Firestore user profile sync notice on order:', err);
      }
    }

    setActiveTab('orders');
  };

  // Handle Numbers / Email purchase or refund balance & loyalty points sync
  const handleTelecomPurchaseCompleted = async (
    newBalanceUSD: number,
    amountUSD: number,
    summaryTitle: string,
    options?: { isRefund?: boolean }
  ) => {
    const isRefund = Boolean(options?.isRefund);
    setBalanceUSD(newBalanceUSD);

    const txn: WalletTransaction = {
      id: `${isRefund ? 'tel-ref' : 'tel'}-${Date.now()}`,
      amountUSD: isRefund ? Math.abs(amountUSD) : -Math.abs(amountUSD),
      method: 'ThiBoost Pay',
      status: 'Completed',
      date: new Date().toISOString(),
      type: isRefund ? 'Refund' : 'Order',
      invoiceNumber: `${isRefund ? 'REF' : 'TEL'}-${Date.now().toString().slice(-6)}`,
      userId: currentUser?.uid,
      userEmail: currentUser?.email || currentUser?.phoneNumber || undefined,
      notes: summaryTitle,
    };

    const userUid = currentUser?.uid;
    const updatedTxns = canonicalizeAndDeduplicateTransactions([txn, ...getUserLocalTransactions(userUid)]);
    saveUserLocalTransactions(userUid, updatedTxns);
    setTransactions(updatedTxns);

    if (currentUser?.uid) {
      const currentSpent = currentUser.totalSpentUSD ?? 0;
      const currentPts = currentUser.loyaltyPoints ?? 0;
      const tierMultiplier = currentSpent >= 250 ? 20 : currentSpent >= 100 ? 15 : currentSpent >= 25 ? 12 : 10;
      const earnedPoints = !isRefund && amountUSD > 0 ? Math.max(1, Math.round(amountUSD * tierMultiplier)) : 0;
      const newTotalSpent = isRefund ? currentSpent : Number((currentSpent + amountUSD).toFixed(2));
      const newLoyaltyPoints = currentPts + earnedPoints;
      const newTier: 'Bronze' | 'Silver' | 'Gold' | 'Diamond' = newTotalSpent >= 250
        ? 'Diamond'
        : newTotalSpent >= 100
        ? 'Gold'
        : newTotalSpent >= 25
        ? 'Silver'
        : 'Bronze';

      try {
        await setDoc(
          doc(db, 'users', currentUser.uid),
          {
            walletBalanceUSD: newBalanceUSD,
            totalSpentUSD: newTotalSpent,
            loyaltyPoints: newLoyaltyPoints,
            loyaltyTier: newTier,
          },
          { merge: true }
        );

        const cleanPhoneDigits = (currentUser.phoneNumber || currentUser.uid)
          .replace(/^phone_/i, '')
          .replace(/\D/g, '');
        if (cleanPhoneDigits && cleanPhoneDigits.length >= 8) {
          await setDoc(
            doc(db, 'phone_accounts', cleanPhoneDigits),
            {
              walletBalanceUSD: newBalanceUSD,
              totalSpentUSD: newTotalSpent,
              loyaltyPoints: newLoyaltyPoints,
              loyaltyTier: newTier,
            },
            { merge: true }
          ).catch(() => null);
        }

        const updatedAccount: UserAccount = {
          ...currentUser,
          walletBalanceUSD: newBalanceUSD,
          totalSpentUSD: newTotalSpent,
          loyaltyPoints: newLoyaltyPoints,
          loyaltyTier: newTier,
        };
        setCurrentUser(updatedAccount);
        try {
          localStorage.setItem('thiboost_phone_user_session', JSON.stringify(updatedAccount));
        } catch {
          // ignore
        }
      } catch (err) {
        console.warn('Telecom purchase profile sync notice:', err);
      }
    }

    pushNotification({
      type: isRefund ? 'deposit_success' : 'info',
      title: isRefund ? 'Remboursement crédité 💰' : 'Achat confirmé !',
      message: isRefund
        ? `${summaryTitle} remboursé sur votre solde.`
        : `${summaryTitle} enregistré sur votre compte.`,
      amountUSD,
      currency,
    });
  };

  // Convert ThiboosT Points to wallet balance
  const handleConvertLoyaltyPoints = async (points: number): Promise<{ success: boolean; error?: string }> => {
    try {
      const res = await authFetch('/api/loyalty/convert', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pointsToConvert: points, userId: currentUser?.uid }),
      });
      const data = await res.json();
      if (!data.success) {
        return { success: false, error: data.error };
      }

      const creditedUSD = data.creditedUSD;
      const newBalance = data.balanceUSD;
      setBalanceUSD(newBalance);
      if (data.transaction) {
        setTransactions((prev) =>
          canonicalizeAndDeduplicateTransactions([data.transaction, ...prev])
        );
      }

      // Update Firestore user document
      if (currentUser?.uid) {
        const userRef = doc(db, 'users', currentUser.uid);
        const currentRedeemed = currentUser.pointsRedeemedUSD || 0;
        const currentPts = currentUser.loyaltyPoints || 0;
        const newPts = Math.max(0, currentPts - points);
        const newRedeemed = Number((currentRedeemed + creditedUSD).toFixed(2));

        const newEvent = {
          id: `conv-${Date.now()}`,
          type: 'converted' as const,
          points,
          amountUSD: creditedUSD,
          date: new Date().toISOString(),
          description: `Conversion de ${points.toLocaleString()} points en +$${creditedUSD.toFixed(2)} USD de solde`,
        };

        const updatedHistory = [newEvent, ...(currentUser.loyaltyHistory || [])];

        await setDoc(
          userRef,
          {
            walletBalanceUSD: newBalance,
            loyaltyPoints: newPts,
            pointsRedeemedUSD: newRedeemed,
            loyaltyHistory: updatedHistory,
          },
          { merge: true }
        );

        setCurrentUser((prev) =>
          prev
            ? {
                ...prev,
                walletBalanceUSD: newBalance,
                loyaltyPoints: newPts,
                pointsRedeemedUSD: newRedeemed,
                loyaltyHistory: updatedHistory,
              }
            : prev
        );
      }

      pushNotification({
        type: 'deposit_success',
        title: `+${formatCurrency(creditedUSD, currency)} Crédités ! 🎉`,
        message: `Vos ${points.toLocaleString()} ThiboosT Points ont été convertis avec succès en solde portefeuille disponible !`,
        amountUSD: creditedUSD,
        currency: currency,
      });

      return { success: true };
    } catch (err: any) {
      return { success: false, error: err.message || 'Erreur de connexion au serveur.' };
    }
  };

  // Sync user's API key with backend in memory cache
  useEffect(() => {
    if (currentUser?.apiKey) {
      authFetch('/api/user/sync-api-key', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          apiKey: currentUser.apiKey,
          userId: currentUser.uid,
        }),
      }).catch((e) => console.warn('Sync API key error:', e));
    }
  }, [currentUser?.apiKey, currentUser?.uid]);

  const handleGenerateApiKey = async (): Promise<{ success: boolean; apiKey?: string; error?: string }> => {
    if (!currentUser) {
      setIsAuthModalOpen(true);
      return { success: false, error: 'Veuillez vous connecter pour générer une clé API.' };
    }
    try {
      const res = await authFetch('/api/user/generate-api-key', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: currentUser.uid,
          name: currentUser.displayName || currentUser.email || 'Revendeur ThiBoost',
        }),
      });
      const data = await res.json();
      if (data.success && data.apiKey) {
        try {
          const userDocRef = doc(db, 'users', currentUser.uid);
          await updateDoc(userDocRef, {
            apiKey: data.apiKey,
            apiKeyCreatedAt: data.createdAt || new Date().toISOString(),
          });
        } catch (dbErr) {
          console.warn('Could not save apiKey to Firestore:', dbErr);
        }

        setCurrentUser((prev) =>
          prev
            ? {
                ...prev,
                apiKey: data.apiKey,
                apiKeyCreatedAt: data.createdAt || new Date().toISOString(),
              }
            : null
        );

        pushNotification({
          type: 'deposit_success',
          title: 'Clé API Revendeur Active 🔑',
          message: 'Votre nouvelle clé API v2 a été générée et enregistrée avec succès.',
        });

        return { success: true, apiKey: data.apiKey };
      } else {
        return { success: false, error: data.error || 'Erreur lors de la génération de la clé API.' };
      }
    } catch (err: any) {
      return { success: false, error: err.message || 'Erreur réseau lors de la génération.' };
    }
  };

  const handleDepositSuccess = async (
    newBalanceUSD: number,
    txn: WalletTransaction,
    options?: { suppressToast?: boolean }
  ) => {
    try {
      if (typeof newBalanceUSD === 'number' && !isNaN(newBalanceUSD) && newBalanceUSD >= 0) {
        if (txn.status === 'Completed') {
          prevBalanceUSDRef.current = newBalanceUSD;
        }
        setBalanceUSD(newBalanceUSD);
      }

      // Save transaction locally on the user's device immediately (ensures receipt remains visible forever)
      const userUid = currentUser?.uid;
      const currentLocals = getUserLocalTransactions(userUid);
      const updatedLocals = canonicalizeAndDeduplicateTransactions([txn, ...currentLocals]);
      saveUserLocalTransactions(userUid, updatedLocals);
      setTransactions(updatedLocals);

      // Only trigger celebratory notification if deposit is immediately completed
      if (txn.status === 'Completed' && !options?.suppressToast) {
        pushNotification({
          type: 'deposit_success',
          title: 'Recharge Portefeuille Validée ! 💰',
          message: `Votre recharge de ${formatCurrency(txn.amountUSD, currency)} a été confirmée et créditée avec succès via ${txn.method}.`,
          amountUSD: txn.amountUSD,
          currency: currency,
          txId: txn.id,
        });
      }

      // Save transaction in Firestore while pending or completed so receipts & balance sync across devices
      if (currentUser?.uid && txn.id) {
        try {
          const txnRef = doc(db, 'transactions', txn.id);
          await setDoc(
            txnRef,
            {
              ...txn,
              userId: currentUser.uid,
            },
            { merge: true }
          );
          if (txn.status === 'Completed') {
            const userRef = doc(db, 'users', currentUser.uid);
            await setDoc(userRef, { walletBalanceUSD: newBalanceUSD }, { merge: true });

            // Keep phone_accounts & local session in parity for phone-authenticated users
            const cleanPhoneDigits = (currentUser.phoneNumber || currentUser.uid)
              .replace(/^phone_/i, '')
              .replace(/\D/g, '');
            if (cleanPhoneDigits && cleanPhoneDigits.length >= 8) {
              try {
                await setDoc(
                  doc(db, 'phone_accounts', cleanPhoneDigits),
                  { walletBalanceUSD: newBalanceUSD },
                  { merge: true }
                );
              } catch (phoneErr) {
                console.warn('phone_accounts deposit sync notice:', phoneErr);
              }
            }

            setCurrentUser((prev) => {
              if (!prev) return prev;
              const updatedAccount: UserAccount = {
                ...prev,
                walletBalanceUSD: newBalanceUSD,
              };
              try {
                localStorage.setItem('thiboost_phone_user_session', JSON.stringify(updatedAccount));
              } catch {
                // ignore storage error
              }
              return updatedAccount;
            });
          }
        } catch (err) {
          console.warn('Firestore transaction sync notice:', err);
        }
      }
    } catch (outerErr) {
      console.warn('handleDepositSuccess caught notice:', outerErr);
    }
  };

  // Auto-verify & auto-credit ONLY after genuine payment platform redirection & server-side confirmation
  useEffect(() => {
    if (!authHydrated || !currentUser?.uid) return;
    try {
      const params = new URLSearchParams(window.location.search);
      const paymentCancelled = params.get('payment_cancelled') === '1';
      const checkoutIdParam = (params.get('payment_checkout') || params.get('checkout') || '').trim();
      const sigParam = (params.get('sig') || '').trim();

      if (paymentCancelled) {
        try {
          sessionStorage.removeItem('thiboost_active_auto_checkout');
          localStorage.removeItem('thiboost_active_auto_checkout');
        } catch {
          // ignore
        }
        pushNotification({
          type: 'info',
          title: 'Paiement annulé',
          message: 'Votre paiement sur la plateforme externe a été annulé. Aucun débit n’a été effectué.',
        });
        setActiveTab('wallet');
        window.history.replaceState({}, document.title, window.location.pathname);
        return;
      }

      if (!checkoutIdParam) return;

      let savedCheckoutObj: Record<string, any> | null = null;
      try {
        const savedRaw =
          sessionStorage.getItem('thiboost_active_auto_checkout') ||
          localStorage.getItem('thiboost_active_auto_checkout');
        if (savedRaw) {
          const parsed = JSON.parse(savedRaw);
          if (parsed?.checkoutId === checkoutIdParam) {
            savedCheckoutObj = parsed;
          }
        }
      } catch {
        // ignore
      }

      const effectiveSig = sigParam || (savedCheckoutObj?.sig ? String(savedCheckoutObj.sig) : '');
      if (!effectiveSig) {
        pushNotification({
          type: 'info',
          title: 'Vérification impossible',
          message: 'Signature de session manquante. Revenez sur l’onglet Recharger pour vérifier votre paiement.',
        });
        setActiveTab('wallet');
        window.history.replaceState({}, document.title, window.location.pathname);
        return;
      }

      const guardKey = `thiboost_autopay_verified_${checkoutIdParam}`;
      if (sessionStorage.getItem(guardKey)) return;
      sessionStorage.setItem(guardKey, '1');

      const providerParam = (params.get('payment_provider') || savedCheckoutObj?.provider || 'saspay').trim();
      const sessionId = (params.get('session_id') || '').trim() || undefined;
      const transactionId = (params.get('transaction_id') || '').trim() || undefined;
      const reference =
        (
          params.get('reference') ||
          params.get('tx_ref') ||
          params.get('order_id') ||
          ''
        ).trim() || undefined;

      const verifyAutoReturn = async () => {
        try {
          const verifyRes = await authFetch(
            `/api/wallet/auto-checkout/verify/${encodeURIComponent(checkoutIdParam)}`,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                userId: currentUser.uid,
                sig: effectiveSig,
                sessionId,
                transactionId,
                reference,
              }),
            }
          );
          const data = await verifyRes.json().catch(() => null);
          if (verifyRes.ok && data?.success && data?.credited && data?.transaction) {
            const baseBal = prevBalanceUSDRef.current !== null ? prevBalanceUSDRef.current : balanceUSD;
            const nextBal =
              typeof data.newBalanceUSD === 'number' && Number.isFinite(data.newBalanceUSD)
                ? Number(data.newBalanceUSD.toFixed(4))
                : data.alreadyCredited
                ? baseBal
                : Number((baseBal + Number(data.amountUSD || data.transaction.amountUSD || 0)).toFixed(4));
            try {
              sessionStorage.removeItem('thiboost_active_auto_checkout');
              localStorage.removeItem('thiboost_active_auto_checkout');
            } catch {
              // ignore
            }
            prevBalanceUSDRef.current = nextBal;
            await handleDepositSuccess(nextBal, data.transaction, {
              suppressToast: Boolean(data.alreadyCredited),
            });
            if (data.alreadyCredited) {
              pushNotification({
                type: 'info',
                title: 'Paiement déjà crédité',
                message: `Votre recharge de ${formatCurrency(data.transaction.amountUSD, currency)} est déjà prise en compte sur votre solde.`,
                amountUSD: data.transaction.amountUSD,
                currency,
                txId: data.transaction.id,
              });
            }
            setActiveTab('wallet');
          } else if (verifyRes.ok && data?.success && !data?.credited) {
            // Keep checkout session active so AddFundsTab continues automatic polling until confirmed
            sessionStorage.removeItem(guardKey);
            if (savedCheckoutObj) {
              try {
                const updatedSaved = JSON.stringify({
                  ...savedCheckoutObj,
                  checkoutId: checkoutIdParam,
                  provider: savedCheckoutObj.provider || providerParam,
                  sig: effectiveSig,
                  redirectLaunched: true,
                });
                sessionStorage.setItem('thiboost_active_auto_checkout', updatedSaved);
                localStorage.setItem('thiboost_active_auto_checkout', updatedSaved);
              } catch {
                // ignore
              }
            }
            pushNotification({
              type: 'info',
              title: 'Vérification du paiement en cours',
              message:
                data?.message ||
                'Votre paiement est en attente de confirmation par la passerelle. Votre solde sera crédité automatiquement dès validation.',
            });
            setActiveTab('wallet');
          } else {
            sessionStorage.removeItem(guardKey);
            pushNotification({
              type: 'info',
              title: 'Paiement non confirmé',
              message:
                data?.error ||
                'La vérification sécurisée du paiement a échoué. Si vous avez été débité, cliquez sur « Vérifier mon paiement » dans l’onglet Recharger.',
            });
            setActiveTab('wallet');
          }
        } catch (err) {
          sessionStorage.removeItem(guardKey);
          console.warn('[AutoPay Return Callback Notice]:', err);
          pushNotification({
            type: 'info',
            title: 'Vérification interrompue',
            message: 'Impossible de contacter le serveur de vérification pour le moment. Réessayez depuis l’onglet Recharger.',
          });
          setActiveTab('wallet');
        } finally {
          window.history.replaceState({}, document.title, window.location.pathname);
        }
      };

      verifyAutoReturn();
    } catch (e) {
      console.warn('AutoPay callback URL parse notice:', e);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authHydrated, currentUser?.uid]);

  const handleSelectServiceFromCatalog = (serviceId: number) => {
    setPreSelectedServiceId(serviceId);
    setCatalogSelectionTimestamp(Date.now());
    setActiveTab('new-order');
    setTabSessionKey((prev) => prev + 1);
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  };

  const handleRefillRequested = (orderId: string) => {
    setOrders((prev) =>
      prev.map((o) => (o.id === orderId ? { ...o, refillStatus: 'In Refill' } : o))
    );
  };

  const handleTicketCreated = async (newTicket: SupportTicket) => {
    setTickets((prev) => [newTicket, ...prev]);
    if (currentUser?.uid) {
      try {
        await addDoc(collection(db, 'tickets'), {
          ...newTicket,
          userId: currentUser.uid,
        });
      } catch (err) {
        console.warn('Firestore ticket persistence notice:', err);
      }
    }
  };

  const handleTicketReply = (ticketId: string, replyText: string) => {
    setTickets((prev) =>
      prev.map((t) => {
        if (t.id === ticketId) {
          return {
            ...t,
            messages: [
              ...t.messages,
              {
                id: `msg-${Date.now()}`,
                sender: 'user',
                senderName: currentUser?.displayName || 'Client',
                text: replyText,
                timestamp: new Date().toISOString(),
              },
            ],
          };
        }
        return t;
      })
    );
  };

  // Ordered list of tabs for navigation
  const regularTabs = React.useMemo(() => [
    { id: 'new-order', label: 'Commander' },
    { id: 'orders', label: 'Mes Commandes' },
    { id: 'services', label: 'Catalogue Services' },
    { id: 'telecom-shop', label: 'Achat Numéro & Email' },
    { id: 'virtual-cards', label: 'Cartes Visa' },
    { id: 'wallet', label: 'Gérer mon Solde' },
    { id: 'loyalty', label: 'ThiBoost Point' },
    { id: 'referral', label: 'Parrainage (+10%)' },
    { id: 'ai-optimizer', label: 'IA Optimizer' },
    { id: 'api-reseller', label: 'API Revendeur' },
    { id: 'analytics', label: 'Statistiques' },
    { id: 'support', label: 'Support 24/7' },
  ], []);

  const handleTabChange = useCallback((tabId: string) => {
    setActiveTab(tabId);
    setTabSessionKey((prev) => prev + 1);
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    if (document.documentElement) document.documentElement.scrollTop = 0;
    if (document.body) document.body.scrollTop = 0;
  }, []);

  const handleOpenDeposit = useCallback(
    (missingAmountUSD?: number, reasonLabel?: string) => {
      if (typeof missingAmountUSD === 'number' && Number.isFinite(missingAmountUSD) && missingAmountUSD > 0) {
        const rawFCFA = Math.ceil(missingAmountUSD * 600);
        const roundedFCFA = Math.max(200, Math.ceil(rawFCFA / 50) * 50);
        setDepositPrefillFCFA(roundedFCFA);
        setDepositContextNote(
          reasonLabel ||
            `Montant suggéré (${roundedFCFA.toLocaleString('fr-FR')} FCFA) pour couvrir ce qu'il manque à votre commande.`
        );
      } else {
        setDepositPrefillFCFA(null);
        setDepositContextNote(null);
      }
      handleTabChange('wallet');
    },
    [handleTabChange]
  );

  const handleReorderFromHistory = useCallback(
    (order: SMMOrder) => {
      setPreSelectedServiceId(order.serviceId);
      setCatalogSelectionTimestamp(Date.now());
      setReorderRequest({
        serviceId: order.serviceId,
        link: order.link,
        quantity: order.quantity,
        comments: order.comments,
        timestamp: Date.now(),
      });
      handleTabChange('new-order');
    },
    [handleTabChange]
  );

  const handleOpenAuthModal = useCallback(
    (mode: 'signin' | 'signup' = 'signin', targetTab?: string) => {
      setAuthModalMode(mode);
      // Determine the concerned tab to open when the user wants to register or sign in
      const resolvedTab = targetTab || (activeTab === 'landing' ? 'new-order' : activeTab);
      setPendingAuthTab(resolvedTab);
      if (mode === 'signup' || targetTab) {
        setActiveTab(resolvedTab);
        setTabSessionKey((prev) => prev + 1);
        window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
      }
      setIsAuthModalOpen(true);
    },
    [activeTab]
  );

  const handleSignOut = async () => {
    try {
      localStorage.removeItem('thiboost_phone_user_session');
      localStorage.removeItem('thiboost_current_phone_user');
      localStorage.removeItem('thiboost_active_auto_checkout');
      localStorage.removeItem('thiboost_admin_active_tab');
      localStorage.removeItem('thiboost_admin_session_token');
      sessionStorage.removeItem('thiboost_admin_active_tab');
      prevBalanceUSDRef.current = null;
      await authFetch('/api/auth/clear-session', { method: 'POST' }).catch(() => {});
      clearInMemoryAuthTokens();
      await signOut(auth);
      setCurrentUser(null);
      setOrders([]);
      setTransactions([]);
      setTickets([]);
      prevOrdersStatusRef.current = {};
      setDepositPrefillFCFA(null);
      setDepositContextNote(null);
      setReorderRequest(null);
      setBalanceUSD(0);
      setAuthModalMode('signin');
      setIsAuthModalOpen(true);
      handleTabChange('new-order');
    } catch (e) {
      console.error('Sign out error:', e);
    }
  };

  // When an admin or sub_admin logs in from landing or is promoted, open 'admin' dashboard; preserve restored page on reload
  const [hasDefaultedAdminTab, setHasDefaultedAdminTab] = useState(false);
  useEffect(() => {
    if (!authHydrated) return;
    if (isAdmin && !hasDefaultedAdminTab) {
      if (activeTab === 'landing') {
        setActiveTab('admin');
      }
      setHasDefaultedAdminTab(true);
    } else if (!isAdmin) {
      if (hasDefaultedAdminTab) {
        setHasDefaultedAdminTab(false);
      }
      if (activeTab === 'admin') {
        setActiveTab('new-order');
      }
    }
  }, [authHydrated, isAdmin, hasDefaultedAdminTab, activeTab]);


  return (
    <div className="min-h-[100dvh] w-full max-w-[100vw] overflow-x-clip bg-[var(--color-theme-bg-light,#F8FAFC)] dark:bg-[var(--color-theme-bg-dark,#080C16)] text-slate-900 dark:text-slate-100 flex flex-col font-sans selection:bg-indigo-500 selection:text-white transition-colors duration-200">
      {/* Opening Splash Screen with spinning app logo for Android, iOS & Web */}
      {showSplashScreen && (
        <SplashScreen
          minDuration={2200}
          onComplete={() => setShowSplashScreen(false)}
        />
      )}

      {/* Referral Invite Banner if detected via URL */}
      {referralBannerNotice && !isAdmin && activeTab !== 'landing' && (
        <div className="bg-gradient-to-r from-amber-600 via-rose-600 to-indigo-600 text-white px-4 py-2 text-xs sm:text-sm font-bold flex items-center justify-between shadow-xs">
          <div className="max-w-7xl mx-auto flex items-center gap-2">
            <IconReferralGift className="w-4 h-4 shrink-0 text-amber-200" />
            <span>{referralBannerNotice}</span>
          </div>
          <button
            onClick={() => setReferralBannerNotice(null)}
            className="text-white/80 hover:text-white text-xs px-2 py-0.5 rounded cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {/* Header with Auth integration & Dark Mode - Always shown for admin or inside platform */}
      {(isAdmin || activeTab !== 'landing') && (
        <Header
          balanceUSD={balanceUSD}
          currency={currency}
          onCurrencyChange={setCurrency}
          lang={lang}
          onLangChange={setLang}
          onOpenTranslationModal={() => setIsTranslationModalOpen(true)}
          onOpenDeposit={() => handleOpenDeposit()}
          activeTab={activeTab}
          onTabChange={handleTabChange}
          providerStatus={providerStatus}
          onSyncProvider={handleSyncProvider}
          syncingProvider={syncingProvider}
          currentUser={currentUser}
          onOpenAuthModal={handleOpenAuthModal}
          onSignOut={handleSignOut}
          onOpenTrialModal={() => setIsTrialModalOpen(true)}
          onOpenApkModal={() => setIsApkModalOpen(true)}
          onOpenDeviceSync={() => {
            setDeviceSyncInitialTab(currentUser ? 'share' : 'claim');
            setIsDeviceSyncModalOpen(true);
          }}
          isDark={isDark}
          onToggleTheme={toggleTheme}
          onStartTour={handleStartTour}
          dayThemeConfig={dayThemeConfig}
        />
      )}

      {/* Main Content Area - Responsive padding for phones, tablets & desktop */}
      <main
        key={`main-tab-${activeTab}-${tabSessionKey}`}
        className="flex-1 max-w-7xl w-full mx-auto px-2.5 sm:px-5 md:px-6 lg:px-8 py-3 sm:py-6 md:py-8 pb-28 lg:pb-8 relative min-w-0"
      >
        {isAdmin && activeTab === 'admin' ? (
          <AdminDashboard
            currentUser={currentUser!}
            currency={currency}
            services={services}
            onShowNotification={(type, title, message) => {
              pushNotification({ type, title, message });
            }}
            onUpdateUserRestrictions={(targetUid, restrictedIds) => {
              if (currentUser && currentUser.uid === targetUid) {
                setCurrentUser((prev) => (prev ? { ...prev, restrictedServiceIds: restrictedIds } : prev));
              }
            }}
            onUserCredited={(userId, addedAmountUSD) => {
              if (currentUser && currentUser.uid === userId) {
                setBalanceUSD((prev) => Number((prev + addedAmountUSD).toFixed(2)));
                setCurrentUser((prev) =>
                  prev
                    ? {
                        ...prev,
                        walletBalanceUSD: Number(((prev.walletBalanceUSD || 0) + addedAmountUSD).toFixed(2)),
                      }
                    : prev
                );
              }
            }}
          />
        ) : (
          <>
            {activeTab === 'landing' && (
              <LandingPageTab
                currency={currency}
                onCurrencyChange={setCurrency}
                lang={lang}
                onOpenTranslationModal={() => setIsTranslationModalOpen(true)}
                isDark={isDark}
                onToggleTheme={toggleTheme}
                currentUser={currentUser}
                onNavigateToOrder={(serviceId) => {
                  handleEnterPlatform('new-order', serviceId);
                }}
                onNavigateToDeposit={() => handleEnterPlatform('wallet')}
                onNavigateToServices={() => handleEnterPlatform('services')}
                onOpenAuthModal={handleOpenAuthModal}
                onStartTour={handleStartTour}
                onOpenFreeTrial={() => setIsTrialModalOpen(true)}
                onOpenApkModal={() => setIsApkModalOpen(true)}
                onOpenDeviceSync={() => {
                  setDeviceSyncInitialTab(currentUser ? 'share' : 'claim');
                  setIsDeviceSyncModalOpen(true);
                }}
              />
            )}

            {activeTab === 'new-order' && (
              <NewOrderTab
                services={visibleServices}
                balanceUSD={balanceUSD}
                currency={currency}
                onOrderCreated={handleOrderCreated}
                onOpenDeposit={handleOpenDeposit}
                preSelectedServiceId={preSelectedServiceId}
                catalogSelectionTimestamp={catalogSelectionTimestamp}
                reorderRequest={reorderRequest}
                onConsumeReorderRequest={() => setReorderRequest(null)}
                currentUser={currentUser}
                onRequireAuth={() => handleOpenAuthModal('signup', 'new-order')}
                vipStatus={vipStatus}
              />
            )}

            {activeTab === 'orders' && (
              <OrdersTab
                orders={orders}
                currency={currency}
                onRefillRequested={handleRefillRequested}
                onRefreshOrders={fetchAllData}
                onReorder={handleReorderFromHistory}
                onStartNewOrder={() => handleTabChange('new-order')}
                currentUser={currentUser}
              />
            )}

            {activeTab === 'services' && (
              <ServicesCatalogTab
                services={visibleServices}
                currency={currency}
                onSelectServiceToOrder={handleSelectServiceFromCatalog}
                vipStatus={vipStatus}
                onOpenDeposit={() => handleOpenDeposit()}
                isLoading={isLoadingServices}
                isAdmin={isAdmin}
              />
            )}

            {activeTab === 'telecom-shop' && (
              <VirtualTelecomTab
                balanceUSD={balanceUSD}
                currency={currency}
                currentUser={currentUser}
                vipStatus={vipStatus}
                onRequireAuth={() => handleOpenAuthModal('signup', 'telecom-shop')}
                onOpenDeposit={(missingUSD) =>
                  handleOpenDeposit(missingUSD, 'Montant suggéré pour finaliser votre achat Numéro / Email.')
                }
                onPurchaseCompleted={handleTelecomPurchaseCompleted}
              />
            )}

            {activeTab === 'virtual-cards' && (
              <VirtualCardsTab
                balanceUSD={balanceUSD}
                currency={currency}
                currentUser={currentUser}
                onRequireAuth={() => handleOpenAuthModal('signup', 'virtual-cards')}
                onOpenDeposit={(missingUSD) =>
                  handleOpenDeposit(missingUSD, 'Montant suggéré pour votre carte Visa virtuelle.')
                }
                onWalletMutation={(newBal, txn) => {
                  handleDepositSuccess(newBal, txn);
                }}
              />
            )}

            {activeTab === 'wallet' && (
              <AddFundsTab
                balanceUSD={balanceUSD}
                currency={currency}
                transactions={transactions}
                onDepositSuccess={handleDepositSuccess}
                onViewInvoice={(txn) => setInvoiceTxn(txn)}
                onGoToNewOrder={() => handleTabChange('new-order')}
                currentUser={currentUser}
                onRequireAuth={() => handleOpenAuthModal('signup', 'wallet')}
                prefillAmountFCFA={depositPrefillFCFA}
                prefillReason={depositContextNote}
                onClearPrefill={() => {
                  setDepositPrefillFCFA(null);
                  setDepositContextNote(null);
                }}
              />
            )}

            {activeTab === 'loyalty' && (
              <LoyaltyTab
                currentUser={currentUser}
                currency={currency}
                onOpenAuth={() => handleOpenAuthModal('signup', 'loyalty')}
                onOpenDeposit={() => handleOpenDeposit()}
                onGoToNewOrder={() => handleTabChange('new-order')}
                onConvertPoints={handleConvertLoyaltyPoints}
              />
            )}

            {activeTab === 'referral' && (
              <ReferralTab
                currentUser={currentUser}
                currency={currency}
                onOpenAuth={() => handleOpenAuthModal('signup', 'referral')}
                onOpenDeposit={() => handleOpenDeposit()}
                onWalletConverted={(newBalance, txn) => handleDepositSuccess(newBalance, txn)}
              />
            )}

            {activeTab === 'ai-optimizer' && (
              <AIOptimizerTab
                currency={currency}
                onSelectService={handleSelectServiceFromCatalog}
                onNavigateTab={handleTabChange}
                currentUser={currentUser}
                balanceUSD={balanceUSD}
                orders={orders}
                vipStatus={vipStatus}
                onOpenAuth={() => handleOpenAuthModal('signup', 'ai-optimizer')}
              />
            )}

            {activeTab === 'api-reseller' && (
              <ResellerAPITab
                services={services}
                providerStatus={providerStatus}
                currentUser={currentUser}
                onOpenAuth={() => handleOpenAuthModal('signup', 'api-reseller')}
                onGenerateApiKey={handleGenerateApiKey}
              />
            )}

            {activeTab === 'analytics' && (
              <AnalyticsTab
                orders={orders}
                balanceUSD={balanceUSD}
                currency={currency}
              />
            )}

            {activeTab === 'support' && (
              <SupportTab
                tickets={tickets}
                onTicketCreated={handleTicketCreated}
                onTicketReply={handleTicketReply}
                currentUser={currentUser}
                onRequireAuth={() => handleOpenAuthModal('signup', 'support')}
                transactions={transactions}
                onOpenAdminDashboard={() => handleTabChange('admin')}
              />
            )}
          </>
        )}
      </main>

      {/* Trust & Guarantee Bar - Only shown for client users */}
      {!isAdmin && (
        <section className="bg-white dark:bg-slate-900/80 border-t border-b border-slate-200/80 dark:border-slate-800/80 py-6 sm:py-7 transition-colors">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6 text-xs">
            <div className="flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-slate-950 text-white flex items-center justify-center shrink-0 border border-amber-400/50 shadow-sm shadow-amber-500/15">
                <IconQuickOrder className="w-5 h-5" />
              </div>
              <div>
                <div className="font-bold text-slate-900 dark:text-slate-100 text-sm">Livraison Instantanée</div>
                <div className="text-slate-500 dark:text-slate-400 text-[11px] mt-0.5">Démarrage automatique 0-10 min</div>
              </div>
            </div>

            <div className="flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-slate-950 text-white flex items-center justify-center shrink-0 border border-amber-400/50 shadow-sm shadow-amber-500/15">
                <IconRefillShield className="w-5 h-5" />
              </div>
              <div>
                <div className="font-bold text-slate-900 dark:text-slate-100 text-sm">Garantie Anti-Perte</div>
                <div className="text-slate-500 dark:text-slate-400 text-[11px] mt-0.5">Bouton Refill 30 à 365 jours</div>
              </div>
            </div>

            <div className="flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-slate-950 text-white flex items-center justify-center shrink-0 border border-amber-400/50 shadow-sm shadow-amber-500/15">
                <IconSupportHeadset className="w-5 h-5" />
              </div>
              <div>
                <div className="font-bold text-slate-900 dark:text-slate-100 text-sm">Support 24h/24 & 7j/7</div>
                <div className="text-slate-500 dark:text-slate-400 text-[11px] mt-0.5">Réponse moyenne en &lt; 15 min</div>
              </div>
            </div>

            <div className="flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-slate-950 text-white flex items-center justify-center shrink-0 border border-amber-400/50 shadow-sm shadow-amber-500/15">
                <IconEncryptedLock className="w-5 h-5" />
              </div>
              <div>
                <div className="font-bold text-slate-900 dark:text-slate-100 text-sm">Paiements Cryptés</div>
                <div className="text-slate-500 dark:text-slate-400 text-[11px] mt-0.5">Orange Money, MTN MoMo, Wave, Visa</div>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Footer */}
      <footer className="bg-slate-950 text-slate-400 text-xs py-8 border-t border-slate-800/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-6">
          <div className="flex flex-col md:flex-row items-center justify-between gap-4">
            <div className="flex flex-col sm:flex-row items-center sm:items-start md:items-center gap-2 sm:gap-3 text-center sm:text-left">
              <BrandLogo
                size="sm"
                subtitle={isAdmin ? 'Panneau de Contrôle Administrateur' : 'Plateforme SMM Leader en Afrique'}
                themeContext="dark"
              />
              <div className="flex flex-wrap items-center justify-center gap-2 text-slate-400 text-xs">
                <span className="hidden sm:inline" aria-hidden="true">·</span>
                <span>{isAdmin ? 'Espace Sécurisé' : 'Conçu & Opéré au Cameroun'}</span>
                <span aria-hidden="true">·</span>
                <span>© 2026 <span translate="no" className="notranslate">Thiboost NP</span></span>
              </div>
            </div>

            {/* Quick Links - Only for regular users */}
            {!isAdmin && (
              <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs font-medium">
                <button onClick={() => handleTabChange('services')} className="min-h-[40px] hover:text-white transition cursor-pointer whitespace-nowrap">
                  Catalogue Services
                </button>
                <button onClick={() => handleTabChange('api-reseller')} className="min-h-[40px] hover:text-white transition cursor-pointer whitespace-nowrap">
                  API Revendeur
                </button>
                <button onClick={() => handleTabChange('wallet')} className="min-h-[40px] hover:text-white transition cursor-pointer whitespace-nowrap">
                  Moyens de Paiement
                </button>
                <button onClick={() => handleTabChange('support')} className="min-h-[40px] hover:text-white transition cursor-pointer whitespace-nowrap">
                  Centre d'Aide
                </button>
              </div>
            )}
            {isAdmin && (
              <div className="text-[11px] text-purple-300 font-mono">
                Admin · {currentUser?.email}
              </div>
            )}
          </div>

          {!isAdmin && (
            <p className="text-[11px] text-slate-500 text-center leading-relaxed max-w-4xl mx-auto">
              <span translate="no" className="notranslate">Thiboost NP</span> est une plateforme indépendante fournissant des services d'optimisation de visibilité et d'engagement pour les réseaux sociaux. Nous ne sommes ni affiliés ni approuvés par Instagram, TikTok, YouTube, Facebook, Telegram ou Twitter/X. Toutes les marques appartiennent à leurs détenteurs respectifs.
            </p>
          )}
        </div>
      </footer>

      {/* Invoice Modal */}
      {invoiceTxn && (
        <InvoiceModal
          transaction={invoiceTxn}
          currency={currency}
          onClose={() => setInvoiceTxn(null)}
        />
      )}

      {/* Free Trial 20 Followers Facebook Modal */}
      <FreeTrialFacebookModal
        isOpen={isTrialModalOpen}
        onClose={() => setIsTrialModalOpen(false)}
        currentUser={currentUser}
        onTrialSuccess={(order) => {
          handleOrderCreated(order, balanceUSD);
          if (currentUser) {
            setCurrentUser((prev) => (prev ? { ...prev, hasClaimedFbTrial: true } : prev));
          }
        }}
        onOpenAuth={() => {
          setIsTrialModalOpen(false);
          handleOpenAuthModal('signup', 'new-order');
        }}
      />

      {/* Auth Modal */}
      <AuthModal
        isOpen={isAuthModalOpen}
        initialMode={authModalMode}
        mandatory={!currentUser}
        targetTabLabel={
          regularTabs.find((t) => t.id === (pendingAuthTab || activeTab))?.label ||
          'Commander'
        }
        onClose={() => setIsAuthModalOpen(false)}
        onPhoneAuthSuccess={(account) => {
          setOrders([]);
          setTransactions([]);
          setTickets([]);
          prevOrdersStatusRef.current = {};
          prevBalanceUSDRef.current = null;
          setCurrentUser(account);
          setBalanceUSD(account.walletBalanceUSD || 0);
          setIsAuthModalOpen(false);
          if (
            isSuperAdminAccount(account) ||
            account.role === 'sub_admin'
          ) {
            handleTabChange('admin');
            return;
          }
          try {
            sessionStorage.removeItem('thiboost_admin_active_tab');
            localStorage.removeItem('thiboost_admin_active_tab');
          } catch {}
          const destTab =
            pendingAuthTab && pendingAuthTab !== 'admin'
              ? pendingAuthTab
              : activeTab === 'landing' || activeTab === 'admin'
              ? 'new-order'
              : activeTab;
          handleTabChange(destTab);
        }}
        onAuthSuccessNavigate={() => {}}
      />

      {/* Official Android APK Download & Installation Modal */}
      <ApkDownloadModal
        isOpen={isApkModalOpen}
        onClose={() => setIsApkModalOpen(false)}
        onReplaySplash={() => setShowSplashScreen(true)}
      />

      {/* Cross-Device Browser <-> Mobile Phone Synchronization Modal */}
      <DeviceSyncModal
        isOpen={isDeviceSyncModalOpen}
        onClose={() => setIsDeviceSyncModalOpen(false)}
        currentUser={currentUser}
        initialTab={deviceSyncInitialTab}
        onSyncSuccess={(account) => {
          setCurrentUser(account);
          setBalanceUSD(account.walletBalanceUSD || 0);
          pushNotification({
            type: 'info',
            title: 'Appareil Connecté ! ⚡',
            message: `Votre compte (${account.displayName || account.phoneNumber}) a été synchronisé sur ce téléphone avec succès.`,
          });
        }}
      />

      {/* Mobile & Tablet Bottom Navigation Dock - 5 balanced slots with elevated circular Recharge CTA */}
      {activeTab !== 'landing' && (
        <nav
          id="mobile-bottom-nav"
          aria-label="Navigation mobile principale"
          className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-slate-950/95 backdrop-blur-xl border-t border-slate-200/80 dark:border-slate-800/80 shadow-[0_-8px_28px_rgba(15,23,42,0.08)] dark:shadow-[0_-8px_28px_rgba(0,0,0,0.45)] pb-[env(safe-area-inset-bottom,0px)]"
        >
          <div className="max-w-lg mx-auto grid grid-cols-5 items-end h-[64px] px-1.5">
            {(isAdmin
              ? [
                  { id: 'admin', label: 'Admin', icon: ShieldCheck, isRechargeCircle: false },
                  { id: 'new-order', label: 'Commander', icon: Zap, isRechargeCircle: false },
                  { id: 'wallet', label: 'Recharger', icon: Plus, isRechargeCircle: true },
                  { id: 'services', label: 'Catalogue', icon: LayoutGrid, isRechargeCircle: false },
                  { id: 'orders', label: 'Commandes', icon: ClipboardList, isRechargeCircle: false },
                ]
              : [
                  { id: 'new-order', label: 'Commander', icon: Zap, isRechargeCircle: false },
                  { id: 'services', label: 'Catalogue', icon: LayoutGrid, isRechargeCircle: false },
                  { id: 'wallet', label: 'Recharger', icon: Plus, isRechargeCircle: true },
                  { id: 'orders', label: 'Commandes', icon: ClipboardList, isRechargeCircle: false },
                  { id: 'telecom-shop', label: 'Num & Email', icon: Smartphone, isRechargeCircle: false },
                ]
            ).map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;

              if (item.isRechargeCircle) {
                return (
                  <button
                    key={item.id}
                    id={`mobile-nav-${item.id}`}
                    type="button"
                    onClick={() => handleTabChange(item.id)}
                    aria-label="Recharger mon compte"
                    aria-current={isActive ? 'page' : undefined}
                    className="relative flex flex-col items-center justify-end h-full pb-1.5 min-w-0 cursor-pointer select-none group"
                  >
                    <span
                      className={`-mt-6 w-[54px] h-[54px] rounded-full flex items-center justify-center bg-[linear-gradient(135deg,var(--color-theme-primary,#2563eb),var(--color-theme-accent,#f97316))] text-white border-[4px] border-white dark:border-slate-950 shadow-[0_8px_22px_-2px_var(--color-theme-glow,rgba(37,99,235,0.45))] transition-all duration-200 group-active:scale-95 ${
                        isActive
                          ? 'ring-2 ring-[var(--color-theme-primary,#2563eb)] dark:ring-[var(--color-theme-dark-text,#60a5fa)] scale-[1.04]'
                          : 'group-hover:scale-[1.03]'
                      }`}
                    >
                      <Icon className="w-6 h-6 stroke-[2.75]" />
                    </span>
                    <span
                      className={`text-[10.5px] leading-none mt-1 font-bold tracking-tight whitespace-nowrap transition-colors ${
                        isActive
                          ? 'text-[var(--color-theme-primary,#2563eb)] dark:text-[var(--color-theme-dark-text,#60a5fa)]'
                          : 'text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      {item.label}
                    </span>
                  </button>
                );
              }

              return (
                <button
                  key={item.id}
                  id={`mobile-nav-${item.id}`}
                  type="button"
                  onClick={() => handleTabChange(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className="relative flex flex-col items-center justify-center h-[58px] min-w-0 px-0.5 rounded-xl transition-colors duration-150 cursor-pointer select-none active:scale-95"
                >
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute top-0 w-7 h-[2.5px] rounded-full bg-indigo-600 dark:bg-amber-400"
                    />
                  )}
                  <span
                    className={`w-9 h-7 rounded-full flex items-center justify-center transition-colors ${
                      isActive
                        ? 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-amber-400'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    <Icon className="w-[19px] h-[19px] stroke-[2]" />
                  </span>
                  <span
                    className={`text-[10.5px] leading-none mt-1 whitespace-nowrap tracking-tight ${
                      isActive
                        ? 'font-bold text-indigo-600 dark:text-amber-400'
                        : 'font-medium text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {item.label}
                  </span>
                </button>
              );
            })}
          </div>
        </nav>
      )}

      {/* Floating Real-Time Notification Stack & Notification Center (hidden on new-order frontend) */}
      {activeTab !== 'new-order' && (
        <FloatingNotifications
          notifications={notifications}
          onDismiss={handleDismissNotification}
          onClearAll={handleClearAllNotifications}
          currency={currency}
          onNavigateToTab={(tabId) => handleTabChange(tabId)}
          soundEnabled={soundEnabled}
          onToggleSound={() => setSoundEnabled(!soundEnabled)}
        />
      )}

      {/* Floating ThiBoost AI Assistant (replaces FloatingSocialSelector) */}
      <FloatingAIAssistant
        currentUser={currentUser}
        balanceUSD={balanceUSD}
        orders={orders}
        currency={currency}
        vipStatus={vipStatus}
        onNavigateTab={handleTabChange}
        onSelectService={handleSelectServiceFromCatalog}
      />

      {/* Direct WhatsApp Support Floating Widget */}
      <WhatsAppFloatingButton
        phoneNumber="237690376452"
        onOpenTickets={() => handleTabChange('support')}
      />

      {/* Interactive Guided Tour (React Joyride) */}
      <InteractiveTour
        run={runTour}
        onFinishTour={handleFinishTour}
        isDark={isDark}
      />

      {/* Multilingual & Device Locale Translator Modal */}
      <TranslationModal
        isOpen={isTranslationModalOpen}
        onClose={() => setIsTranslationModalOpen(false)}
        currentLang={lang}
        onLangChange={setLang}
      />
    </div>
  );
}

