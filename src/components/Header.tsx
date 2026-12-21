import React, { useState, useEffect, useRef } from 'react';
import {
  Globe,
  LogOut,
  Calendar,
  Sun,
  Moon,
  UserRound,
  Key,
} from 'lucide-react';
import { Currency, ProviderAPIStatus, UserAccount } from '../types';
import { CURRENCIES } from '../data/servicesData';
import { formatCurrency } from '../lib/formatters';
import { isSuperAdminAccount } from '../lib/subAdminUtils';
import { BrandLogo } from './BrandLogo';
import { UserProfileModal } from './UserProfileModal';
import { MaleAIIcon } from './MaleAIIcon';
import { PlatformIcon } from './PlatformIcon';
import {
  IconQuickOrder,
  IconOrdersTrack,
  IconCatalogGrid,
  IconWalletGold,
  IconLoyaltyCrown,
  IconReferralGift,
  IconApiBridge,
  IconAnalyticsChart,
  IconSupportHeadset,
  IconAdminVault,
  IconMobileApp,
  IconPointsCoin,
  IconDepositPlus,
  IconCompassGuide,
  IconSignInDoor,
  IconSimMailVault,
  IconBankCard,
} from './ThiBoostIcons';
import { DayThemeConfig } from '../lib/theme';

interface HeaderProps {
  balanceUSD: number;
  currency: Currency;
  onCurrencyChange: (c: Currency) => void;
  lang: string;
  onLangChange?: (l: any) => void;
  onOpenTranslationModal?: () => void;
  onOpenDeposit: () => void;
  activeTab: string;
  onTabChange: (tab: string) => void;
  providerStatus?: ProviderAPIStatus | null;
  onSyncProvider?: () => void;
  syncingProvider?: boolean;
  currentUser?: UserAccount | null;
  onOpenAuthModal: (mode?: 'signin' | 'signup') => void;
  onSignOut: () => void;
  onOpenTrialModal?: () => void;
  onOpenApkModal?: () => void;
  onOpenDeviceSync?: () => void;
  isDark?: boolean;
  onToggleTheme?: () => void;
  onStartTour?: () => void;
  dayThemeConfig?: DayThemeConfig;
}

export const Header: React.FC<HeaderProps> = ({
  balanceUSD,
  currency,
  onCurrencyChange,
  lang,
  onLangChange,
  onOpenTranslationModal,
  onOpenDeposit,
  activeTab,
  onTabChange,
  providerStatus,
  onSyncProvider,
  syncingProvider,
  currentUser,
  onOpenAuthModal,
  onSignOut,
  onOpenTrialModal,
  onOpenApkModal,
  onOpenDeviceSync,
  isDark = true,
  onToggleTheme,
  onStartTour,
  dayThemeConfig,
}) => {
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [profileOpenPasswordFirst, setProfileOpenPasswordFirst] = useState(false);
  const userMenuContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!showUserMenu) return;
    const handleOutside = (event: MouseEvent | TouchEvent) => {
      if (
        userMenuContainerRef.current &&
        !userMenuContainerRef.current.contains(event.target as Node)
      ) {
        setShowUserMenu(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setShowUserMenu(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [showUserMenu]);

  const isSuperAdmin = isSuperAdminAccount(currentUser);
  const isSubAdmin = Boolean(currentUser && !isSuperAdmin && currentUser.role === 'sub_admin');
  const isAdmin = isSuperAdmin || isSubAdmin;
  const isDedicatedDashboardAdmin = isSuperAdmin;

  // Live real-time date & time for user's local country/timezone
  const [currentDateTime, setCurrentDateTime] = useState<Date>(new Date());
  const [userTimeZone, setUserTimeZone] = useState<string>('UTC');
  const [userLocationCity, setUserLocationCity] = useState<string>('');

  useEffect(() => {
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Africa/Douala';
      setUserTimeZone(tz);
      const city = tz.split('/').pop()?.replace(/_/g, ' ') || tz;
      setUserLocationCity(city);
    } catch {
      setUserTimeZone('Africa/Douala');
      setUserLocationCity('Douala');
    }
  }, []);

  useEffect(() => {
    const timer = setInterval(() => setCurrentDateTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const localeCode = lang === 'fr' ? 'fr-FR' : lang === 'en' ? 'en-US' : (lang || 'fr-FR');
  const rawDate = currentDateTime.toLocaleDateString(localeCode, {
    timeZone: userTimeZone,
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  const displayDate = rawDate.charAt(0).toUpperCase() + rawDate.slice(1);
  const formattedTime = currentDateTime.toLocaleTimeString(localeCode, {
    timeZone: userTimeZone,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  const translations: Record<string, Record<string, string>> = {
    fr: {
      tagline: 'Leader mondial des services SMM & Croissance Réseaux Sociaux',
      status: 'Serveurs Opérationnels',
      landing: 'Accueil / Découvrir',
      addFunds: 'Recharger',
      newOrder: 'Nouvelle Commande',
      orders: 'Mes Commandes',
      services: 'Catalogue',
      telecom: 'Achat Numéro & Email',
      cards: 'Cartes Visa',
      wallet: 'ThiBoost Pay',
      loyalty: 'ThiBoost Point',
      referral: 'Parrainage (+10%)',
      ai: 'Studio Multimédia IA',
      gmail: 'Gmail',
      api: 'API Revendeur',
      support: 'Support 24/7',
      analytics: 'Statistiques',
      tour: 'Visite Guidée 🚀',
      themeDark: 'Mode Sombre',
      themeLight: 'Mode Clair',
    },
    en: {
      tagline: 'World Leading SMM Panel & Social Media Growth',
      status: 'Servers Operational',
      landing: 'Home / Explore',
      addFunds: 'Add Funds',
      newOrder: 'New Order',
      orders: 'My Orders',
      services: 'Services',
      telecom: 'Buy Numbers & Email',
      cards: 'Visa Cards',
      wallet: 'Add Funds',
      loyalty: 'ThiBoost Point',
      referral: 'Referral (+10%)',
      ai: 'AI Optimizer',
      gmail: 'Gmail',
      api: 'Reseller API',
      support: '24/7 Support',
      analytics: 'Analytics',
      tour: 'Guided Tour 🚀',
      themeDark: 'Dark Mode',
      themeLight: 'Light Mode',
    },
    es: {
      tagline: 'Líder mundial en servicios SMM y Crecimiento en Redes',
      status: 'Servidores Operativos',
      landing: 'Inicio / Explorar',
      addFunds: 'Recargar',
      newOrder: 'Nuevo Pedido',
      orders: 'Mis Pedidos',
      services: 'Catálogo',
      telecom: 'Comprar Número & Email',
      cards: 'Tarjetas Visa',
      wallet: 'ThiBoost Pay',
      loyalty: 'Puntos ThiBoost',
      referral: 'Afiliación (+10%)',
      ai: 'Estudio Multimedia IA',
      gmail: 'Gmail',
      api: 'API Revendedor',
      support: 'Soporte 24/7',
      analytics: 'Estadísticas',
      tour: 'Visita Guiada 🚀',
      themeDark: 'Modo Oscuro',
      themeLight: 'Modo Claro',
    },
    pt: {
      tagline: 'Líder mundial em serviços SMM e Crescimento Digital',
      status: 'Servidores Operacionais',
      landing: 'Início / Explorar',
      addFunds: 'Recarregar',
      newOrder: 'Novo Pedido',
      orders: 'Meus Pedidos',
      services: 'Catálogo',
      telecom: 'Comprar Número & Email',
      cards: 'Cartões Visa',
      wallet: 'ThiBoost Pay',
      loyalty: 'Pontos ThiBoost',
      referral: 'Indicação (+10%)',
      ai: 'Estúdio IA',
      gmail: 'Gmail',
      api: 'API Revendedor',
      support: 'Suporte 24/7',
      analytics: 'Estatísticas',
      tour: 'Tour Guiado 🚀',
      themeDark: 'Modo Escuro',
      themeLight: 'Modo Claro',
    },
    de: {
      tagline: 'Weltweit führendes SMM-Panel & Social-Media-Wachstum',
      status: 'Server Betriebsbereit',
      landing: 'Startseite',
      addFunds: 'Guthaben aufladen',
      newOrder: 'Neue Bestellung',
      orders: 'Meine Bestellungen',
      services: 'Katalog',
      telecom: 'Nummern & E-Mail',
      cards: 'Visa-Karten',
      wallet: 'ThiBoost Pay',
      loyalty: 'ThiBoost Punkte',
      referral: 'Empfehlungen (+10%)',
      ai: 'KI Studio',
      gmail: 'Gmail',
      api: 'Wiederverkäufer-API',
      support: '24/7 Support',
      analytics: 'Statistiken',
      tour: 'Geführte Tour 🚀',
      themeDark: 'Dunkler Modus',
      themeLight: 'Heller Modus',
    },
    ar: {
      tagline: 'الرائد عالمياً في خدمات SMM ونمو الشبكات الاجتماعية',
      status: 'الخوادم تعمل بنجاح',
      landing: 'الرئيسية / استكشف',
      addFunds: 'شحن الرصيد',
      newOrder: 'طلب جديد',
      orders: 'طلباتي',
      services: 'الخدمات',
      telecom: 'شراء رقم وبريد',
      cards: 'بطاقات فيزا',
      wallet: 'محفظة ThiBoost',
      loyalty: 'نقاط ThiBoost',
      referral: 'الإحالة (+10%)',
      ai: 'استوديو الذكاء الاصطناعي',
      gmail: 'Gmail',
      api: 'واجهة API للموزعين',
      support: 'دعم 24/7',
      analytics: 'الإحصائيات',
      tour: 'جولة تعريفية 🚀',
      themeDark: 'الوضع الداكن',
      themeLight: 'الوضع الفاتح',
    },
  };
  const t = translations[lang] || translations[lang.slice(0, 2)] || translations.fr;

  return (
    <header id="thiboost-header" className="bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl border-b border-slate-200/80 dark:border-slate-800 sticky top-0 z-40 w-full shrink-0 transition-colors duration-200">
      {/* Top Day-Theme Accent Strip */}
      <div
        className="h-1 w-full transition-all duration-300"
        style={{
          background: `linear-gradient(90deg, ${dayThemeConfig?.primaryHex || '#2563eb'}, ${dayThemeConfig?.accentHex || '#f97316'})`,
        }}
        aria-hidden="true"
      />
      {/* Top Utility Bar - Clean unboxed metadata + quick controls */}
      <div className="max-w-7xl mx-auto px-3 sm:px-6 py-1 border-b border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 gap-2">
        <div id="header-datetime-display" className="notranslate flex items-center gap-1.5 sm:gap-2 min-w-0 text-[10px] sm:text-xs" translate="no">
          <Calendar className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0 hidden xs:block" />
          <span className="font-medium text-slate-600 dark:text-slate-300 truncate max-w-[95px] sm:max-w-none">{displayDate}</span>
          <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
          <span className="font-mono font-semibold text-indigo-600 dark:text-indigo-400 tabular-nums-data shrink-0">{formattedTime}</span>
          {userLocationCity && (
            <span className="hidden md:inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400 shrink-0" title={`Fuseau horaire : ${userTimeZone}`}>
              <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
              <span>{userLocationCity}</span>
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {onToggleTheme && (
            <button
              id="header-theme-toggle-btn"
              type="button"
              onClick={onToggleTheme}
              className="flex items-center justify-center w-7 h-7 sm:w-8 sm:h-8 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
              title={isDark ? t.themeLight : t.themeDark}
              aria-label={isDark ? t.themeLight : t.themeDark}
            >
              {isDark ? <Sun className="w-3.5 h-3.5 text-amber-400" /> : <Moon className="w-3.5 h-3.5 text-slate-600" />}
            </button>
          )}

          <div className="flex items-center gap-1 bg-slate-100/80 dark:bg-slate-800/80 px-2 py-1 rounded-lg border border-slate-200/80 dark:border-slate-700">
            <select
              id="currency-select"
              value={currency}
              onChange={(e) => onCurrencyChange(e.target.value as Currency)}
              aria-label="Sélectionner la devise"
              className="bg-transparent text-slate-800 dark:text-slate-100 font-semibold focus:outline-none cursor-pointer text-[11px] max-w-[72px] sm:max-w-[96px] truncate"
            >
              {Object.keys(CURRENCIES).map((cKey) => {
                const cfg = CURRENCIES[cKey as Currency];
                const flag = cfg.flag ? `${cfg.flag} ` : '🌍 ';
                return (
                  <option key={cKey} value={cKey} className="bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100">
                    {flag}{cfg.code} — {cfg.label}
                  </option>
                );
              })}
            </select>
          </div>

          {onOpenTranslationModal && (
            <button
              id="header-lang-btn"
              type="button"
              onClick={onOpenTranslationModal}
              className="flex items-center gap-1 bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 px-2 py-1 rounded-lg border border-indigo-200/80 dark:border-indigo-800/60 transition active:scale-95 cursor-pointer font-bold text-[11px] whitespace-nowrap shrink-0"
              title="Activer le traducteur selon votre pays et appareil"
              aria-label="Activer le traducteur automatique"
            >
              <Globe className="w-3 h-3 text-indigo-600 dark:text-indigo-400 shrink-0" />
              <span className="uppercase">{(lang ? lang.slice(0, 2) : 'FR').toUpperCase()}</span>
            </button>
          )}
        </div>
      </div>

      {/* Main Header */}
      <div className="max-w-7xl mx-auto px-3 sm:px-6 py-2 sm:py-2.5 flex items-center justify-between gap-2 sm:gap-4">
        <div id="thiboost-brand-logo" className="flex items-center min-w-0 shrink-0">
          <button
            id="brand-logo-btn"
            onClick={() => onTabChange(isAdmin ? 'admin' : 'new-order')}
            className="text-left group cursor-pointer min-w-0"
            title={isAdmin ? 'Tableau de Bord Admin' : 'Aller à la commande'}
          >
            <BrandLogo size="lg" showSubtitle={false} className="origin-left" />
          </button>
        </div>

        {/* User Balance & Action */}
        <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
          {isAdmin ? (
            <button
              id="header-admin-active-pill"
              onClick={() => onTabChange('admin')}
              className="flex items-center gap-1.5 bg-purple-700 hover:bg-purple-800 text-white px-3 py-2 rounded-xl text-xs font-bold shadow-xs cursor-pointer transition active:scale-95 whitespace-nowrap shrink-0"
              title="Espace Administrateur Sécurisé"
            >
              <IconAdminVault className="w-4 h-4 text-white shrink-0" />
              <span className="hidden sm:inline">
                {isDedicatedDashboardAdmin
                  ? <>Admin Principal (<span translate="no" className="notranslate">ThiBoost NP</span>)</>
                  : isSubAdmin
                  ? 'Admin Adjoint'
                  : 'Espace Administrateur'}
              </span>
              <span className="sm:hidden" translate="no">
                {isDedicatedDashboardAdmin ? <span className="notranslate">ThiBoost NP</span> : isSubAdmin ? 'Adjoint' : 'Admin'}
              </span>
            </button>
          ) : (
            <>
              {currentUser && (
                <button
                  id="header-loyalty-pill"
                  onClick={() => onTabChange('loyalty')}
                  className="hidden lg:flex items-center gap-1.5 bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100 dark:hover:bg-amber-900/50 text-amber-900 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60 px-3 py-1.5 rounded-xl text-xs font-bold transition active:scale-95 cursor-pointer whitespace-nowrap shrink-0 tabular-nums-data"
                  title="Voir mes ThiboosT Points et avantages fidélité"
                >
                  <IconPointsCoin className="w-4 h-4 shrink-0" />
                  <span>{(currentUser.loyaltyPoints ?? 0).toLocaleString()} pts</span>
                </button>
              )}

              <div
                id="wallet-balance-pill"
                onClick={onOpenDeposit}
                className="flex items-center gap-1.5 sm:gap-2 bg-slate-50 dark:bg-slate-800/90 hover:bg-slate-100 dark:hover:bg-slate-800 px-2 sm:px-3 py-1 sm:py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 cursor-pointer transition group shrink-0"
              >
                <div className="hidden min-[400px]:flex w-7 h-7 rounded-lg bg-slate-950 dark:bg-slate-950 border border-amber-400/50 items-center justify-center text-white shrink-0 shadow-xs">
                  <IconWalletGold className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-[9px] text-slate-500 dark:text-slate-400 font-semibold leading-none">Solde</div>
                  <div className="text-xs sm:text-sm font-bold text-emerald-600 dark:text-emerald-400 leading-tight whitespace-nowrap tabular-nums-data">
                    {formatCurrency(balanceUSD, currency)}
                  </div>
                </div>
              </div>

              <button
                id="header-deposit-btn"
                onClick={onOpenDeposit}
                className="hidden lg:flex items-center justify-center gap-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-semibold min-h-[36px] sm:min-h-[40px] px-2.5 sm:px-4 rounded-xl shadow-xs transition active:scale-95 cursor-pointer whitespace-nowrap shrink-0"
                title="Recharger le compte"
              >
                <IconDepositPlus className="w-4 h-4 shrink-0" />
                <span className="hidden sm:inline">{t.addFunds}</span>
              </button>

              {onOpenApkModal && (
                <button
                  id="header-apk-btn"
                  onClick={onOpenApkModal}
                  className="hidden md:flex items-center gap-1.5 bg-slate-900 dark:bg-slate-800 hover:bg-black dark:hover:bg-slate-700 text-white text-xs font-semibold min-h-[40px] px-3 rounded-xl border border-amber-400/30 transition active:scale-95 cursor-pointer whitespace-nowrap shrink-0"
                  title="Applications mobiles ThiBoost pour Android (APK) et iPhone (iOS)"
                >
                  <IconMobileApp className="w-4 h-4 text-white shrink-0" />
                  <span className="hidden lg:inline">App Mobile</span>
                  <span className="lg:hidden">App</span>
                </button>
              )}
            </>
          )}

          {currentUser ? (
            <div ref={userMenuContainerRef} className="relative">
              <button
                id="header-user-menu-btn"
                type="button"
                aria-expanded={showUserMenu}
                aria-haspopup="menu"
                onClick={() => setShowUserMenu((prev) => !prev)}
                className="flex items-center gap-2 bg-slate-50 dark:bg-slate-800/90 hover:bg-slate-100 dark:hover:bg-slate-800 p-1 sm:px-2.5 sm:py-1 rounded-xl border border-slate-200 dark:border-slate-700 cursor-pointer transition min-h-[38px] sm:min-h-[40px]"
              >
                <div className={`w-7 h-7 rounded-lg flex items-center justify-center text-white shrink-0 ${isAdmin ? 'bg-purple-600' : 'bg-indigo-600'}`}>
                  <UserRound className="w-4 h-4 stroke-[2.2]" />
                </div>
                <div className="hidden md:block text-left">
                  <div className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate max-w-[120px]">
                    {currentUser.displayName || 'Mon Compte'}
                  </div>
                  <div className="text-[10px] font-medium text-slate-500 dark:text-slate-400 tabular-nums-data">
                    {isSuperAdmin ? 'Admin Principal' : isSubAdmin ? 'Admin Adjoint' : `${currentUser.loyaltyPoints ?? 0} pts`}
                  </div>
                </div>
              </button>

              {/* User Dropdown Menu */}
              {showUserMenu && (
                <div
                  id="header-user-dropdown"
                  className="absolute right-0 mt-2 w-64 max-w-[calc(100vw-1.5rem)] bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 py-2 z-50 animate-in fade-in zoom-in-95 duration-100 text-slate-900 dark:text-slate-100"
                >
                  <div className="px-4 py-2.5 border-b border-slate-100 dark:border-slate-800">
                    <div className="flex items-center justify-between">
                      <div className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                        {currentUser.displayName || 'Utilisateur Connecté'}
                      </div>
                      {isAdmin && (
                        <span className="text-[9px] bg-purple-100 dark:bg-purple-950/80 text-purple-800 dark:text-purple-300 font-extrabold px-1.5 py-0.2 rounded">
                          {isSubAdmin ? 'ADJOINT' : 'ADMIN'}
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                      {currentUser.phoneNumber || currentUser.email || 'Session Invité'}
                    </div>
                    {/* Points badge */}
                    <div className="mt-1 flex items-center justify-between">
                      <div className="text-[11px] font-bold text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50 px-2 py-0.5 rounded border border-amber-200 dark:border-amber-800/60 flex items-center gap-1">
                        <IconPointsCoin className="w-3.5 h-3.5" />
                        <span>{(currentUser.loyaltyPoints ?? 0).toLocaleString()} Points</span>
                      </div>
                      {currentUser.referralCode && (
                        <div className="text-[10px] font-mono text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/50 px-1.5 py-0.5 rounded border border-indigo-200 dark:border-indigo-800 font-bold">
                          {currentUser.referralCode}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="p-1">
                    {isAdmin ? (
                      /* Admin-only user menu */
                      <>
                        <button
                          id="menu-btn-admin"
                          type="button"
                          onClick={() => {
                            onTabChange('admin');
                            setShowUserMenu(false);
                          }}
                          className="w-full flex items-center justify-between px-3 py-2.5 text-xs font-bold text-purple-700 dark:text-purple-300 bg-purple-50/80 dark:bg-purple-950/60 hover:bg-purple-100 dark:hover:bg-purple-900/80 rounded-xl transition text-left cursor-pointer group mb-1 border border-purple-200 dark:border-purple-800"
                        >
                          <div className="flex items-center gap-2.5">
                            <IconAdminVault className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                            <span>AdminDashboard</span>
                          </div>
                          <span className="text-[10px] bg-purple-600 text-white px-2 py-0.5 rounded font-black">
                            ACTIF
                          </span>
                        </button>
                        <button
                          id="menu-btn-admin-profile"
                          type="button"
                          onClick={() => {
                            setShowUserMenu(false);
                            setProfileOpenPasswordFirst(false);
                            setShowProfileModal(true);
                          }}
                          className="w-full flex items-center justify-between px-3 py-2 text-xs font-bold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition text-left cursor-pointer"
                        >
                          <div className="flex items-center gap-2.5">
                            <UserRound className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                            <span>Mon Profil & Sécurité</span>
                          </div>
                          <span className="text-[10px] text-slate-400 font-medium">Voir</span>
                        </button>
                        <button
                          id="menu-btn-admin-password"
                          type="button"
                          onClick={() => {
                            setShowUserMenu(false);
                            setProfileOpenPasswordFirst(true);
                            setShowProfileModal(true);
                          }}
                          className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition text-left cursor-pointer"
                        >
                          <Key className="w-4 h-4 text-amber-500" />
                          <span>Changer mon mot de passe</span>
                        </button>
                      </>
                    ) : (
                      /* Regular Client user menu */
                      <>
                        {/* Profile modal button */}
                        <button
                          id="menu-btn-profile"
                          type="button"
                          onClick={() => {
                            setShowUserMenu(false);
                            setProfileOpenPasswordFirst(false);
                            setShowProfileModal(true);
                          }}
                          className="w-full flex items-center justify-between px-3 py-2 text-xs font-bold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition text-left cursor-pointer group"
                        >
                          <div className="flex items-center gap-2.5">
                            <UserRound className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                            <span>Mon Profil & Statut</span>
                          </div>
                          <span className="text-[10px] text-slate-400 font-medium">Voir</span>
                        </button>
                        <button
                          id="menu-btn-change-password"
                          type="button"
                          onClick={() => {
                            setShowUserMenu(false);
                            setProfileOpenPasswordFirst(true);
                            setShowProfileModal(true);
                          }}
                          className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition text-left cursor-pointer"
                        >
                          <Key className="w-4 h-4 text-amber-500" />
                          <span>Changer mon mot de passe</span>
                        </button>

                        {/* Cross-Device Phone Sync Shortcut */}
                        <button
                          id="menu-btn-devicesync"
                          onClick={() => {
                            setShowUserMenu(false);
                            if (onOpenDeviceSync) onOpenDeviceSync();
                            else window.dispatchEvent(new CustomEvent('thiboost_open_device_sync', { detail: { initialTab: 'share' } }));
                          }}
                          className="w-full flex items-center justify-between px-3 py-2 text-xs font-bold text-indigo-700 dark:text-indigo-300 bg-indigo-50/70 dark:bg-indigo-950/40 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 rounded-xl transition text-left cursor-pointer group my-0.5 border border-indigo-200/60 dark:border-indigo-800/50"
                        >
                          <div className="flex items-center gap-2.5">
                            <IconMobileApp className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                            <span>Sync Téléphone (QR & PIN)</span>
                          </div>
                          <span className="text-[10px] bg-indigo-600 text-white font-black px-1.5 py-0.5 rounded">
                            Multi-Écran
                          </span>
                        </button>

                        {/* Loyalty Tab Shortcut */}
                        <button
                          id="menu-btn-loyalty"
                          onClick={() => {
                            onTabChange('loyalty');
                            setShowUserMenu(false);
                          }}
                          className="w-full flex items-center justify-between px-3 py-2 text-xs font-bold text-amber-900 dark:text-amber-300 bg-amber-50/60 dark:bg-amber-950/40 hover:bg-amber-100/80 dark:hover:bg-amber-900/60 rounded-xl transition text-left cursor-pointer group my-0.5 border border-amber-200/50 dark:border-amber-800/40"
                        >
                          <div className="flex items-center gap-2.5">
                            <IconLoyaltyCrown className="w-4 h-4 text-slate-900 dark:text-slate-100" />
                            <span>ThiBoost Point</span>
                          </div>
                          <span className="text-[10px] bg-amber-400 text-slate-950 font-black px-1.5 py-0.2 rounded">
                            {(currentUser.loyaltyPoints ?? 0)} pts
                          </span>
                        </button>

                        <button
                          id="menu-btn-referral"
                          onClick={() => {
                            onTabChange('referral');
                            setShowUserMenu(false);
                          }}
                          className="w-full flex items-center justify-between px-3 py-2 text-xs font-bold text-slate-800 dark:text-slate-200 hover:bg-amber-50 dark:hover:bg-slate-800 rounded-xl transition text-left cursor-pointer group"
                        >
                          <div className="flex items-center gap-2.5">
                            <IconReferralGift className="w-4 h-4 text-slate-800 dark:text-slate-200" />
                            <span>Parrainage & Gains</span>
                          </div>
                          <span className="text-[9px] bg-amber-200 dark:bg-amber-900 text-amber-900 dark:text-amber-200 px-1 py-0.2 rounded font-bold">
                            +10%
                          </span>
                        </button>

                        {onOpenTrialModal && !currentUser?.hasClaimedFbTrial && (
                          <button
                            id="menu-btn-trial"
                            onClick={() => {
                              setShowUserMenu(false);
                              onOpenTrialModal();
                            }}
                            className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-blue-700 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-slate-800 rounded-xl transition text-left cursor-pointer"
                          >
                            <PlatformIcon platform="facebook" className="w-4 h-4 rounded-xs shrink-0" />
                            <span>Essai 10 Followers FB</span>
                          </button>
                        )}

                        {/* Tour Shortcut in User Menu */}
                        {onStartTour && (
                          <button
                            id="menu-btn-tour"
                            onClick={() => {
                              setShowUserMenu(false);
                              onStartTour();
                            }}
                            className="w-full flex items-center justify-between px-3 py-2 text-xs font-bold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 rounded-xl transition text-left cursor-pointer group"
                          >
                            <div className="flex items-center gap-2.5">
                              <IconCompassGuide className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                              <span>Visite Guidée Interactive</span>
                            </div>
                            <span className="text-[10px] bg-indigo-100 dark:bg-indigo-900 text-indigo-800 dark:text-indigo-200 px-1.5 py-0.2 rounded font-black">
                              Tour
                            </span>
                          </button>
                        )}

                        {/* APK Download in User Menu */}
                        {onOpenApkModal && (
                          <button
                            id="menu-btn-apk"
                            onClick={() => {
                              setShowUserMenu(false);
                              onOpenApkModal();
                            }}
                            className="w-full flex items-center justify-between px-3 py-2 text-xs font-bold text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 rounded-xl transition text-left cursor-pointer group"
                          >
                            <div className="flex items-center gap-2.5">
                              <IconMobileApp className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                              <span>Installer l'App (Android & iPhone)</span>
                            </div>
                            <span className="text-[9px] bg-emerald-100 dark:bg-emerald-900 text-emerald-800 dark:text-emerald-200 px-1.5 py-0.2 rounded font-bold">
                              v1.0.4
                            </span>
                          </button>
                        )}

                        <button
                          id="menu-btn-orders"
                          onClick={() => {
                            onTabChange('orders');
                            setShowUserMenu(false);
                          }}
                          className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-xl transition text-left cursor-pointer"
                        >
                          <IconOrdersTrack className="w-4 h-4 text-slate-500 dark:text-slate-400" />
                          <span>Mes Commandes</span>
                        </button>

                        <button
                          id="menu-btn-wallet"
                          onClick={() => {
                            onTabChange('wallet');
                            setShowUserMenu(false);
                          }}
                          className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-xl transition text-left cursor-pointer"
                        >
                          <IconWalletGold className="w-4 h-4 text-slate-500 dark:text-slate-400" />
                          <span>Gérer mon Solde</span>
                        </button>
                      </>
                    )}
                  </div>

                  <div className="border-t border-slate-100 dark:border-slate-800 pt-1 mt-1 px-1">
                    <button
                      id="menu-btn-signout"
                      onClick={() => {
                        setShowUserMenu(false);
                        onSignOut();
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-xl transition text-left cursor-pointer"
                    >
                      <LogOut className="w-4 h-4 text-rose-500" />
                      <span>Se Déconnecter</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="flex items-center gap-1.5">
              <button
                id="header-signin-btn"
                onClick={() => onOpenAuthModal('signin')}
                className="flex items-center gap-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs sm:text-sm font-bold px-3 py-2 rounded-xl transition cursor-pointer"
              >
                <IconSignInDoor className="w-4 h-4 text-slate-600 dark:text-slate-300" />
                <span className="hidden sm:inline">Connexion</span>
              </button>
              <button
                id="header-signup-btn"
                onClick={() => onOpenAuthModal('signup')}
                className="hidden md:flex items-center gap-1 bg-slate-900 dark:bg-indigo-600 hover:bg-black dark:hover:bg-indigo-700 text-white text-xs sm:text-sm font-bold px-3.5 py-2 rounded-xl shadow-xs transition cursor-pointer"
              >
                <span>Inscription</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Navigation Tabs Bar - Crisp single-line segmented/underline tabs */}
      <div className="max-w-7xl mx-auto px-2 sm:px-6 overflow-x-auto overscroll-x-contain no-scrollbar touch-pan-x scroll-smooth">
        <nav className="flex items-center gap-1 border-t border-slate-100 dark:border-slate-800/80 py-1">
          {(isDedicatedDashboardAdmin
            ? [
                {
                  id: 'admin',
                  label: 'AdminDashboard (Contrôle Total)',
                  icon: IconAdminVault,
                  isAdminSpecial: true,
                },
              ]
            : [
                ...(isAdmin
                  ? [
                      {
                        id: 'admin',
                        label: 'AdminDashboard',
                        icon: IconAdminVault,
                        isAdminSpecial: true,
                      },
                    ]
                  : []),
                { id: 'new-order', label: t.newOrder, icon: IconQuickOrder },
                { id: 'orders', label: t.orders, icon: IconOrdersTrack },
                { id: 'services', label: t.services, icon: IconCatalogGrid },
                { id: 'telecom-shop', label: t.telecom || 'Achat Numéro & Email', icon: IconSimMailVault },
                { id: 'virtual-cards', label: t.cards || 'Cartes Visa', icon: IconBankCard },
                { id: 'wallet', label: t.wallet, icon: IconWalletGold },
                { id: 'loyalty', label: t.loyalty, icon: IconLoyaltyCrown },
                { id: 'referral', label: t.referral, icon: IconReferralGift },
                { id: 'ai-optimizer', label: t.ai, icon: MaleAIIcon },
                { id: 'api-reseller', label: t.api, icon: IconApiBridge },
                { id: 'analytics', label: t.analytics, icon: IconAnalyticsChart },
                { id: 'support', label: t.support, icon: IconSupportHeadset },
              ]
          ).map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            const isSpecialAdmin = (tab as any).isAdminSpecial;

            return (
              <button
                key={tab.id}
                id={`nav-tab-${tab.id}`}
                onClick={() => onTabChange(tab.id)}
                className={`flex items-center gap-1.5 px-3 py-1.5 sm:py-2 text-xs sm:text-[13px] font-semibold rounded-xl whitespace-nowrap transition-all cursor-pointer shrink-0 ${
                  isSpecialAdmin
                    ? isActive
                      ? 'bg-purple-600 text-white shadow-xs'
                      : 'bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 hover:bg-purple-100 dark:hover:bg-purple-900/60'
                    : isActive
                    ? 'bg-indigo-50 dark:bg-indigo-950/80 text-indigo-700 dark:text-indigo-300'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100/80 dark:hover:bg-slate-800/60'
                }`}
              >
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    isSpecialAdmin
                      ? isActive
                        ? 'text-white'
                        : 'text-purple-600 dark:text-purple-400'
                      : isActive
                      ? 'text-indigo-600 dark:text-indigo-400'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* User Profile Modal */}
      <UserProfileModal
        isOpen={showProfileModal}
        onClose={() => {
          setShowProfileModal(false);
          setProfileOpenPasswordFirst(false);
        }}
        currentUser={currentUser || null}
        currency={currency}
        onNavigateToTab={(tab) => onTabChange(tab)}
        onSignOut={onSignOut}
        initialShowPasswordForm={profileOpenPasswordFirst}
      />
    </header>
  );
};
