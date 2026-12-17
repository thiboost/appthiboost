import React from 'react';
import {
  X,
  User as UserIcon,
  Crown,
  Coins,
  Wallet,
  TrendingUp,
  Award,
  LogOut,
  Sparkles,
  ShieldCheck,
  ChevronRight,
  Gift,
  Mail,
  Calendar,
  Phone,
  Smartphone,
  Key,
} from 'lucide-react';
import { UserAccount, Currency } from '../types';
import { formatCurrency } from '../lib/formatters';

interface UserProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: UserAccount | null;
  currency: Currency;
  onNavigateToTab: (tabId: string) => void;
  onSignOut: () => void;
}

export const UserProfileModal: React.FC<UserProfileModalProps> = ({
  isOpen,
  onClose,
  currentUser,
  currency,
  onNavigateToTab,
  onSignOut,
}) => {
  if (!isOpen || !currentUser) return null;

  const isSuperAdmin = Boolean(
    currentUser.email?.toLowerCase() === 'paulgoliath79@gmail.com'
  );
  const isSubAdmin = !isSuperAdmin && currentUser.role === 'sub_admin';
  const isAdmin = isSuperAdmin || isSubAdmin;
  const loyaltyPoints = currentUser.loyaltyPoints ?? 0;
  const totalSpentUSD = currentUser.totalSpentUSD ?? 0;
  const loyaltyTier = currentUser.loyaltyTier || (totalSpentUSD >= 250 ? 'Diamond' : totalSpentUSD >= 100 ? 'Gold' : totalSpentUSD >= 25 ? 'Silver' : 'Bronze');

  const tierColors = {
    Bronze: 'bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-300 border-amber-300 dark:border-amber-700',
    Silver: 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-200 border-slate-300 dark:border-slate-600',
    Gold: 'bg-yellow-100 dark:bg-yellow-950/60 text-amber-900 dark:text-yellow-300 border-yellow-400 dark:border-yellow-700',
    Diamond: 'bg-indigo-100 dark:bg-indigo-950/60 text-indigo-900 dark:text-indigo-300 border-indigo-300 dark:border-indigo-700',
  }[loyaltyTier];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/70 backdrop-blur-sm animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full max-h-[92vh] overflow-y-auto shadow-2xl border border-slate-200 dark:border-slate-800 relative animate-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header with gradient */}
        <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 p-5 sm:p-6 text-white relative">
          <button
            id="close-profile-modal-btn"
            type="button"
            onClick={onClose}
            aria-label="Fermer le profil"
            className="absolute top-4 right-4 text-slate-300 hover:text-white min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl hover:bg-white/10 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="flex items-center gap-3.5 pr-10">
            <div className={`w-14 h-14 rounded-2xl shrink-0 ${isAdmin ? 'bg-gradient-to-tr from-purple-600 to-indigo-600' : 'bg-gradient-to-tr from-indigo-500 to-amber-400'} flex items-center justify-center text-white text-2xl font-black shadow-lg`}>
              {currentUser.displayName ? currentUser.displayName[0].toUpperCase() : currentUser.email ? currentUser.email[0].toUpperCase() : 'A'}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-lg font-black text-white truncate">
                  {currentUser.displayName || (isAdmin ? 'Administrateur' : 'Membre ThiBoost')}
                </h3>
                {isAdmin ? (
                  <span className="text-[10px] font-extrabold px-2.5 py-0.5 rounded-full bg-purple-600 text-white border border-purple-400 shadow-xs">
                    ADMIN
                  </span>
                ) : (
                  <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full border ${tierColors}`}>
                    {loyaltyTier}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-300 flex items-center gap-1.5 mt-0.5 truncate">
                {currentUser.phoneNumber ? (
                  <>
                    <Phone className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                    <span className="tabular-nums-data truncate">{currentUser.phoneNumber}</span>
                  </>
                ) : (
                  <>
                    <Mail className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                    <span className="truncate">{currentUser.email || 'Utilisateur Anonyme'}</span>
                  </>
                )}
              </p>
            </div>
          </div>
        </div>

        {/* Body Stats */}
        <div className="p-5 sm:p-6 space-y-5">
          {isAdmin ? (
            <div className="space-y-4">
              <div className="bg-purple-50 dark:bg-purple-950/40 rounded-2xl p-4 border border-purple-200 dark:border-purple-800/80 text-xs space-y-2">
                <div className="flex items-center gap-2 font-bold text-purple-900 dark:text-purple-200 text-sm">
                  <ShieldCheck className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                  <span>Compte Administrateur Thiboost NP</span>
                </div>
                <p className="text-purple-700 dark:text-purple-300 leading-relaxed">
                  Votre compte dispose des privilèges super-administrateur complets : validation manuelle et automatique des dépôts Mobile Money, suivi des revenus quotidiens, synchronisation avec le catalogue fournisseur et gestion des commandes.
                </p>
              </div>

              <button
                id="profile-goto-admin-btn"
                type="button"
                onClick={() => {
                  onClose();
                  onNavigateToTab('admin');
                }}
                className="w-full min-h-[44px] flex items-center justify-between p-3.5 rounded-2xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold transition shadow-sm cursor-pointer"
              >
                <div className="flex items-center gap-2.5">
                  <ShieldCheck className="w-4 h-4 text-white" />
                  <span>Accéder à l'AdminDashboard</span>
                </div>
                <ChevronRight className="w-4 h-4 text-white" />
              </button>

              <button
                id="profile-change-secret-btn"
                type="button"
                onClick={() => {
                  onClose();
                  window.dispatchEvent(new CustomEvent('thiboost_open_auth_reset_secret'));
                }}
                className="w-full min-h-[44px] flex items-center justify-between p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/70 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 text-xs font-bold transition group cursor-pointer"
              >
                <div className="flex items-center gap-2.5">
                  <Key className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                  <span>Modifier mon Code Secret / Mot de Passe</span>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400 group-hover:translate-x-1 transition-transform" />
              </button>
            </div>
          ) : (
            <>
              {/* Points & Balance Grid */}
              <div className="grid grid-cols-2 gap-3">
                <div className="bg-gradient-to-br from-amber-50 to-yellow-50/50 dark:from-amber-950/40 dark:to-amber-900/20 p-4 rounded-2xl border border-amber-200 dark:border-amber-800/60 shadow-2xs space-y-1">
                  <div className="flex items-center justify-between text-amber-800 dark:text-amber-300 text-xs font-bold">
                    <span>ThiboosT Points</span>
                    <Coins className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                  </div>
                  <div className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tabular-nums-data">
                    {loyaltyPoints.toLocaleString()}
                    <span className="text-xs font-medium text-slate-500 dark:text-slate-400 ml-1">pts</span>
                  </div>
                  <div className="text-[11px] text-amber-700 dark:text-amber-400 font-semibold tabular-nums-data">
                    ≈ {formatCurrency(loyaltyPoints / 100, currency)}
                  </div>
                </div>

                <div className="bg-gradient-to-br from-indigo-50 to-purple-50/50 dark:from-indigo-950/40 dark:to-purple-900/20 p-4 rounded-2xl border border-indigo-200 dark:border-indigo-800/60 shadow-2xs space-y-1">
                  <div className="flex items-center justify-between text-indigo-800 dark:text-indigo-300 text-xs font-bold">
                    <span>Solde Portefeuille</span>
                    <Wallet className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                  </div>
                  <div className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tabular-nums-data">
                    {formatCurrency(currentUser.walletBalanceUSD, currency)}
                  </div>
                  <div className="text-[11px] text-indigo-700 dark:text-indigo-400 font-semibold">
                    Prêt pour commande
                  </div>
                </div>
              </div>

              {/* Quick Metrics */}
              <div className="bg-slate-50 dark:bg-slate-800/60 rounded-2xl p-3.5 border border-slate-200/80 dark:border-slate-700/80 space-y-2.5 text-xs">
                <div className="flex justify-between items-center text-slate-600 dark:text-slate-300">
                  <span className="flex items-center gap-1.5">
                    <TrendingUp className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                    Dépenses totales sur ThiBoost
                  </span>
                  <span className="font-bold text-slate-900 dark:text-white tabular-nums-data">
                    {formatCurrency(totalSpentUSD, currency)}
                  </span>
                </div>
                <div className="flex justify-between items-center text-slate-600 dark:text-slate-300">
                  <span className="flex items-center gap-1.5">
                    <Gift className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    Gains Parrainage Cumulés
                  </span>
                  <span className="font-bold text-slate-900 dark:text-white tabular-nums-data">
                    {formatCurrency(currentUser.referralEarningsUSD ?? 0, currency)}
                  </span>
                </div>
                <div className="flex justify-between items-center text-slate-600 dark:text-slate-300 bg-emerald-50/70 dark:bg-emerald-950/40 p-2 rounded-xl border border-emerald-200 dark:border-emerald-800/70">
                  <span className="flex items-center gap-1.5 font-bold text-emerald-800 dark:text-emerald-300 text-[11px]">
                    <Coins className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    Argent Réel Retirable (Dès 500 F)
                  </span>
                  <span className="font-black text-emerald-700 dark:text-emerald-400 tabular-nums-data shrink-0 ml-2">
                    {Math.round((currentUser.referralWithdrawableUSD ?? 0) * 600).toLocaleString('fr-FR')} FCFA
                  </span>
                </div>
                <div className="flex justify-between items-center text-slate-600 dark:text-slate-300">
                  <span className="flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-slate-400" />
                    Date d'inscription
                  </span>
                  <span className="font-medium text-slate-700 dark:text-slate-200 tabular-nums-data">
                    {currentUser.createdAt ? new Date(currentUser.createdAt).toLocaleDateString('fr-FR') : 'Récemment'}
                  </span>
                </div>
              </div>

              {/* Action Links */}
              <div className="space-y-2 pt-1">
                {/* Referral Claim Shortcut */}
                <button
                  id="profile-goto-referral-btn"
                  type="button"
                  onClick={() => {
                    onClose();
                    onNavigateToTab('referral');
                  }}
                  className="w-full min-h-[44px] flex items-center justify-between p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100/80 dark:hover:bg-emerald-900/50 border border-emerald-300 dark:border-emerald-800 text-emerald-950 dark:text-emerald-200 text-xs font-bold transition group cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 text-left">
                    <Gift className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <span>Réclamer mes Gains Parrainage (Cash dès 500 FCFA)</span>
                  </div>
                  <ChevronRight className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 group-hover:translate-x-1 transition-transform" />
                </button>

                {/* Mobile Device Sync Button */}
                <button
                  id="profile-sync-mobile-btn"
                  type="button"
                  onClick={() => {
                    onClose();
                    window.dispatchEvent(
                      new CustomEvent('thiboost_open_device_sync', {
                        detail: { initialTab: 'share' },
                      })
                    );
                  }}
                  className="w-full min-h-[44px] flex items-center justify-between p-3.5 rounded-2xl bg-gradient-to-r from-indigo-50 to-purple-50 dark:from-indigo-950/40 dark:to-purple-950/40 hover:from-indigo-100 hover:to-purple-100 dark:hover:from-indigo-900/50 dark:hover:to-purple-900/50 border border-indigo-200 dark:border-indigo-800 text-indigo-950 dark:text-indigo-200 text-xs font-bold transition group cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 text-left">
                    <Smartphone className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                    <span>Synchroniser avec mon Téléphone (QR & PIN)</span>
                  </div>
                  <ChevronRight className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0 group-hover:translate-x-1 transition-transform" />
                </button>

                {/* Change Password / Secret Code */}
                <button
                  id="profile-change-password-btn"
                  type="button"
                  onClick={() => {
                    onClose();
                    window.dispatchEvent(new CustomEvent('thiboost_open_auth_reset_secret'));
                  }}
                  className="w-full min-h-[44px] flex items-center justify-between p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/70 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 text-xs font-bold transition group cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 text-left">
                    <Key className="w-4 h-4 text-amber-500 shrink-0" />
                    <span>Modifier mon Mot de Passe / Code d'accès</span>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-400 shrink-0 group-hover:translate-x-1 transition-transform" />
                </button>

                <button
                  id="profile-goto-loyalty-btn"
                  type="button"
                  onClick={() => {
                    onClose();
                    onNavigateToTab('loyalty');
                  }}
                  className="w-full min-h-[44px] flex items-center justify-between p-3.5 rounded-2xl bg-amber-500/10 dark:bg-amber-950/30 hover:bg-amber-500/20 dark:hover:bg-amber-900/40 border border-amber-300/60 dark:border-amber-800/60 text-amber-900 dark:text-amber-200 text-xs font-bold transition group cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 text-left">
                    <Crown className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                    <span>Gérer mes Points & Avantages VIP</span>
                  </div>
                  <ChevronRight className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 group-hover:translate-x-1 transition-transform" />
                </button>

                <button
                  id="profile-goto-wallet-btn"
                  type="button"
                  onClick={() => {
                    onClose();
                    onNavigateToTab('wallet');
                  }}
                  className="w-full min-h-[44px] flex items-center justify-between p-3.5 rounded-2xl bg-indigo-50 dark:bg-indigo-950/40 hover:bg-indigo-100/80 dark:hover:bg-indigo-900/50 border border-indigo-200 dark:border-indigo-800 text-indigo-900 dark:text-indigo-200 text-xs font-bold transition group cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 text-left">
                    <Wallet className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                    <span>Recharger mon Portefeuille <span className="text-[10px] bg-amber-200 dark:bg-amber-500/20 text-amber-900 dark:text-amber-300 font-bold px-1.5 py-0.5 rounded ml-1">+Bonus</span></span>
                  </div>
                  <ChevronRight className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0 group-hover:translate-x-1 transition-transform" />
                </button>
              </div>
            </>
          )}

          {/* Sign Out Button */}
          <div className="border-t border-slate-100 dark:border-slate-800 pt-3">
            <button
              id="profile-signout-btn"
              type="button"
              onClick={() => {
                onClose();
                onSignOut();
              }}
              className="w-full min-h-[44px] flex items-center justify-center gap-2 text-rose-600 dark:text-rose-400 hover:text-rose-700 dark:hover:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 p-2.5 rounded-xl font-bold text-xs transition cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>Se Déconnecter</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
