import fs from 'fs';
import path from 'path';
import crypto from 'crypto';

export type AutoPaymentProviderId = 'saspay';

export interface AutoPaymentProviderMeta {
  id: AutoPaymentProviderId;
  name: string;
  shortLabel: string;
  badge: string;
  description: string;
  supportedMethods: string[];
  currencyMode: 'fixed_1usd' | 'custom';
  fixedUSD?: number;
  fixedXAF?: number;
  minUSD: number;
  minFCFA: number;
  configured: boolean;
  requiresServerConfirmation: boolean;
  requiredEnvVars: string[];
}

export interface AutoCheckoutRecord {
  checkoutId: string;
  provider: AutoPaymentProviderId;
  providerName: string;
  userId: string;
  userEmail: string;
  phoneNumber?: string;
  detectedOperator?: string;
  detectedCountry?: string;
  baseUSD: number;
  bonusUSD: number;
  totalCreditedUSD: number;
  amountXAF: number;
  promoCode?: string;
  redirectUrl: string;
  providerRef?: string;
  redirected: boolean;
  redirectedAt?: string;
  platformConfirmed: boolean;
  platformConfirmedAt?: string;
  platformStatus?: string;
  platformTxId?: string;
  credited: boolean;
  creditedAt?: string;
  status:
    | 'INITIATED'
    | 'REDIRECTED'
    | 'AWAITING_CONFIRMATION'
    | 'CONFIRMED'
    | 'CREDITED'
    | 'FAILED'
    | 'EXPIRED';
  createdAt: string;
  expiresAt: string;
  transaction?: any;
}

export interface VerifiedWebhookEvent {
  provider: AutoPaymentProviderId;
  providerRef: string;
  checkoutId?: string;
  payerEmail?: string;
  amountUSD?: number;
  amountXAF?: number;
  platformTxId: string;
  receivedAt: string;
  verifiedSignature: boolean;
}

export const SASPAY_OFFICIAL_PAYMENT_LINK =
  (process.env.SASPAY_PAYMENT_LINK || 'https://link.saspay.me/mmzrf_zfa_k').trim() ||
  'https://link.saspay.me/mmzrf_zfa_k';
export const EXCHANGE_RATE_XAF = 600;

// Persistent runtime fallback secret (gitignored server/.payment_session_secret) so checkout links survive server restarts
const PAYMENT_SECRET_FILE = path.resolve(process.cwd(), 'server', '.payment_session_secret');
let cachedPaymentSecret = '';
function getSessionSecret(): string {
  const configured = (process.env.PAYMENT_SESSION_SECRET || '').trim();
  if (configured.length >= 16) return configured;
  if (cachedPaymentSecret) return cachedPaymentSecret;
  try {
    if (fs.existsSync(PAYMENT_SECRET_FILE)) {
      const fromDisk = fs.readFileSync(PAYMENT_SECRET_FILE, 'utf8').trim();
      if (fromDisk.length >= 32) {
        cachedPaymentSecret = fromDisk;
        return cachedPaymentSecret;
      }
    }
    fs.mkdirSync(path.dirname(PAYMENT_SECRET_FILE), { recursive: true });
    cachedPaymentSecret = crypto.randomBytes(32).toString('hex');
    fs.writeFileSync(PAYMENT_SECRET_FILE, cachedPaymentSecret, { encoding: 'utf8', mode: 0o600 });
    return cachedPaymentSecret;
  } catch {
    cachedPaymentSecret = crypto.randomBytes(32).toString('hex');
    return cachedPaymentSecret;
  }
}

// Retained exclusively for Virtual Bank Cards (Visa / MasterCard) in server/virtualCardService.ts
export function getIkeePayCredentials() {
  const publicKey = (process.env.IKEEPAY_PUBLIC_KEY || '').trim();
  const secretKey = (process.env.IKEEPAY_SECRET_KEY || '').trim();
  const webhookSecret = (process.env.IKEEPAY_WEBHOOK_SECRET || '').trim();
  const apiBaseUrl = (process.env.IKEEPAY_API_BASE_URL || 'https://api.ikeepay.com')
    .trim()
    .replace(/\/+$/, '');
  return {
    publicKey,
    secretKey,
    webhookSecret,
    apiBaseUrl,
    configured: Boolean((publicKey && secretKey) || (publicKey && webhookSecret)),
  };
}

export function getSasPayCredentials() {
  const rawEnv = (process.env.SASPAY_API_KEY || '').trim();
  const apiKeys = rawEnv
    .split(/[;\r\n,]+/)
    .map((k) => k.trim())
    .filter((k) => k.startsWith('sk_live_') || k.startsWith('sk_test_'));
  const apiKey = apiKeys[0] || rawEnv;
  const webhookSecret = (process.env.SASPAY_WEBHOOK_SECRET || '').trim();
  const paymentLink = SASPAY_OFFICIAL_PAYMENT_LINK;
  const hasLiveKey = apiKeys.some((k) => k.startsWith('sk_live_'));
  const isTest = !hasLiveKey && apiKey.startsWith('sk_test_');
  const apiBaseUrl = (
    process.env.SASPAY_API_BASE_URL ||
    (isTest ? 'https://sandbox-api.saspay.me/api/v1' : 'https://api.saspay.me/api/v1')
  )
    .trim()
    .replace(/\/+$/, '');
  const apiConfigured = apiKeys.length > 0 || Boolean(apiKey && (apiKey.startsWith('sk_live_') || apiKey.startsWith('sk_test_')));
  return {
    apiKey,
    apiKeys: apiKeys.length > 0 ? apiKeys : apiKey ? [apiKey] : [],
    webhookSecret,
    paymentLink,
    apiBaseUrl,
    apiConfigured,
    configured: Boolean(apiConfigured || paymentLink),
  };
}

const CHECKOUT_STORE_PATH = path.resolve(process.cwd(), 'server', 'auto_checkouts.json');
const checkoutsMap = new Map<string, AutoCheckoutRecord>();
const usedPlatformRefs = new Map<string, { checkoutId: string; userId: string; creditedAt: string }>();
const verifiedWebhooks = new Map<string, VerifiedWebhookEvent>();

try {
  if (fs.existsSync(CHECKOUT_STORE_PATH)) {
    const raw = JSON.parse(fs.readFileSync(CHECKOUT_STORE_PATH, 'utf8'));
    if (Array.isArray(raw?.checkouts)) {
      for (const c of raw.checkouts) {
        if (c?.checkoutId) checkoutsMap.set(String(c.checkoutId), c);
      }
    }
    if (Array.isArray(raw?.usedPlatformRefs)) {
      for (const r of raw.usedPlatformRefs) {
        if (r?.key) usedPlatformRefs.set(String(r.key), r.value);
      }
    }
  }
} catch {
  // ignore corrupted cache
}

export function persistCheckoutStore(): void {
  try {
    fs.mkdirSync(path.dirname(CHECKOUT_STORE_PATH), { recursive: true });
    const checkouts = Array.from(checkoutsMap.values()).slice(-400);
    const refs = Array.from(usedPlatformRefs.entries())
      .slice(-600)
      .map(([key, value]) => ({ key, value }));
    fs.writeFileSync(
      CHECKOUT_STORE_PATH,
      JSON.stringify({ checkouts, usedPlatformRefs: refs }, null, 2),
      'utf8'
    );
  } catch (err) {
    console.warn('[AutoPay] Store persistence notice:', err);
  }
}

export function signCheckoutToken(checkoutId: string, provider: AutoPaymentProviderId, userId: string): string {
  return crypto
    .createHmac('sha256', getSessionSecret())
    .update(`${checkoutId}:${provider}:${userId}`)
    .digest('hex');
}

export function verifyCheckoutSignature(
  checkoutId: string,
  provider: AutoPaymentProviderId,
  userId: string,
  providedSig: string
): boolean {
  if (!providedSig || typeof providedSig !== 'string') return false;
  const expected = signCheckoutToken(checkoutId, provider, userId);
  const a = Buffer.from(providedSig.trim(), 'utf8');
  const b = Buffer.from(expected, 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

const ALLOWED_REDIRECT_HOSTS: Record<AutoPaymentProviderId, string[]> = {
  saspay: ['link.saspay.me', 'pay.saspay.me', 'saspay.me', 'checkout.saspay.me', 'app.saspay.me'],
};

export function isAllowedProviderRedirectUrl(provider: AutoPaymentProviderId, targetUrl: string): boolean {
  try {
    const parsed = new URL(targetUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    const allowed = ALLOWED_REDIRECT_HOSTS[provider] || [];
    return allowed.some((h) => host === h || host.endsWith(`.${h}`));
  } catch {
    return false;
  }
}

/**
 * Returns automated payment catalog (thiboostPay / SasPay).
 */
export function getAutoPaymentProvidersCatalog(): AutoPaymentProviderMeta[] {
  const saspayCreds = getSasPayCredentials();

  return [
    {
      id: 'saspay',
      name: 'thiboostPay — Paiement Sécurisé',
      shortLabel: 'thiboostPay',
      badge: saspayCreds.configured ? 'Mobile & Cartes' : 'Configuration requise',
      description:
        'Passerelle de paiement mobile et carte bancaire disponible selon votre pays.',
      supportedMethods: ['Paiement mobile & cartes bancaires'],
      currencyMode: 'custom',
      minUSD: 0.3333,
      minFCFA: 200,
      configured: saspayCreds.configured,
      requiresServerConfirmation: true,
      requiredEnvVars: ['SASPAY_API_KEY'],
    },
  ];
}

export function getCheckoutRecord(checkoutId: string): AutoCheckoutRecord | undefined {
  return checkoutsMap.get(checkoutId);
}

export function markCheckoutRedirected(checkoutId: string): AutoCheckoutRecord | undefined {
  const rec = checkoutsMap.get(checkoutId);
  if (!rec) return undefined;
  if (!rec.redirected) {
    rec.redirected = true;
    rec.redirectedAt = new Date().toISOString();
    if (rec.status === 'INITIATED') {
      rec.status = 'REDIRECTED';
    }
    persistCheckoutStore();
  }
  return rec;
}

function mapCountryToIso2(detectedCountry?: string, phoneNumber?: string): { iso2: string; currency: 'XAF' | 'XOF' | 'USD' } {
  const raw = (detectedCountry || '').toLowerCase();
  const phone = (phoneNumber || '').replace(/[^\d]/g, '');
  if (raw.includes('cameroun') || raw.includes('cameroon') || phone.startsWith('237')) return { iso2: 'CM', currency: 'XAF' };
  if (raw.includes('ivoire') || phone.startsWith('225')) return { iso2: 'CI', currency: 'XOF' };
  if (raw.includes('sénégal') || raw.includes('senegal') || phone.startsWith('221')) return { iso2: 'SN', currency: 'XOF' };
  if (raw.includes('gabon') || phone.startsWith('241')) return { iso2: 'GA', currency: 'XAF' };
  if (raw.includes('rd congo') || raw.includes('rdc') || phone.startsWith('243')) return { iso2: 'CD', currency: 'USD' };
  if (raw.includes('congo') || phone.startsWith('242')) return { iso2: 'CG', currency: 'XAF' };
  if (raw.includes('bénin') || raw.includes('benin') || phone.startsWith('229')) return { iso2: 'BJ', currency: 'XOF' };
  if (raw.includes('togo') || phone.startsWith('228')) return { iso2: 'TG', currency: 'XOF' };
  if (raw.includes('burkina') || phone.startsWith('226')) return { iso2: 'BF', currency: 'XOF' };
  if (raw.includes('mali') || phone.startsWith('223')) return { iso2: 'ML', currency: 'XOF' };
  if (raw.includes('guinée') || raw.includes('guinee') || phone.startsWith('224')) return { iso2: 'GN', currency: 'XOF' };
  return { iso2: 'CM', currency: 'XAF' };
}

export async function initiatePlatformCheckout(params: {
  provider: AutoPaymentProviderId;
  userId: string;
  userEmail: string;
  phoneNumber?: string;
  detectedOperator?: string;
  detectedCountry?: string;
  otp?: string;
  amountFCFA?: number;
  amountUSD?: number;
  promoCode?: string;
  promoBonusPercent: number;
  appBaseUrl: string;
}): Promise<{
  checkout: AutoCheckoutRecord;
  sig: string;
  gateRedirectPath: string;
}> {
  const providers = getAutoPaymentProvidersCatalog();
  const meta = providers.find((p) => p.id === params.provider);
  if (!meta) {
    throw new Error('Passerelle de paiement automatique non reconnue.');
  }

  const checkoutId = `CHK-${params.provider.toUpperCase()}-${Date.now().toString(36).toUpperCase()}-${crypto
    .randomBytes(3)
    .toString('hex')
    .toUpperCase()}`;

  let baseUSD = 1.0;
  let amountXAF = EXCHANGE_RATE_XAF;
  if (typeof params.amountFCFA === 'number' && !isNaN(params.amountFCFA) && params.amountFCFA >= meta.minFCFA) {
    amountXAF = Math.round(params.amountFCFA);
    baseUSD = Number((amountXAF / EXCHANGE_RATE_XAF).toFixed(4));
  } else if (typeof params.amountUSD === 'number' && !isNaN(params.amountUSD) && params.amountUSD >= meta.minUSD) {
    baseUSD = Number(params.amountUSD.toFixed(4));
    amountXAF = Math.round(baseUSD * EXCHANGE_RATE_XAF);
  } else {
    throw new Error(
      `Montant minimum pour ${meta.shortLabel} : ${meta.minFCFA} FCFA (~$${meta.minUSD.toFixed(2)} USD).`
    );
  }

  const bonusUSD = 0;
  const totalCreditedUSD = baseUSD;

  const sig = signCheckoutToken(checkoutId, params.provider, params.userId);
  const returnUrl = `${params.appBaseUrl}/?payment_provider=${params.provider}&payment_checkout=${checkoutId}&sig=${sig}`;

  const cleanPhone = (params.phoneNumber || '').replace(/[^\d+]/g, '').slice(0, 20);
  const cleanOperator = (params.detectedOperator || '').trim().slice(0, 60);
  const cleanCountry = (params.detectedCountry || '').trim().slice(0, 60);

  let redirectUrl = '';
  let providerRef = checkoutId;

  switch (params.provider) {
    case 'saspay': {
      const creds = getSasPayCredentials();
      if (!creds.configured) {
        throw new Error(
          'thiboostPay nécessite la configuration de la variable serveur SASPAY_API_KEY ou SASPAY_PAYMENT_LINK.'
        );
      }

      const customerEmail =
        params.userEmail && params.userEmail.includes('@') ? params.userEmail : 'client@thiboost.online';
      const customerName = customerEmail.split('@')[0] || 'Client ThiBoost';
      const { iso2, currency: sasCurrency } = mapCountryToIso2(cleanCountry, cleanPhone);
      const sasAmountNumber = sasCurrency === 'USD' ? baseUSD : amountXAF;

      if (creds.apiConfigured && creds.apiKeys.length > 0) {
        for (const candidateKey of creds.apiKeys) {
          try {
            const sasRes = await fetch(`${creds.apiBaseUrl}/checkout-sessions/`, {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${candidateKey}`,
                'Content-Type': 'application/json',
                Accept: 'application/json',
              },
              body: JSON.stringify({
                amount: sasAmountNumber.toFixed(2),
                currency: sasCurrency,
                country: iso2,
                description: `Recharge ThiBoost (${checkoutId})`,
                customer_email: customerEmail,
                customer_name: customerName,
                customer_phone: cleanPhone || '',
                return_url: returnUrl,
                metadata: {
                  checkoutId,
                  userId: params.userId,
                },
              }),
              signal: AbortSignal.timeout(8000),
            });

            const sasData: any = await sasRes.json().catch(() => null);
            const sess = sasData?.data || sasData;
            const checkoutUrl = String(sess?.checkout_url || sess?.payment_link || '').trim();
            if (sasRes.ok && checkoutUrl && isAllowedProviderRedirectUrl('saspay', checkoutUrl)) {
              redirectUrl = checkoutUrl;
              providerRef = String(sess?.id || sess?.slug || checkoutId);
              break;
            }
            if (sasRes.status !== 401 && sasRes.status !== 403) {
              break;
            }
          } catch {
            // Try next key or fall back to official SasPay payment link below
          }
        }
      }

      if (!redirectUrl) {
        const target = new URL(creds.paymentLink);
        target.searchParams.set('amount', sasCurrency === 'USD' ? String(Number(baseUSD.toFixed(2))) : String(amountXAF));
        target.searchParams.set('currency', sasCurrency);
        target.searchParams.set('order_id', checkoutId);
        target.searchParams.set('checkout_id', checkoutId);
        target.searchParams.set('tx_ref', checkoutId);
        target.searchParams.set('email', customerEmail);
        if (cleanPhone) target.searchParams.set('phone', cleanPhone);
        target.searchParams.set('return_url', returnUrl);
        target.searchParams.set('redirect_url', returnUrl);
        redirectUrl = target.toString();
        providerRef = checkoutId;
      }
      break;
    }
  }

  if (!redirectUrl || !isAllowedProviderRedirectUrl(params.provider, redirectUrl)) {
    throw new Error("L'URL de redirection retournée par la plateforme n'est pas autorisée.");
  }

  const displayProviderName = cleanOperator ? `thiboostPay (${cleanOperator})` : 'thiboostPay';

  const now = Date.now();
  const record: AutoCheckoutRecord = {
    checkoutId,
    provider: params.provider,
    providerName: displayProviderName,
    userId: params.userId,
    userEmail: params.userEmail || 'client@thiboost.online',
    phoneNumber: cleanPhone || undefined,
    detectedOperator: cleanOperator || undefined,
    detectedCountry: cleanCountry || undefined,
    baseUSD,
    bonusUSD,
    totalCreditedUSD,
    amountXAF,
    promoCode: params.promoCode,
    redirectUrl,
    providerRef,
    redirected: false,
    platformConfirmed: false,
    credited: false,
    status: 'INITIATED',
    createdAt: new Date(now).toISOString(),
    expiresAt: new Date(now + 45 * 60 * 1000).toISOString(),
  };

  checkoutsMap.set(checkoutId, record);
  persistCheckoutStore();

  return {
    checkout: record,
    sig,
    gateRedirectPath: `/api/wallet/auto-checkout/redirect/${encodeURIComponent(checkoutId)}?sig=${encodeURIComponent(sig)}`,
  };
}

/**
 * Strictly queries the external payment platform (or verifies cryptographically authenticated webhook records)
 * before returning platformConfirmed: true. Never trusts URL status flags or client input.
 */
export async function verifyCheckoutWithPlatform(
  checkout: AutoCheckoutRecord,
  extraParams?: { sessionId?: string; transactionId?: string; reference?: string }
): Promise<{
  confirmed: boolean;
  platformTxId?: string;
  platformStatus: string;
  verifiedAmountUSD?: number;
  message: string;
}> {
  if (checkout.platformConfirmed && checkout.platformTxId) {
    return {
      confirmed: true,
      platformTxId: checkout.platformTxId,
      platformStatus: checkout.platformStatus || 'CONFIRMED',
      verifiedAmountUSD: checkout.baseUSD,
      message: `Paiement confirmé par ${checkout.providerName}.`,
    };
  }

  const webhookMatch =
    verifiedWebhooks.get(`${checkout.provider}:${checkout.checkoutId}`) ||
    (checkout.providerRef ? verifiedWebhooks.get(`${checkout.provider}:${checkout.providerRef}`) : undefined);
  if (
    webhookMatch &&
    webhookMatch.provider === checkout.provider &&
    webhookMatch.verifiedSignature &&
    (!webhookMatch.checkoutId || webhookMatch.checkoutId === checkout.checkoutId) &&
    (webhookMatch.amountUSD === undefined || webhookMatch.amountUSD + 0.05 >= checkout.baseUSD)
  ) {
    return {
      confirmed: true,
      platformTxId: webhookMatch.platformTxId,
      platformStatus: 'WEBHOOK_CONFIRMED',
      verifiedAmountUSD: webhookMatch.amountUSD || checkout.baseUSD,
      message: `Confirmation automatique reçue pour ${checkout.providerName}.`,
    };
  }

  switch (checkout.provider) {
    case 'saspay': {
      const creds = getSasPayCredentials();
      const sessionId = (checkout.providerRef || '').trim();
      const candidateKeys = creds.apiKeys.length > 0 ? creds.apiKeys : creds.apiKey ? [creds.apiKey] : [];

      if (creds.apiConfigured && sessionId && sessionId !== checkout.checkoutId) {
        for (const candidateKey of candidateKeys) {
          try {
            const resp = await fetch(`${creds.apiBaseUrl}/checkout-sessions/${encodeURIComponent(sessionId)}/status/`, {
              method: 'GET',
              headers: {
                Authorization: `Bearer ${candidateKey}`,
                Accept: 'application/json',
              },
              signal: AbortSignal.timeout(8000),
            });
            if (resp.status === 401 || resp.status === 403) continue;
            const apiData: any = await resp.json().catch(() => null);
            const payload = apiData?.data || apiData;
            const st = String(payload?.status || '').toUpperCase();
            const txSt = String(payload?.transaction_status || '').toUpperCase();

            if (resp.ok && (st === 'PAID' || txSt === 'SUCCESS')) {
              const metaChk = String(payload?.metadata?.checkoutId || payload?.external_reference || '').trim();
              if (metaChk && metaChk !== checkout.checkoutId) {
                return { confirmed: false, platformStatus: 'REF_MISMATCH', message: 'Session thiboostPay discordante.' };
              }
              const paidCur = String(payload?.currency || '').toUpperCase();
              const paidAmt = Number(payload?.net_amount || payload?.requested_amount || payload?.amount || 0);
              if (paidAmt > 0) {
                if (paidCur === 'USD' && paidAmt + 0.05 < checkout.baseUSD) {
                  return { confirmed: false, platformStatus: 'AMOUNT_MISMATCH', message: 'Montant thiboostPay inférieur au montant attendu.' };
                }
                if ((paidCur === 'XAF' || paidCur === 'XOF') && paidAmt < checkout.amountXAF * 0.92) {
                  return { confirmed: false, platformStatus: 'AMOUNT_MISMATCH', message: 'Montant FCFA thiboostPay inférieur au montant attendu.' };
                }
              }
              const txId = String(payload?.transaction_id || payload?.transaction_reference || sessionId);
              if (isPlatformRefAlreadyUsed('saspay', txId)) {
                return { confirmed: false, platformStatus: 'REF_ALREADY_USED', message: 'Transaction thiboostPay déjà utilisée.' };
              }
              return {
                confirmed: true,
                platformTxId: txId,
                platformStatus: 'PAID',
                verifiedAmountUSD: checkout.baseUSD,
                message: 'Paiement confirmé par thiboostPay.',
              };
            }
            break;
          } catch {
            // fallback to next key / transaction verify / webhook cache
          }
        }
      }

      const txCandidate = (extraParams?.transactionId || extraParams?.reference || '').trim();
      if (creds.apiConfigured && txCandidate) {
        for (const candidateKey of candidateKeys) {
          try {
            const resp = await fetch(`${creds.apiBaseUrl}/payments/${encodeURIComponent(txCandidate)}/verify/`, {
              method: 'GET',
              headers: {
                Authorization: `Bearer ${candidateKey}`,
                Accept: 'application/json',
              },
              signal: AbortSignal.timeout(8000),
            });
            if (resp.status === 401 || resp.status === 403) continue;
            const apiData: any = await resp.json().catch(() => null);
            const payload = apiData?.data || apiData;
            if (resp.ok && String(payload?.status || '').toUpperCase() === 'SUCCESS') {
              const metaChk = String(payload?.metadata?.checkoutId || payload?.external_reference || '').trim();
              const payloadSession = String(payload?.checkout_session || payload?.session_id || '').trim();
              const belongsToCheckout =
                metaChk === checkout.checkoutId ||
                (Boolean(sessionId) && payloadSession === sessionId);
              if (!belongsToCheckout) {
                return {
                  confirmed: false,
                  platformStatus: 'REF_MISMATCH',
                  message: 'Cette transaction thiboostPay ne correspond pas à votre session de paiement.',
                };
              }
              const paidCur = String(payload?.currency || '').toUpperCase();
              const paidAmt = Number(payload?.net_amount || payload?.requested_amount || payload?.amount || 0);
              if (paidAmt > 0) {
                if (paidCur === 'USD' && paidAmt + 0.05 < checkout.baseUSD) {
                  return { confirmed: false, platformStatus: 'AMOUNT_MISMATCH', message: 'Montant thiboostPay inférieur au montant attendu.' };
                }
                if ((paidCur === 'XAF' || paidCur === 'XOF') && paidAmt < checkout.amountXAF * 0.92) {
                  return { confirmed: false, platformStatus: 'AMOUNT_MISMATCH', message: 'Montant FCFA thiboostPay inférieur au montant attendu.' };
                }
              }
              const resolvedTxId = String(payload?.id || payload?.reference || txCandidate);
              if (isPlatformRefAlreadyUsed('saspay', resolvedTxId)) {
                return { confirmed: false, platformStatus: 'REF_ALREADY_USED', message: 'Transaction thiboostPay déjà utilisée.' };
              }
              return {
                confirmed: true,
                platformTxId: resolvedTxId,
                platformStatus: 'SUCCESS',
                verifiedAmountUSD: checkout.baseUSD,
                message: 'Paiement confirmé par thiboostPay.',
              };
            }
            break;
          } catch {
            // ignore
          }
        }
      }

      // Check verified webhook cache for thiboostPay
      for (const evt of verifiedWebhooks.values()) {
        if (evt.provider === 'saspay' && evt.verifiedSignature) {
          if (evt.checkoutId && evt.checkoutId !== checkout.checkoutId) continue;
          if (evt.amountUSD !== undefined && evt.amountUSD + 0.05 < checkout.baseUSD) continue;
          if (isPlatformRefAlreadyUsed('saspay', evt.platformTxId)) continue;
          const createdAtMs = new Date(checkout.createdAt).getTime();
          const receivedAtMs = new Date(evt.receivedAt).getTime();
          const isWithinSessionWindow =
            Number.isFinite(createdAtMs) &&
            Number.isFinite(receivedAtMs) &&
            receivedAtMs + 60_000 >= createdAtMs;
          const hasSpecificCheckoutEmail =
            Boolean(checkout.userEmail) && checkout.userEmail.toLowerCase() !== 'client@thiboost.online';
          const emailMatch =
            !evt.checkoutId &&
            isWithinSessionWindow &&
            hasSpecificCheckoutEmail &&
            Boolean(evt.payerEmail) &&
            evt.payerEmail!.toLowerCase() === checkout.userEmail.toLowerCase() &&
            evt.amountUSD !== undefined &&
            evt.amountUSD + 0.05 >= checkout.baseUSD;
          if (
            evt.checkoutId === checkout.checkoutId ||
            (checkout.providerRef && evt.providerRef === checkout.providerRef) ||
            emailMatch
          ) {
            return {
              confirmed: true,
              platformTxId: evt.platformTxId,
              platformStatus: 'WEBHOOK_CONFIRMED',
              verifiedAmountUSD: evt.amountUSD || checkout.baseUSD,
              message: 'Paiement confirmé automatiquement par thiboostPay.',
            };
          }
        }
      }

      return {
        confirmed: false,
        platformStatus: 'PENDING',
        message: 'En attente de confirmation de votre paiement thiboostPay.',
      };
    }
  }
}

export function registerVerifiedWebhook(event: VerifiedWebhookEvent): AutoCheckoutRecord | undefined {
  if (!event.platformTxId || !event.verifiedSignature) {
    return undefined;
  }
  if (isPlatformRefAlreadyUsed(event.provider, event.platformTxId)) {
    return undefined;
  }

  const primaryKey = `${event.provider}:${event.checkoutId || event.providerRef}`;
  verifiedWebhooks.set(primaryKey, event);
  if (event.providerRef) {
    verifiedWebhooks.set(`${event.provider}:${event.providerRef}`, event);
  }

  let matched: AutoCheckoutRecord | undefined = event.checkoutId ? checkoutsMap.get(event.checkoutId) : undefined;
  if (matched && matched.provider !== event.provider) {
    matched = undefined;
  }

  if (!matched && event.providerRef) {
    matched = Array.from(checkoutsMap.values()).find(
      (c) => c.provider === event.provider && c.providerRef === event.providerRef
    );
  }

  const hasValidUSD =
    typeof event.amountUSD === 'number' &&
    Number.isFinite(event.amountUSD) &&
    event.amountUSD > 0 &&
    matched !== undefined &&
    event.amountUSD + 0.05 >= matched.baseUSD;
  const hasValidXAF =
    event.amountXAF === undefined ||
    (matched !== undefined &&
      Number.isFinite(event.amountXAF) &&
      event.amountXAF >= matched.amountXAF * 0.92);

  // Strictly refuse crediting via webhook unless redirection occurred, ref is unused, and amount strictly matches
  if (matched && matched.redirected && !matched.credited && hasValidUSD && hasValidXAF) {
    matched.platformConfirmed = true;
    matched.platformConfirmedAt = new Date().toISOString();
    matched.platformStatus = 'WEBHOOK_CONFIRMED';
    matched.platformTxId = event.platformTxId;
    if (matched.status !== 'CREDITED') {
      matched.status = 'CONFIRMED';
    }
    persistCheckoutStore();
    return matched;
  }

  return undefined;
}

export function isPlatformRefAlreadyUsed(provider: AutoPaymentProviderId, platformTxId: string): boolean {
  const key = `${provider}:${platformTxId.trim().toUpperCase()}`;
  return usedPlatformRefs.has(key);
}

export function finalizeAutoCheckoutCredit(params: {
  checkout: AutoCheckoutRecord;
  platformTxId: string;
  platformStatus: string;
  onApplyCredit: (checkout: AutoCheckoutRecord, platformTxId: string) => {
    transaction: any;
    newBalanceUSD: number;
  };
}): {
  alreadyCredited: boolean;
  transaction: any;
  newBalanceUSD?: number;
} {
  const { checkout, platformTxId, platformStatus } = params;

  if (!checkout.redirected) {
    throw new Error('Redirection de paiement obligatoire avant tout crédit.');
  }

  if (!Number.isFinite(checkout.baseUSD) || checkout.baseUSD <= 0 || !Number.isFinite(checkout.totalCreditedUSD) || checkout.totalCreditedUSD <= 0) {
    throw new Error('Montant de session de paiement invalide.');
  }

  if (checkout.credited && checkout.transaction) {
    return { alreadyCredited: true, transaction: checkout.transaction };
  }

  const refKey = `${checkout.provider}:${platformTxId.trim().toUpperCase()}`;
  if (usedPlatformRefs.has(refKey)) {
    throw new Error('Cette transaction plateforme a déjà été utilisée pour créditer un solde.');
  }

  checkout.platformConfirmed = true;
  checkout.platformConfirmedAt = checkout.platformConfirmedAt || new Date().toISOString();
  checkout.platformStatus = platformStatus;
  checkout.platformTxId = platformTxId;
  checkout.credited = true;
  checkout.creditedAt = new Date().toISOString();
  checkout.status = 'CREDITED';

  usedPlatformRefs.set(refKey, {
    checkoutId: checkout.checkoutId,
    userId: checkout.userId,
    creditedAt: checkout.creditedAt,
  });

  const { transaction, newBalanceUSD } = params.onApplyCredit(checkout, platformTxId);
  checkout.transaction = transaction;
  persistCheckoutStore();

  return { alreadyCredited: false, transaction, newBalanceUSD };
}
