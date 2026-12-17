import React, { useMemo } from 'react';
import {
  TrendingUp,
  Activity,
  PieChart as PieIcon,
  BarChart3,
} from 'lucide-react';
import {
  PieChart,
  Pie,
  Cell,
  Tooltip,
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Legend,
} from 'recharts';
import { SMMOrder, Currency } from '../types';
import { formatCurrency } from '../lib/formatters';

interface AnalyticsTabProps {
  orders: SMMOrder[];
  balanceUSD: number;
  currency: Currency;
}

const COLORS = ['#4F46E5', '#06B6D4', '#10B981', '#F59E0B', '#EC4899', '#8B5CF6', '#3B82F6', '#EF4444'];

export const AnalyticsTab: React.FC<AnalyticsTabProps> = ({
  orders,
  balanceUSD,
  currency,
}) => {
  const platformData = useMemo(() => {
    const counts: Record<string, number> = {};
    orders.forEach((o) => {
      counts[o.platform] = (counts[o.platform] || 0) + o.quantity;
    });

    return Object.keys(counts).map((plt) => ({
      name: plt.charAt(0).toUpperCase() + plt.slice(1),
      value: counts[plt],
    }));
  }, [orders]);

  const timelineData = useMemo(() => {
    if (orders.length === 0) {
      return [{ date: 'Aujourd’hui', orders: 0, spendUSD: 0 }];
    }

    const groups: Record<string, { orders: number; spendUSD: number }> = {};
    orders.forEach((o) => {
      const d = new Date(o.createdAt);
      const dateLabel = `${d.getDate()}/${d.getMonth() + 1}`;
      if (!groups[dateLabel]) {
        groups[dateLabel] = { orders: 0, spendUSD: 0 };
      }
      groups[dateLabel].orders += 1;
      groups[dateLabel].spendUSD += o.chargeUSD;
    });

    return Object.keys(groups).map((k) => ({
      date: k,
      orders: groups[k].orders,
      spendUSD: Number(groups[k].spendUSD.toFixed(4)),
    }));
  }, [orders]);

  const totalSpentUSD = useMemo(() => {
    return orders.reduce((sum, o) => sum + o.chargeUSD, 0);
  }, [orders]);

  const completedCount = orders.filter((o) => o.status === 'Completed').length;
  const inProgressCount = orders.filter(
    (o) => o.status === 'In Progress' || o.status === 'Processing' || o.status === 'Pending'
  ).length;
  const canceledCount = orders.filter((o) => o.status === 'Canceled').length;

  const realSuccessRate = useMemo(() => {
    if (orders.length === 0) return '100%';
    const rate = ((orders.length - canceledCount) / orders.length) * 100;
    return `${rate.toFixed(1)}%`;
  }, [orders, canceledCount]);

  return (
    <div id="analytics-tab-container" className="space-y-6">
      {/* Top Banner */}
      <div className="bg-white dark:bg-slate-900 p-5 sm:p-6 rounded-3xl border border-slate-200/80 dark:border-slate-800 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2.5 tracking-tight">
            <Activity className="w-5 h-5 text-indigo-600 dark:text-indigo-400 shrink-0" />
            <span>Statistiques de Croissance</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            Visualisez les performances de vos campagnes, la distribution par réseau et les volumes livrés.
          </p>
        </div>

        <div className="text-xs font-semibold text-slate-600 dark:text-slate-300 tabular-nums-data">
          Solde actuel · <span className="font-bold text-emerald-600 dark:text-emerald-400">{formatCurrency(balanceUSD, currency)}</span>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white dark:bg-slate-900 p-4 sm:p-5 rounded-3xl border border-slate-200/80 dark:border-slate-800 space-y-1.5">
          <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            Dépenses Totales
          </div>
          <div className="text-lg sm:text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums-data">
            {formatCurrency(totalSpentUSD, currency)}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1 tabular-nums-data">
            <TrendingUp className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>{orders.length} commande(s) au total</span>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 p-4 sm:p-5 rounded-3xl border border-slate-200/80 dark:border-slate-800 space-y-1.5">
          <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            Commandes Totales
          </div>
          <div className="text-lg sm:text-2xl font-bold text-indigo-600 dark:text-indigo-400 tabular-nums-data">
            {orders.length}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums-data">
            {completedCount} terminées · {inProgressCount} en cours
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 p-4 sm:p-5 rounded-3xl border border-slate-200/80 dark:border-slate-800 space-y-1.5">
          <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            Taux de Réussite
          </div>
          <div className="text-lg sm:text-2xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums-data">
            {realSuccessRate}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            Basé sur l'historique réel
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 p-4 sm:p-5 rounded-3xl border border-slate-200/80 dark:border-slate-800 space-y-1.5">
          <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            Accès Catalogue
          </div>
          <div className="text-lg sm:text-2xl font-bold text-slate-900 dark:text-slate-100">
            Direct API
          </div>
          <div className="text-[11px] text-indigo-600 dark:text-indigo-400 font-semibold">
            Synchronisation active
          </div>
        </div>
      </div>

      {/* Recharts Visualizations */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
        <div className="bg-white dark:bg-slate-900 p-5 sm:p-6 rounded-3xl border border-slate-200/80 dark:border-slate-800 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <PieIcon className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
              <span>Répartition par Plateforme (Volumes)</span>
            </h3>
            <span className="text-xs text-slate-500 dark:text-slate-400">En direct</span>
          </div>

          <div className="h-64 w-full">
            {platformData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={platformData}
                    cx="50%"
                    cy="50%"
                    innerRadius={58}
                    outerRadius={88}
                    paddingAngle={4}
                    dataKey="value"
                  >
                    {platformData.map((_, index) => (
                      <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0F172A',
                      borderColor: '#334155',
                      borderRadius: '12px',
                      color: '#F8FAFC',
                      fontSize: '12px',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex flex-col items-center justify-center text-slate-400 dark:text-slate-500 text-xs gap-2">
                <PieIcon className="w-8 h-8 opacity-40" />
                <span>Aucune commande enregistrée pour l’instant</span>
              </div>
            )}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 p-5 sm:p-6 rounded-3xl border border-slate-200/80 dark:border-slate-800 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
              <span>Historique Réel des Commandes</span>
            </h3>
            <span className="text-xs text-slate-500 dark:text-slate-400">Données réelles</span>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={timelineData}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148, 163, 184, 0.2)" />
                <XAxis dataKey="date" stroke="#64748b" fontSize={11} />
                <YAxis stroke="#64748b" fontSize={11} allowDecimals={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0F172A',
                    borderColor: '#334155',
                    borderRadius: '12px',
                    color: '#F8FAFC',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="orders" name="Commandes" fill="#4F46E5" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
};
