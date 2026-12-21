import React, { useState, useEffect } from 'react';
import {
  X,
  Smartphone,
  QrCode,
  Copy,
  Check,
  Share2,
  RefreshCw,
  Sparkles,
  ShieldCheck,
  ArrowRight,
  KeyRound,
  Laptop,
  CheckCircle2,
  AlertCircle,
  Clock,
  ExternalLink,
} from 'lucide-react';
import { UserAccount } from '../types';
import {
  createDeviceSyncSession,
  claimDeviceSyncSession,
  normalizeSyncCode,
} from '../services/deviceSyncService';

interface DeviceSyncModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: UserAccount | null;
  onSyncSuccess: (account: UserAccount) => void;
  initialTab?: 'share' | 'claim';
}

export const DeviceSyncModal: React.FC<DeviceSyncModalProps> = ({
  isOpen,
  onClose,
  currentUser,
  onSyncSuccess,
  initialTab = 'share',
}) => {
  const [activeTab, setActiveTab] = useState<'share' | 'claim'>(() => {
    return currentUser ? 'share' : 'claim';
  });

  // Generator state (Browser -> Mobile)
  const [syncCode, setSyncCode] = useState<string>('');
  const [directUrl, setDirectUrl] = useState<string>('');
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [loadingGen, setLoadingGen] = useState<boolean>(false);
  const [copiedCode, setCopiedCode] = useState<boolean>(false);
  const [copiedUrl, setCopiedUrl] = useState<boolean>(false);

  // Claimer state (Mobile app entering code)
  const [inputCode, setInputCode] = useState<string>('');
  const [loadingClaim, setLoadingClaim] = useState<boolean>(false);
  const [claimError, setClaimError] = useState<string | null>(null);
  const [claimSuccess, setClaimSuccess] = useState<string | null>(null);

  // Sync state whenever modal opens or tab changes
  useEffect(() => {
    if (isOpen) {
      setClaimError(null);
      setClaimSuccess(null);
      if (currentUser && activeTab === 'share') {
        generateNewSession();
      } else if (!currentUser) {
        setActiveTab('claim');
      }
    }
  }, [isOpen, currentUser, activeTab]);

  const generateNewSession = async () => {
    if (!currentUser) return;
    setLoadingGen(true);
    setCopiedCode(false);
    setCopiedUrl(false);
    try {
      const data = await createDeviceSyncSession(currentUser);
      setSyncCode(data.code);
      setDirectUrl(data.directUrl);
      setQrDataUrl(data.qrDataUrl);
    } catch (err) {
      console.warn('Sync session error:', err);
    } finally {
      setLoadingGen(false);
    }
  };

  const handleCopyCode = async () => {
    if (!syncCode) return;
    try {
      await navigator.clipboard.writeText(syncCode);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    } catch (e) {}
  };

  const handleCopyUrl = async () => {
    if (!directUrl) return;
    try {
      await navigator.clipboard.writeText(directUrl);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 2000);
    } catch (e) {}
  };

  const handleShareWhatsApp = () => {
    if (!syncCode || !directUrl) return;
    const msg = `Lien de synchronisation ThiBoost Mobile :\n${directUrl}\nOu entrez le code : ${syncCode} dans l'application installée sur votre téléphone.`;
    const a = document.createElement('a');
    a.href = `https://wa.me/?text=${encodeURIComponent(msg)}`;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handleClaimSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setClaimError(null);
    setClaimSuccess(null);
    setLoadingClaim(true);

    try {
      const account = await claimDeviceSyncSession(inputCode);
      setClaimSuccess(`Synchronisation réussie ! Bienvenue ${account.displayName || account.phoneNumber || 'sur votre compte'}.`);
      onSyncSuccess(account);
      setTimeout(() => {
        onClose();
      }, 1000);
    } catch (err: any) {
      setClaimError(err.message || 'Erreur lors de la synchronisation.');
    } finally {
      setLoadingClaim(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs animate-in fade-in duration-200"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white dark:bg-slate-900 w-full max-w-md rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col max-h-[92vh]"
      >
        {/* Header */}
        <div className="bg-gradient-to-r from-indigo-700 via-indigo-800 to-purple-800 p-6 text-white relative">
          <button
            type="button"
            onClick={onClose}
            className="absolute top-4 right-4 p-2 rounded-full bg-white/20 hover:bg-white/30 text-white transition cursor-pointer"
            aria-label="Fermer"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="flex items-center gap-3 mb-2">
            <div className="w-12 h-12 rounded-2xl bg-white/20 backdrop-blur-md flex items-center justify-center shadow-inner">
              <Smartphone className="w-6 h-6 text-white" />
            </div>
            <div>
              <span className="text-[10px] uppercase tracking-widest font-black text-indigo-200">
                Synchronisation Cloud Multi-Appareils
              </span>
              <h3 className="text-xl font-black tracking-tight text-white flex items-center gap-2">
                <span>Navigateur ⟷ Téléphone</span>
              </h3>
            </div>
          </div>
          <p className="text-xs text-indigo-100">
            Retrouvez instantanément votre compte, solde et commandes sur votre application mobile sans ressaisir de mot de passe.
          </p>

          {/* Mode Tabs */}
          <div className="grid grid-cols-2 gap-2 bg-black/25 p-1 rounded-2xl border border-white/10 mt-4">
            <button
              type="button"
              onClick={() => setActiveTab('share')}
              disabled={!currentUser}
              className={`py-2 px-3 rounded-xl text-xs font-black transition flex items-center justify-center gap-2 cursor-pointer ${
                activeTab === 'share'
                  ? 'bg-white text-indigo-900 shadow-md'
                  : 'text-white/80 hover:text-white hover:bg-white/10'
              } ${!currentUser ? 'opacity-50 cursor-not-allowed' : ''}`}
            >
              <Laptop className="w-3.5 h-3.5" />
              <span>Depuis ce Navigateur</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('claim')}
              className={`py-2 px-3 rounded-xl text-xs font-black transition flex items-center justify-center gap-2 cursor-pointer ${
                activeTab === 'claim'
                  ? 'bg-white text-indigo-900 shadow-md'
                  : 'text-white/80 hover:text-white hover:bg-white/10'
              }`}
            >
              <KeyRound className="w-3.5 h-3.5" />
              <span>Entrer un Code Mobile</span>
            </button>
          </div>
        </div>

        {/* Modal Content */}
        <div className="p-6 overflow-y-auto space-y-4">
          {activeTab === 'share' ? (
            /* Share / Generator Mode (On Desktop / Browser) */
            <div className="space-y-4">
              <div className="p-3 bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 rounded-2xl text-xs text-indigo-900 dark:text-indigo-200 flex items-center gap-2.5">
                <ShieldCheck className="w-5 h-5 text-indigo-600 shrink-0" />
                <span>
                  Compte connecté : <strong>{currentUser?.displayName || currentUser?.phoneNumber || currentUser?.email}</strong>
                </span>
              </div>

              {/* QR Code Card */}
              <div className="p-4 bg-slate-50 dark:bg-slate-800/60 rounded-2xl border border-slate-200 dark:border-slate-700 flex flex-col items-center text-center">
                <span className="text-xs font-black uppercase tracking-wider text-slate-500 mb-2 flex items-center gap-1.5">
                  <QrCode className="w-4 h-4 text-indigo-600" />
                  <span>Scannez avec votre Téléphone</span>
                </span>

                {loadingGen ? (
                  <div className="w-48 h-48 flex flex-col items-center justify-center gap-2 text-slate-400">
                    <RefreshCw className="w-8 h-8 animate-spin text-indigo-600" />
                    <span className="text-xs">Génération du QR Code...</span>
                  </div>
                ) : qrDataUrl ? (
                  <div className="relative p-2 bg-white rounded-2xl shadow-md border border-slate-200">
                    <img
                      src={qrDataUrl}
                      alt="QR Code de synchronisation"
                      className="w-48 h-48 object-contain rounded-xl"
                    />
                  </div>
                ) : (
                  <div className="w-48 h-48 flex items-center justify-center bg-slate-200 rounded-2xl">
                    <span className="text-xs text-slate-500">Code non généré</span>
                  </div>
                )}

                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-2">
                  Pointez l'appareil photo de votre smartphone ou ouvrez l'application ThiBoost.
                </p>
              </div>

              {/* 6-Digit PIN Code Display */}
              <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border-2 border-amber-300 dark:border-amber-800 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-black uppercase tracking-wider text-amber-900 dark:text-amber-300">
                    Ou saisissez ce code sur votre téléphone
                  </span>
                  <span className="text-[10px] text-amber-700 dark:text-amber-400 flex items-center gap-1">
                    <Clock className="w-3 h-3" /> Valide 20 min
                  </span>
                </div>

                <div className="flex items-center justify-between gap-3 bg-white dark:bg-slate-900 p-3 rounded-xl border border-amber-300/80">
                  <span className="text-2xl font-black tracking-widest text-indigo-900 dark:text-amber-300 font-mono">
                    {syncCode || 'TB-••••'}
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyCode}
                    className="py-1.5 px-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
                  >
                    {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-300" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedCode ? 'Copié !' : 'Copier'}</span>
                  </button>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleShareWhatsApp}
                  className="py-2.5 px-3 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-2 transition cursor-pointer shadow-xs"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>Envoyer par WhatsApp</span>
                </button>
                <button
                  type="button"
                  onClick={generateNewSession}
                  disabled={loadingGen}
                  className="py-2.5 px-3 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-bold text-xs rounded-xl flex items-center justify-center gap-2 transition cursor-pointer border border-slate-300 dark:border-slate-700"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingGen ? 'animate-spin' : ''}`} />
                  <span>Actualiser le code</span>
                </button>
              </div>
            </div>
          ) : (
            /* Claim Mode (On Mobile App or Phone) */
            <form onSubmit={handleClaimSubmit} className="space-y-4">
              <div className="p-3.5 rounded-2xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 space-y-1">
                <h4 className="text-xs font-black text-indigo-950 dark:text-indigo-200 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                  <span>Connexion Rapide sans Mot de Passe</span>
                </h4>
                <p className="text-[11px] text-indigo-900/80 dark:text-indigo-300 leading-relaxed">
                  Inscrit sur ordinateur ou navigateur ? Entrez le code à 6 caractères (ex : <code>TB-8492</code>) affiché sur votre écran pour vous connecter immédiatement.
                </p>
              </div>

              {claimError && (
                <div className="p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-800 rounded-2xl text-xs text-rose-800 dark:text-rose-300 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <span>{claimError}</span>
                </div>
              )}

              {claimSuccess && (
                <div className="p-3 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 rounded-2xl text-xs text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>{claimSuccess}</span>
                </div>
              )}

              <div className="space-y-2">
                <label className="block text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300">
                  Code de Synchronisation (PIN)
                </label>
                <input
                  type="text"
                  value={inputCode}
                  onChange={(e) => setInputCode(e.target.value.toUpperCase())}
                  placeholder="Ex : TB-8492"
                  maxLength={10}
                  className="w-full py-3.5 px-4 text-center text-2xl font-black font-mono tracking-widest bg-slate-50 dark:bg-slate-800 border-2 border-indigo-500/40 rounded-2xl focus:border-indigo-600 focus:outline-none focus:ring-4 focus:ring-indigo-500/20 text-slate-900 dark:text-white"
                  autoFocus
                />
              </div>

              <button
                type="submit"
                disabled={loadingClaim || !inputCode.trim()}
                className="w-full py-3.5 px-4 bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-700 hover:to-purple-700 text-white font-black text-sm rounded-2xl shadow-lg shadow-indigo-600/30 flex items-center justify-center gap-2 transition cursor-pointer active:scale-98 disabled:opacity-50"
              >
                {loadingClaim ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Synchronisation en cours...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Valider et Connecter mon Téléphone</span>
                  </>
                )}
              </button>

              <div className="text-center">
                <span className="text-[11px] text-slate-500">
                  Vous pouvez aussi vous connecter avec votre{' '}
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      window.dispatchEvent(new CustomEvent('thiboost_open_auth_modal', { detail: { mode: 'signin' } }));
                    }}
                    className="text-indigo-600 dark:text-indigo-400 font-bold underline cursor-pointer"
                  >
                    Numéro de Téléphone et Mot de Passe
                  </button>
                </span>
              </div>
            </form>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 bg-slate-50 dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2 text-[11px] text-slate-500">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            <span>Sécurisé de bout en bout</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-bold text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition cursor-pointer"
          >
            Fermer
          </button>
        </div>
      </div>
    </div>
  );
};
