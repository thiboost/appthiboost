import React, { useState } from 'react';
import {
  Sparkles,
  Zap,
  CheckCircle2,
  Lock,
  ArrowRight,
  TrendingUp,
  HelpCircle,
  Clock,
  ShieldCheck,
  Award,
} from 'lucide-react';
import { VIPDiscountStatus } from '../lib/loyaltyDiscount';
import { Currency } from '../types';

interface VIPDiscountTrackerProps {
  vipStatus: VIPDiscountStatus;
  onOpenDeposit?: () => void;
  variant?: 'banner' | 'card' | 'compact' | 'pill';
  currency?: Currency;
}

export const VIPDiscountTracker: React.FC<VIPDiscountTrackerProps> = ({
  vipStatus,
  onOpenDeposit,
  variant = 'card',
}) => {
  const [showExplainer, setShowExplainer] = useState(false);

  const completedRecharges1Month =
    vipStatus.completedRecharges1Month ?? vipStatus.completedRecharges2Months;
  const {
    isEligibleForDiscount,
    discountPercent,
    rechargesNeeded,
    progressPercent,
    targetRecharges,
  } = vipStatus;

  if (variant === 'pill') {
    if (isEligibleForDiscount) {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-[11px] font-bold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60">
          <Zap className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
          <span>VIP -15%</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-[10px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
        <span>VIP : -15% dès 10 recharges</span>
      </span>
    );
  }

  if (variant === 'compact') {
    return (
      <div className={`px-3.5 py-2 rounded-2xl border flex flex-wrap items-center justify-between gap-2 text-xs ${
        isEligibleForDiscount
          ? 'bg-emerald-50/80 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
          : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200'
      }`}>
        <div className="flex items-center gap-2">
          <span className={`w-5 h-5 rounded-full flex items-center justify-center font-bold text-[10px] ${
            isEligibleForDiscount
              ? 'bg-emerald-600 text-white'
              : 'bg-indigo-100 dark:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300'
          }`}>
            {isEligibleForDiscount ? '★' : '%'}
          </span>
          <span className="font-semibold tabular-nums-data">
            {isEligibleForDiscount
              ? 'Réduction VIP -15% Active'
              : `Objectif VIP -15% : ${completedRecharges1Month}/${targetRecharges} recharges en 1 mois`}
          </span>
        </div>

        {onOpenDeposit && !isEligibleForDiscount && (
          <button
            onClick={onOpenDeposit}
            className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer whitespace-nowrap"
          >
            Recharger ({rechargesNeeded} restantes)
          </button>
        )}
      </div>
    );
  }

  // Full Card & Banner Variants
  return (
    <div
      id="vip-discount-tracker-card"
      className={`relative overflow-hidden rounded-3xl border transition-all duration-200 ${
        isEligibleForDiscount
          ? 'bg-gradient-to-br from-emerald-900 via-teal-900 to-slate-950 text-white border-emerald-500/30 shadow-sm'
          : 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border-slate-200/80 dark:border-slate-800'
      } p-5 sm:p-6`}
    >
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 relative z-10">
        {/* Left Status & Titles */}
        <div className="space-y-2 max-w-xl">
          <div className="flex items-center gap-3 flex-wrap text-xs">
            <span className={`inline-flex items-center gap-1.5 font-bold ${
              isEligibleForDiscount
                ? 'text-emerald-300'
                : 'text-indigo-600 dark:text-indigo-400'
            }`}>
              {isEligibleForDiscount ? <Sparkles className="w-4 h-4" /> : <Award className="w-4 h-4" />}
              <span>{isEligibleForDiscount ? 'Statut VIP Activé · Remise -15%' : 'Programme Fidélité VIP · Réduction 15%'}</span>
            </span>

            <button
              type="button"
              onClick={() => setShowExplainer(!showExplainer)}
              className={`text-xs flex items-center gap-1 underline transition cursor-pointer ${
                isEligibleForDiscount ? 'text-emerald-200 hover:text-white' : 'text-slate-500 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400'
              }`}
            >
              <HelpCircle className="w-3.5 h-3.5" />
              <span>Règle de 1 mois</span>
            </button>
          </div>

          <h3 className={`text-base sm:text-lg font-bold tracking-tight ${
            isEligibleForDiscount ? 'text-white' : 'text-slate-900 dark:text-slate-100'
          }`}>
            {isEligibleForDiscount
              ? 'Vous bénéficiez de -15% sur tous les services du catalogue !'
              : 'Appliquez 15% de réduction permanente sur toutes vos commandes'}
          </h3>

          <p className={`text-xs sm:text-sm leading-relaxed ${
            isEligibleForDiscount ? 'text-emerald-100/90' : 'text-slate-600 dark:text-slate-400'
          }`}>
            {isEligibleForDiscount
              ? vipStatus.isPrivilegedVIP
                ? `Félicitations ! Vous avez été désigné Membre Privilégié du Club VIP ThiboosT NP. Votre remise de -15% est active en permanence sur l'ensemble du catalogue.`
                : `Grâce à vos ${completedRecharges1Month} recharges effectuées ces 30 derniers jours, votre remise VIP de 15% est automatiquement déduite sur le catalogue et vos commandes.`
              : `Effectuez 10 recharges au cours de 1 mois (30 jours glissants) pour débloquer automatiquement 15% de remise sur chaque commande.`}
          </p>
        </div>

        {/* Right Action & Progress Metric */}
        <div className="w-full md:w-auto shrink-0 flex flex-col items-stretch md:items-end gap-2.5">
          {isEligibleForDiscount ? (
            <div className="flex items-center gap-3 bg-emerald-950/60 border border-emerald-500/30 px-4 py-3 rounded-2xl">
              <div className="w-10 h-10 rounded-xl bg-emerald-500 text-emerald-950 flex items-center justify-center font-black text-sm tabular-nums-data">
                -15%
              </div>
              <div className="text-left">
                <div className="text-[11px] text-emerald-300 font-semibold">Remise Immédiate</div>
                <div className="text-xs text-white font-bold flex items-center gap-1 tabular-nums-data">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span>{vipStatus.isPrivilegedVIP ? 'Membre Privilégié VIP' : `${completedRecharges1Month} recharges validées (1 mois)`}</span>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-2 w-full sm:w-64">
              <div className="flex justify-between text-xs font-bold text-slate-700 dark:text-slate-300 tabular-nums-data">
                <span>Progression VIP</span>
                <span className="text-indigo-600 dark:text-indigo-400">{completedRecharges1Month} / {targetRecharges} recharges</span>
              </div>

              <div className="w-full h-2.5 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
                <div
                  className="h-full bg-indigo-600 dark:bg-indigo-500 rounded-full transition-all duration-500"
                  style={{ width: `${Math.max(5, progressPercent)}%` }}
                />
              </div>

              <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 tabular-nums-data">
                <span>{rechargesNeeded} recharge(s) restante(s)</span>
                {onOpenDeposit && (
                  <button
                    onClick={onOpenDeposit}
                    className="font-bold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <span>Recharger</span>
                    <ArrowRight className="w-3 h-3" />
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Explainer Accordion Box */}
      {showExplainer && (
        <div className={`mt-4 pt-3.5 border-t text-xs space-y-2 animate-in fade-in duration-200 ${
          isEligibleForDiscount
            ? 'border-emerald-500/30 text-emerald-100'
            : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
        }`}>
          <div className={`font-bold flex items-center gap-1.5 ${isEligibleForDiscount ? 'text-white' : 'text-slate-900 dark:text-slate-200'}`}>
            <Clock className="w-4 h-4 text-amber-500" />
            <span>Comment fonctionne la réduction de 15% ?</span>
          </div>
          <p className="leading-relaxed">
            La réduction de <strong>15%</strong> est une récompense de fidélité accordée aux utilisateurs actifs ayant réalisé <strong>10 recharges complétées</strong> sur une période glissante de <strong>1 mois (30 jours)</strong>.
          </p>
          <ul className="list-disc list-inside space-y-1 pl-1 text-[11px]">
            <li>Chaque dépôt validé (Mobile Money, Carte Bancaire, etc.) compte comme 1 recharge.</li>
            <li>Dès que votre total sur 30 jours atteint 10 recharges ou plus, la réduction de 15% s'applique directement à tous vos tarifs de commandes et de catalogue.</li>
            <li>Le décompte se met à jour en temps réel à chaque transaction.</li>
          </ul>
        </div>
      )}
    </div>
  );
};
