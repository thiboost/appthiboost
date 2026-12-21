import React, { useState, useEffect, useCallback } from 'react';
import {
  CreditCard,
  ShieldCheck,
  Plus,
  Eye,
  EyeOff,
  ArrowDownCircle,
  ArrowUpCircle,
  RefreshCw,
  Copy,
  Check,
  AlertCircle,
  Lock,
  History,
  X,
  Upload,
} from 'lucide-react';
import { Currency, UserAccount, WalletTransaction } from '../types';
import { formatCurrency, formatDate } from '../lib/formatters';
import { authFetch } from '../lib/authSession';

interface VirtualCardItem {
  localId: string;
  userId: string;
  ikeepayCardId: string;
  brand: 'MasterCard' | 'Visa';
  cardHolderName: string;
  customerEmail: string;
  countryIso3: string;
  maskedNumber: string;
  balanceUSD: number;
  creationFeeUSD: number;
  status: string;
  createdAt: string;
}

interface RevealedCardDetails {
  cardNumber: string;
  expiry: string;
  cvv: string;
  billingAddress?: {
    line1?: string;
    address?: string;
    city?: string;
    state?: string;
    postal_code?: string;
    postal?: string;
    country?: string;
  };
}

interface VirtualCardsTabProps {
  balanceUSD: number;
  currency: Currency;
  currentUser: UserAccount | null;
  onRequireAuth: () => void;
  onOpenDeposit: (missingAmountUSD?: number) => void;
  onWalletMutation: (newBalanceUSD: number, txn: WalletTransaction) => void;
}

export const VirtualCardsTab: React.FC<VirtualCardsTabProps> = ({
  balanceUSD,
  currency,
  currentUser,
  onRequireAuth,
  onOpenDeposit,
  onWalletMutation,
}) => {
  const [cards, setCards] = useState<VirtualCardItem[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [creationFeeUSD, setCreationFeeUSD] = useState<number>(Number((5000 / 600).toFixed(4)));
  const [creationFeeXAF, setCreationFeeXAF] = useState<number>(5000);
  const [minInitialUSD, setMinInitialUSD] = useState<number>(5.0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [missingDepositUSD, setMissingDepositUSD] = useState<number | undefined>(undefined);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [showCreateForm, setShowCreateForm] = useState<boolean>(false);
  const [isUploadingId, setIsUploadingId] = useState<boolean>(false);

  // Selected card operations
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);
  const [revealedMap, setRevealedMap] = useState<Record<string, RevealedCardDetails>>({});
  const [visibleMap, setVisibleMap] = useState<Record<string, boolean>>({});
  const [revealingId, setRevealingId] = useState<string | null>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [fundAmountInput, setFundAmountInput] = useState<string>('5');
  const [isOperating, setIsOperating] = useState<boolean>(false);
  const [cardTransactions, setCardTransactions] = useState<any[]>([]);
  const [loadingTxns, setLoadingTxns] = useState<boolean>(false);

  // Create card KYC form state
  const [isCreating, setIsCreating] = useState<boolean>(false);
  const [formState, setFormState] = useState({
    brand: 'MasterCard' as 'MasterCard' | 'Visa',
    initialAmountUSD: 5,
    firstName: '',
    lastName: '',
    email: currentUser?.email || '',
    dob: '1996-06-15',
    phone: currentUser?.phoneNumber || '+237690000000',
    line1: '120 Avenue de la Liberté',
    city: 'Douala',
    state: 'Littoral',
    postalCode: '00237',
    country: 'CMR',
    idType: 'national_id' as 'national_id' | 'passport',
    idNumber: '',
    idImage: '',
  });

  useEffect(() => {
    if (!currentUser) return;
    const parts = (currentUser.displayName || '').trim().split(/\s+/).filter(Boolean);
    setFormState((prev) => ({
      ...prev,
      firstName: prev.firstName || parts[0] || '',
      lastName: prev.lastName || (parts.length > 1 ? parts.slice(1).join(' ') : ''),
      email: prev.email || currentUser.email || '',
      phone:
        prev.phone === '+237690000000' && currentUser.phoneNumber
          ? currentUser.phoneNumber
          : prev.phone,
    }));
  }, [currentUser]);

  const loadUserCards = useCallback(async () => {
    if (!currentUser?.uid) return;
    setLoading(true);
    try {
      const res = await authFetch(`/api/virtual-cards?userId=${encodeURIComponent(currentUser.uid)}`);
      const data = await res.json().catch(() => null);
      if (res.ok && data?.success) {
        setCards(Array.isArray(data.cards) ? data.cards : []);
        if (typeof data.creationFeeUSD === 'number') setCreationFeeUSD(data.creationFeeUSD);
        if (typeof data.creationFeeXAF === 'number') setCreationFeeXAF(data.creationFeeXAF);
        if (typeof data.minInitialUSD === 'number') setMinInitialUSD(data.minInitialUSD);
        if (Array.isArray(data.cards) && data.cards.length > 0 && !selectedCardId) {
          setSelectedCardId(data.cards[0].localId);
        }
      }
    } catch {
      // ignore transient error
    } finally {
      setLoading(false);
    }
  }, [currentUser?.uid, selectedCardId]);

  useEffect(() => {
    loadUserCards();
  }, [loadUserCards]);

  const activeCard = cards.find((c) => c.localId === selectedCardId) || cards[0] || null;

  const handleCopy = (label: string, val: string) => {
    if (!val) return;
    navigator.clipboard?.writeText(val).catch(() => {});
    setCopiedField(label);
    setTimeout(() => setCopiedField(null), 1800);
  };

  const handleToggleReveal = async (card: VirtualCardItem) => {
    if (!currentUser?.uid) return;
    if (revealedMap[card.localId]) {
      setVisibleMap((prev) => ({ ...prev, [card.localId]: !prev[card.localId] }));
      return;
    }
    setErrorMsg(null);
    setRevealingId(card.localId);
    try {
      const res = await authFetch(`/api/virtual-cards/${encodeURIComponent(card.localId)}/details`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: currentUser.uid }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success || !data?.details) {
        throw new Error(data?.error || 'Les identifiants de la carte sont encore en cours de génération.');
      }
      setRevealedMap((prev) => ({ ...prev, [card.localId]: data.details }));
      setVisibleMap((prev) => ({ ...prev, [card.localId]: true }));
      if (data.card) {
        setCards((prev) => prev.map((c) => (c.localId === card.localId ? data.card : c)));
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Impossible de décrypter la carte pour le moment.');
    } finally {
      setRevealingId(null);
    }
  };

  const handleLoadCardTxns = async (card: VirtualCardItem) => {
    if (!currentUser?.uid) return;
    setLoadingTxns(true);
    try {
      const res = await authFetch(
        `/api/virtual-cards/${encodeURIComponent(card.localId)}/transactions?userId=${encodeURIComponent(currentUser.uid)}`
      );
      const data = await res.json().catch(() => null);
      if (res.ok && data?.success) {
        setCardTransactions(Array.isArray(data.transactions) ? data.transactions : []);
      }
    } catch {
      // ignore
    } finally {
      setLoadingTxns(false);
    }
  };

  const handleFundOrWithdraw = async (type: 'fund' | 'withdraw') => {
    if (!activeCard || !currentUser?.uid) return;
    setErrorMsg(null);
    setMissingDepositUSD(undefined);
    setSuccessMsg(null);
    const amountUSD = Number(fundAmountInput);
    if (isNaN(amountUSD) || amountUSD < 1) {
      setErrorMsg('Saisissez un montant valide (minimum $1.00 USD).');
      return;
    }
    if (type === 'fund' && balanceUSD < amountUSD) {
      setMissingDepositUSD(Math.max(0, amountUSD - balanceUSD));
      setErrorMsg(`Solde portefeuille insuffisant ($${balanceUSD.toFixed(2)} USD). Veuillez recharger votre portefeuille.`);
      return;
    }
    setIsOperating(true);
    try {
      const res = await authFetch(`/api/virtual-cards/${encodeURIComponent(activeCard.localId)}/fund-withdraw`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: currentUser.uid,
          amountUSD,
          type,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || "L'opération a échoué.");
      }
      if (data.card) {
        setCards((prev) => prev.map((c) => (c.localId === activeCard.localId ? data.card : c)));
      }
      if (typeof data.newBalanceUSD === 'number' && data.transaction) {
        onWalletMutation(data.newBalanceUSD, data.transaction);
      }
      setSuccessMsg(data.message || 'Opération effectuée avec succès.');
    } catch (err: any) {
      setErrorMsg(err?.message || "Erreur lors de l'opération sur la carte.");
    } finally {
      setIsOperating(false);
    }
  };

  const handleUploadIdImage = (file?: File | null) => {
    if (!file || !currentUser?.uid) return;
    if (file.size > 4 * 1024 * 1024) {
      setErrorMsg("L'image de la pièce d'identité ne doit pas dépasser 4 Mo.");
      return;
    }
    setErrorMsg(null);
    setIsUploadingId(true);
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const res = await authFetch('/api/virtual-cards/upload-id', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            userId: currentUser.uid,
            imageDataUrl: String(reader.result || ''),
            fileName: file.name,
          }),
        });
        const data = await res.json().catch(() => null);
        if (!res.ok || !data?.success || !data?.url) {
          throw new Error(data?.error || 'Impossible de téléverser le document.');
        }
        setFormState((prev) => ({ ...prev, idImage: data.url }));
        setSuccessMsg("Photo de pièce d'identité chargée avec succès.");
      } catch (err: any) {
        setErrorMsg(err?.message || "Erreur lors de l'envoi de la photo.");
      } finally {
        setIsUploadingId(false);
      }
    };
    reader.onerror = () => {
      setIsUploadingId(false);
      setErrorMsg('Lecture du fichier image impossible.');
    };
    reader.readAsDataURL(file);
  };

  const handleCreateCard = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setMissingDepositUSD(undefined);
    setSuccessMsg(null);

    if (!currentUser?.uid) {
      onRequireAuth();
      return;
    }

    const totalNeeded = Number((Number(formState.initialAmountUSD || 0) + creationFeeUSD).toFixed(4));
    if (balanceUSD < totalNeeded) {
      const totalNeededXAF = Math.round(totalNeeded * 600);
      setMissingDepositUSD(Math.max(0, totalNeeded - balanceUSD));
      setErrorMsg(
        `Solde portefeuille insuffisant (${formatCurrency(balanceUSD, currency)}). Il vous faut ${totalNeededXAF.toLocaleString('fr-FR')} FCFA ($${totalNeeded.toFixed(
          2
        )} USD) incluant les frais de création de ${creationFeeXAF.toLocaleString('fr-FR')} FCFA.`
      );
      return;
    }

    setIsCreating(true);
    try {
      const res = await authFetch('/api/virtual-cards/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: currentUser.uid,
          ...formState,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success || !data?.card) {
        throw new Error(data?.error || 'Impossible de créer la carte bancaire.');
      }
      setCards((prev) => [data.card, ...prev]);
      setSelectedCardId(data.card.localId);
      setShowCreateForm(false);
      if (typeof data.newBalanceUSD === 'number' && data.transaction) {
        onWalletMutation(data.newBalanceUSD, data.transaction);
      }
      setSuccessMsg(data.message || 'Carte virtuelle créée avec succès !');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Erreur lors de la création de la carte.');
    } finally {
      setIsCreating(false);
    }
  };

  const revealed = activeCard ? revealedMap[activeCard.localId] : undefined;
  const isRevealedVisible = activeCard ? Boolean(visibleMap[activeCard.localId] && revealed) : false;

  return (
    <div className="space-y-6 animate-fade-in pb-12 max-w-5xl mx-auto">
      {/* Banner */}
      <div className="rounded-3xl bg-gradient-to-br from-slate-900 via-purple-950 to-slate-900 text-white p-6 sm:p-8 shadow-xl border border-purple-500/25 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-300">
            <ShieldCheck className="w-4 h-4" />
            <span>Cartes Bancaires Virtuelles · Visa & MasterCard</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight">
            ThiBoost Card Internationale
          </h1>
          <p className="text-xs sm:text-sm text-slate-300 max-w-xl">
            Créez et rechargez vos cartes virtuelles Visa / MasterCard directement depuis votre solde ThiBoost pour vos achats en ligne, publicités Facebook/TikTok et abonnements internationaux.
          </p>
        </div>

        <div className="flex flex-col sm:items-end gap-2">
          <div className="bg-white/10 border border-white/15 rounded-2xl px-4 py-3 text-right">
            <div className="text-[11px] text-purple-200 font-semibold">Solde Portefeuille</div>
            <div className="text-xl font-black text-white tabular-nums">
              {formatCurrency(balanceUSD, currency)}
            </div>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => onOpenDeposit()}
              className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold transition cursor-pointer"
            >
              Recharger Solde
            </button>
            <button
              type="button"
              onClick={() => {
                if (!currentUser) {
                  onRequireAuth();
                  return;
                }
                setShowCreateForm(!showCreateForm);
                setErrorMsg(null);
              }}
              className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-slate-950 text-xs font-black flex items-center gap-1.5 transition cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Nouvelle Carte ({creationFeeXAF.toLocaleString('fr-FR')} FCFA)</span>
            </button>
          </div>
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs sm:text-sm font-semibold text-rose-700 dark:text-rose-300">
          <div className="flex items-start gap-3">
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
          {errorMsg.toLowerCase().includes('insuffisant') && (
            <button
              type="button"
              onClick={() => onOpenDeposit(missingDepositUSD)}
              className="self-start sm:self-center shrink-0 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-black cursor-pointer"
            >
              Recharger mon solde
            </button>
          )}
        </div>
      )}

      {successMsg && (
        <div className="rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 p-4 flex items-start gap-3 text-xs sm:text-sm font-semibold text-emerald-700 dark:text-emerald-300">
          <Check className="w-5 h-5 shrink-0 mt-0.5" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Create Card Modal / Form */}
      {showCreateForm && (
        <form
          onSubmit={handleCreateCard}
          className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-lg p-6 sm:p-8 space-y-5"
        >
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
            <div>
              <h2 className="text-lg font-black text-slate-900 dark:text-white">
                Commander une Carte Virtuelle
              </h2>
              <p className="text-xs text-slate-500">
                Création à {creationFeeXAF.toLocaleString('fr-FR')} FCFA (${creationFeeUSD.toFixed(2)} USD) + dépôt initial minimum ${minInitialUSD.toFixed(2)} USD ({Math.round(minInitialUSD * 600).toLocaleString('fr-FR')} FCFA)
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowCreateForm(false)}
              className="p-2 rounded-full text-slate-400 hover:text-slate-600 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">Réseau</label>
              <select
                value={formState.brand}
                onChange={(e) => setFormState({ ...formState, brand: e.target.value as 'MasterCard' | 'Visa' })}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2.5 text-sm font-bold text-slate-900 dark:text-white"
              >
                <option value="MasterCard">MasterCard USD</option>
                <option value="Visa">Visa USD</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                Solde initial sur la carte ($ USD, min ${minInitialUSD})
              </label>
              <input
                type="number"
                min={minInitialUSD}
                step="1"
                required
                value={formState.initialAmountUSD}
                onChange={(e) => setFormState({ ...formState, initialAmountUSD: Number(e.target.value) })}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2.5 text-sm font-bold text-slate-900 dark:text-white"
              />
            </div>
            <div className="rounded-xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 px-3.5 py-2 flex flex-col justify-center">
              <span className="text-[11px] font-bold text-indigo-600 dark:text-indigo-300">Total débité du solde</span>
              <span className="text-base font-black text-indigo-900 dark:text-white">
                {Math.round((Number(formState.initialAmountUSD || 0) + creationFeeUSD) * 600).toLocaleString('fr-FR')} FCFA
                <span className="text-xs font-bold text-indigo-600 dark:text-indigo-300 ml-1.5">
                  (${(Number(formState.initialAmountUSD || 0) + creationFeeUSD).toFixed(2)})
                </span>
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <input
              required
              placeholder="Prénom (ex: Paul)"
              value={formState.firstName}
              onChange={(e) => setFormState({ ...formState, firstName: e.target.value })}
              className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white"
            />
            <input
              required
              placeholder="Nom (ex: Goliath)"
              value={formState.lastName}
              onChange={(e) => setFormState({ ...formState, lastName: e.target.value })}
              className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white"
            />
            <input
              required
              type="email"
              placeholder="Email du titulaire"
              value={formState.email}
              onChange={(e) => setFormState({ ...formState, email: e.target.value })}
              className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white"
            />
            <input
              required
              type="date"
              value={formState.dob}
              onChange={(e) => setFormState({ ...formState, dob: e.target.value })}
              className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white"
            />
            <input
              required
              placeholder="Téléphone (+237...)"
              value={formState.phone}
              onChange={(e) => setFormState({ ...formState, phone: e.target.value })}
              className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white"
            />
            <input
              required
              placeholder="Pays ISO-3 (CMR, CIV, SEN, NGA)"
              maxLength={3}
              value={formState.country}
              onChange={(e) => setFormState({ ...formState, country: e.target.value.toUpperCase() })}
              className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-sm uppercase text-slate-900 dark:text-white"
            />
            <input
              required
              placeholder="Adresse (Rue / Quartier)"
              value={formState.line1}
              onChange={(e) => setFormState({ ...formState, line1: e.target.value })}
              className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white"
            />
            <input
              required
              placeholder="Ville"
              value={formState.city}
              onChange={(e) => setFormState({ ...formState, city: e.target.value })}
              className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white"
            />
            <input
              required
              placeholder="Région / État (ex: Littoral, Lagos)"
              value={formState.state}
              onChange={(e) => setFormState({ ...formState, state: e.target.value })}
              className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white"
            />
            <input
              required
              placeholder="Code postal (ex: 00237)"
              value={formState.postalCode}
              onChange={(e) => setFormState({ ...formState, postalCode: e.target.value })}
              className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white"
            />
            <select
              value={formState.idType}
              onChange={(e) => setFormState({ ...formState, idType: e.target.value as 'national_id' | 'passport' })}
              className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white"
            >
              <option value="national_id">Carte Nationale d'Identité</option>
              <option value="passport">Passeport</option>
            </select>
            <input
              required
              placeholder="Numéro de pièce d'identité"
              value={formState.idNumber}
              onChange={(e) => setFormState({ ...formState, idNumber: e.target.value })}
              className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white"
            />
            <div className="sm:col-span-2 lg:col-span-3 flex flex-col sm:flex-row gap-2.5">
              <input
                required
                type="url"
                placeholder="Lien photo CNI / Passeport ou importez un fichier ci-contre"
                value={formState.idImage}
                onChange={(e) => setFormState({ ...formState, idImage: e.target.value })}
                className="flex-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white"
              />
              <label className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 dark:bg-slate-700 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer shrink-0">
                {isUploadingId ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                <span>{isUploadingId ? 'Envoi...' : 'Importer photo CNI / Passeport'}</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => handleUploadIdImage(e.target.files?.[0])}
                />
              </label>
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setShowCreateForm(false)}
              className="px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-300 cursor-pointer"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={isCreating || isUploadingId}
              className="px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black flex items-center gap-2 cursor-pointer disabled:opacity-60"
            >
              {isCreating ? <RefreshCw className="w-4 h-4 animate-spin" /> : <CreditCard className="w-4 h-4" />}
              <span>
                {isCreating
                  ? 'Émission en cours...'
                  : `Créer la carte (${Math.round((Number(formState.initialAmountUSD || 0) + creationFeeUSD) * 600).toLocaleString('fr-FR')} FCFA)`}
              </span>
            </button>
          </div>
        </form>
      )}

      {/* Cards Dashboard */}
      {loading ? (
        <div className="p-10 text-center text-sm text-slate-500">Chargement de vos cartes bancaires...</div>
      ) : cards.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-10 text-center space-y-3">
          <CreditCard className="w-12 h-12 mx-auto text-indigo-500 opacity-80" />
          <h3 className="text-lg font-black text-slate-900 dark:text-white">Aucune carte virtuelle active</h3>
          <p className="text-xs sm:text-sm text-slate-500 max-w-md mx-auto">
            Commandez votre première carte Visa ou MasterCard virtuelle en quelques secondes à partir de votre solde ThiBoost.
          </p>
          <button
            type="button"
            onClick={() => {
              if (!currentUser) onRequireAuth();
              else setShowCreateForm(true);
            }}
            className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Créer ma première carte</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Card Visual & Selector */}
          <div className="lg:col-span-5 space-y-4">
            {cards.length > 1 && (
              <div className="flex flex-wrap gap-2">
                {cards.map((c) => (
                  <button
                    key={c.localId}
                    type="button"
                    onClick={() => setSelectedCardId(c.localId)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                      activeCard?.localId === c.localId
                        ? 'bg-indigo-600 text-white border-indigo-600'
                        : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {c.brand} · {c.maskedNumber.slice(-4)}
                  </button>
                ))}
              </div>
            )}

            {activeCard && (
              <div className="rounded-2xl bg-gradient-to-br from-indigo-600 via-purple-700 to-slate-950 p-6 text-white shadow-2xl space-y-6 relative overflow-hidden">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black tracking-widest uppercase text-amber-300">
                    ThiBoost Card · {activeCard.brand}
                  </span>
                  <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-white/15 uppercase">
                    {activeCard.status}
                  </span>
                </div>

                <div className="space-y-1">
                  <div className="text-[11px] text-white/70">Solde de la carte</div>
                  <div className="text-3xl font-black tabular-nums">${activeCard.balanceUSD.toFixed(2)} USD</div>
                </div>

                <div className="space-y-3 font-mono">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-base sm:text-lg tracking-widest font-bold">
                      {isRevealedVisible && revealed?.cardNumber
                        ? revealed.cardNumber.replace(/(\d{4})(?=\d)/g, '$1 ')
                        : activeCard.maskedNumber}
                    </span>
                    {isRevealedVisible && revealed?.cardNumber && (
                      <button
                        type="button"
                        onClick={() => handleCopy('num', revealed.cardNumber)}
                        className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 cursor-pointer"
                      >
                        {copiedField === 'num' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      </button>
                    )}
                  </div>

                  <div className="flex items-center justify-between text-xs pt-1">
                    <div>
                      <div className="text-white/60 text-[10px] font-sans">Titulaire</div>
                      <div className="font-bold uppercase">{activeCard.cardHolderName}</div>
                    </div>
                    <div>
                      <div className="text-white/60 text-[10px] font-sans">Expiration</div>
                      <div className="font-bold">{isRevealedVisible && revealed?.expiry ? revealed.expiry : '••/••'}</div>
                    </div>
                    <div>
                      <div className="text-white/60 text-[10px] font-sans">CVV</div>
                      <div className="font-bold">{isRevealedVisible && revealed?.cvv ? revealed.cvv : '•••'}</div>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-white/15">
                  <button
                    type="button"
                    onClick={() => handleToggleReveal(activeCard)}
                    disabled={revealingId === activeCard.localId}
                    className="inline-flex items-center gap-1.5 text-xs font-bold bg-white/15 hover:bg-white/25 px-3 py-1.5 rounded-xl transition cursor-pointer"
                  >
                    {revealingId === activeCard.localId ? (
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    ) : isRevealedVisible ? (
                      <EyeOff className="w-3.5 h-3.5" />
                    ) : (
                      <Eye className="w-3.5 h-3.5" />
                    )}
                    <span>{isRevealedVisible ? 'Masquer infos' : 'Afficher n° & CVV'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleLoadCardTxns(activeCard)}
                    disabled={loadingTxns}
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-white/80 hover:text-white cursor-pointer"
                  >
                    <History className={`w-3.5 h-3.5 ${loadingTxns ? 'animate-spin' : ''}`} />
                    <span>Actualiser historique</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Card Controls & Transactions */}
          {activeCard && (
            <div className="lg:col-span-7 space-y-5">
              <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6 space-y-4">
                <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                  <Lock className="w-4 h-4 text-emerald-500" />
                  <span>Recharger ou Retirer sur la carte</span>
                </h3>

                <div className="flex flex-col sm:flex-row gap-3">
                  <input
                    type="number"
                    min="1"
                    step="1"
                    value={fundAmountInput}
                    onChange={(e) => setFundAmountInput(e.target.value)}
                    placeholder="Montant en USD"
                    className="flex-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-3 text-sm font-black text-slate-900 dark:text-white"
                  />
                  <button
                    type="button"
                    disabled={isOperating}
                    onClick={() => handleFundOrWithdraw('fund')}
                    className="px-4 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    <ArrowUpCircle className="w-4 h-4" />
                    <span>Recharger la carte</span>
                  </button>
                  <button
                    type="button"
                    disabled={isOperating}
                    onClick={() => handleFundOrWithdraw('withdraw')}
                    className="px-4 py-3 rounded-xl bg-slate-900 dark:bg-slate-700 hover:bg-slate-800 text-white text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    <ArrowDownCircle className="w-4 h-4" />
                    <span>Retirer vers Solde</span>
                  </button>
                </div>
              </div>

              <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-black text-slate-900 dark:text-white">
                    Transactions de la carte
                  </h3>
                  <span className="text-xs text-slate-400">Synchronisation directe</span>
                </div>
                {cardTransactions.length === 0 ? (
                  <p className="text-xs text-slate-500 py-4 text-center">
                    Cliquez sur « Actualiser historique » pour afficher les dernières opérations de votre carte.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {cardTransactions.slice(0, 15).map((tx: any, idx: number) => (
                      <div key={tx.id || idx} className="py-3 flex items-center justify-between text-xs">
                        <div>
                          <div className="font-bold text-slate-900 dark:text-white">
                            {tx.description || tx.merchant || tx.type || 'Opération Carte'}
                          </div>
                          <div className="text-slate-400">
                            {tx.created_at ? formatDate(tx.created_at) : ''}
                          </div>
                        </div>
                        <div className="font-black text-slate-900 dark:text-white tabular-nums">
                          {tx.amount !== undefined ? `$${Number(tx.amount).toFixed(2)}` : ''}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
