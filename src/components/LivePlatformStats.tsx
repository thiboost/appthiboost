import React, { useState, useEffect } from 'react';
import {
  Activity,
  Zap,
  TrendingUp,
  CheckCircle2,
  Users,
  ShieldCheck,
  Server,
  Globe,
  Sparkles,
} from 'lucide-react';
import { PlatformLiveStats } from '../types';

interface LivePlatformStatsProps {
  variant?: 'ticker' | 'card' | 'badge' | 'bar';
  className?: string;
}

export const LivePlatformStats: React.FC<LivePlatformStatsProps> = ({
  variant = 'ticker',
  className = '',
}) => {
  const [stats, setStats] = useState<PlatformLiveStats>({
    totalOrdersCount: 0,
    completedOrdersCount: 0,
    activeOrdersCount: 0,
    activeUsersOnline: 1,
    successRate: '100%',
    serversOperational: 1,
    lastUpdated: new Date().toISOString(),
  });

  useEffect(() => {
    // Initial fetch
    const fetchStats = async () => {
      try {
        const res = await fetch('/api/platform/stats');
        const data = await res.json();
        if (data.success && data.stats) {
          setStats(data.stats);
        }
      } catch {
        // Fallback smooth ticker if offline
      }
    };

    fetchStats();

    // Auto-refresh stats every 15 seconds smoothly in background
    const interval = setInterval(() => {
      fetchStats();
    }, 15000);

    return () => clearInterval(interval);
  }, []);

  if (variant === 'badge') {
    return (
      <div
        id="platform-live-order-badge"
        className={`inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/70 text-xs font-bold shadow-2xs ${className}`}
      >
        <Activity className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
        <span className="font-extrabold text-slate-900 dark:text-white tabular-nums-data">
          {stats.totalOrdersCount.toLocaleString()}
        </span>
        <span className="text-emerald-700 dark:text-emerald-400 font-medium">commandes en direct</span>
      </div>
    );
  }

  if (variant === 'ticker') {
    return (
      <div
        id="platform-live-order-ticker"
        className={`flex items-center gap-2.5 text-xs text-slate-600 dark:text-slate-300 bg-slate-50/90 dark:bg-slate-900/90 px-3 py-1 rounded-full border border-slate-200 dark:border-slate-800 shadow-2xs ${className}`}
      >
        <div className="flex items-center gap-1.5 font-bold text-slate-900 dark:text-white">
          <Zap className="w-3.5 h-3.5 text-amber-500 fill-amber-400 shrink-0" />
          <span className="font-black text-indigo-900 dark:text-indigo-300 tabular-nums-data">
            {stats.totalOrdersCount.toLocaleString()}
          </span>
        </div>
        <span className="text-slate-400 hidden sm:inline">•</span>
        <span className="text-slate-600 dark:text-slate-300 font-semibold hidden sm:inline">
          Commandes Livrées en Temps Réel
        </span>
        <span className="text-slate-400 hidden md:inline">•</span>
        <span className="text-emerald-700 dark:text-emerald-400 font-bold hidden md:inline tabular-nums-data">
          {stats.activeUsersOnline} utilisateurs actifs
        </span>
      </div>
    );
  }

  if (variant === 'bar') {
    return (
      <div
        id="platform-live-stats-bar"
        className={`bg-slate-900 text-white rounded-3xl p-4 sm:p-5 border border-indigo-900/50 shadow-md ${className}`}
      >
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-center sm:divide-x divide-slate-800">
          <div className="space-y-0.5">
            <div className="text-[11px] text-slate-400 uppercase tracking-wider font-bold flex items-center justify-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              Commandes Totales
            </div>
            <div className="text-xl sm:text-2xl font-black text-white tabular-nums-data">
              {stats.totalOrdersCount.toLocaleString()}
            </div>
            <div className="text-[10px] text-emerald-400 font-semibold tabular-nums-data">Taux Réussite {stats.successRate}</div>
          </div>

          <div className="space-y-0.5 sm:pl-4">
            <div className="text-[11px] text-slate-400 uppercase tracking-wider font-bold">
              En cours de livraison
            </div>
            <div className="text-xl sm:text-2xl font-black text-amber-400 tabular-nums-data">
              {stats.activeOrdersCount.toLocaleString()}
            </div>
            <div className="text-[10px] text-slate-400">Départ 0 - 5 min</div>
          </div>

          <div className="space-y-0.5 sm:pl-4">
            <div className="text-[11px] text-slate-400 uppercase tracking-wider font-bold">
              Utilisateurs Connectés
            </div>
            <div className="text-xl sm:text-2xl font-black text-indigo-300 tabular-nums-data">
              {stats.activeUsersOnline}
            </div>
            <div className="text-[10px] text-indigo-400">Trafic mondial 24/7</div>
          </div>

          <div className="space-y-0.5 sm:pl-4">
            <div className="text-[11px] text-slate-400 uppercase tracking-wider font-bold">
              Infrastructure
            </div>
            <div className="text-xl sm:text-2xl font-black text-emerald-400 tabular-nums-data">
              {stats.serversOperational}/14 Actifs
            </div>
            <div className="text-[10px] text-emerald-500">Traitement 24/7</div>
          </div>
        </div>
      </div>
    );
  }

  // Variant 'card'
  return (
    <div
      id="platform-live-stats-card"
      className={`bg-white dark:bg-slate-900 rounded-3xl p-4 border border-slate-200 dark:border-slate-800 shadow-xs space-y-3 ${className}`}
    >
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Activity className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <span className="text-xs font-bold text-slate-900 dark:text-white">Activité Plateforme en Direct</span>
        </div>
        <span className="text-[10px] font-extrabold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 rounded-full border border-emerald-200 dark:border-emerald-800/70">
          TEMPS RÉEL
        </span>
      </div>

      <div className="grid grid-cols-3 gap-2 text-center">
        <div className="bg-slate-50 dark:bg-slate-800/70 p-2.5 rounded-xl border border-slate-100 dark:border-slate-700/80">
          <div className="text-[10px] text-slate-500 dark:text-slate-400 font-semibold">Commandes</div>
          <div className="text-base font-black text-indigo-600 dark:text-indigo-400 tabular-nums-data">
            {stats.totalOrdersCount.toLocaleString()}
          </div>
        </div>
        <div className="bg-slate-50 dark:bg-slate-800/70 p-2.5 rounded-xl border border-slate-100 dark:border-slate-700/80">
          <div className="text-[10px] text-slate-500 dark:text-slate-400 font-semibold">En direct</div>
          <div className="text-base font-black text-amber-600 dark:text-amber-400 tabular-nums-data">
            {stats.activeOrdersCount}
          </div>
        </div>
        <div className="bg-slate-50 dark:bg-slate-800/70 p-2.5 rounded-xl border border-slate-100 dark:border-slate-700/80">
          <div className="text-[10px] text-slate-500 dark:text-slate-400 font-semibold">En Ligne</div>
          <div className="text-base font-black text-emerald-600 dark:text-emerald-400 tabular-nums-data">
            {stats.activeUsersOnline}
          </div>
        </div>
      </div>
    </div>
  );
};
