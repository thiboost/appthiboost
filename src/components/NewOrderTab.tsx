import React, { useState, useMemo, useEffect } from 'react';
import { authFetch } from '../lib/authSession';
import { isSuperAdminAccount } from '../lib/subAdminUtils';
import {
  Zap,
  Layers,
  Link as LinkIcon,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Clock,
  Shield,
  ShieldCheck,
  Gauge,
  Sparkles,
  Info,
  ChevronRight,
  ChevronDown,
  TrendingUp,
  ArrowRight,
  ArrowUpDown,
  ExternalLink,
  Check,
  XCircle,
  Award,
  Lock,
  MessageSquare,
  Rocket,
  Star,
  Heart,
  Users,
  Eye,
  ThumbsUp,
  Share2,
  RefreshCw,
  Flame,
  ShoppingBag,
  BadgeCheck,
  HelpCircle,
  Send,
  Video,
  Play,
  Instagram,
  ClipboardPaste,
  X,
  Crown,
  Wallet,
  Music,
  Tv,
  AtSign,
  Radio,
  Search,
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { SMMService, Platform, Currency, SMMOrder, UserAccount } from '../types';
import { PLATFORMS_META } from '../data/servicesData';
import { formatCurrency } from '../lib/formatters';
import {
  validateOrderLink,
  validateOrderQuantity,
  validateMassOrderText,
} from '../lib/orderValidation';
import { OrderLinkPreview } from './OrderLinkPreview';
import { PlatformIcon } from './PlatformIcon';
import { PaymentIcon } from './PaymentIcon';
import {
  ServiceActionType,
  ACTION_TYPES_CONFIG,
  getServiceActionType,
  countServicesByActionType,
} from '../utils/serviceClassifier';

interface NewOrderTabProps {
  services: SMMService[];
  balanceUSD: number;
  currency: Currency;
  onOrderCreated: (order: SMMOrder | SMMOrder[], newBalanceUSD: number) => void;
  onOpenDeposit: (missingAmountUSD?: number) => void;
  preSelectedServiceId?: number | null;
  catalogSelectionTimestamp?: number;
  reorderRequest?: {
    serviceId: number;
    link: string;
    quantity: number;
    comments?: string;
    timestamp: number;
  } | null;
  onConsumeReorderRequest?: () => void;
  currentUser?: UserAccount | null;
  onRequireAuth?: () => void;
  vipStatus?: any;
}

export const NewOrderTab: React.FC<NewOrderTabProps> = ({
  services,
  balanceUSD,
  currency,
  onOrderCreated,
  onOpenDeposit,
  preSelectedServiceId,
  catalogSelectionTimestamp,
  reorderRequest,
  onConsumeReorderRequest,
  currentUser,
  onRequireAuth,
  vipStatus,
}) => {
  const isAdmin = Boolean(
    currentUser &&
      (isSuperAdminAccount(currentUser) || currentUser.role === 'sub_admin')
  );
  const [orderMode, setOrderMode] = useState<'single' | 'mass'>(() => {
    try {
      const saved = sessionStorage.getItem('thiboost_order_mode');
      if (saved === 'single' || saved === 'mass') return saved;
    } catch {
      // ignore
    }
    return 'single';
  });

  useEffect(() => {
    try {
      sessionStorage.setItem('thiboost_order_mode', orderMode);
    } catch {
      // ignore
    }
  }, [orderMode]);
  const [selectedPlatform, setSelectedPlatform] = useState<Platform | 'all'>('tiktok');
  const [selectedActionType, setSelectedActionType] = useState<ServiceActionType>('all');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [serviceSortBy, setServiceSortBy] = useState<
    'default' | 'views-first' | 'likes-first' | 'followers-first' | 'price-asc' | 'price-desc'
  >('default');
  const [serviceSearchTerm, setServiceSearchTerm] = useState<string>('');
  const [selectedServiceId, setSelectedServiceId] = useState<number>(
    preSelectedServiceId || services[0]?.id || 6635
  );

  // Form Fields
  const [targetLink, setTargetLink] = useState('');
  const [linkTouched, setLinkTouched] = useState(false);
  const [quantity, setQuantity] = useState<number | ''>('');
  const [quantityTouched, setQuantityTouched] = useState(false);
  const [enableDripFeed, setEnableDripFeed] = useState(false);
  const [dripRuns, setDripRuns] = useState(2);
  const [dripInterval, setDripInterval] = useState(60);

  // Custom comments state ("une ligne = un commentaire")
  const [customComments, setCustomComments] = useState('');
  const [commentsTouched, setCommentsTouched] = useState(false);

  // Mass order state
  const [massOrderText, setMassOrderText] = useState(
    `6635 | https://tiktok.com/@creator/video/123 | 5000\n6636 | https://tiktok.com/@creator/video/456 | 2000`
  );

  // UI state
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const skipNextAutoQtyResetRef = React.useRef(false);

  // Synchronize immediately if a service is selected from the catalog
  React.useEffect(() => {
    if (preSelectedServiceId && !reorderRequest) {
      const found = services.find((s) => s.id === preSelectedServiceId);
      if (found) {
        setSelectedPlatform(found.platform);
        setSelectedCategory('all');
        setServiceSearchTerm('');
        setSelectedServiceId(found.id);
        // Do not prefill quantity: let the user enter whatever number they wish
        setOrderMode('single');

        // Scroll and focus on target link for rapid purchase
        setTimeout(() => {
          const linkInput = document.getElementById('target-link-input');
          if (linkInput) {
            linkInput.focus();
            linkInput.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }
        }, 120);
      }
    }
  }, [preSelectedServiceId, catalogSelectionTimestamp, reorderRequest, services]);

  // Synchronize from 1-tap Reorder action in Orders history
  React.useEffect(() => {
    if (!reorderRequest) return;
    const found = services.find((s) => s.id === reorderRequest.serviceId);
    if (found) {
      skipNextAutoQtyResetRef.current = true;
      setSelectedPlatform(found.platform);
      setSelectedActionType('all');
      setSelectedCategory('all');
      setServiceSearchTerm('');
      setSelectedServiceId(found.id);
    }
    setOrderMode('single');
    setTargetLink(reorderRequest.link || '');
    setLinkTouched(Boolean(reorderRequest.link));
    setQuantity(reorderRequest.quantity || (found?.min ?? 100));
    setQuantityTouched(true);
    setCustomComments(reorderRequest.comments || '');
    setCommentsTouched(Boolean(reorderRequest.comments));
    setErrorMessage(null);
    setSuccessMessage(null);
    onConsumeReorderRequest?.();

    setTimeout(() => {
      const btnOrInput = document.getElementById('target-link-input');
      if (btnOrInput) {
        btnOrInput.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 120);
  }, [reorderRequest, services, onConsumeReorderRequest]);

  // Count services per interaction type for current platform
  const actionTypeCounts = useMemo(() => {
    const relevantServices =
      selectedPlatform === 'all'
        ? services
        : services.filter((s) => s.platform === selectedPlatform);
    return countServicesByActionType(relevantServices);
  }, [services, selectedPlatform]);

  // Filter and sort services by platform, action type, category & search term
  const filteredServices = useMemo(() => {
    const cleanTerm = serviceSearchTerm.trim().toLowerCase();
    const cleanIdMatch = cleanTerm.replace(/^#/, '');
    const isNumericSearch = cleanIdMatch.length > 0 && /^\d+$/.test(cleanIdMatch);

    let list = services.filter((s) => {
      // If user searches by service ID (digits or #ID), match globally so they instantly find the provider service!
      if (isNumericSearch && s.id.toString().includes(cleanIdMatch)) {
        return true;
      }
      const matchPlatform = selectedPlatform === 'all' || s.platform === selectedPlatform;
      const matchAction =
        selectedActionType === 'all' || getServiceActionType(s) === selectedActionType;
      const matchCat = selectedCategory === 'all' || s.category === selectedCategory;
      const matchSearch =
        !cleanTerm ||
        s.name.toLowerCase().includes(cleanTerm) ||
        s.description.toLowerCase().includes(cleanTerm) ||
        s.id.toString().includes(cleanTerm);
      return matchPlatform && matchAction && matchCat && matchSearch;
    });

    if (serviceSortBy === 'price-asc') {
      list.sort((a, b) => a.ratePer1kUSD - b.ratePer1kUSD);
    } else if (serviceSortBy === 'price-desc') {
      list.sort((a, b) => b.ratePer1kUSD - a.ratePer1kUSD);
    } else if (serviceSortBy === 'views-first') {
      list.sort((a, b) => {
        const aIs = getServiceActionType(a) === 'views' ? 0 : 1;
        const bIs = getServiceActionType(b) === 'views' ? 0 : 1;
        if (aIs !== bIs) return aIs - bIs;
        return a.id - b.id;
      });
    } else if (serviceSortBy === 'likes-first') {
      list.sort((a, b) => {
        const aIs = getServiceActionType(a) === 'likes' ? 0 : 1;
        const bIs = getServiceActionType(b) === 'likes' ? 0 : 1;
        if (aIs !== bIs) return aIs - bIs;
        return a.id - b.id;
      });
    } else if (serviceSortBy === 'followers-first') {
      list.sort((a, b) => {
        const aIs = getServiceActionType(a) === 'followers' ? 0 : 1;
        const bIs = getServiceActionType(b) === 'followers' ? 0 : 1;
        if (aIs !== bIs) return aIs - bIs;
        return a.id - b.id;
      });
    }

    return list;
  }, [
    services,
    selectedPlatform,
    selectedActionType,
    selectedCategory,
    serviceSearchTerm,
    serviceSortBy,
  ]);

  // Current selected service
  const currentService = useMemo(() => {
    return services.find((s) => s.id === selectedServiceId) || filteredServices[0] || services[0];
  }, [services, selectedServiceId, filteredServices]);

  // Keep selectedServiceId valid when filters change
  React.useEffect(() => {
    if (filteredServices.length > 0 && !filteredServices.some((s) => s.id === selectedServiceId)) {
      setSelectedServiceId(filteredServices[0].id);
    }
  }, [filteredServices, selectedServiceId]);

  // Auto-sync quantity bounds & reset stale validation states when changing service
  React.useEffect(() => {
    if (!currentService) return;
    if (skipNextAutoQtyResetRef.current) {
      skipNextAutoQtyResetRef.current = false;
      return;
    }
    setErrorMessage(null);
    setQuantityTouched(false);
    const isPackageOrUnit =
      currentService.serviceType === 'Package' ||
      currentService.serviceType === 'Custom Comments Package' ||
      currentService.platform === 'other' ||
      (currentService.min === 1 && currentService.max === 1);
    const isTrafficService = currentService.platform === 'traffic';
    if (isPackageOrUnit) {
      setQuantity(1);
    } else if (isTrafficService && (quantity === '' || quantity === 0)) {
      setQuantity(Math.max(1000, currentService.min || 1000));
    } else if (quantity === '' || (typeof quantity === 'number' && (quantity < currentService.min || quantity > currentService.max))) {
      setQuantity(currentService.min || 100);
    }
  }, [currentService?.id]);

  // Detect if current service requires custom comments
  const isCommentsService = useMemo(() => {
    if (!currentService) return false;
    const name = (currentService.name || '').toLowerCase();
    const cat = (currentService.category || '').toLowerCase();
    if (
      name.includes('comment like') ||
      name.includes('comments like') ||
      name.includes('like comment') ||
      name.includes('random') ||
      name.includes('reply')
    ) {
      return false;
    }
    return (
      currentService.serviceType === 'Custom Comments' ||
      name.includes('custom comment') ||
      name.includes('commentaire personnalisé') ||
      name.includes('commentaires personnalisés') ||
      cat.includes('custom comment')
    );
  }, [currentService]);

  // Parse lines: 1 line = 1 comment
  const parsedComments = useMemo(() => {
    if (!customComments) return [];
    return customComments
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l.length > 0);
  }, [customComments]);

  // Synchronize quantity automatically when typing comments for a comments service
  React.useEffect(() => {
    if (isCommentsService) {
      if (parsedComments.length > 0) {
        setQuantity(parsedComments.length);
      }
    }
  }, [isCommentsService, parsedComments.length]);

  // Real-time strict Link Validation
  const linkValidation = useMemo(() => {
    return validateOrderLink(targetLink, currentService?.platform);
  }, [targetLink, currentService?.platform]);

  // Real-time strict Quantity Validation
  const quantityValidation = useMemo(() => {
    return validateOrderQuantity(
      typeof quantity === 'number' ? quantity : (quantity === '' ? 0 : Number(quantity)),
      currentService?.min || 10,
      currentService?.max || 1000000
    );
  }, [quantity, currentService?.min, currentService?.max]);

  const isVIP = Boolean(vipStatus?.isEligibleForDiscount);

  // Real-time Mass Order Validation
  const massOrderAnalysis = useMemo(() => {
    const analysis = validateMassOrderText(massOrderText, services);
    const discountedTotal = Number(
      (analysis.totalEstimatedCostUSD * (isVIP ? 0.85 : 1.0)).toFixed(4)
    );
    return {
      ...analysis,
      totalEstimatedCostUSD: discountedTotal,
      baseTotalCostUSD: analysis.totalEstimatedCostUSD,
    };
  }, [massOrderText, services, isVIP]);

  // Cost calculation
  const totalQuantity = useMemo(() => {
    const q = typeof quantity === 'number' ? quantity : 0;
    if (enableDripFeed && dripRuns > 1) {
      return q * dripRuns;
    }
    return q;
  }, [quantity, enableDripFeed, dripRuns]);

  const baseRateUSD = currentService?.ratePer1kUSD || 0;
  const effectiveRatePer1k = isVIP ? baseRateUSD * 0.85 : baseRateUSD;

  const isOther =
    currentService?.platform === 'other' ||
    (currentService?.min === 1 && currentService?.max === 1);
  const isTraffic = currentService?.platform === 'traffic';

  const calculatedCostUSD = useMemo(() => {
    if (!currentService || isNaN(totalQuantity) || totalQuantity <= 0) return 0;
    if (isOther) {
      // For Autres / Outils, the displayed price is applied directly per unit
      return Number((effectiveRatePer1k * totalQuantity).toFixed(4));
    }
    if (isTraffic) {
      // For Traffic Web & SEO, the displayed price is applied upon purchase (minimum displayed rate)
      return totalQuantity <= 1000
        ? Number(effectiveRatePer1k.toFixed(4))
        : Number(((effectiveRatePer1k / 1000) * totalQuantity).toFixed(4));
    }
    return Number(((effectiveRatePer1k / 1000) * totalQuantity).toFixed(4));
  }, [currentService, effectiveRatePer1k, totalQuantity, isOther, isTraffic]);

  const isBalanceSufficient = balanceUSD >= calculatedCostUSD;
  const missingAmountUSD = Math.max(0, calculatedCostUSD - balanceUSD);

  const isSingleOrderFormValid =
    linkValidation.isValid &&
    quantityValidation.isValid &&
    isBalanceSufficient &&
    typeof quantity === 'number' &&
    quantity > 0;

  // One-click clipboard paste handler
  const handlePasteLink = async () => {
    try {
      if (navigator?.clipboard?.readText) {
        const text = await navigator.clipboard.readText();
        if (text && text.trim()) {
          setTargetLink(text.trim());
          setLinkTouched(true);
          if (errorMessage) setErrorMessage(null);
          return;
        }
      }
    } catch {
      // Ignore clipboard permission errors
    }
    const input = document.getElementById('target-link-input');
    input?.focus();
  };

  // Single Order Submit Handler
  const handleSingleOrderSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);
    setLinkTouched(true);
    setQuantityTouched(true);

    // Require Auth check (open auth modal silently without flashing error box)
    if (!currentUser) {
      if (onRequireAuth) onRequireAuth();
      return;
    }

    // Focus link field smoothly when empty instead of flashing premature error
    if (!targetLink.trim()) {
      const linkEl = document.getElementById('target-link-input');
      linkEl?.focus();
      return;
    }

    // Strict Link check
    if (!linkValidation.isValid) {
      setErrorMessage(
        linkValidation.error ||
          'Veuillez renseigner un lien ou nom d’utilisateur valide pour la plateforme sélectionnée.'
      );
      return;
    }

    // Comments validation if service requires custom comments
    if (isCommentsService) {
      if (parsedComments.length === 0) {
        setErrorMessage('Veuillez saisir au moins un commentaire dans l’espace dédié (une ligne = un commentaire).');
        setCommentsTouched(true);
        return;
      }
      if (parsedComments.length < currentService.min || parsedComments.length > currentService.max) {
        setErrorMessage(
          `Le nombre de commentaires (${parsedComments.length} lignes) doit être compris entre ${currentService.min.toLocaleString()} et ${currentService.max.toLocaleString()}.`
        );
        return;
      }
    }

    // Strict Quantity limits check
    if (!isCommentsService && !quantityValidation.isValid) {
      setErrorMessage(
        quantityValidation.error ||
          `La quantité doit être strictement comprise entre ${currentService.min.toLocaleString()} et ${currentService.max.toLocaleString()}.`
      );
      return;
    }

    if (!isBalanceSufficient) {
      onOpenDeposit(missingAmountUSD);
      return;
    }

    setSubmitting(true);

    try {
      const orderQty = isCommentsService
        ? parsedComments.length
        : typeof quantity === 'number'
        ? quantity
        : 0;
      const res = await authFetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          serviceId: currentService.id,
          link: targetLink.trim(),
          quantity: orderQty,
          comments: isCommentsService ? parsedComments.join('\n') : undefined,
          discountMultiplier: isVIP ? 0.85 : 1.0,
          expectedCostUSD: calculatedCostUSD,
          dripFeed: enableDripFeed
            ? { runs: dripRuns, interval: dripInterval }
            : undefined,
          userId: currentUser?.uid,
          userEmail: currentUser?.email,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (res.status === 401) {
        if (onRequireAuth) onRequireAuth();
        throw new Error('Votre session a expiré. Veuillez vous reconnecter pour valider votre commande.');
      }
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Erreur lors de la création de la commande.');
      }

      // Success animation
      confetti({
        particleCount: 90,
        spread: 70,
        origin: { y: 0.65 },
      });

      setSuccessMessage(
        `Félicitations ! Votre commande #${data.order.id} a été transmise avec succès au réseau automatisé.`
      );
      onOrderCreated(data.order, data.remainingBalanceUSD);
      setTargetLink('');
      setCustomComments('');
      setCommentsTouched(false);
      setLinkTouched(false);
      setQuantityTouched(false);
    } catch (err: any) {
      setErrorMessage(err.message || 'Une erreur est survenue lors de la validation.');
    } finally {
      setSubmitting(false);
    }
  };

  // Mass Order Submit Handler
  const handleMassOrderSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    // Require Auth check
    if (!currentUser) {
      if (onRequireAuth) onRequireAuth();
      setErrorMessage('Veuillez créer un compte ou vous connecter pour passer des commandes groupées.');
      return;
    }

    if (massOrderAnalysis.validCount === 0) {
      setErrorMessage(
        'Aucune commande valide trouvée. Veuillez vérifier le format de vos lignes (service_id | lien | quantité).'
      );
      return;
    }

    if (massOrderAnalysis.invalidCount > 0) {
      const firstError = massOrderAnalysis.lines.find((l) => !l.isValid);
      setErrorMessage(
        `Le lot contient ${massOrderAnalysis.invalidCount} ligne(s) invalide(s). (Ex: Ligne ${firstError?.lineNumber} : ${firstError?.error}). Veuillez corriger ou retirer les lignes erronées avant de soumettre.`
      );
      return;
    }

    if (balanceUSD < massOrderAnalysis.totalEstimatedCostUSD) {
      setErrorMessage(
        `Solde insuffisant pour ce lot groupé (${formatCurrency(balanceUSD, currency)} dispo vs ${formatCurrency(massOrderAnalysis.totalEstimatedCostUSD, currency)} requis).`
      );
      return;
    }

    const parsedOrders = massOrderAnalysis.lines
      .filter((l) => l.isValid && l.serviceId && l.link && l.quantity)
      .map((l) => ({
        serviceId: l.serviceId!,
        link: l.link!,
        quantity: l.quantity!,
      }));

    setSubmitting(true);

    try {
      const res = await authFetch('/api/orders/mass', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          massOrders: parsedOrders,
          discountMultiplier: isVIP ? 0.85 : 1.0,
          userId: currentUser?.uid,
          userEmail: currentUser?.email,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (res.status === 401) {
        if (onRequireAuth) onRequireAuth();
        throw new Error('Votre session a expiré. Veuillez vous reconnecter pour valider votre lot.');
      }
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Erreur lors de la commande groupée.');
      }

      confetti({
        particleCount: 100,
        spread: 75,
        origin: { y: 0.6 },
      });

      setSuccessMessage(
        `Lot de ${data.count} commandes groupées créé avec succès ! Total débité : ${formatCurrency(data.totalChargedUSD, currency)}`
      );
      if (Array.isArray(data.orders) && data.orders.length > 0) {
        onOrderCreated(data.orders, data.remainingBalanceUSD);
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Erreur lors du traitement de la commande groupée.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div id="new-order-container" className="space-y-5 sm:space-y-6 animate-in fade-in duration-300">
      {/* Mode Switcher: Single vs Mass Order */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-slate-900 p-2 sm:p-2.5 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-2xs">
        <div className="flex items-center gap-1.5 sm:gap-2">
          <button
            id="mode-single-btn"
            type="button"
            onClick={() => {
              setOrderMode('single');
              setErrorMessage(null);
            }}
            className={`flex items-center gap-2 px-3.5 sm:px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition cursor-pointer ${
              orderMode === 'single'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Zap className="w-4 h-4" />
            <span>Commande Simple</span>
          </button>

          <button
            id="mode-mass-btn"
            type="button"
            onClick={() => {
              setOrderMode('mass');
              setErrorMessage(null);
            }}
            className={`flex items-center gap-2 px-3.5 sm:px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition cursor-pointer ${
              orderMode === 'mass'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Layers className="w-4 h-4" />
            <span>Commande en Masse</span>
            <span className="text-[10px] bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 px-1.5 py-0.2 rounded font-semibold hidden sm:inline">
              Multi-liens
            </span>
          </button>
        </div>

        <div className="hidden sm:flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 px-2 sm:pr-3 tabular-nums-data">
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
          <span>Démarrage automatique instantané</span>
        </div>
      </div>

      {/* Pre-Selected Service Alert from Catalog */}
      {preSelectedServiceId && currentService && currentService.id === preSelectedServiceId && (
        <div className="p-3.5 sm:p-4 bg-gradient-to-r from-indigo-500/10 via-purple-500/10 to-indigo-500/10 dark:from-indigo-950/50 dark:via-purple-950/50 dark:to-indigo-950/50 border border-indigo-400/40 dark:border-indigo-600/50 rounded-2xl flex items-center justify-between gap-3 text-xs shadow-xs animate-in fade-in slide-in-from-top-2">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-indigo-600 to-purple-600 text-white flex items-center justify-center font-black shrink-0 shadow-xs">
              <Sparkles className="w-5 h-5 text-amber-300" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-black text-indigo-950 dark:text-indigo-200 text-xs sm:text-sm">
                  Service sélectionné : #{currentService.id} • {currentService.name}
                </span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 border border-emerald-300/40">
                  Prêt à commander
                </span>
              </div>
              <p className="text-slate-600 dark:text-slate-300 text-[11px] mt-0.5">
                Catégorie : <strong>{currentService.category}</strong> • Tarif : <strong>{formatCurrency(effectiveRatePer1k, currency)}</strong> {isOther ? 'par unité' : 'pour 1 000'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              const el = document.getElementById('target-link-input');
              if (el) {
                el.focus();
                el.scrollIntoView({ behavior: 'smooth', block: 'center' });
              }
            }}
            className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-xl shadow-xs shrink-0 cursor-pointer hidden sm:flex items-center gap-1"
          >
            <span>Renseigner le lien</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Notifications / Alerts */}
      {errorMessage && (
        <div className="p-4 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900/60 rounded-2xl text-rose-800 dark:text-rose-200 text-xs sm:text-sm flex items-start gap-3 shadow-xs animate-in fade-in">
          <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
          <div className="flex-1">
            <p className="font-bold">Information importante</p>
            <p className="mt-0.5">{errorMessage}</p>
          </div>
          <button
            onClick={() => setErrorMessage(null)}
            className="text-rose-500 hover:text-rose-700 font-bold text-xs cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {successMessage && (
        <div className="p-4 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-900/60 rounded-2xl text-emerald-800 dark:text-emerald-200 text-xs sm:text-sm flex items-start gap-3 shadow-xs animate-in fade-in">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
          <div className="flex-1">
            <p className="font-bold">Commande enregistrée !</p>
            <p className="mt-0.5">{successMessage}</p>
          </div>
          <button
            onClick={() => setSuccessMessage(null)}
            className="text-emerald-500 hover:text-emerald-700 font-bold text-xs cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {orderMode === 'single' ? (
        /* SINGLE ORDER WORKFLOW */
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 sm:gap-6">
          {/* Main Form: 2 Cols */}
          <div className="lg:col-span-2 bg-white dark:bg-slate-900 p-5 sm:p-7 rounded-3xl border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-6">
            
            {/* STEP 1: CHOOSE PLATFORM */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <label className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-slate-800 dark:text-slate-200">
                  <span className="w-5 h-5 rounded-full bg-indigo-600 text-white flex items-center justify-center text-[11px] font-black">
                    1
                  </span>
                  <span>Choisissez votre Réseau Social</span>
                </label>
                <span className="text-[11px] text-slate-500 font-medium">
                  Cliquez sur la plateforme de votre choix
                </span>
              </div>

              <div className="flex flex-wrap gap-1.5 sm:gap-2 pt-0.5">
                {(Object.keys(PLATFORMS_META) as Platform[]).map((plt) => {
                  const meta = PLATFORMS_META[plt];
                  const isSel = selectedPlatform === plt;
                  const count = services.filter((s) => s.platform === plt).length;
                  if (count === 0) return null;

                  return (
                    <button
                      key={plt}
                      type="button"
                      title={`${meta.name} (${count} options)`}
                      onClick={() => {
                        setSelectedPlatform(plt);
                        setSelectedCategory('all');
                        setServiceSearchTerm('');
                        const firstInPlt = services.find((s) => s.platform === plt);
                        if (firstInPlt) setSelectedServiceId(firstInPlt.id);
                      }}
                      className={`inline-flex items-center gap-1.5 pl-1.5 pr-2.5 py-1.5 min-h-[36px] rounded-xl border text-left transition-all duration-150 cursor-pointer group ${
                        isSel
                          ? 'bg-indigo-50 dark:bg-indigo-950/70 border-indigo-500 ring-2 ring-indigo-200/80 dark:ring-indigo-800/70 shadow-xs text-indigo-950 dark:text-indigo-100'
                          : 'bg-slate-50/90 dark:bg-slate-800/50 border-slate-200/80 dark:border-slate-700/80 text-slate-700 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800 hover:border-slate-300 dark:hover:border-slate-600'
                      }`}
                    >
                      <PlatformIcon
                        platform={plt}
                        className="w-4 h-4 rounded-[5px] shadow-2xs shrink-0 transition-transform duration-150 group-hover:scale-110"
                      />
                      <span className={`text-[11px] sm:text-xs leading-none whitespace-nowrap ${isSel ? 'font-black' : 'font-semibold'}`}>
                        {meta.name}
                      </span>
                      {isSel && (
                        <span className="w-3.5 h-3.5 rounded-full bg-indigo-600 text-white flex items-center justify-center shrink-0">
                          <Check className="w-2.5 h-2.5 stroke-[3]" />
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* STEP 2: CATEGORY & SERVICE */}
            <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
              <div className="flex items-center justify-between">
                <label className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-slate-800 dark:text-slate-200">
                  <span className="w-5 h-5 rounded-full bg-indigo-600 text-white flex items-center justify-center text-[11px] font-black">
                    2
                  </span>
                  <span>Sélectionnez votre Type de Boost & Service</span>
                </label>
                <span className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400">
                  {filteredServices.length} formule(s) disponible(s)
                </span>
              </div>

              {/* ACTION TYPE SELECTOR & SORT: Vues, Likes, Followers, etc. */}
              <div className="p-3 sm:p-3.5 bg-slate-50/90 dark:bg-slate-800/80 rounded-2xl border border-slate-200/90 dark:border-slate-800 space-y-2">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-1.5 text-xs font-black text-slate-800 dark:text-slate-200 uppercase tracking-wider">
                    <span>🎯</span>
                    <span>Trier & Filtrer par Action :</span>
                  </div>
                  <div className="flex items-center gap-2">
                    {selectedActionType !== 'all' && (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedActionType('all');
                          setSelectedCategory('all');
                        }}
                        className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                      >
                        Tous types ({actionTypeCounts.all})
                      </button>
                    )}
                    <div className="flex items-center gap-1 text-[11px] text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-800 px-2 py-0.5 rounded-lg border border-slate-200 dark:border-slate-700 shadow-2xs">
                      <ArrowUpDown className="w-3 h-3 text-slate-400" />
                      <select
                        value={serviceSortBy}
                        onChange={(e) => setServiceSortBy(e.target.value as any)}
                        className="bg-transparent font-bold focus:outline-none cursor-pointer text-slate-700 dark:text-slate-200 text-[11px]"
                        aria-label="Trier les formules"
                      >
                        <option value="default" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100">Tri: Recommandé</option>
                        <option value="views-first" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100">Tri: 👁️ Vues en 1er</option>
                        <option value="likes-first" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100">Tri: ❤️ Likes en 1er</option>
                        <option value="followers-first" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100">Tri: 👥 Followers en 1er</option>
                        <option value="price-asc" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100">Prix: Moins cher</option>
                        <option value="price-desc" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100">Prix: Plus élevé</option>
                      </select>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar -mx-1 px-1">
                  {(
                    [
                      'all',
                      'views',
                      'likes',
                      'followers',
                      'comments',
                      'shares',
                      'watchtime',
                      'other',
                    ] as ServiceActionType[]
                  ).map((actKey) => {
                    const meta = ACTION_TYPES_CONFIG[actKey];
                    const count = actionTypeCounts[actKey] || 0;
                    const isSel = selectedActionType === actKey;

                    return (
                      <button
                        key={actKey}
                        type="button"
                        onClick={() => {
                          setSelectedActionType(actKey);
                          setSelectedCategory('all');
                        }}
                        className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition border cursor-pointer shrink-0 ${
                          isSel
                            ? meta.activeClass
                            : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
                        }`}
                      >
                        <span>{meta.icon}</span>
                        <span>{meta.shortLabel}</span>
                        <span
                          className={`text-[10px] px-1.5 py-0.2 rounded-full font-black ${
                            isSel
                              ? 'bg-white/20 text-white'
                              : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          {count}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* SEARCH INPUT BY NAME OR #ID */}
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="service-search-input"
                  type="text"
                  value={serviceSearchTerm}
                  onChange={(e) => setServiceSearchTerm(e.target.value)}
                  placeholder="Rechercher rapidement une formule par nom ou #ID (ex: vues, 6635)..."
                  className="w-full min-h-[44px] bg-slate-50/90 dark:bg-slate-800/90 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 text-xs sm:text-sm font-medium rounded-xl pl-10 pr-10 py-2.5 focus:ring-2 focus:ring-indigo-500 focus:outline-none placeholder:text-slate-400 dark:placeholder:text-slate-500 transition shadow-2xs"
                />
                {serviceSearchTerm && (
                  <button
                    type="button"
                    onClick={() => setServiceSearchTerm('')}
                    aria-label="Effacer la recherche"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-700 transition cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Service Dropdown with enhanced rate & speed details */}
              <div className="space-y-1.5">
                <label htmlFor="service-select" className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  Formule & Service exact :
                </label>
                <div className="relative">
                  <select
                    id="service-select"
                    value={selectedServiceId}
                    onChange={(e) => setSelectedServiceId(Number(e.target.value))}
                    className="w-full bg-slate-50/90 dark:bg-slate-800/90 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 text-xs sm:text-sm font-semibold rounded-xl pl-4 pr-9 py-3 focus:ring-2 focus:ring-indigo-500 focus:outline-none cursor-pointer transition shadow-2xs"
                  >
                    {filteredServices.map((s) => {
                      const act = ACTION_TYPES_CONFIG[getServiceActionType(s)];
                      const sIsUnit = s.platform === 'other' || (s.min === 1 && s.max === 1);
                      const unitSuffix = sIsUnit ? '/ unité' : '/ 1 000';
                      const effectiveRate = isVIP ? s.ratePer1kUSD * 0.85 : s.ratePer1kUSD;
                      return (
                        <option key={s.id} value={s.id} className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100">
                          {act.icon} #{s.id} — {s.name} • {formatCurrency(effectiveRate, currency)} {unitSuffix}
                        </option>
                      );
                    })}
                  </select>
                  <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              </div>

              {/* Highlight Service Badge details */}
              {currentService && (
                <div className="p-3.5 rounded-2xl bg-indigo-50/60 dark:bg-indigo-950/40 border border-indigo-100 dark:border-indigo-900/60 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 flex-wrap">
                    <PlatformIcon platform={currentService.platform} className="w-5 h-5 rounded-md shadow-2xs shrink-0" />
                    <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded border inline-flex items-center gap-1 ${ACTION_TYPES_CONFIG[getServiceActionType(currentService)].badgeClass}`}>
                      <span>{ACTION_TYPES_CONFIG[getServiceActionType(currentService)].icon}</span>
                      <span>{ACTION_TYPES_CONFIG[getServiceActionType(currentService)].shortLabel}</span>
                    </span>
                    <span className="font-bold text-indigo-950 dark:text-indigo-200">
                      {currentService.name}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-[11px] font-bold text-indigo-700 dark:text-indigo-300">
                    <span className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-800 border border-indigo-200 dark:border-indigo-800">
                      ⏱️ Délai moyen : {currentService.averageTime || 'Immédiat'}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-800 border border-indigo-200 dark:border-indigo-800">
                      🛡️ {currentService.refillDays > 0 ? `${currentService.refillDays}j Refill` : 'Qualité certifiée'}
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* STEP 3: LINK & QUANTITY INPUT FORM */}
            <form onSubmit={handleSingleOrderSubmit} className="space-y-4 pt-2 border-t border-slate-100 dark:border-slate-800">
              <div className="flex items-center justify-between">
                <label className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-slate-800 dark:text-slate-200">
                  <span className="w-5 h-5 rounded-full bg-indigo-600 text-white flex items-center justify-center text-[11px] font-black">
                    3
                  </span>
                  <span>Renseignez votre Lien & Quantité</span>
                </label>
                <span className="text-[11px] text-emerald-600 dark:text-emerald-400 font-bold flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Aucun mot de passe requis
                </span>
              </div>

              {/* Target Link Input */}
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5 flex items-center justify-between">
                  <span>Lien ou Identifiant public</span>
                  <span className="text-[11px] text-slate-400 font-normal">
                    Format : <strong className="text-slate-700 dark:text-slate-200 font-bold uppercase">{currentService?.platform}</strong>
                  </span>
                </label>

                <div className="relative">
                  <div className="absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400">
                    <LinkIcon className="w-4 h-4" />
                  </div>

                  <input
                    id="target-link-input"
                    type="text"
                    value={targetLink}
                    onBlur={() => setLinkTouched(true)}
                    onChange={(e) => {
                      setTargetLink(e.target.value);
                      if (!linkTouched) setLinkTouched(true);
                      if (errorMessage) setErrorMessage(null);
                    }}
                    placeholder={
                      linkValidation.helperTip ||
                      `Collez votre lien ici (ex: https://${currentService?.platform || 'tiktok'}.com/@votre_compte...)`
                    }
                    className={`w-full text-sm rounded-xl pl-10 pr-24 py-3 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:ring-2 focus:outline-none transition ${
                      linkTouched && targetLink.trim()
                        ? !linkValidation.isValid
                          ? 'bg-rose-50/60 dark:bg-rose-950/40 border-2 border-rose-400 dark:border-rose-500 text-rose-950 dark:text-rose-100 focus:ring-rose-500'
                          : linkValidation.warning
                          ? 'bg-amber-50/60 dark:bg-amber-950/40 border-2 border-amber-400 dark:border-amber-500 text-slate-900 dark:text-amber-100 focus:ring-amber-500'
                          : 'bg-emerald-50/40 dark:bg-emerald-950/30 border-2 border-emerald-400 dark:border-emerald-500 text-slate-900 dark:text-white focus:ring-emerald-500'
                        : 'bg-slate-50/70 dark:bg-slate-800/80 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:ring-indigo-500 focus:bg-white dark:focus:bg-slate-800'
                    }`}
                  />

                  {/* Actions inside input: Paste / Clear & Status Icon */}
                  <div className="absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center gap-1.5">
                    {targetLink.trim() ? (
                      <button
                        type="button"
                        onClick={() => {
                          setTargetLink('');
                          setLinkTouched(false);
                        }}
                        title="Effacer le lien"
                        className="p-1 rounded-md text-slate-400 hover:text-slate-600 hover:bg-slate-200/60 dark:hover:bg-slate-700 transition"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={handlePasteLink}
                        title="Coller depuis le presse-papier"
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/70 dark:hover:bg-indigo-900 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 shadow-2xs transition"
                      >
                        <ClipboardPaste className="w-3.5 h-3.5" />
                        <span>Coller</span>
                      </button>
                    )}

                    {/* Icon indicator */}
                    {linkTouched && targetLink.trim() && (
                      <div className="pointer-events-none">
                        {!linkValidation.isValid ? (
                          <XCircle className="w-4 h-4 text-rose-500" />
                        ) : linkValidation.warning ? (
                          <AlertTriangle className="w-4 h-4 text-amber-500" />
                        ) : (
                          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* Validation Feedback */}
                {linkTouched && targetLink.trim() && (
                  <div className="mt-2 space-y-1">
                    {!linkValidation.isValid && (
                      <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 text-xs flex items-start gap-2">
                        <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                        <div>
                          <p className="font-bold">{linkValidation.error}</p>
                          {linkValidation.helperTip && (
                            <p className="text-[11px] text-rose-700 dark:text-rose-300 mt-0.5 font-normal">
                              Format attendu : <span className="font-mono">{linkValidation.helperTip}</span>
                            </p>
                          )}
                        </div>
                      </div>
                    )}

                    {linkValidation.isValid && !linkValidation.warning && (
                      <div className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5 px-1">
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Format de lien conforme et prêt pour injection automatique</span>
                      </div>
                    )}
                  </div>
                )}

                {!linkTouched && (
                  <div className="mt-1.5 text-[11px] text-slate-500 flex items-center gap-1">
                    <Info className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                    <span>Assurez-vous que votre compte ou vidéo est bien en mode <strong>Public</strong>.</span>
                  </div>
                )}

                {/* Dynamic Instant Link Preview (Directly rendered upon link input) */}
                {targetLink.trim().length >= 2 && (
                  <OrderLinkPreview
                    targetLink={targetLink}
                    platform={currentService?.platform}
                    isValidLink={linkValidation.isValid}
                    serviceName={currentService?.name}
                    onSwitchPlatform={(newPlat) => {
                      setSelectedPlatform(newPlat);
                      const matching = services.find((s) => s.platform === newPlat);
                      if (matching) {
                        setSelectedServiceId(matching.id);
                      }
                    }}
                  />
                )}
              </div>

              {/* Custom Comments for Comment Services */}
              {isCommentsService && (
                <div className="p-4 rounded-2xl bg-indigo-50/50 dark:bg-indigo-950/40 border-2 border-indigo-200 dark:border-indigo-800 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div className="w-7 h-7 rounded-lg bg-indigo-600 text-white flex items-center justify-center shadow-xs">
                        <MessageSquare className="w-4 h-4" />
                      </div>
                      <div>
                        <h4 className="text-xs font-bold text-indigo-950 dark:text-indigo-200">
                          Commentaires Personnalisés
                        </h4>
                        <p className="text-[11px] text-indigo-700 dark:text-indigo-300">
                          1 ligne = 1 commentaire distinct
                        </p>
                      </div>
                    </div>

                    <span className="px-2.5 py-1 rounded-full text-[10px] font-black bg-indigo-600 text-white uppercase tracking-wider">
                      {parsedComments.length} détecté(s)
                    </span>
                  </div>

                  <textarea
                    id="custom-comments-input"
                    rows={4}
                    value={customComments}
                    onBlur={() => setCommentsTouched(true)}
                    onChange={(e) => {
                      setCustomComments(e.target.value);
                      if (!commentsTouched) setCommentsTouched(true);
                      if (errorMessage) setErrorMessage(null);
                    }}
                    placeholder={`Superbe publication ! 🔥\nTrès bon contenu, continue comme ça ! 👏\nExcellente vidéo, très inspirante ! 🚀`}
                    className="w-full text-xs font-mono leading-relaxed rounded-xl p-3 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 border border-indigo-200 dark:border-indigo-700 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                  />
                </div>
              )}

              {/* Quantity Input */}
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5 flex items-center justify-between">
                  <span>Quantité à booster</span>
                  <span className="text-[11px] text-slate-500 font-normal">
                    Min : <strong className="text-slate-800 dark:text-slate-200 font-bold">{(currentService?.min ?? 10).toLocaleString()}</strong> — Max :{' '}
                    <strong className="text-slate-800 dark:text-slate-200 font-bold">{(currentService?.max ?? 1000000).toLocaleString()}</strong>
                  </span>
                </label>

                <div className="relative">
                  <input
                    id="quantity-input"
                    type="number"
                    min={currentService?.min || 10}
                    max={currentService?.max || 1000000}
                    value={quantity}
                    placeholder={`Saisissez le nombre souhaité (ex: ${(currentService?.min ?? 100).toLocaleString()} à ${(currentService?.max ?? 100000).toLocaleString()})`}
                    onBlur={() => setQuantityTouched(true)}
                    onChange={(e) => {
                      const valStr = e.target.value;
                      if (valStr === '') {
                        setQuantity('');
                      } else {
                        const val = parseInt(valStr, 10);
                        setQuantity(isNaN(val) ? '' : val);
                      }
                      if (!quantityTouched) setQuantityTouched(true);
                      if (errorMessage) setErrorMessage(null);
                    }}
                    className={`w-full font-black text-lg rounded-xl px-4 py-3 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:ring-2 focus:outline-none transition ${
                      quantityTouched && quantity !== '' && !quantityValidation.isValid
                        ? 'bg-rose-50/60 dark:bg-rose-950/40 border-2 border-rose-400 dark:border-rose-500 text-rose-950 dark:text-rose-100 focus:ring-rose-500'
                        : 'bg-slate-50/70 dark:bg-slate-800/80 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:ring-indigo-500 focus:bg-white dark:focus:bg-slate-800'
                    }`}
                  />
                  <span className="absolute right-4 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-500 dark:text-slate-400">
                    unités
                  </span>
                </div>

                {quantityTouched && quantity === '' && (
                  <p className="text-[11px] text-amber-600 dark:text-amber-400 mt-1.5 font-semibold">
                    Veuillez saisir le nombre d'unités souhaité (minimum : {(currentService?.min ?? 10).toLocaleString()}).
                  </p>
                )}

                {quantityTouched && quantity !== '' && !quantityValidation.isValid && (
                  <p className="text-[11px] text-rose-600 dark:text-rose-400 mt-1.5 font-semibold">
                    {quantityValidation.error}
                  </p>
                )}

                {/* Quick-pick quantity chips */}
                {!isOther && !isCommentsService && currentService && (
                  <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                    {Array.from(new Set([currentService.min, 500, 1000, 5000, 10000]))
                      .filter((val) => val >= currentService.min && val <= currentService.max)
                      .sort((a, b) => a - b)
                      .map((presetQty) => {
                        const isSelQty = quantity === presetQty;
                        return (
                          <button
                            key={presetQty}
                            type="button"
                            onClick={() => {
                              setQuantity(presetQty);
                              setQuantityTouched(true);
                              if (errorMessage) setErrorMessage(null);
                            }}
                            className={`min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-extrabold tabular-nums border transition cursor-pointer ${
                              isSelQty
                                ? 'bg-indigo-600 text-white border-indigo-600 shadow-2xs'
                                : 'bg-slate-50 dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-indigo-400 hover:bg-indigo-50/50 dark:hover:bg-slate-800'
                            }`}
                          >
                            {presetQty === currentService.min ? `Min (${presetQty.toLocaleString('fr-FR')})` : presetQty.toLocaleString('fr-FR')}
                          </button>
                        );
                      })}
                  </div>
                )}

              </div>

              {/* Drip Feed (Organic delivery) Option */}
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
                <div className="flex items-center justify-between">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      id="dripfeed-toggle"
                      type="checkbox"
                      checked={enableDripFeed}
                      onChange={(e) => setEnableDripFeed(e.target.checked)}
                      className="w-4 h-4 rounded text-indigo-600 bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-600 focus:ring-indigo-500 cursor-pointer"
                    />
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                      Livraison Progressive Échelonnée (Drip-Feed)
                    </span>
                  </label>
                  <span className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold flex items-center gap-1">
                    <TrendingUp className="w-3.5 h-3.5" />
                    Croissance Organique
                  </span>
                </div>

                {enableDripFeed && (
                  <div className="mt-3 grid grid-cols-2 gap-3 bg-slate-50 dark:bg-slate-800 p-3.5 rounded-xl border border-slate-200 dark:border-slate-700">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                        Nombre d'envois (Runs)
                      </label>
                      <input
                        type="number"
                        min="2"
                        max="100"
                        value={dripRuns}
                        onChange={(e) => setDripRuns(Math.max(2, parseInt(e.target.value, 10) || 2))}
                        className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 text-xs rounded-lg px-3 py-2"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                        Intervalle (Minutes)
                      </label>
                      <input
                        type="number"
                        min="10"
                        max="1440"
                        value={dripInterval}
                        onChange={(e) =>
                          setDripInterval(Math.max(10, parseInt(e.target.value, 10) || 10))
                        }
                        className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 text-xs rounded-lg px-3 py-2"
                      />
                    </div>
                    <div className="col-span-2 text-[11px] text-slate-600 dark:text-slate-300">
                      Total distribué : <strong className="text-slate-900 dark:text-white">{totalQuantity.toLocaleString()}</strong> ({typeof quantity === 'number' ? quantity.toLocaleString() : 0} x {dripRuns} fois toutes les {dripInterval} min)
                    </div>
                  </div>
                )}
              </div>

              {/* Main Submit Action Trigger */}
              <div className="pt-2">
                <button
                  id="submit-single-order-btn"
                  type={!currentUser || !isBalanceSufficient ? 'button' : 'submit'}
                  onClick={() => {
                    if (!currentUser) {
                      if (onRequireAuth) onRequireAuth();
                    } else if (!isBalanceSufficient) {
                      onOpenDeposit(missingAmountUSD);
                    }
                  }}
                  disabled={
                    submitting ||
                    (currentUser &&
                      isBalanceSufficient &&
                      (quantity === '' ||
                        (linkTouched && !linkValidation.isValid) ||
                        (quantityTouched && !quantityValidation.isValid)))
                  }
                  className={`w-full py-4 px-6 rounded-2xl font-black text-sm sm:text-base flex flex-col items-center justify-center transition-all shadow-md ${
                    !currentUser || !isBalanceSufficient
                      ? 'bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-100 hover:bg-slate-300 dark:hover:bg-slate-700 cursor-pointer border border-slate-300/80 dark:border-slate-600'
                      : isSingleOrderFormValid && !submitting
                      ? 'bg-gradient-to-r from-indigo-600 via-purple-600 to-pink-600 hover:from-indigo-500 hover:to-pink-500 text-white shadow-indigo-500/25 hover:shadow-indigo-500/40 active:scale-[0.99] cursor-pointer'
                      : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-not-allowed border border-slate-300/80 dark:border-slate-700'
                  }`}
                >
                  {submitting ? (
                    <span className="flex items-center gap-2">
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      Transmission immédiate au serveur automatisé...
                    </span>
                  ) : !currentUser ? (
                    <span className="flex items-center gap-2">
                      <Lock className="w-4 h-4" />
                      Connexion requise pour valider ma commande
                    </span>
                  ) : !isBalanceSufficient ? (
                    <div className="flex flex-col items-center text-center">
                      <span className="flex items-center gap-2 text-amber-700 dark:text-amber-400 font-bold">
                        <AlertCircle className="w-4 h-4" />
                        Solde insuffisant • Recharger mon compte
                      </span>
                      <span className="text-[11px] text-slate-600 dark:text-slate-300 font-normal mt-0.5">
                        Il vous manque {formatCurrency(missingAmountUSD, currency)} pour lancer cette commande
                      </span>
                    </div>
                  ) : (
                    <div className="flex flex-col items-center text-center">
                      <span
                        className={`flex items-center gap-2 font-black text-base ${
                          isSingleOrderFormValid
                            ? 'text-white'
                            : 'text-slate-800 dark:text-slate-100'
                        }`}
                      >
                        <Rocket
                          className={`w-5 h-5 ${
                            isSingleOrderFormValid
                              ? 'text-amber-300'
                              : 'text-indigo-600 dark:text-indigo-400'
                          }`}
                        />
                        Lancer mon Boost maintenant • {formatCurrency(calculatedCostUSD, currency)}
                      </span>
                      <span
                        className={`text-[11px] font-medium mt-0.5 ${
                          isSingleOrderFormValid
                            ? 'text-indigo-100'
                            : 'text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        Démarrage automatique dans les 0 à 10 prochaines minutes
                      </span>
                    </div>
                  )}
                </button>
              </div>
            </form>
          </div>

          {/* Right Column: Order Summary Spec & Peace of Mind (High Conversion Box) */}
          <div className="space-y-4">
            {/* Live Order Quotation Card */}
            {currentService && (
            <div className="bg-gradient-to-br from-indigo-50/90 via-white to-purple-50/50 dark:from-slate-900 dark:via-slate-900 dark:to-indigo-950/60 p-5 sm:p-6 rounded-3xl border-2 border-indigo-200/80 dark:border-indigo-900 shadow-sm space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-indigo-100 dark:border-slate-800">
                <span className="text-xs font-black text-indigo-950 dark:text-indigo-200 uppercase tracking-wider flex items-center gap-1.5">
                  <ShoppingBag className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                  Devis en Temps Réel
                </span>
                <span className="text-xs px-2.5 py-0.5 rounded-full bg-indigo-600 text-white font-black">
                  #{currentService.id}
                </span>
              </div>

              {/* Service details */}
              <div className="space-y-1">
                <h3 className="font-extrabold text-slate-900 dark:text-white text-sm leading-snug">
                  {currentService.name}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
                  {currentService.description}
                </p>
              </div>

              {/* Quick Spec Matrix */}
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="bg-white dark:bg-slate-800/80 p-2.5 rounded-xl border border-slate-200/80 dark:border-slate-700">
                  <div className="text-[10px] text-slate-400 font-semibold flex items-center gap-1">
                    <Clock className="w-3 h-3 text-amber-500" />
                    Délai Moyen
                  </div>
                  <div className="font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                    {currentService.averageTime || '0-10 min'}
                  </div>
                </div>

                <div className="bg-white dark:bg-slate-800/80 p-2.5 rounded-xl border border-slate-200/80 dark:border-slate-700">
                  <div className="text-[10px] text-slate-400 font-semibold flex items-center gap-1">
                    <Shield className="w-3 h-3 text-emerald-500" />
                    Option Refill
                  </div>
                  <div className="font-bold text-emerald-600 dark:text-emerald-400 mt-0.5 truncate">
                    {(currentService.refillDays || 0) > 0 ? `${currentService.refillDays}j Refill` : 'Standard'}
                  </div>
                </div>

                <div className="bg-white dark:bg-slate-800/80 p-2.5 rounded-xl border border-slate-200/80 dark:border-slate-700">
                  <div className="text-[10px] text-slate-400 font-semibold flex items-center gap-1">
                    <Gauge className="w-3 h-3 text-sky-500" />
                    Vitesse Flux
                  </div>
                  <div className="font-bold text-slate-900 dark:text-slate-100 mt-0.5 truncate">
                    {currentService.speed || 'Rapide'}
                  </div>
                </div>

                <div className="bg-white dark:bg-slate-800/80 p-2.5 rounded-xl border border-slate-200/80 dark:border-slate-700">
                  <div className="text-[10px] text-slate-400 font-semibold flex items-center gap-1">
                    <Layers className="w-3 h-3 text-purple-500" />
                    {isOther ? 'Tarif Unitaire' : 'Tarif / 1 000'}
                  </div>
                  <div className="font-bold text-purple-700 dark:text-purple-300 mt-0.5">
                    {formatCurrency(baseRateUSD, currency)}
                  </div>
                </div>
              </div>

              {/* Price Calculation Breakdown */}
              <div className="pt-2 border-t border-indigo-100 dark:border-slate-800 space-y-2 tabular-nums-data">
                <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
                  <span>Quantité sélectionnée :</span>
                  <span className="font-bold text-slate-900 dark:text-slate-200">
                    {totalQuantity.toLocaleString()} {isOther ? 'unité(s)' : 'unités'}
                  </span>
                </div>

                <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
                  <span>Tarif unitaire appliqué :</span>
                  <span className="font-semibold text-slate-700 dark:text-slate-300">
                    {isOther
                      ? `${formatCurrency(effectiveRatePer1k, currency)} / unité`
                      : `${formatCurrency(effectiveRatePer1k, currency)} / 1 000`}
                  </span>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-slate-200 dark:border-slate-800">
                  <span className="text-xs font-black text-slate-800 dark:text-slate-200 uppercase">
                    Total net à régler :
                  </span>
                  <div className="text-right">
                    <div className="text-2xl font-black text-indigo-600 dark:text-indigo-400">
                      {formatCurrency(calculatedCostUSD, currency)}
                    </div>
                  </div>
                </div>

                {/* Balance status */}
                <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
                    <span>Votre solde disponible :</span>
                    <span className="font-bold text-emerald-600 dark:text-emerald-400">
                      {formatCurrency(balanceUSD, currency)}
                    </span>
                  </div>

                  <div className="flex items-center justify-between">
                    <span className="text-slate-600 dark:text-slate-400">Solde après commande :</span>
                    <span
                      className={`font-bold ${
                        isBalanceSufficient ? 'text-slate-900 dark:text-white' : 'text-rose-600 font-black'
                      }`}
                    >
                      {isBalanceSufficient
                        ? formatCurrency(balanceUSD - calculatedCostUSD, currency)
                        : 'Solde insuffisant'}
                    </span>
                  </div>
                </div>

                {/* Direct Deposit Callout if balance is insufficient */}
                {!isBalanceSufficient && (
                  <div className="pt-2">
                    <button
                      type="button"
                      onClick={() => onOpenDeposit(missingAmountUSD)}
                      className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-black text-xs flex items-center justify-center gap-2 transition shadow-sm cursor-pointer"
                    >
                      <Zap className="w-4 h-4" />
                      <span>Recharger mon solde</span>
                    </button>
                    <div className="flex items-center justify-center gap-1.5 mt-2 flex-wrap">
                      <PaymentIcon operator="Orange Money" className="w-5 h-5 rounded-md shadow-2xs" />
                      <PaymentIcon operator="MTN MoMo" className="w-5 h-5 rounded-md shadow-2xs" />
                      <PaymentIcon operator="Wave" className="w-5 h-5 rounded-md shadow-2xs" />
                      <PaymentIcon operator="Carte Bancaire" className="w-5 h-5 rounded-md shadow-2xs" />
                      <PaymentIcon operator="Crypto" className="w-5 h-5 rounded-md shadow-2xs" />
                      <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 ml-1">
                        Orange Money, MoMo, Wave, Carte & Crypto
                      </span>
                    </div>
                  </div>
                )}
              </div>
            </div>
            )}

            {/* Satisfaction Guarantee & Security Box */}
            <div className="bg-white dark:bg-slate-900 p-5 rounded-3xl border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-3 text-xs">
              <div className="flex items-center gap-2 text-slate-900 dark:text-white font-black">
                <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>Pourquoi commander sur ThiBoost ?</span>
              </div>

              <ul className="space-y-2.5 text-[11px] text-slate-600 dark:text-slate-400">
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                  <span>
                    <strong>Sécurité Totale :</strong> Votre mot de passe n'est jamais demandé. Seul votre lien public suffit.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                  <span>
                    <strong>Algorithme Respecté :</strong> Flux d'injection régulier et naturel protégeant vos comptes et pages contre tout bannissement.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                  <span>
                    <strong>Recharge (Refill) :</strong> Remplacement automatique en cas de baisse sur les services compatibles.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                  <span>
                    <strong>Support Local 24/7 :</strong> Assistance directe par ticket ou sur WhatsApp pour répondre à toutes vos questions.
                  </span>
                </li>
              </ul>
            </div>

            {/* Beginner Quick Guide */}
            <div className="bg-gradient-to-br from-slate-50 to-indigo-50/30 dark:from-slate-800/40 dark:to-indigo-950/20 p-4.5 rounded-3xl border border-slate-200/70 dark:border-slate-800 text-xs space-y-2">
              <span className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                <HelpCircle className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                Comment ça marche ?
              </span>
              <div className="space-y-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                <p><strong>1.</strong> Sélectionnez votre plateforme et le type de boost désiré.</p>
                <p><strong>2.</strong> Collez le lien public de votre vidéo ou profil et ajustez la quantité.</p>
                <p><strong>3.</strong> Validez votre commande et regardez vos statistiques monter en direct !</p>
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* MASS ORDER FORM */
        <div className="bg-white dark:bg-slate-900 p-6 rounded-3xl border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-4">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Layers className="w-4 h-4 text-indigo-600" />
              Passer des Commandes en Masse (Mass Order)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Entrez une commande par ligne au format standard :{' '}
              <code className="bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded text-indigo-700 dark:text-indigo-300 font-mono text-xs">
                service_id | lien_cible | quantité
              </code>
            </p>
          </div>

          <form onSubmit={handleMassOrderSubmit} className="space-y-4">
            <textarea
              id="mass-order-textarea"
              rows={7}
              value={massOrderText}
              onChange={(e) => {
                setMassOrderText(e.target.value);
                if (errorMessage) setErrorMessage(null);
              }}
              className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 font-mono text-xs sm:text-sm rounded-2xl p-4 focus:ring-2 focus:ring-indigo-500 focus:outline-none focus:bg-white dark:focus:bg-slate-800 transition"
              placeholder="6635 | https://tiktok.com/@creator/video/123 | 5000"
            />

            {/* Mass Order Live Analysis Card */}
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-xs space-y-2">
              <div className="flex items-center justify-between font-bold text-slate-800 dark:text-slate-200">
                <span>Analyse du lot :</span>
                <span className="text-indigo-600 dark:text-indigo-400 font-black">
                  {massOrderAnalysis.validCount} valide(s) / {massOrderAnalysis.lines.length} ligne(s)
                </span>
              </div>

              <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
                <span>Coût total estimé :</span>
                <span className="text-base font-black text-slate-900 dark:text-white">
                  {formatCurrency(massOrderAnalysis.totalEstimatedCostUSD, currency)}
                </span>
              </div>
            </div>

            {currentUser && balanceUSD < massOrderAnalysis.totalEstimatedCostUSD ? (
              <button
                type="button"
                onClick={() =>
                  onOpenDeposit(Math.max(0, massOrderAnalysis.totalEstimatedCostUSD - balanceUSD))
                }
                className="w-full py-3.5 px-6 rounded-2xl font-bold text-sm bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white shadow-md flex items-center justify-center gap-2 transition cursor-pointer"
              >
                <Zap className="w-4 h-4" />
                <span>
                  Solde insuffisant ({formatCurrency(balanceUSD, currency)}) • Recharger mon compte
                </span>
              </button>
            ) : (
              <button
                id="submit-mass-order-btn"
                type="submit"
                disabled={
                  submitting ||
                  massOrderAnalysis.validCount === 0 ||
                  massOrderAnalysis.invalidCount > 0
                }
                className="w-full py-3.5 px-6 rounded-2xl font-bold text-sm bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white shadow-md disabled:from-slate-200 disabled:to-slate-200 dark:disabled:from-slate-800 dark:disabled:to-slate-800 disabled:bg-slate-200 dark:disabled:bg-slate-800 disabled:text-slate-600 dark:disabled:text-slate-300 disabled:cursor-not-allowed transition cursor-pointer"
              >
                {submitting ? (
                  'Validation du lot...'
                ) : (
                  `Exécuter le lot groupé (${formatCurrency(massOrderAnalysis.totalEstimatedCostUSD, currency)})`
                )}
              </button>
            )}
          </form>
        </div>
      )}
    </div>
  );
};
