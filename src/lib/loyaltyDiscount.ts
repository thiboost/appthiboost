import { WalletTransaction, UserAccount, SMMService } from '../types';

export interface VIPDiscountStatus {
  completedRecharges1Month: number;
  completedRecharges2Months: number;
  isEligibleForDiscount: boolean;
  discountPercent: number;
  discountMultiplier: number;
  rechargesNeeded: number;
  progressPercent: number;
  targetRecharges: number;
  isPrivilegedVIP?: boolean;
}

/**
 * Calculates user qualification for the 15% discount:
 * Rule: User must have at least 10 completed deposits/recharges in the last 1 month (30 days),
 * OR have been granted privileged VIP Club access directly by the administration (isVIP / vipGrantedByAdmin).
 */
export function getVIPDiscountStatus(
  transactions: WalletTransaction[] = [],
  currentUser?: UserAccount | null
): VIPDiscountStatus {
  const isPrivilegedVIP = !!(currentUser?.isVIP || currentUser?.vipGrantedByAdmin);
  const oneMonthAgo = Date.now() - 30 * 24 * 60 * 60 * 1000;

  // Filter completed deposits made in the last 30 days (1 month)
  const completedRecharges1Month = transactions.filter((tx) => {
    if (tx.type !== 'Deposit' || tx.status !== 'Completed') return false;
    const txTime = new Date(tx.date).getTime();
    return !isNaN(txTime) && txTime >= oneMonthAgo;
  }).length;

  // 10 recharges in 1 month, OR privileged VIP member
  const targetRecharges = 10;
  const isEligibleForDiscount = isPrivilegedVIP || completedRecharges1Month >= targetRecharges;
  const discountPercent = isEligibleForDiscount ? 15 : 0;
  const discountMultiplier = isEligibleForDiscount ? 0.85 : 1.0;
  const rechargesNeeded = isPrivilegedVIP ? 0 : Math.max(0, targetRecharges - completedRecharges1Month);
  const progressPercent = isPrivilegedVIP ? 100 : Math.min(100, Math.round((completedRecharges1Month / targetRecharges) * 100));

  return {
    completedRecharges1Month,
    completedRecharges2Months: completedRecharges1Month,
    isEligibleForDiscount,
    discountPercent,
    discountMultiplier,
    rechargesNeeded,
    progressPercent,
    targetRecharges,
    isPrivilegedVIP,
  };
}

/**
 * Calculates effective unit price taking into account VIP status
 */
export function getEffectiveServicePrice(service: SMMService, isEligibleForDiscount: boolean) {
  const baseRate = service.ratePer1kUSD;
  const vipRate = Number((baseRate * 0.85).toFixed(4));
  const activeRate = isEligibleForDiscount ? vipRate : baseRate;

  return {
    baseRate,
    vipRate,
    activeRate,
    discountPercent: isEligibleForDiscount ? 15 : 0,
    hasDiscount: isEligibleForDiscount,
  };
}
