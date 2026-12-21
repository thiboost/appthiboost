import React, { useState, useMemo, useEffect } from 'react';
import {
  Search,
  RefreshCw,
  ExternalLink,
  CheckCircle2,
  Clock,
  AlertTriangle,
  RotateCcw,
  Download,
  Filter,
  Copy,
  Check,
  MessageSquare,
  ShieldCheck,
  ChevronDown,
  Globe,
  ShoppingBag,
  AlertCircle,
  X,
} from 'lucide-react';
import { SMMOrder, Currency, OrderStatus, UserAccount } from '../types';
import { PLATFORMS_META } from '../data/servicesData';
import { PlatformIcon } from './PlatformIcon';
import { formatCurrency, formatDate } from '../lib/formatters';
import { authFetch } from '../lib/authSession';
import { sanitizeSafeHttpUrl } from '../lib/urlSafety';

interface OrdersTabProps {
  orders: SMMOrder[];
  currency: Currency;
  onRefillRequested: (orderId: string) => void;
  onRefreshOrders: () => void;
  onReorder?: (order: SMMOrder) => void;
  onStartNewOrder?: () => void;
  currentUser?: UserAccount | null;
}

export const OrdersTab: React.FC<OrdersTabProps> = ({
  orders,
  currency,
  onRefillRequested,
  onRefreshOrders,
  onReorder,
  onStartNewOrder,
  currentUser,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [platformFilter, setPlatformFilter] = useState<string>('all');
  const [refillingOrderId, setRefillingOrderId] = useState<string | null>(null);
  const [copiedOrderId, setCopiedOrderId] = useState<string | null>(null);
  const [refillFeedback, setRefillFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Silent persistence without surfacing technical storage details in UI
  useEffect(() => {
    if (orders.length > 0) {
      try {
        localStorage.setItem('thiboost_orders_cache', JSON.stringify(orders));
      } catch {
        // silent fallback
      }
    }
  }, [orders]);

  const handleManualRefresh = async () => {
    setIsRefreshing(true);
    try {
      await authFetch('/api/orders/sync-all', { method: 'POST' }).catch(() => null);
      await onRefreshOrders();
    } finally {
      setTimeout(() => setIsRefreshing(false), 500);
    }
  };


  const handleCopyOrderId = async (id: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    try {
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(id);
      } else {
        const textArea = document.createElement('textarea');
        textArea.value = id;
        document.body.appendChild(textArea);
        textArea.select();
        document.execCommand('copy');
        document.body.removeChild(textArea);
      }
      setCopiedOrderId(id);
      setTimeout(() => {
        setCopiedOrderId((prev) => (prev === id ? null : prev));
      }, 2000);
    } catch (err) {
      console.error('Erreur lors de la copie dans le presse-papier:', err);
    }
  };

  // Dynamically compute available platforms from orders and standard catalog
  const platformOptions = useMemo(() => {
    const counts: Record<string, number> = {};
    orders.forEach((o) => {
      const p = (o.platform || 'other').toLowerCase();
      counts[p] = (counts[p] || 0) + 1;
    });

    const knownKeys = Object.keys(PLATFORMS_META);
    const allPlatKeys = Array.from(new Set([...knownKeys, ...Object.keys(counts)]));

    return allPlatKeys
      .map((key) => {
        const meta = PLATFORMS_META[key as any];
        const name = meta ? meta.name : key.charAt(0).toUpperCase() + key.slice(1);
        const count = counts[key.toLowerCase()] || 0;
        return {
          id: key.toLowerCase(),
          name,
          count,
        };
      })
      .filter((opt) => opt.count > 0 || PLATFORMS_META[opt.id as any]);
  }, [orders]);

  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      const matchSearch =
        o.id.toLowerCase().includes(searchQuery.toLowerCase()) ||
        o.serviceName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        o.link.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (o.providerOrderId && o.providerOrderId.toString().includes(searchQuery));

      const matchStatus =
        statusFilter === 'all' || o.status.toLowerCase() === statusFilter.toLowerCase();

      const matchPlatform =
        platformFilter === 'all' ||
        (o.platform || '').toLowerCase() === platformFilter.toLowerCase();

      return matchSearch && matchStatus && matchPlatform;
    });
  }, [orders, searchQuery, statusFilter, platformFilter]);

  const handleRefill = async (orderId: string) => {
    setRefillingOrderId(orderId);
    setRefillFeedback(null);
    try {
      const res = await authFetch(`/api/orders/${encodeURIComponent(orderId)}/refill`, { method: 'POST' });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        onRefillRequested(orderId);
        setRefillFeedback({
          type: 'success',
          text: data.message || `Demande de refill envoyée pour la commande ${orderId}.`,
        });
      } else {
        setRefillFeedback({
          type: 'error',
          text: data.error || 'Le réapprovisionnement (Refill) est indisponible pour cette commande pour le moment.',
        });
      }
    } catch {
      setRefillFeedback({
        type: 'error',
        text: 'Erreur réseau lors de la demande de refill. Veuillez réessayer.',
      });
    } finally {
      setTimeout(() => setRefillingOrderId(null), 600);
    }
  };

  const getStatusBadge = (status: OrderStatus) => {
    switch (status) {
      case 'Completed':
        return (
          <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
            <CheckCircle2 className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
            Terminé
          </span>
        );
      case 'In Progress':
        return (
          <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-800">
            <RefreshCw className="w-3 h-3 animate-spin text-sky-600 dark:text-sky-400" />
            En cours
          </span>
        );
      case 'Processing':
        return (
          <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
            <Clock className="w-3 h-3 text-indigo-600 dark:text-indigo-400" />
            Traitement
          </span>
        );
      case 'Pending':
        return (
          <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
            <Clock className="w-3 h-3 text-amber-600 dark:text-amber-400" />
            En attente
          </span>
        );
      case 'Partial':
        return (
          <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800">
            <AlertTriangle className="w-3 h-3 text-purple-600 dark:text-purple-400" />
            Partiel
          </span>
        );
      case 'Canceled':
        return (
          <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800">
            Annulé
          </span>
        );
      case 'Refunded':
        return (
          <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700">
            <ShieldCheck className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
            Remboursé
          </span>
        );
      default:
        return (
          <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
            {status}
          </span>
        );
    }
  };

  const exportCSV = () => {
    const headers = 'ID,ProviderOrderID,Service,Plateforme,Lien,Quantite,PrixUSD,Statut,Date\n';
    const rows = filteredOrders
      .map(
        (o) =>
          `"${o.id}","${o.providerOrderId || ''}","${o.serviceName.replace(/"/g, '""')}","${o.platform}","${o.link}",${o.quantity},${o.chargeUSD},"${o.status}","${o.createdAt}"`
      )
      .join('\n');
    const blob = new Blob([headers + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `commandes-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div id="orders-tab-container" className="space-y-5">
      {/* Header & Stats Banner */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 gap-4 shadow-xs">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <RefreshCw className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
            Historique & Suivi des Commandes
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Suivi en temps réel de l&apos;avancement et de la livraison de vos commandes.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={handleManualRefresh}
            disabled={isRefreshing}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-700/80 transition shadow-2xs cursor-pointer disabled:opacity-75"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 ${isRefreshing ? 'animate-spin' : ''}`} />
            {isRefreshing ? 'Actualisation...' : 'Actualiser'}
          </button>
          <button
            onClick={exportCSV}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold hover:bg-slate-100 dark:hover:bg-slate-700/80 transition shadow-2xs cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-slate-600 dark:text-slate-300" />
            CSV
          </button>
        </div>
      </div>

      {/* Refill / Status Feedback Banner */}
      {refillFeedback && (
        <div
          className={`rounded-2xl p-4 flex items-center justify-between gap-3 text-xs sm:text-sm animate-fade-in shadow-xs border ${
            refillFeedback.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
              : 'bg-rose-50 dark:bg-rose-950/60 border-rose-300 dark:border-rose-800 text-rose-800 dark:text-rose-200'
          }`}
        >
          <div className="flex items-center gap-3">
            {refillFeedback.type === 'success' ? (
              <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
            )}
            <div className="font-semibold">{refillFeedback.text}</div>
          </div>
          <button
            type="button"
            onClick={() => setRefillFeedback(null)}
            className="p-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer shrink-0"
            aria-label="Fermer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Filter and Search Bar */}
      <div className="flex flex-col gap-2">
        <div className="flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between">
          {/* Status Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
          {[
            { id: 'all', label: 'Toutes' },
            { id: 'In Progress', label: 'En cours' },
            { id: 'Pending', label: 'En attente' },
            { id: 'Processing', label: 'Traitement' },
            { id: 'Completed', label: 'Terminées' },
            { id: 'Refunded', label: 'Remboursées' },
            { id: 'Canceled', label: 'Annulées' },
          ].map((st) => (
            <button
              key={st.id}
              onClick={() => setStatusFilter(st.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition border cursor-pointer ${
                statusFilter === st.id
                  ? 'bg-indigo-600 text-white border-indigo-600 shadow-2xs'
                  : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              {st.label}
            </button>
          ))}
        </div>

        {/* Dropdown for Platform Filter + Search input */}
        <div className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center">
          {/* Platform Filter Dropdown */}
          <div className="relative min-w-[190px]">
            <div className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400 flex items-center">
              <Globe className="w-4 h-4 text-indigo-500" />
            </div>
            <select
              id="platform-filter-select"
              value={platformFilter}
              onChange={(e) => setPlatformFilter(e.target.value)}
              className="w-full appearance-none bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 text-xs font-bold rounded-xl pl-9 pr-8 py-2.5 focus:ring-2 focus:ring-indigo-500 focus:outline-none shadow-2xs transition cursor-pointer"
            >
              <option value="all">🌐 Toutes plateformes ({orders.length})</option>
              {platformOptions.map((plat) => (
                <option key={plat.id} value={plat.id}>
                  {plat.name} ({plat.count})
                </option>
              ))}
            </select>
            <ChevronDown className="w-4 h-4 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>

          {/* Search input */}
          <div className="relative w-full sm:w-64 md:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Rechercher par ID, lien ou service..."
              className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 text-xs rounded-xl pl-9 pr-4 py-2.5 focus:ring-2 focus:ring-indigo-500 focus:outline-none placeholder-slate-400 shadow-2xs transition"
            />
          </div>
        </div>
      </div>
    </div>

      {/* Orders Table / Cards */}
      {filteredOrders.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 p-10 sm:p-12 text-center rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
          <div className="w-12 h-12 rounded-2xl bg-indigo-50 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400 flex items-center justify-center mx-auto mb-3 border border-indigo-100 dark:border-indigo-800/60">
            {orders.length === 0 ? <ShoppingBag className="w-6 h-6" /> : <Filter className="w-6 h-6" />}
          </div>
          <h3 className="text-slate-900 dark:text-slate-100 font-bold text-base">
            {orders.length === 0 ? 'Aucune commande pour le moment' : 'Aucune commande trouvée'}
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-md mx-auto">
            {orders.length === 0
              ? 'Lancez votre premier boost en quelques secondes : choisissez un réseau, collez votre lien et suivez la livraison ici en direct.'
              : `Aucune commande ne correspond aux filtres actuels${
                  platformFilter !== 'all' ? ` pour la plateforme "${platformFilter}"` : ''
                }${statusFilter !== 'all' ? ` avec le statut "${statusFilter}"` : ''}.`}
          </p>
          {orders.length === 0 && onStartNewOrder && (
            <button
              type="button"
              onClick={onStartNewOrder}
              className="mt-4 min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-extrabold shadow-xs transition cursor-pointer"
            >
              <ShoppingBag className="w-4 h-4" />
              <span>Passer ma première commande</span>
            </button>
          )}
          {(platformFilter !== 'all' || statusFilter !== 'all' || searchQuery) && (
            <button
              type="button"
              onClick={() => {
                setPlatformFilter('all');
                setStatusFilter('all');
                setSearchQuery('');
              }}
              className="mt-3.5 min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 text-indigo-600 dark:text-indigo-400 text-xs font-bold hover:bg-indigo-100 transition cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Réinitialiser tous les filtres
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {filteredOrders.map((order) => {
            const delivered = order.quantity - order.remains;
            const progressPercent = Math.min(
              100,
              Math.max(0, Math.round((delivered / order.quantity) * 100))
            );
            const meta = PLATFORMS_META[order.platform] || PLATFORMS_META.instagram;


            return (
              <div
                key={order.id}
                className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-3 hover:border-indigo-200 dark:hover:border-slate-700 transition"
              >
                {/* Header of Order Card */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
                  <div className="flex items-center gap-2 flex-wrap">
                    {/* Order ID with Quick Copy Button */}
                    <div className="flex items-center gap-1 bg-slate-50 dark:bg-slate-800/90 px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700">
                      <span className="font-mono font-bold text-slate-900 dark:text-slate-100 text-xs sm:text-sm">
                        {order.id}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => handleCopyOrderId(order.id, e)}
                        className={`flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold transition-all cursor-pointer ${
                          copiedOrderId === order.id
                            ? 'bg-emerald-500 text-white shadow-2xs'
                            : 'text-slate-500 hover:text-indigo-600 dark:text-slate-400 dark:hover:text-indigo-300 bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 hover:border-indigo-300'
                        }`}
                        title="Copier l'identifiant de la commande"
                        aria-label={`Copier l'identifiant ${order.id}`}
                      >
                        {copiedOrderId === order.id ? (
                          <>
                            <Check className="w-3 h-3 text-white" />
                            <span className="text-[10px] font-black">Copié !</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" />
                            <span className="text-[10px]">Copier</span>
                          </>
                        )}
                      </button>
                    </div>

                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded border inline-flex items-center gap-1.5 ${meta.badgeBg}`}>
                      <PlatformIcon platform={order.platform} className="w-3.5 h-3.5 rounded-xs shrink-0" />
                      <span>{meta.name}</span>
                    </span>
                    {order.providerOrderId && (
                      <button
                        type="button"
                        onClick={(e) => handleCopyOrderId(order.providerOrderId!.toString(), e)}
                        className={`text-[10px] font-mono font-semibold px-2 py-0.5 rounded border transition cursor-pointer flex items-center gap-1 ${
                          copiedOrderId === order.providerOrderId.toString()
                            ? 'bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border-emerald-300'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-slate-300'
                        }`}
                        title="Copier l'identifiant Thiboost"
                      >
                        {copiedOrderId === order.providerOrderId.toString() ? (
                          <>
                            <Check className="w-2.5 h-2.5 text-emerald-500" />
                            <span>Copié !</span>
                          </>
                        ) : (
                          <span>Thiboost #{order.providerOrderId}</span>
                        )}
                      </button>
                    )}
                    <span className="text-slate-400 text-xs">•</span>
                    <span className="text-slate-500 dark:text-slate-400 text-xs">{formatDate(order.createdAt)}</span>
                  </div>

                  <div className="flex items-center gap-2">
                    {order.status === 'Canceled' && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700 shadow-2xs">
                        <ShieldCheck className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                        Garantie active
                      </span>
                    )}
                    {getStatusBadge(order.status)}
                  </div>
                </div>

                {/* Service Name & Target Link */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-1">
                  <div className="md:col-span-2">
                    <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100 leading-snug">{order.serviceName}</h4>
                    {sanitizeSafeHttpUrl(order.link) ? (
                      <a
                        href={sanitizeSafeHttpUrl(order.link)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1 mt-1 font-mono truncate max-w-xl"
                      >
                        <ExternalLink className="w-3 h-3 shrink-0" />
                        <span className="truncate">{order.link}</span>
                      </a>
                    ) : (
                      <span className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1 mt-1 font-mono truncate max-w-xl">
                        <ExternalLink className="w-3 h-3 shrink-0" />
                        <span className="truncate">{order.link}</span>
                      </span>
                    )}
                  </div>

                  <div className="flex items-center justify-between md:justify-end gap-6 text-xs text-slate-600 dark:text-slate-400 tabular-nums-data">
                    <div>
                      <div className="text-[10px] text-slate-400 font-semibold">Quantité</div>
                      <div className="font-bold text-slate-900 dark:text-slate-100 text-sm">{order.quantity.toLocaleString()}</div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-400 font-semibold">Tarif</div>
                      <div className="font-bold text-emerald-600 dark:text-emerald-400 text-sm">
                        {formatCurrency(order.chargeUSD, currency)}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Progress bar & details */}
                <div className="bg-slate-50 dark:bg-slate-800/60 p-3 rounded-xl border border-slate-200/80 dark:border-slate-700/80 space-y-2 tabular-nums-data">
                  <div className="flex items-center justify-between text-xs">
                    <div className="flex flex-wrap items-center gap-2 sm:gap-3 text-slate-500 dark:text-slate-400 text-[11px]">
                      <span>
                        Départ : <strong className="text-slate-800 dark:text-slate-200 font-semibold">{order.startCount}</strong>
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        Reste : <strong className="text-slate-800 dark:text-slate-200 font-semibold">{order.remains.toLocaleString()}</strong>
                      </span>
                      {order.speedRate && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>
                            Vitesse : <strong className="text-indigo-600 dark:text-indigo-400 font-semibold">{order.speedRate}</strong>
                          </span>
                        </>
                      )}
                    </div>
                    <div className="font-bold text-indigo-600 dark:text-indigo-400 text-xs">{progressPercent}%</div>
                  </div>

                  {/* Progress track */}
                  <div className="w-full h-2 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-700 ${
                        order.status === 'Completed'
                          ? 'bg-emerald-500'
                          : 'bg-indigo-600 dark:bg-indigo-500'
                      }`}
                      style={{ width: `${progressPercent}%` }}
                    />
                  </div>
                </div>

                {/* Custom Comments Display (1 line = 1 comment) */}
                {order.comments && (
                  <div className="bg-indigo-50/70 dark:bg-indigo-950/40 p-3 rounded-xl border border-indigo-200/80 dark:border-indigo-800/80 text-xs space-y-1.5">
                    <div className="text-[11px] font-bold text-indigo-950 dark:text-indigo-300 flex items-center justify-between">
                      <span className="flex items-center gap-1.5">
                        <MessageSquare className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                        Commentaires personnalisés enregistrés ({order.comments.split('\n').filter((l) => l.trim().length > 0).length} lignes) :
                      </span>
                      <span className="text-[10px] bg-indigo-200/70 dark:bg-indigo-900/60 text-indigo-900 dark:text-indigo-200 px-2 py-0.5 rounded-md font-semibold">
                        1 ligne = 1 commentaire
                      </span>
                    </div>
                    <div className="font-mono text-[11px] text-slate-800 dark:text-slate-200 bg-white dark:bg-slate-900 p-2 rounded-lg border border-indigo-100 dark:border-indigo-900/60 whitespace-pre-line max-h-24 overflow-y-auto leading-relaxed">
                      {order.comments}
                    </div>
                  </div>
                )}

                {/* 7-Day Guarantee Refund Status / Action */}
                {order.status === 'Refunded' || order.refunded ? (
                  <div className="bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 rounded-xl p-3 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2 shadow-2xs">
                    <div className="flex items-center gap-2 text-emerald-900 dark:text-emerald-200">
                      <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                      <div>
                        <span className="font-bold text-emerald-800 dark:text-emerald-300">Remboursement exécuté : </span>
                        <span>{order.refundReason || 'Commande remboursée sur votre solde.'}</span>
                        {order.refundedAt && (
                          <span className="text-[11px] text-emerald-600 dark:text-emerald-400 block sm:inline sm:ml-2 font-mono">
                            ({formatDate(order.refundedAt)})
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="font-black text-emerald-700 dark:text-emerald-300 text-sm whitespace-nowrap">
                      +{formatCurrency(order.refundAmountUSD || order.chargeUSD, currency)}
                    </div>
                  </div>
                ) : order.status === 'Canceled' ? (
                  <div className="bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 rounded-xl p-3 text-xs flex items-center justify-between gap-3 shadow-2xs">
                    <div className="flex items-center gap-2.5 text-emerald-900 dark:text-emerald-200">
                      <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                      <div>
                        <div className="font-bold text-xs flex items-center gap-1.5">
                          <span>Garantie active</span>
                          <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-300">
                            Protection automatique
                          </span>
                        </div>
                        <div className="text-[11px] text-emerald-800 dark:text-emerald-300/90 mt-0.5">
                          Cette commande a été annulée. Votre solde est intégralement protégé par la garantie Thiboost.
                        </div>
                      </div>
                    </div>
                    <div className="font-bold text-emerald-700 dark:text-emerald-300 text-xs whitespace-nowrap bg-emerald-100/70 dark:bg-emerald-900/40 px-2.5 py-1 rounded-lg">
                      {formatCurrency(order.chargeUSD, currency)} sécurisé
                    </div>
                  </div>
                ) : null}

                {/* Action footer */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                  <div className="text-slate-500 dark:text-slate-400 text-[11px]">
                    {order.dripFeed ? (
                      <span className="text-indigo-600 dark:text-indigo-400 font-semibold">
                        Drip-Feed: {order.dripFeed.runs} envois toutes les {order.dripFeed.interval}m
                      </span>
                    ) : (
                      <span>Livraison directe haute priorité</span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {onReorder && (
                      <button
                        type="button"
                        onClick={() => onReorder(order)}
                        className="min-h-[38px] flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-indigo-50 dark:hover:bg-indigo-950/60 text-slate-700 dark:text-slate-200 hover:text-indigo-700 dark:hover:text-indigo-300 border border-slate-200 dark:border-slate-700 text-xs font-bold transition active:scale-95 cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Recommander</span>
                      </button>
                    )}

                    {order.refillAvailable && (
                      <div>
                        {order.refillStatus === 'In Refill' ? (
                          <span className="text-xs font-semibold text-sky-600 dark:text-sky-400 flex items-center gap-1">
                            <RefreshCw className="w-3 h-3 animate-spin" />
                            Refill en cours...
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleRefill(order.id)}
                            disabled={refillingOrderId === order.id}
                            className="min-h-[38px] flex items-center gap-1 px-3 py-1.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/80 hover:bg-indigo-100 dark:hover:bg-indigo-900 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800/80 text-xs font-bold transition active:scale-95 cursor-pointer shadow-2xs disabled:opacity-60"
                          >
                            <RotateCcw className="w-3 h-3" />
                            Demander Refill (Garantie)
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
