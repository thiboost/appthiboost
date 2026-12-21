import React, { useEffect, useState } from 'react';
import {
  X,
  UserRound,
  Crown,
  Coins,
  Wallet,
  TrendingUp,
  LogOut,
  ShieldCheck,
  ChevronRight,
  Gift,
  Mail,
  Calendar,
  Phone,
  Smartphone,
  Key,
  Lock,
  Eye,
  EyeOff,
  Check,
  CheckCircle2,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import { UserAccount, Currency } from '../types';
import { formatCurrency } from '../lib/formatters';
import { isSuperAdminAccount } from '../lib/subAdminUtils';
import { authFetch, setInMemorySessionToken } from '../lib/authSession';

interface UserProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: UserAccount | null;
  currency: Currency;
  onNavigateToTab: (tabId: string) => void;
  onSignOut: () => void;
  initialShowPasswordForm?: boolean;
}

export const UserProfileModal: React.FC<UserProfileModalProps> = ({
  isOpen,
  onClose,
  currentUser,
  currency,
  onNavigateToTab,
  onSignOut,
  initialShowPasswordForm = false,
}) => {
  const [showPasswordForm, setShowPasswordForm] = useState(initialShowPasswordForm);
  const [hasPassword, setHasPassword] = useState<boolean>(true);
  const [forgotCurrent, setForgotCurrent] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrentPw, setShowCurrentPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);
  const [showConfirmPw, setShowConfirmPw] = useState(false);
  const [pwLoading, setPwLoading] = useState(false);
  const [pwStatus, setPwStatus] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    if (isOpen) {
      setShowPasswordForm(initialShowPasswordForm);
      setPwStatus(null);
      setForgotCurrent(false);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    }
  }, [isOpen, initialShowPasswordForm]);

  useEffect(() => {
    if (!isOpen) return;
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleEscape);
    return () => document.removeEventListener('keydown', handleEscape);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isOpen || !showPasswordForm || !currentUser) return;
    let active = true;
    authFetch('/api/auth/password-status')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data?.success && typeof data.hasPassword === 'boolean') {
          setHasPassword(data.hasPassword);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [isOpen, showPasswordForm, currentUser]);

  if (!isOpen || !currentUser) return null;

  const isSuperAdmin = isSuperAdminAccount(currentUser);
  const isSubAdmin = !isSuperAdmin && currentUser.role === 'sub_admin';
  const isAdmin = isSuperAdmin || isSubAdmin;
  const loyaltyPoints = currentUser.loyaltyPoints ?? 0;
  const totalSpentUSD = currentUser.totalSpentUSD ?? 0;
  const walletBalanceUSD = Number(currentUser.walletBalanceUSD ?? 0) || 0;
  const loyaltyTier =
    currentUser.loyaltyTier ||
    (totalSpentUSD >= 250 ? 'Diamond' : totalSpentUSD >= 100 ? 'Gold' : totalSpentUSD >= 25 ? 'Silver' : 'Bronze');

  const tierColors = {
    Bronze: 'bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-300 border-amber-300 dark:border-amber-700',
    Silver: 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-200 border-slate-300 dark:border-slate-600',
    Gold: 'bg-yellow-100 dark:bg-yellow-950/60 text-amber-900 dark:text-yellow-300 border-yellow-400 dark:border-yellow-700',
    Diamond: 'bg-indigo-100 dark:bg-indigo-950/60 text-indigo-900 dark:text-indigo-300 border-indigo-300 dark:border-indigo-700',
  }[loyaltyTier];

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwStatus(null);

    if (hasPassword && !forgotCurrent && !currentPassword) {
      setPwStatus({ type: 'error', text: 'Veuillez saisir votre mot de passe actuel.' });
      return;
    }
    if (newPassword.length < 6) {
      setPwStatus({ type: 'error', text: 'Le nouveau mot de passe doit contenir au moins 6 caractères.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwStatus({ type: 'error', text: 'Les deux nouveaux mots de passe ne correspondent pas.' });
      return;
    }

    setPwLoading(true);
    try {
      let res: Response;
      if (forgotCurrent && hasPassword) {
        const identifier = currentUser.phoneNumber || currentUser.email || currentUser.uid;
        res = await authFetch('/api/auth/reset-secret', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            identifier,
            resetOption: 'forgot',
            newPassword,
            confirmNewPassword: confirmPassword,
            securityAnswer: currentUser.displayName || currentUser.email || currentUser.referralCode || '',
          }),
        });
      } else {
        res = await authFetch('/api/auth/change-password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            currentPassword,
            newPassword,
            confirmNewPassword: confirmPassword,
          }),
        });
      }

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.success) {
        setPwStatus({
          type: 'error',
          text: data?.error || 'Impossible de modifier le mot de passe pour le moment.',
        });
        return;
      }

      if (data.token) {
        setInMemorySessionToken(data.token);
      }
      setHasPassword(true);
      setForgotCurrent(false);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPwStatus({
        type: 'success',
        text: data?.message || 'Votre mot de passe a été modifié avec succès !',
      });
    } catch {
      setPwStatus({
        type: 'error',
        text: 'Erreur réseau lors de la modification du mot de passe. Réessayez.',
      });
    } finally {
      setPwLoading(false);
    }
  };

  return (
    <div
      id="user-profile-modal-overlay"
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/70 backdrop-blur-sm animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        id="user-profile-modal-card"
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
            <div
              className={`w-14 h-14 rounded-2xl shrink-0 ${
                isAdmin ? 'bg-gradient-to-tr from-purple-600 to-indigo-600' : 'bg-gradient-to-tr from-indigo-500 to-amber-400'
              } flex items-center justify-center text-white shadow-lg`}
            >
              <UserRound className="w-7 h-7 stroke-[2.1]" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-lg font-black text-white truncate">
                  {currentUser.displayName || (isAdmin ? 'Administrateur' : 'Membre ThiBoost')}
                </h3>
                {isAdmin ? (
                  <span className="text-[10px] font-extrabold px-2.5 py-0.5 rounded-full bg-purple-600 text-white border border-purple-400 shadow-xs">
                    {isSuperAdmin ? 'ADMIN PRINCIPAL' : 'ADJOINT'}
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
                    <span className="truncate">{currentUser.email || 'Compte ThiBoost vérifié'}</span>
                  </>
                )}
              </p>
            </div>
          </div>
        </div>

        {/* Body Stats */}
        <div className="p-5 sm:p-6 space-y-4">
          {isAdmin ? (
            <div className="space-y-3">
              <div className="bg-purple-50 dark:bg-purple-950/40 rounded-2xl p-4 border border-purple-200 dark:border-purple-800/80 text-xs space-y-2">
                <div className="flex items-center gap-2 font-bold text-purple-900 dark:text-purple-200 text-sm">
                  <ShieldCheck className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                  <span>{isSuperAdmin ? 'Compte Administrateur Principal' : 'Compte Admin Adjoint'}</span>
                </div>
                <p className="text-purple-700 dark:text-purple-300 leading-relaxed">
                  {isSuperAdmin
                    ? 'Votre compte dispose des privilèges complets : validation des dépôts, suivi des revenus, gestion des commandes et des utilisateurs.'
                    : 'Votre compte adjoint vous permet de valider les paiements, gérer le statut VIP et assister les clients.'}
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
                    {formatCurrency(walletBalanceUSD, currency)}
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
                    Dépenses totales
                  </span>
                  <span className="font-bold text-slate-900 dark:text-white tabular-nums-data">
                    {formatCurrency(totalSpentUSD, currency)}
                  </span>
                </div>
                <div className="flex justify-between items-center text-slate-600 dark:text-slate-300">
                  <span className="flex items-center gap-1.5">
                    <Gift className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    Gains Parrainage
                  </span>
                  <span className="font-bold text-slate-900 dark:text-white tabular-nums-data">
                    {formatCurrency(currentUser.referralEarningsUSD ?? 0, currency)}
                  </span>
                </div>
                <div className="flex justify-between items-center text-slate-600 dark:text-slate-300 bg-emerald-50/70 dark:bg-emerald-950/40 p-2 rounded-xl border border-emerald-200 dark:border-emerald-800/70">
                  <span className="flex items-center gap-1.5 font-bold text-emerald-800 dark:text-emerald-300 text-[11px]">
                    <Coins className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    Retirable (Dès 500 F)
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
            </>
          )}

          {/* Inline Change Password Section (available to ALL logged-in users & admins) */}
          <div className="space-y-2">
            <button
              id="profile-change-password-btn"
              type="button"
              onClick={() => {
                setShowPasswordForm((prev) => !prev);
                setPwStatus(null);
              }}
              aria-expanded={showPasswordForm}
              className="w-full min-h-[44px] flex items-center justify-between p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/70 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 text-xs font-bold transition group cursor-pointer"
            >
              <div className="flex items-center gap-2.5 text-left">
                <Key className="w-4 h-4 text-amber-500 shrink-0" />
                <span>{hasPassword ? 'Modifier mon mot de passe' : 'Définir un mot de passe'}</span>
              </div>
              <ChevronRight
                className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${
                  showPasswordForm ? 'rotate-90 text-indigo-500' : 'group-hover:translate-x-1'
                }`}
              />
            </button>

            {showPasswordForm && (
              <form
                onSubmit={handlePasswordSubmit}
                className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-3 animate-in fade-in duration-150"
              >
                {pwStatus && (
                  <div
                    className={`flex items-start gap-2 p-2.5 rounded-xl text-xs font-semibold border ${
                      pwStatus.type === 'success'
                        ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                        : 'bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
                    }`}
                  >
                    {pwStatus.type === 'success' ? (
                      <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
                    ) : (
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
                    )}
                    <span>{pwStatus.text}</span>
                  </div>
                )}

                {hasPassword && !forgotCurrent && (
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <label htmlFor="profile-current-pw" className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                        Mot de passe actuel
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setForgotCurrent(true);
                          setPwStatus(null);
                        }}
                        className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                      >
                        Oublié ?
                      </button>
                    </div>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        id="profile-current-pw"
                        type={showCurrentPw ? 'text' : 'password'}
                        autoComplete="current-password"
                        required
                        value={currentPassword}
                        onChange={(e) => setCurrentPassword(e.target.value)}
                        placeholder="Votre mot de passe actuel"
                        className="w-full min-h-[44px] pl-9 pr-10 py-2 text-xs font-medium bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/25 focus:border-indigo-500"
                      />
                      <button
                        type="button"
                        onClick={() => setShowCurrentPw((v) => !v)}
                        aria-label={showCurrentPw ? 'Masquer' : 'Afficher'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 cursor-pointer"
                      >
                        {showCurrentPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                )}

                {hasPassword && forgotCurrent && (
                  <div className="flex items-center justify-between gap-2 text-[11px] px-2.5 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 text-amber-900 dark:text-amber-200">
                    <span>Session vérifiée : choisissez simplement un nouveau mot de passe.</span>
                    <button
                      type="button"
                      onClick={() => setForgotCurrent(false)}
                      className="font-bold underline shrink-0 cursor-pointer"
                    >
                      Retour
                    </button>
                  </div>
                )}

                {!hasPassword && (
                  <div className="text-[11px] px-2.5 py-2 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800/70 text-indigo-800 dark:text-indigo-200">
                    Ajoutez un mot de passe pour vous connecter aussi sans Google.
                  </div>
                )}

                <div className="space-y-1">
                  <label htmlFor="profile-new-pw" className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                    Nouveau mot de passe
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      id="profile-new-pw"
                      type={showNewPw ? 'text' : 'password'}
                      autoComplete="new-password"
                      required
                      minLength={6}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Minimum 6 caractères"
                      className="w-full min-h-[44px] pl-9 pr-10 py-2 text-xs font-medium bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/25 focus:border-indigo-500"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPw((v) => !v)}
                      aria-label={showNewPw ? 'Masquer' : 'Afficher'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 cursor-pointer"
                    >
                      {showNewPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div className="space-y-1">
                  <label htmlFor="profile-confirm-pw" className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                    Confirmer le nouveau mot de passe
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      id="profile-confirm-pw"
                      type={showConfirmPw ? 'text' : 'password'}
                      autoComplete="new-password"
                      required
                      minLength={6}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Répétez le mot de passe"
                      className="w-full min-h-[44px] pl-9 pr-10 py-2 text-xs font-medium bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/25 focus:border-indigo-500"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPw((v) => !v)}
                      aria-label={showConfirmPw ? 'Masquer' : 'Afficher'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 cursor-pointer"
                    >
                      {showConfirmPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  <div className="flex items-center justify-between text-[11px] px-0.5 pt-0.5">
                    <span className={`inline-flex items-center gap-1 ${newPassword.length >= 6 ? 'text-emerald-600 dark:text-emerald-400 font-semibold' : 'text-slate-400'}`}>
                      <Check className="w-3 h-3" />
                      6 car. min
                    </span>
                    {confirmPassword && (
                      <span className={newPassword === confirmPassword ? 'text-emerald-600 dark:text-emerald-400 font-semibold' : 'text-rose-600 dark:text-rose-400 font-semibold'}>
                        {newPassword === confirmPassword ? 'Identiques' : 'Différents'}
                      </span>
                    )}
                  </div>
                </div>

                <button
                  id="profile-save-password-btn"
                  type="submit"
                  disabled={pwLoading}
                  className="w-full min-h-[44px] py-2.5 px-4 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl shadow-xs flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-50"
                >
                  {pwLoading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <>
                      <Key className="w-4 h-4" />
                      <span>Enregistrer le mot de passe</span>
                    </>
                  )}
                </button>
              </form>
            )}
          </div>

          {!isAdmin && (
            <div className="space-y-2 pt-1">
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
                  <span>Réclamer mes Gains Parrainage (Dès 500 F)</span>
                </div>
                <ChevronRight className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 group-hover:translate-x-1 transition-transform" />
              </button>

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
                  <span>
                    Recharger mon Portefeuille{' '}
                    <span className="text-[10px] bg-amber-200 dark:bg-amber-500/20 text-amber-900 dark:text-amber-300 font-bold px-1.5 py-0.5 rounded ml-1">
                      +Bonus
                    </span>
                  </span>
                </div>
                <ChevronRight className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0 group-hover:translate-x-1 transition-transform" />
              </button>
            </div>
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
