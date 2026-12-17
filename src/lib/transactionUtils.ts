import { WalletTransaction } from '../types';

/**
 * Normalizes an identifier (stripping spaces, symbols, and standardizing case)
 */
function normalizeId(id?: string): string {
  if (!id) return '';
  return id.trim().toLowerCase().replace(/[^a-z0-9]/g, '');
}

/**
 * Checks if two transactions represent the same payment event.
 */
export function areTransactionsCorrelated(
  a: WalletTransaction,
  b: WalletTransaction
): boolean {
  if (a.id === b.id) return true;

  const aIdNorm = normalizeId(a.id);
  const bIdNorm = normalizeId(b.id);
  if (aIdNorm && bIdNorm && aIdNorm === bIdNorm) return true;

  const aDepNorm = normalizeId(a.depositId);
  const bDepNorm = normalizeId(b.depositId);

  // Cross match between ID and depositId
  if (aDepNorm && bDepNorm && aDepNorm === bDepNorm) return true;
  if (aIdNorm && bDepNorm && aIdNorm === bDepNorm) return true;
  if (bIdNorm && aDepNorm && bIdNorm === aDepNorm) return true;

  // Stripe Payment Intent ID match
  if (
    a.stripePaymentIntentId &&
    b.stripePaymentIntentId &&
    a.stripePaymentIntentId.trim() === b.stripePaymentIntentId.trim()
  ) {
    return true;
  }
  if (a.stripePaymentIntentId && (a.stripePaymentIntentId === b.id || a.stripePaymentIntentId === b.depositId)) {
    return true;
  }
  if (b.stripePaymentIntentId && (b.stripePaymentIntentId === a.id || b.stripePaymentIntentId === a.depositId)) {
    return true;
  }

  // Invoice number match
  const aInvNorm = normalizeId(a.invoiceNumber);
  const bInvNorm = normalizeId(b.invoiceNumber);
  if (aInvNorm && bInvNorm && aInvNorm === bInvNorm) return true;

  // If one ID contains the other (e.g. INV-TXN-123 and TXN-123)
  if (
    aIdNorm &&
    bIdNorm &&
    (aIdNorm.includes(bIdNorm) || bIdNorm.includes(aIdNorm)) &&
    Math.min(aIdNorm.length, bIdNorm.length) >= 6
  ) {
    return true;
  }

  // Duplicate submission cluster: same user + same amount + within 20 minutes
  const aUser = (a.userId || a.userEmail || a.phoneNumber || '').trim().toLowerCase();
  const bUser = (b.userId || b.userEmail || b.phoneNumber || '').trim().toLowerCase();
  if (aUser && bUser && aUser === bUser) {
    const aAmount = Math.abs(a.amountUSD || 0);
    const bAmount = Math.abs(b.amountUSD || 0);
    if (Math.abs(aAmount - bAmount) < 0.01) {
      const aTime = new Date(a.date).getTime();
      const bTime = new Date(b.date).getTime();
      if (!isNaN(aTime) && !isNaN(bTime) && Math.abs(aTime - bTime) < 20 * 60 * 1000) {
        return true;
      }
    }
  }

  return false;
}

/**
 * Returns all correlated IDs for a given transaction from a transaction list.
 */
export function getCorrelatedTransactionIds(
  target: WalletTransaction,
  list: WalletTransaction[]
): string[] {
  const ids = new Set<string>();
  if (target.id) ids.add(target.id);
  if (target.depositId) ids.add(target.depositId);

  for (const item of list) {
    if (areTransactionsCorrelated(target, item)) {
      if (item.id) ids.add(item.id);
      if (item.depositId) ids.add(item.depositId);
    }
  }
  return Array.from(ids);
}

/**
 * Centralizes and deduplicates a list of transactions into a unified canonical array.
 * Guarantees that:
 * 1. If any duplicate has status 'Completed', the unified item has status 'Completed'.
 * 2. If any duplicate has status 'Failed' and none 'Completed', the unified item has status 'Failed'.
 * 3. Most informative metadata (senderFullName, notes, phone, etc.) is retained.
 * 4. Strictly one entry per actual payment.
 */
export function canonicalizeAndDeduplicateTransactions(
  transactions: WalletTransaction[]
): WalletTransaction[] {
  if (!Array.isArray(transactions) || transactions.length === 0) {
    return [];
  }

  const clusters: WalletTransaction[][] = [];

  for (const txn of transactions) {
    let matchedCluster: WalletTransaction[] | null = null;
    for (const cluster of clusters) {
      if (cluster.some((item) => areTransactionsCorrelated(item, txn))) {
        matchedCluster = cluster;
        break;
      }
    }

    if (matchedCluster) {
      matchedCluster.push(txn);
    } else {
      clusters.push([txn]);
    }
  }

  const result: WalletTransaction[] = [];

  for (const cluster of clusters) {
    if (cluster.length === 1) {
      result.push(cluster[0]);
      continue;
    }

    // Determine unified status
    const hasCompleted = cluster.some((t) => t.status === 'Completed');
    const hasFailed = !hasCompleted && cluster.some((t) => t.status === 'Failed');
    const unifiedStatus: 'Completed' | 'Pending' | 'Failed' = hasCompleted
      ? 'Completed'
      : hasFailed
      ? 'Failed'
      : 'Pending';

    // Pick canonical item (prefer Completed or one with most details, or newest)
    const sorted = [...cluster].sort((a, b) => {
      const aScore = (a.status === 'Completed' ? 10 : 0) + (a.senderFullName ? 2 : 0) + (a.notes ? 1 : 0);
      const bScore = (b.status === 'Completed' ? 10 : 0) + (b.senderFullName ? 2 : 0) + (b.notes ? 1 : 0);
      if (bScore !== aScore) return bScore - aScore;
      return new Date(b.date).getTime() - new Date(a.date).getTime();
    });

    const base = sorted[0];

    // Merge notes & all correlated IDs
    const notesArr = Array.from(
      new Set(cluster.map((t) => t.notes).filter(Boolean))
    );
    const mergedNotes = notesArr.join(' | ');

    const unified: WalletTransaction = {
      ...base,
      status: unifiedStatus,
      senderFullName: base.senderFullName || cluster.find((t) => t.senderFullName)?.senderFullName,
      phoneNumber: base.phoneNumber || cluster.find((t) => t.phoneNumber)?.phoneNumber,
      cardholderName: base.cardholderName || cluster.find((t) => t.cardholderName)?.cardholderName,
      country: base.country || cluster.find((t) => t.country)?.country,
      depositId: base.depositId || cluster.find((t) => t.depositId)?.depositId,
      stripePaymentIntentId:
        base.stripePaymentIntentId || cluster.find((t) => t.stripePaymentIntentId)?.stripePaymentIntentId,
      notes: mergedNotes || base.notes,
      validatedAt: base.validatedAt || cluster.find((t) => t.validatedAt)?.validatedAt,
      validatedBy: base.validatedBy || cluster.find((t) => t.validatedBy)?.validatedBy,
      rejectedAt: base.rejectedAt || cluster.find((t) => t.rejectedAt)?.rejectedAt,
      rejectedBy: base.rejectedBy || cluster.find((t) => t.rejectedBy)?.rejectedBy,
      rejectionReason: base.rejectionReason || cluster.find((t) => t.rejectionReason)?.rejectionReason,
    };

    result.push(unified);
  }

  return result.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
}

/**
 * Helpers for User-Centric Local Storage Persistence
 * (Preserves user transactions locally on user devices so they never disappear even if pruned from central DB)
 */
export const getUserLocalTransactions = (uid?: string): WalletTransaction[] => {
  try {
    const key = uid ? `thiboost_user_tx_${uid}` : 'thiboost_user_tx_default';
    const raw = localStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
    const fallback = localStorage.getItem('thiboost_user_transactions');
    if (fallback) {
      const parsed = JSON.parse(fallback);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch (e) {}
  return [];
};

export const saveUserLocalTransactions = (uid: string | undefined, txns: WalletTransaction[]) => {
  try {
    const key = uid ? `thiboost_user_tx_${uid}` : 'thiboost_user_tx_default';
    localStorage.setItem(key, JSON.stringify(txns));
    localStorage.setItem('thiboost_user_transactions', JSON.stringify(txns));
  } catch (e) {}
};
