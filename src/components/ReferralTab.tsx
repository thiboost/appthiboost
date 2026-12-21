import React, { useState, useEffect } from 'react';
import {
  Users,
  Gift,
  Copy,
  Check,
  Share2,
  DollarSign,
  TrendingUp,
  Award,
  Sparkles,
  ArrowUpRight,
  ShieldCheck,
  MessageCircle,
  Send,
  Facebook,
  Wallet,
  ArrowRight,
  Clock,
  CheckCircle2,
  AlertCircle,
  X,
  CreditCard,
  Smartphone,
  ChevronRight,
  RefreshCw,
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { getShareableAppOrigin } from '../lib/seo';
import { UserAccount, Currency, ReferralWithdrawalRequest, WalletTransaction } from '../types';
import { formatCurrency } from '../lib/formatters';
import { db, doc, updateDoc, setDoc, arrayUnion, onSnapshot } from '../firebase';
import { PaymentIcon } from './PaymentIcon';
import { authFetch } from '../lib/authSession';

interface ReferralTabProps {
  currentUser: UserAccount | null;
  currency: Currency;
  onOpenAuth: () => void;
  onOpenDeposit: () => void;
  onWalletConverted?: (newBalanceUSD: number, txn: WalletTransaction) => void;
}

const XAF_PER_USD = 600;
const MIN_CLAIM_XAF = 500;

export const ReferralTab: React.FC<ReferralTabProps> = ({
  currentUser,
  currency,
  onOpenAuth,
  onOpenDeposit,
  onWalletConverted,
}) => {
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [referralCode, setReferralCode] = useState<string>('');
  const [referralEarnings, setReferralEarnings] = useState<number>(0);
  const [withdrawableUSD, setWithdrawableUSD] = useState<number>(0);
  const [totalWithdrawnUSD, setTotalWithdrawnUSD] = useState<number>(0);
  const [referralsCount, setReferralsCount] = useState<number>(0);
  const [referralHistory, setReferralHistory] = useState<any[]>([]);
  const [withdrawalsHistory, setWithdrawalsHistory] = useState<ReferralWithdrawalRequest[]>([]);
  const [manualReferralCode, setManualReferralCode] = useState<string>('');
  const [savingReferral, setSavingReferral] = useState(false);
  const [sponsorSaved, setSponsorSaved] = useState(false);

  // Claim Modal States
  const [showClaimModal, setShowClaimModal] = useState(false);
  const [claimAmountXAF, setClaimAmountXAF] = useState<number>(MIN_CLAIM_XAF);
  const [claimMethod, setClaimMethod] = useState<'orange_money' | 'mtn_momo' | 'wave' | 'moov' | 'airtel'>('orange_money');
  const [claimPhone, setClaimPhone] = useState<string>('');
  const [claimRecipientName, setClaimRecipientName] = useState<string>('');
  const [isSubmittingClaim, setIsSubmittingClaim] = useState(false);
  const [claimSuccessMessage, setClaimSuccessMessage] = useState<string | null>(null);
  const [claimErrorMessage, setClaimErrorMessage] = useState<string | null>(null);
  const [isConvertingToWallet, setIsConvertingToWallet] = useState(false);
  const [confirmConvert, setConfirmConvert] = useState(false);
  const [conversionFeedback, setConversionFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Fetch or generate referral code & listen to live withdrawable balance
  useEffect(() => {
    if (currentUser?.uid) {
      const generated = currentUser.referralCode || `TB-${currentUser.uid.slice(0, 6).toUpperCase()}`;
      setReferralCode(generated);

      const earnings = currentUser.referralEarningsUSD || 0;
      const withdrawn = currentUser.referralTotalWithdrawnUSD || 0;
      const withdrawable = currentUser.referralWithdrawableUSD !== undefined
        ? currentUser.referralWithdrawableUSD
        : Math.max(0, earnings - withdrawn);

      setReferralEarnings(earnings);
      setTotalWithdrawnUSD(withdrawn);
      setWithdrawableUSD(withdrawable);
      setReferralsCount(currentUser.referralsCount || 0);
      setReferralHistory(currentUser.referralHistory || []);
      setWithdrawalsHistory(currentUser.referralWithdrawals || []);
      if (currentUser.phoneNumber) setClaimPhone(currentUser.phoneNumber);
      if (currentUser.displayName) setClaimRecipientName(currentUser.displayName);

      // Listen directly to user document in Firestore for real-time balance
      const userRef = doc(db, 'users', currentUser.uid);
      const unsub = onSnapshot(userRef, (snap) => {
        if (snap.exists()) {
          const data = snap.data();
          if (!data.referralCode) {
            updateDoc(userRef, { referralCode: generated }).catch(() => {});
          } else {
            setReferralCode(data.referralCode);
          }
          if (data.referralEarningsUSD !== undefined) setReferralEarnings(data.referralEarningsUSD);
          if (data.referralTotalWithdrawnUSD !== undefined) setTotalWithdrawnUSD(data.referralTotalWithdrawnUSD);

          const liveEarnings = data.referralEarningsUSD || 0;
          const liveWithdrawn = data.referralTotalWithdrawnUSD || 0;
          const liveWithdrawable = data.referralWithdrawableUSD !== undefined
            ? data.referralWithdrawableUSD
            : Math.max(0, liveEarnings - liveWithdrawn);
          setWithdrawableUSD(liveWithdrawable);

          if (data.referralsCount !== undefined) setReferralsCount(data.referralsCount);
          if (Array.isArray(data.referralHistory)) setReferralHistory(data.referralHistory);
          if (Array.isArray(data.referralWithdrawals)) setWithdrawalsHistory(data.referralWithdrawals);
          if (data.referredBy) setSponsorSaved(true);
        }
      });

      return () => unsub();
    } else {
      setReferralCode('TB-INVITE');
    }
  }, [currentUser]);

  // Calculated values in FCFA
  const withdrawableXAF = Math.max(0, Math.round(withdrawableUSD * XAF_PER_USD));
  const totalEarnedXAF = Math.round(referralEarnings * XAF_PER_USD);
  const totalWithdrawnXAF = Math.round(totalWithdrawnUSD * XAF_PER_USD);
  const canClaim = withdrawableXAF >= MIN_CLAIM_XAF;
  const progressPercent = Math.min(100, Math.round((withdrawableXAF / MIN_CLAIM_XAF) * 100));

  // Sync default claim amount when modal opens
  const handleOpenClaimModal = () => {
    if (!currentUser) {
      onOpenAuth();
      return;
    }
    setClaimAmountXAF(Math.max(MIN_CLAIM_XAF, withdrawableXAF));
    setClaimSuccessMessage(null);
    setClaimErrorMessage(null);
    setShowClaimModal(true);
  };

  const referralLink = `${getShareableAppOrigin()}/?ref=${referralCode}`;

  const handleCopyLink = () => {
    navigator.clipboard.writeText(referralLink);
    setCopiedLink(true);
    confetti({ particleCount: 35, spread: 45 });
    setTimeout(() => setCopiedLink(false), 2500);
  };

  const handleCopyCode = () => {
    navigator.clipboard.writeText(referralCode);
    setCopiedCode(true);
    confetti({ particleCount: 25, spread: 35 });
    setTimeout(() => setCopiedCode(false), 2500);
  };

  const [sponsorMessage, setSponsorMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const shareTextWhatsApp = encodeURIComponent(
    `🚀 Rejoins ThiboosT Africa, le panneau SMM #1 pour booster tes comptes TikTok, Facebook, Instagram et YouTube avec Orange Money, MTN MoMo et Visa ! Inscris-toi via mon lien exclusif : ${referralLink}`
  );
  const shareTextTelegram = encodeURIComponent(
    `🚀 Découvre ThiboosT Africa - SMM Panel & Croissance Réseaux Sociaux en Afrique et International. Rejoins ici :`
  );

  const handleSaveSponsorCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setSponsorMessage(null);
    if (!currentUser?.uid) {
      onOpenAuth();
      return;
    }
    const code = manualReferralCode.trim().toUpperCase();
    if (!code) return;
    if (code === referralCode) {
      setSponsorMessage({ type: 'error', text: 'Vous ne pouvez pas vous parrainer vous-même.' });
      return;
    }

    try {
      setSavingReferral(true);
      const userRef = doc(db, 'users', currentUser.uid);
      await setDoc(userRef, { referredBy: code }, { merge: true });
      setSponsorSaved(true);
      confetti({ particleCount: 40, spread: 60 });
      setSponsorMessage({
        type: 'success',
        text: `Parrain ${code} enregistré avec succès ! Vous recevrez vos bonus exclusifs.`,
      });
    } catch (err) {
      console.error(err);
      setSponsorMessage({
        type: 'error',
        text: 'Impossible d’enregistrer le code de parrainage.',
      });
    } finally {
      setSavingReferral(false);
    }
  };

  // Submit Real-Money Cash Withdrawal Request
  const handleSubmitClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser?.uid) {
      onOpenAuth();
      return;
    }

    const requestedXAF = Math.round(Number(claimAmountXAF) || 0);
    if (requestedXAF < MIN_CLAIM_XAF) {
      setClaimErrorMessage(`Le montant minimum retirable est de ${MIN_CLAIM_XAF.toLocaleString('fr-FR')} FCFA.`);
      return;
    }

    if (requestedXAF > withdrawableXAF) {
      setClaimErrorMessage(`Solde insuffisant. Vous disposez de ${withdrawableXAF.toLocaleString('fr-FR')} FCFA retirables.`);
      return;
    }

    if (!claimPhone.trim() || claimPhone.trim().length < 6) {
      setClaimErrorMessage('Veuillez indiquer un numéro de téléphone Mobile Money valide.');
      return;
    }

    if (!claimRecipientName.trim() || claimRecipientName.trim().length < 2) {
      setClaimErrorMessage('Veuillez renseigner le nom complet du bénéficiaire du compte Mobile Money.');
      return;
    }

    setIsSubmittingClaim(true);
    setClaimErrorMessage(null);

    const requestedUSD = Number((requestedXAF / XAF_PER_USD).toFixed(2));
    const withdrawalId = `WD-${Date.now().toString(36).toUpperCase()}`;

    const newRequest: ReferralWithdrawalRequest = {
      id: withdrawalId,
      userId: currentUser.uid,
      userEmail: currentUser.email || '',
      userName: claimRecipientName.trim(),
      amountUSD: requestedUSD,
      amountXAF: requestedXAF,
      paymentMethod: claimMethod,
      phoneNumber: claimPhone.trim(),
      recipientName: claimRecipientName.trim(),
      status: 'Pending',
      createdAt: new Date().toISOString(),
    };

    try {
      // 1. Post to backend endpoint
      await authFetch('/api/referral/withdraw', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newRequest),
      }).catch((err) => console.warn('Backend endpoint notice:', err));

      // 2. Persist in Firestore
      const userRef = doc(db, 'users', currentUser.uid);
      const newWithdrawableUSD = Math.max(0, Number((withdrawableUSD - requestedUSD).toFixed(2)));
      const newTotalWithdrawnUSD = Number((totalWithdrawnUSD + requestedUSD).toFixed(2));

      await updateDoc(userRef, {
        referralWithdrawableUSD: newWithdrawableUSD,
        referralTotalWithdrawnUSD: newTotalWithdrawnUSD,
        referralWithdrawals: arrayUnion(newRequest),
      });

      // Also register in root referral_withdrawals collection for administration
      await setDoc(doc(db, 'referral_withdrawals', withdrawalId), newRequest);

      // Local state update
      setWithdrawableUSD(newWithdrawableUSD);
      setTotalWithdrawnUSD(newTotalWithdrawnUSD);
      setWithdrawalsHistory((prev) => [newRequest, ...prev]);

      confetti({ particleCount: 60, spread: 70 });
      setClaimSuccessMessage(
        `Félicitations ! Votre réclamation de ${requestedXAF.toLocaleString('fr-FR')} FCFA par ${claimMethod.replace('_', ' ').toUpperCase()} a été enregistrée avec succès. Paiement en cours d'envoi vers le ${claimPhone} !`
      );

      setTimeout(() => {
        setShowClaimModal(false);
        setClaimSuccessMessage(null);
      }, 3500);
    } catch (err: any) {
      console.error(err);
      setClaimErrorMessage(err.message || 'Une erreur est survenue lors de la réclamation.');
    } finally {
      setIsSubmittingClaim(false);
    }
  };

  // Instant Convert Withdrawable Referral Money into ThiBoost Wallet Balance
  const handleConvertToWallet = async () => {
    if (!currentUser?.uid || withdrawableUSD <= 0) return;
    if (!confirmConvert) {
      setConfirmConvert(true);
      setConversionFeedback(null);
      return;
    }

    const requestedXAF = withdrawableXAF;
    const requestedUSD = withdrawableUSD;

    try {
      setIsConvertingToWallet(true);
      setConfirmConvert(false);

      // 1. Server-authoritative wallet credit so orders immediately recognize the new balance
      const srvRes = await authFetch('/api/referral/convert-to-wallet', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: currentUser.uid,
          amountUSD: requestedUSD,
        }),
      });
      const srvData = await srvRes.json().catch(() => null);
      if (!srvRes.ok || !srvData?.success) {
        throw new Error(srvData?.error || 'Impossible de convertir le solde pour le moment.');
      }

      const creditedUSD = Number(srvData.creditedUSD || requestedUSD);
      const serverNewBalanceUSD = Number(
        typeof srvData.balanceUSD === 'number'
          ? srvData.balanceUSD
          : (currentUser.walletBalanceUSD || 0) + creditedUSD
      );
      const convertTxId = srvData.transaction?.id || `TXN-REFCONV-${Date.now().toString(36).toUpperCase()}`;

      // 2. Update Firestore user profile & transactions
      const userRef = doc(db, 'users', currentUser.uid);
      await updateDoc(userRef, {
        walletBalanceUSD: serverNewBalanceUSD,
        referralWithdrawableUSD: 0,
        referralTotalWithdrawnUSD: (currentUser.referralTotalWithdrawnUSD || 0) + creditedUSD,
        referralHistory: arrayUnion({
          id: convertTxId,
          refereeEmail: 'Conversion interne',
          depositAmountUSD: 0,
          bonusEarnedUSD: -creditedUSD,
          date: new Date().toISOString(),
          method: 'Conversion Solde ThiBoost Pay',
          txId: convertTxId,
        }),
      });

      const txRecord: WalletTransaction = srvData.transaction || {
        id: convertTxId,
        userId: currentUser.uid,
        amountUSD: creditedUSD,
        method: 'Commissions Parrainage',
        status: 'Completed',
        date: new Date().toISOString(),
        type: 'Bonus',
        invoiceNumber: `INV-${convertTxId}`,
        notes: `Conversion directe de gains de parrainage (${requestedXAF.toLocaleString('fr-FR')} FCFA) en solde de commande.`,
      };

      await setDoc(doc(db, 'transactions', convertTxId), txRecord, { merge: true }).catch(() => {});

      if (onWalletConverted) {
        onWalletConverted(serverNewBalanceUSD, txRecord);
      }

      setWithdrawableUSD(0);
      confetti({ particleCount: 50, spread: 60 });
      setConversionFeedback({
        type: 'success',
        text: `Bravo ! $${creditedUSD.toFixed(2)} USD (${requestedXAF.toLocaleString('fr-FR')} FCFA) ont été crédités sur votre solde principal ThiBoost Pay.`,
      });
    } catch (err: any) {
      console.error(err);
      setConversionFeedback({
        type: 'error',
        text: err?.message || 'Impossible de convertir le solde pour le moment.',
      });
    } finally {
      setIsConvertingToWallet(false);
    }
  };

  return (
    <div id="referral-container" className="space-y-6">
      {/* Hero Banner */}
      <div className="bg-gradient-to-br from-indigo-900 via-indigo-800 to-slate-900 rounded-3xl p-6 sm:p-8 text-white relative overflow-hidden shadow-xl border border-indigo-700/50">
        <div className="absolute top-0 right-0 -mt-10 -mr-10 w-72 h-72 bg-amber-500/20 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute bottom-0 left-0 -mb-10 -ml-10 w-72 h-72 bg-emerald-500/20 rounded-full blur-3xl pointer-events-none" />

        <div className="relative z-10 max-w-3xl space-y-3">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-400/20 text-amber-300 border border-amber-400/30 text-xs font-bold">
            <Sparkles className="w-3.5 h-3.5 text-amber-400" />
            <span>Programme de Parrainage & Gains en Argent Réel</span>
          </div>

          <h1 className="text-2xl sm:text-3xl lg:text-4xl font-black tracking-tight text-white leading-tight">
            Invitez vos amis et gagnez <span className="text-transparent bg-clip-text bg-gradient-to-r from-amber-400 via-emerald-300 to-emerald-400">10% de bonus en argent réel</span> retirable dès 500 FCFA !
          </h1>

          <p className="text-xs sm:text-sm text-slate-300 leading-relaxed max-w-2xl">
            Partagez votre lien exclusif. Dès qu'un utilisateur invité effectue une recharge par <strong>Orange Money, MTN MoMo ou Carte Visa</strong>, vous recevez instantanément <strong>10% de son montant en argent réel</strong> que vous pouvez réclamer en espèces sur votre téléphone dès <strong>500 FCFA</strong> !
          </p>

          {!currentUser ? (
            <div className="pt-2 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={onOpenAuth}
                className="px-6 py-3 bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-slate-950 font-black text-xs sm:text-sm rounded-xl shadow-lg transition transform hover:-translate-y-0.5 cursor-pointer flex items-center gap-2"
              >
                <Users className="w-4 h-4" />
                <span>Créer un Compte pour Récupérer mon Lien & mes Gains</span>
              </button>
            </div>
          ) : (
            <div className="pt-2 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleOpenClaimModal}
                disabled={!canClaim}
                className={`px-6 py-3 rounded-xl font-black text-xs sm:text-sm flex items-center gap-2 shadow-lg transition transform cursor-pointer ${
                  canClaim
                    ? 'bg-gradient-to-r from-emerald-500 via-teal-500 to-emerald-600 hover:from-emerald-400 hover:to-teal-400 text-slate-950 hover:-translate-y-0.5'
                    : 'bg-slate-800/90 text-slate-400 border border-slate-700 cursor-not-allowed opacity-90'
                }`}
              >
                <DollarSign className="w-4 h-4" />
                <span>
                  {canClaim
                    ? `Réclamer mon argent (${withdrawableXAF.toLocaleString('fr-FR')} FCFA dispo)`
                    : `Réclamer mon argent (Dès 500 FCFA • Actuel: ${withdrawableXAF.toLocaleString('fr-FR')} FCFA)`}
                </span>
              </button>

              {withdrawableUSD > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleConvertToWallet}
                    disabled={isConvertingToWallet}
                    className={`min-h-[44px] px-4 py-2.5 rounded-xl font-bold text-xs transition cursor-pointer flex items-center gap-1.5 border ${
                      confirmConvert
                        ? 'bg-amber-400 hover:bg-amber-300 text-slate-950 border-amber-300 font-black'
                        : 'bg-indigo-950/80 hover:bg-indigo-900 text-indigo-200 border-indigo-700/80'
                    }`}
                    title="Utiliser directement mes gains pour payer des commandes"
                  >
                    <Wallet className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {isConvertingToWallet
                        ? 'Conversion...'
                        : confirmConvert
                        ? `Confirmer (${withdrawableXAF.toLocaleString('fr-FR')} FCFA)`
                        : 'Convertir en Solde Commande'}
                    </span>
                  </button>
                  {confirmConvert && (
                    <button
                      type="button"
                      onClick={() => setConfirmConvert(false)}
                      className="min-h-[44px] px-3 py-2 rounded-xl text-xs font-bold bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                    >
                      Annuler
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {conversionFeedback && (
            <div
              className={`mt-3 p-3 rounded-xl border text-xs font-bold flex items-center justify-between gap-2 ${
                conversionFeedback.type === 'success'
                  ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-100'
                  : 'bg-rose-500/20 border-rose-400/40 text-rose-100'
              }`}
            >
              <span>{conversionFeedback.text}</span>
              <button
                type="button"
                onClick={() => setConversionFeedback(null)}
                className="text-white/80 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Real-Money Withdrawable Highlight Bar & Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 tabular-nums-data">
        {/* Real Cash Withdrawable */}
        <div className="bg-gradient-to-br from-emerald-950/90 via-slate-900 to-slate-950 p-5 rounded-3xl border border-emerald-500/40 shadow-lg relative overflow-hidden space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-black uppercase tracking-wider text-emerald-400 flex items-center gap-1">
              <DollarSign className="w-3.5 h-3.5 text-emerald-400" />
              Argent Réel Retirable
            </span>
            <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full border ${
              canClaim
                ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                : 'bg-amber-500/10 text-amber-300 border-amber-500/30'
            }`}>
              {canClaim ? 'Retrait Disponible' : 'Min 500 FCFA'}
            </span>
          </div>

          <div className="text-2xl sm:text-3xl font-black text-white">
            {withdrawableXAF.toLocaleString('fr-FR')} <span className="text-emerald-400 text-lg">FCFA</span>
          </div>

          <div className="text-[11px] text-slate-400 font-semibold">
            ≈ ${withdrawableUSD.toFixed(2)} USD (Taux CEMAC 600 FCFA)
          </div>

          {/* Progress bar to 500 FCFA */}
          <div className="pt-2 space-y-1">
            <div className="flex justify-between text-[10px] font-bold">
              <span className="text-slate-400">Objectif 500 FCFA</span>
              <span className={canClaim ? 'text-emerald-400' : 'text-amber-400'}>
                {progressPercent}%
              </span>
            </div>
            <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
              <div
                className={`h-full transition-all duration-500 rounded-full ${
                  canClaim
                    ? 'bg-gradient-to-r from-emerald-500 to-teal-400'
                    : 'bg-gradient-to-r from-amber-500 to-yellow-400'
                }`}
                style={{ width: `${progressPercent}%` }}
              />
            </div>
            {!canClaim && (
              <p className="text-[10px] text-amber-300/90 pt-0.5">
                Plus que {(MIN_CLAIM_XAF - withdrawableXAF).toLocaleString('fr-FR')} FCFA pour réclamer vos fonds par Mobile Money.
              </p>
            )}
          </div>
        </div>

        {/* Total Earned Cumulative */}
        <div className="bg-white dark:bg-slate-900 p-5 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase">Total des Gains Gagnés</span>
            <TrendingUp className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
          </div>
          <div className="text-2xl font-black text-slate-900 dark:text-white">
            {totalEarnedXAF.toLocaleString('fr-FR')} <span className="text-indigo-600 dark:text-indigo-400 text-sm">FCFA</span>
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            {formatCurrency(referralEarnings, currency)} cumulés à 10%
          </div>
        </div>

        {/* Total Already Withdrawn */}
        <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold text-slate-500 uppercase">Total Réclamé & Payé</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-black text-slate-900 dark:text-white">
            {totalWithdrawnXAF.toLocaleString('fr-FR')} <span className="text-emerald-600 text-sm">FCFA</span>
          </div>
          <div className="text-[11px] text-slate-500">
            Versé sur Orange Money / MTN MoMo
          </div>
        </div>

        {/* Referees Count */}
        <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold text-slate-500 uppercase">Filleuls Inscrits</span>
            <Users className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-2xl font-black text-slate-900 dark:text-white">
            {referralsCount}
          </div>
          <div className="text-[11px] text-slate-500">
            10% de bonus à chaque recharge
          </div>
        </div>
      </div>

      {/* Main Grid: Left Share Links / Right How it Works */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 Cols: Share & Link Controls */}
        <div className="lg:col-span-2 space-y-5">
          {/* Unique Link Card */}
          <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Gift className="w-4 h-4 text-indigo-600" />
                Votre Lien Unique de Parrainage
              </h2>
              <span className="text-[11px] font-black px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                10% Commission en Argent Réel
              </span>
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
                Lien à partager avec vos contacts ou vos réseaux sociaux :
              </label>
              <div className="flex flex-col sm:flex-row items-center gap-2">
                <div className="w-full bg-slate-50 dark:bg-slate-800/80 border border-slate-300 dark:border-slate-700 rounded-xl px-4 py-3 text-xs font-mono text-slate-800 dark:text-slate-100 font-bold break-all flex-1 select-all">
                  {referralLink}
                </div>
                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="w-full sm:w-auto px-5 py-3 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl flex items-center justify-center gap-2 shadow-xs transition active:scale-95 shrink-0 cursor-pointer"
                >
                  {copiedLink ? <Check className="w-4 h-4 text-emerald-300" /> : <Copy className="w-4 h-4" />}
                  <span>{copiedLink ? 'Lien Copié !' : 'Copier le Lien'}</span>
                </button>
              </div>
            </div>

            {/* Code Box */}
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex flex-col sm:flex-row items-center justify-between gap-3">
              <div>
                <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
                  Votre Code Parrain Exclusif :
                </span>
                <span className="font-mono font-black text-xl text-slate-900 dark:text-white">
                  {referralCode}
                </span>
              </div>
              <button
                type="button"
                onClick={handleCopyCode}
                className="px-4 py-2 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-600 text-slate-800 dark:text-slate-200 text-xs font-bold rounded-xl flex items-center gap-1.5 transition cursor-pointer shadow-2xs"
              >
                {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedCode ? 'Code Copié' : 'Copier le Code'}</span>
              </button>
            </div>

            {/* 1-Click Social Sharing */}
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
              <span className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                Partage Rapide en 1 Clic :
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <a
                  href={`https://api.whatsapp.com/send?text=${shareTextWhatsApp}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-3 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white font-bold text-xs flex items-center justify-center gap-2 transition cursor-pointer shadow-2xs"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>WhatsApp</span>
                </a>

                <a
                  href={`https://t.me/share/url?url=${encodeURIComponent(referralLink)}&text=${shareTextTelegram}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-3 rounded-xl bg-sky-500 hover:bg-sky-600 text-white font-bold text-xs flex items-center justify-center gap-2 transition cursor-pointer shadow-2xs"
                >
                  <Send className="w-4 h-4" />
                  <span>Telegram</span>
                </a>

                <a
                  href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(referralLink)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs flex items-center justify-center gap-2 transition cursor-pointer shadow-2xs"
                >
                  <Facebook className="w-4 h-4" />
                  <span>Facebook</span>
                </a>
              </div>
            </div>
          </div>

          {/* Have a Sponsor Code? */}
          <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-3">
            <h3 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Users className="w-4 h-4 text-indigo-600" />
              Vous avez été parrainé par un ami ?
            </h3>
            {sponsorMessage && (
              <div
                className={`p-3 rounded-xl text-xs font-semibold flex items-center gap-2 ${
                  sponsorMessage.type === 'success'
                    ? 'bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
                    : 'bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-300'
                }`}
              >
                <Check className="w-4 h-4 shrink-0" />
                <span>{sponsorMessage.text}</span>
              </div>
            )}
            {sponsorSaved || currentUser?.referredBy ? (
              <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
                <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>
                  Parrain actif enregistré : <strong>{currentUser?.referredBy || manualReferralCode || 'Parrain lié'}</strong>. Merci de votre fidélité !
                </span>
              </div>
            ) : (
              <form onSubmit={handleSaveSponsorCode} className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  placeholder="Entrez le code de votre parrain..."
                  value={manualReferralCode}
                  onChange={(e) => setManualReferralCode(e.target.value.toUpperCase())}
                  className="bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs font-mono font-bold rounded-xl px-3.5 py-2.5 flex-1 focus:ring-2 focus:ring-indigo-500 focus:outline-none uppercase text-slate-900 dark:text-white"
                />
                <button
                  type="submit"
                  disabled={savingReferral || !manualReferralCode.trim()}
                  className="px-5 py-2.5 bg-slate-900 hover:bg-black dark:bg-indigo-600 dark:hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-bold rounded-xl transition cursor-pointer shrink-0"
                >
                  {savingReferral ? 'Validation...' : 'Valider mon Parrain'}
                </button>
              </form>
            )}
          </div>
        </div>

        {/* Right 1 Col: How It Works & Payout Guide */}
        <div className="space-y-4">
          <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                Règles de Réclamation & Retrait
              </h3>
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
            </div>

            {/* How it works steps */}
            <div className="space-y-3 pt-1 text-xs">
              <div className="flex items-start gap-2.5">
                <div className="w-6 h-6 rounded-full bg-indigo-100 dark:bg-indigo-900 text-indigo-700 dark:text-indigo-300 font-black flex items-center justify-center shrink-0 text-xs">
                  1
                </div>
                <div className="text-slate-600 dark:text-slate-300">
                  <strong>Partagez votre lien</strong> avec vos contacts WhatsApp, Telegram, TikTok ou Facebook.
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <div className="w-6 h-6 rounded-full bg-indigo-100 dark:bg-indigo-900 text-indigo-700 dark:text-indigo-300 font-black flex items-center justify-center shrink-0 text-xs">
                  2
                </div>
                <div className="text-slate-600 dark:text-slate-300">
                  Votre filleul recharge son solde par <strong>Orange Money, MTN MoMo, Wave ou Visa</strong>.
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <div className="w-6 h-6 rounded-full bg-emerald-100 dark:bg-emerald-900 text-emerald-700 dark:text-emerald-300 font-black flex items-center justify-center shrink-0 text-xs">
                  3
                </div>
                <div className="text-slate-600 dark:text-slate-300">
                  Vous recevez immédiatement <strong>10% du montant de sa recharge en argent réel</strong> dans votre solde retirable.
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <div className="w-6 h-6 rounded-full bg-amber-100 dark:bg-amber-900 text-amber-800 dark:text-amber-300 font-black flex items-center justify-center shrink-0 text-xs">
                  4
                </div>
                <div className="text-slate-600 dark:text-slate-300">
                  Dès que vos gains atteignent <strong>500 FCFA</strong>, cliquez sur <strong>"Réclamer mon argent"</strong> pour recevoir votre virement par Orange Money ou MTN MoMo !
                </div>
              </div>
            </div>

            {/* Quick action buttons */}
            <div className="pt-2 space-y-2">
              <button
                type="button"
                onClick={handleOpenClaimModal}
                disabled={!canClaim}
                className={`w-full py-3 rounded-xl font-black text-xs flex items-center justify-center gap-2 transition cursor-pointer shadow-xs ${
                  canClaim
                    ? 'bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950 font-black'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 cursor-not-allowed'
                }`}
              >
                <DollarSign className="w-4 h-4 text-emerald-500" />
                <span>{canClaim ? 'Réclamer mon argent maintenant' : 'Retirable dès 500 FCFA'}</span>
              </button>

              <button
                type="button"
                onClick={onOpenDeposit}
                className="w-full py-2.5 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 transition cursor-pointer"
              >
                <Wallet className="w-4 h-4 text-indigo-500" />
                <span>Voir mon Solde Principal</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Real-Money Withdrawals History Table */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
        <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between flex-wrap gap-2">
          <div>
            <h3 className="font-bold text-slate-900 dark:text-white text-sm flex items-center gap-2">
              <Smartphone className="w-4 h-4 text-emerald-600" />
              <span>Historique des Réclamations & Retraits en Argent Réel</span>
            </h3>
            <p className="text-xs text-slate-500">
              Suivi de tous vos paiements retirés par Orange Money, MTN MoMo, Wave ou virement.
            </p>
          </div>
          <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 px-2.5 py-1 rounded-full">
            Seuil min: 500 FCFA
          </span>
        </div>

        {withdrawalsHistory.length === 0 ? (
          <div className="p-8 text-center text-slate-500 space-y-2">
            <DollarSign className="w-10 h-10 text-slate-300 mx-auto" />
            <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Aucune réclamation de retrait enregistrée pour le moment.
            </p>
            <p className="text-[11px] text-slate-400 max-w-sm mx-auto">
              Dès que vos gains de parrainage atteignent 500 FCFA, vous pouvez soumettre une demande de retrait en argent réel ici.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 uppercase font-semibold border-b border-slate-100 dark:border-slate-800">
                <tr>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Méthode & Opérateur</th>
                  <th className="py-3 px-4">Bénéficiaire & Téléphone</th>
                  <th className="py-3 px-4">Montant en FCFA</th>
                  <th className="py-3 px-4 text-right">Statut</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {withdrawalsHistory.map((w, idx) => (
                  <tr key={w.id || idx} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-4 text-slate-600 dark:text-slate-400">
                      {new Date(w.createdAt || Date.now()).toLocaleDateString('fr-FR', {
                        day: 'numeric',
                        month: 'short',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-white">
                        <PaymentIcon operator={w.paymentMethod} className="w-4 h-4 rounded-xs" />
                        <span className="capitalize">{w.paymentMethod.replace('_', ' ')}</span>
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-bold text-slate-900 dark:text-white">{w.recipientName || 'Bénéficiaire'}</div>
                      <div className="text-[11px] font-mono text-slate-500">{w.phoneNumber}</div>
                    </td>
                    <td className="py-3 px-4 font-black text-emerald-600 dark:text-emerald-400">
                      {w.amountXAF ? `${w.amountXAF.toLocaleString('fr-FR')} FCFA` : `$${w.amountUSD.toFixed(2)} USD`}
                    </td>
                    <td className="py-3 px-4 text-right">
                      {w.status === 'Completed' ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-[10px] font-bold">
                          <Check className="w-3 h-3" /> Payé
                        </span>
                      ) : w.status === 'Rejected' ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 text-[10px] font-bold">
                          <X className="w-3 h-3" /> Rejeté
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800 text-[10px] font-bold">
                          <Clock className="w-3 h-3 animate-spin" /> En cours d'envoi
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Referral Commissions Earnings History Table */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
        <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <div>
            <h3 className="font-bold text-slate-900 dark:text-white text-sm">
              Historique des Commissions de Recharges (10%)
            </h3>
            <p className="text-xs text-slate-500">
              Chaque recharge effectuée par vos filleuls génère instantanément 10% en argent réel dans votre solde.
            </p>
          </div>
          <Award className="w-5 h-5 text-amber-500" />
        </div>

        {referralHistory.length === 0 ? (
          <div className="p-8 text-center text-slate-500 space-y-2">
            <Users className="w-10 h-10 text-slate-300 mx-auto" />
            <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              Aucune commission enregistrée pour le moment.
            </p>
            <p className="text-[11px] text-slate-400 max-w-sm mx-auto">
              Partagez votre lien de parrainage à vos amis et collègues pour commencer à accumuler des revenus passifs.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 uppercase font-semibold border-b border-slate-100 dark:border-slate-800">
                <tr>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Filleul</th>
                  <th className="py-3 px-4">Dépôt Réalisé</th>
                  <th className="py-3 px-4">Taux</th>
                  <th className="py-3 px-4 text-right">Commission en Argent Réel</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {referralHistory.map((item, idx) => {
                  const bonusXAF = Math.round((item.bonusEarnedUSD || 0) * XAF_PER_USD);
                  const depositXAF = Math.round((item.depositAmountUSD || 0) * XAF_PER_USD);

                  return (
                    <tr key={item.id || idx} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="py-3 px-4 text-slate-600 dark:text-slate-400">
                        {new Date(item.date || Date.now()).toLocaleDateString('fr-FR')}
                      </td>
                      <td className="py-3 px-4 font-bold text-slate-900 dark:text-white">
                        {item.refereeEmail || item.referredUserName || 'Filleul Anonyme'}
                      </td>
                      <td className="py-3 px-4 text-slate-700 dark:text-slate-300 font-semibold">
                        {depositXAF > 0 ? `${depositXAF.toLocaleString('fr-FR')} FCFA` : `$${(item.depositAmountUSD || 0).toFixed(2)} USD`}
                      </td>
                      <td className="py-3 px-4">
                        <span className="px-2 py-0.5 bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 font-bold rounded border border-amber-200 dark:border-amber-800 text-[10px]">
                          10% Réel
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right font-black text-emerald-600 dark:text-emerald-400">
                        +{bonusXAF.toLocaleString('fr-FR')} FCFA (${(item.bonusEarnedUSD || 0).toFixed(2)})
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Claim Real Money Modal */}
      {showClaimModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/70 backdrop-blur-sm animate-in fade-in duration-200"
          onClick={() => setShowClaimModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200 flex flex-col max-h-[92vh]"
          >
            {/* Header */}
            <div className="p-5 sm:p-6 bg-gradient-to-r from-emerald-600 via-teal-600 to-indigo-700 text-white relative">
              <button
                type="button"
                onClick={() => setShowClaimModal(false)}
                className="absolute top-4 right-4 p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition cursor-pointer"
                aria-label="Fermer"
              >
                <X className="w-5 h-5" />
              </button>

              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-white/20 backdrop-blur-md border border-white/30 flex items-center justify-center shrink-0 shadow-inner">
                  <DollarSign className="w-7 h-7 text-white" />
                </div>
                <div>
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-black uppercase tracking-wider bg-white/20 text-white border border-white/30 mb-1">
                    <Sparkles className="w-3 h-3 text-amber-300" />
                    <span>Retrait en Argent Réel</span>
                  </div>
                  <h2 className="text-lg sm:text-xl font-black text-white leading-tight">
                    Réclamer mes Gains de Parrainage
                  </h2>
                  <p className="text-xs text-emerald-100 mt-0.5">
                    Solde retirable disponible : <strong>{withdrawableXAF.toLocaleString('fr-FR')} FCFA</strong> (Min: 500 FCFA)
                  </p>
                </div>
              </div>
            </div>

            {/* Modal Body */}
            <form onSubmit={handleSubmitClaim} className="p-5 sm:p-6 space-y-4 overflow-y-auto">
              {claimSuccessMessage && (
                <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-300 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200 text-xs font-bold flex items-start gap-3">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                  <span>{claimSuccessMessage}</span>
                </div>
              )}

              {claimErrorMessage && (
                <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/50 border border-rose-300 dark:border-rose-800 text-rose-900 dark:text-rose-200 text-xs font-bold flex items-start gap-3">
                  <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                  <span>{claimErrorMessage}</span>
                </div>
              )}

              {/* Amount to withdraw */}
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  Montant à réclamer en FCFA (Minimum 500 FCFA) :
                </label>
                <div className="relative">
                  <input
                    type="number"
                    min={MIN_CLAIM_XAF}
                    max={withdrawableXAF}
                    step={100}
                    value={claimAmountXAF}
                    onChange={(e) => setClaimAmountXAF(Math.max(0, parseInt(e.target.value) || 0))}
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-4 py-3 text-base font-black text-slate-900 dark:text-white focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                    required
                  />
                  <div className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-extrabold text-emerald-600 dark:text-emerald-400">
                    FCFA
                  </div>
                </div>

                {/* Amount shortcut pills */}
                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setClaimAmountXAF(500)}
                    className="px-2.5 py-1 text-[11px] font-bold rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 cursor-pointer"
                  >
                    500 FCFA
                  </button>
                  {withdrawableXAF >= 1000 && (
                    <button
                      type="button"
                      onClick={() => setClaimAmountXAF(1000)}
                      className="px-2.5 py-1 text-[11px] font-bold rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 cursor-pointer"
                    >
                      1 000 FCFA
                    </button>
                  )}
                  {withdrawableXAF >= 2500 && (
                    <button
                      type="button"
                      onClick={() => setClaimAmountXAF(2500)}
                      className="px-2.5 py-1 text-[11px] font-bold rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 cursor-pointer"
                    >
                      2 500 FCFA
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setClaimAmountXAF(withdrawableXAF)}
                    className="px-2.5 py-1 text-[11px] font-black rounded-lg bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700 cursor-pointer"
                  >
                    Tout réclamer ({withdrawableXAF.toLocaleString('fr-FR')} FCFA)
                  </button>
                </div>
              </div>

              {/* Payment Method / Operator */}
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  Opérateur Mobile Money de réception :
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {[
                    { id: 'orange_money', label: 'Orange Money' },
                    { id: 'mtn_momo', label: 'MTN MoMo' },
                    { id: 'wave', label: 'Wave' },
                    { id: 'moov', label: 'Moov Money' },
                    { id: 'airtel', label: 'Airtel Money' },
                  ].map((op) => {
                    const isSelected = claimMethod === op.id;
                    return (
                      <button
                        key={op.id}
                        type="button"
                        onClick={() => setClaimMethod(op.id as any)}
                        className={`p-3 rounded-xl border flex items-center gap-2 transition cursor-pointer text-left ${
                          isSelected
                            ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-500 text-emerald-900 dark:text-emerald-200 font-black shadow-xs ring-2 ring-emerald-500/20'
                            : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        <PaymentIcon operator={op.label} className="w-5 h-5 rounded-md shrink-0 shadow-2xs" />
                        <span className="text-xs truncate">{op.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Recipient Phone Number */}
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  Numéro de téléphone du compte :
                </label>
                <div className="relative">
                  <Smartphone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="tel"
                    placeholder="Votre numéro de réception Mobile Money..."
                    value={claimPhone}
                    onChange={(e) => setClaimPhone(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl pl-10 pr-4 py-2.5 text-xs font-bold font-mono text-slate-900 dark:text-white focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                    required
                  />
                </div>
              </div>

              {/* Recipient Full Name */}
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  Nom et Prénom complet du bénéficiaire :
                </label>
                <input
                  type="text"
                  placeholder="Nom exact figurant sur le compte Mobile Money..."
                  value={claimRecipientName}
                  onChange={(e) => setClaimRecipientName(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-4 py-2.5 text-xs font-bold text-slate-900 dark:text-white focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  required
                />
              </div>

              {/* Notice */}
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-[11px] text-slate-600 dark:text-slate-300 space-y-1">
                <div className="font-bold flex items-center gap-1.5 text-slate-800 dark:text-slate-200">
                  <ShieldCheck className="w-4 h-4 text-emerald-600" />
                  <span>Délai de traitement des retraits :</span>
                </div>
                <p>
                  Les fonds sont transférés directement sur votre numéro <strong>sous 15 à 30 minutes</strong> après vérification de sécurité par l'équipe ThiboosT. 0% de frais de retrait !
                </p>
              </div>

              {/* Actions */}
              <div className="pt-2 flex flex-col sm:flex-row gap-2">
                <button
                  type="submit"
                  disabled={isSubmittingClaim || claimAmountXAF < MIN_CLAIM_XAF || claimAmountXAF > withdrawableXAF}
                  className="flex-1 py-3 px-5 bg-gradient-to-r from-emerald-500 via-teal-500 to-emerald-600 hover:from-emerald-400 hover:to-teal-400 disabled:opacity-50 text-slate-950 font-black text-xs sm:text-sm rounded-xl shadow-lg transition transform active:scale-95 cursor-pointer flex items-center justify-center gap-2"
                >
                  <DollarSign className="w-4 h-4" />
                  <span>{isSubmittingClaim ? 'Envoi en cours...' : `Confirmer le Retrait de ${claimAmountXAF.toLocaleString('fr-FR')} FCFA`}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowClaimModal(false)}
                  className="py-3 px-4 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold text-xs rounded-xl transition cursor-pointer"
                >
                  Annuler
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
