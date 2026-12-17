import React, { useState } from 'react';
import {
  Crown,
  Sparkles,
  Award,
  ArrowRight,
  TrendingUp,
  Coins,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  Zap,
  Gift,
  HelpCircle,
  Layers,
  Clock,
  History,
  Star,
  Flame,
  ChevronRight,
  Lock,
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { UserAccount, Currency, LoyaltyTier, LoyaltyHistoryItem } from '../types';
import { formatCurrency } from '../lib/formatters';

interface LoyaltyTabProps {
  currentUser: UserAccount | null;
  currency: Currency;
  onOpenAuth: () => void;
  onOpenDeposit: () => void;
  onGoToNewOrder: () => void;
  onConvertPoints: (points: number) => Promise<{ success: boolean; error?: string }>;
}

export const LoyaltyTab: React.FC<LoyaltyTabProps> = ({
  currentUser,
  currency,
  onOpenAuth,
  onOpenDeposit,
  onGoToNewOrder,
  onConvertPoints,
}) => {
  // Current user loyalty state
  const loyaltyPoints = currentUser?.loyaltyPoints ?? 0;
  const totalSpentUSD = currentUser?.totalSpentUSD ?? 0;
  const pointsRedeemedUSD = currentUser?.pointsRedeemedUSD ?? 0;

  // Determine Tier dynamically
  const currentTier: LoyaltyTier = totalSpentUSD >= 250
    ? 'Diamond'
    : totalSpentUSD >= 100
    ? 'Gold'
    : totalSpentUSD >= 25
    ? 'Silver'
    : 'Bronze';

  // Conversion state
  const [pointsToConvert, setPointsToConvert] = useState<number>(
    loyaltyPoints >= 100 ? Math.min(loyaltyPoints, 500) : loyaltyPoints
  );
  const [converting, setConverting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Conversion calculation: 500 Points = $0.50 USD ($0.001 USD per point)
  const previewUSD = Number(((pointsToConvert * 0.5) / 500).toFixed(2));

  // Next Tier calculation
  const nextTierMeta = (() => {
    if (currentTier === 'Bronze') {
      return {
        next: 'Silver',
        targetUSD: 25,
        remainingUSD: Math.max(0, 25 - totalSpentUSD),
        progressPercent: Math.min(100, (totalSpentUSD / 25) * 100),
        multiplier: '12 pts / $1',
      };
    }
    if (currentTier === 'Silver') {
      return {
        next: 'Gold',
        targetUSD: 100,
        remainingUSD: Math.max(0, 100 - totalSpentUSD),
        progressPercent: Math.min(100, ((totalSpentUSD - 25) / 75) * 100),
        multiplier: '15 pts / $1',
      };
    }
    if (currentTier === 'Gold') {
      return {
        next: 'Diamond',
        targetUSD: 250,
        remainingUSD: Math.max(0, 250 - totalSpentUSD),
        progressPercent: Math.min(100, ((totalSpentUSD - 100) / 150) * 100),
        multiplier: '20 pts / $1 (2x)',
      };
    }
    return {
      next: 'VIP Max',
      targetUSD: 250,
      remainingUSD: 0,
      progressPercent: 100,
      multiplier: '20 pts / $1 (VIP Max)',
    };
  })();

  const tierColors: Record<LoyaltyTier, { bg: string; text: string; border: string; badge: string; icon: string }> = {
    Bronze: {
      bg: 'from-amber-700 to-amber-900',
      text: 'text-amber-800',
      border: 'border-amber-300',
      badge: 'bg-amber-100 text-amber-900 border-amber-300',
      icon: '🥉',
    },
    Silver: {
      bg: 'from-slate-500 to-slate-700',
      text: 'text-slate-800',
      border: 'border-slate-300',
      badge: 'bg-slate-100 text-slate-900 border-slate-300',
      icon: '🥈',
    },
    Gold: {
      bg: 'from-amber-400 to-yellow-600',
      text: 'text-amber-700',
      border: 'border-amber-400',
      badge: 'bg-yellow-100 text-amber-900 border-yellow-400',
      icon: '🥇',
    },
    Diamond: {
      bg: 'from-indigo-600 to-purple-800',
      text: 'text-indigo-900',
      border: 'border-indigo-400',
      badge: 'bg-indigo-100 text-indigo-900 border-indigo-300',
      icon: '💎',
    },
  };

  const handleExecuteConversion = async () => {
    if (!currentUser) {
      onOpenAuth();
      return;
    }

    if (pointsToConvert < 10) {
      setStatusMessage({ type: 'error', text: 'Le montant minimum de conversion est de 10 ThiBoost Points.' });
      return;
    }

    if (pointsToConvert > loyaltyPoints) {
      setStatusMessage({ type: 'error', text: `Vous n'avez que ${loyaltyPoints} points disponibles.` });
      return;
    }

    setConverting(true);
    setStatusMessage(null);

    try {
      const res = await onConvertPoints(pointsToConvert);
      if (res.success) {
        confetti({
          particleCount: 80,
          spread: 70,
          origin: { y: 0.6 },
        });
        setStatusMessage({
          type: 'success',
          text: `Félicitations ! Vos ${pointsToConvert.toLocaleString()} points ont été convertis en ${formatCurrency(previewUSD, currency)} crédités immédiatement sur votre portefeuille !`,
        });
        setPointsToConvert(0);
      } else {
        setStatusMessage({ type: 'error', text: res.error || 'Erreur lors de la conversion des points.' });
      }
    } catch (err: any) {
      setStatusMessage({ type: 'error', text: err.message || 'Une erreur inattendue est survenue.' });
    } finally {
      setConverting(false);
    }
  };

  // Sample or actual history
  const historyList: LoyaltyHistoryItem[] = currentUser?.loyaltyHistory && currentUser.loyaltyHistory.length > 0
    ? currentUser.loyaltyHistory
    : [
        {
          id: 'pts-init',
          type: 'earned',
          points: 50,
          amountUSD: 5.0,
          date: new Date().toISOString(),
          description: 'Bonus de bienvenue ThiBoost Point',
        },
      ];

  return (
    <div id="loyalty-tab-container" className="space-y-6 pb-8">
      {/* Header Banner */}
      <div className="bg-slate-900 dark:bg-slate-900/95 rounded-3xl p-6 sm:p-8 text-white relative overflow-hidden border border-slate-800">
        <div className="relative z-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 text-amber-400 text-xs font-semibold">
              <Crown className="w-4 h-4" />
              <span>Programme ThiBoost Point</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
              ThiBoost Point · Solde Cash
            </h1>
            <p className="text-slate-300 text-xs sm:text-sm leading-relaxed">
              Pour chaque commande passée sur la plateforme, vous cumulez automatiquement des <strong>ThiBoost Points</strong> échangeables immédiatement contre du crédit portefeuille réel.
            </p>
          </div>

          <div className="w-full md:w-auto bg-white/10 backdrop-blur-md border border-white/15 rounded-2xl p-4 sm:p-5 flex items-center gap-4 shrink-0">
            <div className="w-12 h-12 rounded-2xl bg-amber-400 flex items-center justify-center text-slate-950 shrink-0">
              <Coins className="w-6 h-6" />
            </div>
            <div>
              <div className="text-[11px] text-amber-200 font-semibold">Mes ThiBoost Points</div>
              <div className="text-2xl sm:text-3xl font-bold text-white flex items-baseline gap-1.5 tabular-nums-data">
                <span>{loyaltyPoints.toLocaleString()}</span>
                <span className="text-xs font-medium text-slate-300">pts</span>
              </div>
              <div className="text-xs text-amber-300 font-semibold mt-0.5 tabular-nums-data">
                ≈ {formatCurrency((loyaltyPoints * 0.5) / 500, currency)} de solde
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Main Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column */}
        <div className="lg:col-span-2 space-y-6">
          {/* Current Tier & Progression */}
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 sm:p-6 border border-slate-200/80 dark:border-slate-800 space-y-5">
            <div className="flex items-center justify-between flex-wrap gap-3">
              <div className="flex items-center gap-3">
                <div className={`w-12 h-12 rounded-2xl bg-gradient-to-tr ${tierColors[currentTier].bg} text-white flex items-center justify-center text-2xl shrink-0`}>
                  {tierColors[currentTier].icon}
                </div>
                <div>
                  <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Statut & Rang Actuel</div>
                  <div className="text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                    <span>Rang {currentTier}</span>
                    <span className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400">
                      · {currentTier === 'Diamond' ? 'Niveau VIP Max' : 'Actif'}
                    </span>
                  </div>
                </div>
              </div>

              <div className="text-left sm:text-right">
                <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Dépenses Cumulées</div>
                <div className="text-base sm:text-lg font-bold text-indigo-600 dark:text-indigo-400 tabular-nums-data">
                  {formatCurrency(totalSpentUSD, currency)}
                </div>
              </div>
            </div>

            {/* Progress Bar */}
            <div className="space-y-2 bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200/70 dark:border-slate-700/80">
              <div className="flex justify-between items-center text-xs">
                <span className="font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                  <TrendingUp className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                  Progression vers le rang {nextTierMeta.next}
                </span>
                <span className="font-bold text-indigo-600 dark:text-indigo-400 tabular-nums-data">
                  {Math.round(nextTierMeta.progressPercent)}%
                </span>
              </div>
              <div className="w-full bg-slate-200 dark:bg-slate-700 rounded-full h-2.5 overflow-hidden">
                <div
                  className="bg-indigo-600 dark:bg-indigo-500 h-2.5 rounded-full transition-all duration-500"
                  style={{ width: `${nextTierMeta.progressPercent}%` }}
                />
              </div>
              <div className="flex flex-wrap justify-between items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400 pt-1 tabular-nums-data">
                <span>Dépensé : {formatCurrency(totalSpentUSD, currency)}</span>
                {nextTierMeta.remainingUSD > 0 ? (
                  <span className="text-amber-700 dark:text-amber-400 font-semibold">
                    Plus que {formatCurrency(nextTierMeta.remainingUSD, currency)} pour {nextTierMeta.multiplier}
                  </span>
                ) : (
                  <span className="text-emerald-600 dark:text-emerald-400 font-bold">Palier Maximum Atteint</span>
                )}
              </div>
            </div>

            {/* Tier Comparison Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
              {[
                { name: 'Bronze', spend: '$0+', pts: '10 pts / $1', icon: '🥉', current: currentTier === 'Bronze' },
                { name: 'Silver', spend: '$25+', pts: '12 pts / $1', icon: '🥈', current: currentTier === 'Silver' },
                { name: 'Gold', spend: '$100+', pts: '15 pts / $1', icon: '🥇', current: currentTier === 'Gold' },
                { name: 'Diamond', spend: '$250+', pts: '20 pts / $1', icon: '💎', current: currentTier === 'Diamond' },
              ].map((t) => (
                <div
                  key={t.name}
                  className={`p-3.5 rounded-2xl border text-center transition ${
                    t.current
                      ? 'bg-indigo-50/80 dark:bg-indigo-950/50 border-indigo-400 dark:border-indigo-500 ring-1 ring-indigo-300 dark:ring-indigo-700'
                      : 'bg-slate-50/70 dark:bg-slate-800/40 border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <div className="text-xl mb-1">{t.icon}</div>
                  <div className="font-bold text-xs text-slate-900 dark:text-slate-100">{t.name}</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums-data">{t.spend}</div>
                  <div className="mt-1.5 text-[11px] font-bold text-indigo-700 dark:text-indigo-300 tabular-nums-data">
                    {t.pts}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Points History Card */}
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 sm:p-6 border border-slate-200/80 dark:border-slate-800 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <History className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                <span>Historique ThiBoost Point</span>
              </h2>
              <span className="text-xs text-slate-500 dark:text-slate-400 font-medium tabular-nums-data">
                Total converti : {formatCurrency(pointsRedeemedUSD, currency)}
              </span>
            </div>

            <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-64 overflow-y-auto no-scrollbar">
              {historyList.map((item) => (
                <div key={item.id} className="py-3 flex items-center justify-between text-xs gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 border ${
                        item.type === 'earned'
                          ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 border-amber-200 dark:border-amber-800/60'
                          : 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800/60'
                      }`}
                    >
                      {item.type === 'earned' ? <Flame className="w-4 h-4" /> : <Coins className="w-4 h-4" />}
                    </div>
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-800 dark:text-slate-100 truncate">{item.description}</div>
                      <div className="text-[11px] text-slate-400 dark:text-slate-500 tabular-nums-data">
                        {new Date(item.date).toLocaleDateString('fr-FR', {
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </div>
                    </div>
                  </div>

                  <div className="text-right shrink-0 tabular-nums-data">
                    <div
                      className={`font-bold text-sm ${
                        item.type === 'earned'
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-emerald-600 dark:text-emerald-400'
                      }`}
                    >
                      {item.type === 'earned' ? `+${item.points} pts` : `-${item.points} pts`}
                    </div>
                    <div className="text-[10px] text-slate-500 dark:text-slate-400 font-medium">
                      {item.type === 'earned'
                        ? `Achat ${formatCurrency(item.amountUSD, currency)}`
                        : `Crédité +${formatCurrency(item.amountUSD, currency)}`}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right Column: Convert Points Widget */}
        <div className="space-y-6">
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 sm:p-6 border border-slate-200/80 dark:border-slate-800 space-y-5">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-amber-100 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800/60 flex items-center justify-center text-amber-700 dark:text-amber-400 shrink-0">
                <Coins className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">Convertir mes Points</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums-data">500 Points = $0.50 USD de Solde</p>
              </div>
            </div>

            {statusMessage && (
              <div
                className={`p-3.5 rounded-2xl text-xs flex items-start gap-2.5 border ${
                  statusMessage.type === 'success'
                    ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 font-semibold'
                    : 'bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 font-semibold'
                }`}
              >
                {statusMessage.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400 mt-0.5" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0 text-rose-600 dark:text-rose-400 mt-0.5" />
                )}
                <span>{statusMessage.text}</span>
              </div>
            )}

            <div className="space-y-3">
              <div className="flex justify-between items-center text-xs">
                <label className="font-semibold text-slate-700 dark:text-slate-300">Points à convertir :</label>
                <button
                  type="button"
                  onClick={() => setPointsToConvert(loyaltyPoints)}
                  className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer tabular-nums-data"
                >
                  Tout convertir ({loyaltyPoints} pts)
                </button>
              </div>

              <div className="relative">
                <input
                  id="loyalty-points-input"
                  type="number"
                  min="0"
                  max={loyaltyPoints}
                  step="10"
                  value={pointsToConvert || ''}
                  onChange={(e) => {
                    const val = parseInt(e.target.value, 10);
                    setPointsToConvert(isNaN(val) ? 0 : Math.max(0, Math.min(loyaltyPoints, val)));
                  }}
                  placeholder="0"
                  className="w-full min-h-[48px] bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 text-lg font-bold rounded-2xl px-4 py-3 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 focus:outline-none transition tabular-nums-data"
                />
                <span className="absolute right-4 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-400 dark:text-slate-500">
                  Points
                </span>
              </div>

              {loyaltyPoints > 0 && (
                <input
                  id="loyalty-points-slider"
                  type="range"
                  min="0"
                  max={loyaltyPoints}
                  step="10"
                  value={pointsToConvert}
                  onChange={(e) => setPointsToConvert(parseInt(e.target.value, 10))}
                  aria-label="Sélectionner le montant de points à convertir"
                  className="w-full h-2 bg-slate-200 dark:bg-slate-700 rounded-lg appearance-none cursor-pointer accent-indigo-600"
                />
              )}

              <div className="grid grid-cols-4 gap-2 pt-1">
                {[100, 250, 500, 1000].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    disabled={loyaltyPoints < preset}
                    onClick={() => setPointsToConvert(preset)}
                    className={`min-h-[38px] py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer tabular-nums-data ${
                      pointsToConvert === preset
                        ? 'bg-indigo-600 text-white border-indigo-600'
                        : loyaltyPoints >= preset
                        ? 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
                        : 'bg-slate-100 dark:bg-slate-800/40 text-slate-400 dark:text-slate-600 border-slate-200 dark:border-slate-800 cursor-not-allowed opacity-50'
                    }`}
                  >
                    {preset} pts
                  </button>
                ))}
              </div>
            </div>

            <div className="bg-emerald-50/80 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 rounded-2xl p-4 text-center space-y-1">
              <div className="text-[11px] text-emerald-800 dark:text-emerald-300 font-semibold">
                Solde Crédité Directement
              </div>
              <div className="text-2xl sm:text-3xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums-data">
                +{formatCurrency(previewUSD, currency)}
              </div>
              <div className="text-[11px] text-emerald-600 dark:text-emerald-400">
                Crédit immédiat disponible pour toutes vos commandes.
              </div>
            </div>

            <button
              id="convert-loyalty-points-btn"
              onClick={handleExecuteConversion}
              disabled={converting || pointsToConvert < 10 || pointsToConvert > loyaltyPoints}
              className="w-full min-h-[48px] flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold py-3 px-4 rounded-2xl shadow-sm transition active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              {converting ? (
                <span>Conversion en cours...</span>
              ) : (
                <>
                  <Coins className="w-4 h-4" />
                  <span>Convertir en Solde Portefeuille</span>
                </>
              )}
            </button>

            <div className="text-[11px] text-slate-500 dark:text-slate-400 space-y-1.5 border-t border-slate-200 dark:border-slate-800 pt-3">
              <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300 font-medium">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>Aucun frais de conversion, échange à 100%.</span>
              </div>
              <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300 font-medium">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>Validité illimitée sans date d'expiration.</span>
              </div>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 border border-slate-200/80 dark:border-slate-800 space-y-3">
            <h3 className="text-xs font-bold text-slate-500 dark:text-slate-400">Comment gagner plus de points ?</h3>

            <button
              onClick={onGoToNewOrder}
              className="w-full min-h-[52px] flex items-center justify-between p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 border border-slate-200 dark:border-slate-800 text-left transition group cursor-pointer"
            >
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-400 flex items-center justify-center shrink-0">
                  <Zap className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-bold text-slate-900 dark:text-slate-100 group-hover:text-indigo-600 dark:group-hover:text-indigo-400">Passer une commande</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">Jusqu’à 20 pts par dollar dépensé</div>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400 group-hover:translate-x-0.5 transition-transform" />
            </button>

            <button
              onClick={onOpenDeposit}
              className="w-full min-h-[52px] flex items-center justify-between p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 border border-slate-200 dark:border-slate-800 text-left transition group cursor-pointer"
            >
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
                  <Gift className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-bold text-slate-900 dark:text-slate-100 group-hover:text-emerald-600 dark:group-hover:text-emerald-400">Recharger mon portefeuille</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">Débloquez jusqu'à -15% VIP permanent</div>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400 group-hover:translate-x-0.5 transition-transform" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
