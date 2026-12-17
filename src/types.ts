export type Platform =
  | 'instagram'
  | 'tiktok'
  | 'youtube'
  | 'facebook'
  | 'telegram'
  | 'twitter'
  | 'whatsapp'
  | 'spotify'
  | 'soundcloud'
  | 'linkedin'
  | 'traffic'
  | 'discord'
  | 'twitch'
  | 'snapchat'
  | 'threads'
  | 'pinterest'
  | 'kick'
  | 'audiomack'
  | 'other';

export type Currency =
  | 'XAF'
  | 'XOF'
  | 'USD'
  | 'EUR'
  | 'GBP'
  | 'BDT'
  | 'CAD'
  | 'CHF'
  | 'NGN'
  | 'MAD'
  | 'GHS'
  | 'KES'
  | 'ZAR'
  | 'CDF'
  | 'AED'
  | 'BRL'
  | 'INR'
  | 'CNY'
  | 'JPY';

export interface CurrencyConfig {
  code: Currency;
  symbol: string;
  rateFromUSD: number;
  label: string;
  flag?: string;
}

export interface SMMService {
  id: number;
  name: string;
  platform: Platform;
  category: string;
  ratePer1kUSD: number;
  rawRateUSD?: number;
  min: number;
  max: number;
  averageTime: string;
  guarantee: string;
  refillDays: number;
  speed: string;
  description: string;
  qualityBadge?: string;
  popular?: boolean;
  serviceType?: string;
  dripfeed?: boolean;
}

export type OrderStatus =
  | 'Pending'
  | 'Processing'
  | 'In Progress'
  | 'Completed'
  | 'Partial'
  | 'Canceled'
  | 'Refilling'
  | 'Refunded';

export interface SMMOrder {
  id: string;
  serviceId: number;
  serviceName: string;
  platform: Platform;
  category: string;
  link: string;
  quantity: number;
  comments?: string;
  chargeUSD: number;
  status: OrderStatus;
  startCount: number;
  remains: number;
  createdAt: string;
  dripFeed?: {
    runs: number;
    interval: number;
    completedRuns: number;
  };
  refillAvailable: boolean;
  refillStatus?: 'Available' | 'Requested' | 'In Refill' | 'Completed';
  speedRate?: string;
  providerOrderId?: number | string;
  providerStatus?: string;
  userId?: string;
  userEmail?: string;
  refunded?: boolean;
  refundReason?: string;
  refundedAt?: string;
  refundAmountUSD?: number;
}

export interface ProviderAPIStatus {
  connected: boolean;
  apiKey: string;
  apiUrl: string;
  balanceUSD: number;
  currency: string;
  totalServices: number;
  lastSyncedAt: string;
  error?: string;
}

export type AmarBoostAPIStatus = ProviderAPIStatus;

export interface WalletTransaction {
  id: string;
  amountUSD: number;
  amountFCFA?: number;
  amountLocal?: number;
  method: string;
  status: 'Completed' | 'Pending' | 'Failed';
  date: string;
  type: 'Deposit' | 'Order' | 'Refund' | 'Bonus';
  invoiceNumber: string;
  userId?: string;
  userEmail?: string;
  phoneNumber?: string;
  depositId?: string;
  reference?: string;
  notes?: string;
  senderFullName?: string;
  cardholderName?: string;
  country?: string;
  ussdCode?: string;
  stripePaymentIntentId?: string;
  stripeSessionId?: string;
  validatedAt?: string;
  validatedBy?: string;
  rejectedAt?: string;
  rejectedBy?: string;
  rejectionReason?: string;
}

export interface SupportTicketMessage {
  id: string;
  sender: 'user' | 'support';
  senderName: string;
  text: string;
  timestamp: string;
}

export interface SupportTicket {
  id: string;
  subject: string;
  orderId?: string;
  category: 'Order Issue' | 'Payment' | 'Refill Request' | 'API' | 'General';
  priority: 'Low' | 'Medium' | 'High';
  status: 'Open' | 'Answered' | 'Closed';
  createdAt: string;
  messages: SupportTicketMessage[];
  userId?: string;
  userEmail?: string;
}

export interface ReferralReward {
  id: string;
  refereeEmail: string;
  refereeDisplayName?: string;
  depositAmountUSD: number;
  bonusEarnedUSD: number;
  date: string;
  method: string;
  txId: string;
}

export interface ReferralWithdrawalRequest {
  id: string;
  userId: string;
  userEmail: string;
  userName?: string;
  amountUSD: number;
  amountXAF: number;
  paymentMethod: 'orange_money' | 'mtn_momo' | 'wave' | 'moov' | 'airtel';
  phoneNumber: string;
  recipientName: string;
  status: 'Pending' | 'Completed' | 'Rejected';
  createdAt: string;
  processedAt?: string;
  adminNote?: string;
}

export type LoyaltyTier = 'Bronze' | 'Silver' | 'Gold' | 'Diamond';

export interface LoyaltyHistoryItem {
  id: string;
  type: 'earned' | 'converted';
  points: number;
  amountUSD: number;
  date: string;
  description: string;
}

export interface UserAccount {
  uid: string;
  email: string | null;
  displayName: string | null;
  role: 'user' | 'admin' | 'sub_admin';
  walletBalanceUSD: number;
  createdAt: string;
  isAnonymous?: boolean;
  hasClaimedFbTrial?: boolean;
  hasUsed100FcfaDeposit?: boolean;
  phoneNumber?: string;
  referralCode?: string;
  referredBy?: string | null;
  referralEarningsUSD?: number;
  referralWithdrawableUSD?: number;
  referralTotalWithdrawnUSD?: number;
  referralWithdrawals?: ReferralWithdrawalRequest[];
  referralsCount?: number;
  referralHistory?: ReferralReward[];
  totalSpentUSD?: number;
  loyaltyPoints?: number;
  loyaltyTier?: LoyaltyTier;
  pointsRedeemedUSD?: number;
  loyaltyHistory?: LoyaltyHistoryItem[];
  isVIP?: boolean;
  vipGrantedByAdmin?: boolean;
  subAdminGrantedBy?: string | null;
  subAdminGrantedAt?: string | null;
  hasRechargedBefore?: boolean;
  depositCount?: number;
  totalDepositedUSD?: number;
  apiKey?: string;
  apiKeyCreatedAt?: string;
  restrictedServiceIds?: number[];
  allowedServiceIds?: number[];
}

export interface PlatformLiveStats {
  totalOrdersCount: number;
  completedOrdersCount: number;
  activeOrdersCount: number;
  activeUsersOnline: number;
  successRate: string;
  serversOperational: number;
  lastUpdated: string;
}

export interface ContentSuggestionItem {
  id: string;
  day: string;
  format: string;
  title: string;
  hook: string;
  scriptOutline: string;
  caption: string;
  cta: string;
}

export interface ProfileAuditData {
  score: number;
  grade: string;
  statusSummary: string;
  strengths: string[];
  weaknesses: string[];
  recommendedBio: string;
  bioHeadline: string;
  linkInBioTip: string;
}

export interface GrowthAIResult {
  headline: string;
  audit?: ProfileAuditData;
  contentPlan?: ContentSuggestionItem[];
  hooks: string[];
  captions: string[];
  hashtags: string[];
  postingTimes: string[];
  recommendedStrategy: string;
  suggestedServiceIds: number[];
  algorithmSecrets?: string[];
}

export type NotificationType = 'deposit_success' | 'order_completed' | 'order_progress' | 'referral_bonus' | 'trial_activated' | 'info';

export interface FloatingNotification {
  id: string;
  type: NotificationType;
  title: string;
  message: string;
  amountUSD?: number;
  currency?: Currency;
  serviceName?: string;
  platform?: Platform;
  orderId?: string;
  txId?: string;
  timestamp: string;
  read?: boolean;
  actionLabel?: string;
  onAction?: () => void;
}

export interface PromoCode {
  id: string;
  code: string;
  discountPercent: number; // e.g. 10 for 10%
  type: 'deposit_bonus' | 'order_discount' | 'universal';
  minAmountFCFA?: number;
  maxUses?: number | null;
  usedCount: number;
  expiresAt?: string | null;
  isActive: boolean;
  createdAt: string;
  createdBy?: string;
  description?: string;
}
