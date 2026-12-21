import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  ShieldCheck,
  CheckCircle2,
  XCircle,
  Clock,
  Search,
  Filter,
  DollarSign,
  MessageSquare,
  Users,
  AlertTriangle,
  RefreshCw,
  Eye,
  EyeOff,
  Send,
  Sparkles,
  ArrowUpRight,
  TrendingUp,
  CreditCard,
  Phone,
  Smartphone,
  FileText,
  Check,
  X,
  ExternalLink,
  LifeBuoy,
  Crown,
  Zap,
  Server,
  Key,
  Globe,
  Plus,
  Wallet,
  Calendar,
  ChevronDown,
  ChevronUp,
  Download,
  Layers,
  BarChart3,
  ArrowDownRight,
  Mail,
  Copy,
  Receipt,
  Lock,
  Unlock,
  Ban,
  Sliders,
  Gift,
  Tag,
  Ticket,
  Percent,
  Trash2,
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { Currency, SMMService, SupportTicket, UserAccount, WalletTransaction, ReferralWithdrawalRequest, PromoCode } from '../types';
import { formatCurrency } from '../lib/formatters';
import { authFetch, getAuthHeaders } from '../lib/authSession';
import {
  getPhoneVariants,
  isSameUserIdentity,
  syncSubAdminRoleEverywhere,
  isSuperAdminAccount,
  isSuperAdminIdentity,
} from '../lib/subAdminUtils';
import {
  canonicalizeAndDeduplicateTransactions,
  getCorrelatedTransactionIds,
  areTransactionsCorrelated,
  getUserLocalTransactions,
  saveUserLocalTransactions,
} from '../lib/transactionUtils';
import { getAccessToken, isGmailConnected, signInWithGmail, signOutGmail } from '../services/gmailService';
import { dispatchPaymentReceipt, getEmailConfig, updateEmailConfig, sendTestEmail } from '../services/paymentEmailService';
import { PlatformIcon } from './PlatformIcon';
import { PaymentIcon } from './PaymentIcon';
import {
  db,
  collection,
  query,
  where,
  orderBy,
  onSnapshot,
  doc,
  getDoc,
  setDoc,
  updateDoc,
  runTransaction,
  getDocs,
  arrayUnion,
  increment,
  deleteDoc,
} from '../firebase';

interface AdminDashboardProps {
  currentUser: UserAccount;
  currency: Currency;
  services?: SMMService[];
  onShowNotification?: (type: any, title: string, message: string) => void;
  onUserCredited?: (userId: string, addedAmountUSD: number) => void;
  onUpdateUserRestrictions?: (targetUid: string, restrictedIds: number[]) => void;
}

export interface DailyRevenueRow {
  dateKey: string; // 'YYYY-MM-DD'
  displayDate: string; // e.g. 'Vendredi 11 sept. 2026'
  isToday: boolean;
  isYesterday: boolean;
  depositCount: number;
  totalUSD: number;
  totalFCFA: number;
  averageUSD: number;
  averageFCFA: number;
  methodsBreakdown: { method: string; count: number; totalUSD: number; totalFCFA: number }[];
  transactions: WalletTransaction[];
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  currentUser,
  currency,
  services = [],
  onShowNotification,
  onUserCredited,
  onUpdateUserRestrictions,
}) => {
  const [activeAdminTab, setActiveAdminTab] = useState<
    'deposits' | 'daily-revenue' | 'tickets' | 'users' | 'service-restrictions' | 'referral-claims' | 'amarboost' | 'emails' | 'promo-codes'
  >(() => {
    try {
      const saved =
        sessionStorage.getItem('thiboost_admin_active_tab') ||
        localStorage.getItem('thiboost_admin_active_tab');
      if (
        saved === 'deposits' ||
        saved === 'daily-revenue' ||
        saved === 'tickets' ||
        saved === 'users' ||
        saved === 'service-restrictions' ||
        saved === 'referral-claims' ||
        saved === 'amarboost' ||
        saved === 'emails' ||
        saved === 'promo-codes'
      ) {
        return saved;
      }
    } catch {
      // ignore
    }
    return 'deposits';
  });

  useEffect(() => {
    try {
      sessionStorage.setItem('thiboost_admin_active_tab', activeAdminTab);
      localStorage.setItem('thiboost_admin_active_tab', activeAdminTab);
    } catch {
      // ignore
    }
  }, [activeAdminTab]);

  const [isAdminMenuOpen, setIsAdminMenuOpen] = useState(false);
  const adminMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isAdminMenuOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (adminMenuRef.current && !adminMenuRef.current.contains(event.target as Node)) {
        setIsAdminMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsAdminMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isAdminMenuOpen]);

  const [transactions, setTransactions] = useState<WalletTransaction[]>([]);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [usersList, setUsersList] = useState<UserAccount[]>([]);
  const [referralClaims, setReferralClaims] = useState<ReferralWithdrawalRequest[]>([]);
  const [claimFilter, setClaimFilter] = useState<'all' | 'Pending' | 'Completed' | 'Rejected'>('all');
  const [claimSearch, setClaimSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [adminToast, setAdminToast] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null);
  const showAdminToast = (type: 'success' | 'error' | 'info', text: string) => {
    setAdminToast({ type, text });
    if (onShowNotification) {
      onShowNotification(
        type === 'error' ? 'error' : type === 'success' ? 'success' : 'info',
        type === 'error' ? 'Attention' : type === 'success' ? 'Succès' : 'Information',
        text
      );
    }
    setTimeout(() => {
      setAdminToast((prev) => (prev?.text === text ? null : prev));
    }, 5000);
  };

  const [confirmDialog, setConfirmDialog] = useState<{
    title: string;
    message: string;
    confirmLabel: string;
    danger?: boolean;
    withPrompt?: boolean;
    promptPlaceholder?: string;
    onConfirm: (promptValue?: string) => Promise<void> | void;
  } | null>(null);
  const [confirmPromptValue, setConfirmPromptValue] = useState('');
  const [confirmSubmitting, setConfirmSubmitting] = useState(false);

  // Email & Direct Delivery States
  const [resendingEmailId, setResendingEmailId] = useState<string | null>(null);
  const [emailStatusToast, setEmailStatusToast] = useState<string | null>(null);
  const [emailConfig, setEmailConfig] = useState<any>(null);
  const [isGmailAuthConnected, setIsGmailAuthConnected] = useState<boolean>(isGmailConnected());
  const [smtpForm, setSmtpForm] = useState({
    host: 'smtp.gmail.com',
    port: 587,
    secure: false,
    user: '',
    pass: '',
    from: 'ThiBoost Pay <contact@thiboost.online>',
  });
  const [savingSmtp, setSavingSmtp] = useState(false);
  const [smtpSaveSuccess, setSmtpSaveSuccess] = useState(false);
  const [testEmailTo, setTestEmailTo] = useState('support@thiboost.online');
  const [sendingTestEmail, setSendingTestEmail] = useState(false);
  const [testEmailResult, setTestEmailResult] = useState<{ success: boolean; message: string; mode?: string } | null>(null);

  // Daily Revenue Filter States
  const [revenuePeriodFilter, setRevenuePeriodFilter] = useState<'all' | '7days' | '30days' | 'month'>('all');
  const [searchRevenue, setSearchRevenue] = useState('');
  const [expandedDays, setExpandedDays] = useState<string[]>([]);
  const [sortRevenueBy, setSortRevenueBy] = useState<'date-desc' | 'date-asc' | 'amount-desc'>('date-desc');

  // AmarBoost Cluster & Server Stats State
  const [amarboostInfo, setAmarboostInfo] = useState<any>(null);
  const [serverStats, setServerStats] = useState<any>(null);
  const [amarboostKeyInput, setAmarboostKeyInput] = useState('');
  const [amarboostUrlInput, setAmarboostUrlInput] = useState('https://amarboost.com/api/v2');
  const [testingAmarboost, setTestingAmarboost] = useState(false);
  const [savingAmarboost, setSavingAmarboost] = useState(false);
  const [amarboostTestResult, setAmarboostTestResult] = useState<{ success: boolean; message: string } | null>(null);
  const [syncingCatalog, setSyncingCatalog] = useState(false);
  const [showAmarboostKey, setShowAmarboostKey] = useState(false);

  // Enumo Numbers & Emails API (Admin only)
  const [enumoInfo, setEnumoInfo] = useState<any>(null);
  const [enumoUrlInput, setEnumoUrlInput] = useState('https://api.enumo.com/v1');
  const [enumoKeyInput, setEnumoKeyInput] = useState('');
  const [enumoMarkupInput, setEnumoMarkupInput] = useState('2.0');
  const [savingEnumo, setSavingEnumo] = useState(false);
  const [testingEnumoWebhook, setTestingEnumoWebhook] = useState(false);
  const [enumoFeedback, setEnumoFeedback] = useState<{ success: boolean; message: string } | null>(null);

  // Search & Filters for Transactions
  const [searchTxn, setSearchTxn] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'Pending' | 'Completed' | 'Failed'>('Pending');

  // Search & Filters for Tickets
  const [searchTicket, setSearchTicket] = useState('');
  const [ticketStatusFilter, setTicketStatusFilter] = useState<'ALL' | 'Open' | 'Answered' | 'Closed'>('ALL');
  const [selectedTicket, setSelectedTicket] = useState<SupportTicket | null>(null);
  const [adminReplyText, setAdminReplyText] = useState('');
  const [sendingReply, setSendingReply] = useState(false);

  // Modals / Action states
  const [actionTxn, setActionTxn] = useState<WalletTransaction | null>(null);
  const [actionType, setActionType] = useState<'validate' | 'reject' | null>(null);
  const [adminNote, setAdminNote] = useState('');
  const [customCreditUSD, setCustomCreditUSD] = useState<string>('');
  const [targetCreditEmail, setTargetCreditEmail] = useState<string>('');
  const [sendConfirmationEmail, setSendConfirmationEmail] = useState<boolean>(true);

  // Direct User Credit Modal States (Users tab)
  const [creditModalUser, setCreditModalUser] = useState<UserAccount | null>(null);
  const [creditModalAmount, setCreditModalAmount] = useState<string>('10');
  const [creditModalNote, setCreditModalNote] = useState<string>('Crédit direct administrateur');
  const [creditingUser, setCreditingUser] = useState<boolean>(false);
  const [deletingBalanceUid, setDeletingBalanceUid] = useState<string | null>(null);

  // User Management Modal States (Ajout & Suppression)
  const [isCreateUserModalOpen, setIsCreateUserModalOpen] = useState<boolean>(false);
  const [createUserName, setCreateUserName] = useState<string>('');
  const [createUserContact, setCreateUserContact] = useState<string>('');
  const [createUserInitialUSD, setCreateUserInitialUSD] = useState<string>('0');
  const [createUserIsVIP, setCreateUserIsVIP] = useState<boolean>(false);
  const [createUserRole, setCreateUserRole] = useState<'user' | 'sub_admin'>('user');
  const [creatingUser, setCreatingUser] = useState<boolean>(false);
  const [deletingUserUid, setDeletingUserUid] = useState<string | null>(null);
  const [clearingAllUsers, setClearingAllUsers] = useState<boolean>(false);

  // Search & Filter for Users
  const [searchUser, setSearchUser] = useState('');
  const [userVipFilter, setUserVipFilter] = useState<'ALL' | 'VIP' | 'SUB_ADMIN' | 'REGULAR'>('ALL');
  const [togglingVipUid, setTogglingVipUid] = useState<string | null>(null);
  const [togglingSubAdminUid, setTogglingSubAdminUid] = useState<string | null>(null);
  const [newSubAdminContact, setNewSubAdminContact] = useState('');
  const [newSubAdminName, setNewSubAdminName] = useState('');
  const [addingSubAdmin, setAddingSubAdmin] = useState(false);
  const [processingAction, setProcessingAction] = useState(false);

  // Service Restrictions State
  const [selectedRestrictionUser, setSelectedRestrictionUser] = useState<UserAccount | null>(null);
  const [restrictionSearchUser, setRestrictionSearchUser] = useState('');
  const [restrictionServiceSearch, setRestrictionServiceSearch] = useState('');
  const [restrictionPlatformFilter, setRestrictionPlatformFilter] = useState<string>('all');
  const [savingRestrictions, setSavingRestrictions] = useState(false);

  // Promo Codes Management State
  const [promoCodes, setPromoCodes] = useState<PromoCode[]>([]);
  const [promoLoading, setPromoLoading] = useState<boolean>(false);
  const [promoCodeInput, setPromoCodeInput] = useState<string>('');
  const [promoDiscountInput, setPromoDiscountInput] = useState<number>(10);
  const [promoTypeInput, setPromoTypeInput] = useState<'deposit_bonus' | 'order_discount' | 'universal'>('deposit_bonus');
  const [promoMinAmountInput, setPromoMinAmountInput] = useState<number>(500);
  const [promoMaxUsesInput, setPromoMaxUsesInput] = useState<string>('');
  const [promoExpiryDaysInput, setPromoExpiryDaysInput] = useState<string>('30');
  const [promoDescriptionInput, setPromoDescriptionInput] = useState<string>('');
  const [isCreatingPromo, setIsCreatingPromo] = useState<boolean>(false);
  const [promoSearchQuery, setPromoSearchQuery] = useState<string>('');
  const [promoFilterStatus, setPromoFilterStatus] = useState<'all' | 'active' | 'inactive'>('all');
  const [copiedPromoId, setCopiedPromoId] = useState<string | null>(null);
  const [promoActionLoadingId, setPromoActionLoadingId] = useState<string | null>(null);

  // Load promo codes from Firestore & API
  const fetchPromoCodes = async () => {
    setPromoLoading(true);
    try {
      const snap = await getDocs(collection(db, 'promo_codes'));
      if (!snap.empty) {
        const list: PromoCode[] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as any),
        }));
        setPromoCodes(list);
        setPromoLoading(false);
        return;
      }
    } catch (fsErr) {
      console.warn('Firestore promo codes note:', fsErr);
    }

    try {
      const res = await authFetch('/api/promo-codes');
      const data = await res.json();
      if (res.ok && Array.isArray(data.promoCodes)) {
        setPromoCodes(data.promoCodes);
      }
    } catch (apiErr) {
      console.warn('API promo codes error:', apiErr);
    } finally {
      setPromoLoading(false);
    }
  };

  useEffect(() => {
    fetchPromoCodes();
    try {
      const unsub = onSnapshot(collection(db, 'promo_codes'), (snap) => {
        if (!snap.empty) {
          const list: PromoCode[] = snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as any),
          }));
          setPromoCodes(list);
        }
      });
      return () => unsub();
    } catch {
      // ignore
    }
  }, []);

  // Smart random code generator
  const handleAutoGeneratePromoCode = () => {
    const prefixes = ['BOOST', 'VIP', 'PROMO', 'RECHARGE', 'AFRIQUE', 'CAMER', 'BONUS'];
    const p = prefixes[Math.floor(Math.random() * prefixes.length)];
    const n = Math.floor(100 + Math.random() * 900);
    setPromoCodeInput(`${p}${n}`);
  };

  // Create Promo Code
  const handleCreatePromoCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = promoCodeInput.trim().toUpperCase();
    if (!clean) {
      showAdminToast('error', 'Veuillez spécifier un code promo.');
      return;
    }
    if (!promoDiscountInput || promoDiscountInput <= 0) {
      showAdminToast('error', 'Le pourcentage de bonus ou réduction doit être supérieur à 0.');
      return;
    }

    setIsCreatingPromo(true);
    let expiresAt: string | null = null;
    if (promoExpiryDaysInput !== 'permanent') {
      const days = parseInt(promoExpiryDaysInput, 10) || 30;
      const d = new Date();
      d.setDate(d.getDate() + days);
      expiresAt = d.toISOString();
    }

    const maxUses = promoMaxUsesInput ? parseInt(promoMaxUsesInput, 10) : null;
    const docId = `promo_${clean.toLowerCase().replace(/[^a-z0-9]/g, '_')}`;

    const newPromo: PromoCode = {
      id: docId,
      code: clean,
      discountPercent: Number(promoDiscountInput),
      type: promoTypeInput,
      minAmountFCFA: Number(promoMinAmountInput) || 500,
      maxUses: maxUses,
      usedCount: 0,
      expiresAt: expiresAt,
      isActive: true,
      createdAt: new Date().toISOString(),
      createdBy: currentUser.email || currentUser.displayName || 'Admin',
      description: promoDescriptionInput.trim() || `Bonus de +${promoDiscountInput}% sur recharge ThiBoost`,
    };

    try {
      // 1. Save on verified server endpoint first
      const srvRes = await authFetch('/api/admin/promo-codes', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(newPromo),
      });
      if (!srvRes.ok) {
        const srvErr = await srvRes.json().catch(() => ({}));
        throw new Error(srvErr?.error || 'Erreur serveur lors de la création du code promo.');
      }

      // 2. Sync in Firestore (graceful for phone-auth admins without Google Firebase Auth token)
      await setDoc(doc(db, 'promo_codes', docId), newPromo, { merge: true }).catch(() => {});

      // Update local state
      setPromoCodes((prev) => [newPromo, ...prev.filter((p) => p.code !== clean)]);
      setPromoCodeInput('');
      setPromoDescriptionInput('');
      if (onShowNotification) {
        onShowNotification('success', 'Code Promo Créé !', `Le code promo "${clean}" (+${promoDiscountInput}%) est actif.`);
      }
      confetti({ particleCount: 70, spread: 80, origin: { y: 0.6 } });
    } catch (err: any) {
      showAdminToast('error', 'Erreur lors de la création du code promo : ' + (err.message || 'Erreur réseau'));
    } finally {
      setIsCreatingPromo(false);
    }
  };

  // Toggle active/inactive
  const handleTogglePromoStatus = async (promo: PromoCode) => {
    setPromoActionLoadingId(promo.id);
    const newStatus = !promo.isActive;
    try {
      const srvRes = await authFetch(`/api/admin/promo-codes/${promo.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ isActive: newStatus }),
      });
      if (!srvRes.ok) {
        const srvErr = await srvRes.json().catch(() => ({}));
        throw new Error(srvErr?.error || 'Erreur lors de la mise à jour.');
      }
      await updateDoc(doc(db, 'promo_codes', promo.id), { isActive: newStatus }).catch(() => {});

      setPromoCodes((prev) =>
        prev.map((p) => (p.id === promo.id ? { ...p, isActive: newStatus } : p))
      );
      if (onShowNotification) {
        onShowNotification(
          'info',
          'Statut Mis à Jour',
          `Le code promo "${promo.code}" est désormais ${newStatus ? 'ACTIF' : 'DÉSACTIVÉ'}.`
        );
      }
    } catch (err: any) {
      showAdminToast('error', 'Erreur lors de la mise à jour : ' + err.message);
    } finally {
      setPromoActionLoadingId(null);
    }
  };

  // Delete promo code
  const handleDeletePromoCode = (promo: PromoCode) => {
    setConfirmPromptValue('');
    setConfirmDialog({
      title: 'Supprimer le code promo',
      message: `Confirmez-vous la suppression du code promo "${promo.code}" ?`,
      confirmLabel: 'Supprimer',
      danger: true,
      onConfirm: async () => {
        setPromoActionLoadingId(promo.id);
        try {
          const srvRes = await authFetch(`/api/admin/promo-codes/${promo.id}`, {
            method: 'DELETE',
          });
          if (!srvRes.ok) {
            const srvErr = await srvRes.json().catch(() => ({}));
            throw new Error(srvErr?.error || 'Erreur lors de la suppression.');
          }
          await deleteDoc(doc(db, 'promo_codes', promo.id)).catch(() => {});

          setPromoCodes((prev) => prev.filter((p) => p.id !== promo.id));
          showAdminToast('info', `Le code promo "${promo.code}" a été retiré.`);
        } catch (err: any) {
          showAdminToast('error', 'Erreur lors de la suppression : ' + err.message);
        } finally {
          setPromoActionLoadingId(null);
        }
      },
    });
  };

  const handleCopyPromoCode = (code: string, id: string) => {
    navigator.clipboard.writeText(code);
    setCopiedPromoId(id);
    setTimeout(() => setCopiedPromoId(null), 2000);
  };

  const isSuperAdmin = isSuperAdminAccount(currentUser);
  const isSubAdmin = !isSuperAdmin && currentUser.role === 'sub_admin';

  // Email service initialization and handlers (uses signed auth headers only)
  const adminRequestHeaders = getAuthHeaders();

  useEffect(() => {
    getEmailConfig(adminRequestHeaders)
      .then((cfg) => {
        setEmailConfig(cfg);
        if (cfg?.smtp) {
          setSmtpForm((prev) => ({
            ...prev,
            host: cfg.smtp.host || 'smtp.gmail.com',
            port: cfg.smtp.port || 587,
            secure: Boolean(cfg.smtp.secure),
            user: cfg.smtp.user || '',
            from: cfg.smtp.from || prev.from,
          }));
        }
      })
      .catch(() => {});
  }, []);

  const handleResendReceiptEmail = async (txn: WalletTransaction) => {
    const targetEmail = txn.userEmail;
    if (!targetEmail || !targetEmail.includes('@')) {
      showAdminToast('error', "Cette transaction ne dispose pas d'une adresse email valide.");
      return;
    }
    setResendingEmailId(txn.id);
    try {
      const res = await dispatchPaymentReceipt({
        toEmail: targetEmail,
        recipientName: txn.senderFullName || 'Client ThiBoost',
        amountUSD: txn.amountUSD,
        paymentMethod: txn.method,
        transactionId: txn.id,
        invoiceNumber: txn.invoiceNumber,
        status: txn.status === 'Pending' ? 'Pending' : 'Completed',
      });
      setEmailStatusToast(res.message || `Reçu de paiement envoyé avec succès à ${targetEmail} !`);
      setTimeout(() => setEmailStatusToast(null), 6000);
    } catch (err: any) {
      showAdminToast('error', `Erreur lors de l'envoi de l'email : ${err.message}`);
    } finally {
      setResendingEmailId(null);
    }
  };

  const handleSaveSmtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSmtp(true);
    setSmtpSaveSuccess(false);
    try {
      const res = await updateEmailConfig(
        {
          host: smtpForm.host,
          port: Number(smtpForm.port),
          secure: smtpForm.secure,
          user: smtpForm.user,
          pass: smtpForm.pass,
          from: smtpForm.from,
        },
        adminRequestHeaders
      );
      setEmailConfig(res.config);
      setSmtpSaveSuccess(true);
      setTimeout(() => setSmtpSaveSuccess(false), 4000);
    } catch (err: any) {
      showAdminToast('error', `Erreur lors de la sauvegarde SMTP : ${err.message}`);
    } finally {
      setSavingSmtp(false);
    }
  };

  const handleSendTestPaymentEmail = async () => {
    if (!testEmailTo || !testEmailTo.includes('@')) {
      showAdminToast('error', 'Veuillez renseigner une adresse email valide.');
      return;
    }
    setSendingTestEmail(true);
    setTestEmailResult(null);
    try {
      const res = await sendTestEmail(testEmailTo.trim(), 25, adminRequestHeaders);
      setTestEmailResult(res);
    } catch (err: any) {
      setTestEmailResult({ success: false, message: err.message || "Échec de l'envoi du test" });
    } finally {
      setSendingTestEmail(false);
    }
  };

  // 1. Fetch real-time transactions from Firestore and Server API fallback
  useEffect(() => {
    let unsubscribeTxns: (() => void) | null = null;
    try {
      const txnsRef = collection(db, 'transactions');
      const q = query(txnsRef, orderBy('date', 'desc'));
      unsubscribeTxns = onSnapshot(
        q,
        (snapshot) => {
          const firestoreTxns: WalletTransaction[] = [];
          snapshot.forEach((d) => {
            const data = d.data();
            firestoreTxns.push({
              id: d.id,
              amountUSD: data.amountUSD || 0,
              method: data.method || 'Trésorerie Mobile Money',
              status: data.status || 'Pending',
              date: data.date || new Date().toISOString(),
              type: data.type || 'Deposit',
              invoiceNumber: data.invoiceNumber || `INV-${d.id.substring(0, 8)}`,
              userId: data.userId,
              userEmail: data.userEmail,
              phoneNumber: data.phoneNumber,
              senderFullName: data.senderFullName,
              country: data.country,
              cardholderName: data.cardholderName,
              ussdCode: data.ussdCode,
              depositId: data.depositId,
              notes: data.notes,
              validatedAt: data.validatedAt,
              validatedBy: data.validatedBy,
            });
          });
          // Only active pending deposits waiting for admin approval should appear in the admin queue
          const pendingTxns = firestoreTxns.filter(
            (t) => t.status === 'Pending' || (t.status as any) === 'PENDING_USER_ACTION'
          );
          setTransactions(canonicalizeAndDeduplicateTransactions(pendingTxns));
        },
        (err) => {
          console.warn('Firestore transactions snapshot note:', err);
          fetchServerTransactions();
        }
      );
    } catch (e) {
      console.warn('Firestore txns error:', e);
      fetchServerTransactions();
    }

    // 2. Fetch real-time tickets from Firestore
    let unsubscribeTickets: (() => void) | null = null;
    try {
      const ticketsRef = collection(db, 'tickets');
      const tq = query(ticketsRef, orderBy('createdAt', 'desc'));
      unsubscribeTickets = onSnapshot(
        tq,
        (snapshot) => {
          const firestoreTickets: SupportTicket[] = [];
          snapshot.forEach((d) => {
            const data = d.data();
            firestoreTickets.push({
              id: d.id,
              subject: data.subject || 'Ticket',
              category: data.category || 'General',
              priority: data.priority || 'Medium',
              status: data.status || 'Open',
              createdAt: data.createdAt || new Date().toISOString(),
              messages: data.messages || [],
              userId: data.userId,
              userEmail: data.userEmail,
              orderId: data.orderId,
            });
          });
          if (firestoreTickets.length > 0) {
            setTickets(firestoreTickets);
            if (selectedTicket) {
              const updated = firestoreTickets.find((t) => t.id === selectedTicket.id);
              if (updated) setSelectedTicket(updated);
            }
          }
        },
        (err) => {
          console.warn('Firestore tickets snapshot note:', err);
          fetchServerTickets();
        }
      );
    } catch (e) {
      console.warn('Firestore tickets error:', e);
      fetchServerTickets();
    }

    // 3. Fetch real-time referral claims from Firestore
    let unsubscribeClaims: (() => void) | null = null;
    try {
      const claimsRef = collection(db, 'referral_withdrawals');
      const cq = query(claimsRef, orderBy('createdAt', 'desc'));
      unsubscribeClaims = onSnapshot(
        cq,
        (snapshot) => {
          const firestoreClaims: ReferralWithdrawalRequest[] = [];
          snapshot.forEach((d) => {
            const data = d.data();
            firestoreClaims.push({
              id: d.id,
              userId: data.userId,
              userEmail: data.userEmail,
              userName: data.userName || data.recipientName,
              amountUSD: data.amountUSD || 0,
              amountXAF: data.amountXAF || Math.round((data.amountUSD || 0) * 600),
              paymentMethod: data.paymentMethod || 'orange_money',
              phoneNumber: data.phoneNumber || '',
              recipientName: data.recipientName || '',
              status: data.status || 'Pending',
              createdAt: data.createdAt || new Date().toISOString(),
              processedAt: data.processedAt,
              adminNote: data.adminNote,
            });
          });
          setReferralClaims(firestoreClaims);
        },
        (err) => console.warn('Referral claims snapshot note:', err)
      );
    } catch (e) {
      console.warn('Referral claims error:', e);
    }

    // 4. Fetch Users & Server Balances from Backend / Firestore
    fetchUsersList();
    fetchServerTransactions();
    fetchServerTickets();
    fetchAmarboostStatus();
    fetchEnumoStatus();
    fetchServerStats();
    setLoading(false);

    return () => {
      if (unsubscribeTxns) unsubscribeTxns();
      if (unsubscribeTickets) unsubscribeTickets();
      if (unsubscribeClaims) unsubscribeClaims();
    };
  }, []);

  const fetchServerTransactions = async () => {
    try {
      const res = await authFetch('/api/admin/transactions');
      const data = await res.json();
      if (data.success && Array.isArray(data.transactions)) {
        const pendingOnly = data.transactions.filter(
          (t: any) => t.status === 'Pending' || t.status === 'PENDING_USER_ACTION'
        );
        setTransactions(canonicalizeAndDeduplicateTransactions(pendingOnly));
      }
    } catch (e) {
      console.error('Failed to fetch server transactions:', e);
    }
  };

  const fetchServerTickets = async () => {
    try {
      const res = await authFetch('/api/tickets');
      const data = await res.json();
      if (data.success && Array.isArray(data.tickets)) {
        setTickets((prev) => {
          const map = new Map<string, SupportTicket>();
          prev.forEach((t) => map.set(t.id, t));
          data.tickets.forEach((t: SupportTicket) => map.set(t.id, t));
          return Array.from(map.values()).sort(
            (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
          );
        });
      }
    } catch (e) {
      console.error('Failed to fetch server tickets:', e);
    }
  };

  const fetchUsersList = async () => {
    try {
      const [snap, phoneSnap, subRes, serverUsersRes] = await Promise.all([
        getDocs(collection(db, 'users')).catch((err) => {
          console.warn('Firestore users list note:', err);
          return null;
        }),
        getDocs(collection(db, 'phone_accounts')).catch((err) => {
          console.warn('Firestore phone_accounts list note:', err);
          return null;
        }),
        authFetch('/api/admin/sub-admins').then((r) => (r.ok ? r.json() : null)).catch(() => null),
        authFetch('/api/admin/users').then((r) => (r.ok ? r.json() : null)).catch(() => null),
      ]);

      const serverRecords: any[] = Array.isArray(subRes?.allRecords) ? subRes.allRecords : [];
      const serverUsers: any[] = Array.isArray(serverUsersRes?.users) ? serverUsersRes.users : [];
      const list: UserAccount[] = [];

      const mergeOrAddUser = (candidate: UserAccount) => {
        const existingIdx = list.findIndex((u) => isSameUserIdentity(u, candidate));
        if (existingIdx >= 0) {
          const prev = list[existingIdx];
          const isSuper =
            isSuperAdminAccount(prev) ||
            isSuperAdminAccount(candidate);
          const isSub = !isSuper && (prev.role === 'sub_admin' || candidate.role === 'sub_admin');

          // Prefer non-synthetic UID (e.g. phone_237... or real Firebase UID over user-...)
          const preferredUid =
            prev.uid.startsWith('user-') && !candidate.uid.startsWith('user-')
              ? candidate.uid
              : prev.uid;

          list[existingIdx] = {
            ...prev,
            uid: preferredUid,
            email: prev.email || candidate.email || null,
            phoneNumber: prev.phoneNumber || candidate.phoneNumber,
            displayName:
              prev.displayName && prev.displayName !== 'Utilisateur' && prev.displayName !== 'Client ThiBoost'
                ? prev.displayName
                : candidate.displayName || prev.displayName,
            role: isSuper ? 'admin' : isSub ? 'sub_admin' : 'user',
            walletBalanceUSD:
              candidate.walletBalanceUSD !== undefined
                ? candidate.walletBalanceUSD
                : (prev.walletBalanceUSD || 0),
            isVIP: Boolean(prev.isVIP || candidate.isVIP),
            vipGrantedByAdmin: Boolean(prev.vipGrantedByAdmin || candidate.vipGrantedByAdmin),
            subAdminGrantedBy: prev.subAdminGrantedBy || candidate.subAdminGrantedBy,
            subAdminGrantedAt: prev.subAdminGrantedAt || candidate.subAdminGrantedAt,
          };
        } else {
          list.push(candidate);
        }
      };

      if (snap) {
        snap.forEach((d) => {
          const u = d.data();
          const phone = u.phoneNumber || (d.id.startsWith('phone_') ? `+${d.id.replace('phone_', '')}` : undefined);
          mergeOrAddUser({
            uid: d.id,
            email: u.email || null,
            phoneNumber: phone,
            displayName: u.displayName || u.senderFullName || (phone ? `Membre ${phone}` : 'Utilisateur'),
            role: isSuperAdminIdentity({ uid: d.id, phoneNumber: phone }) && u.role === 'admin' ? 'admin' : (u.role === 'sub_admin' ? 'sub_admin' : 'user'),
            walletBalanceUSD: Number(u.walletBalanceUSD || 0),
            createdAt: u.createdAt || new Date().toISOString(),
            referralCode: u.referralCode,
            hasClaimedFbTrial: u.hasClaimedFbTrial,
            isVIP: Boolean(u.isVIP),
            vipGrantedByAdmin: Boolean(u.vipGrantedByAdmin),
            subAdminGrantedBy: u.subAdminGrantedBy,
            subAdminGrantedAt: u.subAdminGrantedAt,
            restrictedServiceIds: Array.isArray(u.restrictedServiceIds) ? u.restrictedServiceIds : [],
            allowedServiceIds: Array.isArray(u.allowedServiceIds) ? u.allowedServiceIds : undefined,
          });
        });
      }

      if (phoneSnap) {
        phoneSnap.forEach((pd) => {
          const pData = pd.data();
          const cleanDigits = (pData.phoneClean || pd.id || '').replace(/\D/g, '');
          if (cleanDigits) {
            const phoneInfo = getPhoneVariants(cleanDigits);
            const uid = pData.uid || `phone_${phoneInfo.internationalDigits || cleanDigits}`;
            mergeOrAddUser({
              uid,
              email: pData.email || null,
              phoneNumber: pData.phoneNumber || phoneInfo.formattedPlus || `+${cleanDigits}`,
              displayName: pData.displayName || `Membre ${phoneInfo.formattedPlus || `+${cleanDigits}`}`,
              role: pData.role || 'user',
              walletBalanceUSD: Number(pData.walletBalanceUSD || 0),
              createdAt: pData.createdAt || new Date().toISOString(),
              referralCode: pData.referralCode,
              hasClaimedFbTrial: pData.hasClaimedFbTrial,
              isVIP: Boolean(pData.isVIP),
              subAdminGrantedBy: pData.subAdminGrantedBy,
              subAdminGrantedAt: pData.subAdminGrantedAt,
              restrictedServiceIds: Array.isArray(pData.restrictedServiceIds) ? pData.restrictedServiceIds : [],
              allowedServiceIds: Array.isArray(pData.allowedServiceIds) ? pData.allowedServiceIds : undefined,
            });
          }
        });
      }

      // Merge backend-hydrated users (including Firestore REST + server registry)
      serverUsers.forEach((su) => {
        if (!su?.uid) return;
        mergeOrAddUser({
          uid: su.uid,
          email: su.email || null,
          phoneNumber: su.phoneNumber || undefined,
          displayName: su.displayName || su.email || su.phoneNumber || 'Utilisateur',
          role: isSuperAdminAccount(su) ? 'admin' : (su.role === 'sub_admin' ? 'sub_admin' : 'user'),
          walletBalanceUSD: Number(su.walletBalanceUSD || 0),
          createdAt: su.createdAt || new Date().toISOString(),
          referralCode: su.referralCode,
          isVIP: Boolean(su.isVIP),
        });
      });

      // Merge any sub-admins persisted on the backend server
      serverRecords.forEach((rec) => {
        const idx = list.findIndex((u) => isSameUserIdentity(u, rec));
        if (idx >= 0) {
          if (list[idx].role !== 'admin') {
            list[idx].role = rec.role === 'sub_admin' ? 'sub_admin' : 'user';
            list[idx].subAdminGrantedBy = rec.grantedBy || list[idx].subAdminGrantedBy;
            list[idx].subAdminGrantedAt = rec.grantedAt || list[idx].subAdminGrantedAt;
          }
        } else if (rec.role === 'sub_admin') {
          list.unshift({
            uid: rec.uid,
            email: rec.email || null,
            phoneNumber: rec.phoneNumber || undefined,
            displayName: rec.displayName || rec.email || rec.phoneNumber || 'Admin Adjoint',
            role: 'sub_admin',
            walletBalanceUSD: 0,
            createdAt: rec.grantedAt || rec.updatedAt || new Date().toISOString(),
            subAdminGrantedBy: rec.grantedBy,
            subAdminGrantedAt: rec.grantedAt,
          });
        }
      });

      // Only merge users detected in PENDING transactions who are not yet in the users collection
      // (prevents deleted accounts from reappearing due to old completed/rejected history)
      transactions.forEach((tx) => {
        if (tx.status !== 'Pending') return;
        const email = tx.userEmail?.trim();
        const phone = tx.phoneNumber?.trim();
        const phoneInfo = getPhoneVariants(phone);
        const uid =
          tx.userId ||
          (email
            ? `user-${email.toLowerCase().replace(/[^a-z0-9]/g, '_')}`
            : phoneInfo.internationalDigits
            ? `phone_${phoneInfo.internationalDigits}`
            : null);
        if (uid) {
          mergeOrAddUser({
            uid,
            email: email || null,
            phoneNumber: phoneInfo.formattedPlus || phone,
            displayName:
              tx.senderFullName || tx.cardholderName || (phone ? `Membre ${phone}` : 'Client ThiBoost'),
            role: isSuperAdminIdentity({ uid, phoneNumber: phoneInfo.formattedPlus || phone }) ? 'admin' : 'user',
            walletBalanceUSD: 0,
            createdAt: tx.date || new Date().toISOString(),
          });
        }
      });

      setUsersList(list);
    } catch (e) {
      console.warn('Could not list users from Firestore:', e);
    }
  };

  // Re-fetch users whenever currentUser logs in, transactions load, or admin navigates to users tab
  useEffect(() => {
    fetchUsersList();
  }, [currentUser?.uid, activeAdminTab, transactions.length]);

  const handleToggleVIP = async (targetUser: UserAccount) => {
    const nextVIPState = !targetUser.isVIP;
    setTogglingVipUid(targetUser.uid);

    try {
      const userRef = doc(db, 'users', targetUser.uid);
      await setDoc(
        userRef,
        {
          isVIP: nextVIPState,
          vipGrantedByAdmin: nextVIPState,
          vipGrantedAt: nextVIPState ? new Date().toISOString() : null,
          vipValidatedBy: currentUser.email || currentUser.phoneNumber || 'Admin',
        },
        { merge: true }
      );

      const phoneInfo = getPhoneVariants(targetUser.phoneNumber || (targetUser.uid.startsWith('phone_') ? targetUser.uid : ''));
      for (const variant of phoneInfo.allDigitVariants) {
        try {
          await setDoc(
            doc(db, 'phone_accounts', variant),
            {
              isVIP: nextVIPState,
              vipGrantedByAdmin: nextVIPState,
              vipGrantedAt: nextVIPState ? new Date().toISOString() : null,
            },
            { merge: true }
          );
        } catch (phoneVipErr) {}
      }

      // Update local state immediately
      setUsersList((prev) =>
        prev.map((u) =>
          isSameUserIdentity(u, targetUser)
            ? { ...u, isVIP: nextVIPState, vipGrantedByAdmin: nextVIPState }
            : u
        )
      );

      if (nextVIPState) {
        confetti({
          particleCount: 50,
          spread: 60,
          origin: { y: 0.7 },
        });
        if (onShowNotification) {
          onShowNotification(
            'success',
            'Membre VIP Validé 👑',
            `${targetUser.displayName || targetUser.email || targetUser.phoneNumber} bénéficie désormais du statut VIP privilégié.`
          );
        }
      } else {
        if (onShowNotification) {
          onShowNotification(
            'info',
            'Statut VIP Retiré',
            `Le privilège VIP de ${targetUser.displayName || targetUser.email || targetUser.phoneNumber} a été désactivé.`
          );
        }
      }
    } catch (e) {
      console.error('Failed to toggle VIP status:', e);
      if (onShowNotification) {
        onShowNotification('error', 'Erreur', 'Impossible de modifier le statut VIP de cet utilisateur.');
      }
    } finally {
      setTogglingVipUid(null);
    }
  };

  // Toggle restriction of a service for a specific user
  const handleToggleServiceRestriction = async (targetUser: UserAccount, serviceId: number) => {
    const currentRestricted = Array.isArray(targetUser.restrictedServiceIds) ? targetUser.restrictedServiceIds : [];
    const isCurrentlyRestricted = currentRestricted.includes(serviceId);
    const newRestricted = isCurrentlyRestricted
      ? currentRestricted.filter((id) => id !== serviceId)
      : [...currentRestricted, serviceId];

    setSavingRestrictions(true);
    try {
      // 1. Update Firestore user doc
      const userRef = doc(db, 'users', targetUser.uid);
      await setDoc(userRef, { restrictedServiceIds: newRestricted }, { merge: true });

      // 2. Also update phone_accounts if applicable
      const phoneInfo = getPhoneVariants(targetUser.phoneNumber || (targetUser.uid.startsWith('phone_') ? targetUser.uid : ''));
      for (const variant of phoneInfo.allDigitVariants) {
        try {
          await setDoc(doc(db, 'phone_accounts', variant), { restrictedServiceIds: newRestricted }, { merge: true });
        } catch (phoneErr) {}
      }

      // 3. Update local state
      const updatedUser: UserAccount = { ...targetUser, restrictedServiceIds: newRestricted };
      setUsersList((prev) =>
        prev.map((u) => (isSameUserIdentity(u, targetUser) ? updatedUser : u))
      );
      if (selectedRestrictionUser && isSameUserIdentity(selectedRestrictionUser, targetUser)) {
        setSelectedRestrictionUser(updatedUser);
      }

      // 4. Trigger callback if passed
      if (onUpdateUserRestrictions) {
        onUpdateUserRestrictions(targetUser.uid, newRestricted);
      }

      if (onShowNotification) {
        onShowNotification(
          isCurrentlyRestricted ? 'success' : 'info',
          isCurrentlyRestricted ? 'Service Autorisé' : 'Service Restreint',
          isCurrentlyRestricted
            ? `Le service #${serviceId} est de nouveau disponible pour ${targetUser.displayName || targetUser.email || targetUser.phoneNumber}.`
            : `Le service #${serviceId} est maintenant bloqué pour ${targetUser.displayName || targetUser.email || targetUser.phoneNumber}.`
        );
      }
    } catch (err: any) {
      console.error('Failed to update service restriction:', err);
      if (onShowNotification) {
        onShowNotification('error', 'Erreur', `Impossible de mettre à jour la restriction : ${err.message}`);
      }
    } finally {
      setSavingRestrictions(false);
    }
  };

  // Bulk restrict/unrestrict all services for a category/platform
  const handleBulkToggleRestrictions = async (targetUser: UserAccount, serviceIdsToToggle: number[], restrict: boolean) => {
    const currentRestricted = new Set(Array.isArray(targetUser.restrictedServiceIds) ? targetUser.restrictedServiceIds : []);
    if (restrict) {
      serviceIdsToToggle.forEach((id) => currentRestricted.add(id));
    } else {
      serviceIdsToToggle.forEach((id) => currentRestricted.delete(id));
    }
    const newRestricted = Array.from(currentRestricted);

    setSavingRestrictions(true);
    try {
      const userRef = doc(db, 'users', targetUser.uid);
      await setDoc(userRef, { restrictedServiceIds: newRestricted }, { merge: true });

      const phoneInfo = getPhoneVariants(targetUser.phoneNumber || (targetUser.uid.startsWith('phone_') ? targetUser.uid : ''));
      for (const variant of phoneInfo.allDigitVariants) {
        try {
          await setDoc(doc(db, 'phone_accounts', variant), { restrictedServiceIds: newRestricted }, { merge: true });
        } catch (phoneErr) {}
      }

      const updatedUser: UserAccount = { ...targetUser, restrictedServiceIds: newRestricted };
      setUsersList((prev) =>
        prev.map((u) => (isSameUserIdentity(u, targetUser) ? updatedUser : u))
      );
      if (selectedRestrictionUser && isSameUserIdentity(selectedRestrictionUser, targetUser)) {
        setSelectedRestrictionUser(updatedUser);
      }

      if (onUpdateUserRestrictions) {
        onUpdateUserRestrictions(targetUser.uid, newRestricted);
      }

      if (onShowNotification) {
        onShowNotification(
          'success',
          restrict ? 'Services Restreints' : 'Restrictions Levées',
          `${serviceIdsToToggle.length} services mis à jour pour ${targetUser.displayName || targetUser.email || targetUser.phoneNumber}.`
        );
      }
    } catch (err: any) {
      console.error('Failed bulk restriction update:', err);
      if (onShowNotification) {
        onShowNotification('error', 'Erreur', `Erreur lors de la mise à jour : ${err.message}`);
      }
    } finally {
      setSavingRestrictions(false);
    }
  };

  // Toggle Sub-Admin (Admin Adjoint) role - Restricted strictly to Principal Admin (isSuperAdmin)
  const handleToggleSubAdmin = async (targetUser: UserAccount) => {
    if (!isSuperAdmin) {
      if (onShowNotification) {
        onShowNotification('error', 'Accès Refusé', 'Seul l’Admin Principal peut nommer ou retirer un Admin Adjoint.');
      }
      return;
    }
    if (isSuperAdminIdentity(targetUser)) {
      return;
    }

    const isCurrentlySubAdmin = targetUser.role === 'sub_admin';
    const nextRole: 'user' | 'sub_admin' = isCurrentlySubAdmin ? 'user' : 'sub_admin';
    const now = new Date().toISOString();
    setTogglingSubAdminUid(targetUser.uid);

    try {
      await syncSubAdminRoleEverywhere(
        targetUser,
        nextRole,
        currentUser.email || 'Admin Principal'
      );

      setUsersList((prev) =>
        prev.map((u) =>
          isSameUserIdentity(u, targetUser)
            ? {
                ...u,
                role: nextRole,
                subAdminGrantedBy: nextRole === 'sub_admin' ? (currentUser.email || 'Admin Principal') : null,
                subAdminGrantedAt: nextRole === 'sub_admin' ? now : null,
              }
            : u
        )
      );

      if (nextRole === 'sub_admin') {
        confetti({
          particleCount: 60,
          spread: 70,
          origin: { y: 0.65 },
        });
        if (onShowNotification) {
          onShowNotification(
            'success',
            'Admin Adjoint Nommé 🛡️',
            `${targetUser.displayName || targetUser.email || targetUser.phoneNumber} peut désormais valider les paiements et le statut VIP.`
          );
        }
      } else {
        if (onShowNotification) {
          onShowNotification(
            'info',
            'Admin Adjoint Retiré',
            `Les droits d'Admin Adjoint de ${targetUser.displayName || targetUser.email || targetUser.phoneNumber} ont été révoqués.`
          );
        }
      }
    } catch (err) {
      console.error('Failed to toggle sub_admin role:', err);
      if (onShowNotification) {
        onShowNotification('error', 'Erreur', 'Impossible de modifier le rôle Admin Adjoint de cet utilisateur.');
      }
    } finally {
      setTogglingSubAdminUid(null);
    }
  };

  // Add or promote a user to Sub-Admin by Email or Phone Number directly
  const handleAddSubAdminByContact = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSuperAdmin) return;
    const rawContact = newSubAdminContact.trim();
    if (!rawContact) return;

    setAddingSubAdmin(true);
    const now = new Date().toISOString();

    try {
      const isEmailInput = rawContact.includes('@');
      const phoneInfo = !isEmailInput ? getPhoneVariants(rawContact) : null;
      const canonicalPhone = phoneInfo?.formattedPlus || (!isEmailInput ? rawContact : undefined);

      // 1. Check if user already exists in usersList (matches by email, UID, or 9-digit phone core)
      const matchedUser = usersList.find((u) =>
        isSameUserIdentity(u, {
          uid: rawContact,
          email: isEmailInput ? rawContact.toLowerCase() : null,
          phoneNumber: canonicalPhone || null,
          corePhone: phoneInfo?.core9 || null,
        })
      );

      if (matchedUser) {
        const updatedUser: UserAccount = {
          ...matchedUser,
          displayName: newSubAdminName.trim() || matchedUser.displayName,
        };
        await syncSubAdminRoleEverywhere(
          updatedUser,
          'sub_admin',
          currentUser.email || 'Admin Principal'
        );
        setUsersList((prev) =>
          prev.map((u) =>
            isSameUserIdentity(u, updatedUser)
              ? {
                  ...u,
                  displayName: updatedUser.displayName,
                  role: 'sub_admin',
                  subAdminGrantedBy: currentUser.email || 'Admin Principal',
                  subAdminGrantedAt: now,
                }
              : u
          )
        );
        confetti({ particleCount: 60, spread: 70, origin: { y: 0.65 } });
        if (onShowNotification) {
          onShowNotification(
            'success',
            'Admin Adjoint Activé 🛡️',
            `${updatedUser.displayName || rawContact} dispose désormais des droits d’Admin Adjoint (Paiements & VIP).`
          );
        }
        setNewSubAdminContact('');
        setNewSubAdminName('');
        setAddingSubAdmin(false);
        return;
      }

      // 2. If not in local state yet, check or provision in Firestore & Backend
      let targetUid = isEmailInput
        ? `user_${rawContact.toLowerCase().replace(/[^a-z0-9]/g, '_')}`
        : `phone_${phoneInfo?.internationalDigits || rawContact.replace(/\D/g, '')}`;

      if (isEmailInput) {
        const qSnap = await getDocs(
          query(collection(db, 'users'), where('email', '==', rawContact.toLowerCase()))
        ).catch(() => null);
        if (qSnap && !qSnap.empty) {
          targetUid = qSnap.docs[0].id;
        }
      } else if (phoneInfo) {
        for (const variant of phoneInfo.allDigitVariants) {
          const phoneSnap = await getDoc(doc(db, 'phone_accounts', variant)).catch(() => null);
          if (phoneSnap && phoneSnap.exists()) {
            targetUid = phoneSnap.data().uid || `phone_${phoneInfo.internationalDigits}`;
            break;
          }
        }
      }

      const displayLabel =
        newSubAdminName.trim() ||
        (isEmailInput ? rawContact.split('@')[0] : `Admin Adjoint ${canonicalPhone}`);

      const newSubAdminUser: UserAccount = {
        uid: targetUid,
        email: isEmailInput ? rawContact.toLowerCase() : null,
        phoneNumber: canonicalPhone,
        displayName: displayLabel,
        role: 'sub_admin',
        walletBalanceUSD: 0,
        createdAt: now,
        subAdminGrantedBy: currentUser.email || 'Admin Principal',
        subAdminGrantedAt: now,
      };

      await syncSubAdminRoleEverywhere(
        newSubAdminUser,
        'sub_admin',
        currentUser.email || 'Admin Principal'
      );

      setUsersList((prev) => [
        newSubAdminUser,
        ...prev.filter((u) => !isSameUserIdentity(u, newSubAdminUser)),
      ]);
      confetti({ particleCount: 60, spread: 70, origin: { y: 0.65 } });
      if (onShowNotification) {
        onShowNotification(
          'success',
          'Admin Adjoint Ajouté 🛡️',
          `${displayLabel} (${canonicalPhone || rawContact}) a été configuré comme Admin Adjoint pour valider les paiements et VIP.`
        );
      }
      setNewSubAdminContact('');
      setNewSubAdminName('');
    } catch (err) {
      console.error('Error adding sub_admin:', err);
      if (onShowNotification) {
        onShowNotification('error', 'Erreur', 'Impossible d’ajouter cet Admin Adjoint.');
      }
    } finally {
      setAddingSubAdmin(false);
    }
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    await Promise.all([
      fetchServerTransactions(),
      fetchServerTickets(),
      fetchUsersList(),
      fetchAmarboostStatus(),
      fetchServerStats(),
    ]);
    setTimeout(() => setRefreshing(false), 400);
  };

  const fetchServerStats = async () => {
    try {
      const res = await authFetch('/api/admin/stats');
      if (res.ok) {
        const data = await res.json();
        if (data?.success && data.stats) {
          setServerStats(data.stats);
        }
      }
    } catch (err) {
      console.warn('Failed to load server admin stats:', err);
    }
  };

  const fetchAmarboostStatus = async () => {
    try {
      const res = await authFetch('/api/amarboost/status');
      if (res.ok) {
        const data = await res.json();
        if (data.success && data.status) {
          setAmarboostInfo(data.status);
          if (data.status.apiKey) setAmarboostKeyInput(data.status.apiKey);
          if (data.status.apiUrl) setAmarboostUrlInput(data.status.apiUrl);
        }
      }
    } catch (err) {
      console.warn('Failed to load AmarBoost status in admin:', err);
    }
  };

  const fetchEnumoStatus = async () => {
    try {
      const res = await authFetch('/api/admin/telecom/status');
      if (res.ok) {
        const data = await res.json();
        if (data.success) {
          setEnumoInfo(data);
          if (data.config?.apiUrl) setEnumoUrlInput(data.config.apiUrl);
          if (data.config?.apiKeyMasked) setEnumoKeyInput(data.config.apiKeyMasked);
          if (data.config?.markupMultiplier) setEnumoMarkupInput(String(data.config.markupMultiplier));
        }
      }
    } catch {
      // ignore
    }
  };

  const handleSaveEnumoSettings = async () => {
    setSavingEnumo(true);
    setEnumoFeedback(null);
    try {
      const res = await authFetch('/api/admin/telecom/settings', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          apiUrl: enumoUrlInput.trim(),
          apiKey: enumoKeyInput.includes('••••') ? undefined : enumoKeyInput.trim(),
          markupMultiplier: Number(enumoMarkupInput) || 2.0,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Échec sauvegarde Enumo');
      }
      setEnumoInfo(data);
      if (data.config?.apiKeyMasked) setEnumoKeyInput(data.config.apiKeyMasked);
      setEnumoFeedback({ success: true, message: 'Paramètres Enumo enregistrés.' });
      fetchServerStats();
    } catch (e: any) {
      setEnumoFeedback({ success: false, message: e?.message || 'Erreur sauvegarde Enumo' });
    } finally {
      setSavingEnumo(false);
    }
  };

  const handleTestEnumoWebhook = async () => {
    setTestingEnumoWebhook(true);
    setEnumoFeedback(null);
    try {
      const res = await authFetch('/api/admin/telecom/webhook-test', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Échec test webhook Enumo');
      }
      setEnumoFeedback({ success: true, message: 'Webhook de test envoyé par Enumo.' });
    } catch (e: any) {
      setEnumoFeedback({ success: false, message: e?.message || 'Aucun webhook configuré sur Enumo.' });
    } finally {
      setTestingEnumoWebhook(false);
    }
  };

  const handleTestAmarboost = async () => {
    setTestingAmarboost(true);
    setAmarboostTestResult(null);
    try {
      const res = await authFetch('/api/admin/amarboost/test', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          apiKey: amarboostKeyInput.trim(),
          apiUrl: amarboostUrlInput.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success && data.connected) {
        setAmarboostTestResult({
          success: true,
          message: data.message || `Connexion réussie ! Solde: $${data.balance} ${data.currency}`,
        });
        if (onShowNotification) {
          onShowNotification('success', 'Test Réussi', `Connexion à la passerelle établie. Solde: $${data.balance} ${data.currency}`);
        }
      } else {
        setAmarboostTestResult({
          success: false,
          message: data.error || 'Erreur lors du test de connexion.',
        });
        if (onShowNotification) {
          onShowNotification('error', 'Échec du Test', data.error || 'Clé API ou URL rejetée par la passerelle.');
        }
      }
    } catch (err: any) {
      setAmarboostTestResult({
        success: false,
        message: err.message || 'Erreur réseau lors du test.',
      });
      if (onShowNotification) {
        onShowNotification('error', 'Erreur Réseau', 'Impossible de contacter le serveur de test.');
      }
    } finally {
      setTestingAmarboost(false);
    }
  };

  const handleSaveAmarboostSettings = async () => {
    if (!amarboostKeyInput.trim()) {
      if (onShowNotification) {
        onShowNotification('error', 'Champ Requis', 'Veuillez saisir une clé API passerelle valide.');
      }
      return;
    }
    setSavingAmarboost(true);
    try {
      const res = await authFetch('/api/admin/amarboost/settings', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          apiKey: amarboostKeyInput.trim(),
          apiUrl: amarboostUrlInput.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        setAmarboostInfo(data.status);
        if (onShowNotification) {
          onShowNotification('success', 'Configuration Sauvegardée', 'Les accès à la passerelle ont été mis à jour et synchronisés.');
        }
      } else {
        if (onShowNotification) {
          onShowNotification('error', 'Erreur de Sauvegarde', data.error || 'Impossible d’enregistrer la configuration.');
        }
      }
    } catch (err: any) {
      if (onShowNotification) {
        onShowNotification('error', 'Erreur Réseau', err.message || 'Erreur lors de la sauvegarde.');
      }
    } finally {
      setSavingAmarboost(false);
    }
  };

  const handleManualCatalogSync = async () => {
    setSyncingCatalog(true);
    try {
      const res = await authFetch('/api/amarboost/sync-services', {
        method: 'POST',
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        if (onShowNotification) {
          onShowNotification('success', 'Catalogue Synchronisé', `${data.count} services importés avec succès depuis la passerelle.`);
        }
        fetchAmarboostStatus();
      } else {
        if (onShowNotification) {
          onShowNotification('error', 'Erreur Synchronisation', data.message || 'Échec de synchronisation du catalogue.');
        }
      }
    } catch (err: any) {
      if (onShowNotification) {
        onShowNotification('error', 'Erreur Réseau', err.message || 'Erreur réseau.');
      }
    } finally {
      setSyncingCatalog(false);
    }
  };

  // Human validation handler with guaranteed instant credit across Firestore and Server
  const handleConfirmValidation = async () => {
    if (!actionTxn) return;
    setProcessingAction(true);

    const parsedCustom = customCreditUSD ? parseFloat(customCreditUSD) : NaN;
    const targetAmountUSD = !isNaN(parsedCustom) && parsedCustom > 0 ? parsedCustom : Math.abs(actionTxn.amountUSD);

    if (isNaN(targetAmountUSD) || targetAmountUSD <= 0) {
      showAdminToast('error', 'Veuillez indiquer un montant valide supérieur à 0 USD.');
      setProcessingAction(false);
      return;
    }

    const effectiveEmail = (targetCreditEmail || actionTxn.userEmail || '').trim();

    try {
      // 1. Resolve target user ID (from txn.userId, actionTxn.phoneNumber, targetCreditEmail, usersList, or Firestore queries)
      let targetUserId = actionTxn.userId;
      const cleanPhoneDigits = (actionTxn.phoneNumber || '').replace(/\D/g, '');

      // 1a. If targetUserId is missing or unverified, try matching in usersList by ID, email, or phone
      if (!targetUserId && effectiveEmail) {
        const matchedUser = usersList.find(
          (u) => u.email?.toLowerCase() === effectiveEmail.toLowerCase()
        );
        if (matchedUser) {
          targetUserId = matchedUser.uid;
        } else {
          try {
            const qUser = query(
              collection(db, 'users'),
              where('email', '==', effectiveEmail.toLowerCase())
            );
            const snapUser = await getDocs(qUser);
            if (!snapUser.empty) {
              targetUserId = snapUser.docs[0].id;
            }
          } catch (e) {
            console.warn('Could not query user by email:', e);
          }
        }
      }

      // 1b. Fallback matching by phone number
      if (!targetUserId && cleanPhoneDigits) {
        // Check usersList by phone
        const matchedPhone = usersList.find(
          (u) => u.phoneNumber && u.phoneNumber.replace(/\D/g, '') === cleanPhoneDigits
        );
        if (matchedPhone) {
          targetUserId = matchedPhone.uid;
        } else {
          // Direct check on phone_accounts collection
          try {
            const phoneDocSnap = await getDoc(doc(db, 'phone_accounts', cleanPhoneDigits));
            if (phoneDocSnap.exists()) {
              const pData = phoneDocSnap.data();
              targetUserId = pData.uid || `phone_${cleanPhoneDigits}`;
            } else {
              // Direct check on users/phone_<digits>
              const userPhoneDocSnap = await getDoc(doc(db, 'users', `phone_${cleanPhoneDigits}`));
              if (userPhoneDocSnap.exists()) {
                targetUserId = userPhoneDocSnap.id;
              }
            }
          } catch (phoneQueryErr) {
            console.warn('Could not query phone accounts by phone:', phoneQueryErr);
          }
        }
      }

      // 1c. If user signed up with phone, canonical uid format is `phone_<cleanDigits>`
      if (!targetUserId && cleanPhoneDigits) {
        targetUserId = `phone_${cleanPhoneDigits}`;
      }

      // If user doc does not exist yet in Firestore, pre-provision it so funds are immediately persistent
      if (!targetUserId && effectiveEmail) {
        try {
          const newDocRef = doc(collection(db, 'users'));
          targetUserId = newDocRef.id;
          await setDoc(newDocRef, {
            email: effectiveEmail,
            phoneNumber: actionTxn.phoneNumber || '',
            displayName: actionTxn.senderFullName || 'Client ThiBoost',
            role: isSuperAdminIdentity({ uid: targetUserId, phoneNumber: actionTxn.phoneNumber }) ? 'admin' : 'user',
            walletBalanceUSD: targetAmountUSD,
            lastCreditedAt: new Date().toISOString(),
            createdAt: new Date().toISOString(),
            referralCode: `TB-${targetUserId.slice(0, 6).toUpperCase()}`,
            referralEarningsUSD: 0,
            referralsCount: 0,
          });
        } catch (provisionErr) {
          console.warn('Pre-provisioning user document notice:', provisionErr);
        }
      }

      // 2. Direct atomic credit in Firestore (guaranteed instant credit across users & phone_accounts)
      if (targetUserId) {
        const userRef = doc(db, 'users', targetUserId);
        try {
          await setDoc(
            userRef,
            {
              walletBalanceUSD: increment(targetAmountUSD),
              lastCreditedAt: new Date().toISOString(),
            },
            { merge: true }
          );
        } catch (errCredit) {
          console.warn('Direct setDoc increment notice, fallback to updateDoc:', errCredit);
          await updateDoc(userRef, {
            walletBalanceUSD: increment(targetAmountUSD),
            lastCreditedAt: new Date().toISOString(),
          }).catch((e) => console.error('Failed to credit user:', e));
        }

        // Also credit phone_accounts collection across ALL digit variants (and linked phone_ UID docs)
        const phoneVariants = getPhoneVariants(
          actionTxn.phoneNumber || (targetUserId && targetUserId.startsWith('phone_') ? targetUserId : '')
        );
        if (phoneVariants.allDigitVariants && phoneVariants.allDigitVariants.length > 0) {
          for (const variant of phoneVariants.allDigitVariants) {
            try {
              const phoneDocRef = doc(db, 'phone_accounts', variant);
              await setDoc(
                phoneDocRef,
                {
                  walletBalanceUSD: increment(targetAmountUSD),
                  lastCreditedAt: new Date().toISOString(),
                },
                { merge: true }
              );
            } catch (phoneAccErr) {
              console.warn('phone_accounts balance sync notice:', phoneAccErr);
            }

            // If user logged in via phone, also ensure all users/phone_${variant} docs exist/sync
            if (targetUserId.startsWith('phone_')) {
              const altPhoneUid = `phone_${variant}`;
              if (altPhoneUid !== targetUserId) {
                try {
                  await setDoc(
                    doc(db, 'users', altPhoneUid),
                    {
                      walletBalanceUSD: increment(targetAmountUSD),
                      lastCreditedAt: new Date().toISOString(),
                    },
                    { merge: true }
                  );
                } catch (e) {}
              }
            }
          }
        }
      }

      // 3. Delete transaction from central Firestore database: as requested, once validated or rejected,
      // it must no longer appear in the central database, but will remain stored locally for the user
      const correlatedIds = getCorrelatedTransactionIds(actionTxn, transactions);
      for (const corrId of correlatedIds) {
        try {
          await deleteDoc(doc(db, 'transactions', corrId));
        } catch (errTxn) {
          console.warn('Transaction deleteDoc notice for id', corrId, errTxn);
        }
      }
      if (actionTxn.id) {
        await deleteDoc(doc(db, 'transactions', actionTxn.id)).catch(() => {});
      }
      if (actionTxn.depositId && actionTxn.depositId !== actionTxn.id) {
        await deleteDoc(doc(db, 'transactions', actionTxn.depositId)).catch(() => {});
      }

      // Deep clean any other documents matching depositId or id in Firestore transactions
      try {
        const qMatches = await getDocs(
          query(collection(db, 'transactions'), where('depositId', '==', actionTxn.id))
        );
        for (const d of qMatches.docs) {
          await deleteDoc(d.ref).catch(() => {});
        }
        if (actionTxn.depositId) {
          const qDepMatches = await getDocs(
            query(collection(db, 'transactions'), where('depositId', '==', actionTxn.depositId))
          );
          for (const d of qDepMatches.docs) {
            await deleteDoc(d.ref).catch(() => {});
          }
        }
      } catch (cleanQErr) {
        console.warn('Firestore deep cleanup notice:', cleanQErr);
      }

      // 4. Referral commission: reward 10% to sponsor if user was referred
      if (targetUserId) {
        try {
          const userSnap = await getDocs(query(collection(db, 'users'), where('__name__', '==', targetUserId)));
          if (!userSnap.empty) {
            const uData = userSnap.docs[0].data();
            if (uData.referredBy) {
              const sponsorSnap = await getDocs(
                query(collection(db, 'users'), where('referralCode', '==', uData.referredBy.trim().toUpperCase()))
              );
              if (!sponsorSnap.empty) {
                const sponsorDoc = sponsorSnap.docs[0];
                const referralBonusUSD = Number((targetAmountUSD * 0.10).toFixed(2));
                if (referralBonusUSD > 0) {
                  await setDoc(
                    doc(db, 'users', sponsorDoc.id),
                    {
                      referralEarningsUSD: increment(referralBonusUSD),
                      referralWithdrawableUSD: increment(referralBonusUSD),
                      referralHistory: arrayUnion({
                        id: `REF-BONUS-${Date.now()}`,
                        referredUserId: targetUserId,
                        referredUserName: uData.displayName || uData.email || 'Filleul',
                        depositAmountUSD: targetAmountUSD,
                        bonusEarnedUSD: referralBonusUSD,
                        date: new Date().toISOString(),
                      }),
                    },
                    { merge: true }
                  );
                }
              }
            }
          }
        } catch (sponsorErr) {
          console.warn('Sponsor bonus notice:', sponsorErr);
        }
      }

      // 5. Backend Server API synchronization (updates all correlated IDs and dispatches email)
      try {
        const googleToken = await getAccessToken().catch(() => null);
        const valRes = await authFetch('/api/admin/validate-transaction', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(googleToken ? { 'x-google-access-token': googleToken } : {}),
          },
          body: JSON.stringify({
            transactionId: actionTxn.id,
            depositId: actionTxn.depositId,
            correlatedIds,
            userId: targetUserId || undefined,
            userEmail: effectiveEmail || actionTxn.userEmail,
            phoneNumber: actionTxn.phoneNumber,
            amountUSD: targetAmountUSD,
            note: adminNote,
            googleAccessToken: googleToken || undefined,
          }),
        });
        if (!valRes.ok) {
          const valErr = await valRes.json().catch(() => ({}));
          showAdminToast('error', valErr?.error || `Avertissement serveur (${valRes.status}) lors de la validation.`);
        }

        // Also trigger direct receipt dispatch if email is available and toggle is on
        const receiptEmail = effectiveEmail || actionTxn.userEmail;
        if (sendConfirmationEmail && receiptEmail && receiptEmail.includes('@')) {
          dispatchPaymentReceipt({
            toEmail: receiptEmail,
            recipientName: actionTxn.senderFullName || 'Client ThiBoost',
            amountUSD: targetAmountUSD,
            paymentMethod: actionTxn.method,
            transactionId: actionTxn.id,
            invoiceNumber: actionTxn.invoiceNumber,
            status: 'Completed',
          }).catch((emailErr) => console.warn('Payment receipt email dispatch notice:', emailErr));
        }
      } catch (serverErr: any) {
        console.warn('Backend validate notice:', serverErr);
        showAdminToast('error', serverErr?.message || 'Erreur de synchronisation serveur lors de la validation.');
      }

      // 6. Remove validated transaction from admin list so it no longer appears in the database / admin views
      setTransactions((prev) =>
        prev.filter(
          (t) =>
            !areTransactionsCorrelated(t, actionTxn) &&
            t.id !== actionTxn.id &&
            (t as any).depositId !== actionTxn.depositId &&
            !correlatedIds.includes(t.id) &&
            !correlatedIds.includes((t as any).depositId)
        )
      );

      if (targetUserId) {
        setUsersList((prev) => {
          const exists = prev.some((u) => u.uid === targetUserId);
          if (exists) {
            return prev.map((u) =>
              u.uid === targetUserId
                ? { ...u, walletBalanceUSD: Number(((u.walletBalanceUSD || 0) + targetAmountUSD).toFixed(2)) }
                : u
            );
          } else {
            return [
              {
                uid: targetUserId!,
                email: effectiveEmail,
                displayName: actionTxn.senderFullName || 'Client ThiBoost',
                role: 'user',
                walletBalanceUSD: targetAmountUSD,
                createdAt: new Date().toISOString(),
              },
              ...prev,
            ];
          }
        });
      }

      // 7. Instant zero-latency callback if this affects current session
      if (targetUserId && onUserCredited) {
        onUserCredited(targetUserId, targetAmountUSD);
      }

      confetti({
        particleCount: 120,
        spread: 80,
        origin: { y: 0.6 },
      });

      if (onShowNotification) {
        onShowNotification(
          'deposit_success',
          'Recharge Validée et Créditée ! 💰',
          `$${targetAmountUSD.toFixed(2)} USD ont été crédités instantanément sur le compte ${effectiveEmail || actionTxn.userEmail || targetUserId}.`
        );
      }

      setActionTxn(null);
      setActionType(null);
      setAdminNote('');
      setCustomCreditUSD('');
      setTargetCreditEmail('');
    } catch (e: any) {
      showAdminToast('error', `Erreur de validation : ${e.message}`);
    } finally {
      setProcessingAction(false);
    }
  };

  // Direct user balance crediting handler (manual admin top-up)
  const handleDirectCreditUser = async () => {
    if (!creditModalUser) return;
    const amount = parseFloat(creditModalAmount);
    if (isNaN(amount) || amount <= 0) {
      showAdminToast('error', 'Veuillez saisir un montant valide supérieur à 0.');
      return;
    }

    setCreditingUser(true);
    let anySuccess = false;

    try {
      // 1. Backend Server API call (updates memory store & wallet balances for orders/API)
      try {
        const googleToken = await getAccessToken().catch(() => null);
        const resp = await authFetch('/api/admin/credit-user', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(googleToken ? { 'x-google-access-token': googleToken } : {}),
          },
          body: JSON.stringify({
            userId: creditModalUser.uid,
            userEmail: creditModalUser.email,
            phoneNumber: creditModalUser.phoneNumber,
            amountUSD: amount,
            note: creditModalNote || 'Crédit direct administrateur',
          }),
        });
        if (resp.ok) {
          anySuccess = true;
        } else {
          const errData = await resp.json().catch(() => ({}));
          console.warn('Backend direct credit response not ok:', resp.status, errData);
        }
      } catch (serverErr) {
        console.warn('Backend direct credit notice:', serverErr);
      }

      // 2. Persist balance in Firestore user document
      if (creditModalUser.uid) {
        try {
          const userRef = doc(db, 'users', creditModalUser.uid);
          await setDoc(
            userRef,
            {
              walletBalanceUSD: increment(amount),
              lastCreditedAt: new Date().toISOString(),
              email: creditModalUser.email || '',
              phoneNumber: creditModalUser.phoneNumber || '',
            },
            { merge: true }
          );
          anySuccess = true;
        } catch (fsErr) {
          console.warn('Firestore direct user credit notice:', fsErr);
        }
      }

      // 3. Persist balance across all phone_accounts variants if applicable
      const phoneInfo = getPhoneVariants(
        creditModalUser.phoneNumber || (creditModalUser.uid.startsWith('phone_') ? creditModalUser.uid : '')
      );
      if (phoneInfo.allDigitVariants && phoneInfo.allDigitVariants.length > 0) {
        for (const variant of phoneInfo.allDigitVariants) {
          try {
            await setDoc(
              doc(db, 'phone_accounts', variant),
              {
                walletBalanceUSD: increment(amount),
                lastCreditedAt: new Date().toISOString(),
              },
              { merge: true }
            );
            await setDoc(
              doc(db, 'users', `phone_${variant}`),
              {
                walletBalanceUSD: increment(amount),
                lastCreditedAt: new Date().toISOString(),
              },
              { merge: true }
            ).catch(() => {});
            anySuccess = true;
          } catch (phoneAccErr) {
            console.warn('phone_accounts direct credit notice:', phoneAccErr);
          }
        }
      }

      // 4. Save completed transaction locally for the user (no pollution of central database)
      const txnId = `TXN-ADM-${Date.now().toString(36).toUpperCase()}`;
      const localCompletedTxn: WalletTransaction = {
        id: txnId,
        amountUSD: amount,
        method: 'Recharge Portefeuille ThiBoost',
        status: 'Completed',
        date: new Date().toISOString(),
        type: 'Bonus',
        invoiceNumber: `INV-ADM-${Date.now().toString(36).toUpperCase()}`,
        userId: creditModalUser.uid,
        userEmail: creditModalUser.email,
        phoneNumber: creditModalUser.phoneNumber,
        notes: creditModalNote || 'Recharge créditée avec succès sur votre compte',
        validatedAt: new Date().toISOString(),
        validatedBy: currentUser.email || currentUser.phoneNumber || 'ThiBoost Trésorerie',
      };

      try {
        const existingTxns = getUserLocalTransactions(creditModalUser.uid);
        saveUserLocalTransactions(creditModalUser.uid, [localCompletedTxn, ...existingTxns]);
      } catch (locErr) {
        console.warn('Local transactions save notice:', locErr);
      }

      // 5. Update local state in table
      setUsersList((prev) =>
        prev.map((u) =>
          isSameUserIdentity(u, creditModalUser) || u.uid === creditModalUser.uid
            ? { ...u, walletBalanceUSD: Number(((u.walletBalanceUSD || 0) + amount).toFixed(2)) }
            : u
        )
      );

      // 6. Zero-latency callback
      if (onUserCredited) {
        onUserCredited(creditModalUser.uid, amount);
      }

      confetti({ particleCount: 100, spread: 70, origin: { y: 0.6 } });

      if (onShowNotification) {
        onShowNotification(
          'deposit_success',
          'Compte Crédité Instantanément ! 💰',
          `$${amount.toFixed(2)} USD ont été ajoutés avec succès au solde de ${creditModalUser.displayName || creditModalUser.email || creditModalUser.phoneNumber || 'l’utilisateur'}.`
        );
      }

      setCreditModalUser(null);
      setCreditModalAmount('10');
      setCreditModalNote('Crédit direct administrateur');
    } catch (err: any) {
      if (!anySuccess) {
        showAdminToast('error', `Erreur lors du crédit : ${err.message || "Échec de l'opération"}`);
      }
    } finally {
      setCreditingUser(false);
    }
  };

  // Admin delete/reset user balance to 0.00 USD
  const handleDeleteUserBalance = (targetUser: UserAccount) => {
    const currentBalance = targetUser.walletBalanceUSD || 0;
    const userLabel = targetUser.displayName || targetUser.email || targetUser.phoneNumber || 'cet utilisateur';

    setConfirmPromptValue('');
    setConfirmDialog({
      title: 'Réinitialiser le solde',
      message:
        `Confirmez-vous la suppression du solde de ${userLabel} ?\n` +
        `Solde actuel : $${currentBalance.toFixed(2)} USD (${Math.round(currentBalance * 600).toLocaleString()} FCFA). Cette action remettra le solde à 0.00 USD.`,
      confirmLabel: 'Remettre à 0.00 USD',
      danger: true,
      onConfirm: async () => {
        setDeletingBalanceUid(targetUser.uid);
    try {
      // 1. Reset Firestore user document to 0
      try {
        const userRef = doc(db, 'users', targetUser.uid);
        await setDoc(
          userRef,
          {
            walletBalanceUSD: 0,
            lastBalanceResetAt: new Date().toISOString(),
            lastBalanceResetBy: currentUser.email || currentUser.phoneNumber || 'Admin',
          },
          { merge: true }
        );
      } catch (fsErr) {
        console.warn('Firestore reset user balance notice:', fsErr);
      }

      // 2. Also reset in phone_accounts if phone account or variants exist
      const phoneInfo = getPhoneVariants(
        targetUser.phoneNumber || (targetUser.uid.startsWith('phone_') ? targetUser.uid : '')
      );
      for (const variant of phoneInfo.allDigitVariants) {
        try {
          await setDoc(
            doc(db, 'phone_accounts', variant),
            {
              walletBalanceUSD: 0,
              lastBalanceResetAt: new Date().toISOString(),
              lastBalanceResetBy: currentUser.email || currentUser.phoneNumber || 'Admin',
            },
            { merge: true }
          );
          await setDoc(
            doc(db, 'users', `phone_${variant}`),
            {
              walletBalanceUSD: 0,
              lastBalanceResetAt: new Date().toISOString(),
              lastBalanceResetBy: currentUser.email || currentUser.phoneNumber || 'Admin',
            },
            { merge: true }
          ).catch(() => {});
        } catch (phoneErr) {
          console.warn('phone_accounts balance reset notice:', phoneErr);
        }
      }

      // 3. Record adjustment transaction locally for the user (no pollution of central database)
      const txnId = `TXN-RESET-${Date.now().toString(36).toUpperCase()}`;
      const resetTxn: WalletTransaction = {
        id: txnId,
        amountUSD: 0,
        method: 'Ajustement Portefeuille',
        status: 'Completed',
        date: new Date().toISOString(),
        type: 'Refund',
        invoiceNumber: `INV-RST-${Date.now().toString(36).toUpperCase()}`,
        userId: targetUser.uid,
        userEmail: targetUser.email || '',
        phoneNumber: targetUser.phoneNumber,
        notes: `Ajustement de solde portefeuille (0.00 USD - Ancien solde: $${currentBalance.toFixed(2)})`,
        validatedAt: new Date().toISOString(),
        validatedBy: 'ThiBoost Trésorerie',
      };

      try {
        const existingTxns = getUserLocalTransactions(targetUser.uid);
        saveUserLocalTransactions(targetUser.uid, [resetTxn, ...existingTxns]);
      } catch (locErr) {
        console.warn('Local transactions reset notice:', locErr);
      }

      // 4. Server backend sync
      try {
        const resetRes = await authFetch('/api/admin/reset-user-balance', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            userId: targetUser.uid,
            userEmail: targetUser.email,
            phoneNumber: targetUser.phoneNumber,
            reason: `Solde supprimé par ${currentUser.email || 'Admin'}`,
          }),
        });
        if (!resetRes.ok) {
          const errData = await resetRes.json().catch(() => ({}));
          showAdminToast('error', errData?.error || `Avertissement serveur (${resetRes.status}) lors de la réinitialisation.`);
        }
      } catch (serverErr) {
        console.warn('Backend balance reset notice:', serverErr);
      }

      // 5. Update local state
      setUsersList((prev) =>
        prev.map((u) =>
          isSameUserIdentity(u, targetUser)
            ? { ...u, walletBalanceUSD: 0 }
            : u
        )
      );

      if (creditModalUser && isSameUserIdentity(creditModalUser, targetUser)) {
        setCreditModalUser(null);
      }

      // 6. Zero-latency callback if this affects current session
      if (onUserCredited) {
        onUserCredited(targetUser.uid, -currentBalance);
      }

      if (onShowNotification) {
        onShowNotification(
          'info',
          'Solde Supprimé avec Succès 🗑️',
          `Le solde de ${userLabel} a été réinitialisé à 0.00 USD.`
        );
      }
    } catch (err: any) {
      console.error('Failed to reset user balance:', err);
      showAdminToast('error', `Erreur lors de la suppression du solde : ${err.message}`);
    } finally {
      setDeletingBalanceUid(null);
    }
      },
    });
  };

  // Admin create user function (rejects ANY duplicate phone across all format variants)
  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!createUserName.trim() || !createUserContact.trim()) {
      showAdminToast('error', 'Veuillez renseigner le nom et le contact (email ou numéro de téléphone).');
      return;
    }
    setCreatingUser(true);
    try {
      const rawContact = createUserContact.trim();
      const isEmailInput = rawContact.includes('@');
      const phoneInfo = !isEmailInput ? getPhoneVariants(rawContact) : null;
      const canonicalPhone = phoneInfo?.formattedPlus || (!isEmailInput ? rawContact : null);
      const cleanDigits = phoneInfo?.cleanDigits || (!isEmailInput ? rawContact.replace(/\D/g, '') : '');
      const cleanEmail = isEmailInput ? rawContact.toLowerCase() : null;
      const initialUSD = Math.max(0, parseFloat(createUserInitialUSD) || 0);
      const now = new Date().toISOString();

      const targetUid = cleanDigits
        ? `phone_${phoneInfo?.internationalDigits || cleanDigits}`
        : cleanEmail
        ? `user_${cleanEmail.replace(/[^a-z0-9]/g, '_')}`
        : `usr_${Date.now()}`;

      // 1. Pre-check duplicate phone in state, Firestore (phone_registry, phone_accounts, users), and server
      if (!isEmailInput && phoneInfo && cleanDigits) {
        const localDup = usersList.find((u) =>
          isSameUserIdentity(u, { uid: targetUid, phoneNumber: canonicalPhone })
        );
        if (localDup) {
          throw new Error('Ce numéro de téléphone est déjà attribué à un utilisateur existant.');
        }

        const dupChecks = await Promise.all(
          phoneInfo.allDigitVariants.slice(0, 6).map(async (variant) => {
            const [pRes, uRes] = await Promise.allSettled([
              getDoc(doc(db, 'phone_accounts', variant)),
              getDoc(doc(db, 'users', `phone_${variant}`)),
            ]);
            if (pRes.status === 'fulfilled' && pRes.value.exists()) return true;
            if (uRes.status === 'fulfilled' && uRes.value.exists()) return true;
            return false;
          })
        );
        if (dupChecks.some(Boolean)) {
          throw new Error('Ce numéro de téléphone possède déjà un compte utilisateur existant.');
        }
      }

      // 2. Create atomically on Server backend first (returns 409 on duplicate phone or 403 on unauthorized role)
      const createRes = await authFetch('/api/admin/users/create', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          uid: targetUid,
          email: cleanEmail,
          phoneNumber: canonicalPhone,
          displayName: createUserName.trim(),
          initialBalanceUSD: initialUSD,
          role: createUserRole,
          isVIP: createUserIsVIP,
        }),
      });
      const createData = await createRes.json().catch(() => ({}));
      if (createRes.status === 409) {
        throw new Error(createData?.error || 'Ce numéro de téléphone est déjà utilisé par un compte existant.');
      }
      if (!createRes.ok || !createData?.success) {
        throw new Error(createData?.error || 'Erreur serveur lors de la création de l’utilisateur.');
      }

      const finalUser: UserAccount = {
        uid: createData.user?.uid || targetUid,
        email: cleanEmail,
        phoneNumber: canonicalPhone || undefined,
        displayName: createUserName.trim(),
        role: createData.user?.role || createUserRole,
        walletBalanceUSD: initialUSD,
        isVIP: createUserIsVIP,
        createdAt: now,
      };

      // 3. Save sanitized profile & phone_registry lock in Firestore (NO password field!)
      await setDoc(
        doc(db, 'users', finalUser.uid),
        {
          ...finalUser,
          createdAt: now,
          createdByAdmin: currentUser.email || 'Admin',
        },
        { merge: true }
      ).catch(() => {});

      if (cleanDigits && phoneInfo) {
        for (const variant of phoneInfo.allDigitVariants) {
          setDoc(
            doc(db, 'phone_accounts', variant),
            {
              uid: finalUser.uid,
              phoneClean: variant,
              phoneNumber: canonicalPhone,
              displayName: createUserName.trim(),
              walletBalanceUSD: initialUSD,
              role: finalUser.role,
              isVIP: createUserIsVIP,
              createdAt: now,
            },
            { merge: true }
          ).catch(() => {});
          setDoc(doc(db, 'phone_registry', variant), {
            registered: true,
            uidRef: finalUser.uid,
            createdAt: now,
          }).catch(() => {});
        }
      }

      // If sub_admin role selected, also register
      if (finalUser.role === 'sub_admin') {
        await syncSubAdminRoleEverywhere(finalUser, 'sub_admin', currentUser.email || 'Admin Principal');
      }

      // 4. Update local state
      setUsersList((prev) => [
        finalUser,
        ...prev.filter((u) => !isSameUserIdentity(u, finalUser)),
      ]);

      confetti({ particleCount: 70, spread: 70, origin: { y: 0.6 } });
      if (onShowNotification) {
        onShowNotification(
          'success',
          'Utilisateur Créé avec Succès ! 👤',
          `${createUserName} (${canonicalPhone || cleanEmail}) a été ajouté avec un solde de $${initialUSD.toFixed(2)} USD.`
        );
      }

      // Reset modal fields
      setCreateUserName('');
      setCreateUserContact('');
      setCreateUserInitialUSD('0');
      setCreateUserIsVIP(false);
      setCreateUserRole('user');
      setIsCreateUserModalOpen(false);
    } catch (err: any) {
      showAdminToast('error', `Erreur lors de la création : ${err.message}`);
    } finally {
      setCreatingUser(false);
    }
  };

  // Admin delete single user function
  const handleDeleteUser = (targetUser: UserAccount) => {
    if (isSuperAdminIdentity(targetUser)) {
      showAdminToast('error', 'Action interdite : Le compte Administrateur Principal (+237 681 356 639) est protégé et ne peut pas être supprimé.');
      return;
    }
    const label = targetUser.displayName || targetUser.email || targetUser.phoneNumber || targetUser.uid;
    setConfirmPromptValue('');
    setConfirmDialog({
      title: 'Supprimer le compte utilisateur',
      message: `Confirmez-vous la suppression DÉFINITIVE du compte de ${label} ? Toutes ses données, accès et soldes seront effacés.`,
      confirmLabel: 'Supprimer définitivement',
      danger: true,
      onConfirm: async () => {
        setDeletingUserUid(targetUser.uid);
        try {
          const phoneInfo = getPhoneVariants(
            targetUser.phoneNumber || (targetUser.uid.startsWith('phone_') ? targetUser.uid : '')
          );
          const candidateUids = new Set<string>([targetUser.uid]);
          usersList.forEach((u) => {
            if (!isSuperAdminIdentity(u) && isSameUserIdentity(u, targetUser)) {
              candidateUids.add(u.uid);
            }
          });
          phoneInfo.allDigitVariants.forEach((variant) => {
            candidateUids.add(`phone_${variant}`);
          });

          // 1. Delete all matching docs from Firestore in parallel (avoids sequential hangs)
          const deleteTasks: Promise<void>[] = [];
          candidateUids.forEach((uid) => {
            deleteTasks.push(deleteDoc(doc(db, 'users', uid)));
          });
          phoneInfo.allDigitVariants.forEach((variant) => {
            deleteTasks.push(deleteDoc(doc(db, 'phone_accounts', variant)));
            deleteTasks.push(deleteDoc(doc(db, 'phone_registry', variant)));
          });

          const [fsResults, serverRes] = await Promise.all([
            Promise.allSettled(deleteTasks),
            authFetch('/api/admin/users/delete', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({
                uid: targetUser.uid,
                candidateUids: Array.from(candidateUids),
                email: targetUser.email,
                phoneNumber: targetUser.phoneNumber,
              }),
            })
              .then(async (r) => ({ ok: r.ok, status: r.status, data: await r.json().catch(() => null) }))
              .catch((err) => ({ ok: false, status: 0, data: { error: err?.message || 'Erreur réseau serveur' } })),
          ]);

          const permissionErrors = fsResults.filter(
            (r): r is PromiseRejectedResult =>
              r.status === 'rejected' &&
              (String(r.reason?.code || '').includes('permission-denied') ||
                String(r.reason?.message || '').toLowerCase().includes('missing or insufficient permissions'))
          );

          const otherFsErrors = fsResults.filter(
            (r): r is PromiseRejectedResult => r.status === 'rejected' && !permissionErrors.includes(r)
          );

          if (!serverRes.ok && permissionErrors.length > 0) {
            showAdminToast(
              'error',
              serverRes.data?.error ||
                'Suppression refusée : reconnectez-vous avec le compte Administrateur Principal (+237 681 356 639) puis réessayez.'
            );
            return;
          }

          if (permissionErrors.length > 0 || serverRes.data?.firestoreDenied) {
            showAdminToast(
              'error',
              'Firestore a refusé la suppression (permissions insuffisantes). Vérifiez la session administrateur principale (+237 681 356 639).'
            );
            return;
          }

          if (!serverRes.ok) {
            showAdminToast(
              'error',
              serverRes.data?.error || `Erreur serveur (${serverRes.status}) lors de la suppression.`
            );
            return;
          }

          if (otherFsErrors.length === deleteTasks.length && deleteTasks.length > 0) {
            showAdminToast(
              'error',
              'Impossible de joindre Firestore pour supprimer ce compte (connexion hors-ligne). Réessayez dans un instant.'
            );
            return;
          }

          // 2. Update local state only after deletion actually succeeded
          setUsersList((prev) => prev.filter((u) => !isSameUserIdentity(u, targetUser)));
          showAdminToast('success', `Le compte de ${label} a été supprimé définitivement.`);
        } catch (err: any) {
          showAdminToast('error', `Erreur lors de la suppression : ${err.message}`);
        } finally {
          setDeletingUserUid(null);
        }
      },
    });
  };

  // Admin mass purge all users function (Strictly preserves 681356639)
  const handleClearAllUsers = () => {
    if (!isSuperAdmin) {
      showAdminToast('error', 'Seul le compte Administrateur Principal (+237 681 356 639) peut exécuter cette action.');
      return;
    }
    setConfirmPromptValue('');
    setConfirmDialog({
      title: 'Vider la base utilisateurs',
      message:
        'Êtes-vous certain de vouloir supprimer tous les comptes clients et de test ? Votre compte Administrateur Principal (+237 681 356 639) sera strictement préservé.',
      confirmLabel: 'Confirmer la purge',
      danger: true,
      onConfirm: async () => {
        setClearingAllUsers(true);
        try {
          const [snapUsers, snapPhones, snapRegistry] = await Promise.all([
            getDocs(collection(db, 'users')).catch(() => null),
            getDocs(collection(db, 'phone_accounts')).catch(() => null),
            getDocs(collection(db, 'phone_registry')).catch(() => null),
          ]);

          const deleteTasks: Promise<void>[] = [];
          if (snapUsers) {
            snapUsers.docs.forEach((d) => {
              const uData = d.data();
              if (!isSuperAdminIdentity({ uid: d.id, phoneNumber: uData.phoneNumber })) {
                deleteTasks.push(deleteDoc(doc(db, 'users', d.id)));
              }
            });
          }
          if (snapPhones) {
            snapPhones.docs.forEach((pd) => {
              const pData = pd.data();
              if (!isSuperAdminIdentity({ uid: `phone_${pd.id}`, phoneNumber: pData.phoneNumber || pd.id })) {
                deleteTasks.push(deleteDoc(doc(db, 'phone_accounts', pd.id)));
              }
            });
          }
          if (snapRegistry) {
            snapRegistry.docs.forEach((rd) => {
              deleteTasks.push(deleteDoc(doc(db, 'phone_registry', rd.id)));
            });
          }

          const [fsResults, serverRes] = await Promise.all([
            Promise.allSettled(deleteTasks),
            authFetch('/api/admin/users/clear-all', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
              },
            })
              .then(async (r) => ({ ok: r.ok, status: r.status, data: await r.json().catch(() => null) }))
              .catch((err) => ({ ok: false, status: 0, data: { error: err?.message || 'Erreur réseau serveur' } })),
          ]);

          const hasPermError = fsResults.some(
            (r) =>
              r.status === 'rejected' &&
              (String(r.reason?.code || '').includes('permission-denied') ||
                String(r.reason?.message || '').toLowerCase().includes('missing or insufficient permissions'))
          );

          if (!serverRes.ok) {
            showAdminToast('error', serverRes.data?.error || 'Erreur lors de la purge serveur.');
            return;
          }

          if (hasPermError) {
            showAdminToast(
              'error',
              'Purge partielle : Firestore a refusé la suppression. Vérifiez la session Administrateur Principal (+237 681 356 639).'
            );
            return;
          }

          setUsersList((prev) =>
            prev.filter((u) => isSuperAdminIdentity(u))
          );

          showAdminToast('success', 'Tous les comptes utilisateurs ont été purgés avec succès. Votre compte principal est sécurisé.');
        } catch (err: any) {
          showAdminToast('error', `Erreur lors de la purge : ${err.message}`);
        } finally {
          setClearingAllUsers(false);
        }
      },
    });
  };

  // Rejection handler
  const handleConfirmRejection = async () => {
    if (!actionTxn) return;
    setProcessingAction(true);

    try {
      // 1. Delete from central Firestore database
      const correlatedIds = getCorrelatedTransactionIds(actionTxn, transactions);
      for (const corrId of correlatedIds) {
        try {
          await deleteDoc(doc(db, 'transactions', corrId));
        } catch (err) {
          console.warn('Firestore reject delete notice for id', corrId, err);
        }
      }
      if (actionTxn.id) {
        await deleteDoc(doc(db, 'transactions', actionTxn.id)).catch(() => {});
      }
      if (actionTxn.depositId && actionTxn.depositId !== actionTxn.id) {
        await deleteDoc(doc(db, 'transactions', actionTxn.depositId)).catch(() => {});
      }

      // Deep clean any other documents matching depositId or id in Firestore transactions
      try {
        const qMatches = await getDocs(
          query(collection(db, 'transactions'), where('depositId', '==', actionTxn.id))
        );
        for (const d of qMatches.docs) {
          await deleteDoc(d.ref).catch(() => {});
        }
        if (actionTxn.depositId) {
          const qDepMatches = await getDocs(
            query(collection(db, 'transactions'), where('depositId', '==', actionTxn.depositId))
          );
          for (const d of qDepMatches.docs) {
            await deleteDoc(d.ref).catch(() => {});
          }
        }
      } catch (cleanQErr) {
        console.warn('Firestore reject cleanup notice:', cleanQErr);
      }

      // 2. Server sync (updates all correlated IDs)
      const rejRes = await authFetch('/api/admin/reject-transaction', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          transactionId: actionTxn.id,
          depositId: actionTxn.depositId,
          correlatedIds,
          reason: adminNote || 'Paiement non reçu ou référence introuvable',
        }),
      });
      if (!rejRes.ok) {
        const rejErr = await rejRes.json().catch(() => ({}));
        throw new Error(rejErr?.error || `Échec serveur (${rejRes.status}) lors du rejet.`);
      }

      // Remove rejected transaction from admin list
      setTransactions((prev) =>
        prev.filter(
          (t) =>
            !areTransactionsCorrelated(t, actionTxn) &&
            t.id !== actionTxn.id &&
            (t as any).depositId !== actionTxn.depositId &&
            !correlatedIds.includes(t.id) &&
            !correlatedIds.includes((t as any).depositId)
        )
      );

      if (onShowNotification) {
        onShowNotification(
          'info',
          'Transaction Rejetée',
          `La recharge ${actionTxn.id} a été marquée comme rejetée.`
        );
      }

      setActionTxn(null);
      setActionType(null);
      setAdminNote('');
    } catch (e: any) {
      showAdminToast('error', `Erreur lors du rejet : ${e.message}`);
    } finally {
      setProcessingAction(false);
    }
  };

  // Support Ticket Status changer
  const handleUpdateTicketStatus = async (ticketId: string, newStatus: 'Open' | 'Answered' | 'Closed') => {
    try {
      // Update in Firestore
      try {
        const ticketRef = doc(db, 'tickets', ticketId);
        await updateDoc(ticketRef, { status: newStatus });
      } catch (e) {
        console.warn('Firestore ticket status update note:', e);
      }

      // Update on server
      const statusRes = await authFetch(`/api/admin/tickets/${ticketId}/status`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ status: newStatus }),
      });
      if (!statusRes.ok) {
        const stErr = await statusRes.json().catch(() => ({}));
        throw new Error(stErr?.error || `Échec de mise à jour serveur (${statusRes.status}).`);
      }

      setTickets((prev) =>
        prev.map((t) => (t.id === ticketId ? { ...t, status: newStatus } : t))
      );
      if (selectedTicket && selectedTicket.id === ticketId) {
        setSelectedTicket((prev) => (prev ? { ...prev, status: newStatus } : null));
      }
    } catch (err: any) {
      showAdminToast('error', `Erreur de mise à jour du ticket : ${err.message}`);
    }
  };

  // Support Ticket Admin reply
  const handleSendAdminReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTicket || !adminReplyText.trim()) return;

    setSendingReply(true);
    const newMessage = {
      id: `msg-admin-${Date.now()}`,
      sender: 'support' as const,
      senderName: `Support ThiBoost (${currentUser.displayName || 'Admin'})`,
      text: adminReplyText.trim(),
      timestamp: new Date().toISOString(),
    };

    try {
      // 1. Update Firestore
      try {
        const ticketRef = doc(db, 'tickets', selectedTicket.id);
        const updatedMessages = [...selectedTicket.messages, newMessage];
        await updateDoc(ticketRef, {
          messages: updatedMessages,
          status: 'Answered',
          lastRepliedAt: new Date().toISOString(),
        });
      } catch (e) {
        console.warn('Firestore ticket reply note:', e);
      }

      // 2. Update Server
      const replyRes = await authFetch(`/api/admin/tickets/${selectedTicket.id}/reply`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          message: adminReplyText.trim(),
          authorName: currentUser.displayName || 'Support ThiBoost Officiel',
        }),
      });
      if (!replyRes.ok) {
        const rErr = await replyRes.json().catch(() => ({}));
        throw new Error(rErr?.error || `Échec d'envoi serveur (${replyRes.status}).`);
      }

      const updated = {
        ...selectedTicket,
        messages: [...selectedTicket.messages, newMessage],
        status: 'Answered' as const,
      };
      setSelectedTicket(updated);
      setTickets((prev) => prev.map((t) => (t.id === selectedTicket.id ? updated : t)));
      setAdminReplyText('');
    } catch (err: any) {
      showAdminToast('error', `Erreur d'envoi de la réponse : ${err.message}`);
    } finally {
      setSendingReply(false);
    }
  };

  // Filtered lists
  const filteredTransactions = transactions.filter((t) => {
    const matchesSearch =
      (t.id && t.id.toLowerCase().includes(searchTxn.toLowerCase())) ||
      (t.userEmail && t.userEmail.toLowerCase().includes(searchTxn.toLowerCase())) ||
      (t.method && t.method.toLowerCase().includes(searchTxn.toLowerCase())) ||
      (t.phoneNumber && t.phoneNumber.includes(searchTxn)) ||
      (t.invoiceNumber && t.invoiceNumber.toLowerCase().includes(searchTxn.toLowerCase()));

    if (statusFilter === 'ALL') return matchesSearch;
    return matchesSearch && t.status === statusFilter;
  });

  const pendingCount = transactions.filter((t) => t.status === 'Pending').length;
  const openTicketsCount = tickets.filter((t) => t.status === 'Open').length;

  // Filtered transactions for completed deposits
  const completedDeposits = useMemo(() => {
    return transactions.filter((t) => {
      const isCompleted = t.status === 'Completed';
      const isDeposit = t.type === 'Deposit' || t.type === 'Bonus' || (t.type !== 'Order' && t.amountUSD > 0);
      return isCompleted && isDeposit;
    });
  }, [transactions]);

  // Total deposited USD
  const totalDepositedUSD = useMemo(
    () => completedDeposits.reduce((acc, curr) => acc + Math.abs(curr.amountUSD || 0), 0),
    [completedDeposits]
  );
  const totalDepositedFCFA = Math.round(totalDepositedUSD * 600);

  // Aggregate daily revenues from completed deposits
  const dailyRevenueData = useMemo(() => {
    const groups: { [dateKey: string]: WalletTransaction[] } = {};

    completedDeposits.forEach((t) => {
      const dateVal = t.validatedAt || t.date;
      const d = new Date(dateVal);
      const dateKey = !isNaN(d.getTime())
        ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
        : 'Date inconnue';

      if (!groups[dateKey]) {
        groups[dateKey] = [];
      }
      groups[dateKey].push(t);
    });

    const today = new Date();
    const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);
    const yesterdayKey = `${yesterday.getFullYear()}-${String(yesterday.getMonth() + 1).padStart(2, '0')}-${String(yesterday.getDate()).padStart(2, '0')}`;

    const rows: DailyRevenueRow[] = Object.keys(groups).map((dateKey) => {
      const txns = groups[dateKey];
      const depositCount = txns.length;
      const totalUSD = txns.reduce((sum, t) => sum + Math.abs(t.amountUSD || 0), 0);
      const totalFCFA = Math.round(totalUSD * 600);
      const averageUSD = depositCount > 0 ? totalUSD / depositCount : 0;
      const averageFCFA = Math.round(averageUSD * 600);

      // Method breakdown
      const methodMap: { [m: string]: { count: number; totalUSD: number } } = {};
      txns.forEach((t) => {
        const m = t.method || 'Mobile Money';
        if (!methodMap[m]) {
          methodMap[m] = { count: 0, totalUSD: 0 };
        }
        methodMap[m].count += 1;
        methodMap[m].totalUSD += Math.abs(t.amountUSD || 0);
      });

      const methodsBreakdown = Object.keys(methodMap).map((m) => ({
        method: m,
        count: methodMap[m].count,
        totalUSD: methodMap[m].totalUSD,
        totalFCFA: Math.round(methodMap[m].totalUSD * 600),
      }));

      // Human French date formatting
      let displayDate = dateKey;
      if (dateKey !== 'Date inconnue') {
        const [y, m, d] = dateKey.split('-').map(Number);
        const dateObj = new Date(y, m - 1, d);
        displayDate = dateObj.toLocaleDateString('fr-FR', {
          weekday: 'long',
          day: 'numeric',
          month: 'long',
          year: 'numeric',
        });
        displayDate = displayDate.charAt(0).toUpperCase() + displayDate.slice(1);
      }

      return {
        dateKey,
        displayDate,
        isToday: dateKey === todayKey,
        isYesterday: dateKey === yesterdayKey,
        depositCount,
        totalUSD,
        totalFCFA,
        averageUSD,
        averageFCFA,
        methodsBreakdown,
        transactions: txns.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()),
      };
    });

    return rows;
  }, [completedDeposits]);

  // Overall & Periodic KPIs for Daily Revenue
  const todayRow = dailyRevenueData.find((r) => r.isToday);
  const todayRevenueUSD = todayRow ? todayRow.totalUSD : 0;
  const todayRevenueFCFA = todayRow ? todayRow.totalFCFA : 0;
  const todayDepositsCount = todayRow ? todayRow.depositCount : 0;

  const yesterdayRow = dailyRevenueData.find((r) => r.isYesterday);
  const yesterdayRevenueUSD = yesterdayRow ? yesterdayRow.totalUSD : 0;
  const yesterdayRevenueFCFA = yesterdayRow ? yesterdayRow.totalFCFA : 0;

  // 7 days ago threshold
  const now = new Date();
  const d7 = new Date(now);
  d7.setDate(d7.getDate() - 7);
  const d7Key = `${d7.getFullYear()}-${String(d7.getMonth() + 1).padStart(2, '0')}-${String(d7.getDate()).padStart(2, '0')}`;

  const last7DaysUSD = useMemo(() => {
    return dailyRevenueData
      .filter((r) => r.dateKey >= d7Key)
      .reduce((sum, r) => sum + r.totalUSD, 0);
  }, [dailyRevenueData, d7Key]);
  const last7DaysFCFA = Math.round(last7DaysUSD * 600);

  // Current month prefix (YYYY-MM)
  const currentMonthPrefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const currentMonthUSD = useMemo(() => {
    return dailyRevenueData
      .filter((r) => r.dateKey.startsWith(currentMonthPrefix))
      .reduce((sum, r) => sum + r.totalUSD, 0);
  }, [dailyRevenueData, currentMonthPrefix]);
  const currentMonthFCFA = Math.round(currentMonthUSD * 600);

  // Filtered and sorted daily revenue rows
  const filteredDailyRevenueRows = useMemo(() => {
    let rows = [...dailyRevenueData];

    // Period filter
    if (revenuePeriodFilter === '7days') {
      rows = rows.filter((r) => r.dateKey >= d7Key);
    } else if (revenuePeriodFilter === '30days') {
      const d30 = new Date(now);
      d30.setDate(d30.getDate() - 30);
      const d30Key = `${d30.getFullYear()}-${String(d30.getMonth() + 1).padStart(2, '0')}-${String(d30.getDate()).padStart(2, '0')}`;
      rows = rows.filter((r) => r.dateKey >= d30Key);
    } else if (revenuePeriodFilter === 'month') {
      rows = rows.filter((r) => r.dateKey.startsWith(currentMonthPrefix));
    }

    // Search filter
    if (searchRevenue.trim()) {
      const q = searchRevenue.toLowerCase().trim();
      rows = rows.filter((r) => {
        return (
          r.dateKey.toLowerCase().includes(q) ||
          r.displayDate.toLowerCase().includes(q) ||
          r.methodsBreakdown.some((m) => m.method.toLowerCase().includes(q)) ||
          r.transactions.some(
            (t) =>
              (t.userEmail && t.userEmail.toLowerCase().includes(q)) ||
              (t.phoneNumber && t.phoneNumber.includes(q)) ||
              (t.invoiceNumber && t.invoiceNumber.toLowerCase().includes(q))
          )
        );
      });
    }

    // Sort order
    if (sortRevenueBy === 'date-desc') {
      rows.sort((a, b) => b.dateKey.localeCompare(a.dateKey));
    } else if (sortRevenueBy === 'date-asc') {
      rows.sort((a, b) => a.dateKey.localeCompare(b.dateKey));
    } else if (sortRevenueBy === 'amount-desc') {
      rows.sort((a, b) => b.totalUSD - a.totalUSD);
    }

    return rows;
  }, [dailyRevenueData, revenuePeriodFilter, searchRevenue, sortRevenueBy, d7Key, currentMonthPrefix]);

  const toggleDayExpansion = (dateKey: string) => {
    setExpandedDays((prev) =>
      prev.includes(dateKey) ? prev.filter((k) => k !== dateKey) : [...prev, dateKey]
    );
  };

  const exportDailyRevenueCSV = () => {
    const headers = [
      'Date',
      'Nb Depots Valides',
      'Total USD ($)',
      'Total FCFA (FCFA)',
      'Panier Moyen USD ($)',
      'Panier Moyen FCFA (FCFA)',
      'Repartition Methodes',
    ];
    const csvRows = filteredDailyRevenueRows.map((r) => [
      r.dateKey,
      r.depositCount,
      r.totalUSD.toFixed(2),
      r.totalFCFA,
      r.averageUSD.toFixed(2),
      r.averageFCFA,
      r.methodsBreakdown.map((m) => `${m.method}: ${m.count} ($${m.totalUSD.toFixed(2)})`).join(' | '),
    ]);
    const csvContent =
      'data:text/csv;charset=utf-8,\uFEFF' +
      [headers.join(';'), ...csvRows.map((e) => e.map((val) => `"${String(val).replace(/"/g, '""')}"`).join(';'))].join(
        '\n'
      );
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `thiboost_revenus_quotidiens_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleValidateReferralClaim = (claim: ReferralWithdrawalRequest) => {
    setConfirmPromptValue('');
    setConfirmDialog({
      title: 'Confirmer le paiement parrainage',
      message: `Confirmer le paiement de ${claim.amountXAF.toLocaleString('fr-FR')} FCFA par ${claim.paymentMethod
        .replace('_', ' ')
        .toUpperCase()} au numéro ${claim.phoneNumber} (${claim.recipientName}) ?`,
      confirmLabel: 'Valider le paiement',
      danger: false,
      onConfirm: async () => {
        try {
          await updateDoc(doc(db, 'referral_withdrawals', claim.id), {
            status: 'Completed',
            processedAt: new Date().toISOString(),
            processedBy: currentUser.email || 'Admin',
          });

          // Update in user document
          if (claim.userId) {
            const userRef = doc(db, 'users', claim.userId);
            const userSnap = await getDoc(userRef);
            if (userSnap.exists()) {
              const uData = userSnap.data();
              const wds = Array.isArray(uData.referralWithdrawals) ? uData.referralWithdrawals : [];
              const updatedWds = wds.map((w: any) =>
                w.id === claim.id ? { ...w, status: 'Completed', processedAt: new Date().toISOString() } : w
              );
              await updateDoc(userRef, { referralWithdrawals: updatedWds });
            }
          }

          const refRes = await authFetch(`/api/admin/referral-withdrawals/${claim.id}/update-status`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ status: 'Completed' }),
          });
          if (!refRes.ok) {
            const refErr = await refRes.json().catch(() => ({}));
            throw new Error(refErr?.error || `Échec de validation serveur (${refRes.status}).`);
          }

          showAdminToast('success', `Paiement de ${claim.amountXAF.toLocaleString('fr-FR')} FCFA validé avec succès !`);
        } catch (err: any) {
          showAdminToast('error', `Erreur lors de la validation : ${err.message}`);
        }
      },
    });
  };

  const handleRejectReferralClaim = (claim: ReferralWithdrawalRequest) => {
    setConfirmPromptValue('');
    setConfirmDialog({
      title: 'Rejeter la demande de retrait',
      message: `Le solde de ${claim.amountXAF.toLocaleString('fr-FR')} FCFA sera remboursé sur le compte parrain.`,
      confirmLabel: 'Rejeter & Rembourser',
      danger: true,
      withPrompt: true,
      promptPlaceholder: 'Motif du rejet (ex: numéro erroné, compte non joignable)',
      onConfirm: async (reason) => {
        try {
          const cleanReason = reason?.trim() || 'Rejeté par l’administration';
          await updateDoc(doc(db, 'referral_withdrawals', claim.id), {
            status: 'Rejected',
            adminNote: cleanReason,
            processedAt: new Date().toISOString(),
            processedBy: currentUser.email || 'Admin',
          });

          // Restore user's withdrawable balance
          if (claim.userId) {
            const userRef = doc(db, 'users', claim.userId);
            await updateDoc(userRef, {
              referralWithdrawableUSD: increment(claim.amountUSD),
              referralTotalWithdrawnUSD: increment(-claim.amountUSD),
            });
          }

          const rejRefRes = await authFetch(`/api/admin/referral-withdrawals/${claim.id}/update-status`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ status: 'Rejected', adminNote: cleanReason }),
          });
          if (!rejRefRes.ok) {
            const rejRefErr = await rejRefRes.json().catch(() => ({}));
            throw new Error(rejRefErr?.error || `Échec du rejet serveur (${rejRefRes.status}).`);
          }

          showAdminToast(
            'info',
            `Demande rejetée. Le solde de ${claim.amountXAF.toLocaleString('fr-FR')} FCFA a été remboursé sur le compte parrain.`
          );
        } catch (err: any) {
          showAdminToast('error', `Erreur lors du rejet : ${err.message}`);
        }
      },
    });
  };

  return (
    <div id="admin-dashboard-container" className="space-y-6 pb-12">
      {/* Top Banner & Stat Cards */}
      <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 sm:p-8 text-white relative overflow-hidden shadow-2xl">
        <div className="absolute -right-12 -top-12 w-64 h-64 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -left-12 -bottom-12 w-64 h-64 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />

        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 text-xs font-bold uppercase tracking-wider">
              <ShieldCheck className="w-4 h-4 text-indigo-400" />
              <span>
                {isSuperAdmin
                  ? '👑 Admin Principal Sécurisé (Contrôle Total & Gestion Admins Adjoints)'
                  : '🛡️ Espace Admin Adjoint (Validation Paiements & Statut VIP)'}
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
              {isSuperAdmin
                ? 'Gestion de la Trésorerie, Équipe Admin & Support Client'
                : 'Validation des Paiements, Club VIP & Support Client'}
            </h1>
            <p className="text-slate-400 text-xs sm:text-sm max-w-2xl">
              {isSuperAdmin
                ? 'Validez les recharges Mobile Money, gérez vos Admins Adjoints (habilités à valider les paiements et les comptes VIP) et supervisez la plateforme en temps réel.'
                : 'En tant qu’Admin Adjoint, vous êtes habilité par l’Admin Principal à vérifier et valider les recharges de paiement ainsi qu’à attribuer ou retirer le statut VIP des clients.'}
            </p>
          </div>

          <div className="flex items-center gap-3">
            <button
              id="admin-refresh-btn"
              onClick={handleRefresh}
              disabled={refreshing}
              className="flex items-center gap-2 bg-slate-800 hover:bg-slate-700 text-slate-200 px-4 py-2.5 rounded-xl border border-slate-700 text-xs font-bold transition cursor-pointer active:scale-95 disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin text-indigo-400' : ''}`} />
              <span>Actualiser</span>
            </button>
          </div>
        </div>

        {/* Quick Metric Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-6">
          <div className="bg-slate-800/80 border border-slate-700/80 rounded-2xl p-4 flex items-center justify-between">
            <div>
              <div className="text-[11px] text-slate-400 font-bold uppercase">Recharges en Attente</div>
              <div className="text-2xl font-black text-amber-400 mt-0.5">{pendingCount}</div>
              <div className="text-[10px] text-amber-300/80 mt-1">Validation humaine requise</div>
            </div>
            <div className="w-11 h-11 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-400">
              <Clock className="w-5 h-5" />
            </div>
          </div>

          <div className="bg-slate-800/80 border border-slate-700/80 rounded-2xl p-4 flex items-center justify-between">
            <div>
              <div className="text-[11px] text-slate-400 font-bold uppercase">Tickets Ouverts</div>
              <div className="text-2xl font-black text-blue-400 mt-0.5">{openTicketsCount}</div>
              <div className="text-[10px] text-blue-300/80 mt-1">Sur {tickets.length} tickets totaux</div>
            </div>
            <div className="w-11 h-11 rounded-xl bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-blue-400">
              <MessageSquare className="w-5 h-5" />
            </div>
          </div>

          <div
            id="admin-metric-revenue-card"
            onClick={() => setActiveAdminTab('daily-revenue')}
            className="bg-slate-800/80 hover:bg-slate-800 border border-slate-700/80 hover:border-emerald-500/40 rounded-2xl p-4 flex items-center justify-between cursor-pointer transition group"
            title="Cliquer pour ouvrir le tableau récapitulatif des revenus quotidiens"
          >
            <div>
              <div className="text-[11px] text-slate-400 font-bold uppercase flex items-center gap-1.5">
                <span>Total Dépôts Validés</span>
                <span className="text-[10px] text-indigo-400 font-semibold group-hover:underline">Par jour →</span>
              </div>
              <div className="text-2xl font-black text-emerald-400 mt-0.5">
                {formatCurrency(totalDepositedUSD, currency)}
              </div>
              <div className="text-[10px] text-emerald-300/80 mt-1">
                ({totalDepositedFCFA.toLocaleString()} FCFA)
              </div>
            </div>
            <div className="w-11 h-11 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400 group-hover:scale-110 transition-transform">
              <DollarSign className="w-5 h-5" />
            </div>
          </div>

          <div className="bg-slate-800/80 border border-slate-700/80 rounded-2xl p-4 flex items-center justify-between">
            <div>
              <div className="text-[11px] text-slate-400 font-bold uppercase">Comptes Inscrits</div>
              <div className="text-2xl font-black text-indigo-400 mt-0.5">{usersList.length || 1}</div>
              <div className="text-[10px] text-indigo-300/80 mt-1">Utilisateurs enregistrés</div>
            </div>
            <div className="w-11 h-11 rounded-xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-400">
              <Users className="w-5 h-5" />
            </div>
          </div>
        </div>

        {/* Soldes Côté Serveur & État des APIs */}
        <div className="mt-5 pt-5 border-t border-slate-800 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-extrabold uppercase tracking-wider text-slate-300 flex items-center gap-2">
              <Server className="w-4 h-4 text-emerald-400" />
              <span>Soldes Côté Serveur & État des APIs</span>
            </span>
            <div className="flex items-center gap-2.5 flex-wrap">
              <span className="text-[11px] font-black text-indigo-300 bg-indigo-500/15 border border-indigo-400/30 px-2.5 py-1 rounded-lg tabular-nums-data">
                Services actifs : {(services.length || amarboostInfo?.totalServices || 0).toLocaleString('fr-FR')}
              </span>
              <span className="text-[11px] font-bold text-slate-400 tabular-nums-data">
                Taux officiel : 1 USD = {serverStats?.rateXAF || 600} FCFA
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 tabular-nums-data">
            {/* 1. Solde Fournisseur AmarBoost */}
            <div className="bg-slate-950/70 border border-slate-700/80 rounded-2xl p-4 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-slate-400 uppercase">Solde API AmarBoost</span>
                <span
                  className={`text-[10px] font-extrabold px-2 py-0.5 rounded border ${
                    (serverStats?.amarboostConnected ?? amarboostInfo?.connected)
                      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                      : 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                  }`}
                >
                  {(serverStats?.amarboostConnected ?? amarboostInfo?.connected) ? 'Connecté' : 'Erreur'}
                </span>
              </div>
              <div className="text-xl font-black text-emerald-400 font-mono">
                ${Number(serverStats?.amarboostBalanceUSD ?? amarboostInfo?.balanceUSD ?? 0).toFixed(4)} USD
              </div>
              <div className="text-xs font-bold text-slate-300">
                ≈ {Math.round(Number(serverStats?.amarboostBalanceUSD ?? amarboostInfo?.balanceUSD ?? 0) * 600).toLocaleString('fr-FR')} FCFA
              </div>
              {(serverStats?.amarboostError || amarboostInfo?.lastError) && (
                <p className="text-[10px] text-rose-300 truncate" title={serverStats?.amarboostError || amarboostInfo?.lastError}>
                  {serverStats?.amarboostError || amarboostInfo?.lastError}
                </p>
              )}
            </div>

            {/* 2. Trésorerie Serveur Clients */}
            <div className="bg-slate-950/70 border border-slate-700/80 rounded-2xl p-4 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-slate-400 uppercase">Trésorerie Serveur Clients</span>
                <span className="text-[10px] font-bold text-indigo-300">
                  {serverStats?.serverWalletsCount ?? 0} wallet{(serverStats?.serverWalletsCount ?? 0) > 1 ? 's' : ''}
                </span>
              </div>
              <div className="text-xl font-black text-white font-mono">
                ${Number(serverStats?.serverWalletPoolUSD ?? 0).toFixed(4)} USD
              </div>
              <div className="text-xs font-bold text-slate-300">
                ≈ {Math.round(Number(serverStats?.serverWalletPoolUSD ?? 0) * 600).toLocaleString('fr-FR')} FCFA
              </div>
              <p className="text-[10px] text-slate-400">
                {serverStats?.totalOrders ?? 0} commandes serveur · {serverStats?.totalTelecomOrders ?? 0} commandes Télécom
              </p>
            </div>

            {/* 3. Statut des Passages API */}
            <div className="bg-slate-950/70 border border-slate-700/80 rounded-2xl p-4 space-y-2">
              <span className="text-[11px] font-bold text-slate-400 uppercase block">
                Connexions API Serveur
              </span>
              <div className="grid grid-cols-2 gap-1.5 text-[10px] font-bold">
                {[
                  { key: 'saspay', label: 'thiboostPay' },
                  { key: 'amarboost', label: 'AmarBoost SMM' },
                  { key: 'ikeepay', label: 'IkeePay Cartes' },
                  { key: 'telecom', label: 'Enumo Télécom' },
                  { key: 'gemini', label: 'Gemini AI' },
                  { key: 'smtp', label: 'Email SMTP' },
                ].map((gw) => {
                  const active = Boolean(serverStats?.gateways?.[gw.key]);
                  return (
                    <div
                      key={gw.key}
                      className={`flex items-center justify-between px-2 py-1 rounded border ${
                        active
                          ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                          : 'bg-slate-900 border-slate-800 text-slate-500'
                      }`}
                    >
                      <span className="truncate">{gw.label}</span>
                      <span>{active ? 'OK' : 'Off'}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Navigation Dropdown Menu */}
      {(() => {
        const restrictedUsersCount = usersList.filter(
          (u) => Array.isArray(u.restrictedServiceIds) && u.restrictedServiceIds.length > 0
        ).length;
        const pendingReferralCount = referralClaims.filter((c) => c.status === 'Pending').length;
        const activePromosCount = promoCodes.filter((p) => p.isActive).length;

        const adminNavItems: Array<{
          id: typeof activeAdminTab;
          label: string;
          icon: React.ElementType;
          iconWrapClass: string;
          iconClass: string;
          badgeText?: string;
          badgeClass?: string;
        }> = [
          {
            id: 'deposits',
            label: 'Validation Recharges (Trésorerie)',
            icon: CreditCard,
            iconWrapClass: 'bg-indigo-50 text-indigo-600 border-indigo-200',
            iconClass: 'text-indigo-600',
            badgeText: pendingCount > 0 ? `${pendingCount}` : undefined,
            badgeClass: 'bg-amber-400 text-amber-950',
          },
          ...(isSuperAdmin
            ? [
                {
                  id: 'daily-revenue' as const,
                  label: 'Revenus Quotidiens',
                  icon: BarChart3,
                  iconWrapClass: 'bg-emerald-50 text-emerald-600 border-emerald-200',
                  iconClass: 'text-emerald-600',
                  badgeText:
                    todayRevenueFCFA > 0
                      ? `${todayRevenueFCFA.toLocaleString()} FCFA`
                      : `${dailyRevenueData.length} jrs`,
                  badgeClass: 'bg-emerald-100 text-emerald-800',
                },
              ]
            : []),
          {
            id: 'tickets',
            label: 'Gestion Support & Tickets 24/7',
            icon: MessageSquare,
            iconWrapClass: 'bg-rose-50 text-rose-600 border-rose-200',
            iconClass: 'text-rose-600',
            badgeText: openTicketsCount > 0 ? `${openTicketsCount}` : undefined,
            badgeClass: 'bg-rose-500 text-white',
          },
          {
            id: 'users',
            label: isSuperAdmin
              ? 'Utilisateurs, VIP & Admins Adjoints'
              : 'Utilisateurs & Validation VIP',
            icon: Users,
            iconWrapClass: 'bg-indigo-50 text-indigo-600 border-indigo-200',
            iconClass: 'text-indigo-600',
            badgeText: `${usersList.length}`,
            badgeClass: 'bg-slate-100 text-slate-700',
          },
          {
            id: 'service-restrictions',
            label: 'Restrictions de Services',
            icon: Ban,
            iconWrapClass: 'bg-rose-50 text-rose-600 border-rose-200',
            iconClass: 'text-rose-600',
            badgeText: restrictedUsersCount > 0 ? `${restrictedUsersCount} restreints` : undefined,
            badgeClass: 'bg-rose-100 text-rose-800',
          },
          {
            id: 'referral-claims',
            label: 'Retraits Parrainage',
            icon: Gift,
            iconWrapClass: 'bg-emerald-50 text-emerald-600 border-emerald-200',
            iconClass: 'text-emerald-600',
            badgeText:
              pendingReferralCount > 0
                ? `${pendingReferralCount} en attente`
                : `${referralClaims.length}`,
            badgeClass:
              pendingReferralCount > 0
                ? 'bg-amber-400 text-slate-950'
                : 'bg-slate-100 text-slate-700',
          },
          {
            id: 'promo-codes',
            label: 'Codes Promo',
            icon: Tag,
            iconWrapClass: 'bg-amber-50 text-amber-600 border-amber-200',
            iconClass: 'text-amber-600',
            badgeText: activePromosCount > 0 ? `${activePromosCount} actifs` : undefined,
            badgeClass: 'bg-amber-100 text-amber-800',
          },
          ...(isSuperAdmin
            ? [
                {
                  id: 'amarboost' as const,
                  label: 'Passerelle Moteur API',
                  icon: Server,
                  iconWrapClass: 'bg-indigo-50 text-indigo-600 border-indigo-200',
                  iconClass: 'text-indigo-600',
                  badgeText: amarboostInfo?.connected
                    ? `$${Number(amarboostInfo.balanceUSD).toFixed(2)} USD`
                    : 'Non connecté',
                  badgeClass: amarboostInfo?.connected
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-rose-100 text-rose-800',
                },
                {
                  id: 'emails' as const,
                  label: 'E-mails de Paiement',
                  icon: Mail,
                  iconWrapClass: 'bg-emerald-50 text-emerald-600 border-emerald-200',
                  iconClass: 'text-emerald-600',
                  badgeText: 'Automatique',
                  badgeClass: 'bg-emerald-100 text-emerald-800',
                },
              ]
            : []),
        ];

        const activeItem =
          adminNavItems.find((item) => item.id === activeAdminTab) || adminNavItems[0];
        const ActiveIcon = activeItem.icon;
        const totalAlerts = pendingCount + openTicketsCount + pendingReferralCount;

        return (
          <div
            ref={adminMenuRef}
            className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border-b border-slate-200 dark:border-slate-800 pb-3"
          >
            <button
              id="admin-nav-dropdown-btn"
              type="button"
              onClick={() => setIsAdminMenuOpen((prev) => !prev)}
              aria-haspopup="menu"
              aria-expanded={isAdminMenuOpen}
              className="w-full sm:w-auto sm:min-w-[340px] max-w-full flex items-center justify-between gap-3 px-4 py-3 min-h-[52px] rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-indigo-400 dark:hover:border-indigo-500 shadow-sm hover:shadow-md transition-all cursor-pointer text-left"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span
                  className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${activeItem.iconWrapClass}`}
                >
                  <ActiveIcon className={`w-4 h-4 ${activeItem.iconClass}`} />
                </span>
                <div className="min-w-0">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 leading-none mb-1">
                    Section Admin active
                  </div>
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-sm font-black text-slate-900 dark:text-white truncate">
                      {activeItem.label}
                    </span>
                    {activeItem.badgeText && (
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-black shrink-0 ${activeItem.badgeClass}`}
                      >
                        {activeItem.badgeText}
                      </span>
                    )}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0 pl-2">
                <span className="hidden xs:inline text-xs font-bold text-indigo-600 dark:text-indigo-400">
                  Menu
                </span>
                <ChevronDown
                  className={`w-4 h-4 text-slate-500 dark:text-slate-300 transition-transform duration-200 ${
                    isAdminMenuOpen ? 'rotate-180 text-indigo-600' : ''
                  }`}
                />
              </div>
            </button>

            {totalAlerts > 0 && (
              <div className="flex items-center gap-2 flex-wrap">
                {pendingCount > 0 && activeAdminTab !== 'deposits' && (
                  <button
                    type="button"
                    onClick={() => {
                      setActiveAdminTab('deposits');
                      setIsAdminMenuOpen(false);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-bold hover:bg-amber-100 transition cursor-pointer"
                  >
                    <CreditCard className="w-3.5 h-3.5 text-amber-600" />
                    <span>{pendingCount} recharge{pendingCount > 1 ? 's' : ''} en attente</span>
                  </button>
                )}
                {openTicketsCount > 0 && activeAdminTab !== 'tickets' && (
                  <button
                    type="button"
                    onClick={() => {
                      setActiveAdminTab('tickets');
                      setIsAdminMenuOpen(false);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold hover:bg-rose-100 transition cursor-pointer"
                  >
                    <MessageSquare className="w-3.5 h-3.5 text-rose-600" />
                    <span>{openTicketsCount} ticket{openTicketsCount > 1 ? 's' : ''} ouvert{openTicketsCount > 1 ? 's' : ''}</span>
                  </button>
                )}
                {pendingReferralCount > 0 && activeAdminTab !== 'referral-claims' && (
                  <button
                    type="button"
                    onClick={() => {
                      setActiveAdminTab('referral-claims');
                      setIsAdminMenuOpen(false);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold hover:bg-emerald-100 transition cursor-pointer"
                  >
                    <Gift className="w-3.5 h-3.5 text-emerald-600" />
                    <span>{pendingReferralCount} retrait{pendingReferralCount > 1 ? 's' : ''} parrainage</span>
                  </button>
                )}
              </div>
            )}

            {isAdminMenuOpen && (
              <div
                id="admin-nav-dropdown-menu"
                role="menu"
                className="absolute left-0 top-[calc(100%-4px)] sm:top-[calc(100%-2px)] z-50 w-full sm:w-[390px] max-w-[calc(100vw-2rem)] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl p-2 space-y-1 max-h-[70vh] overflow-y-auto"
              >
                {adminNavItems.map((item) => {
                  const ItemIcon = item.icon;
                  const isSelected = activeAdminTab === item.id;
                  return (
                    <button
                      key={item.id}
                      id={`admin-tab-${item.id}`}
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setActiveAdminTab(item.id);
                        setIsAdminMenuOpen(false);
                      }}
                      className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 min-h-[44px] rounded-xl text-left transition cursor-pointer ${
                        isSelected
                          ? 'bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-700 text-indigo-900 dark:text-indigo-100'
                          : 'border border-transparent text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 ${item.iconWrapClass}`}
                        >
                          <ItemIcon className={`w-4 h-4 ${item.iconClass}`} />
                        </span>
                        <span className="text-xs sm:text-sm font-bold truncate">
                          {item.label}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {item.badgeText && (
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-black whitespace-nowrap ${item.badgeClass}`}
                          >
                            {item.badgeText}
                          </span>
                        )}
                        {isSelected && (
                          <Check className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        );
      })()}

      {/* TAB 1: VALIDATION DES RECHARGES */}
      {activeAdminTab === 'deposits' && (
        <div className="space-y-4">
          {/* Quick link banner to daily revenue */}
          <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 border border-indigo-500/30 rounded-2xl p-4 text-white flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-md">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400 shrink-0">
                <BarChart3 className="w-5 h-5" />
              </div>
              <div>
                <div className="text-[11px] font-black tracking-wider text-emerald-400 flex items-center gap-1.5 uppercase">
                  <span className="w-2 h-2 rounded-full bg-emerald-400" />
                  RÉCAPITULATIF DES REVENUS PAR JOUR
                </div>
                <div className="text-xs sm:text-sm font-semibold text-slate-200 mt-0.5">
                  Aujourd'hui : <span className="text-white font-black">{todayDepositsCount} dépôts validés</span> ({todayRevenueFCFA.toLocaleString()} FCFA / ${todayRevenueUSD.toFixed(2)})
                </div>
              </div>
            </div>
            <button
              id="admin-open-daily-revenue-banner-btn"
              onClick={() => setActiveAdminTab('daily-revenue')}
              className="px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-black text-xs transition cursor-pointer flex items-center gap-1.5 whitespace-nowrap active:scale-95 shadow-xs"
            >
              <span>Consulter par jour</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* CENTRE DE VALIDATION CENTRALISÉ (TRÉSORERIE THIBOOST) */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div className="flex items-center gap-3">
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center font-black ${
                    pendingCount > 0
                      ? 'bg-amber-100 text-amber-700 border border-amber-300'
                      : 'bg-emerald-100 text-emerald-700 border border-emerald-300'
                  }`}
                >
                  {pendingCount > 0 ? <Clock className="w-5 h-5" /> : <CheckCircle2 className="w-5 h-5" />}
                </div>
                <div>
                  <div className="text-sm font-black text-slate-900 flex items-center gap-2">
                    <span>Centre de Validation Centralisé</span>
                    <span className="text-[10px] px-2 py-0.5 rounded-md font-extrabold uppercase tracking-wide bg-indigo-50 text-indigo-700 border border-indigo-200">
                      Trésorerie & Portefeuille
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {pendingCount > 0
                      ? `${pendingCount} recharge${pendingCount > 1 ? 's' : ''} unique${pendingCount > 1 ? 's' : ''} en attente de vérification humaine (doublons automatiquement centralisés)`
                      : 'Trésorerie synchronisée : aucune recharge en attente de validation'}
                  </p>
                </div>
              </div>
              {pendingCount > 0 && (
                <div className="px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-xs font-black flex items-center gap-1.5 self-start sm:self-auto">
                  <span className="w-2 h-2 rounded-full bg-amber-500" />
                  <span>Action Requise ({pendingCount})</span>
                </div>
              )}
            </div>

            {/* List of pending validations or clean empty state */}
            {pendingCount === 0 ? (
              <div className="py-6 px-4 text-center rounded-xl bg-slate-50/60 border border-dashed border-slate-200 text-slate-500 text-xs flex flex-col items-center justify-center gap-2">
                <CheckCircle2 className="w-6 h-6 text-emerald-500" />
                <span className="font-semibold text-slate-700">Toutes les soumissions de paiement sont validées ou traitées.</span>
                <span className="text-[11px] text-slate-400">
                  Lorsqu'un client soumet un virement Orange Bank, Stripe ou Mobile Money, il apparaîtra ici de façon unique et centralisée.
                </span>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {transactions
                  .filter((t) => t.status === 'Pending')
                  .map((txn) => {
                    const isOrangeBank =
                      (txn.method && txn.method.toLowerCase().includes('orange bank')) ||
                      (txn.notes && txn.notes.includes('5430050284043894'));
                    const isCardPayment =
                      Boolean(txn.method && txn.method.toLowerCase().includes('carte'));
                    const amountUSD = txn.amountUSD || 0;
                    const amountFCFA = txn.amountFCFA || Math.round(amountUSD * 600);

                    return (
                      <div
                        key={`central-pending-${txn.id}`}
                        className="rounded-2xl border-2 border-amber-200/80 bg-gradient-to-b from-amber-50/40 via-white to-white p-4 shadow-xs flex flex-col justify-between gap-3 relative overflow-hidden"
                      >
                        <div className="space-y-2.5">
                          {/* Method Badge & Status */}
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <span
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-black ${
                                isOrangeBank
                                  ? 'bg-amber-500/15 text-amber-900 border border-amber-400/50'
                                  : isCardPayment
                                  ? 'bg-blue-50 text-blue-800 border border-blue-200'
                                  : 'bg-indigo-50 text-indigo-800 border border-indigo-200'
                              }`}
                            >
                              {isOrangeBank
                                ? '🏦 Virement Direct Orange Bank • Symplice (5430••••3894)'
                                : isCardPayment
                                ? '💳 Carte Bancaire Sécurisée'
                                : `📱 ${txn.method}`}
                            </span>
                            <span className="text-[10px] text-slate-400 font-mono">
                              {new Date(txn.date).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })} •{' '}
                              {new Date(txn.date).toLocaleDateString('fr-FR')}
                            </span>
                          </div>

                          {/* Amount Header */}
                          <div className="flex items-baseline justify-between gap-2 pt-1 border-b border-slate-100 pb-2">
                            <div>
                              <div className="text-xl font-black text-slate-900 tracking-tight">
                                {amountFCFA.toLocaleString()} FCFA
                              </div>
                              <div className="text-xs font-bold text-slate-500">~ ${amountUSD.toFixed(2)} USD</div>
                            </div>
                            <div className="text-right">
                              <span className="text-[10px] text-slate-400 block font-mono">RÉF UNIQUE</span>
                              <span className="text-xs font-mono font-bold text-slate-800 bg-slate-100 px-2 py-0.5 rounded">
                                {txn.id}
                              </span>
                            </div>
                          </div>

                          {/* Client & Sender Details */}
                          <div className="grid grid-cols-2 gap-2 text-xs">
                            <div className="bg-slate-50 rounded-xl p-2 border border-slate-100">
                              <div className="text-[10px] font-bold text-slate-400 uppercase">Expéditeur / Titulaire</div>
                              <div className="font-extrabold text-slate-800 truncate">
                                {txn.senderFullName || txn.cardholderName || 'Non spécifié'}
                              </div>
                              <div className="text-[11px] text-slate-600 font-mono truncate">
                                {txn.phoneNumber || 'N/A'}
                              </div>
                            </div>
                            <div className="bg-slate-50 rounded-xl p-2 border border-slate-100">
                              <div className="text-[10px] font-bold text-slate-400 uppercase">Compte ThiBoost</div>
                              <div className="font-extrabold text-slate-800 truncate">{txn.userEmail || 'Client'}</div>
                              <div className="text-[11px] text-slate-500 font-mono truncate">
                                {txn.country || 'Cameroun'}
                              </div>
                            </div>
                          </div>

                          {txn.notes && (
                            <div className="text-[11px] text-slate-600 bg-amber-50/70 border border-amber-100 rounded-lg px-2.5 py-1.5 leading-snug">
                              <span className="font-bold text-amber-900">Détails / SMS : </span>
                              {txn.notes}
                            </div>
                          )}
                        </div>

                        {/* Direct Action Buttons */}
                        <div className="flex gap-2 pt-2 border-t border-slate-100">
                          <button
                            type="button"
                            onClick={() => {
                              setActionTxn(txn);
                              setActionType('validate');
                              setCustomCreditUSD(Math.abs(txn.amountUSD).toString());
                              setTargetCreditEmail(txn.userEmail || '');
                              setSendConfirmationEmail(true);
                              setAdminNote(`Recharge validée (${txn.method || 'Trésorerie'})`);
                            }}
                            className="flex-1 py-2.5 px-3 bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white font-black text-xs rounded-xl shadow-xs transition flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <Check className="w-4 h-4 stroke-[3]" />
                            <span>Valider & Créditer</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setActionTxn(txn);
                              setActionType('reject');
                              setAdminNote('');
                            }}
                            className="py-2.5 px-3 bg-rose-50 hover:bg-rose-100 active:scale-95 text-rose-700 font-bold text-xs rounded-xl border border-rose-200 transition flex items-center justify-center gap-1 cursor-pointer"
                          >
                            <X className="w-4 h-4" />
                            <span>Rejeter</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
              </div>
            )}
          </div>

          {/* Filter Bar */}
          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs flex flex-col md:flex-row items-center justify-between gap-4">
            <div className="relative w-full md:w-80">
              <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Rechercher transaction, email, tél..."
                value={searchTxn}
                onChange={(e) => setSearchTxn(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-3.5 py-2 text-xs text-slate-800 font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div className="flex items-center gap-2 w-full md:w-auto overflow-x-auto">
              <span className="text-xs text-slate-500 font-bold whitespace-nowrap">Filtrer par statut:</span>
              {(['ALL', 'Pending', 'Completed', 'Failed'] as const).map((st) => (
                <button
                  key={st}
                  onClick={() => setStatusFilter(st)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer whitespace-nowrap ${
                    statusFilter === st
                      ? 'bg-indigo-600 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {st === 'ALL'
                    ? 'Tous'
                    : st === 'Pending'
                    ? `En Attente (${pendingCount})`
                    : st === 'Completed'
                    ? 'Validés'
                    : 'Rejetés'}
                </button>
              ))}
            </div>
          </div>

          {/* Transactions List */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
            {filteredTransactions.length === 0 ? (
              <div className="p-12 text-center text-slate-400 space-y-3">
                <div className="w-12 h-12 rounded-full bg-slate-100 flex items-center justify-center mx-auto text-slate-400">
                  <CreditCard className="w-6 h-6" />
                </div>
                <div className="font-bold text-slate-700">Aucune transaction trouvée</div>
                <p className="text-xs max-w-sm mx-auto text-slate-500">
                  Aucun versement ou demande de recharge ne correspond aux filtres actuels.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase text-[10px] tracking-wider">
                      <th className="py-3.5 px-4">Réf / Date</th>
                      <th className="py-3.5 px-4">Utilisateur & Expéditeur</th>
                      <th className="py-3.5 px-4">Moyen, Pays & Téléphone</th>
                      <th className="py-3.5 px-4">Montant (USD / FCFA)</th>
                      <th className="py-3.5 px-4">Statut</th>
                      <th className="py-3.5 px-4 text-right">Actions Trésorerie</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredTransactions.map((txn) => {
                      const amount = Math.abs(txn.amountUSD);
                      const amountFCFA = Math.round(amount * 600);
                      const isPending = txn.status === 'Pending';

                      return (
                        <tr key={txn.id} className="hover:bg-slate-50/80 transition">
                          <td className="py-3.5 px-4">
                            <div className="font-mono font-bold text-slate-900 flex items-center gap-1.5">
                              <span className="bg-indigo-50 text-indigo-700 border border-indigo-200 px-2 py-0.5 rounded text-xs font-mono font-black">
                                {txn.id}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-500 mt-0.5">
                              {new Date(txn.date).toLocaleDateString('fr-FR', {
                                day: '2-digit',
                                month: 'short',
                                year: 'numeric',
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </div>
                          </td>

                          <td className="py-3.5 px-4">
                            <div className="font-bold text-slate-800">
                              {txn.userEmail || 'Client ThiBoost'}
                            </div>
                            {txn.senderFullName && (
                              <div className="text-xs font-bold text-indigo-900 mt-1 flex items-center gap-1">
                                <span className="text-[9px] uppercase font-bold text-slate-400">Titulaire :</span>
                                <span className="bg-indigo-50 text-indigo-800 border border-indigo-200 px-1.5 py-0.5 rounded font-black">{txn.senderFullName}</span>
                              </div>
                            )}
                            {txn.cardholderName && (
                              <div className="text-xs font-bold text-purple-900 mt-1 flex items-center gap-1">
                                <span className="text-[9px] uppercase font-bold text-slate-400">Carte :</span>
                                <span className="bg-purple-50 text-purple-800 border border-purple-200 px-1.5 py-0.5 rounded font-black">{txn.cardholderName}</span>
                              </div>
                            )}
                            {txn.userId && (
                              <div className="text-[10px] font-mono text-slate-400 truncate max-w-[120px] mt-0.5">
                                UID: {txn.userId}
                              </div>
                            )}
                          </td>

                          <td className="py-3.5 px-4">
                            <div className="font-semibold text-slate-800 flex items-center gap-1.5 flex-wrap">
                              <span>{txn.method}</span>
                              {txn.country && (
                                <span className="bg-slate-100 text-slate-700 text-[10px] font-bold px-1.5 py-0.5 rounded border border-slate-200">
                                  {txn.country}
                                </span>
                              )}
                            </div>
                            {txn.phoneNumber && (
                              <div className="text-[11px] text-indigo-600 font-mono font-bold flex items-center gap-1 mt-0.5">
                                <Phone className="w-3 h-3" />
                                <span>{txn.phoneNumber}</span>
                              </div>
                            )}
                            {txn.stripePaymentIntentId && (
                              <div className="text-[10px] font-mono text-purple-700 font-bold flex items-center gap-1 mt-0.5">
                                <span className="bg-purple-50 text-purple-800 border border-purple-200 px-1.5 py-0.5 rounded font-black">
                                  Stripe: {txn.stripePaymentIntentId}
                                </span>
                              </div>
                            )}
                            {(txn.method?.toLowerCase().includes('orange bank') || txn.notes?.includes('5430050284043894')) && (
                              <div className="text-[10px] font-mono text-orange-700 font-bold flex items-center gap-1 mt-0.5">
                                <span className="bg-orange-50 text-orange-800 border border-orange-200 px-1.5 py-0.5 rounded font-black">
                                  🏦 Virement Orange Bank • Symplice (5430••••3894)
                                </span>
                              </div>
                            )}
                            {txn.notes && (
                              <div className="text-[10px] text-slate-500 italic mt-0.5">
                                Note : {txn.notes}
                              </div>
                            )}
                          </td>

                          <td className="py-3.5 px-4">
                            <div className="font-black text-slate-900 text-sm">
                              {formatCurrency(amount, currency)}
                            </div>
                            <div className="text-[11px] text-emerald-600 font-bold">
                              ≈ {amountFCFA.toLocaleString()} FCFA
                            </div>
                          </td>

                          <td className="py-3.5 px-4">
                            {txn.status === 'Completed' && (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 font-black text-[10px]">
                                <CheckCircle2 className="w-3 h-3" />
                                <span>Validé & Crédité</span>
                              </span>
                            )}
                            {txn.status === 'Pending' && (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-100 text-amber-900 font-black text-[10px]">
                                <Clock className="w-3 h-3" />
                                <span>En Attente</span>
                              </span>
                            )}
                            {txn.status === 'Failed' && (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-rose-100 text-rose-800 font-black text-[10px]">
                                <XCircle className="w-3 h-3" />
                                <span>Rejeté</span>
                              </span>
                            )}
                          </td>

                          <td className="py-3.5 px-4 text-right">
                            {isPending ? (
                              <div className="flex items-center justify-end gap-1.5">
                                <button
                                  id={`admin-validate-btn-${txn.id}`}
                                  onClick={() => {
                                    setActionTxn(txn);
                                    setActionType('validate');
                                    setCustomCreditUSD(String(amount));
                                    setTargetCreditEmail(txn.userEmail || '');
                                    setSendConfirmationEmail(true);
                                    setAdminNote('Paiement vérifié et validé.');
                                  }}
                                  className="flex items-center gap-1 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg shadow-xs transition active:scale-95 cursor-pointer text-xs"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                  <span>Valider</span>
                                </button>
                                <button
                                  id={`admin-reject-btn-${txn.id}`}
                                  onClick={() => {
                                    setActionTxn(txn);
                                    setActionType('reject');
                                    setAdminNote('Paiement non constaté ou faux reçu');
                                  }}
                                  className="flex items-center gap-1 px-2.5 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold rounded-lg border border-rose-200 transition active:scale-95 cursor-pointer text-xs"
                                >
                                  <X className="w-3.5 h-3.5" />
                                  <span>Rejeter</span>
                                </button>
                              </div>
                            ) : (
                              <div className="flex items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  title={`Renvoyer l'e-mail de confirmation à ${txn.userEmail || 'client'}`}
                                  onClick={() => handleResendReceiptEmail(txn)}
                                  disabled={resendingEmailId === txn.id}
                                  className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-bold transition cursor-pointer"
                                >
                                  {resendingEmailId === txn.id ? (
                                    <RefreshCw className="w-3 h-3 animate-spin" />
                                  ) : (
                                    <Mail className="w-3 h-3 text-indigo-600" />
                                  )}
                                  <span>{resendingEmailId === txn.id ? 'Envoi...' : 'Renvoyer Reçu'}</span>
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 1.5: TABLEAU RÉCAPITULATIF DES REVENUS QUOTIDIENS */}
      {activeAdminTab === 'daily-revenue' && (
        <div id="admin-daily-revenue-section" className="space-y-6">
          {/* Header Bar with Controls */}
          <div className="bg-white dark:bg-slate-900 p-5 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 dark:bg-emerald-500/20 border border-emerald-500/30 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0">
                <BarChart3 className="w-6 h-6" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white tracking-tight">
                    Revenus Quotidiens des Dépôts Validés
                  </h2>
                  <span className="bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 text-[10px] font-black uppercase px-2 py-0.5 rounded-full border border-emerald-200 dark:border-emerald-800">
                    Trésorerie Firestore
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Agrégation automatique des recharges Mobile Money & Cartes validées par jour.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 w-full md:w-auto">
              {/* Export CSV Button */}
              <button
                id="admin-export-revenue-csv-btn"
                onClick={exportDailyRevenueCSV}
                disabled={filteredDailyRevenueRows.length === 0}
                className="flex items-center gap-1.5 bg-slate-900 hover:bg-slate-800 dark:bg-slate-800 dark:hover:bg-slate-700 text-white px-3.5 py-2 rounded-xl text-xs font-bold transition shadow-xs cursor-pointer active:scale-95 disabled:opacity-50"
                title="Télécharger le rapport Excel/CSV des revenus quotidiens"
              >
                <Download className="w-3.5 h-3.5 text-emerald-400" />
                <span>Exporter CSV</span>
              </button>

              <button
                id="admin-revenue-refresh-btn"
                onClick={handleRefresh}
                disabled={refreshing}
                className="flex items-center gap-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 px-3 py-2 rounded-xl text-xs font-bold border border-slate-200 dark:border-slate-700 transition cursor-pointer active:scale-95 disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin text-emerald-500' : ''}`} />
                <span className="hidden sm:inline">Actualiser</span>
              </button>
            </div>
          </div>

          {/* 4 Summary Revenue KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* Aujourd'hui */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-2xs relative overflow-hidden">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-500" />
                  Aujourd'hui
                </span>
                <span className="text-[11px] font-black bg-emerald-50 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-400 px-2 py-0.5 rounded-md border border-emerald-200/60 dark:border-emerald-800/60">
                  {todayDepositsCount} dépôt{todayDepositsCount > 1 ? 's' : ''}
                </span>
              </div>
              <div className="mt-2 text-2xl font-black text-emerald-600 dark:text-emerald-400">
                {todayRevenueFCFA.toLocaleString()} FCFA
              </div>
              <div className="text-xs font-bold text-slate-500 dark:text-slate-400 mt-0.5">
                ${todayRevenueUSD.toFixed(2)} USD
              </div>
              <div className="mt-2 text-[10px] text-slate-400 dark:text-slate-500">
                Hier: {yesterdayRevenueFCFA.toLocaleString()} FCFA (${yesterdayRevenueUSD.toFixed(2)})
              </div>
            </div>

            {/* 7 Derniers Jours */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-2xs">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                  7 Derniers Jours
                </span>
                <Calendar className="w-4 h-4 text-indigo-500" />
              </div>
              <div className="mt-2 text-2xl font-black text-slate-900 dark:text-white">
                {last7DaysFCFA.toLocaleString()} FCFA
              </div>
              <div className="text-xs font-bold text-slate-500 dark:text-slate-400 mt-0.5">
                ${last7DaysUSD.toFixed(2)} USD
              </div>
              <div className="mt-2 text-[10px] text-slate-400 dark:text-slate-500">
                Moyenne: {Math.round(last7DaysFCFA / 7).toLocaleString()} FCFA / jour
              </div>
            </div>

            {/* Ce Mois-ci */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-2xs">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                  Ce Mois-ci
                </span>
                <TrendingUp className="w-4 h-4 text-amber-500" />
              </div>
              <div className="mt-2 text-2xl font-black text-indigo-600 dark:text-indigo-400">
                {currentMonthFCFA.toLocaleString()} FCFA
              </div>
              <div className="text-xs font-bold text-slate-500 dark:text-slate-400 mt-0.5">
                ${currentMonthUSD.toFixed(2)} USD
              </div>
              <div className="mt-2 text-[10px] text-slate-400 dark:text-slate-500">
                Mois en cours ({currentMonthPrefix})
              </div>
            </div>

            {/* Total Général Validé */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-2xs">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                  Total Historique Validé
                </span>
                <ShieldCheck className="w-4 h-4 text-emerald-500" />
              </div>
              <div className="mt-2 text-2xl font-black text-emerald-700 dark:text-emerald-400">
                {totalDepositedFCFA.toLocaleString()} FCFA
              </div>
              <div className="text-xs font-bold text-slate-500 dark:text-slate-400 mt-0.5">
                ${totalDepositedUSD.toFixed(2)} USD
              </div>
              <div className="mt-2 text-[10px] text-slate-400 dark:text-slate-500">
                Sur {completedDeposits.length} recharges validées
              </div>
            </div>
          </div>

          {/* Filtering and Search Toolbar */}
          <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xs flex flex-col md:flex-row items-center justify-between gap-4">
            <div className="relative w-full md:w-80">
              <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                id="admin-search-revenue-input"
                type="text"
                placeholder="Rechercher par date, méthode, client..."
                value={searchRevenue}
                onChange={(e) => setSearchRevenue(e.target.value)}
                className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl pl-9 pr-3.5 py-2 text-xs text-slate-800 dark:text-slate-100 font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
              <span className="text-xs text-slate-500 dark:text-slate-400 font-bold whitespace-nowrap">
                Période:
              </span>
              {[
                { id: 'all', label: "Tout l'historique" },
                { id: '7days', label: '7 derniers jours' },
                { id: '30days', label: '30 derniers jours' },
                { id: 'month', label: 'Ce mois-ci' },
              ].map((p) => (
                <button
                  key={p.id}
                  id={`revenue-period-filter-${p.id}`}
                  onClick={() => setRevenuePeriodFilter(p.id as any)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer whitespace-nowrap ${
                    revenuePeriodFilter === p.id
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  {p.label}
                </button>
              ))}

              <select
                id="revenue-sort-select"
                value={sortRevenueBy}
                onChange={(e) => setSortRevenueBy(e.target.value as any)}
                className="bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold rounded-xl px-2.5 py-1.5 focus:outline-none cursor-pointer"
              >
                <option value="date-desc">Tri: Date (Récent)</option>
                <option value="date-asc">Tri: Date (Ancien)</option>
                <option value="amount-desc">Tri: Montant ($)</option>
              </select>
            </div>
          </div>

          {/* Daily Revenue Main Table */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-2xs">
            {filteredDailyRevenueRows.length === 0 ? (
              <div className="p-12 text-center space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-400 mx-auto">
                  <BarChart3 className="w-6 h-6" />
                </div>
                <div className="text-sm font-black text-slate-800 dark:text-slate-200">
                  Aucun revenu validé trouvé
                </div>
                <p className="text-xs text-slate-500 max-w-sm mx-auto">
                  {completedDeposits.length === 0
                    ? "Aucune recharge de solde n'a encore été validée dans Firestore."
                    : 'Modifiez la période ou le terme de recherche pour afficher les résultats.'}
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[760px]">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-800 text-[11px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                      <th className="py-3.5 px-4">Date / Jour</th>
                      <th className="py-3.5 px-4 text-center">Dépôts Validés</th>
                      <th className="py-3.5 px-4 text-right">Total USD ($)</th>
                      <th className="py-3.5 px-4 text-right">Total FCFA (FCFA)</th>
                      <th className="py-3.5 px-4 text-right">Panier Moyen</th>
                      <th className="py-3.5 px-4">Moyens de Paiement</th>
                      <th className="py-3.5 px-4 text-center">Détails</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 text-xs">
                    {filteredDailyRevenueRows.map((row) => {
                      const isExpanded = expandedDays.includes(row.dateKey);

                      return (
                        <React.Fragment key={row.dateKey}>
                          <tr
                            className={`hover:bg-slate-50/80 dark:hover:bg-slate-800/50 transition cursor-pointer ${
                              row.isToday
                                ? 'bg-emerald-50/40 dark:bg-emerald-950/20 font-medium'
                                : row.isYesterday
                                ? 'bg-amber-50/30 dark:bg-amber-950/10'
                                : ''
                            }`}
                            onClick={() => toggleDayExpansion(row.dateKey)}
                          >
                            {/* Date */}
                            <td className="py-3.5 px-4">
                              <div className="flex items-center gap-2">
                                <div className="font-bold text-slate-900 dark:text-white">
                                  {row.displayDate}
                                </div>
                                {row.isToday && (
                                  <span className="inline-flex items-center gap-1 bg-emerald-100 dark:bg-emerald-900/80 text-emerald-800 dark:text-emerald-300 text-[10px] font-black px-2 py-0.5 rounded-md border border-emerald-200 dark:border-emerald-700">
                                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                                    Aujourd'hui
                                  </span>
                                )}
                                {row.isYesterday && (
                                  <span className="bg-amber-100 dark:bg-amber-900/80 text-amber-800 dark:text-amber-300 text-[10px] font-black px-2 py-0.5 rounded-md border border-amber-200 dark:border-amber-700">
                                    Hier
                                  </span>
                                )}
                              </div>
                              <div className="text-[10px] text-slate-400 font-mono mt-0.5">
                                {row.dateKey}
                              </div>
                            </td>

                            {/* Dépôts Count */}
                            <td className="py-3.5 px-4 text-center">
                              <span className="inline-flex items-center justify-center min-w-[28px] h-7 px-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 font-black text-xs border border-slate-200 dark:border-slate-700">
                                {row.depositCount}
                              </span>
                            </td>

                            {/* Total USD */}
                            <td className="py-3.5 px-4 text-right font-mono font-bold text-slate-800 dark:text-slate-200">
                              ${row.totalUSD.toFixed(2)}
                            </td>

                            {/* Total FCFA */}
                            <td className="py-3.5 px-4 text-right font-black text-sm text-emerald-600 dark:text-emerald-400">
                              {row.totalFCFA.toLocaleString()} FCFA
                            </td>

                            {/* Panier Moyen */}
                            <td className="py-3.5 px-4 text-right">
                              <div className="font-bold text-slate-800 dark:text-slate-200">
                                {row.averageFCFA.toLocaleString()} FCFA
                              </div>
                              <div className="text-[10px] text-slate-400 font-mono">
                                (${row.averageUSD.toFixed(2)})
                              </div>
                            </td>

                            {/* Moyens de Paiement */}
                            <td className="py-3.5 px-4">
                              <div className="flex flex-wrap gap-1">
                                {row.methodsBreakdown.map((m, idx) => (
                                  <span
                                    key={idx}
                                    className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-[10px] font-bold px-2 py-0.5 rounded-md border border-slate-200 dark:border-slate-700 inline-flex items-center gap-1.5"
                                    title={`${m.method}: ${m.count} dépôts (${m.totalFCFA.toLocaleString()} FCFA)`}
                                  >
                                    <PaymentIcon operator={m.method} className="w-3.5 h-3.5 rounded-xs shrink-0" />
                                    <span>{m.method}</span>
                                    <span className="text-emerald-600 dark:text-emerald-400 font-black">({m.count})</span>
                                  </span>
                                ))}
                              </div>
                            </td>

                            {/* Expand Details Button */}
                            <td className="py-3.5 px-4 text-center">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  toggleDayExpansion(row.dateKey);
                                }}
                                className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition cursor-pointer inline-flex items-center gap-1 text-[11px] font-bold"
                              >
                                {isExpanded ? (
                                  <>
                                    <ChevronUp className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                                    <span className="hidden sm:inline">Masquer</span>
                                  </>
                                ) : (
                                  <>
                                    <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                                    <span className="hidden sm:inline">Détails ({row.depositCount})</span>
                                  </>
                                )}
                              </button>
                            </td>
                          </tr>

                          {/* Collapsible Sub-Table for day's deposits */}
                          {isExpanded && (
                            <tr className="bg-slate-50/90 dark:bg-slate-950/60 border-y border-slate-200 dark:border-slate-800">
                              <td colSpan={7} className="p-4 sm:p-5">
                                <div className="space-y-3">
                                  <div className="flex items-center justify-between">
                                    <div className="text-xs font-black text-slate-900 dark:text-white flex items-center gap-2">
                                      <Layers className="w-4 h-4 text-emerald-500" />
                                      <span>
                                        Détail des {row.transactions.length} dépôt{row.transactions.length > 1 ? 's' : ''} validé{row.transactions.length > 1 ? 's' : ''} du {row.displayDate}
                                      </span>
                                    </div>
                                    <div className="text-xs font-bold text-emerald-600 dark:text-emerald-400">
                                      Total de la journée : {row.totalFCFA.toLocaleString()} FCFA (${row.totalUSD.toFixed(2)})
                                    </div>
                                  </div>

                                  <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-2xs">
                                    <table className="w-full text-left text-xs">
                                      <thead className="bg-slate-100/70 dark:bg-slate-800/80 text-[10px] text-slate-500 dark:text-slate-400 uppercase font-black">
                                        <tr>
                                          <th className="py-2.5 px-3">Heure</th>
                                          <th className="py-2.5 px-3">Réf / Facture</th>
                                          <th className="py-2.5 px-3">Client</th>
                                          <th className="py-2.5 px-3">Moyen & Téléphone</th>
                                          <th className="py-2.5 px-3 text-right">Montant USD</th>
                                          <th className="py-2.5 px-3 text-right">Montant FCFA</th>
                                          <th className="py-2.5 px-3">Notes / Réf Opérateur</th>
                                        </tr>
                                      </thead>
                                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                                        {row.transactions.map((tx) => {
                                          const txTime = new Date(tx.validatedAt || tx.date);
                                          const timeFormatted = !isNaN(txTime.getTime())
                                            ? txTime.toLocaleTimeString('fr-FR', {
                                                hour: '2-digit',
                                                minute: '2-digit',
                                              })
                                            : '--:--';
                                          const fcfa = Math.round(tx.amountUSD * 600);

                                          return (
                                            <tr
                                              key={tx.id}
                                              className="hover:bg-slate-50/50 dark:hover:bg-slate-800/40"
                                            >
                                              <td className="py-2.5 px-3 font-mono text-[11px] text-slate-500">
                                                {timeFormatted}
                                              </td>
                                              <td className="py-2.5 px-3">
                                                <span className="font-mono text-[11px] font-bold text-indigo-600 dark:text-indigo-400">
                                                  {tx.invoiceNumber || tx.id.substring(0, 10)}
                                                </span>
                                              </td>
                                              <td className="py-2.5 px-3">
                                                <div className="font-bold text-slate-900 dark:text-white truncate max-w-[180px]">
                                                  {tx.userEmail || 'Client'}
                                                </div>
                                                {tx.userId && (
                                                  <div className="text-[10px] text-slate-400 font-mono">
                                                    UID: {tx.userId.substring(0, 8)}...
                                                  </div>
                                                )}
                                              </td>
                                              <td className="py-2.5 px-3">
                                                <div className="font-bold text-slate-800 dark:text-slate-200">
                                                  {tx.method}
                                                </div>
                                                {tx.phoneNumber && (
                                                  <div className="text-[10px] text-slate-500 font-mono">
                                                    {tx.phoneNumber}
                                                  </div>
                                                )}
                                              </td>
                                              <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-800 dark:text-slate-200">
                                                ${tx.amountUSD.toFixed(2)}
                                              </td>
                                              <td className="py-2.5 px-3 text-right font-black text-emerald-600 dark:text-emerald-400">
                                                {fcfa.toLocaleString()} FCFA
                                              </td>
                                              <td className="py-2.5 px-3 text-[11px] text-slate-500 max-w-xs truncate">
                                                {tx.notes || tx.validatedBy || 'Dépôt validé en trésorerie'}
                                              </td>
                                            </tr>
                                          );
                                        })}
                                      </tbody>
                                    </table>
                                  </div>
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </tbody>
                  {/* Totals Footer */}
                  <tfoot>
                    <tr className="bg-slate-100 dark:bg-slate-800/90 font-black text-slate-900 dark:text-white text-xs border-t-2 border-slate-300 dark:border-slate-700">
                      <td className="py-3 px-4">
                        TOTAL ({filteredDailyRevenueRows.length} jour{filteredDailyRevenueRows.length > 1 ? 's' : ''})
                      </td>
                      <td className="py-3 px-4 text-center">
                        {filteredDailyRevenueRows.reduce((sum, r) => sum + r.depositCount, 0)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono">
                        ${filteredDailyRevenueRows.reduce((sum, r) => sum + r.totalUSD, 0).toFixed(2)}
                      </td>
                      <td className="py-3 px-4 text-right text-emerald-600 dark:text-emerald-400 text-sm">
                        {filteredDailyRevenueRows
                          .reduce((sum, r) => sum + r.totalFCFA, 0)
                          .toLocaleString()}{' '}
                        FCFA
                      </td>
                      <td className="py-3 px-4 text-right">
                        {filteredDailyRevenueRows.length > 0
                          ? Math.round(
                              filteredDailyRevenueRows.reduce((sum, r) => sum + r.totalFCFA, 0) /
                                Math.max(
                                  1,
                                  filteredDailyRevenueRows.reduce((sum, r) => sum + r.depositCount, 0)
                                )
                            ).toLocaleString()
                          : 0}{' '}
                        FCFA
                      </td>
                      <td colSpan={2} className="py-3 px-4 text-slate-500 text-[11px] font-normal">
                        Calculé d'après les transactions Firestore validées
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
      {activeAdminTab === 'tickets' && (
        <div className="space-y-5">
          {/* BARRE DE VALIDATION RAPIDE DES PAIEMENTS POUR ADMIN ADJOINT & SUPPORT */}
          <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-purple-950 rounded-2xl border border-indigo-500/30 p-4 sm:p-5 text-white shadow-md space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center text-emerald-400 shrink-0">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-sm sm:text-base font-black text-white">
                      Validation Rapide des Paiements (Support & Admin Adjoint)
                    </h3>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-400 text-slate-950">
                      {pendingCount} en attente
                    </span>
                  </div>
                  <p className="text-xs text-slate-300 mt-0.5">
                    Validez et créditez directement les paiements Mobile Money / Cartes des clients sans quitter l'onglet Support.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => setActiveAdminTab('deposits')}
                  className="px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-black text-xs transition cursor-pointer flex items-center gap-1.5 shadow-xs active:scale-95"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Toutes les Recharges ({pendingCount})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveAdminTab('users')}
                  className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white font-bold text-xs border border-white/15 transition cursor-pointer flex items-center gap-1.5 active:scale-95"
                >
                  <Crown className="w-3.5 h-3.5 text-amber-300" />
                  <span>Valider VIP</span>
                </button>
              </div>
            </div>

            {/* Liste rapide des paiements en attente directement dans l'onglet Support */}
            {transactions.filter((t) => t.status === 'Pending').length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-white/10">
                {transactions
                  .filter((t) => t.status === 'Pending')
                  .slice(0, 6)
                  .map((txn) => {
                    const amountUSD = Math.abs(txn.amountUSD || 0);
                    const amountFCFA = txn.amountFCFA || Math.round(amountUSD * 600);
                    return (
                      <div
                        key={`support-fast-val-${txn.id}`}
                        className="bg-slate-900/90 border border-emerald-500/30 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-black text-emerald-400">
                              {amountFCFA.toLocaleString()} FCFA (${amountUSD.toFixed(2)})
                            </span>
                            <span className="text-[10px] font-mono bg-white/10 px-1.5 py-0.5 rounded text-amber-300 font-bold">
                              {txn.id}
                            </span>
                          </div>
                          <div className="text-[11px] text-white font-bold truncate">
                            {txn.senderFullName || txn.cardholderName || txn.userEmail || 'Client ThiBoost'}
                            {txn.phoneNumber ? ` • 📱 ${txn.phoneNumber}` : ''}
                          </div>
                          <div className="text-[10px] text-slate-400 truncate">
                            {txn.method} {txn.userEmail ? `(${txn.userEmail})` : ''}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setActionTxn(txn);
                              setActionType('validate');
                              setCustomCreditUSD(String(amountUSD));
                              setTargetCreditEmail(txn.userEmail || '');
                              setSendConfirmationEmail(true);
                              setAdminNote('Paiement validé rapidement depuis l’onglet Support.');
                            }}
                            className="px-3 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs transition active:scale-95 cursor-pointer flex items-center gap-1 shadow-xs"
                          >
                            <Check className="w-3.5 h-3.5 stroke-[3]" />
                            <span>Valider Paiement</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setActionTxn(txn);
                              setActionType('reject');
                              setAdminNote('Paiement non reçu après vérification support.');
                            }}
                            className="p-2 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 border border-rose-400/30 text-xs font-bold transition cursor-pointer"
                            title="Rejeter cette demande"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
              </div>
            ) : (
              <div className="text-xs text-emerald-300 bg-white/5 border border-white/10 rounded-xl px-3.5 py-2 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>Aucun paiement en attente de validation actuellement. Vous pouvez aussi créditer directement un client depuis son ticket ci-dessous.</span>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Tickets Sidebar List */}
          <div className="lg:col-span-5 space-y-4">
            <div className="bg-white p-3 rounded-2xl border border-slate-200 shadow-2xs space-y-3">
              <div className="relative">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  placeholder="Rechercher ticket..."
                  value={searchTicket}
                  onChange={(e) => setSearchTicket(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-8.5 pr-3 py-1.5 text-xs text-slate-800 font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
                {(['ALL', 'Open', 'Answered', 'Closed'] as const).map((st) => (
                  <button
                    key={st}
                    onClick={() => setTicketStatusFilter(st)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold transition cursor-pointer whitespace-nowrap ${
                      ticketStatusFilter === st
                        ? 'bg-indigo-600 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {st === 'ALL'
                      ? 'Tous'
                      : st === 'Open'
                      ? `Ouverts (${openTicketsCount})`
                      : st === 'Answered'
                      ? 'Répondus'
                      : 'Fermés'}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2 max-h-[600px] overflow-y-auto pr-1">
              {tickets
                .filter((t) => {
                  const match =
                    t.subject.toLowerCase().includes(searchTicket.toLowerCase()) ||
                    (t.userEmail && t.userEmail.toLowerCase().includes(searchTicket.toLowerCase())) ||
                    t.id.toLowerCase().includes(searchTicket.toLowerCase());
                  if (ticketStatusFilter === 'ALL') return match;
                  return match && t.status === ticketStatusFilter;
                })
                .map((ticket) => {
                  const isSelected = selectedTicket?.id === ticket.id;
                  const lastMsg = ticket.messages[ticket.messages.length - 1];
                  const userPendingTxn = transactions.find(
                    (tx) =>
                      tx.status === 'Pending' &&
                      ((ticket.userId && tx.userId === ticket.userId) ||
                        (ticket.userEmail &&
                          tx.userEmail &&
                          tx.userEmail.toLowerCase() === ticket.userEmail.toLowerCase()))
                  );

                  return (
                    <div
                      key={ticket.id}
                      onClick={() => setSelectedTicket(ticket)}
                      className={`p-4 rounded-2xl border transition cursor-pointer space-y-2 ${
                        isSelected
                          ? 'bg-indigo-50/90 border-indigo-300 shadow-sm'
                          : 'bg-white hover:bg-slate-50 border-slate-200 shadow-2xs'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1 flex-wrap">
                        <span className="font-mono text-[11px] font-bold text-slate-500">
                          {ticket.id}
                        </span>
                        <div className="flex items-center gap-1.5">
                          {userPendingTxn && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedTicket(ticket);
                                setActionTxn(userPendingTxn);
                                setActionType('validate');
                                setCustomCreditUSD(String(Math.abs(userPendingTxn.amountUSD)));
                                setTargetCreditEmail(userPendingTxn.userEmail || ticket.userEmail || '');
                                setSendConfirmationEmail(true);
                                setAdminNote(`Paiement validé via Ticket Support #${ticket.id}`);
                              }}
                              className="px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-600 hover:bg-emerald-700 text-white shadow-2xs flex items-center gap-1 cursor-pointer"
                              title="Valider immédiatement le paiement en attente de ce client"
                            >
                              <Check className="w-3 h-3 stroke-[3]" />
                              <span>Valider Paiement</span>
                            </button>
                          )}
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                              ticket.status === 'Open'
                                ? 'bg-rose-100 text-rose-800'
                                : ticket.status === 'Answered'
                                ? 'bg-indigo-100 text-indigo-800'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {ticket.status === 'Open'
                              ? 'Ouvert'
                              : ticket.status === 'Answered'
                              ? 'Répondu'
                              : 'Fermé'}
                          </span>
                        </div>
                      </div>

                      <h4 className="text-xs font-black text-slate-900 line-clamp-1">
                        {ticket.subject}
                      </h4>

                      <p className="text-[11px] text-slate-500 line-clamp-2">
                        {lastMsg ? lastMsg.text : 'Pas de message.'}
                      </p>

                      <div className="flex items-center justify-between text-[10px] text-slate-400 pt-1 border-t border-slate-100">
                        <span>{ticket.userEmail || 'Client'}</span>
                        <span>{new Date(ticket.createdAt).toLocaleDateString('fr-FR')}</span>
                      </div>
                    </div>
                  );
                })}
            </div>
          </div>

          {/* Ticket Detail & Reply Panel */}
          <div className="lg:col-span-7">
            {selectedTicket ? (
              <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs flex flex-col h-[650px] overflow-hidden">
                {/* Header */}
                <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/50">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono text-xs font-black text-indigo-600">
                        {selectedTicket.id}
                      </span>
                      <span className="text-xs px-2 py-0.5 rounded bg-slate-200 text-slate-800 font-bold">
                        {selectedTicket.category}
                      </span>
                      {selectedTicket.orderId && (
                        <span className="text-[11px] text-slate-500 font-mono">
                          Commande #{selectedTicket.orderId}
                        </span>
                      )}
                    </div>
                    <h3 className="text-sm font-black text-slate-900 mt-1">
                      {selectedTicket.subject}
                    </h3>
                  </div>

                  {/* Quick Payment Validation Button & Status Toggle Dropdown */}
                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={() => {
                        const matchingPending = transactions.find(
                          (tx) =>
                            tx.status === 'Pending' &&
                            ((selectedTicket.userId && tx.userId === selectedTicket.userId) ||
                              (selectedTicket.userEmail &&
                                tx.userEmail &&
                                tx.userEmail.toLowerCase() === selectedTicket.userEmail.toLowerCase()))
                        );
                        const fallbackPending = matchingPending || transactions.find((tx) => tx.status === 'Pending');
                        if (fallbackPending) {
                          setActionTxn(fallbackPending);
                          setActionType('validate');
                          setCustomCreditUSD(String(Math.abs(fallbackPending.amountUSD)));
                          setTargetCreditEmail(fallbackPending.userEmail || selectedTicket.userEmail || '');
                          setSendConfirmationEmail(true);
                          setAdminNote(`Paiement validé rapidement depuis le Ticket Support #${selectedTicket.id}`);
                        } else {
                          const matchedUser = usersList.find(
                            (u) =>
                              (selectedTicket.userId && u.uid === selectedTicket.userId) ||
                              (selectedTicket.userEmail &&
                                u.email &&
                                u.email.toLowerCase() === selectedTicket.userEmail.toLowerCase())
                          );
                          if (matchedUser) {
                            setCreditModalUser(matchedUser);
                            setCreditModalAmount('10');
                            setCreditModalNote(`Validation paiement rapide via Support Ticket #${selectedTicket.id}`);
                          } else {
                            setCreditModalUser({
                              uid: selectedTicket.userId || `user_${Date.now()}`,
                              email: selectedTicket.userEmail || 'client@thiboost.online',
                              displayName: selectedTicket.userEmail || 'Client Support',
                              role: 'user',
                              walletBalanceUSD: 0,
                              createdAt: new Date().toISOString(),
                            });
                            setCreditModalAmount('10');
                            setCreditModalNote(`Validation paiement rapide via Support Ticket #${selectedTicket.id}`);
                          }
                        }
                      }}
                      className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black shadow-xs transition active:scale-95 cursor-pointer flex items-center gap-1.5"
                      title="Valider un paiement ou créditer immédiatement ce client"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Valider Paiement</span>
                    </button>

                    <select
                      value={selectedTicket.status}
                      onChange={(e) =>
                        handleUpdateTicketStatus(
                          selectedTicket.id,
                          e.target.value as 'Open' | 'Answered' | 'Closed'
                        )
                      }
                      className="text-xs font-bold bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer"
                    >
                      <option value="Open">Statut: Ouvert</option>
                      <option value="Answered">Statut: Répondu</option>
                      <option value="Closed">Statut: Fermé</option>
                    </select>
                  </div>
                </div>

                {/* Messages Feed */}
                <div className="flex-1 p-4 overflow-y-auto space-y-3 bg-slate-50/30">
                  {selectedTicket.messages.map((m) => {
                    const isSupport = m.sender === 'support';
                    return (
                      <div
                        key={m.id}
                        className={`flex flex-col ${isSupport ? 'items-end' : 'items-start'}`}
                      >
                        <div className="text-[10px] text-slate-400 mb-0.5 px-1 font-semibold">
                          {m.senderName || (isSupport ? 'Support ThiBoost' : 'Client')} •{' '}
                          {new Date(m.timestamp).toLocaleTimeString('fr-FR', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </div>
                        <div
                          className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-xs leading-relaxed ${
                            isSupport
                              ? 'bg-indigo-600 text-white rounded-tr-xs shadow-xs'
                              : 'bg-white border border-slate-200 text-slate-800 rounded-tl-xs shadow-xs'
                          }`}
                        >
                          {m.text}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Quick Templates & Reply Box */}
                <div className="p-3.5 border-t border-slate-200 bg-white space-y-2">
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-[11px]">
                    <span className="text-slate-400 font-bold whitespace-nowrap">Réponses rapides:</span>
                    <button
                      type="button"
                      onClick={() =>
                        setAdminReplyText(
                          'Bonjour, votre recharge a bien été vérifiée et votre solde a été crédité avec succès ! Merci de votre confiance.'
                        )
                      }
                      className="px-2 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold whitespace-nowrap cursor-pointer"
                    >
                      ✅ Recharge validée
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setAdminReplyText(
                          'Bonjour, votre commande est actuellement en cours de traitement automatique par nos serveurs haute performance. Tout est en ordre !'
                        )
                      }
                      className="px-2 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold whitespace-nowrap cursor-pointer"
                    >
                      🚀 Commande en cours
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setAdminReplyText(
                          'Bonjour, le réapprovisionnement (Refill) a été déclenché avec succès. Vos statistiques vont remonter dans les prochaines minutes.'
                        )
                      }
                      className="px-2 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold whitespace-nowrap cursor-pointer"
                    >
                      🔄 Refill effectué
                    </button>
                  </div>

                  <form onSubmit={handleSendAdminReply} className="flex gap-2">
                    <textarea
                      rows={2}
                      placeholder="Écrire la réponse officielle du support..."
                      value={adminReplyText}
                      onChange={(e) => setAdminReplyText(e.target.value)}
                      className="flex-1 bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-xs text-slate-800 font-medium focus:ring-2 focus:ring-indigo-500 focus:outline-none resize-none"
                    />
                    <button
                      type="submit"
                      disabled={sendingReply || !adminReplyText.trim()}
                      className="px-4 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-xl shadow-xs flex items-center justify-center gap-1.5 transition active:scale-95 cursor-pointer disabled:opacity-50"
                    >
                      {sendingReply ? (
                        <RefreshCw className="w-4 h-4 animate-spin" />
                      ) : (
                        <>
                          <Send className="w-4 h-4" />
                          <span>Envoyer</span>
                        </>
                      )}
                    </button>
                  </form>
                </div>
              </div>
            ) : (
              <div className="h-[600px] bg-white rounded-2xl border border-slate-200 shadow-2xs flex flex-col items-center justify-center p-8 text-center text-slate-400 space-y-3">
                <div className="w-14 h-14 rounded-2xl bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-500">
                  <LifeBuoy className="w-7 h-7" />
                </div>
                <h3 className="font-bold text-slate-800">Sélectionnez un ticket de support</h3>
                <p className="text-xs text-slate-500 max-w-sm">
                  Choisissez une conversation dans la liste de gauche pour consulter l'historique et répondre directement au client.
                </p>
              </div>
            )}
          </div>
          </div>
        </div>
      )}

      {/* TAB 3: GESTION DES UTILISATEURS, CLUB VIP & ADMINS ADJOINTS */}
      {activeAdminTab === 'users' && (
        <div className="space-y-5">
          {/* SECTION EXCLUSIVE ADMIN PRINCIPAL : GESTION DES ADMINS ADJOINTS */}
          {isSuperAdmin && (
            <div className="bg-gradient-to-br from-slate-900 via-indigo-950 to-purple-950 rounded-3xl border border-indigo-500/30 p-5 sm:p-6 text-white shadow-xl space-y-5">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-white/10 pb-4">
                <div className="space-y-1">
                  <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full bg-purple-500/20 border border-purple-400/30 text-purple-200 text-[10px] font-black uppercase tracking-wider">
                    <ShieldCheck className="w-3.5 h-3.5 text-amber-300" />
                    <span>Privilège Exclusif Admin Principal</span>
                  </div>
                  <h3 className="text-base sm:text-lg font-black text-white flex items-center gap-2">
                    <span>Gestion des Admins Adjoints (Validation Paiements & VIP)</span>
                    <span className="bg-amber-400 text-slate-950 text-[11px] font-black px-2 py-0.5 rounded-full">
                      {usersList.filter((u) => u.role === 'sub_admin').length} Actif(s)
                    </span>
                  </h3>
                  <p className="text-xs text-slate-300 max-w-2xl">
                    Ajoutez ou retirez à tout moment un <strong>Admin Adjoint</strong>. Un Admin Adjoint peut accéder au panneau d'administration pour <strong>valider les paiements Mobile Money / Cartes</strong> et <strong>activer/retirer le statut VIP</strong> des clients, sans avoir accès à vos clés API ni pouvoir nommer d'autres administrateurs.
                  </p>
                </div>
              </div>

              {/* Formulaire d'ajout rapide d'un Admin Adjoint par Email ou Téléphone */}
              <form onSubmit={handleAddSubAdminByContact} className="grid grid-cols-1 sm:grid-cols-12 gap-3 bg-white/5 p-3.5 rounded-2xl border border-white/10">
                <div className="sm:col-span-5">
                  <label className="block text-[10px] font-bold uppercase text-indigo-200 mb-1">
                    Email ou Numéro Mobile de l'Admin Adjoint :
                  </label>
                  <input
                    type="text"
                    required
                    value={newSubAdminContact}
                    onChange={(e) => setNewSubAdminContact(e.target.value)}
                    placeholder="Ex: adjoint@gmail.com ou +237690000000"
                    className="w-full bg-slate-900/90 border border-slate-700 rounded-xl px-3.5 py-2 text-xs text-white placeholder-slate-400 font-semibold focus:outline-none focus:ring-2 focus:ring-amber-400"
                  />
                </div>
                <div className="sm:col-span-4">
                  <label className="block text-[10px] font-bold uppercase text-indigo-200 mb-1">
                    Nom / Fonction (Optionnel) :
                  </label>
                  <input
                    type="text"
                    value={newSubAdminName}
                    onChange={(e) => setNewSubAdminName(e.target.value)}
                    placeholder="Ex: Agent Trésorerie & VIP"
                    className="w-full bg-slate-900/90 border border-slate-700 rounded-xl px-3.5 py-2 text-xs text-white placeholder-slate-400 font-semibold focus:outline-none focus:ring-2 focus:ring-amber-400"
                  />
                </div>
                <div className="sm:col-span-3 flex items-end">
                  <button
                    type="submit"
                    disabled={addingSubAdmin || !newSubAdminContact.trim()}
                    className="w-full py-2 px-4 rounded-xl bg-gradient-to-r from-amber-400 to-yellow-500 hover:from-amber-500 hover:to-yellow-600 text-slate-950 font-black text-xs shadow-md transition active:scale-95 cursor-pointer disabled:opacity-50 flex items-center justify-center gap-1.5"
                  >
                    {addingSubAdmin ? (
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <ShieldCheck className="w-4 h-4" />
                    )}
                    <span>Nommer Admin Adjoint</span>
                  </button>
                </div>
              </form>

              {/* Liste des Admins Adjoints actifs */}
              {usersList.filter((u) => u.role === 'sub_admin').length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {usersList
                    .filter((u) => u.role === 'sub_admin')
                    .map((sub) => (
                      <div
                        key={`subadmin-card-${sub.uid}`}
                        className="flex items-center justify-between gap-3 bg-slate-900/80 border border-purple-400/30 rounded-2xl p-3.5"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-purple-600 to-indigo-500 flex items-center justify-center text-white font-black text-xs shrink-0">
                            🛡️
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs font-black text-white truncate flex items-center gap-1.5">
                              <span>{sub.displayName || 'Admin Adjoint'}</span>
                              <span className="text-[9px] bg-purple-500/30 text-purple-200 border border-purple-400/40 px-1.5 py-0.2 rounded font-bold">
                                Paiements & VIP
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-300 font-mono truncate">
                              {sub.phoneNumber || sub.email || sub.uid}
                            </div>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleToggleSubAdmin(sub)}
                          disabled={togglingSubAdminUid === sub.uid}
                          className="px-3 py-1.5 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 border border-rose-400/40 text-[11px] font-bold transition active:scale-95 cursor-pointer flex items-center gap-1 shrink-0"
                        >
                          {togglingSubAdminUid === sub.uid ? (
                            <RefreshCw className="w-3 h-3 animate-spin" />
                          ) : (
                            <X className="w-3.5 h-3.5" />
                          )}
                          <span>Retirer Adjoint</span>
                        </button>
                      </div>
                    ))}
                </div>
              ) : (
                <div className="text-xs text-indigo-200/80 bg-white/5 rounded-xl px-4 py-2.5 border border-white/10 flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-amber-300 shrink-0" />
                  <span>
                    Aucun Admin Adjoint actif pour le moment. Utilisez le formulaire ci-dessus ou cliquez sur <strong>« Nommer Admin Adjoint »</strong> sur n'importe quel utilisateur dans le tableau ci-dessous.
                  </span>
                </div>
              )}
            </div>
          )}

          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden space-y-0">
          {/* Header & Controls */}
          <div className="p-4 border-b border-slate-200 flex flex-col md:flex-row items-start md:items-center justify-between gap-3 bg-gradient-to-r from-slate-50 via-white to-amber-50/40">
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="font-black text-slate-900 text-sm flex items-center gap-1.5">
                  <Users className="w-4 h-4 text-indigo-600" />
                  <span>Répertoire Utilisateurs, Club VIP & Équipe</span>
                </h3>
                <span className="bg-amber-100 text-amber-900 font-extrabold text-[10px] px-2 py-0.5 rounded-full border border-amber-300">
                  {usersList.filter((u) => u.isVIP).length} VIP Privilégiés
                </span>
                <span className="bg-purple-100 text-purple-900 font-extrabold text-[10px] px-2 py-0.5 rounded-full border border-purple-300">
                  {usersList.filter((u) => u.role === 'sub_admin').length} Admin(s) Adjoint(s)
                </span>
              </div>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {isSuperAdmin
                  ? 'Attribuez ou retirez le statut VIP (-25%) et nommez/retirez vos Admins Adjoints en 1 clic.'
                  : 'Attribuez ou retirez manuellement le statut VIP et créditez les comptes clients.'}
              </p>
            </div>

            <div className="flex items-center gap-2 w-full md:w-auto">
              <div className="relative flex-1 md:w-56">
                <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  placeholder="Nom, email, tél ou ID..."
                  value={searchUser}
                  onChange={(e) => setSearchUser(e.target.value)}
                  className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                />
              </div>

              <select
                value={userVipFilter}
                onChange={(e) => setUserVipFilter(e.target.value as 'ALL' | 'VIP' | 'SUB_ADMIN' | 'REGULAR')}
                className="text-xs font-bold bg-white border border-slate-200 rounded-xl px-2.5 py-1.5 focus:ring-2 focus:ring-indigo-500 cursor-pointer"
              >
                <option value="ALL">Tous ({usersList.length})</option>
                <option value="VIP">👑 VIP Uniquement</option>
                <option value="SUB_ADMIN">🛡️ Admins Adjoints</option>
                <option value="REGULAR">Clients Standards</option>
              </select>

              <button
                type="button"
                onClick={() => setIsCreateUserModalOpen(true)}
                className="text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-black px-3.5 py-1.5 rounded-xl shadow-xs flex items-center gap-1.5 transition active:scale-95 cursor-pointer whitespace-nowrap"
                title="Créer manuellement un nouveau compte utilisateur"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Ajouter un utilisateur</span>
              </button>

              {isSuperAdmin && (
                <button
                  type="button"
                  onClick={handleClearAllUsers}
                  disabled={clearingAllUsers}
                  className="text-xs bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-300 font-bold px-3 py-1.5 rounded-xl flex items-center gap-1.5 transition active:scale-95 cursor-pointer whitespace-nowrap disabled:opacity-50"
                  title="Vider tous les comptes utilisateurs de test (préserve +237 681 356 639)"
                >
                  {clearingAllUsers ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Trash2 className="w-3.5 h-3.5 text-rose-600" />
                  )}
                  <span>Vider les utilisateurs</span>
                </button>
              )}

              <button
                onClick={fetchUsersList}
                className="text-xs bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold p-2 rounded-xl flex items-center justify-center transition cursor-pointer"
                title="Rafraîchir les utilisateurs"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Users Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase text-[10px] tracking-wider">
                  <th className="py-3.5 px-4">Utilisateur</th>
                  <th className="py-3.5 px-4">Contact (Mobile / Email)</th>
                  <th className="py-3.5 px-4">Rôle</th>
                  <th className="py-3.5 px-4">Statut Club VIP</th>
                  <th className="py-3.5 px-4">Solde USD</th>
                  <th className="py-3.5 px-4">Essai Gratuit</th>
                  <th className="py-3.5 px-4">Inscrit le</th>
                  <th className="py-3.5 px-4 text-right">Actions (Solde, VIP & Rôle)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {usersList
                  .filter((u) => {
                    const matchSearch =
                      (u.displayName && u.displayName.toLowerCase().includes(searchUser.toLowerCase())) ||
                      (u.email && u.email.toLowerCase().includes(searchUser.toLowerCase())) ||
                      (u.phoneNumber && u.phoneNumber.toLowerCase().includes(searchUser.toLowerCase())) ||
                      u.uid.toLowerCase().includes(searchUser.toLowerCase());
                    if (userVipFilter === 'VIP') return matchSearch && u.isVIP;
                    if (userVipFilter === 'SUB_ADMIN') return matchSearch && u.role === 'sub_admin';
                    if (userVipFilter === 'REGULAR') return matchSearch && !u.isVIP && u.role === 'user';
                    return matchSearch;
                  })
                  .map((u) => {
                    const isVIP = !!u.isVIP;
                    const isToggling = togglingVipUid === u.uid;
                    const isUserSuperAdmin = isSuperAdminAccount(u);
                    const isUserSubAdmin = !isUserSuperAdmin && u.role === 'sub_admin';
                    const isTogglingSub = togglingSubAdminUid === u.uid;

                    return (
                      <tr
                        key={u.uid}
                        className={`transition ${
                          isUserSubAdmin
                            ? 'bg-purple-50/40 hover:bg-purple-50/70'
                            : isVIP
                            ? 'bg-amber-50/40 hover:bg-amber-50/70'
                            : 'hover:bg-slate-50/80'
                        }`}
                      >
                        <td className="py-3.5 px-4">
                          <div className="font-bold text-slate-900 flex items-center gap-1.5">
                            <span>{u.displayName || 'Utilisateur'}</span>
                            {isVIP && (
                              <span className="text-amber-500" title="Membre VIP Club">
                                👑
                              </span>
                            )}
                            {isUserSubAdmin && (
                              <span className="text-purple-600" title="Admin Adjoint (Paiements & VIP)">
                                🛡️
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] font-mono text-slate-400 truncate max-w-[120px]">
                            {u.uid}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 font-mono text-slate-600">
                          {u.phoneNumber ? (
                            <div className="flex flex-col">
                              <span className="font-bold text-slate-900 flex items-center gap-1">
                                <span>📱 {u.phoneNumber}</span>
                              </span>
                              <span className="text-[10px] text-emerald-600 font-semibold">Compte Données</span>
                            </div>
                          ) : (
                            <span>{u.email || 'N/A'}</span>
                          )}
                        </td>
                        <td className="py-3.5 px-4">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                              isUserSuperAdmin
                                ? 'bg-purple-100 text-purple-800 border border-purple-200'
                                : isUserSubAdmin
                                ? 'bg-indigo-100 text-indigo-800 border border-indigo-300'
                                : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {isUserSuperAdmin
                              ? '👑 Admin Principal'
                              : isUserSubAdmin
                              ? '🛡️ Admin Adjoint'
                              : 'Client'}
                          </span>
                        </td>
                        <td className="py-3.5 px-4">
                          {isVIP ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-black bg-gradient-to-r from-amber-400 to-yellow-500 text-slate-950 shadow-2xs border border-amber-300">
                              <Crown className="w-3 h-3 text-slate-950 fill-slate-950" />
                              <span>VIP Club (-25%)</span>
                            </span>
                          ) : (
                            <span className="text-[10px] font-semibold text-slate-500 bg-slate-100 px-2 py-0.5 rounded">
                              Standard
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-black text-emerald-600">
                              ${u.walletBalanceUSD?.toFixed(2) || '0.00'} USD
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setCreditModalUser(u);
                                setCreditModalAmount('10');
                                setCreditModalNote('Crédit direct administrateur');
                              }}
                              className="px-2 py-0.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-lg text-[10px] font-black transition active:scale-95 cursor-pointer flex items-center gap-1 shadow-2xs"
                              title="Créditer manuellement ce compte"
                            >
                              <Plus className="w-3 h-3" />
                              <span>Créditer</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteUserBalance(u)}
                              disabled={deletingBalanceUid === u.uid}
                              className="px-2 py-0.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg text-[10px] font-bold transition active:scale-95 cursor-pointer flex items-center gap-1 shadow-2xs disabled:opacity-40"
                              title="Supprimer et remettre le solde à 0.00 USD"
                            >
                              {deletingBalanceUid === u.uid ? (
                                <RefreshCw className="w-3 h-3 animate-spin" />
                              ) : (
                                <Trash2 className="w-3 h-3" />
                              )}
                              <span>Vider</span>
                            </button>
                          </div>
                        </td>
                        <td className="py-3.5 px-4">
                          {u.hasClaimedFbTrial ? (
                            <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded">
                              Déjà Réclamé
                            </span>
                          ) : (
                            <span className="text-[10px] font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded">
                              Disponible
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-slate-500 text-[11px]">
                          {new Date(u.createdAt).toLocaleDateString('fr-FR')}
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <div className="flex items-center justify-end gap-1.5 flex-wrap">
                            <button
                              type="button"
                              onClick={() => {
                                setCreditModalUser(u);
                                setCreditModalAmount('10');
                                setCreditModalNote('Crédit direct administrateur');
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-2xs transition active:scale-95 cursor-pointer"
                              title="Ajouter du solde instantanément"
                            >
                              <Wallet className="w-3.5 h-3.5" />
                              <span>+ Créditer</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteUserBalance(u)}
                              disabled={deletingBalanceUid === u.uid}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 shadow-2xs transition active:scale-95 cursor-pointer disabled:opacity-50"
                              title="Supprimer le solde de cet utilisateur (remettre à 0.00 USD)"
                            >
                              {deletingBalanceUid === u.uid ? (
                                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Trash2 className="w-3.5 h-3.5" />
                              )}
                              <span>Supprimer solde</span>
                            </button>
                            <button
                              onClick={() => handleToggleVIP(u)}
                              disabled={isToggling}
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-black transition active:scale-95 cursor-pointer shadow-2xs ${
                                isVIP
                                  ? 'bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200'
                                  : 'bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-600 hover:to-yellow-600 text-slate-950 border border-amber-300'
                              } disabled:opacity-50`}
                            >
                              {isToggling ? (
                                <RefreshCw className="w-3 h-3 animate-spin" />
                              ) : isVIP ? (
                                <>
                                  <X className="w-3 h-3" />
                                  <span>Retirer VIP</span>
                                </>
                              ) : (
                                <>
                                  <Crown className="w-3.5 h-3.5" />
                                  <span>Valider VIP ⭐</span>
                                </>
                              )}
                            </button>

                            {/* Bouton Accès aux Restrictions de Services */}
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedRestrictionUser(u);
                                setActiveAdminTab('service-restrictions');
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold bg-slate-100 hover:bg-rose-50 text-slate-700 hover:text-rose-700 border border-slate-200 hover:border-rose-300 shadow-2xs transition active:scale-95 cursor-pointer"
                              title="Restreindre ou débloquer des services pour cet utilisateur"
                            >
                              <Ban className="w-3.5 h-3.5 text-rose-500" />
                              <span>Restrictions</span>
                              {Array.isArray(u.restrictedServiceIds) && u.restrictedServiceIds.length > 0 && (
                                <span className="text-[10px] bg-rose-600 text-white font-black px-1.5 py-0.2 rounded-full">
                                  {u.restrictedServiceIds.length}
                                </span>
                              )}
                            </button>

                            {/* Bouton Exclusif Admin Principal : Mettre / Retirer Admin Adjoint */}
                            {isSuperAdmin && !isUserSuperAdmin && (
                              <button
                                type="button"
                                onClick={() => handleToggleSubAdmin(u)}
                                disabled={isTogglingSub}
                                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-black transition active:scale-95 cursor-pointer shadow-2xs ${
                                  isUserSubAdmin
                                    ? 'bg-purple-100 hover:bg-rose-100 text-purple-900 hover:text-rose-800 border border-purple-300'
                                    : 'bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200'
                                } disabled:opacity-50`}
                                title={
                                  isUserSubAdmin
                                    ? 'Retirer les droits d’Admin Adjoint'
                                    : 'Nommer comme Admin Adjoint (Validation Paiements & VIP)'
                                }
                              >
                                {isTogglingSub ? (
                                  <RefreshCw className="w-3 h-3 animate-spin" />
                                ) : isUserSubAdmin ? (
                                  <>
                                    <X className="w-3 h-3" />
                                    <span>Retirer Adjoint</span>
                                  </>
                                ) : (
                                  <>
                                    <ShieldCheck className="w-3.5 h-3.5 text-indigo-600" />
                                    <span>Nommer Adjoint 🛡️</span>
                                  </>
                                )}
                              </button>
                            )}

                            {/* Bouton Supprimer Définitivement le Compte */}
                            {!isSuperAdminIdentity(u) && (
                              <button
                                type="button"
                                onClick={() => handleDeleteUser(u)}
                                disabled={deletingUserUid === u.uid}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 shadow-2xs transition active:scale-95 cursor-pointer disabled:opacity-40"
                                title="Supprimer définitivement ce compte de la base de données"
                              >
                                {deletingUserUid === u.uid ? (
                                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <Trash2 className="w-3.5 h-3.5 text-rose-600" />
                                )}
                                <span>Supprimer</span>
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}

                {usersList.filter((u) => {
                  const matchSearch =
                    (u.displayName && u.displayName.toLowerCase().includes(searchUser.toLowerCase())) ||
                    (u.email && u.email.toLowerCase().includes(searchUser.toLowerCase())) ||
                    (u.phoneNumber && u.phoneNumber.toLowerCase().includes(searchUser.toLowerCase())) ||
                    u.uid.toLowerCase().includes(searchUser.toLowerCase());
                  if (userVipFilter === 'VIP') return matchSearch && u.isVIP;
                  if (userVipFilter === 'SUB_ADMIN') return matchSearch && u.role === 'sub_admin';
                  if (userVipFilter === 'REGULAR') return matchSearch && !u.isVIP && u.role === 'user';
                  return matchSearch;
                }).length === 0 && (
                  <tr>
                    <td colSpan={8} className="py-12 text-center text-slate-400">
                      <div className="flex flex-col items-center justify-center gap-2">
                        <Users className="w-8 h-8 text-slate-300 stroke-[1.5]" />
                        <p className="font-bold text-slate-600 text-xs">
                          {usersList.length === 0
                            ? 'Aucun utilisateur enregistré dans Firestore pour l\'instant.'
                            : 'Aucun utilisateur ne correspond à votre filtre de recherche.'}
                        </p>
                        <p className="text-[11px] text-slate-400 max-w-sm">
                          Toutes les créations de compte (Google, SMS, email) et demandes de recharge Mobile Money sont synchronisées en direct avec la base Firestore cloud.
                        </p>
                        <button
                          type="button"
                          onClick={fetchUsersList}
                          className="mt-1 px-3 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold rounded-lg text-xs transition cursor-pointer flex items-center gap-1.5"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          <span>Actualiser la liste</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          </div>
        </div>
      )}

      {/* TAB: SERVICE RESTRICTIONS PER USER */}
      {activeAdminTab === 'service-restrictions' && (
        <div className="space-y-6">
          {/* Header Banner */}
          <div className="bg-gradient-to-r from-slate-900 via-rose-950 to-slate-900 border border-rose-500/30 rounded-3xl p-6 text-white shadow-xl flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-2xl bg-rose-500/20 border border-rose-500/40 flex items-center justify-center text-rose-400 shrink-0 shadow-inner">
                <Ban className="w-6 h-6" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-lg font-black tracking-tight text-white">Contrôle d'Accès & Restrictions de Services</h2>
                  <span className="text-[10px] bg-rose-500 text-white font-extrabold px-2 py-0.5 rounded-full uppercase">
                    Admin Exclusif
                  </span>
                </div>
                <p className="text-xs text-slate-300 mt-1 max-w-2xl leading-relaxed">
                  Restreignez ou débloquez l'accès à des services spécifiques pour chaque utilisateur. Lorsqu'un service est restreint pour un compte, il est automatiquement masqué et inaccessible pour ce client dans le formulaire de commande et dans le catalogue.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <div className="bg-slate-800/80 border border-slate-700 px-4 py-2 rounded-2xl text-right">
                <div className="text-[10px] text-slate-400 font-bold uppercase">Services au Catalogue</div>
                <div className="text-lg font-black text-rose-300 font-mono">{services.length}</div>
              </div>
              <div className="bg-slate-800/80 border border-slate-700 px-4 py-2 rounded-2xl text-right">
                <div className="text-[10px] text-slate-400 font-bold uppercase">Utilisateurs Restreints</div>
                <div className="text-lg font-black text-amber-400 font-mono">
                  {usersList.filter((u) => Array.isArray(u.restrictedServiceIds) && u.restrictedServiceIds.length > 0).length}
                </div>
              </div>
            </div>
          </div>

          {/* Master 2-Column Layout: Left Column = Select User, Right Column = Manage Services */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left Column: User Selector (4 cols) */}
            <div className="lg:col-span-4 bg-white rounded-3xl border border-slate-200 p-5 shadow-xs space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-black text-slate-900 uppercase tracking-wider">
                  <Users className="w-4 h-4 text-indigo-600" />
                  <span>1. Sélectionner l'Utilisateur</span>
                </div>
                <span className="text-[11px] font-bold text-slate-400 font-mono">
                  {usersList.length} comptes
                </span>
              </div>

              {/* User search bar */}
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={restrictionSearchUser}
                  onChange={(e) => setRestrictionSearchUser(e.target.value)}
                  placeholder="Rechercher par nom, email ou tél..."
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-3 py-2 text-xs text-slate-800 font-medium focus:ring-2 focus:ring-rose-500 focus:bg-white focus:outline-none transition"
                />
              </div>

              {/* Users list */}
              <div className="space-y-1.5 max-h-[520px] overflow-y-auto pr-1">
                {usersList
                  .filter((u) => {
                    const q = restrictionSearchUser.toLowerCase().trim();
                    if (!q) return true;
                    return (
                      (u.displayName && u.displayName.toLowerCase().includes(q)) ||
                      (u.email && u.email.toLowerCase().includes(q)) ||
                      (u.phoneNumber && u.phoneNumber.toLowerCase().includes(q)) ||
                      u.uid.toLowerCase().includes(q)
                    );
                  })
                  .map((u) => {
                    const isSelected = selectedRestrictionUser ? isSameUserIdentity(selectedRestrictionUser, u) : false;
                    const restrictedCount = Array.isArray(u.restrictedServiceIds) ? u.restrictedServiceIds.length : 0;
                    const isUserVIP = Boolean(u.isVIP);

                    return (
                      <button
                        key={u.uid}
                        type="button"
                        onClick={() => setSelectedRestrictionUser(u)}
                        className={`w-full text-left p-3 rounded-2xl border transition cursor-pointer flex items-center justify-between gap-2.5 ${
                          isSelected
                            ? 'bg-rose-50 border-rose-400 shadow-xs ring-2 ring-rose-400/20'
                            : 'bg-white hover:bg-slate-50 border-slate-200'
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="font-bold text-xs text-slate-900 truncate">
                              {u.displayName || 'Utilisateur'}
                            </span>
                            {isUserVIP && (
                              <span className="text-[9px] bg-amber-100 text-amber-800 font-black px-1.5 py-0.2 rounded shrink-0">
                                VIP
                              </span>
                            )}
                            {u.role === 'admin' && (
                              <span className="text-[9px] bg-purple-100 text-purple-800 font-black px-1.5 py-0.2 rounded shrink-0">
                                ADMIN
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500 truncate mt-0.5 font-mono">
                            {u.email || u.phoneNumber || u.uid}
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          {restrictedCount > 0 ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-100 text-rose-700 border border-rose-200">
                              <Lock className="w-2.5 h-2.5" />
                              {restrictedCount} bloqué{restrictedCount > 1 ? 's' : ''}
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                              <Unlock className="w-2.5 h-2.5" />
                              Tous actifs
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}
              </div>
            </div>

            {/* Right Column: Manage Services for the Selected User (8 cols) */}
            <div className="lg:col-span-8 bg-white rounded-3xl border border-slate-200 p-6 shadow-xs space-y-5">
              {selectedRestrictionUser ? (
                <>
                  {/* Selected User Header */}
                  <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between pb-4 border-b border-slate-100 gap-3">
                    <div className="flex items-center gap-3">
                      <div className="w-12 h-12 rounded-2xl bg-indigo-50 border border-indigo-200 flex items-center justify-center text-indigo-700 font-black text-lg shrink-0">
                        {selectedRestrictionUser.displayName ? selectedRestrictionUser.displayName.charAt(0).toUpperCase() : 'U'}
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="text-base font-black text-slate-900">
                            {selectedRestrictionUser.displayName || 'Utilisateur sélectionné'}
                          </h3>
                          <span className="text-[10px] font-mono bg-slate-100 px-2 py-0.5 rounded text-slate-600 font-bold">
                            UID: {selectedRestrictionUser.uid.substring(0, 14)}...
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 font-mono mt-0.5">
                          {selectedRestrictionUser.email || selectedRestrictionUser.phoneNumber || 'Sans contact direct'}
                        </p>
                      </div>
                    </div>

                    {/* Stats & Quick Actions */}
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={savingRestrictions}
                        onClick={() => {
                          // Restrict all currently filtered services
                          const currentFilteredIds = services
                            .filter((s) => {
                              const matchPlat = restrictionPlatformFilter === 'all' || s.platform === restrictionPlatformFilter;
                              const matchQ =
                                !restrictionServiceSearch ||
                                s.name.toLowerCase().includes(restrictionServiceSearch.toLowerCase()) ||
                                s.category.toLowerCase().includes(restrictionServiceSearch.toLowerCase()) ||
                                s.id.toString().includes(restrictionServiceSearch);
                              return matchPlat && matchQ;
                            })
                            .map((s) => s.id);
                          handleBulkToggleRestrictions(selectedRestrictionUser, currentFilteredIds, true);
                        }}
                        className="px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold transition cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
                        title="Bloquer tous les services affichés"
                      >
                        <Lock className="w-3.5 h-3.5" />
                        <span>Tout Restreindre</span>
                      </button>

                      <button
                        type="button"
                        disabled={savingRestrictions}
                        onClick={() => {
                          // Unrestrict all services for this user
                          const currentRestricted = Array.isArray(selectedRestrictionUser.restrictedServiceIds) ? selectedRestrictionUser.restrictedServiceIds : [];
                          handleBulkToggleRestrictions(selectedRestrictionUser, currentRestricted, false);
                        }}
                        className="px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-xs font-bold transition cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
                        title="Réautoriser tous les services pour cet utilisateur"
                      >
                        <Unlock className="w-3.5 h-3.5" />
                        <span>Lever les Restrictions</span>
                      </button>
                    </div>
                  </div>

                  {/* Filter & Search Bar */}
                  <div className="flex flex-col sm:flex-row items-center gap-3">
                    <div className="relative flex-1 w-full">
                      <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={restrictionServiceSearch}
                        onChange={(e) => setRestrictionServiceSearch(e.target.value)}
                        placeholder="Filtrer les services par ID, titre, plateforme..."
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-3.5 py-2 text-xs text-slate-800 font-medium focus:ring-2 focus:ring-rose-500 focus:bg-white focus:outline-none transition"
                      />
                    </div>

                    <div className="flex items-center gap-2 w-full sm:w-auto">
                      <Filter className="w-4 h-4 text-slate-400 shrink-0 hidden sm:inline" />
                      <select
                        value={restrictionPlatformFilter}
                        onChange={(e) => setRestrictionPlatformFilter(e.target.value)}
                        className="w-full sm:w-auto bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-700 focus:ring-2 focus:ring-rose-500 focus:outline-none"
                      >
                        <option value="all">Toutes les Plateformes</option>
                        <option value="tiktok">TikTok</option>
                        <option value="instagram">Instagram</option>
                        <option value="facebook">Facebook</option>
                        <option value="youtube">YouTube</option>
                        <option value="telegram">Telegram</option>
                        <option value="whatsapp">WhatsApp</option>
                        <option value="twitter">X (Twitter)</option>
                        <option value="spotify">Spotify</option>
                      </select>
                    </div>
                  </div>

                  {/* Services Table */}
                  <div className="border border-slate-200 rounded-2xl overflow-hidden max-h-[500px] overflow-y-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase font-black text-[10px] sticky top-0 z-10">
                        <tr>
                          <th className="py-2.5 px-3">ID</th>
                          <th className="py-2.5 px-3">Service</th>
                          <th className="py-2.5 px-3">Plateforme</th>
                          <th className="py-2.5 px-3">Tarif / 1k</th>
                          <th className="py-2.5 px-3 text-center">Statut d'Accès</th>
                          <th className="py-2.5 px-3 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {services
                          .filter((s) => {
                            const matchPlat = restrictionPlatformFilter === 'all' || s.platform === restrictionPlatformFilter;
                            const matchQ =
                              !restrictionServiceSearch ||
                              s.name.toLowerCase().includes(restrictionServiceSearch.toLowerCase()) ||
                              s.category.toLowerCase().includes(restrictionServiceSearch.toLowerCase()) ||
                              s.id.toString().includes(restrictionServiceSearch);
                            return matchPlat && matchQ;
                          })
                          .slice(0, 80)
                          .map((s) => {
                            const isRestricted = (
                              Array.isArray(selectedRestrictionUser.restrictedServiceIds) &&
                              selectedRestrictionUser.restrictedServiceIds.includes(s.id)
                            );

                            return (
                              <tr
                                key={s.id}
                                className={`transition ${
                                  isRestricted
                                    ? 'bg-rose-50/60 hover:bg-rose-50 text-rose-950'
                                    : 'hover:bg-slate-50 text-slate-800'
                                }`}
                              >
                                <td className="py-2.5 px-3 font-mono font-bold text-slate-600">
                                  #{s.id}
                                </td>
                                <td className="py-2.5 px-3">
                                  <div className="font-bold truncate max-w-xs sm:max-w-md">{s.name}</div>
                                  <div className="text-[10px] text-slate-400 truncate max-w-xs">{s.category}</div>
                                </td>
                                <td className="py-2.5 px-3 uppercase font-black text-[10px] text-slate-700">
                                  <div className="flex items-center gap-1.5">
                                    <PlatformIcon platform={s.platform} className="w-4 h-4 rounded-xs shadow-2xs shrink-0" />
                                    <span>{s.platform}</span>
                                  </div>
                                </td>
                                <td className="py-2.5 px-3 font-black font-mono text-slate-900">
                                  ${s.ratePer1kUSD.toFixed(3)}
                                </td>
                                <td className="py-2.5 px-3 text-center">
                                  {isRestricted ? (
                                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black bg-rose-600 text-white shadow-2xs">
                                      <Lock className="w-2.5 h-2.5" />
                                      BLOQUÉ
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                                      <Check className="w-2.5 h-2.5" />
                                      AUTORISÉ
                                    </span>
                                  )}
                                </td>
                                <td className="py-2.5 px-3 text-right">
                                  <button
                                    type="button"
                                    disabled={savingRestrictions}
                                    onClick={() => handleToggleServiceRestriction(selectedRestrictionUser, s.id)}
                                    className={`px-3 py-1.5 rounded-xl font-bold text-xs transition active:scale-95 cursor-pointer disabled:opacity-50 inline-flex items-center gap-1 ${
                                      isRestricted
                                        ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs'
                                        : 'bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200'
                                    }`}
                                  >
                                    {isRestricted ? (
                                      <>
                                        <Unlock className="w-3 h-3" />
                                        <span>Débloquer</span>
                                      </>
                                    ) : (
                                      <>
                                        <Ban className="w-3 h-3 text-rose-600" />
                                        <span>Restreindre</span>
                                      </>
                                    )}
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                      </tbody>
                    </table>
                  </div>

                  <div className="p-3 bg-amber-50 rounded-2xl border border-amber-200 text-xs text-amber-800 flex items-start gap-2.5">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-bold">Effet direct et instantané : </span>
                      Toute restriction enregistrée est synchronisée en temps réel dans Firestore. L'utilisateur ciblé verra ces services disparaître immédiatement de ses options de commande et de son catalogue.
                    </div>
                  </div>
                </>
              ) : (
                <div className="py-24 text-center space-y-3">
                  <div className="w-16 h-16 rounded-3xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
                    <Sliders className="w-8 h-8 stroke-[1.5]" />
                  </div>
                  <h3 className="text-base font-black text-slate-800">Aucun Utilisateur Sélectionné</h3>
                  <p className="text-xs text-slate-500 max-w-sm mx-auto">
                    Sélectionnez un utilisateur dans la colonne de gauche pour afficher et personnaliser les services autorisés ou restreints pour ce client.
                  </p>
                  {usersList.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setSelectedRestrictionUser(usersList[0])}
                      className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs rounded-xl shadow-xs transition cursor-pointer"
                    >
                      Sélectionner {usersList[0].displayName || usersList[0].email}
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: AMARBOOST LIVE API GATEWAY */}
      {activeAdminTab === 'amarboost' && (
        <div className="space-y-6">
          {/* Status & Health Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">État Connexion API</span>
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-black ${
                    amarboostInfo?.connected
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      : 'bg-rose-50 text-rose-700 border border-rose-200'
                  }`}
                >
                  <span
                    className={`w-2 h-2 rounded-full ${
                      amarboostInfo?.connected ? 'bg-emerald-500' : 'bg-rose-500'
                    }`}
                  />
                  {amarboostInfo?.connected ? 'Opérationnel' : 'Erreur / Hors-Ligne'}
                </span>
              </div>
              <div className="mt-3">
                <div className="text-2xl font-black text-slate-900">
                  {amarboostInfo?.connected ? 'Passerelle Moteur v2 Connectée' : 'Non Connecté'}
                </div>
                <p className="text-xs text-slate-500 mt-1 truncate">
                  {amarboostInfo?.apiUrl || 'https://amarboost.com/api/v2'}
                </p>
              </div>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Solde Fournisseur Réel</span>
                <button
                  onClick={fetchAmarboostStatus}
                  title="Actualiser le solde"
                  className="p-1 text-slate-400 hover:text-indigo-600 transition cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="mt-3">
                <div className="text-2xl font-black text-emerald-600 font-mono">
                  ${amarboostInfo?.balanceUSD !== undefined ? Number(amarboostInfo.balanceUSD).toFixed(4) : '0.0000'} USD
                </div>
                <p className="text-xs text-slate-500 mt-1 font-medium">
                  ≈ {Math.round((amarboostInfo?.balanceUSD || 0) * 600).toLocaleString()} FCFA
                </p>
              </div>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Services Actifs</span>
                <span className="text-xs text-slate-400">
                  {amarboostInfo?.lastSyncedAt
                    ? new Date(amarboostInfo.lastSyncedAt).toLocaleTimeString('fr-FR')
                    : 'Non synchronisé'}
                </span>
              </div>
              <div className="mt-3">
                <div className="text-2xl font-black text-indigo-600">
                  {services.length || amarboostInfo?.totalServices || 0}
                </div>
                <p className="text-xs text-slate-500 mt-1">
                  Catalogues fusionnés (Afrique prioritaires + Live API)
                </p>
              </div>
            </div>
          </div>

          {/* API Configuration Box */}
          <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-2xs space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <h3 className="text-base font-black text-slate-900 flex items-center gap-2">
                  <Key className="w-5 h-5 text-indigo-600" />
                  <span>Paramètres d'Accès Passerelle API</span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Configurez la clé d'authentification API et l'URL endpoint officiel pour l'acheminement automatique des commandes.
                </p>
              </div>
              <button
                onClick={handleManualCatalogSync}
                disabled={syncingCatalog}
                className="inline-flex items-center gap-2 px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold rounded-xl transition cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-4 h-4 ${syncingCatalog ? 'animate-spin' : ''}`} />
                <span>{syncingCatalog ? 'Synchronisation...' : 'Synchroniser le Catalogue'}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-700">
                  Clé API Passerelle (API Secret Key) :
                </label>
                <div className="relative">
                  <Key className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type={showAmarboostKey ? 'text' : 'password'}
                    value={amarboostKeyInput}
                    onChange={(e) => setAmarboostKeyInput(e.target.value)}
                    placeholder="Collez ici votre clé API passerelle"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-10 pr-10 py-2.5 text-xs text-slate-900 font-mono focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowAmarboostKey(!showAmarboostKey)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
                    title={showAmarboostKey ? 'Masquer la clé' : 'Afficher la clé'}
                  >
                    {showAmarboostKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <p className="text-[11px] text-slate-400">
                  Clé vérifiée active dans ThiBoost.
                </p>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-700">
                  URL du Fournisseur API (API Endpoint) :
                </label>
                <div className="relative">
                  <Globe className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={amarboostUrlInput}
                    onChange={(e) => setAmarboostUrlInput(e.target.value)}
                    placeholder="https://amarboost.com/api/v2"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-10 pr-4 py-2.5 text-xs text-slate-900 font-mono focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                  />
                </div>
                <p className="text-[11px] text-slate-400">
                  Par défaut : <code className="text-slate-600 font-mono">https://amarboost.com/api/v2</code>
                </p>
              </div>
            </div>

            {/* Test Connection Banner */}
            {amarboostTestResult && (
              <div
                className={`p-4 rounded-2xl text-xs font-bold flex items-center justify-between gap-3 ${
                  amarboostTestResult.success
                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                    : 'bg-rose-50 text-rose-800 border border-rose-200'
                }`}
              >
                <div className="flex items-center gap-2">
                  {amarboostTestResult.success ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                  )}
                  <span>{amarboostTestResult.message}</span>
                </div>
                <button
                  onClick={() => setAmarboostTestResult(null)}
                  className="text-slate-400 hover:text-slate-600 text-[10px]"
                >
                  Fermer
                </button>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={handleTestAmarboost}
                disabled={testingAmarboost || !amarboostKeyInput.trim()}
                className="px-5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold rounded-xl transition cursor-pointer disabled:opacity-50 flex items-center gap-2"
              >
                {testingAmarboost ? (
                  <RefreshCw className="w-4 h-4 animate-spin" />
                ) : (
                  <Sparkles className="w-4 h-4 text-amber-500" />
                )}
                <span>Tester la Connexion API</span>
              </button>

              <button
                type="button"
                onClick={handleSaveAmarboostSettings}
                disabled={savingAmarboost || !amarboostKeyInput.trim()}
                className="px-6 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl shadow-md transition active:scale-95 cursor-pointer disabled:opacity-50 flex items-center gap-2"
              >
                {savingAmarboost ? (
                  <RefreshCw className="w-4 h-4 animate-spin" />
                ) : (
                  <Check className="w-4 h-4" />
                )}
                <span>Enregistrer & Synchroniser</span>
              </button>
            </div>
          </div>

          {/* Enumo Numbers & Emails API (Admin Only) */}
          <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-2xs space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <h3 className="text-base font-black text-slate-900 flex items-center gap-2">
                  <Smartphone className="w-5 h-5 text-indigo-600" />
                  <span>API Achat Numéro &amp; Email (Enumo v1)</span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Solde fournisseur Enumo visible uniquement par l&apos;administrateur, marge de vente et configuration webhook.
                </p>
              </div>
              <button
                type="button"
                onClick={fetchEnumoStatus}
                className="inline-flex items-center gap-2 px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold rounded-xl transition cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Actualiser Enumo</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200">
                <div className="text-[11px] font-bold text-slate-500 uppercase">Statut Enumo</div>
                <div className="text-sm font-black text-slate-900 mt-1">
                  {enumoInfo?.account?.api_status === 'active'
                    ? 'Connecté (Live)'
                    : enumoInfo?.config?.hasKey
                    ? 'Configuré'
                    : 'Non configuré'}
                </div>
                {enumoInfo?.account?.key?.mode && (
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    Clé {enumoInfo.account.key.name || ''} · Mode {enumoInfo.account.key.mode}
                  </div>
                )}
              </div>

              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200">
                <div className="text-[11px] font-bold text-slate-500 uppercase">Solde Enumo (Admin)</div>
                <div className="text-lg font-black font-mono text-emerald-600 mt-1">
                  ${Number(enumoInfo?.account?.balance_usd ?? 0).toFixed(2)} USD
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  {Number(enumoInfo?.account?.balance ?? 0).toLocaleString()} XAF · Plafond {enumoInfo?.account?.key?.daily_cap_usd ?? '—'} $/j
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200">
                <div className="text-[11px] font-bold text-slate-500 uppercase">Coefficient Marge</div>
                <div className="text-lg font-black font-mono text-indigo-600 mt-1">
                  ×{Number(enumoMarkupInput || 2).toFixed(2)}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  Minimum vente 0,20 $ (VIP -15% protégé)
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">URL API Enumo</label>
                <input
                  type="text"
                  value={enumoUrlInput}
                  onChange={(e) => setEnumoUrlInput(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs font-mono text-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Clé Bearer Enumo</label>
                <input
                  type="text"
                  value={enumoKeyInput}
                  onChange={(e) => setEnumoKeyInput(e.target.value)}
                  placeholder="enm_live_..."
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs font-mono text-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Multiplicateur de prix (1.2 – 10)</label>
                <input
                  type="number"
                  step="0.1"
                  min="1.2"
                  max="10"
                  value={enumoMarkupInput}
                  onChange={(e) => setEnumoMarkupInput(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs font-mono text-slate-900"
                />
              </div>
            </div>

            {enumoFeedback && (
              <div
                className={`p-3 rounded-xl text-xs font-bold ${
                  enumoFeedback.success
                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                    : 'bg-rose-50 text-rose-800 border border-rose-200'
                }`}
              >
                {enumoFeedback.message}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-end gap-3">
              <button
                type="button"
                onClick={handleTestEnumoWebhook}
                disabled={testingEnumoWebhook}
                className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold rounded-xl transition cursor-pointer disabled:opacity-50"
              >
                {testingEnumoWebhook ? 'Envoi...' : 'Tester Webhook Enumo'}
              </button>
              <button
                type="button"
                onClick={handleSaveEnumoSettings}
                disabled={savingEnumo}
                className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl transition cursor-pointer disabled:opacity-50"
              >
                {savingEnumo ? 'Sauvegarde...' : 'Enregistrer Enumo'}
              </button>
            </div>
          </div>

          {/* Architecture Explanatory Box */}
          <div className="bg-slate-50 p-5 rounded-2xl border border-slate-200 text-xs text-slate-600 space-y-2">
            <h4 className="font-bold text-slate-900 flex items-center gap-2 text-sm">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              <span>Architecture Hybride Sécurisée ThiBoost</span>
            </h4>
            <p>
              • <strong>Recharges & Dépôts :</strong> Les paiements Mobile Money (Orange Money, Wave, MTN, Moov) sont vérifiés et validés manuellement par vous dans l'onglet <em>Validation Recharges</em> pour une sécurité totale sans risque de faux reçus.
            </p>
            <p>
              • <strong>Exécution des Commandes :</strong> Dès qu'un client passe commande avec son solde validé, celle-ci est automatiquement transmise au moteur Thiboost en temps réel avec suivi de l'avancement et support du Refill automatique.
            </p>
            <p>
              • <strong>Services Spéciaux Afrique :</strong> Les services ciblés pour l'Afrique de l'Ouest et Centrale (Côte d'Ivoire, Sénégal, Cameroun, RDC, Bénin, etc.) sont priorisés avec attribution de réseau haute performance.
            </p>
          </div>
        </div>
      )}

      {/* TAB 5: EMAILS & REÇUS DE PAIEMENT AUTOMATIQUES */}
      {activeAdminTab === 'emails' && (
        <div id="admin-emails-section" className="space-y-6">
          {/* Notification Toast */}
          {emailStatusToast && (
            <div className="p-4 bg-emerald-50 border border-emerald-300 rounded-2xl text-xs font-bold text-emerald-900 flex items-center justify-between shadow-sm animate-in fade-in">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{emailStatusToast}</span>
              </div>
              <button
                onClick={() => setEmailStatusToast(null)}
                className="text-emerald-700 hover:text-emerald-900 text-xs ml-4 cursor-pointer"
              >
                ✕
              </button>
            </div>
          )}

          {/* Top Banner */}
          <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white p-6 sm:p-7 rounded-3xl border border-indigo-500/30 shadow-xl space-y-3">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-indigo-500/20 border border-indigo-400/40 flex items-center justify-center text-indigo-400">
                <Mail className="w-6 h-6" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-lg font-black tracking-wide">Envoi Automatique des E-mails de Paiement</h3>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">
                    Système Hybride Actif
                  </span>
                </div>
                <p className="text-xs text-slate-300 mt-0.5">
                  Chaque utilisateur reçoit automatiquement son reçu officiel de paiement directement dans sa boîte e-mail dès qu'il soumet une recharge ou qu'elle est validée.
                </p>
              </div>
            </div>
          </div>

          {/* Delivery Channels Overview */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Channel 1: Google OAuth / Gmail API */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-red-50 text-red-600 flex items-center justify-center font-black text-sm">
                    G
                  </div>
                  <div>
                    <h4 className="text-xs font-black text-slate-900">Canal Google / Gmail Direct</h4>
                    <p className="text-[11px] text-slate-500">Envoi direct depuis votre compte Google</p>
                  </div>
                </div>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                    isGmailAuthConnected
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  {isGmailAuthConnected ? 'Connecté' : 'Prêt'}
                </span>
              </div>
              <p className="text-xs text-slate-600">
                Permet d'expédier les reçus de paiement directement depuis votre adresse e-mail Gmail officielle avec délivrabilité maximale en boîte de réception.
              </p>
              <div className="pt-1 flex items-center gap-2">
                {isGmailAuthConnected ? (
                  <button
                    type="button"
                    onClick={() => {
                      signOutGmail();
                      setIsGmailAuthConnected(false);
                    }}
                    className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl transition cursor-pointer"
                  >
                    Déconnecter session Google
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await signInWithGmail();
                        setIsGmailAuthConnected(true);
                      } catch (err: any) {
                        showAdminToast('error', err.message || 'Erreur de connexion Google');
                      }
                    }}
                    className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-xl shadow-xs transition active:scale-95 cursor-pointer flex items-center gap-1.5"
                  >
                    <Mail className="w-3.5 h-3.5" />
                    <span>Connecter mon compte Google</span>
                  </button>
                )}
              </div>
            </div>

            {/* Channel 2: Server SMTP */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center font-black text-sm">
                    <Server className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="text-xs font-black text-slate-900">Serveur SMTP Arrière-Plan</h4>
                    <p className="text-[11px] text-slate-500">Service 24h/24 autonome</p>
                  </div>
                </div>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                  {emailConfig?.smtp?.configured ? 'Configuré & Actif' : 'Actif (Par défaut)'}
                </span>
              </div>
              <p className="text-xs text-slate-600">
                Fonctionne en tâche de fond sur le serveur Express pour expédier immédiatement les confirmations de dépôt sans nécessiter de navigateur ouvert.
              </p>
              <div className="text-[11px] text-slate-500 font-mono bg-slate-50 p-2 rounded-lg border border-slate-100">
                Hôte : {smtpForm.host} | Port : {smtpForm.port}
              </div>
            </div>
          </div>

          {/* Test Dispatch Card */}
          <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-xs space-y-4">
            <div className="flex items-center gap-2.5">
              <Sparkles className="w-5 h-5 text-amber-500" />
              <div>
                <h4 className="text-sm font-black text-slate-900">Tester l'Envoi d'un Reçu en Direct</h4>
                <p className="text-xs text-slate-500">
                  Vérifiez immédiatement la réception d'un reçu de paiement dans votre boîte de messagerie.
                </p>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-3">
              <input
                type="email"
                value={testEmailTo}
                onChange={(e) => setTestEmailTo(e.target.value)}
                placeholder="Ex : votre.email@gmail.com"
                className="flex-1 bg-slate-50 border border-slate-300 rounded-xl px-4 py-2.5 text-xs text-slate-800 font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
              <button
                type="button"
                onClick={handleSendTestPaymentEmail}
                disabled={sendingTestEmail || !testEmailTo.trim()}
                className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shadow-xs transition active:scale-95 cursor-pointer disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {sendingTestEmail ? (
                  <RefreshCw className="w-4 h-4 animate-spin" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
                <span>{sendingTestEmail ? 'Expédition en cours...' : 'Envoyer un Reçu Test'}</span>
              </button>
            </div>

            {testEmailResult && (
              <div
                className={`p-3.5 rounded-xl border text-xs font-medium space-y-1 ${
                  testEmailResult.success
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-rose-50 border-rose-200 text-rose-900'
                }`}
              >
                <div className="flex items-center gap-2 font-bold">
                  {testEmailResult.success ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-rose-600" />
                  )}
                  <span>{testEmailResult.message}</span>
                </div>
                {testEmailResult.mode && (
                  <div className="text-[11px] opacity-80 font-mono">
                    Mode d'expédition utilisé : <strong>{testEmailResult.mode}</strong>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* SMTP Configuration Form */}
          <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-xs space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <Key className="w-5 h-5 text-indigo-600" />
                <div>
                  <h4 className="text-sm font-black text-slate-900">Configuration Personnalisée SMTP</h4>
                  <p className="text-xs text-slate-500">
                    Définissez vos identifiants d'envoi pour personnaliser l'expéditeur et le relais mail.
                  </p>
                </div>
              </div>
              {smtpSaveSuccess && (
                <span className="px-3 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 flex items-center gap-1 animate-in fade-in">
                  <Check className="w-3.5 h-3.5" /> Enregistré avec succès !
                </span>
              )}
            </div>

            <form onSubmit={handleSaveSmtp} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Hôte SMTP (Host) :
                  </label>
                  <input
                    type="text"
                    value={smtpForm.host}
                    onChange={(e) => setSmtpForm({ ...smtpForm, host: e.target.value })}
                    placeholder="smtp.gmail.com"
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2 text-xs text-slate-800 font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Port SMTP :
                  </label>
                  <input
                    type="number"
                    value={smtpForm.port}
                    onChange={(e) => setSmtpForm({ ...smtpForm, port: parseInt(e.target.value) || 587 })}
                    placeholder="587 ou 465"
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2 text-xs text-slate-800 font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Utilisateur / Adresse Email SMTP :
                  </label>
                  <input
                    type="email"
                    value={smtpForm.user}
                    onChange={(e) => setSmtpForm({ ...smtpForm, user: e.target.value })}
                    placeholder="Ex : client@exemple.com"
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2 text-xs text-slate-800 font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Mot de passe d'application (App Password) :
                  </label>
                  <input
                    type="password"
                    value={smtpForm.pass}
                    onChange={(e) => setSmtpForm({ ...smtpForm, pass: e.target.value })}
                    placeholder="••••••••••••••••"
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2 text-xs text-slate-800 font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Nom & Adresse d'Expéditeur (From Header) :
                  </label>
                  <input
                    type="text"
                    value={smtpForm.from}
                    onChange={(e) => setSmtpForm({ ...smtpForm, from: e.target.value })}
                    placeholder='ThiBoost Pay <contact@thiboost.online>'
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2 text-xs text-slate-800 font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between pt-2">
                <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-slate-700">
                  <input
                    type="checkbox"
                    checked={smtpForm.secure}
                    onChange={(e) => setSmtpForm({ ...smtpForm, secure: e.target.checked })}
                    className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  <span>Utiliser SSL / TLS sécurisé (Port 465)</span>
                </label>

                <button
                  type="submit"
                  disabled={savingSmtp}
                  className="px-6 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl shadow-xs transition active:scale-95 cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
                >
                  {savingSmtp ? (
                    <RefreshCw className="w-4 h-4 animate-spin" />
                  ) : (
                    <Check className="w-4 h-4" />
                  )}
                  <span>{savingSmtp ? 'Enregistrement...' : 'Enregistrer la Configuration SMTP'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* TAB: RETRAITS DE PARRAINAGE EN ARGENT RÉEL */}
      {activeAdminTab === 'referral-claims' && (
        <div id="admin-referral-claims-section" className="space-y-6 animate-in fade-in">
          {/* Header & Stats Banner */}
          <div className="bg-gradient-to-r from-emerald-950 via-slate-900 to-indigo-950 border border-emerald-500/40 rounded-3xl p-6 sm:p-8 text-white relative overflow-hidden shadow-2xl">
            <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
              <div className="space-y-2">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-xs font-bold uppercase tracking-wider">
                  <Gift className="w-4 h-4 text-emerald-400" />
                  <span>Gestion des Retraits Parrainage • Seuil Min 500 FCFA</span>
                </div>
                <h2 className="text-xl sm:text-2xl font-black text-white">
                  Réclamations de Gains en Argent Réel
                </h2>
                <p className="text-xs sm:text-sm text-slate-300 max-w-2xl leading-relaxed">
                  Vérifiez les numéros Mobile Money et effectuez les transferts de commissions des parrains (Orange Money, MTN MoMo, Wave, Moov, Airtel).
                </p>
              </div>

              {/* Quick totals */}
              <div className="grid grid-cols-2 gap-3 shrink-0">
                <div className="bg-slate-950/80 border border-emerald-500/30 p-4 rounded-2xl">
                  <span className="text-[10px] font-bold text-slate-400 uppercase block">En attente de paiement</span>
                  <span className="text-xl sm:text-2xl font-black text-amber-400">
                    {referralClaims.filter((c) => c.status === 'Pending').length}
                  </span>
                  <span className="text-[11px] text-slate-300 block">
                    {referralClaims
                      .filter((c) => c.status === 'Pending')
                      .reduce((acc, c) => acc + (c.amountXAF || 0), 0)
                      .toLocaleString('fr-FR')}{' '}
                    FCFA
                  </span>
                </div>

                <div className="bg-slate-950/80 border border-emerald-500/30 p-4 rounded-2xl">
                  <span className="text-[10px] font-bold text-slate-400 uppercase block">Total Payé à ce jour</span>
                  <span className="text-xl sm:text-2xl font-black text-emerald-400">
                    {referralClaims.filter((c) => c.status === 'Completed').length}
                  </span>
                  <span className="text-[11px] text-slate-300 block">
                    {referralClaims
                      .filter((c) => c.status === 'Completed')
                      .reduce((acc, c) => acc + (c.amountXAF || 0), 0)
                      .toLocaleString('fr-FR')}{' '}
                    FCFA
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Controls: Search & Filter */}
          <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-xs flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="relative w-full sm:w-80">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                placeholder="Rechercher par téléphone, nom ou ID..."
                value={claimSearch}
                onChange={(e) => setClaimSearch(e.target.value)}
                className="w-full bg-slate-50 border border-slate-300 rounded-xl pl-10 pr-4 py-2 text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div className="flex items-center gap-1.5 flex-wrap w-full sm:w-auto">
              {[
                { id: 'all', label: 'Tous' },
                { id: 'Pending', label: 'En attente' },
                { id: 'Completed', label: 'Payés' },
                { id: 'Rejected', label: 'Rejetés' },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setClaimFilter(f.id as any)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                    claimFilter === f.id
                      ? 'bg-slate-900 text-white shadow-xs'
                      : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {/* Claims List Table */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            {referralClaims.length === 0 ? (
              <div className="p-12 text-center text-slate-500 space-y-2">
                <Gift className="w-12 h-12 text-slate-300 mx-auto" />
                <h4 className="text-sm font-bold text-slate-700">Aucune demande de retrait enregistrée</h4>
                <p className="text-xs text-slate-400 max-w-sm mx-auto">
                  Dès qu'un parrain atteindra 500 FCFA et cliquera sur "Réclamer mon argent", sa demande apparaîtra ici en temps réel.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500 uppercase font-semibold border-b border-slate-100">
                    <tr>
                      <th className="py-3 px-4">Réf & Date</th>
                      <th className="py-3 px-4">Bénéficiaire & Email</th>
                      <th className="py-3 px-4">Opérateur & Numéro</th>
                      <th className="py-3 px-4">Montant en Espèces</th>
                      <th className="py-3 px-4">Statut</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {referralClaims
                      .filter((c) => {
                        if (claimFilter !== 'all' && c.status !== claimFilter) return false;
                        if (claimSearch.trim()) {
                          const s = claimSearch.toLowerCase();
                          return (
                            c.id.toLowerCase().includes(s) ||
                            (c.phoneNumber && c.phoneNumber.includes(s)) ||
                            (c.recipientName && c.recipientName.toLowerCase().includes(s)) ||
                            (c.userEmail && c.userEmail.toLowerCase().includes(s))
                          );
                        }
                        return true;
                      })
                      .map((c) => (
                        <tr key={c.id} className="hover:bg-slate-50/70">
                          <td className="py-3.5 px-4">
                            <span className="font-mono font-bold text-slate-900 block">{c.id}</span>
                            <span className="text-[11px] text-slate-400">
                              {new Date(c.createdAt).toLocaleDateString('fr-FR', {
                                day: 'numeric',
                                month: 'short',
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                          </td>

                          <td className="py-3.5 px-4">
                            <span className="font-bold text-slate-900 block">{c.recipientName || 'Bénéficiaire'}</span>
                            <span className="text-[11px] text-slate-500 font-mono">{c.userEmail || c.userId}</span>
                          </td>

                          <td className="py-3.5 px-4">
                            <div className="flex items-center gap-2">
                              <PaymentIcon operator={c.paymentMethod} className="w-4 h-4 rounded-xs shrink-0" />
                              <span className="capitalize font-bold text-slate-800">
                                {c.paymentMethod.replace('_', ' ')}
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5 mt-0.5">
                              <span className="font-mono font-black text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded text-[11px] select-all">
                                {c.phoneNumber}
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  navigator.clipboard.writeText(c.phoneNumber).catch(() => {});
                                  showAdminToast('success', `Numéro ${c.phoneNumber} copié !`);
                                }}
                                className="p-1 hover:bg-slate-100 rounded text-slate-500 cursor-pointer"
                                title="Copier le numéro"
                              >
                                <Copy className="w-3 h-3" />
                              </button>
                            </div>
                          </td>

                          <td className="py-3.5 px-4">
                            <span className="font-black text-emerald-700 text-sm block">
                              {(c.amountXAF || Math.round(c.amountUSD * 600)).toLocaleString('fr-FR')} FCFA
                            </span>
                            <span className="text-[11px] text-slate-400 font-semibold">
                              ${c.amountUSD.toFixed(2)} USD
                            </span>
                          </td>

                          <td className="py-3.5 px-4">
                            {c.status === 'Completed' ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold">
                                <Check className="w-3 h-3" /> Payé
                              </span>
                            ) : c.status === 'Rejected' ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200 text-[10px] font-bold" title={c.adminNote || 'Rejeté'}>
                                <X className="w-3 h-3" /> Rejeté
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-bold">
                                <Clock className="w-3 h-3 animate-spin" /> En attente de virement
                              </span>
                            )}
                          </td>

                          <td className="py-3.5 px-4 text-right">
                            {c.status === 'Pending' ? (
                              <div className="flex items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleValidateReferralClaim(c)}
                                  className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs flex items-center gap-1 transition shadow-xs cursor-pointer"
                                  title="Marquer comme payé après envoi Mobile Money"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                  <span>Valider Paiement</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleRejectReferralClaim(c)}
                                  className="px-2.5 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold rounded-xl text-xs flex items-center gap-1 transition cursor-pointer border border-rose-200"
                                  title="Rejeter et rembourser le solde parrain"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ) : (
                              <span className="text-[11px] text-slate-400 font-medium">
                                {c.processedAt ? new Date(c.processedAt).toLocaleDateString('fr-FR') : 'Traité'}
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
        </div>
      )}

      {/* TAB 9: CODES PROMO (GENERATION ET GESTION) */}
      {activeAdminTab === 'promo-codes' && (
        <div className="space-y-6 animate-in fade-in duration-150">
          {/* Header Stats */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-2xs">
              <div className="flex items-center justify-between text-slate-500 mb-2">
                <span className="text-xs font-bold uppercase tracking-wider">Total Codes</span>
                <Tag className="w-4 h-4 text-amber-500" />
              </div>
              <div className="text-2xl font-black text-slate-900">{promoCodes.length}</div>
              <span className="text-[11px] text-slate-500 mt-1 block">Créés dans le système</span>
            </div>

            <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-2xs">
              <div className="flex items-center justify-between text-slate-500 mb-2">
                <span className="text-xs font-bold uppercase tracking-wider">Codes Actifs</span>
                <CheckCircle2 className="w-4 h-4 text-emerald-500" />
              </div>
              <div className="text-2xl font-black text-emerald-600">
                {promoCodes.filter((p) => p.isActive).length}
              </div>
              <span className="text-[11px] text-slate-500 mt-1 block">Prêts à être utilisés</span>
            </div>

            <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-2xs">
              <div className="flex items-center justify-between text-slate-500 mb-2">
                <span className="text-xs font-bold uppercase tracking-wider">Utilisations</span>
                <Sparkles className="w-4 h-4 text-indigo-500" />
              </div>
              <div className="text-2xl font-black text-indigo-600">
                {promoCodes.reduce((acc, p) => acc + (p.usedCount || 0), 0)}
              </div>
              <span className="text-[11px] text-slate-500 mt-1 block">Recharges bonifiées</span>
            </div>

            <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-2xs">
              <div className="flex items-center justify-between text-slate-500 mb-2">
                <span className="text-xs font-bold uppercase tracking-wider">Bonus Moyen</span>
                <Percent className="w-4 h-4 text-rose-500" />
              </div>
              <div className="text-2xl font-black text-slate-900">
                {promoCodes.length > 0
                  ? Math.round(
                      promoCodes.reduce((acc, p) => acc + (p.discountPercent || 0), 0) / promoCodes.length
                    )
                  : 10}
                %
              </div>
              <span className="text-[11px] text-slate-500 mt-1 block">Taux moyen accordé</span>
            </div>
          </div>

          {/* GENERATOR CARD */}
          <div className="bg-white p-5 sm:p-6 rounded-3xl border border-slate-200 shadow-sm space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-amber-500 to-orange-500 text-white flex items-center justify-center shadow-xs">
                  <Ticket className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-black text-slate-900">Générateur de Codes Promo</h2>
                  <p className="text-xs text-slate-500">
                    Créez des bons de réduction et des bonus de recharge immédiats pour vos clients.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleAutoGeneratePromoCode}
                className="px-3 py-2 bg-amber-50 hover:bg-amber-100 text-amber-900 text-xs font-bold rounded-xl border border-amber-200 transition flex items-center gap-1.5 cursor-pointer self-start sm:self-auto"
              >
                <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                <span>Générer un code aléatoire</span>
              </button>
            </div>

            <form onSubmit={handleCreatePromoCode} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {/* Code name */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Code Promo *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Ex : BOOST25, VIP50"
                    value={promoCodeInput}
                    onChange={(e) => setPromoCodeInput(e.target.value.toUpperCase())}
                    className="w-full bg-slate-50 text-slate-900 font-mono font-bold text-sm px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-amber-500 uppercase tracking-wider"
                  />
                </div>

                {/* Bonus / Discount % */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Pourcentage de Bonus (%) *
                  </label>
                  <div className="relative">
                    <input
                      type="number"
                      required
                      min="1"
                      max="100"
                      value={promoDiscountInput}
                      onChange={(e) => setPromoDiscountInput(Number(e.target.value))}
                      className="w-full bg-slate-50 text-slate-900 font-bold text-sm px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-amber-500"
                    />
                    <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-black text-slate-400">
                      %
                    </span>
                  </div>
                </div>

                {/* Type */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Type d'Application
                  </label>
                  <select
                    value={promoTypeInput}
                    onChange={(e) => setPromoTypeInput(e.target.value as any)}
                    className="w-full bg-slate-50 text-slate-900 font-semibold text-xs px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-amber-500"
                  >
                    <option value="deposit_bonus">Bonus sur Recharge Dépôt</option>
                    <option value="order_discount">Réduction sur Commande</option>
                    <option value="universal">Universel (Recharge & Commande)</option>
                  </select>
                </div>

                {/* Min Amount FCFA */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Montant Min. Requis
                  </label>
                  <div className="relative">
                    <input
                      type="number"
                      min="0"
                      step="100"
                      value={promoMinAmountInput}
                      onChange={(e) => setPromoMinAmountInput(Number(e.target.value))}
                      className="w-full bg-slate-50 text-slate-900 font-bold text-sm px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-amber-500"
                    />
                    <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-black text-slate-400">
                      FCFA
                    </span>
                  </div>
                </div>
              </div>

              {/* Presets chips for fast bonus selection */}
              <div className="flex items-center gap-2 flex-wrap text-xs">
                <span className="font-semibold text-slate-500 text-[11px]">Taux rapides :</span>
                {[5, 10, 15, 20, 25, 30, 50].map((rate) => (
                  <button
                    key={rate}
                    type="button"
                    onClick={() => setPromoDiscountInput(rate)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                      promoDiscountInput === rate
                        ? 'bg-amber-600 text-white shadow-xs'
                        : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                    }`}
                  >
                    +{rate}%
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-1">
                {/* Max Uses */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Limite d'Utilisations (Optionnel)
                  </label>
                  <input
                    type="number"
                    min="1"
                    placeholder="Illimité"
                    value={promoMaxUsesInput}
                    onChange={(e) => setPromoMaxUsesInput(e.target.value)}
                    className="w-full bg-slate-50 text-slate-900 text-xs px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-amber-500"
                  />
                  <span className="text-[10px] text-slate-400">Laisser vide pour un code illimité</span>
                </div>

                {/* Expiry */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Validité / Expiration
                  </label>
                  <select
                    value={promoExpiryDaysInput}
                    onChange={(e) => setPromoExpiryDaysInput(e.target.value)}
                    className="w-full bg-slate-50 text-slate-900 font-semibold text-xs px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-amber-500"
                  >
                    <option value="7">7 Jours (Campagne Flash)</option>
                    <option value="14">14 Jours (2 Semaines)</option>
                    <option value="30">30 Jours (1 Mois)</option>
                    <option value="90">90 Jours (3 Mois)</option>
                    <option value="permanent">Permanent (Sans Expiration)</option>
                  </select>
                </div>

                {/* Description */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Description ou Note
                  </label>
                  <input
                    type="text"
                    placeholder="Ex : Offre spéciale abonnés Cameroun"
                    value={promoDescriptionInput}
                    onChange={(e) => setPromoDescriptionInput(e.target.value)}
                    className="w-full bg-slate-50 text-slate-900 text-xs px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-amber-500"
                  />
                </div>
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="submit"
                  disabled={isCreatingPromo || !promoCodeInput.trim()}
                  className="px-6 py-3 bg-gradient-to-r from-amber-600 via-orange-600 to-amber-700 hover:from-amber-700 hover:to-orange-700 text-white font-extrabold rounded-xl text-xs sm:text-sm transition flex items-center gap-2 shadow-md hover:shadow-lg cursor-pointer active:scale-98 disabled:opacity-50"
                >
                  {isCreatingPromo ? (
                    <RefreshCw className="w-4 h-4 animate-spin" />
                  ) : (
                    <Plus className="w-4 h-4" />
                  )}
                  <span>Enregistrer et Activer le Code Promo</span>
                </button>
              </div>
            </form>
          </div>

          {/* TABLE OF PROMO CODES */}
          <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden space-y-4 p-5 sm:p-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-black text-slate-900 flex items-center gap-2">
                  <Tag className="w-4 h-4 text-amber-500" />
                  <span>Codes Promo Actifs & Historique ({promoCodes.length})</span>
                </h3>
                <p className="text-xs text-slate-500">
                  Gérez la validité, activez, désactivez ou supprimez vos codes en un clic.
                </p>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                {/* Search */}
                <div className="relative">
                  <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Rechercher un code..."
                    value={promoSearchQuery}
                    onChange={(e) => setPromoSearchQuery(e.target.value)}
                    className="pl-8 pr-3 py-1.5 text-xs bg-slate-50 rounded-xl border border-slate-200 text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-amber-500"
                  />
                </div>

                {/* Filter */}
                <div className="flex bg-slate-100 p-0.5 rounded-xl text-xs font-bold">
                  {(['all', 'active', 'inactive'] as const).map((status) => (
                    <button
                      key={status}
                      type="button"
                      onClick={() => setPromoFilterStatus(status)}
                      className={`px-3 py-1 rounded-lg transition cursor-pointer capitalize ${
                        promoFilterStatus === status
                          ? 'bg-white text-slate-900 shadow-2xs'
                          : 'text-slate-500 hover:text-slate-900'
                      }`}
                    >
                      {status === 'all' ? 'Tous' : status === 'active' ? 'Actifs' : 'Inactifs'}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {promoLoading ? (
              <div className="p-8 text-center text-slate-500">
                <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-amber-500" />
                <span className="text-xs font-semibold">Chargement des codes promo...</span>
              </div>
            ) : promoCodes.length === 0 ? (
              <div className="p-8 text-center bg-slate-50 rounded-2xl border border-dashed border-slate-200 space-y-3">
                <Tag className="w-10 h-10 text-slate-300 mx-auto" />
                <div>
                  <h4 className="text-sm font-bold text-slate-800">Aucun code promo créé pour le moment</h4>
                  <p className="text-xs text-slate-500">
                    Utilisez le générateur ci-dessus pour lancer votre première campagne promotionnelle.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setPromoCodeInput('BOOST23');
                    setPromoDiscountInput(10);
                    setPromoDescriptionInput('Code promo de bienvenue officiel');
                  }}
                  className="px-4 py-2 bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs rounded-xl transition cursor-pointer"
                >
                  Créer le code BOOST23 (+10%)
                </button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 uppercase font-black tracking-wider text-[10px]">
                      <th className="py-3 px-3.5">Code Promo</th>
                      <th className="py-3 px-3.5">Type & Règle</th>
                      <th className="py-3 px-3.5">Bonus / Réduction</th>
                      <th className="py-3 px-3.5">Utilisations</th>
                      <th className="py-3 px-3.5">Expiration</th>
                      <th className="py-3 px-3.5">Statut</th>
                      <th className="py-3 px-3.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {promoCodes
                      .filter((p) => {
                        if (promoFilterStatus === 'active') return p.isActive;
                        if (promoFilterStatus === 'inactive') return !p.isActive;
                        return true;
                      })
                      .filter((p) => {
                        if (!promoSearchQuery.trim()) return true;
                        const q = promoSearchQuery.toLowerCase();
                        return (
                          p.code.toLowerCase().includes(q) ||
                          (p.description && p.description.toLowerCase().includes(q))
                        );
                      })
                      .map((promo) => (
                        <tr key={promo.id} className="hover:bg-slate-50/80 transition">
                          {/* Code */}
                          <td className="py-3 px-3.5 font-bold">
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-xs font-black text-slate-900 bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200 px-2.5 py-1 rounded-lg border border-amber-300 dark:border-amber-800">
                                {promo.code}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleCopyPromoCode(promo.code, promo.id)}
                                className="text-slate-400 hover:text-slate-700 p-1 rounded hover:bg-slate-200 transition cursor-pointer"
                                title="Copier le code"
                              >
                                {copiedPromoId === promo.id ? (
                                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5" />
                                )}
                              </button>
                            </div>
                            {promo.description && (
                              <span className="text-[10px] text-slate-500 font-normal block mt-0.5 truncate max-w-xs">
                                {promo.description}
                              </span>
                            )}
                          </td>

                          {/* Type */}
                          <td className="py-3 px-3.5">
                            <span className="font-semibold text-slate-700 block">
                              {promo.type === 'deposit_bonus'
                                ? 'Bonus Recharge'
                                : promo.type === 'order_discount'
                                ? 'Réduction Achat'
                                : 'Universel'}
                            </span>
                            <span className="text-[10px] text-slate-400">
                              Min : {promo.minAmountFCFA || 500} FCFA
                            </span>
                          </td>

                          {/* Bonus % */}
                          <td className="py-3 px-3.5">
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-black bg-emerald-100 text-emerald-800">
                              <Sparkles className="w-3 h-3 text-emerald-600" />
                              +{promo.discountPercent}%
                            </span>
                          </td>

                          {/* Uses */}
                          <td className="py-3 px-3.5 font-mono text-xs">
                            <span className="font-bold text-slate-800">
                              {promo.usedCount || 0}
                            </span>
                            <span className="text-slate-400">
                              {' '}
                              / {promo.maxUses ? promo.maxUses : '∞'}
                            </span>
                          </td>

                          {/* Expiration */}
                          <td className="py-3 px-3.5 text-xs text-slate-600">
                            {promo.expiresAt ? (
                              new Date(promo.expiresAt) < new Date() ? (
                                <span className="text-rose-600 font-bold">Expiré</span>
                              ) : (
                                <span>{new Date(promo.expiresAt).toLocaleDateString('fr-FR')}</span>
                              )
                            ) : (
                              <span className="text-slate-400 font-medium">Permanent</span>
                            )}
                          </td>

                          {/* Status */}
                          <td className="py-3 px-3.5">
                            <span
                              className={`px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider inline-flex items-center gap-1 ${
                                promo.isActive
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-slate-200 text-slate-600'
                              }`}
                            >
                              <span
                                className={`w-1.5 h-1.5 rounded-full ${
                                  promo.isActive ? 'bg-emerald-600' : 'bg-slate-400'
                                }`}
                              />
                              {promo.isActive ? 'Actif' : 'Désactivé'}
                            </span>
                          </td>

                          {/* Actions */}
                          <td className="py-3 px-3.5 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleTogglePromoStatus(promo)}
                                disabled={promoActionLoadingId === promo.id}
                                className={`px-2.5 py-1.5 rounded-xl font-bold text-xs transition cursor-pointer flex items-center gap-1 border ${
                                  promo.isActive
                                    ? 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
                                    : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border-emerald-200'
                                }`}
                                title={promo.isActive ? 'Désactiver le code' : 'Activer le code'}
                              >
                                {promo.isActive ? (
                                  <Lock className="w-3.5 h-3.5" />
                                ) : (
                                  <Unlock className="w-3.5 h-3.5" />
                                )}
                                <span>{promo.isActive ? 'Désactiver' : 'Activer'}</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => handleDeletePromoCode(promo)}
                                disabled={promoActionLoadingId === promo.id}
                                className="p-1.5 bg-rose-50 hover:bg-rose-100 text-rose-600 rounded-xl transition cursor-pointer border border-rose-200"
                                title="Supprimer définitivement"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* VALIDATE / REJECT MODAL */}
      {actionTxn && (
        <div
          onClick={() => {
            setActionTxn(null);
            setActionType(null);
            setTargetCreditEmail('');
          }}
          className="fixed inset-0 bg-slate-900/75 backdrop-blur-xs z-50 flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white border border-slate-200 rounded-3xl max-w-lg w-full shadow-2xl p-5 sm:p-6 space-y-4 animate-in fade-in zoom-in-95 duration-150 relative max-h-[92vh] overflow-y-auto"
          >
            <button
              onClick={() => {
                setActionTxn(null);
                setActionType(null);
                setTargetCreditEmail('');
              }}
              className="absolute right-4 top-4 text-slate-400 hover:text-slate-700 p-2 rounded-xl bg-slate-100 hover:bg-slate-200 transition cursor-pointer"
              title="Fermer la fenêtre"
            >
              <X className="w-4 h-4" />
            </button>

            {/* Header */}
            <div className="flex items-center gap-3 pr-8">
              <div
                className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 text-white shadow-xs ${
                  actionType === 'validate' ? 'bg-emerald-600' : 'bg-rose-600'
                }`}
              >
                {actionType === 'validate' ? (
                  <CheckCircle2 className="w-6 h-6" />
                ) : (
                  <XCircle className="w-6 h-6" />
                )}
              </div>
              <div>
                <h3 className="text-base font-black text-slate-900">
                  {actionType === 'validate'
                    ? 'Confirmer & Créditer le Paiement'
                    : 'Rejeter la Demande de Recharge'}
                </h3>
                <p className="text-xs text-slate-500 font-mono flex items-center gap-1 mt-0.5">
                  <span>Réf: {actionTxn.id}</span>
                  {actionTxn.date && (
                    <span className="text-slate-400 font-sans">
                      • {new Date(actionTxn.date).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}
                    </span>
                  )}
                </p>
              </div>
            </div>

            {/* Transaction Details Summary Box */}
            <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 text-xs space-y-2.5">
              <div className="flex items-center justify-between bg-indigo-50/90 p-2.5 rounded-xl border border-indigo-200">
                <div className="flex items-center gap-1.5 text-indigo-900 font-bold">
                  <Receipt className="w-3.5 h-3.5 text-indigo-600" />
                  <span>ID Transaction / Code SMS :</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="font-mono font-black text-indigo-700 text-sm select-all">
                    {actionTxn.id}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(actionTxn.id);
                      if (onShowNotification) onShowNotification('info', 'Copié !', 'ID transaction copié dans le presse-papier.');
                    }}
                    className="p-1 hover:bg-indigo-200/60 rounded text-indigo-700 transition cursor-pointer"
                    title="Copier le code transaction"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Payment Method & Country */}
              <div className="flex justify-between items-center">
                <span className="text-slate-500 font-medium">Moyen de paiement :</span>
                <span className="font-bold text-slate-900 flex items-center gap-1.5">
                  <CreditCard className="w-3.5 h-3.5 text-slate-400" />
                  <span>{actionTxn.method} {actionTxn.country ? `(${actionTxn.country})` : ''}</span>
                </span>
              </div>

              {/* Sender Name */}
              {(actionTxn.senderFullName || actionTxn.cardholderName) && (
                <div className="flex justify-between items-center bg-white p-2 rounded-xl border border-slate-200">
                  <span className="text-slate-600 font-semibold">Titulaire / Expéditeur :</span>
                  <span className="font-black text-indigo-950">
                    {actionTxn.senderFullName || actionTxn.cardholderName}
                  </span>
                </div>
              )}

              {/* Phone contact */}
              {actionTxn.phoneNumber && (
                <div className="flex justify-between items-center">
                  <span className="text-slate-500 font-medium">Contact émetteur :</span>
                  <div className="flex items-center gap-1">
                    <span className="font-mono font-bold text-slate-900">{actionTxn.phoneNumber}</span>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(actionTxn.phoneNumber || '');
                        if (onShowNotification) onShowNotification('info', 'Copié !', 'Numéro copié.');
                      }}
                      className="p-0.5 hover:bg-slate-200 rounded text-slate-500 transition cursor-pointer"
                      title="Copier le numéro"
                    >
                      <Copy className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              )}

              {/* Requested Amount */}
              <div className="flex justify-between items-center border-t border-slate-200/80 pt-2 font-medium">
                <span className="text-slate-500">Montant soumis par le client :</span>
                <div className="text-right">
                  <span className="font-black text-slate-900 text-sm">
                    ${Math.abs(actionTxn.amountUSD).toFixed(2)} USD
                  </span>
                  <span className="text-slate-500 font-semibold ml-1.5 text-[11px]">
                    (≈ {Math.round(Math.abs(actionTxn.amountUSD) * 600).toLocaleString()} FCFA)
                  </span>
                </div>
              </div>
            </div>

            {/* VALIDATION FIELDS */}
            {actionType === 'validate' && (
              <div className="space-y-3">
                {/* Beneficiary Email Selection */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Compte ThiBoost à créditer (Email) :
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      value={targetCreditEmail}
                      onChange={(e) => setTargetCreditEmail(e.target.value)}
                      placeholder="email-du-client@exemple.com"
                      className="w-full bg-slate-50 border border-slate-300 rounded-xl pl-10 pr-3.5 py-2 text-xs text-slate-900 font-bold focus:ring-2 focus:ring-emerald-500 focus:bg-white focus:outline-none transition"
                    />
                  </div>

                  {/* Account match preview */}
                  {(() => {
                    const emailToCheck = (targetCreditEmail || actionTxn.userEmail || '').trim().toLowerCase();
                    const matched = usersList.find((u) => u.email?.toLowerCase() === emailToCheck);
                    if (matched) {
                      return (
                        <div className="mt-1.5 p-2 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center justify-between text-[11px]">
                          <span className="text-emerald-800 font-bold">
                            ✓ Compte identifié : {matched.displayName || matched.email}
                          </span>
                          <span className="font-mono font-black text-emerald-900">
                            Solde : ${(matched.walletBalanceUSD || 0).toFixed(2)} USD
                          </span>
                        </div>
                      );
                    } else if (emailToCheck) {
                      return (
                        <div className="mt-1.5 p-2 bg-blue-50 border border-blue-200 rounded-xl text-[11px] text-blue-800 font-medium">
                          ℹ Ce compte sera automatiquement provisionné et crédité dans Firebase.
                        </div>
                      );
                    }
                    return null;
                  })()}
                </div>

                {/* Final USD Credit Input */}
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-bold text-slate-700">
                      Montant final à créditer sur le solde (USD) :
                    </label>
                    <span className="text-[11px] font-bold text-emerald-700 font-mono">
                      ≈ {Math.round((parseFloat(customCreditUSD) || Math.abs(actionTxn.amountUSD)) * 600).toLocaleString()} FCFA
                    </span>
                  </div>
                  <div className="relative">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 font-black text-xs">
                      $
                    </span>
                    <input
                      type="number"
                      step="0.01"
                      min="0.10"
                      value={customCreditUSD}
                      onChange={(e) => setCustomCreditUSD(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-300 rounded-xl pl-8 pr-3 py-2 text-sm text-slate-900 font-black focus:ring-2 focus:ring-emerald-500 focus:bg-white focus:outline-none transition"
                    />
                  </div>

                  {/* Preset quick buttons */}
                  <div className="flex items-center gap-1.5 mt-2">
                    <button
                      type="button"
                      onClick={() => setCustomCreditUSD(Math.abs(actionTxn.amountUSD).toString())}
                      className="text-[11px] px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-lg transition cursor-pointer"
                    >
                      Montant exact (${Math.abs(actionTxn.amountUSD).toFixed(2)})
                    </button>
                    <button
                      type="button"
                      onClick={() => setCustomCreditUSD((Math.abs(actionTxn.amountUSD) * 1.05).toFixed(2))}
                      className="text-[11px] px-2 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-bold rounded-lg border border-emerald-200 transition cursor-pointer"
                    >
                      +5% Bonus
                    </button>
                    <button
                      type="button"
                      onClick={() => setCustomCreditUSD((Math.abs(actionTxn.amountUSD) * 1.10).toFixed(2))}
                      className="text-[11px] px-2 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-bold rounded-lg border border-emerald-200 transition cursor-pointer"
                    >
                      +10% Bonus
                    </button>
                  </div>
                </div>

                {/* Email dispatch checkbox */}
                <label className="flex items-center gap-2.5 p-2.5 bg-slate-50 hover:bg-slate-100/80 rounded-xl border border-slate-200 cursor-pointer transition">
                  <input
                    type="checkbox"
                    checked={sendConfirmationEmail}
                    onChange={(e) => setSendConfirmationEmail(e.target.checked)}
                    className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500 border-slate-300"
                  />
                  <div className="text-xs">
                    <span className="font-bold text-slate-900 block">
                      Envoyer automatiquement le reçu officiel par email
                    </span>
                    <span className="text-[11px] text-slate-500 font-medium">
                      Un email de confirmation avec facture sera envoyé à {targetCreditEmail || actionTxn.userEmail || 'l\'utilisateur'}.
                    </span>
                  </div>
                </label>
              </div>
            )}

            {/* REJECTION FIELDS */}
            {actionType === 'reject' && (
              <div className="space-y-2">
                <label className="block text-xs font-bold text-slate-700">
                  Motifs fréquents de rejet :
                </label>
                <div className="grid grid-cols-1 gap-1.5">
                  {[
                    'Code transaction SMS introuvable sur le relevé',
                    'Montant non reçu ou inférieur au montant déclaré',
                    'Demande en doublon (déjà créditée précédemment)',
                    'Reçu falsifié ou référence invalide',
                  ].map((presetReason) => (
                    <button
                      key={presetReason}
                      type="button"
                      onClick={() => setAdminNote(presetReason)}
                      className={`text-left p-2 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                        adminNote === presetReason
                          ? 'bg-rose-50 border-rose-300 text-rose-800'
                          : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      • {presetReason}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Note Input */}
            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-slate-700">
                {actionType === 'validate' ? 'Note administrative (audit trail) :' : 'Détail du motif de rejet (obligatoire) :'}
              </label>
              <textarea
                rows={2}
                value={adminNote}
                onChange={(e) => setAdminNote(e.target.value)}
                placeholder={
                  actionType === 'validate'
                    ? 'Ex: Recharge confirmée et créditée sur relevé Wave / Orange Money.'
                    : 'Précisez le motif exact du rejet...'
                }
                className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-xs text-slate-900 font-medium focus:ring-2 focus:ring-indigo-500 focus:bg-white focus:outline-none resize-none transition"
              />
            </div>

            {/* Action Buttons */}
            <div className="flex gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => {
                  setActionTxn(null);
                  setActionType(null);
                  setTargetCreditEmail('');
                }}
                disabled={processingAction}
                className="flex-1 py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl transition cursor-pointer disabled:opacity-50"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={actionType === 'validate' ? handleConfirmValidation : handleConfirmRejection}
                disabled={processingAction}
                className={`flex-1 py-3 text-white font-black text-xs rounded-xl shadow-md transition active:scale-95 cursor-pointer flex items-center justify-center gap-1.5 disabled:opacity-50 ${
                  actionType === 'validate'
                    ? 'bg-emerald-600 hover:bg-emerald-700 shadow-emerald-500/20'
                    : 'bg-rose-600 hover:bg-rose-700 shadow-rose-500/20'
                }`}
              >
                {processingAction ? (
                  <RefreshCw className="w-4 h-4 animate-spin" />
                ) : actionType === 'validate' ? (
                  <>
                    <Check className="w-4 h-4 stroke-[3]" />
                    <span>
                      Confirmer & Créditer (${(parseFloat(customCreditUSD) || Math.abs(actionTxn.amountUSD)).toFixed(2)} USD)
                    </span>
                  </>
                ) : (
                  <>
                    <X className="w-4 h-4 stroke-[3]" />
                    <span>Confirmer le Rejet</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* DIRECT USER BALANCE CREDIT MODAL */}
      {creditModalUser && (
        <div
          onClick={() => setCreditModalUser(null)}
          className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-in fade-in"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-3xl max-w-md w-full p-6 space-y-4 shadow-2xl border border-slate-200"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <div className="w-10 h-10 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center font-bold">
                  <Wallet className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900">Créditer un Utilisateur</h3>
                  <p className="text-[11px] text-slate-500">
                    Ajout immédiat de solde sans délai
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCreditModalUser(null)}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="bg-slate-50 p-3 rounded-2xl border border-slate-200 space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500 font-medium">Bénéficiaire :</span>
                <span className="font-bold text-slate-800 truncate max-w-[200px]">
                  {creditModalUser.displayName || 'Utilisateur'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500 font-medium">Email :</span>
                <span className="font-mono text-slate-700 truncate max-w-[200px]">
                  {creditModalUser.email || 'N/A'}
                </span>
              </div>
              <div className="flex justify-between items-center border-t border-slate-200 pt-1.5">
                <span className="text-slate-500 font-medium">Solde Actuel :</span>
                <div className="flex items-center gap-2">
                  <span className="font-black text-emerald-600">
                    ${creditModalUser.walletBalanceUSD?.toFixed(2) || '0.00'} USD
                  </span>
                  <button
                    type="button"
                    onClick={() => handleDeleteUserBalance(creditModalUser)}
                    disabled={deletingBalanceUid === creditModalUser.uid}
                    className="px-2 py-0.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg text-[10px] font-bold transition flex items-center gap-1 cursor-pointer"
                    title="Remettre immédiatement le solde à 0.00 USD"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>Supprimer solde</span>
                  </button>
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-bold text-slate-700">
                Montant à créditer en USD :
              </label>
              <div className="relative">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 font-black text-sm">
                  $
                </span>
                <input
                  type="number"
                  min="0.1"
                  step="0.1"
                  value={creditModalAmount}
                  onChange={(e) => setCreditModalAmount(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl pl-8 pr-3.5 py-2.5 text-sm text-slate-900 font-black focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                />
              </div>

              {/* Preset quick buttons */}
              <div className="flex items-center gap-1.5 pt-1">
                {['5', '10', '20', '50', '100'].map((val) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setCreditModalAmount(val)}
                    className={`flex-1 py-1 text-xs font-black rounded-lg border transition cursor-pointer ${
                      creditModalAmount === val
                        ? 'bg-emerald-600 text-white border-emerald-600 shadow-2xs'
                        : 'bg-white text-slate-700 hover:bg-slate-50 border-slate-200'
                    }`}
                  >
                    +${val}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-slate-700">
                Motif ou Note interne :
              </label>
              <input
                type="text"
                value={creditModalNote}
                onChange={(e) => setCreditModalNote(e.target.value)}
                placeholder="Ex: Reçu Orange Money validé, geste commercial, bonus VIP..."
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900 font-medium focus:ring-2 focus:ring-emerald-500 focus:outline-none"
              />
            </div>

            <div className="bg-emerald-50/60 p-3 rounded-2xl border border-emerald-100 flex items-center justify-between text-xs">
              <span className="text-emerald-800 font-bold">Nouveau solde estimé :</span>
              <span className="font-black text-emerald-700 text-sm">
                ${((creditModalUser.walletBalanceUSD || 0) + (parseFloat(creditModalAmount) || 0)).toFixed(2)} USD
              </span>
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCreditModalUser(null)}
                className="flex-1 py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl transition cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={handleDirectCreditUser}
                disabled={creditingUser}
                className="flex-1 py-3 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow-md transition active:scale-95 cursor-pointer flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                {creditingUser ? (
                  <RefreshCw className="w-4 h-4 animate-spin" />
                ) : (
                  <>
                    <Check className="w-4 h-4" />
                    <span>Créditer Instantanément</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CREATE NEW USER MODAL */}
      {isCreateUserModalOpen && (
        <div
          onClick={() => setIsCreateUserModalOpen(false)}
          className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-in fade-in"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-3xl max-w-md w-full p-6 space-y-4 shadow-2xl border border-slate-200 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-indigo-50 border border-indigo-200 text-indigo-700 flex items-center justify-center font-bold">
                  <Users className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900">Ajouter un Utilisateur</h3>
                  <p className="text-[11px] text-slate-500">
                    Création manuelle de compte avec solde initial
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsCreateUserModalOpen(false)}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateUser} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Nom complet ou Pseudo :
                </label>
                <input
                  type="text"
                  required
                  value={createUserName}
                  onChange={(e) => setCreateUserName(e.target.value)}
                  placeholder="Ex : Christian Manga"
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2 text-xs font-semibold text-slate-900 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Email ou Numéro de Téléphone :
                </label>
                <input
                  type="text"
                  required
                  value={createUserContact}
                  onChange={(e) => setCreateUserContact(e.target.value)}
                  placeholder="Ex : +237690123456 ou client@gmail.com"
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2 text-xs font-semibold text-slate-900 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                />
                <p className="text-[10px] text-slate-400 mt-0.5">
                  Prend en charge tous les formats de numéros camerounais et internationaux.
                </p>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-bold text-slate-700">
                    Solde d'ouverture initial (USD) :
                  </label>
                  <span className="text-[11px] font-mono font-bold text-emerald-700">
                    ≈ {Math.round((parseFloat(createUserInitialUSD) || 0) * 600).toLocaleString()} FCFA
                  </span>
                </div>
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 font-bold text-sm">
                    $
                  </span>
                  <input
                    type="number"
                    min="0"
                    step="0.1"
                    value={createUserInitialUSD}
                    onChange={(e) => setCreateUserInitialUSD(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl pl-8 pr-3.5 py-2 text-xs font-black text-slate-900 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                  />
                </div>
              </div>

              {/* Rôle */}
              {isSuperAdmin && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Rôle du compte :
                  </label>
                  <select
                    value={createUserRole}
                    onChange={(e) => setCreateUserRole(e.target.value as 'user' | 'sub_admin')}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold text-slate-800 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                  >
                    <option value="user">Client Standard</option>
                    <option value="sub_admin">🛡️ Admin Adjoint (Validation Paiements & VIP)</option>
                  </select>
                </div>
              )}

              {/* Option VIP */}
              <label className="flex items-center gap-2.5 p-3 rounded-xl border border-amber-200 bg-amber-50/50 cursor-pointer">
                <input
                  type="checkbox"
                  checked={createUserIsVIP}
                  onChange={(e) => setCreateUserIsVIP(e.target.checked)}
                  className="rounded border-slate-300 text-amber-500 focus:ring-amber-400"
                />
                <div>
                  <span className="text-xs font-black text-amber-950 flex items-center gap-1">
                    <span>👑 Activer immédiatement le Statut VIP (-25%)</span>
                  </span>
                  <span className="text-[10px] text-amber-800 block">
                    Accorde 25% de remise sur tous les services du catalogue.
                  </span>
                </div>
              </label>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsCreateUserModalOpen(false)}
                  className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl transition cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={creatingUser}
                  className="flex-1 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs rounded-xl shadow-md transition active:scale-95 cursor-pointer flex items-center justify-center gap-1.5 disabled:opacity-50"
                >
                  {creatingUser ? (
                    <RefreshCw className="w-4 h-4 animate-spin" />
                  ) : (
                    <>
                      <Plus className="w-4 h-4 stroke-[3]" />
                      <span>Créer le Compte</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Admin Inline Toast Banner */}
      {adminToast && (
        <div
          className={`fixed bottom-5 right-5 z-[60] max-w-md rounded-2xl px-4 py-3 shadow-2xl border flex items-center justify-between gap-3 text-xs sm:text-sm font-bold animate-in fade-in slide-in-from-bottom-4 ${
            adminToast.type === 'error'
              ? 'bg-rose-950 text-rose-100 border-rose-700'
              : adminToast.type === 'success'
              ? 'bg-emerald-950 text-emerald-100 border-emerald-700'
              : 'bg-slate-900 text-white border-slate-700'
          }`}
        >
          <span>{adminToast.text}</span>
          <button
            type="button"
            onClick={() => setAdminToast(null)}
            className="p-1 rounded-lg hover:bg-white/10 cursor-pointer shrink-0"
            aria-label="Fermer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* In-App Confirmation / Prompt Modal (iframe-safe) */}
      {confirmDialog && (
        <div
          onClick={() => {
            if (!confirmSubmitting) setConfirmDialog(null);
          }}
          className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 max-w-md w-full p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <h3 className="text-base font-black text-slate-900 dark:text-white">
                {confirmDialog.title}
              </h3>
              <button
                type="button"
                disabled={confirmSubmitting}
                onClick={() => setConfirmDialog(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                aria-label="Fermer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 whitespace-pre-line leading-relaxed">
              {confirmDialog.message}
            </p>

            {confirmDialog.withPrompt && (
              <input
                type="text"
                value={confirmPromptValue}
                onChange={(e) => setConfirmPromptValue(e.target.value)}
                placeholder={confirmDialog.promptPlaceholder || 'Saisissez un motif...'}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-2.5 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            )}

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={confirmSubmitting}
                onClick={() => setConfirmDialog(null)}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="button"
                disabled={confirmSubmitting}
                onClick={async () => {
                  const activeDlg = confirmDialog;
                  const val = confirmPromptValue;
                  setConfirmSubmitting(true);
                  try {
                    await activeDlg.onConfirm(activeDlg.withPrompt ? val : undefined);
                  } finally {
                    setConfirmSubmitting(false);
                    setConfirmDialog(null);
                  }
                }}
                className={`min-h-[40px] px-4 py-2 rounded-xl text-white text-xs font-black cursor-pointer disabled:opacity-60 ${
                  confirmDialog.danger
                    ? 'bg-rose-600 hover:bg-rose-700'
                    : 'bg-emerald-600 hover:bg-emerald-700'
                }`}
              >
                {confirmSubmitting ? 'Traitement...' : confirmDialog.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
