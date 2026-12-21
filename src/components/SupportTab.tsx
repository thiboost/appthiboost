import React, { useState, useEffect } from 'react';
import {
  MessageSquare,
  MessageCircle,
  PlusCircle,
  Clock,
  CheckCircle2,
  Send,
  HelpCircle,
  Shield,
  ShieldCheck,
  LifeBuoy,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  PhoneCall,
  Check,
  RefreshCw,
  Wallet,
  AlertCircle,
  X,
} from 'lucide-react';
import { SupportTicket, SupportTicketMessage, UserAccount, WalletTransaction } from '../types';
import { formatDate } from '../lib/formatters';
import { db, collection, getDocs, doc, setDoc, getDoc, increment } from '../firebase';
import { canonicalizeAndDeduplicateTransactions } from '../lib/transactionUtils';
import { getPhoneVariants, isSuperAdminAccount } from '../lib/subAdminUtils';
import { PaymentIcon } from './PaymentIcon';
import { authFetch } from '../lib/authSession';

interface SupportTabProps {
  tickets: SupportTicket[];
  onTicketCreated: (t: SupportTicket) => void;
  onTicketReply: (ticketId: string, replyText: string) => void;
  currentUser?: UserAccount | null;
  onRequireAuth?: () => void;
  transactions?: WalletTransaction[];
  onOpenAdminDashboard?: () => void;
}

export const SupportTab: React.FC<SupportTabProps> = ({
  tickets,
  onTicketCreated,
  onTicketReply,
  currentUser,
  onRequireAuth,
  transactions = [],
  onOpenAdminDashboard,
}) => {
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(
    tickets[0]?.id || null
  );
  const [showNewTicketModal, setShowNewTicketModal] = useState(false);

  // Admin / Admin Adjoint Fast Validation State in Support Tab
  const isAdminOrSubAdmin = Boolean(
    currentUser &&
      (isSuperAdminAccount(currentUser) || currentUser.role === 'sub_admin')
  );
  const [adminPendingTxns, setAdminPendingTxns] = useState<WalletTransaction[]>([]);
  const [validatingTxnId, setValidatingTxnId] = useState<string | null>(null);
  const [validationToast, setValidationToast] = useState<string | null>(null);

  const loadPendingTransactionsForSupport = async () => {
    if (!isAdminOrSubAdmin) return;
    try {
      const [apiRes, fsSnap] = await Promise.all([
        authFetch('/api/admin/transactions').catch(() => null),
        getDocs(collection(db, 'transactions')).catch(() => null),
      ]);
      let list: WalletTransaction[] = [...transactions];
      if (apiRes?.ok) {
        const data = await apiRes.json().catch(() => ({}));
        if (Array.isArray(data.transactions)) {
          list = [...list, ...data.transactions];
        }
      }
      if (fsSnap && !fsSnap.empty) {
        const fsTxns = fsSnap.docs.map((d) => ({ id: d.id, ...d.data() } as WalletTransaction));
        list = [...list, ...fsTxns];
      }
      const deduped = canonicalizeAndDeduplicateTransactions(list);
      setAdminPendingTxns(deduped.filter((t) => t.status === 'Pending'));
    } catch (e) {
      console.warn('Support fast validation load note:', e);
    }
  };

  useEffect(() => {
    if (isAdminOrSubAdmin) {
      loadPendingTransactionsForSupport();
    }
  }, [isAdminOrSubAdmin, transactions.length]);

  const handleQuickValidateDeposit = async (txn: WalletTransaction) => {
    setValidatingTxnId(txn.id);
    try {
      const creditAmountUSD = Math.abs(txn.amountUSD || 0);
      let targetUserId = txn.userId;
      if (!targetUserId && txn.phoneNumber) {
        const pVariants = getPhoneVariants(txn.phoneNumber);
        if (pVariants.cleanDigits) {
          targetUserId = `phone_${pVariants.cleanDigits}`;
        }
      }

      const res = await authFetch(`/api/admin/transactions/${encodeURIComponent(txn.id)}/validate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          transactionId: txn.id,
          depositId: txn.depositId || txn.id,
          userId: targetUserId || txn.userId,
          userEmail: txn.userEmail,
          phoneNumber: txn.phoneNumber,
          amountUSD: creditAmountUSD,
          adminNote: 'Recharge validée et créditée (ThiBoost Trésorerie)',
          customAmountUSD: creditAmountUSD,
          targetEmail: txn.userEmail,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.success) {
        setValidationToast(
          `❌ ${data?.error || 'Échec de validation serveur. Le paiement n’a pas été crédité.'}`
        );
        setTimeout(() => setValidationToast(null), 6000);
        return;
      }

      // Synchronisation directe Firestore transaction
      await setDoc(
        doc(db, 'transactions', txn.id),
        {
          ...txn,
          status: 'Completed',
          amountUSD: creditAmountUSD,
          notes: 'Recharge validée et créditée (ThiBoost Trésorerie)',
          validatedAt: new Date().toISOString(),
          validatedBy: 'ThiBoost Trésorerie',
          userId: targetUserId || txn.userId || '',
        },
        { merge: true }
      );

      // Crédit direct atomique du solde utilisateur Firestore
      if (targetUserId) {
        try {
          await setDoc(
            doc(db, 'users', targetUserId),
            {
              walletBalanceUSD: increment(creditAmountUSD),
              lastCreditedAt: new Date().toISOString(),
            },
            { merge: true }
          );
        } catch (uErr) {
          console.warn('User direct credit notice:', uErr);
        }
      }

      // Synchronisation de toutes les variantes du numéro de téléphone
      const phoneInfo = getPhoneVariants(
        txn.phoneNumber || (targetUserId && targetUserId.startsWith('phone_') ? targetUserId : '')
      );
      if (phoneInfo.allDigitVariants && phoneInfo.allDigitVariants.length > 0) {
        for (const variant of phoneInfo.allDigitVariants) {
          try {
            await setDoc(
              doc(db, 'phone_accounts', variant),
              {
                walletBalanceUSD: increment(creditAmountUSD),
                lastCreditedAt: new Date().toISOString(),
              },
              { merge: true }
            );
          } catch (phoneAccErr) {}

          if (targetUserId && targetUserId.startsWith('phone_')) {
            const altUid = `phone_${variant}`;
            if (altUid !== targetUserId) {
              try {
                await setDoc(
                  doc(db, 'users', altUid),
                  {
                    walletBalanceUSD: increment(creditAmountUSD),
                    lastCreditedAt: new Date().toISOString(),
                  },
                  { merge: true }
                );
              } catch (e) {}
            }
          }
        }
      }

      setAdminPendingTxns((prev) => prev.filter((item) => item.id !== txn.id));
      setValidationToast(
        `✅ Paiement #${txn.id} (${Math.round(creditAmountUSD * 600).toLocaleString()} FCFA / $${creditAmountUSD.toFixed(2)}) validé et crédité avec succès !`
      );
      setTimeout(() => setValidationToast(null), 6000);
    } catch (err: any) {
      console.error('Quick validation error:', err);
      setValidationToast(`❌ Erreur réseau lors de la validation du paiement #${txn.id}.`);
      setTimeout(() => setValidationToast(null), 6000);
    } finally {
      setValidatingTxnId(null);
    }
  };

  // Form inputs
  const [subject, setSubject] = useState('');
  const [category, setCategory] = useState<'Order Issue' | 'Payment' | 'Refill Request' | 'API' | 'General'>('Order Issue');
  const [priority, setPriority] = useState<'Low' | 'Medium' | 'High'>('Medium');
  const [orderId, setOrderId] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Reply input
  const [replyText, setReplyText] = useState('');
  const [sendingReply, setSendingReply] = useState(false);
  const [ticketFeedback, setTicketFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // FAQ open/close
  const [openFaq, setOpenFaq] = useState<number | null>(null);

  const activeTicket = tickets.find((t) => t.id === selectedTicketId) || tickets[0];

  const handleCreateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    setTicketFeedback(null);
    if (!currentUser) {
      if (onRequireAuth) onRequireAuth();
      return;
    }
    if (!subject.trim() || !message.trim()) {
      setTicketFeedback({
        type: 'error',
        text: 'Veuillez renseigner un sujet et un message détaillé.',
      });
      return;
    }
    setSubmitting(true);

    try {
      const res = await authFetch('/api/tickets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subject: subject.trim(),
          category,
          priority,
          orderId: orderId.trim(),
          message: message.trim(),
          userId: currentUser?.uid,
          userEmail: currentUser?.email,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success && data.ticket) {
        onTicketCreated(data.ticket);
        setSelectedTicketId(data.ticket.id);
        setShowNewTicketModal(false);
        setSubject('');
        setMessage('');
        setOrderId('');
        setTicketFeedback({
          type: 'success',
          text: `Votre ticket ${data.ticket.id} a bien été envoyé au support.`,
        });
      } else {
        setTicketFeedback({
          type: 'error',
          text: data.error || 'Impossible de créer le ticket actuellement. Veuillez réessayer.',
        });
      }
    } catch {
      setTicketFeedback({
        type: 'error',
        text: 'Erreur réseau lors de la création du ticket. Veuillez réessayer.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!replyText.trim() || !activeTicket || sendingReply) return;

    const textToSend = replyText.trim();
    setSendingReply(true);
    setTicketFeedback(null);

    try {
      const res = await authFetch(`/api/tickets/${encodeURIComponent(activeTicket.id)}/reply`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: textToSend,
          sender: 'user',
          senderName: currentUser?.displayName || currentUser?.email || 'Client',
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        setReplyText('');
        onTicketReply(activeTicket.id, textToSend);
      } else {
        setTicketFeedback({
          type: 'error',
          text: data.error || "Impossible d'envoyer votre réponse. Réessayez dans un instant.",
        });
      }
    } catch {
      setTicketFeedback({
        type: 'error',
        text: "Erreur réseau lors de l'envoi du message. Votre texte a été conservé.",
      });
    } finally {
      setSendingReply(false);
    }
  };

  const faqs = [
    {
      q: 'Combien de temps prend le démarrage d’une commande ?',
      a: 'La majorité des services Instagram, TikTok et YouTube démarrent en 0 à 15 minutes. Certains services à haute rétention (comme les 4000 heures de visionnage YouTube) ont une vitesse régulée de 24 à 48h pour un aspect 100% naturel.',
    },
    {
      q: 'Que signifie "Non-Drop" et "Refill Garantie" ?',
      a: '"Non-Drop" signifie que le taux de rétention est supérieur à 99%. Si une perte survient durant la période de garantie (30, 60 ou 365 jours), cliquez simplement sur "Demander Refill" dans l’historique des commandes pour un réapprovisionnement gratuit immédiat.',
    },
    {
      q: 'Mon compte risque-t-il une pénalité ou un bannissement ?',
      a: 'Non. Thiboost NP Cameroun utilise des serveurs de routage conformes aux politiques d’engagement légitime. Nous n’avons jamais besoin de votre mot de passe, seulement de votre lien public.',
    },
    {
      q: 'Comment fonctionne l’API pour les revendeurs ?',
      a: 'Notre API V2 vous permet de connecter votre propre site ou boutique en quelques lignes de code pour automatiser les commandes en temps réel au tarif de gros.',
    },
  ];

  return (
    <div id="support-tab-container" className="space-y-6">
      {/* Header Banner */}
      <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <LifeBuoy className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
            Centre d'Assistance & Tickets Support 24/7
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Notre équipe d’experts en routage social media répond à vos questions en moins de 15 minutes.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {isAdminOrSubAdmin && onOpenAdminDashboard && (
            <button
              onClick={onOpenAdminDashboard}
              className="min-h-[44px] flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs sm:text-sm font-black shadow-xs transition active:scale-95 cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>Dashboard Validation Admin</span>
            </button>
          )}
          <a
            id="support-tab-whatsapp-link"
            href="https://wa.me/237690376452?text=Bonjour%20ThiBoost,%20j'ai%20besoin%20d'une%20assistance%20client."
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[44px] flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold shadow-xs transition active:scale-95 cursor-pointer"
          >
            <MessageCircle className="w-4 h-4 fill-white shrink-0" />
            <span>WhatsApp Direct (Assistance Client)</span>
            <ExternalLink className="w-3.5 h-3.5 opacity-80 shrink-0" />
          </a>

          <button
            onClick={() => {
              setTicketFeedback(null);
              setShowNewTicketModal(true);
            }}
            className="min-h-[44px] flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-bold shadow-xs transition active:scale-95 cursor-pointer"
          >
            <PlusCircle className="w-4 h-4 shrink-0" />
            <span>Ouvrir un Nouveau Ticket</span>
          </button>
        </div>
      </div>

      {ticketFeedback && !showNewTicketModal && (
        <div
          className={`rounded-2xl p-4 flex items-center justify-between gap-3 text-xs sm:text-sm font-semibold border shadow-xs ${
            ticketFeedback.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
              : 'bg-rose-50 dark:bg-rose-950/60 border-rose-300 dark:border-rose-800 text-rose-800 dark:text-rose-200'
          }`}
        >
          <div className="flex items-center gap-2.5">
            {ticketFeedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            )}
            <span>{ticketFeedback.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setTicketFeedback(null)}
            className="p-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
            aria-label="Fermer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* PANNEAU DE VALIDATION RAPIDE DES PAIEMENTS (ADMIN PRINCIPAL & ADMIN ADJOINT) */}
      {isAdminOrSubAdmin && (
        <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-purple-950 text-white p-5 rounded-2xl border border-indigo-700/60 shadow-lg space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center shrink-0">
                <ShieldCheck className="w-5 h-5 text-emerald-400" />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-sm sm:text-base font-black text-white">
                    Validation Rapide des Paiements (Admin Adjoint & Principal)
                  </h2>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                    {adminPendingTxns.length} En attente
                  </span>
                </div>
                <p className="text-xs text-indigo-200 mt-0.5">
                  Validez et créditez en 1 clic les recharges Orange Money, MTN MoMo, Wave ou Carte directement depuis le Support.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={loadPendingTransactionsForSupport}
                className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Actualiser
              </button>
              {onOpenAdminDashboard && (
                <button
                  type="button"
                  onClick={onOpenAdminDashboard}
                  className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black flex items-center gap-1.5 transition cursor-pointer shadow-xs"
                >
                  <Wallet className="w-3.5 h-3.5" />
                  Toutes les Recharges
                </button>
              )}
            </div>
          </div>

          {validationToast && (
            <div
              className={`p-3 rounded-xl border text-xs font-bold flex items-center justify-between ${
                validationToast.startsWith('❌')
                  ? 'bg-rose-950/90 border-rose-500/60 text-rose-200'
                  : 'bg-emerald-950/90 border-emerald-500/60 text-emerald-200'
              }`}
            >
              <span>{validationToast}</span>
              <button
                onClick={() => setValidationToast(null)}
                className={`${validationToast.startsWith('❌') ? 'text-rose-400' : 'text-emerald-400'} hover:text-white ml-2 cursor-pointer`}
              >
                ✕
              </button>
            </div>
          )}

          {adminPendingTxns.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {adminPendingTxns.map((txn) => {
                const fcfaAmount = Math.round(Math.abs(txn.amountUSD || 0) * 600);
                return (
                  <div
                    key={txn.id}
                    className="bg-slate-900/90 border border-amber-500/40 rounded-xl p-3.5 flex flex-col justify-between gap-3 shadow-xs"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[11px] font-bold text-amber-300 bg-amber-950/70 px-2 py-0.5 rounded border border-amber-700/50">
                          {txn.id}
                        </span>
                        <span className="text-xs font-black text-emerald-400">
                          {fcfaAmount.toLocaleString()} FCFA (${Math.abs(txn.amountUSD || 0).toFixed(2)})
                        </span>
                      </div>
                      <p className="text-xs font-bold text-white truncate">
                        {txn.userEmail || txn.phoneNumber || 'Client ThiBoost'}
                      </p>
                      <div className="flex items-center gap-1.5 text-[11px] text-slate-300 truncate">
                        <PaymentIcon operator={txn.method} className="w-4 h-4 rounded-xs shadow-2xs shrink-0" />
                        <span className="truncate">{txn.method} {txn.reference || txn.depositId ? `• Réf: ${txn.reference || txn.depositId}` : ''}</span>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={validatingTxnId === txn.id}
                      onClick={() => handleQuickValidateDeposit(txn)}
                      className="w-full py-2 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-black text-xs flex items-center justify-center gap-1.5 shadow-sm transition cursor-pointer"
                    >
                      <Check className="w-4 h-4" />
                      {validatingTxnId === txn.id ? 'Validation en cours...' : '✅ Valider ce Paiement (1-Clic)'}
                    </button>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="bg-white/5 border border-white/10 rounded-xl p-3 text-xs text-indigo-200 flex items-center justify-between">
              <span>🎉 Aucun paiement en attente de validation pour le moment.</span>
            </div>
          )}
        </div>
      )}

      {/* Main Ticket Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left column: Ticket List */}
        <div className="space-y-3">
          <h3 className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
            Vos Demandes ({tickets.length})
          </h3>

          <div className="space-y-2 max-h-[500px] overflow-y-auto pr-1">
            {tickets.map((t) => {
              const isSel = selectedTicketId === t.id;
              return (
                <div
                  key={t.id}
                  onClick={() => setSelectedTicketId(t.id)}
                  className={`p-3.5 rounded-xl border cursor-pointer transition text-left ${
                    isSel
                      ? 'bg-indigo-50/80 dark:bg-indigo-950/50 border-indigo-400 dark:border-indigo-600 shadow-xs'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60 shadow-2xs'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="font-mono font-bold text-indigo-600 dark:text-indigo-400">{t.id}</span>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                        t.status === 'Answered'
                          ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                          : 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800'
                      }`}
                    >
                      {t.status === 'Answered' ? 'Répondu' : 'En attente'}
                    </span>
                  </div>

                  <h4 className="text-xs font-bold text-slate-900 dark:text-slate-100 line-clamp-1">{t.subject}</h4>
                  <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 mt-1 tabular-nums-data">
                    <span className="font-medium">{t.category}</span>
                    <span>{formatDate(t.createdAt)}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right 2 cols: Active Ticket Conversation */}
        <div className="lg:col-span-2 bg-white dark:bg-slate-900 p-5 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col justify-between min-h-[460px]">
          {activeTicket ? (
            <div className="flex flex-col h-full justify-between space-y-4">
              {/* Header */}
              <div className="pb-3 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-mono font-bold text-indigo-600 dark:text-indigo-400">
                      {activeTicket.id}
                    </span>
                    <span className="text-xs font-bold px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                      {activeTicket.category}
                    </span>
                    {activeTicket.orderId && (
                      <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                        Commande : <strong className="text-slate-800 dark:text-slate-200">{activeTicket.orderId}</strong>
                      </span>
                    )}
                  </div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 mt-1">{activeTicket.subject}</h3>
                </div>

                <span className="text-xs text-slate-500 dark:text-slate-400 shrink-0">
                  Priorité : <strong className="text-indigo-600 dark:text-indigo-400 font-bold">{activeTicket.priority}</strong>
                </span>
              </div>

              {/* Messages Thread */}
              <div className="space-y-3 flex-1 overflow-y-auto max-h-80 pr-2 py-2">
                {activeTicket.messages.map((msg) => {
                  const isSupport = msg.sender === 'support';
                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${isSupport ? 'items-start' : 'items-end'}`}
                    >
                      <div className="text-[10px] text-slate-500 dark:text-slate-400 mb-1 px-1">
                        <span className="font-bold text-slate-700 dark:text-slate-300">{msg.senderName}</span> •{' '}
                        {formatDate(msg.timestamp)}
                      </div>
                      <div
                        className={`p-3.5 rounded-2xl max-w-lg text-xs leading-relaxed ${
                          isSupport
                            ? 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-tl-xs'
                            : 'bg-indigo-600 text-white rounded-tr-xs shadow-2xs'
                        }`}
                      >
                        {msg.text}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Reply box */}
              <form onSubmit={handleSendReply} className="pt-3 border-t border-slate-200 dark:border-slate-800 flex gap-2">
                <input
                  type="text"
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder="Écrivez votre réponse au support..."
                  className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 text-xs rounded-xl px-4 py-3 focus:ring-2 focus:ring-indigo-500 focus:outline-none placeholder-slate-400 dark:placeholder-slate-500 shadow-2xs"
                />
                <button
                  type="submit"
                  disabled={sendingReply || !replyText.trim()}
                  className="px-4 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-xs font-bold flex items-center gap-1 shrink-0 transition cursor-pointer shadow-2xs"
                >
                  <Send className="w-4 h-4" />
                  <span>{sendingReply ? 'Envoi...' : 'Envoyer'}</span>
                </button>
              </form>
            </div>
          ) : (
            <div className="flex items-center justify-center h-full text-xs text-slate-400">
              Sélectionnez un ticket pour afficher la discussion.
            </div>
          )}
        </div>
      </div>

      {/* FAQ Accordion Section */}
      <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-3">
        <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
          <HelpCircle className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
          Foire Aux Questions (FAQ) Fréquentes
        </h3>

        <div className="space-y-2">
          {faqs.map((faq, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div
                key={idx}
                className="bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden"
              >
                <button
                  onClick={() => setOpenFaq(isOpen ? null : idx)}
                  className="w-full p-3.5 text-left text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center justify-between hover:text-slate-900 dark:hover:text-white transition cursor-pointer"
                >
                  <span>{faq.q}</span>
                  {isOpen ? (
                    <ChevronUp className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-slate-400" />
                  )}
                </button>
                {isOpen && (
                  <div className="p-3.5 pt-0 text-xs text-slate-600 dark:text-slate-300 leading-relaxed border-t border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/40">
                    {faq.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Modal: New Ticket */}
      {showNewTicketModal && (
        <div
          onClick={() => setShowNewTicketModal(false)}
          className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 max-w-lg w-full shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <LifeBuoy className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
                Nouveau Ticket Support
              </h3>
              <button
                onClick={() => setShowNewTicketModal(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 text-sm font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateTicket} className="space-y-3">
              {ticketFeedback && ticketFeedback.type === 'error' && (
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 text-xs font-semibold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{ticketFeedback.text}</span>
                </div>
              )}
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Sujet</label>
                <input
                  type="text"
                  required
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Ex: Vérification de la commande ORD-..."
                  className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 text-xs rounded-xl px-3 py-2.5 focus:ring-2 focus:ring-indigo-500 focus:outline-none shadow-2xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Catégorie</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as any)}
                    className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 text-xs rounded-xl px-3 py-2.5 focus:ring-2 focus:ring-indigo-500 focus:outline-none shadow-2xs"
                  >
                    <option value="Order Issue">Problème de commande</option>
                    <option value="Payment">Paiement & Solde</option>
                    <option value="Refill Request">Demande de Refill</option>
                    <option value="API">Intégration API</option>
                    <option value="General">Autre question</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    ID Commande (Optionnel)
                  </label>
                  <input
                    type="text"
                    value={orderId}
                    onChange={(e) => setOrderId(e.target.value)}
                    placeholder="ORD-78104"
                    className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 text-xs rounded-xl px-3 py-2.5 focus:ring-2 focus:ring-indigo-500 focus:outline-none shadow-2xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Message détaillé</label>
                <textarea
                  rows={4}
                  required
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Expliquez en détail votre situation..."
                  className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 text-xs rounded-xl p-3 focus:ring-2 focus:ring-indigo-500 focus:outline-none shadow-2xs"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowNewTicketModal(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-bold hover:bg-slate-200 dark:hover:bg-slate-700 transition cursor-pointer border border-slate-200 dark:border-slate-700"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-xs transition cursor-pointer disabled:opacity-50"
                >
                  {submitting ? 'Envoi...' : 'Créer le Ticket'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
