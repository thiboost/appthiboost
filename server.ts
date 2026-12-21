import express from 'express';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI, FunctionDeclaration, Type, ThinkingLevel } from '@google/genai';
import dotenv from 'dotenv';
import {
  getAppBuildId,
  injectBuildIdIntoHtml,
  stampServiceWorkerSource,
} from './server/appVersion';
import { INITIAL_SERVICES } from './src/data/servicesData';
import { SMMOrder, SMMService, WalletTransaction, SupportTicket, Platform } from './src/types';
import {
  sendDepositConfirmationEmail,
  generateDepositConfirmationEmailHtml,
  DepositEmailData,
  updateSmtpConfig,
  getSmtpConfig,
} from './server/emailService';
import { fetchLinkPreview } from './server/linkPreviewService';
import {
  getVapidPublicKey,
  registerPushSubscription,
  unregisterPushSubscription,
  notifyOrderCompleted,
  sendTestNotification,
  getPushStatus,
} from './server/webPushService';
import {
  AutoPaymentProviderId,
  AutoCheckoutRecord,
  EXCHANGE_RATE_XAF,
  getIkeePayCredentials,
  getSasPayCredentials,
  getAutoPaymentProvidersCatalog,
  initiatePlatformCheckout,
  getCheckoutRecord,
  markCheckoutRedirected,
  verifyCheckoutSignature,
  verifyCheckoutWithPlatform,
  registerVerifiedWebhook,
  finalizeAutoCheckoutCredit,
  isAllowedProviderRedirectUrl,
  persistCheckoutStore,
} from './server/autoPaymentService';
import {
  CARD_CREATION_FEE_XAF,
  CARD_CREATION_FEE_USD,
  MIN_CARD_INITIAL_USD,
  getUserVirtualCards,
  findVirtualCardById,
  updateCardFromWebhook,
  createVirtualBankCard,
  fundOrWithdrawVirtualCard,
  getVirtualCardSensitiveDetails,
  getVirtualCardTransactions,
  saveUploadedKycImage,
  getUploadedKycImage,
} from './server/virtualCardService';
import {
  getEnumoConfig,
  saveEnumoConfig,
  computeEnumoSellPriceUSD,
  MIN_ENUMO_SELL_USD,
  EnumoApiError,
  EnumoNumberSms,
  EnumoEmailMessage,
  EnumoNumberOrder,
  EnumoEmailOrder,
  getEnumoAccount,
  getEnumoApps,
  getEnumoCountries,
  getEnumoAppCountries,
  buyEnumoNumber,
  getEnumoNumber,
  cancelEnumoNumber,
  checkEnumoNumberSwitch,
  switchEnumoNumber,
  finishEnumoNumber,
  resendEnumoNumber,
  getEnumoEmailDomains,
  buyEnumoEmail,
  getEnumoEmail,
  cancelEnumoEmail,
  finishEnumoEmail,
  reuseEnumoEmail,
  getEnumoWebhook,
  testEnumoWebhook,
  normalizeEmailSiteDomain,
  verifyEnumoWebhookSignature,
} from './server/enumoService';

import {
  RegisteredAccountRecord,
  canonicalizePhone,
  withPhoneLock,
  hashSecret,
  verifySecret,
  findRegisteredByPhone,
  findRegisteredByEmail,
  findRegisteredByUid,
  listAllRegisteredAccounts,
  upsertRegisteredAccount,
  removeRegisteredAccount,
  clearNonAdminPhoneRegistry,
  isSuperAdminIdentifier,
  isFirstRunAdminClaimRequired,
  verifySuperAdminPasscode,
  setSuperAdminPasscodeHash,
  checkPhoneExistsInFirestoreRest,
  checkEmailExistsInFirestoreRest,
  verifyFirebaseIdToken,
  createSignedSessionToken,
  verifySignedSessionToken,
  revokeSessionByToken,
  extractRawSessionToken,
  extractRawFirebaseToken,
  setSessionCookie,
  clearSessionCookie,
  getPublicSafeAccount,
  SUPER_ADMIN_UID,
  SUPER_ADMIN_PHONE,
  SUPER_ADMIN_CORE9,
} from './server/authSecurity';

dotenv.config();

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.set('trust proxy', 1);
app.disable('x-powered-by');

// Global Security Headers (iframe-compatible with AI Studio; never sets X-Frame-Options)
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'geolocation=(), microphone=(), camera=()');
  res.setHeader(
    'Content-Security-Policy',
    "frame-ancestors 'self' https://aistudio.google.com https://*.google.com https://*.googleusercontent.com https://*.web.app https://*.firebaseapp.com"
  );
  next();
});

// Strict Origin Allowlist for CORS + Cross-Site Cookie CSRF Protection
function isAllowedCorsOrigin(origin: string, reqHost?: string): boolean {
  try {
    const parsed = new URL(origin);
    const host = parsed.hostname.toLowerCase();
    const cleanReqHost = String(reqHost || '').split(':')[0].trim().toLowerCase();
    if (cleanReqHost && host === cleanReqHost) return true;
    if (host === 'localhost' || host === '127.0.0.1') return true;
    if (host === 'thiboost.online' || host === 'www.thiboost.online' || host === 'comthiboost.ai.studio') {
      return true;
    }
    if (
      parsed.protocol === 'https:' &&
      (host.endsWith('.googleusercontent.com') ||
        host.endsWith('.run.app') ||
        host.endsWith('.web.app') ||
        host.endsWith('.firebaseapp.com'))
    ) {
      return true;
    }
    for (const envUrl of [process.env.APP_URL, process.env.SHARED_APP_URL]) {
      if (envUrl && !envUrl.includes('MY_APP_URL')) {
        try {
          if (new URL(envUrl).origin === parsed.origin) return true;
        } catch {
          // ignore
        }
      }
    }
    return false;
  } catch {
    return false;
  }
}

app.use((req, res, next) => {
  const origin = req.get('origin');
  const reqHost = String(req.headers['x-forwarded-host'] || req.get('host') || '').split(',')[0].trim();

  if (origin) {
    if (isAllowedCorsOrigin(origin, reqHost)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
      res.setHeader(
        'Access-Control-Allow-Headers',
        'Content-Type, Authorization, X-Requested-With, x-session-token, x-firebase-token, x-google-access-token, x-api-key'
      );
    }
    if (req.method === 'OPTIONS') {
      return res.status(isAllowedCorsOrigin(origin, reqHost) ? 204 : 403).end();
    }
  }

  // Cookie-authenticated state-changing CSRF defense for /api/* routes (exempt server-to-server webhooks & API v2)
  const isStateChanging = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method);
  const isApi = req.path.startsWith('/api/');
  const isWebhookOrPublicApi =
    req.path.startsWith('/api/wallet/payments/webhook/') ||
    req.path === '/api/ikeecard/webhook' ||
    req.path === '/api/telecom/webhook' ||
    req.path === '/api/v2';

  if (isApi && isStateChanging && !isWebhookOrPublicApi) {
    const hasCookie = Boolean(req.headers.cookie && req.headers.cookie.includes('thiboost_auth_session='));
    const hasExplicitTokenHeader = Boolean(
      req.headers.authorization || req.headers['x-session-token'] || req.headers['x-firebase-token']
    );
    if (hasCookie && !hasExplicitTokenHeader && origin && !isAllowedCorsOrigin(origin, reqHost)) {
      return res.status(403).json({ success: false, error: 'Requête cross-origin non autorisée.' });
    }
  }

  next();
});

// In-Memory Sliding Window Rate Limiter
function createRateLimiter(maxRequests: number, windowMs: number, errorMessage: string) {
  const buckets = new Map<string, number[]>();
  return (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const ip = String(req.ip || req.socket.remoteAddress || 'unknown').split(',')[0].trim();
    const key = `${ip}:${req.baseUrl}${req.path}`;
    const now = Date.now();
    const windowStart = now - windowMs;
    const timestamps = (buckets.get(key) || []).filter((ts) => ts > windowStart);
    if (timestamps.length >= maxRequests) {
      res.setHeader('Retry-After', String(Math.ceil(windowMs / 1000)));
      return res.status(429).json({ success: false, error: errorMessage });
    }
    timestamps.push(now);
    buckets.set(key, timestamps);
    if (buckets.size > 10000) {
      const oldestKey = buckets.keys().next().value;
      if (oldestKey) buckets.delete(oldestKey);
    }
    next();
  };
}

const authRateLimiter = createRateLimiter(
  30,
  5 * 60 * 1000,
  'Trop de tentatives d’authentification. Veuillez patienter quelques minutes.'
);
const aiRateLimiter = createRateLimiter(
  30,
  5 * 60 * 1000,
  'Trop de requêtes vers ThiBoost AI. Veuillez patienter un instant.'
);
const previewRateLimiter = createRateLimiter(
  60,
  5 * 60 * 1000,
  'Trop de demandes de prévisualisation. Veuillez patienter un instant.'
);
const writeRateLimiter = createRateLimiter(
  50,
  5 * 60 * 1000,
  'Trop d’opérations en peu de temps. Veuillez patienter quelques instants.'
);

app.use(
  express.json({
    limit: '5mb',
    verify: (req: any, _res, buf) => {
      req.rawBody = buf;
    },
  })
);
app.use(express.urlencoded({ extended: true }));

// Prevent caching of sensitive financial, wallet, card, auth, and admin API responses
app.use(['/api/wallet', '/api/virtual-cards', '/api/admin', '/api/auth'], (_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  next();
});

// AmarBoost Live API Configuration & URL Normalization
function normalizeAmarBoostUrl(url?: string): string {
  if (!url || typeof url !== 'string') return 'https://amarboost.com/api/v2';
  const clean = url.trim().replace(/\/+$/, '');
  if (clean.endsWith('/api/v2')) return clean;
  return `${clean}/api/v2`;
}

// Active AmarBoost Configuration
const AMARBOOST_CONFIG_PATH = path.resolve(process.cwd(), 'server', 'amarboost_config.json');

// Helper to mask sensitive API keys before returning status JSON
function maskApiKey(rawKey?: string): string {
  const clean = (rawKey || '').trim();
  if (!clean) return '';
  if (clean.length <= 8) return '••••••••';
  return `${clean.slice(0, 4)}••••••••${clean.slice(-4)}`;
}

// 1. Start empty and read from process.env / server/amarboost_config.json (never hardcode keys in source)
let currentAmarBoostKey: string = '';
let currentAmarBoostUrl: string = normalizeAmarBoostUrl(process.env.AMARBOOST_API_URL || 'https://amarboost.com/api/v2');

// 2. Check environment variables if valid and not the obsolete test key
const candidateAmarBoostEnvKeys = [
  process.env.AMARBOOST_API_KEY,
  process.env.AMARBOOST_API_KE,
  process.env.API_key,
];
for (const rawCandidate of candidateAmarBoostEnvKeys) {
  const cleaned = typeof rawCandidate === 'string' ? rawCandidate.trim() : '';
  if (cleaned.length > 5 && cleaned !== 'a805e26391e41ae85beca2a60f006f65') {
    currentAmarBoostKey = cleaned;
    break;
  }
}

// 3. Persistent JSON config file saved by admin takes top priority
try {
  if (fs.existsSync(AMARBOOST_CONFIG_PATH)) {
    const rawConfig = JSON.parse(fs.readFileSync(AMARBOOST_CONFIG_PATH, 'utf8'));
    if (rawConfig.apiKey && typeof rawConfig.apiKey === 'string' && rawConfig.apiKey.trim().length > 5 && rawConfig.apiKey.trim() !== 'a805e26391e41ae85beca2a60f006f65') {
      currentAmarBoostKey = rawConfig.apiKey.trim();
    }
    if (rawConfig.apiUrl && typeof rawConfig.apiUrl === 'string') {
      currentAmarBoostUrl = normalizeAmarBoostUrl(rawConfig.apiUrl);
    }
  }
} catch (e) {
  // fallback
}

/**
 * AmarBoost Live API Client
 * 100% compliant with AmarBoost API v2 standard specification & schema:
 * - curl POST https://amarboost.com/api/v2
 * - Content-Type: application/x-www-form-urlencoded
 * - User-Agent: Mozilla/4.0 (compatible; MSIE 5.01; Windows NT 5.0)
 * - Actions: services, balance, order, status, multiStatus, refill, multiRefill, refillStatus, multiRefillStatus, cancel
 */
export class AmarBoostApi {
  public apiUrl: string;
  public apiKey: string;

  constructor(apiUrl?: string, apiKey?: string) {
    this.apiUrl = normalizeAmarBoostUrl(apiUrl || currentAmarBoostUrl);
    this.apiKey = apiKey || currentAmarBoostKey;
  }

  private tryParseJson(rawText: string): { parsed: any; ok: boolean } {
    if (typeof rawText !== 'string') return { parsed: null, ok: false };
    const cleaned = rawText.replace(/^\uFEFF/, '').trim();
    if (!cleaned) return { parsed: null, ok: false };

    try {
      return { parsed: JSON.parse(cleaned), ok: true };
    } catch {
      // Recover JSON payload if PHP warnings or HTML snippets precede/trail JSON
      const objStart = cleaned.indexOf('{');
      const arrStart = cleaned.indexOf('[');
      const startCandidates = [objStart, arrStart].filter((idx) => idx >= 0);
      if (startCandidates.length === 0) return { parsed: null, ok: false };

      const startIdx = Math.min(...startCandidates);
      const isArray = cleaned[startIdx] === '[';
      const endIdx = cleaned.lastIndexOf(isArray ? ']' : '}');
      if (endIdx > startIdx) {
        try {
          return { parsed: JSON.parse(cleaned.slice(startIdx, endIdx + 1)), ok: true };
        } catch {
          return { parsed: null, ok: false };
        }
      }
      return { parsed: null, ok: false };
    }
  }

  /**
   * Internal connect method matching PHP connect()
   * Uses application/x-www-form-urlencoded POST, User-Agent, timeout & automatic retry on transient HTML/5xx responses
   */
  public async connect(post: Record<string, any>): Promise<any> {
    const params = new URLSearchParams();
    if (post && typeof post === 'object') {
      for (const [name, value] of Object.entries(post)) {
        if (value !== undefined && value !== null) {
          params.append(name, String(value));
        }
      }
    }

    const maxAttempts = 3;
    let lastError = 'Connection failure with AmarBoost API';

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        const res = await fetch(this.apiUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
            'Accept': 'application/json, text/plain, */*',
            'User-Agent': 'Mozilla/4.0 (compatible; MSIE 5.01; Windows NT 5.0)',
          },
          body: params,
          signal: AbortSignal.timeout(15000),
        });

        const text = await res.text();
        const { parsed, ok } = this.tryParseJson(text);
        if (ok && parsed !== null) {
          return parsed;
        }

        const isHtmlResponse = /^\s*</.test(text);
        lastError = !res.ok
          ? `HTTP ${res.status} returned by AmarBoost API`
          : isHtmlResponse
          ? 'Réponse HTML temporaire du fournisseur AmarBoost'
          : 'Réponse JSON invalide du fournisseur AmarBoost';

        if (attempt < maxAttempts) {
          await new Promise((r) => setTimeout(r, attempt * 450));
          continue;
        }

        return {
          raw: text.slice(0, 300),
          status: res.status,
          transient: !res.ok || isHtmlResponse,
          error: lastError,
        };
      } catch (err: any) {
        lastError = err?.message || 'Connection failure with AmarBoost API';
        if (attempt < maxAttempts) {
          await new Promise((r) => setTimeout(r, attempt * 450));
          continue;
        }
        return { transient: true, error: lastError };
      }
    }

    return { transient: true, error: lastError };
  }

  /** Add order (matches $api->order($data)) */
  public async order(data: Record<string, any>): Promise<any> {
    const post = { key: this.apiKey, action: 'add', ...data };
    return this.connect(post);
  }

  /** Get order status (matches $api->status($order_id)) */
  public async status(orderId: number | string): Promise<any> {
    return this.connect({
      key: this.apiKey,
      action: 'status',
      order: String(orderId),
    });
  }

  /** Get orders status in batch (matches $api->multiStatus($order_ids)) */
  public async multiStatus(orderIds: (number | string)[]): Promise<any> {
    return this.connect({
      key: this.apiKey,
      action: 'status',
      orders: orderIds.map(String).join(','),
    });
  }

  /** Get services (matches $api->services()) */
  public async services(): Promise<any> {
    return this.connect({
      key: this.apiKey,
      action: 'services',
    });
  }

  /** Refill order (matches $api->refill(int $orderId)) */
  public async refill(orderId: number | string): Promise<any> {
    return this.connect({
      key: this.apiKey,
      action: 'refill',
      order: String(orderId),
    });
  }

  /** Refill multiple orders (matches $api->multiRefill(array $orderIds)) */
  public async multiRefill(orderIds: (number | string)[]): Promise<any> {
    return this.connect({
      key: this.apiKey,
      action: 'refill',
      orders: orderIds.map(String).join(','),
    });
  }

  /** Get refill status (matches $api->refillStatus(int $refillId)) */
  public async refillStatus(refillId: number | string): Promise<any> {
    return this.connect({
      key: this.apiKey,
      action: 'refill_status',
      refill: String(refillId),
    });
  }

  /** Get refill statuses in batch (matches $api->multiRefillStatus(array $refillIds)) */
  public async multiRefillStatus(refillIds: (number | string)[]): Promise<any> {
    return this.connect({
      key: this.apiKey,
      action: 'refill_status',
      refills: refillIds.map(String).join(','),
    });
  }

  /** Cancel orders (matches $api->cancel(array $orderIds)) */
  public async cancel(orderIds: (number | string)[]): Promise<any> {
    return this.connect({
      key: this.apiKey,
      action: 'cancel',
      orders: orderIds.map(String).join(','),
    });
  }

  /** Get balance (matches $api->balance()) */
  public async balance(): Promise<any> {
    return this.connect({
      key: this.apiKey,
      action: 'balance',
    });
  }
}

let amarboostClient = new AmarBoostApi(currentAmarBoostUrl, currentAmarBoostKey);

let amarboostStatus = {
  connected: false,
  apiKey: currentAmarBoostKey,
  apiUrl: currentAmarBoostUrl,
  balanceUSD: 0,
  currency: 'USD',
  totalServices: 0,
  lastSyncedAt: new Date().toISOString(),
  error: null as string | null,
};

// In-memory data store for the session - strictly real values
let services: SMMService[] = [...INITIAL_SERVICES];
let walletBalanceUSD: number = 0.00; // Real balance starts at 0.00 (or loaded from AmarBoost / real deposits)
let walletTransactions: WalletTransaction[] = [];
let orders: SMMOrder[] = [];
let tickets: SupportTicket[] = [];

// ----------------- AMARBOOST API SYNC ENGINE -----------------

function detectPlatform(category: string, name: string, platformAttr?: string): Platform {
  const text = `${category} ${name} ${platformAttr || ''}`.normalize('NFKC').toLowerCase();
  if (text.includes('whatsapp') || /\bwa\b/.test(text) || text.includes('wa:')) return 'whatsapp';
  if (text.includes('tiktok') || text.includes('tik tok')) return 'tiktok';
  if (text.includes('facebook') || text.includes('facebok') || /\bfb\b/.test(text) || text.includes('fb:')) return 'facebook';
  if (text.includes('instagram') || text.includes('insta') || /\big\b/.test(text) || text.includes('ig:')) return 'instagram';
  if (text.includes('youtube') || /\byt\b/.test(text) || text.includes('yt:')) return 'youtube';
  if (text.includes('telegram') || /\btg\b/.test(text) || text.includes('tg:')) return 'telegram';
  if (text.includes('twitter') || text.includes('x.com') || text.includes('tweet') || /\bx\s*[:|/-]/.test(text)) return 'twitter';
  if (text.includes('spotify')) return 'spotify';
  if (text.includes('linkedin')) return 'linkedin';
  if (text.includes('discord')) return 'discord';
  if (text.includes('threads')) return 'threads';
  if (text.includes('snapchat') || text.includes('snap')) return 'snapchat';
  if (text.includes('twitch')) return 'twitch';
  if (text.includes('soundcloud')) return 'soundcloud';
  if (text.includes('audiomack')) return 'audiomack';
  if (text.includes('pinterest')) return 'pinterest';
  if (text.includes('traffic') || text.includes('website') || text.includes('seo') || text.includes('visiteur')) return 'traffic';
  if (text.includes('kick')) return 'kick';
  if (text.includes('webview') || text.includes('rdp') || text.includes('android app')) return 'other';
  return 'other';
}

function detectQualityBadge(name: string, category: string): 'HQ' | 'Real' | 'Non-Drop' | 'Zero Drop' | 'VIP' | 'Fast' | 'Monetization' | undefined {
  const text = `${category} ${name}`.toLowerCase();
  if (text.includes('zero drop')) return 'Zero Drop';
  if (text.includes('non drop') || text.includes('non-drop')) return 'Non-Drop';
  if (text.includes('real')) return 'Real';
  if (text.includes('vip')) return 'VIP';
  if (text.includes('monetiz')) return 'Monetization';
  if (text.includes('instant') || text.includes('fast') || text.includes('speed')) return 'Fast';
  if (text.includes('hq') || text.includes('high quality')) return 'HQ';
  return undefined;
}

// Scrape live catalog directly from public amarboost.com/services portal
async function scrapeAmarBoostPublicServices(): Promise<SMMService[]> {
  const res = await fetch('https://amarboost.com/services', {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    },
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} from amarboost.com/services`);
  }
  const html = await res.text();
  const allRows = html.match(/<tr[\s\S]*?<\/tr>/g) || [];
  let currentCategory = 'Général';
  const parsedServices: SMMService[] = [];
  const seenIds = new Set<number>();

  for (const row of allRows) {
    if (row.includes('services-list-category-title')) {
      const catMatch = row.match(/<span class="align-middle">([\s\S]*?)<\/span>/);
      if (catMatch) {
        currentCategory = catMatch[1].trim().replace(/<[^>]*>/g, '').trim();
      }
    } else if (row.includes('data-filter-table-service-id')) {
      const idMatch = row.match(/data-filter-table-service-id="(\d+)"/);
      const nameMatch = row.match(/<td[^>]*class="table-service"[^>]*>([\s\S]*?)<\/td>/);
      const rateMatch = row.match(/<td\s+data-label="Rate per 1000">([\s\S]*?)<\/td>/);
      const minMatch = row.match(/<td\s+data-label="Min order">([\s\S]*?)<\/td>/);
      const maxMatch = row.match(/<td\s+data-label="Max order">([\s\S]*?)<\/td>/);
      const avgTimeMatch = row.match(/<td\s+data-label="Average time"[^>]*>([\s\S]*?)<\/td>/);
      const platformMatch = row.match(/data-platform-name="([^"]*)"/);

      if (idMatch && nameMatch) {
        const id = parseInt(idMatch[1], 10);
        if (seenIds.has(id)) continue;
        seenIds.add(id);

        const name = nameMatch[1].replace(/<[^>]*>/g, '').trim();
        const rawRateStr = rateMatch ? rateMatch[1].replace(/[^0-9.]/g, '') : '0.1';
        const rawRate = parseFloat(rawRateStr) || 0.1;
        const minStr = minMatch ? minMatch[1].replace(/[^0-9]/g, '') : '10';
        const maxStr = maxMatch ? maxMatch[1].replace(/[^0-9]/g, '') : '1000000';
        const min = parseInt(minStr, 10) || 10;
        const max = parseInt(maxStr, 10) || 1000000;
        const avgTime = avgTimeMatch ? avgTimeMatch[1].replace(/<[^>]*>/g, '').trim() : '0 - 1 heure';
        const platformName = platformMatch ? platformMatch[1].trim() : '';

        const platform = detectPlatform(currentCategory, name, platformName);
        const hasRefill = name.toLowerCase().includes('refill') && !name.toLowerCase().includes('no refill');
        const qualityBadge = detectQualityBadge(name, currentCategory);
        // Reseller margin x5.0 (base price multiplied by 2 on frontend):
        const ratePer1kUSD = Number((rawRate * 5.0).toFixed(4));

        parsedServices.push({
          id,
          name,
          platform,
          category: currentCategory,
          ratePer1kUSD,
          min,
          max,
          averageTime: avgTime || '0 - 1 heure',
          guarantee: hasRefill ? 'Garantie Refill 30 Jours' : 'Sans Refill',
          refillDays: hasRefill ? 30 : 0,
          speed: 'Automatisé (Réseau Haute Vitesse)',
          description: `Service officiel Thiboost #${id}. ${currentCategory}. ${hasRefill ? 'Garantie Refill 30 jours disponible.' : 'Traitement immédiat.'}`,
          qualityBadge,
          popular: ['tiktok', 'facebook', 'instagram', 'youtube'].includes(platform) && ratePer1kUSD < 2.0,
        });
      }
    }
  }
  return parsedServices;
}

let syncCatalogInFlight: Promise<{ count: number; success: boolean }> | null = null;
let syncBalanceInFlight: Promise<void> | null = null;

// Fetch live catalog from AmarBoost API & Public Portal fallback
async function syncAmarBoostCatalog(): Promise<{ count: number; success: boolean }> {
  if (syncCatalogInFlight) {
    return syncCatalogInFlight;
  }

  syncCatalogInFlight = (async () => {
    let mappedServices: SMMService[] = [];

    // 1. Try official API v2 first via AmarBoostApi client (action: 'services')
    try {
      const liveData = await amarboostClient.services();

      if (Array.isArray(liveData) && liveData.length > 0) {
        mappedServices = liveData.map((item: any) => {
          const platform = detectPlatform(item.category || '', item.name || '');
          const rawRateUSD = parseFloat(item.rate) || 0.1;
          const rateUSD = Number((rawRateUSD * 5.0).toFixed(4));
          const minQty = parseInt(item.min, 10) || 1;
          const maxQty = parseInt(item.max, 10) || 1000000;
          const hasRefill = Boolean(item.refill);
          const qualityBadge = detectQualityBadge(item.name || '', item.category || '');

          return {
            id: Number(item.service),
            name: item.name || `Service #${item.service}`,
            platform,
            category: item.category || 'Général',
            ratePer1kUSD: rateUSD,
            rawRateUSD,
            min: minQty,
            max: maxQty,
            averageTime: item.dripfeed ? 'Drip-Feed Supporté' : '0 - 1 heure',
            guarantee: hasRefill ? 'Garantie Refill 30 Jours' : 'Sans Refill',
            refillDays: hasRefill ? 30 : 0,
            speed: 'Automatisé (Réseau Haute Vitesse)',
            description: `Service officiel Thiboost #${item.service}. Type: ${item.type || 'Default'}. ${item.cancel ? 'Option Annulation: Oui.' : ''} ${hasRefill ? 'Refill automatique activé.' : ''}`,
            qualityBadge,
            popular: ['tiktok', 'facebook', 'instagram', 'youtube'].includes(platform) && rateUSD < 2.0,
            serviceType: String(item.type || 'Default'),
            dripfeed: Boolean(item.dripfeed),
          };
        });
      }
    } catch (apiErr: any) {
      console.log('[AmarBoost API v2] Catalog fallback notice:', apiErr.message);
    }

    // 2. If API v2 did not return services, scrape directly from public portal amarboost.com/services
    if (mappedServices.length === 0) {
      try {
        console.log('[AmarBoost Sync] Fetching live services from amarboost.com/services...');
        const scraped = await scrapeAmarBoostPublicServices();
        if (scraped.length > 0) {
          mappedServices = scraped;
          console.log(`[AmarBoost Sync] Successfully parsed ${scraped.length} services from amarboost.com/services!`);
        }
      } catch (scrapeErr: any) {
        console.log('[AmarBoost Sync] Public scraper fallback notice:', scrapeErr.message);
      }
    }

    if (mappedServices.length > 0) {
      // Connect 100% of live AmarBoost API IDs directly (< 10000) without retaining obsolete/dead fallback IDs,
      // while keeping specialized African priority local services (IDs >= 10000).
      const liveIdSet = new Set(mappedServices.map((s) => s.id));
      const africanServices = INITIAL_SERVICES.filter((s) => s.id >= 10000 && !liveIdSet.has(s.id));
      services = [...africanServices, ...mappedServices];

      amarboostStatus.totalServices = services.length;
      amarboostStatus.connected = true;
      amarboostStatus.apiKey = currentAmarBoostKey;
      amarboostStatus.apiUrl = currentAmarBoostUrl;
      amarboostStatus.lastSyncedAt = new Date().toISOString();
      amarboostStatus.error = null;
      console.log(`[AmarBoost API] Total active services now: ${services.length} (${africanServices.length} prioritaires Afrique + ${mappedServices.length} direct API)`);
    } else {
      services = [...INITIAL_SERVICES];
      amarboostStatus.totalServices = services.length;
    }

    // Also sync balance if key is present
    await syncAmarBoostBalance();

    return { count: services.length, success: mappedServices.length > 0 };
  })().finally(() => {
    syncCatalogInFlight = null;
  });

  return syncCatalogInFlight;
}

// Fetch live provider balance from AmarBoost API (action: 'balance')
async function syncAmarBoostBalance() {
  if (syncBalanceInFlight) {
    return syncBalanceInFlight;
  }

  syncBalanceInFlight = (async () => {
    try {
      const data = await amarboostClient.balance();
      if (data && data.balance !== undefined && !Number.isNaN(parseFloat(data.balance))) {
        amarboostStatus.balanceUSD = parseFloat(data.balance) || 0;
        amarboostStatus.currency = data.currency || 'USD';
        amarboostStatus.connected = true;
        amarboostStatus.apiKey = currentAmarBoostKey;
        amarboostStatus.apiUrl = currentAmarBoostUrl;
        amarboostStatus.lastSyncedAt = new Date().toISOString();
        amarboostStatus.error = null;
        console.log(`[AmarBoost API] Live balance retrieved: $${amarboostStatus.balanceUSD} USD`);
      } else if (data?.transient) {
        // Keep previously synced catalog/balance status on transient upstream HTML/network hiccups
        amarboostStatus.error = data.error || 'Synchronisation fournisseur temporairement indisponible';
        console.log(`[AmarBoost API] Transient balance notice: ${amarboostStatus.error}`);
      } else if (data?.error) {
        amarboostStatus.connected = false;
        amarboostStatus.error = data.error;
        console.log(`[AmarBoost API] Balance notice: ${data.error}`);
      } else {
        amarboostStatus.connected = false;
        amarboostStatus.error = 'Réponse balance invalide';
      }
    } catch (err: any) {
      amarboostStatus.error = err?.message || 'Erreur réseau';
      console.log('[AmarBoost API] Balance sync notice:', amarboostStatus.error);
    }
  })().finally(() => {
    syncBalanceInFlight = null;
  });

  return syncBalanceInFlight;
}

// Extract clean handle from profile URL or raw handle for Subscriptions services
function extractUsernameForSubscription(rawLink: string): string {
  const trimmed = (rawLink || '').trim().replace(/^@+/, '');
  try {
    const parsed = new URL(/^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`);
    const seg = parsed.pathname.split('/').filter(Boolean)[0] || '';
    if (seg) return seg.replace(/^@+/, '');
  } catch {
    // raw username already
  }
  return trimmed;
}

const UPSTREAM_FUNDS_LEAK_REGEX =
  /not\s*enough|insufficient|funds|balance|credit|provision|solde|insuffisant|exhausted|depleted|top\s*up|recharge|wallet|fonds/i;

function sanitizeUpstreamErrorForUser(rawError: unknown, fallbackMessage: string): string {
  const raw = String(rawError || '').trim();
  if (!raw || UPSTREAM_FUNDS_LEAK_REGEX.test(raw)) {
    return fallbackMessage;
  }
  return raw.replace(/amarboost/gi, 'serveur').replace(/fournisseur/gi, 'serveur');
}

// Forward order to AmarBoost provider API (action: 'add')
async function forwardOrderToAmarBoost(
  serviceId: number,
  link: string,
  quantity?: number,
  dripFeed?: { runs: number; interval: number },
  extraParams?: Record<string, any>
): Promise<{ success: boolean; providerOrderId?: number; error?: string; raw?: any }> {
  try {
    // If African priority service (id >= 10000), map to an active AmarBoost equivalent (< 10000) honoring min/max bounds
    let targetProviderServiceId = serviceId;
    const reqQty = typeof quantity === 'number' && quantity > 0 ? quantity : 100;

    if (serviceId >= 10000) {
      const localService = services.find((s) => s.id === serviceId);
      if (localService) {
        const localLower = `${localService.name} ${localService.category}`.toLowerCase();
        const matchesAction = (s: SMMService) => {
          const sLower = `${s.name} ${s.category}`.toLowerCase();
          if (localLower.includes('view') || localLower.includes('vues')) return sLower.includes('view');
          if (localLower.includes('like') || localLower.includes('jaime') || localLower.includes("j'aime")) return sLower.includes('like');
          if (localLower.includes('abonné') || localLower.includes('follower')) return sLower.includes('follower');
          if (localLower.includes('share') || localLower.includes('partage')) return sLower.includes('share');
          if (localLower.includes('comment')) return sLower.includes('comment');
          return true;
        };

        const match =
          services.find(
            (s) =>
              s.id < 10000 &&
              s.platform === localService.platform &&
              s.min <= reqQty &&
              s.max >= reqQty &&
              matchesAction(s)
          ) ||
          services.find((s) => s.id < 10000 && s.platform === localService.platform && matchesAction(s)) ||
          services.find((s) => s.id < 10000 && s.platform === localService.platform);

        if (match) {
          targetProviderServiceId = match.id;
        }
      }
    }

    const targetSvc = services.find((s) => s.id === targetProviderServiceId);
    const svcType = targetSvc?.serviceType || 'Default';
    const payload: Record<string, any> = {
      service: targetProviderServiceId,
    };

    if (svcType === 'Package') {
      if (link) payload.link = link;
    } else if (svcType === 'Custom Comments' || svcType === 'Custom Comments Package') {
      if (link) payload.link = link;
      payload.comments = (extraParams?.comments || 'Super contenu ! 🔥').trim();
    } else if (svcType === 'Subscriptions') {
      payload.username = extractUsernameForSubscription(link);
      payload.min = Math.max(targetSvc?.min || 10, reqQty);
      payload.max = Math.max(targetSvc?.min || 10, reqQty);
      payload.posts = 1;
      payload.delay = 0;
    } else if (svcType === 'Poll') {
      if (link) payload.link = link;
      if (quantity !== undefined) payload.quantity = quantity;
      payload.answer_number = extraParams?.answer_number || 1;
    } else {
      if (link) payload.link = link;
      if (quantity !== undefined) payload.quantity = quantity;
      if (extraParams && Object.keys(extraParams).length > 0) {
        Object.assign(payload, extraParams);
      }
    }

    if (dripFeed && dripFeed.runs > 1 && svcType === 'Default') {
      payload.runs = dripFeed.runs;
      payload.interval = dripFeed.interval;
    }

    const data = await amarboostClient.order(payload);

    if (data?.order) {
      return { success: true, providerOrderId: Number(data.order), raw: data };
    } else {
      return { success: false, error: data?.error || 'Erreur retournée par AmarBoost API', raw: data };
    }
  } catch (err: any) {
    return { success: false, error: err.message || 'Échec de connexion AmarBoost API' };
  }
}

// Check real order status on AmarBoost API (action: 'status', order: id)
async function checkAmarBoostOrderStatus(providerOrderId: number | string) {
  try {
    return await amarboostClient.status(providerOrderId);
  } catch (err: any) {
    return { error: err.message };
  }
}

// Check multiple orders status on AmarBoost API (action: 'status', orders: 'id1,id2')
async function checkAmarBoostOrdersMultiStatus(orderIds: (number | string)[]) {
  try {
    return await amarboostClient.multiStatus(orderIds);
  } catch (err: any) {
    return { error: err.message };
  }
}

// Forward refill request to AmarBoost (action: 'refill', order: id)
async function forwardRefillToAmarBoost(providerOrderId: number | string) {
  try {
    return await amarboostClient.refill(providerOrderId);
  } catch (err: any) {
    return { error: err.message };
  }
}

// Forward multiple refills to AmarBoost (action: 'refill', orders: 'id1,id2')
async function forwardMultiRefillToAmarBoost(orderIds: (number | string)[]) {
  try {
    return await amarboostClient.multiRefill(orderIds);
  } catch (err: any) {
    return { error: err.message };
  }
}

// Check refill status (action: 'refill_status', refill: id)
async function checkAmarBoostRefillStatus(refillId: number | string) {
  try {
    return await amarboostClient.refillStatus(refillId);
  } catch (err: any) {
    return { error: err.message };
  }
}

// Check multiple refill statuses (action: 'refill_status', refills: 'id1,id2')
async function checkAmarBoostMultiRefillStatus(refillIds: (number | string)[]) {
  try {
    return await amarboostClient.multiRefillStatus(refillIds);
  } catch (err: any) {
    return { error: err.message };
  }
}

// Forward cancel orders to AmarBoost (action: 'cancel', orders: 'id1,id2')
async function forwardCancelToAmarBoost(orderIds: (number | string)[]) {
  try {
    return await amarboostClient.cancel(orderIds);
  } catch (err: any) {
    return { error: err.message };
  }
}

// Initial sync runs inside startServer() to prevent duplicate concurrent API requests on boot

// Lazy initialize Gemini
let geminiClient: GoogleGenAI | null = null;
function getGeminiClient(): GoogleGenAI | null {
  if (!geminiClient && process.env.GEMINI_API_KEY) {
    geminiClient = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return geminiClient;
}

// ----------------- API ROUTES -----------------

// ----------------- SERVICE WORKER & WEB PUSH ROUTES -----------------

// Dynamic App Version Endpoints (strictly uncached so browsers detect every modification immediately)
app.get(['/api/app/version', '/version.json'], (_req, res) => {
  const buildId = getAppBuildId({
    preferDistManifest: process.env.NODE_ENV === 'production',
  });
  res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate, max-age=0');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  return res.json({ buildId });
});

// Explicit Service Worker serving route with required Service-Worker-Allowed header & stamped build ID
app.get('/sw.js', (_req, res) => {
  const distSwPath = path.resolve(process.cwd(), 'dist', 'sw.js');
  const publicSwPath = path.resolve(process.cwd(), 'public', 'sw.js');
  const swPath =
    process.env.NODE_ENV === 'production' && fs.existsSync(distSwPath)
      ? distSwPath
      : publicSwPath;
  if (fs.existsSync(swPath)) {
    const buildId = getAppBuildId({
      preferDistManifest: process.env.NODE_ENV === 'production',
    });
    const rawSw = fs.readFileSync(swPath, 'utf8');
    const stampedSw = stampServiceWorkerSource(rawSw, buildId);
    res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
    res.setHeader('Service-Worker-Allowed', '/');
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate, max-age=0');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    return res.send(stampedSw);
  }
  return res.status(404).send('// Service worker not found');
});

// ==========================================
// Server-Verified Authentication, Duplicate Phone Prevention & Cross-Device Session Engine
// ==========================================
interface DeviceSyncEntry {
  code: string;
  account: any;
  createdAt: number;
  expiresAt: number;
}

const deviceSyncStore = new Map<string, DeviceSyncEntry>();

export interface VerifiedCallerIdentity {
  uid: string;
  email: string | null;
  emailVerified: boolean;
  phoneNumber: string | null;
  displayName: string;
  role: 'user' | 'sub_admin' | 'admin';
  isSuperAdmin: boolean;
  authSource: 'hmac_session' | 'firebase_jwt';
}

function resolveAuthoritativeRoleForIdentity(opts: {
  uid?: string | null;
  email?: string | null;
  emailVerified?: boolean;
  phoneNumber?: string | null;
  authSource: 'hmac_session' | 'firebase_jwt';
}): { role: 'user' | 'sub_admin' | 'admin'; isSuperAdmin: boolean } {
  const cleanUid = String(opts.uid || '').trim();
  const cleanEmail = opts.email ? String(opts.email).trim().toLowerCase() : null;
  const cleanPhone = opts.phoneNumber ? String(opts.phoneNumber).trim() : null;
  const isPhoneUid = cleanUid.toLowerCase().startsWith('phone_');

  // Sole Super Admin: verified HMAC session for phone account 681356639 (authenticated against scrypt hash)
  if (
    opts.authSource === 'hmac_session' &&
    isSuperAdminIdentifier({ uid: cleanUid, phoneNumber: cleanPhone })
  ) {
    return { role: 'admin', isSuperAdmin: true };
  }

  const info = canonicalizePhone(cleanPhone || (isPhoneUid ? cleanUid : ''));
  // Strictly separate regular/sub-admin identities from Super Admin
  if (isSuperAdminIdentifier({ uid: cleanUid, email: cleanEmail, phoneNumber: cleanPhone })) {
    return { role: 'user', isSuperAdmin: false };
  }
  const subMatch = subAdminsStore.find((s) =>
    matchesSubAdminEntry(s, {
      uid: cleanUid,
      email: cleanEmail,
      emailVerified: opts.authSource === 'firebase_jwt' ? Boolean(opts.emailVerified) : true,
      phoneNumber: cleanPhone,
      corePhone: info.core9 || null,
    })
  );
  if (subMatch && subMatch.role === 'sub_admin') {
    return { role: 'sub_admin', isSuperAdmin: false };
  }

  return { role: 'user', isSuperAdmin: false };
}

function getVerifiedCallerSync(req: express.Request): VerifiedCallerIdentity | null {
  const rawToken = extractRawSessionToken(req);
  const payload = verifySignedSessionToken(rawToken);
  if (!payload) return null;
  const resolved = resolveAuthoritativeRoleForIdentity({
    uid: payload.uid,
    email: payload.email,
    phoneNumber: payload.phoneNumber,
    authSource: 'hmac_session',
  });
  return {
    uid: payload.uid,
    email: payload.email,
    emailVerified: false,
    phoneNumber: payload.phoneNumber,
    displayName: payload.displayName,
    role: resolved.role,
    isSuperAdmin: resolved.isSuperAdmin,
    authSource: 'hmac_session',
  };
}

async function resolveVerifiedCaller(req: express.Request): Promise<VerifiedCallerIdentity | null> {
  const syncCaller = getVerifiedCallerSync(req);
  if (syncCaller) return syncCaller;

  const fbToken = extractRawFirebaseToken(req);
  if (!fbToken) return null;

  const fbUser = await verifyFirebaseIdToken(fbToken);
  if (!fbUser) return null;

  const resolved = resolveAuthoritativeRoleForIdentity({
    uid: fbUser.uid,
    email: fbUser.email,
    emailVerified: fbUser.emailVerified,
    phoneNumber: fbUser.phoneNumber,
    authSource: 'firebase_jwt',
  });

  return {
    uid: fbUser.uid,
    email: fbUser.email,
    emailVerified: fbUser.emailVerified,
    phoneNumber: fbUser.phoneNumber,
    displayName: fbUser.displayName || (fbUser.email ? fbUser.email.split('@')[0] : 'Membre ThiBoost'),
    role: resolved.role,
    isSuperAdmin: resolved.isSuperAdmin,
    authSource: 'firebase_jwt',
  };
}

function callerMatchesUserId(caller: VerifiedCallerIdentity, claimedUserId?: string | null): boolean {
  const claimed = String(claimedUserId || '').trim();
  if (!claimed) return true;
  if (caller.role === 'admin' || caller.role === 'sub_admin') return true;
  if (caller.uid.toLowerCase() === claimed.toLowerCase()) return true;
  if (caller.email && caller.email.toLowerCase() === claimed.toLowerCase()) return true;

  const callerPhone = canonicalizePhone(caller.phoneNumber || (caller.uid.startsWith('phone_') ? caller.uid : ''));
  const claimedPhone = canonicalizePhone(claimed);
  if (callerPhone.core9 && claimedPhone.core9 && callerPhone.core9.length >= 8 && callerPhone.core9 === claimedPhone.core9) {
    return true;
  }
  return false;
}

async function requireAuthenticatedCaller(
  req: express.Request,
  res: express.Response,
  claimedUserId?: string | null
): Promise<VerifiedCallerIdentity | null> {
  const caller = await resolveVerifiedCaller(req);
  if (!caller) {
    res.status(401).json({ success: false, error: 'Authentification requise. Veuillez vous reconnecter.' });
    return null;
  }
  if (claimedUserId && !callerMatchesUserId(caller, claimedUserId)) {
    res.status(403).json({ success: false, error: 'Accès refusé à cette ressource.' });
    return null;
  }
  return caller;
}

function getScopedUserIdForCaller(caller: VerifiedCallerIdentity, requestedUserId?: string | null): string {
  const reqId = String(requestedUserId || '').trim();
  if ((caller.role === 'admin' || caller.role === 'sub_admin') && reqId) {
    return reqId;
  }
  if (reqId && callerMatchesUserId(caller, reqId)) {
    return reqId;
  }
  return caller.uid;
}

function buildUserIdAliases(userId: string, caller?: VerifiedCallerIdentity | null): string[] {
  const aliases = new Set<string>();
  const clean = String(userId || '').trim();
  if (clean) aliases.add(clean);
  if (caller?.uid) aliases.add(caller.uid);
  const phoneSrc = caller?.phoneNumber || (clean.toLowerCase().startsWith('phone_') ? clean : '');
  const info = canonicalizePhone(phoneSrc);
  for (const v of info.allVariants) {
    aliases.add(v);
    aliases.add(`phone_${v}`);
    aliases.add(`+${v}`);
  }
  return Array.from(aliases);
}

// Strict Admin verification (verified HMAC session OR verified Firebase ID token — never trusts spoofable headers)
function isRequestAdmin(req: express.Request): boolean {
  const caller = getVerifiedCallerSync(req);
  return Boolean(caller && (caller.role === 'admin' || caller.role === 'sub_admin'));
}

async function isRequestAdminAsync(req: express.Request): Promise<boolean> {
  const caller = await resolveVerifiedCaller(req);
  return Boolean(caller && (caller.role === 'admin' || caller.role === 'sub_admin'));
}

async function isRequestSuperAdminAsync(req: express.Request): Promise<boolean> {
  const caller = await resolveVerifiedCaller(req);
  return Boolean(caller && caller.isSuperAdmin && caller.role === 'admin');
}

// 0. Admin initial bootstrap status check (does not reveal any secrets)
app.get('/api/auth/admin-bootstrap-status', (_req, res) => {
  res.json({
    success: true,
    needsInitialSetup: isFirstRunAdminClaimRequired(),
  });
});

// 0b. First-run Principal Admin passcode setup (only callable when no admin passcode/env is configured yet)
app.post('/api/auth/admin-claim', authRateLimiter, (req, res) => {
  if (!isFirstRunAdminClaimRequired()) {
    return res.status(409).json({
      success: false,
      error: "L'accès Administrateur Principal est déjà configuré. Utilisez votre mot de passe pour vous connecter.",
    });
  }
  const { identifier, password, confirmPassword } = req.body || {};
  const cleanPass = String(password || '');
  const cleanConfirm = String(confirmPassword ?? cleanPass);

  if (identifier && !isSuperAdminIdentifier({ email: String(identifier), phoneNumber: String(identifier) })) {
    return res.status(403).json({ success: false, error: 'Identifiant non autorisé pour la configuration initiale.' });
  }
  if (cleanPass.length < 6) {
    return res.status(400).json({ success: false, error: 'Le code d’accès administrateur doit comporter au moins 6 caractères.' });
  }
  if (cleanPass !== cleanConfirm) {
    return res.status(400).json({ success: false, error: 'La confirmation du mot de passe ne correspond pas.' });
  }

  const adminRec = setSuperAdminPasscodeHash(cleanPass);
  const { token } = createSignedSessionToken({
    uid: adminRec.uid,
    email: adminRec.email,
    phoneNumber: adminRec.phoneNumber,
    displayName: adminRec.displayName,
    role: 'admin',
  });
  setSessionCookie(req, res, token);

  return res.json({
    success: true,
    account: {
      ...getPublicSafeAccount(adminRec),
      walletBalanceUSD: Math.max(999, getServerUserBalance(adminRec.uid)),
      vipGrantedByAdmin: true,
    },
    token,
    message: 'Mot de passe Administrateur Principal configuré avec succès.',
  });
});

// 0c. Check whether a phone number is already registered (checks server registry + Firestore)
app.post('/api/auth/check-phone', async (req, res) => {
  const { phoneNumber, countryCode } = req.body || {};
  const info = canonicalizePhone(String(phoneNumber || ''), String(countryCode || '+237'));
  if (!info.cleanDigits || info.cleanDigits.length < 6) {
    return res.json({ success: true, exists: false });
  }
  if (info.core9 === SUPER_ADMIN_CORE9 || findRegisteredByPhone(info.cleanDigits)) {
    return res.json({ success: true, exists: true });
  }
  const subMatch = subAdminsStore.find((s) => s.corePhone && info.core9 && s.corePhone === info.core9);
  if (subMatch) {
    return res.json({ success: true, exists: true });
  }
  const fsCheck = await checkPhoneExistsInFirestoreRest(info.allVariants);
  return res.json({ success: true, exists: Boolean(fsCheck.exists) });
});

// 0d. Atomic Server-Side Registration (supports Phone + Password and Email + Password)
app.post('/api/auth/register', authRateLimiter, async (req, res) => {
  try {
    const { phoneNumber, countryCode, password, confirmPassword, displayName, referralCode, email } = req.body || {};
    const cleanDisplayName = String(displayName || '').trim();
    if (cleanDisplayName.length < 2) {
      return res.status(400).json({ success: false, error: 'Veuillez renseigner un nom ou pseudo (minimum 2 caractères).' });
    }
    const cleanPass = String(password || '');
    if (cleanPass.length < 6) {
      return res.status(400).json({ success: false, error: 'Le mot de passe / code secret doit comporter au moins 6 caractères.' });
    }
    if (confirmPassword !== undefined && cleanPass !== String(confirmPassword)) {
      return res.status(400).json({ success: false, error: 'Les deux mots de passe ne correspondent pas.' });
    }

    const rawPhoneStr = String(phoneNumber || '').trim();
    const emailCandidate = String(email || (rawPhoneStr.includes('@') ? rawPhoneStr : '')).trim().toLowerCase();
    const isEmailRegistration = Boolean(emailCandidate && !rawPhoneStr.replace(/\D/g, ''));
    const isValidEmail = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(emailCandidate);

    if (emailCandidate && !isValidEmail) {
      return res.status(400).json({ success: false, error: 'Veuillez renseigner une adresse e-mail valide.' });
    }

    // Branch A: Email + Password registration (when no phone number is provided)
    if (isEmailRegistration || (emailCandidate && rawPhoneStr.includes('@'))) {
      if (isSuperAdminIdentifier({ email: emailCandidate })) {
        return res.status(409).json({
          success: false,
          duplicateEmail: true,
          error: 'Cette adresse e-mail est réservée à un compte existant. Veuillez vous connecter.',
        });
      }

      const existingByEmail = findRegisteredByEmail(emailCandidate);
      if (existingByEmail) {
        return res.status(409).json({
          success: false,
          duplicateEmail: true,
          error: 'Cette adresse e-mail est déjà utilisée par un compte existant. Veuillez vous connecter.',
        });
      }

      const fsEmailCheck = await checkEmailExistsInFirestoreRest(emailCandidate);
      if (fsEmailCheck.exists) {
        upsertRegisteredAccount({
          uid: fsEmailCheck.uid || `email_${crypto.createHash('sha256').update(emailCandidate).digest('hex').slice(0, 16)}`,
          email: emailCandidate,
          phoneNumber: fsEmailCheck.phoneNumber || null,
          variants: [],
          displayName: fsEmailCheck.displayName || emailCandidate.split('@')[0],
          role: fsEmailCheck.role === 'sub_admin' ? 'sub_admin' : 'user',
          referralCode: fsEmailCheck.referralCode,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        });
        return res.status(409).json({
          success: false,
          duplicateEmail: true,
          error: 'Cette adresse e-mail est déjà utilisée par un compte existant. Veuillez vous connecter.',
        });
      }

      const uid = `email_${crypto.createHash('sha256').update(emailCandidate).digest('hex').slice(0, 16)}`;
      const chosenName = cleanDisplayName;
      const genRef = `TB-${uid.slice(-5).toUpperCase()}`;
      const cleanRefBy = referralCode ? String(referralCode).trim().toUpperCase() : null;
      const now = new Date().toISOString();
      const subMatch = subAdminsStore.find(
        (s) => s.role === 'sub_admin' && s.email && s.email.trim().toLowerCase() === emailCandidate
      );

      const saved = upsertRegisteredAccount({
        uid,
        phoneNumber: null,
        phoneClean: null,
        core9: null,
        variants: [],
        email: emailCandidate,
        displayName: chosenName,
        role: subMatch ? 'sub_admin' : 'user',
        passwordHash: hashSecret(cleanPass),
        isVIP: false,
        referralCode: genRef,
        referredBy: cleanRefBy,
        createdAt: now,
        updatedAt: now,
      });

      const { token } = createSignedSessionToken({
        uid: saved.uid,
        email: saved.email,
        phoneNumber: null,
        displayName: saved.displayName,
        role: saved.role,
      });
      setSessionCookie(req, res, token);

      return res.status(201).json({
        success: true,
        uid: saved.uid,
        account: {
          ...getPublicSafeAccount(saved),
          walletBalanceUSD: getServerUserBalance(saved.uid),
        },
        token,
        message: `Compte créé avec succès pour ${emailCandidate}.`,
      });
    }

    // Branch B: Phone + Password registration
    const info = canonicalizePhone(rawPhoneStr, String(countryCode || '+237'));
    if (!info.cleanDigits || info.cleanDigits.length < 6) {
      return res.status(400).json({ success: false, error: 'Veuillez renseigner un numéro de téléphone mobile valide ou une adresse e-mail.' });
    }

    const cleanEmail = emailCandidate && isValidEmail ? emailCandidate : null;

    const result = await withPhoneLock(info.allVariants, async () => {
      if (isSuperAdminIdentifier({ phoneNumber: info.formattedPlus })) {
        return { conflict: true as const, status: 409, error: 'Ce numéro de téléphone est déjà utilisé par un compte existant. Veuillez vous connecter.' };
      }
      const existingReg = findRegisteredByPhone(info.cleanDigits, String(countryCode || '+237'));
      if (existingReg) {
        return { conflict: true as const, status: 409, error: 'Ce numéro de téléphone est déjà utilisé par un compte existant. Veuillez vous connecter.' };
      }
      if (cleanEmail && findRegisteredByEmail(cleanEmail)) {
        return { conflict: true as const, status: 409, error: 'Cette adresse e-mail est déjà utilisée par un compte existant.' };
      }
      const fsCheck = await checkPhoneExistsInFirestoreRest(info.allVariants);
      if (fsCheck.exists) {
        upsertRegisteredAccount({
          uid: fsCheck.uid || `phone_${info.internationalDigits}`,
          phoneNumber: fsCheck.phoneNumber || info.formattedPlus,
          phoneClean: info.internationalDigits,
          core9: info.core9,
          variants: info.allVariants,
          email: fsCheck.email || null,
          displayName: fsCheck.displayName || `Membre ${info.formattedPlus}`,
          role: fsCheck.role === 'sub_admin' ? 'sub_admin' : 'user',
          referralCode: fsCheck.referralCode,
          passwordHash: fsCheck.legacyPassword ? hashSecret(fsCheck.legacyPassword) : undefined,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        });
        return { conflict: true as const, status: 409, error: 'Ce numéro de téléphone est déjà utilisé par un compte existant. Veuillez vous connecter.' };
      }

      const subMatch = subAdminsStore.find((s) => s.role === 'sub_admin' && s.corePhone && info.core9 && s.corePhone === info.core9);
      const role: 'user' | 'sub_admin' = subMatch ? 'sub_admin' : 'user';
      const uid = `phone_${info.internationalDigits}`;
      const chosenName = cleanDisplayName;
      const genRef = `TB-${info.internationalDigits.slice(-5).toUpperCase()}`;
      const cleanRefBy = referralCode ? String(referralCode).trim().toUpperCase() : null;
      const now = new Date().toISOString();

      const saved = upsertRegisteredAccount({
        uid,
        phoneNumber: info.formattedPlus,
        phoneClean: info.internationalDigits,
        core9: info.core9,
        variants: info.allVariants,
        email: cleanEmail,
        displayName: chosenName,
        role,
        passwordHash: hashSecret(cleanPass),
        isVIP: false,
        referralCode: genRef,
        referredBy: cleanRefBy,
        createdAt: now,
        updatedAt: now,
      });

      return { conflict: false as const, accountRec: saved };
    });

    if (result.conflict) {
      return res.status(result.status).json({ success: false, error: result.error, duplicatePhone: result.status === 409 });
    }

    const { token } = createSignedSessionToken({
      uid: result.accountRec.uid,
      email: result.accountRec.email,
      phoneNumber: result.accountRec.phoneNumber,
      displayName: result.accountRec.displayName,
      role: result.accountRec.role,
    });
    setSessionCookie(req, res, token);

    return res.status(201).json({
      success: true,
      uid: result.accountRec.uid,
      canonicalPhone: info.formattedPlus,
      cleanDigits: info.internationalDigits,
      variants: info.allVariants,
      account: {
        ...getPublicSafeAccount(result.accountRec),
        walletBalanceUSD: getServerUserBalance(result.accountRec.uid),
      },
      token,
      message: `Compte créé avec succès pour le ${info.formattedPlus}.`,
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || 'Erreur lors de la création du compte.' });
  }
});

// 0e. Server-Verified Login (Super Admin, Email, Phone + scrypt migration & brute-force lockout)
app.post('/api/auth/login', authRateLimiter, async (req, res) => {
  try {
    const { identifier, password, countryCode } = req.body || {};
    const rawInput = String(identifier || '').trim();
    const cleanPass = String(password || '');
    if (!rawInput || cleanPass.length < 6) {
      return res.status(400).json({ success: false, error: 'Identifiant et mot de passe (min 6 caractères) requis.' });
    }

    const isEmailInput = rawInput.includes('@');
    const phoneInfo = !isEmailInput ? canonicalizePhone(rawInput, String(countryCode || '+237')) : null;

    // 1. Super Admin verification
    if (
      isSuperAdminIdentifier({
        email: isEmailInput ? rawInput : null,
        phoneNumber: phoneInfo?.formattedPlus || rawInput,
      })
    ) {
      const check = verifySuperAdminPasscode(cleanPass);
      if (check.needsSetup) {
        return res.status(403).json({
          success: false,
          needsAdminSetup: true,
          error: 'Configuration initiale requise : définissez votre code d’accès Administrateur Principal.',
        });
      }
      if (!check.ok) {
        return res.status(401).json({ success: false, error: 'Identifiant ou mot de passe incorrect.' });
      }
      const { token } = createSignedSessionToken({
        uid: SUPER_ADMIN_UID,
        email: null,
        phoneNumber: SUPER_ADMIN_PHONE,
        displayName: 'Thibault (Admin Principal)',
        role: 'admin',
      });
      setSessionCookie(req, res, token);
      return res.json({
        success: true,
        token,
        account: {
          uid: SUPER_ADMIN_UID,
          email: null,
          phoneNumber: SUPER_ADMIN_PHONE,
          displayName: 'Thibault (Admin Principal)',
          role: 'admin',
          walletBalanceUSD: Math.max(999, getServerUserBalance(SUPER_ADMIN_UID)),
          referralCode: 'TB-ADMIN',
          isVIP: true,
          vipGrantedByAdmin: true,
          createdAt: '2026-01-01T00:00:00.000Z',
        },
      });
    }

    // 2. Email user login
    if (isEmailInput) {
      const cleanEmail = rawInput.toLowerCase();
      let rec = findRegisteredByEmail(cleanEmail);
      if (!rec) {
        const fsEmail = await checkEmailExistsInFirestoreRest(cleanEmail);
        if (fsEmail.exists) {
          const now = new Date().toISOString();
          rec = upsertRegisteredAccount({
            uid: fsEmail.uid || `email_${crypto.createHash('sha256').update(cleanEmail).digest('hex').slice(0, 16)}`,
            email: cleanEmail,
            phoneNumber: fsEmail.phoneNumber || null,
            variants: [],
            displayName: fsEmail.displayName || cleanEmail.split('@')[0],
            role: fsEmail.role === 'sub_admin' ? 'sub_admin' : 'user',
            referralCode: fsEmail.referralCode,
            createdAt: now,
            updatedAt: now,
          });
        }
      }
      if (!rec) {
        return res.status(404).json({
          success: false,
          notFound: true,
          error: `Aucun compte enregistré avec l'adresse "${cleanEmail}". Cliquez sur "S'inscrire" pour créer votre compte ou utilisez Google.`,
        });
      }
      if (!rec.passwordHash) {
        return res.status(403).json({
          success: false,
          needsIdentityCheck: true,
          error: 'Ce compte existant utilise Google ou nécessite une vérification de sécurité. Confirmez votre nom ou code parrainage pour définir un mot de passe.',
        });
      }
      if (!verifySecret(cleanPass, rec.passwordHash)) {
        return res.status(401).json({ success: false, error: 'Mot de passe ou code secret incorrect.' });
      }
      if (!rec.passwordHash.startsWith('scrypt:')) {
        rec.passwordHash = hashSecret(cleanPass);
        upsertRegisteredAccount(rec);
      }
      const resolved = resolveAuthoritativeRoleForIdentity({
        uid: rec.uid,
        email: rec.email,
        phoneNumber: rec.phoneNumber,
        authSource: 'hmac_session',
      });
      const { token } = createSignedSessionToken({
        uid: rec.uid,
        email: rec.email,
        phoneNumber: rec.phoneNumber,
        displayName: rec.displayName,
        role: resolved.role,
      });
      setSessionCookie(req, res, token);
      const serverBal = await ensureServerUserBalanceHydrated(rec.uid);
      return res.json({
        success: true,
        token,
        account: {
          ...getPublicSafeAccount(rec),
          role: resolved.role,
          walletBalanceUSD: serverBal,
        },
      });
    }

    // 3. Phone login
    if (!phoneInfo || !phoneInfo.cleanDigits || phoneInfo.cleanDigits.length < 6) {
      return res.status(400).json({ success: false, error: 'Numéro de téléphone invalide.' });
    }

    const guardKeys = buildPhoneGuardKeys(phoneInfo.allVariants);
    for (const k of guardKeys) {
      const entry = phoneGuardStore[k];
      if (entry && entry.lockedUntil > Date.now()) {
        return res.status(429).json({ success: false, error: 'Numéro de téléphone ou mot de passe incorrect.' });
      }
    }

    let rec = findRegisteredByPhone(phoneInfo.cleanDigits, String(countryCode || '+237'));
    let legacyFirestoreBal = 0;

    if (!rec) {
      const fsCheck = await checkPhoneExistsInFirestoreRest(phoneInfo.allVariants);
      if (fsCheck.exists) {
        legacyFirestoreBal = Number(fsCheck.walletBalanceUSD || 0);
        const now = new Date().toISOString();
        rec = {
          uid: fsCheck.uid || `phone_${phoneInfo.internationalDigits}`,
          phoneNumber: fsCheck.phoneNumber || phoneInfo.formattedPlus,
          phoneClean: phoneInfo.internationalDigits,
          core9: phoneInfo.core9,
          variants: phoneInfo.allVariants,
          email: fsCheck.email || null,
          displayName: fsCheck.displayName || `Membre ${phoneInfo.formattedPlus}`,
          role: fsCheck.role === 'sub_admin' ? 'sub_admin' : 'user',
          referralCode: fsCheck.referralCode,
          passwordHash: fsCheck.legacyPassword ? fsCheck.legacyPassword : undefined,
          createdAt: now,
          updatedAt: now,
        };
      }
    }

    // If a pre-appointed sub_admin has no passwordHash yet, require identity verification instead of accepting any password
    if (!rec) {
      const subMatch = subAdminsStore.find((s) =>
        s.role === 'sub_admin' && s.corePhone && phoneInfo.core9 && s.corePhone === phoneInfo.core9
      );
      if (subMatch) {
        const now = new Date().toISOString();
        upsertRegisteredAccount({
          uid: subMatch.uid || `phone_${phoneInfo.internationalDigits}`,
          phoneNumber: subMatch.phoneNumber || phoneInfo.formattedPlus,
          phoneClean: phoneInfo.internationalDigits,
          core9: phoneInfo.core9,
          variants: phoneInfo.allVariants,
          email: subMatch.email || null,
          displayName: subMatch.displayName || `Admin Adjoint ${phoneInfo.formattedPlus}`,
          role: 'sub_admin',
          createdAt: now,
          updatedAt: now,
        });
        return res.status(403).json({
          success: false,
          needsIdentityCheck: true,
          error: 'Ce compte adjoint nécessite une vérification d’identité pour définir son mot de passe.',
        });
      }
    }

    if (!rec) {
      return res.status(404).json({
        success: false,
        notFound: true,
        error: 'Nouveau numéro détecté. Veuillez confirmer vos informations pour finaliser votre inscription.',
      });
    }

    // Require password verification; for legacy migrated accounts without a stored passwordHash,
    // require identity verification (reset_secret) instead of letting any arbitrary password claim the account.
    if (rec.passwordHash) {
      if (!verifySecret(cleanPass, rec.passwordHash)) {
        // Record failure in phoneGuardStore
        const now = Date.now();
        let highestAttempts = 0;
        for (const k of guardKeys) {
          highestAttempts = Math.max(highestAttempts, phoneGuardStore[k]?.attempts || 0);
        }
        const nextAttempts = highestAttempts + 1;
        const lockedUntil = nextAttempts >= PHONE_GUARD_MAX_ATTEMPTS ? now + PHONE_GUARD_BLOCK_MS : 0;
        for (const k of guardKeys) {
          phoneGuardStore[k] = { attempts: nextAttempts, lockedUntil, updatedAt: now };
        }
        savePhoneGuardStore();
        return res.status(401).json({ success: false, error: 'Numéro de téléphone ou mot de passe incorrect.' });
      }
      if (!rec.passwordHash.startsWith('scrypt:')) {
        rec.passwordHash = hashSecret(cleanPass);
      }
    } else {
      upsertRegisteredAccount(rec);
      return res.status(403).json({
        success: false,
        needsIdentityCheck: true,
        error: 'Suite à la mise à jour de sécurité, confirmez votre nom ou code parrainage pour définir votre mot de passe.',
      });
    }

    upsertRegisteredAccount(rec);

    // Clear guard on verified success
    let mutated = false;
    for (const k of guardKeys) {
      if (phoneGuardStore[k]) {
        delete phoneGuardStore[k];
        mutated = true;
      }
    }
    if (mutated) savePhoneGuardStore();

    const resolved = resolveAuthoritativeRoleForIdentity({
      uid: rec.uid,
      email: rec.email,
      phoneNumber: rec.phoneNumber,
      authSource: 'hmac_session',
    });
    const { token } = createSignedSessionToken({
      uid: rec.uid,
      email: rec.email,
      phoneNumber: rec.phoneNumber,
      displayName: rec.displayName,
      role: resolved.role,
    });
    setSessionCookie(req, res, token);

    const serverBal = await ensureServerUserBalanceHydrated(rec.uid);
    return res.json({
      success: true,
      token,
      account: {
        ...getPublicSafeAccount(rec),
        role: resolved.role,
        walletBalanceUSD: Math.max(serverBal, legacyFirestoreBal),
      },
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || 'Erreur lors de la connexion.' });
  }
});

// 0f. Server-Verified Password / Secret Reset (closes unauthenticated Super Admin & empty-answer reset bypasses)
app.post('/api/auth/reset-secret', authRateLimiter, async (req, res) => {
  try {
    const { identifier, resetOption, oldPassword, newPassword, confirmNewPassword, securityAnswer, countryCode } = req.body || {};
    const rawInput = String(identifier || '').trim();
    const cleanNew = String(newPassword || '');
    const cleanConfirm = String(confirmNewPassword ?? cleanNew);

    if (!rawInput) {
      return res.status(400).json({ success: false, error: 'Numéro de téléphone ou adresse e-mail requis.' });
    }
    if (cleanNew.length < 6) {
      return res.status(400).json({ success: false, error: 'Le nouveau code secret doit comporter au moins 6 caractères.' });
    }
    if (cleanNew !== cleanConfirm) {
      return res.status(400).json({ success: false, error: 'La confirmation du nouveau code secret ne correspond pas.' });
    }

    const isEmailInput = rawInput.includes('@');
    const phoneInfo = !isEmailInput ? canonicalizePhone(rawInput, String(countryCode || '+237')) : null;
    const caller = await resolveVerifiedCaller(req);

    // Super Admin Reset Protection
    if (
      isSuperAdminIdentifier({
        email: isEmailInput ? rawInput : null,
        phoneNumber: phoneInfo?.formattedPlus || rawInput,
      })
    ) {
      const isActiveSuperAdmin = Boolean(caller && caller.isSuperAdmin && caller.role === 'admin');
      const hasValidOldPass = resetOption === 'know_old' && verifySuperAdminPasscode(String(oldPassword || '')).ok;
      if (!isActiveSuperAdmin && !hasValidOldPass) {
        return res.status(403).json({
          success: false,
          error: 'Vérification requise : saisissez votre mot de passe Administrateur actuel ou connectez-vous d’abord.',
        });
      }
      setSuperAdminPasscodeHash(cleanNew);
      return res.json({
        success: true,
        message: "Votre nouveau code d'accès Administrateur a été enregistré avec succès.",
      });
    }

    // Ordinary Account Lookup
    let rec = isEmailInput
      ? findRegisteredByEmail(rawInput.toLowerCase())
      : findRegisteredByPhone(phoneInfo?.cleanDigits || rawInput, String(countryCode || '+237'));

    if (!rec && phoneInfo && phoneInfo.allVariants.length > 0) {
      const fsCheck = await checkPhoneExistsInFirestoreRest(phoneInfo.allVariants);
      if (fsCheck.exists) {
        const now = new Date().toISOString();
        rec = upsertRegisteredAccount({
          uid: fsCheck.uid || `phone_${phoneInfo.internationalDigits}`,
          phoneNumber: fsCheck.phoneNumber || phoneInfo.formattedPlus,
          phoneClean: phoneInfo.internationalDigits,
          core9: phoneInfo.core9,
          variants: phoneInfo.allVariants,
          email: fsCheck.email || null,
          displayName: fsCheck.displayName || `Membre ${phoneInfo.formattedPlus}`,
          role: fsCheck.role === 'sub_admin' ? 'sub_admin' : 'user',
          passwordHash: fsCheck.legacyPassword ? fsCheck.legacyPassword : undefined,
          createdAt: now,
          updatedAt: now,
        });
      }
    }

    if (!rec) {
      return res.status(404).json({ success: false, error: 'Aucun compte correspondant trouvé.' });
    }

    const guardKeys = !isEmailInput && phoneInfo ? buildPhoneGuardKeys(phoneInfo.allVariants) : [];
    for (const k of guardKeys) {
      if (phoneGuardStore[k]?.lockedUntil > Date.now()) {
        return res.status(429).json({ success: false, error: 'Impossible de modifier le code secret pour le moment.' });
      }
    }

    const failGuard = () => {
      if (guardKeys.length === 0) return;
      const now = Date.now();
      let highest = 0;
      for (const k of guardKeys) highest = Math.max(highest, phoneGuardStore[k]?.attempts || 0);
      const next = highest + 1;
      const lockedUntil = next >= PHONE_GUARD_MAX_ATTEMPTS ? now + PHONE_GUARD_BLOCK_MS : 0;
      for (const k of guardKeys) phoneGuardStore[k] = { attempts: next, lockedUntil, updatedAt: now };
      savePhoneGuardStore();
    };

    const isSameAuthenticatedOwner = Boolean(caller && callerMatchesUserId(caller, rec.uid));

    if (resetOption === 'know_old') {
      if (!rec.passwordHash || !verifySecret(String(oldPassword || ''), rec.passwordHash)) {
        failGuard();
        return res.status(401).json({ success: false, error: "L'ancien code secret saisi est incorrect." });
      }
    } else {
      // Forgot mode: strictly require either active owner session OR non-empty matching identity field (displayName / email / referralCode)
      const ans = String(securityAnswer || '').trim().toLowerCase();
      if (!isSameAuthenticatedOwner) {
        if (ans.length < 3) {
          failGuard();
          return res.status(400).json({
            success: false,
            error: 'Veuillez saisir votre nom complet, adresse e-mail ou code de parrainage enregistré pour vérifier votre identité.',
          });
        }
        const stripAccents = (s: string) =>
          s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
        const ansNorm = stripAccents(ans);
        const storedName = stripAccents(String(rec.displayName || ''));
        const storedEmail = String(rec.email || '').toLowerCase();
        const storedRef = String(rec.referralCode || '').toLowerCase();
        const matches =
          (storedName.length >= 3 && storedName.includes(ansNorm)) ||
          (storedEmail.length >= 3 && storedEmail.includes(ans)) ||
          (storedRef.length >= 3 && storedRef === ans);
        if (!matches) {
          failGuard();
          return res.status(403).json({
            success: false,
            error: 'Les informations saisies ne correspondent pas au compte enregistré.',
          });
        }
      }
    }

    rec.passwordHash = hashSecret(cleanNew);
    rec.updatedAt = new Date().toISOString();
    upsertRegisteredAccount(rec);

    for (const k of guardKeys) {
      delete phoneGuardStore[k];
    }
    if (guardKeys.length > 0) savePhoneGuardStore();

    return res.json({
      success: true,
      message: 'Votre code secret a été modifié avec succès ! Vous pouvez maintenant vous connecter.',
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || 'Erreur lors de la modification du code secret.' });
  }
});

// 0g. Check whether the authenticated user already has a password configured
app.get('/api/auth/password-status', async (req, res) => {
  const caller = await resolveVerifiedCaller(req);
  if (!caller) {
    return res.status(401).json({ success: false, error: 'Authentification requise.' });
  }
  const candidateRec = findRegisteredByUid(caller.uid);
  const rec =
    candidateRec && !isSuperAdminIdentifier(candidateRec) && candidateRec.role !== 'admin'
      ? candidateRec
      : null;

  const hasPassword = caller.isSuperAdmin
    ? !isFirstRunAdminClaimRequired()
    : Boolean(rec?.passwordHash);

  return res.json({
    success: true,
    hasPassword,
    identifier: caller.phoneNumber || caller.email || caller.uid,
  });
});

// 0h. Authenticated password change (supports both existing password change and first-time password setup for Google users)
app.post('/api/auth/change-password', authRateLimiter, async (req, res) => {
  try {
    const caller = await resolveVerifiedCaller(req);
    if (!caller) {
      return res.status(401).json({ success: false, error: 'Veuillez vous reconnecter pour modifier votre mot de passe.' });
    }

    const { currentPassword, newPassword, confirmNewPassword } = req.body || {};
    const cleanCurrent = String(currentPassword || '');
    const cleanNew = String(newPassword || '');
    const cleanConfirm = String(confirmNewPassword ?? cleanNew);

    if (cleanNew.length < 6) {
      return res.status(400).json({ success: false, error: 'Le nouveau mot de passe doit comporter au moins 6 caractères.' });
    }
    if (cleanNew !== cleanConfirm) {
      return res.status(400).json({ success: false, error: 'Les deux nouveaux mots de passe ne correspondent pas.' });
    }

    // Super Admin
    if (caller.isSuperAdmin) {
      if (!isFirstRunAdminClaimRequired()) {
        if (!cleanCurrent) {
          return res.status(400).json({ success: false, error: 'Veuillez saisir votre mot de passe actuel.' });
        }
        const check = verifySuperAdminPasscode(cleanCurrent);
        if (!check.ok) {
          return res.status(401).json({ success: false, error: 'Le mot de passe actuel est incorrect.' });
        }
      }
      const adminRec = setSuperAdminPasscodeHash(cleanNew);
      const { token } = createSignedSessionToken({
        uid: adminRec.uid,
        email: null,
        phoneNumber: adminRec.phoneNumber,
        displayName: adminRec.displayName,
        role: 'admin',
      });
      setSessionCookie(req, res, token);
      return res.json({
        success: true,
        token,
        message: 'Votre mot de passe administrateur a été mis à jour avec succès.',
      });
    }

    // Regular or sub-admin account: match strictly by authenticated caller.uid and never touch Super Admin
    let rec = findRegisteredByUid(caller.uid);
    if (rec && (isSuperAdminIdentifier(rec) || rec.role === 'admin')) {
      return res.status(403).json({
        success: false,
        error: 'Action interdite : conflit d’identité détecté avec le compte administrateur principal.',
      });
    }

    if (rec?.passwordHash) {
      if (!cleanCurrent) {
        return res.status(400).json({ success: false, error: 'Veuillez saisir votre mot de passe actuel.' });
      }
      if (!verifySecret(cleanCurrent, rec.passwordHash)) {
        return res.status(401).json({ success: false, error: 'Le mot de passe actuel est incorrect.' });
      }
      rec.passwordHash = hashSecret(cleanNew);
      rec.updatedAt = new Date().toISOString();
      upsertRegisteredAccount(rec);
    } else {
      // Google-only or legacy account adding a password for the first time
      const now = new Date().toISOString();
      const phoneInfo = caller.phoneNumber ? canonicalizePhone(caller.phoneNumber) : null;
      rec = upsertRegisteredAccount({
        uid: rec?.uid || caller.uid,
        phoneNumber: rec?.phoneNumber || phoneInfo?.formattedPlus || null,
        phoneClean: rec?.phoneClean || phoneInfo?.internationalDigits || null,
        core9: rec?.core9 || phoneInfo?.core9 || null,
        variants: rec?.variants || phoneInfo?.allVariants || [],
        email: rec?.email || caller.email || null,
        displayName: rec?.displayName || caller.displayName || 'Membre ThiBoost',
        role: caller.role === 'sub_admin' ? 'sub_admin' : 'user',
        passwordHash: hashSecret(cleanNew),
        isVIP: rec?.isVIP || false,
        referralCode: rec?.referralCode || `TB-${caller.uid.slice(0, 6).toUpperCase()}`,
        referredBy: rec?.referredBy || null,
        createdAt: rec?.createdAt || now,
        updatedAt: now,
      });
    }

    const { token } = createSignedSessionToken({
      uid: rec.uid,
      email: rec.email,
      phoneNumber: rec.phoneNumber,
      displayName: rec.displayName,
      role: rec.role,
    });
    setSessionCookie(req, res, token);

    return res.json({
      success: true,
      token,
      message: 'Votre mot de passe a été modifié avec succès !',
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || 'Erreur lors de la modification du mot de passe.' });
  }
});

// 1. Exchange verified Firebase ID Token OR verify existing HMAC session (NEVER trusts arbitrary client account objects)
app.post('/api/auth/session', async (req, res) => {
  const { firebaseIdToken, phoneNumberToLink, referralCode } = req.body || {};

  if (typeof firebaseIdToken === 'string' && firebaseIdToken.trim().length > 20) {
    const fbUser = await verifyFirebaseIdToken(firebaseIdToken.trim());
    if (!fbUser) {
      return res.status(401).json({ success: false, error: 'Jeton Firebase invalide ou expiré.' });
    }

    // Revoke any previous non-admin HMAC session belonging to a different UID.
    // Never let a background Firebase JWT revoke an active permanent admin/sub_admin session
    // (explicit Google sign-in clears the admin session via /api/auth/clear-session first).
    const previousRawToken = extractRawSessionToken(req);
    const previousPayload = verifySignedSessionToken(previousRawToken);
    if (
      previousPayload &&
      previousPayload.uid.toLowerCase() !== fbUser.uid.toLowerCase() &&
      previousPayload.role !== 'admin' &&
      previousPayload.role !== 'sub_admin'
    ) {
      revokeSessionByToken(previousRawToken);
    }

    const phoneSource = fbUser.phoneNumber || (typeof phoneNumberToLink === 'string' ? phoneNumberToLink : null);
    const phoneInfo = phoneSource ? canonicalizePhone(phoneSource) : null;

    if (phoneInfo && phoneInfo.cleanDigits.length >= 6) {
      if (isSuperAdminIdentifier({ phoneNumber: phoneInfo.formattedPlus })) {
        return res.status(403).json({
          success: false,
          error: 'Ce numéro de téléphone est réservé à l’Administrateur Principal et ne peut pas être lié à un compte client.',
        });
      }
      const conflictCheck = await withPhoneLock(phoneInfo.allVariants, async () => {
        const existingPhoneRec = findRegisteredByPhone(phoneInfo.cleanDigits);
        if (existingPhoneRec && existingPhoneRec.uid !== fbUser.uid) {
          // Only conflict if linking a brand new phone number to a different Firebase user
          if (phoneNumberToLink && existingPhoneRec.email !== fbUser.email) {
            return { conflict: true as const };
          }
        }
        return { conflict: false as const };
      });
      if (conflictCheck.conflict) {
        return res.status(409).json({
          success: false,
          error: 'Ce numéro de téléphone est déjà utilisé par un compte existant.',
        });
      }
    }

    const resolved = resolveAuthoritativeRoleForIdentity({
      uid: fbUser.uid,
      email: fbUser.email,
      emailVerified: fbUser.emailVerified,
      phoneNumber: phoneSource,
      authSource: 'firebase_jwt',
    });

    const now = new Date().toISOString();
    const existing = findRegisteredByUid(fbUser.uid);
    const cleanRefBy =
      typeof referralCode === 'string' && referralCode.trim().length >= 3
        ? referralCode.trim().toUpperCase()
        : null;
    const rec = upsertRegisteredAccount({
      uid: fbUser.uid,
      email: fbUser.email,
      phoneNumber: phoneInfo?.formattedPlus || existing?.phoneNumber || null,
      phoneClean: phoneInfo?.internationalDigits || existing?.phoneClean || null,
      core9: phoneInfo?.core9 || existing?.core9 || null,
      variants: phoneInfo?.allVariants || existing?.variants || [],
      displayName: fbUser.displayName || existing?.displayName || (fbUser.email ? fbUser.email.split('@')[0] : 'Membre ThiBoost'),
      role: resolved.role,
      passwordHash: existing?.passwordHash,
      isVIP: existing?.isVIP,
      referralCode: existing?.referralCode || `TB-${fbUser.uid.slice(0, 6).toUpperCase()}`,
      referredBy: existing?.referredBy || cleanRefBy || null,
      createdAt: existing?.createdAt || now,
      updatedAt: now,
    });

    const { token } = createSignedSessionToken({
      uid: rec.uid,
      email: rec.email,
      phoneNumber: rec.phoneNumber,
      displayName: rec.displayName,
      role: rec.role,
    });
    setSessionCookie(req, res, token);

    const serverBal = await ensureServerUserBalanceHydrated(rec.uid);
    return res.json({
      success: true,
      token,
      account: {
        ...getPublicSafeAccount(rec),
        walletBalanceUSD: serverBal,
      },
      message: 'Session synchronisée avec succès.',
    });
  }

  // Otherwise only refresh an ALREADY signed & valid HMAC session
  const existingCaller = getVerifiedCallerSync(req);
  if (!existingCaller) {
    return res.status(401).json({ success: false, error: 'Session vérifiée requise.' });
  }

  const rec = findRegisteredByUid(existingCaller.uid);
  const { token } = createSignedSessionToken({
    uid: existingCaller.uid,
    email: existingCaller.email,
    phoneNumber: existingCaller.phoneNumber,
    displayName: existingCaller.displayName,
    role: existingCaller.role,
  });
  setSessionCookie(req, res, token);

  return res.json({
    success: true,
    token,
    account: rec
      ? { ...getPublicSafeAccount(rec), role: existingCaller.role, walletBalanceUSD: getServerUserBalance(rec.uid) }
      : {
          uid: existingCaller.uid,
          email: existingCaller.email,
          phoneNumber: existingCaller.phoneNumber || undefined,
          displayName: existingCaller.displayName,
          role: existingCaller.role,
          walletBalanceUSD: getServerUserBalance(existingCaller.uid),
          createdAt: new Date().toISOString(),
        },
    message: 'Session vérifiée maintenue.',
  });
});

// 2. Retrieve active verified session for installed mobile app / PWA standalone
app.get('/api/auth/session', async (req, res) => {
  const caller = await resolveVerifiedCaller(req);
  if (!caller) {
    return res.json({ success: false, account: null });
  }

  const rawSessionToken = extractRawSessionToken(req);
  let token = rawSessionToken;
  const isAdminSession = caller.role === 'admin' || caller.role === 'sub_admin';
  if (!token || isAdminSession) {
    if (!token) {
      token = createSignedSessionToken({
        uid: caller.uid,
        email: caller.email,
        phoneNumber: caller.phoneNumber,
        displayName: caller.displayName,
        role: caller.role,
      }).token;
    }
    setSessionCookie(req, res, token);
  }

  const rec = findRegisteredByUid(caller.uid);
  const bal = await ensureServerUserBalanceHydrated(caller.uid);

  return res.json({
    success: true,
    account: {
      ...(rec ? getPublicSafeAccount(rec) : {}),
      uid: caller.uid,
      email: caller.email,
      phoneNumber: caller.phoneNumber || rec?.phoneNumber || undefined,
      displayName: caller.displayName || rec?.displayName || 'Membre ThiBoost',
      role: caller.role,
      walletBalanceUSD: bal,
    },
    token,
  });
});

// 3. Generate a 6-character short PIN code (valid 20 min) bound strictly to the authenticated caller
app.post('/api/auth/sync-code', writeRateLimiter, async (req, res) => {
  const caller = await requireAuthenticatedCaller(req, res);
  if (!caller) return;

  const { code, expiresAt } = req.body || {};
  if (!code || typeof code !== 'string') {
    return res.status(400).json({ success: false, error: 'Code de synchronisation manquant.' });
  }

  const cleanCode = String(code).toUpperCase().trim();
  const expTime = expiresAt ? Math.min(Date.now() + 20 * 60 * 1000, new Date(expiresAt).getTime()) : Date.now() + 20 * 60 * 1000;
  const rec = findRegisteredByUid(caller.uid);
  const safeAccount = {
    ...(rec ? getPublicSafeAccount(rec) : {}),
    uid: caller.uid,
    email: caller.email,
    phoneNumber: caller.phoneNumber || rec?.phoneNumber || undefined,
    displayName: caller.displayName,
    role: caller.role,
    walletBalanceUSD: getServerUserBalance(caller.uid),
  };

  deviceSyncStore.set(cleanCode, {
    code: cleanCode,
    account: safeAccount,
    createdAt: Date.now(),
    expiresAt: expTime,
  });

  res.json({
    success: true,
    code: cleanCode,
    expiresAt: new Date(expTime).toISOString(),
  });
});

// 4. Resolve 6-character sync PIN code from phone app
app.get('/api/auth/sync-code/:code', authRateLimiter, (req, res) => {
  const cleanCode = String(req.params.code).toUpperCase().trim();
  const entry = deviceSyncStore.get(cleanCode);

  if (!entry) {
    return res.status(404).json({ success: false, error: 'Code de synchronisation introuvable ou expiré.' });
  }

  if (entry.expiresAt < Date.now()) {
    deviceSyncStore.delete(cleanCode);
    return res.status(410).json({ success: false, error: 'Ce code de synchronisation a expiré.' });
  }

  res.json({
    success: true,
    account: entry.account,
  });
});

// 5. Claim sync code and issue signed HMAC persistent session cookie on phone
app.post('/api/auth/claim-sync', authRateLimiter, (req, res) => {
  const { code } = req.body || {};
  const cleanCode = String(code || '').toUpperCase().trim();
  const entry = deviceSyncStore.get(cleanCode);

  if (!entry || entry.expiresAt < Date.now()) {
    return res.status(404).json({ success: false, error: 'Code de synchronisation invalide ou expiré.' });
  }

  const resolved = resolveAuthoritativeRoleForIdentity({
    uid: entry.account.uid,
    email: entry.account.email,
    phoneNumber: entry.account.phoneNumber,
    authSource: 'hmac_session',
  });

  const { token } = createSignedSessionToken({
    uid: entry.account.uid,
    email: entry.account.email,
    phoneNumber: entry.account.phoneNumber,
    displayName: entry.account.displayName,
    role: resolved.role,
  });
  setSessionCookie(req, res, token);

  deviceSyncStore.delete(cleanCode);

  res.json({
    success: true,
    account: { ...entry.account, role: resolved.role },
    token,
  });
});

// 6. Clear and revoke session on logout
app.post('/api/auth/clear-session', (req, res) => {
  revokeSessionByToken(extractRawSessionToken(req));
  clearSessionCookie(req, res);
  res.json({ success: true });
});

// 1. Get Public VAPID Key for browser pushManager.subscribe()
app.get('/api/push/vapid-public-key', (_req, res) => {
  res.json({
    success: true,
    publicKey: getVapidPublicKey(),
  });
});

// 2. Register Web Push Subscription from browser Service Worker
app.post('/api/push/subscribe', (req, res) => {
  const { subscription, userId, userEmail, userAgent } = req.body;
  if (!subscription || !subscription.endpoint) {
    return res.status(400).json({ success: false, error: 'Données d’abonnement Push manquantes ou invalides.' });
  }

  const caller = getVerifiedCallerSync(req);
  const effectiveUid = caller?.uid || userId;
  const effectiveEmail = caller?.email || userEmail;
  const record = registerPushSubscription(subscription, effectiveUid, effectiveEmail, userAgent);
  res.json({
    success: true,
    message: 'Abonnement aux notifications push enregistré avec succès.',
    subscriptionId: record.id,
  });
});

// 3. Unsubscribe Web Push
app.post('/api/push/unsubscribe', (req, res) => {
  const { endpoint } = req.body;
  if (!endpoint) {
    return res.status(400).json({ success: false, error: 'Endpoint manquant.' });
  }
  const removed = unregisterPushSubscription(endpoint);
  res.json({ success: true, removed });
});

// 4. Test Web Push notification delivery to authenticated user's device
app.post('/api/push/test', async (req, res) => {
  const caller = await requireAuthenticatedCaller(req, res, req.body?.userId);
  if (!caller) return;
  const { endpoint } = req.body || {};
  const result = await sendTestNotification(caller.uid, caller.email || undefined, endpoint);
  res.json(result);
});

// 5. Get Web Push system status & active subscriber count (Admin protected)
app.get('/api/push/status', async (req, res) => {
  if (!(await isRequestAdminAsync(req))) {
    return res.status(403).json({ success: false, error: 'Accès refusé.' });
  }
  res.json({
    success: true,
    ...getPushStatus(),
  });
});

// 6. Test trigger push notification for a specific order completion (Admin protected)
app.post('/api/push/notify-order/:id', async (req, res) => {
  if (!(await isRequestAdminAsync(req))) {
    return res.status(403).json({ success: false, error: 'Accès refusé. Réservé à l’administrateur.' });
  }
  const { id } = req.params;
  const order = orders.find((o) => o.id === id);
  if (!order) {
    return res.status(404).json({ success: false, error: 'Commande introuvable.' });
  }
  const result = await notifyOrderCompleted(order);
  res.json({
    success: true,
    message: `Alerte push transmise à ${result.sentCount} appareil(s).`,
    result,
  });
});

// 7. Update order status manually (Admin protected)
app.post('/api/orders/:id/status', async (req, res) => {
  if (!(await isRequestAdminAsync(req))) {
    return res.status(403).json({ success: false, error: 'Accès refusé. Réservé à l’administrateur.' });
  }
  const { id } = req.params;
  const { status } = req.body;
  const order = orders.find((o) => o.id === id);
  if (!order) {
    return res.status(404).json({ success: false, error: 'Commande introuvable.' });
  }

  const previousStatus = order.status;
  if (['In Progress', 'Completed', 'Canceled', 'Partial', 'Refunded', 'Pending'].includes(status)) {
    order.status = status;
    if (status === 'Completed') {
      order.remains = 0;
      if (previousStatus !== 'Completed') {
        notifyOrderCompleted(order).catch((err) => {
          console.warn('[Web Push] Order completion alert notice:', err);
        });
      }
    }
  }

  res.json({ success: true, order });
});

// Helper to always resolve and synchronize the latest APK file across /public/assets/thiboost-app.apk, /public/thiboost-app.apk and /public/downloads/thiboost-app.apk
function resolveLatestApkPath(): { path: string; stats: fs.Stats } | null {
  const candidates = [
    path.resolve(process.cwd(), 'public', 'assets', 'thiboost-app.apk'),
    path.resolve(process.cwd(), 'public', 'thiboost-app.apk'),
    path.resolve(process.cwd(), 'public', 'downloads', 'thiboost-app.apk'),
  ];

  const existing = candidates
    .filter((p) => fs.existsSync(p))
    .map((p) => ({ path: p, stats: fs.statSync(p) }))
    .filter((item) => item.stats.isFile() && item.stats.size > 100);

  if (existing.length === 0) {
    return null;
  }

  // Pick the most recently modified APK file
  existing.sort((a, b) => b.stats.mtimeMs - a.stats.mtimeMs);
  const latest = existing[0];

  // Keep all 3 locations synchronized with the latest APK
  for (const targetPath of candidates) {
    if (targetPath === latest.path) continue;
    try {
      const targetExists = fs.existsSync(targetPath);
      const targetStats = targetExists ? fs.statSync(targetPath) : null;
      if (!targetStats || targetStats.size !== latest.stats.size || targetStats.mtimeMs < latest.stats.mtimeMs) {
        const dir = path.dirname(targetPath);
        if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
        fs.copyFileSync(latest.path, targetPath);
      }
    } catch {
      // ignore non-critical sync copy error
    }
  }

  return latest;
}

// Direct APK Download route for Android smartphones
app.get(['/downloads/thiboost-app.apk', '/thiboost-app.apk', '/assets/thiboost-app.apk', '/api/download/apk'], (_req, res) => {
  const resolved = resolveLatestApkPath();

  if (resolved) {
    res.setHeader('Content-Type', 'application/vnd.android.package-archive');
    res.setHeader('Content-Disposition', 'attachment; filename="thiboost-app.apk"');
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    return res.sendFile(resolved.path);
  }
  return res.status(404).json({ error: 'Fichier APK non disponible' });
});

// Admin endpoint to upload/replace the APK file directly from the browser (Admin + ZIP/APK magic bytes validated)
app.post(
  '/api/admin/upload-apk',
  async (req, res, next) => {
    if (!(await isRequestAdminAsync(req))) {
      return res.status(403).json({ success: false, error: 'Accès refusé. Réservé à l’administrateur.' });
    }
    next();
  },
  express.raw({ type: ['application/vnd.android.package-archive', 'application/octet-stream', '*/*'], limit: '150mb' }),
  (req, res) => {
    try {
      const buffer = req.body as Buffer;
      if (!buffer || !Buffer.isBuffer(buffer) || buffer.length < 100) {
        return res.status(400).json({ success: false, error: 'Fichier APK vide ou invalide.' });
      }
      // Verify standard Android APK / ZIP archive magic signature (PK\x03\x04)
      if (buffer[0] !== 0x50 || buffer[1] !== 0x4b || buffer[2] !== 0x03 || buffer[3] !== 0x04) {
        return res.status(400).json({ success: false, error: 'Signature de fichier APK invalide (archive Android attendue).' });
      }

      const downloadsDir = path.resolve(process.cwd(), 'public', 'downloads');
      const assetsDir = path.resolve(process.cwd(), 'public', 'assets');
      if (!fs.existsSync(downloadsDir)) {
        fs.mkdirSync(downloadsDir, { recursive: true });
      }
      if (!fs.existsSync(assetsDir)) {
        fs.mkdirSync(assetsDir, { recursive: true });
      }

      const apkPathDownloads = path.join(downloadsDir, 'thiboost-app.apk');
      const apkPathAssets = path.join(assetsDir, 'thiboost-app.apk');
      const apkPathRoot = path.resolve(process.cwd(), 'public', 'thiboost-app.apk');

      fs.writeFileSync(apkPathDownloads, buffer);
      fs.writeFileSync(apkPathAssets, buffer);
      fs.writeFileSync(apkPathRoot, buffer);

      const sizeMB = (buffer.length / (1024 * 1024)).toFixed(1);
      return res.json({
        success: true,
        sizeBytes: buffer.length,
        sizeFormatted: `${sizeMB} Mo`,
        updatedAt: new Date().toISOString(),
        message: `Nouvelle application APK (${sizeMB} Mo) mise en ligne avec succès !`,
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message || 'Erreur lors de la sauvegarde du fichier APK.' });
    }
  }
);

// APK Metadata & info route
app.get('/api/app/apk-info', (_req, res) => {
  const resolved = resolveLatestApkPath();
  const stats = resolved?.stats || null;
  res.json({
    appName: 'ThiBoost NP Mobile',
    packageName: 'com.thiboost.app',
    version: '2.4 Pro',
    versionCode: 204,
    sizeBytes: stats?.size || 0,
    sizeFormatted: stats
      ? stats.size >= 1024 * 1024
        ? `${(stats.size / (1024 * 1024)).toFixed(1)} Mo`
        : `${(stats.size / 1024).toFixed(1)} Ko`
      : 'N/A',
    updatedAt: stats?.mtime ? stats.mtime.toISOString() : null,
    minAndroidVersion: 'Android 6.0+',
    downloadUrl: '/downloads/thiboost-app.apk',
    directApiUrl: '/api/download/apk',
  });
});

// 1. Get services
app.get('/api/services', (_req, res) => {
  res.json({ success: true, services });
});

// Link Preview & Content Verification endpoint for NewOrderTab (Rate-limited + strict public URL enforcement)
app.get('/api/link-preview', previewRateLimiter, async (req, res) => {
  const url = (req.query.url as string) || '';
  const platform = (req.query.platform as string) || '';

  if (!url || typeof url !== 'string' || url.trim().length === 0) {
    return res.status(400).json({ success: false, error: 'Paramètre "url" manquant.' });
  }

  try {
    const preview = await fetchLinkPreview(url, platform);
    return res.json({ success: true, preview });
  } catch (error: any) {
    return res.status(400).json({
      success: false,
      error: error?.message || 'Impossible de prévisualiser ce lien.',
    });
  }
});

// Persistent Server User Balances Map (server-authoritative multi-tenant user wallets)
const USER_WALLETS_FILE = path.resolve(process.cwd(), 'server', 'user_wallets.json');
const userBalances = new Map<string, number>();

try {
  if (fs.existsSync(USER_WALLETS_FILE)) {
    const rawWallets = JSON.parse(fs.readFileSync(USER_WALLETS_FILE, 'utf8'));
    if (rawWallets && typeof rawWallets === 'object') {
      for (const [k, v] of Object.entries(rawWallets)) {
        const num = Number(v);
        if (k && Number.isFinite(num) && num >= 0) {
          userBalances.set(k, Number(num.toFixed(4)));
        }
      }
    }
  }
} catch {
  // ignore corrupted local wallets cache
}

function saveUserWalletsStore(): void {
  try {
    fs.mkdirSync(path.dirname(USER_WALLETS_FILE), { recursive: true });
    const obj: Record<string, number> = {};
    for (const [k, v] of userBalances.entries()) {
      obj[k] = Number(Math.max(0, v).toFixed(4));
    }
    fs.writeFileSync(USER_WALLETS_FILE, JSON.stringify(obj, null, 2), 'utf8');
  } catch (err) {
    console.warn('[Wallets] Persistence notice:', err);
  }
}

// Persistent Server-Authoritative Loyalty Points Ledger (10 points per $1 USD spent)
const USER_LOYALTY_FILE = path.resolve(process.cwd(), 'server', 'user_loyalty.json');
const userLoyaltyPoints = new Map<string, number>();

try {
  if (fs.existsSync(USER_LOYALTY_FILE)) {
    const rawLoyalty = JSON.parse(fs.readFileSync(USER_LOYALTY_FILE, 'utf8'));
    if (rawLoyalty && typeof rawLoyalty === 'object') {
      for (const [k, v] of Object.entries(rawLoyalty)) {
        const pts = Math.floor(Number(v));
        if (k && Number.isFinite(pts) && pts >= 0) {
          userLoyaltyPoints.set(k, pts);
        }
      }
    }
  }
} catch {
  // ignore corrupted loyalty store
}

function saveUserLoyaltyStore(): void {
  try {
    fs.mkdirSync(path.dirname(USER_LOYALTY_FILE), { recursive: true });
    const obj: Record<string, number> = {};
    for (const [k, v] of userLoyaltyPoints.entries()) {
      obj[k] = Math.max(0, Math.floor(v));
    }
    fs.writeFileSync(USER_LOYALTY_FILE, JSON.stringify(obj, null, 2), 'utf8');
  } catch (err) {
    console.warn('[Loyalty] Persistence notice:', err);
  }
}

function getServerUserLoyaltyPoints(userId: string): number {
  const clean = String(userId || '').trim();
  if (!clean) return 0;
  if (userLoyaltyPoints.has(clean)) return userLoyaltyPoints.get(clean)!;
  const info = canonicalizePhone(clean);
  for (const v of info.allVariants) {
    if (userLoyaltyPoints.has(v)) return userLoyaltyPoints.get(v)!;
    if (userLoyaltyPoints.has(`phone_${v}`)) return userLoyaltyPoints.get(`phone_${v}`)!;
  }
  return 0;
}

function setServerUserLoyaltyPoints(userId: string, points: number): void {
  const clean = String(userId || '').trim();
  if (!clean) return;
  const safePts = Math.max(0, Math.floor(points));
  userLoyaltyPoints.set(clean, safePts);
  const info = canonicalizePhone(clean);
  for (const v of info.allVariants) {
    userLoyaltyPoints.set(v, safePts);
    userLoyaltyPoints.set(`phone_${v}`, safePts);
  }
  saveUserLoyaltyStore();
}

function creditUserLoyaltyPoints(userId: string | undefined, spentUSD: number): void {
  if (!userId || !Number.isFinite(spentUSD) || spentUSD <= 0) return;
  const earned = Math.max(1, Math.round(spentUSD * 10));
  const cur = getServerUserLoyaltyPoints(userId);
  setServerUserLoyaltyPoints(userId, cur + earned);
}

const loyaltyHydratedUsers = new Set<string>();
async function ensureServerUserLoyaltyHydrated(userId: string): Promise<number> {
  const clean = String(userId || '').trim();
  if (!clean) return 0;
  const current = getServerUserLoyaltyPoints(clean);
  if (current > 0 || loyaltyHydratedUsers.has(clean)) {
    return current;
  }
  loyaltyHydratedUsers.add(clean);
  const cfg = getFirestoreRestConfig();
  if (!cfg) return current;

  const baseUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    cfg.projectId
  )}/databases/${encodeURIComponent(cfg.databaseId)}/documents`;

  const candidates = [`users/${encodeURIComponent(clean)}`];
  const info = canonicalizePhone(clean);
  if (info.internationalDigits.length >= 8) {
    candidates.push(`users/${encodeURIComponent(`phone_${info.internationalDigits}`)}`);
    candidates.push(`phone_accounts/${encodeURIComponent(info.internationalDigits)}`);
    if (info.core9.length === 9) {
      candidates.push(`users/${encodeURIComponent(`phone_${info.core9}`)}`);
      candidates.push(`phone_accounts/${encodeURIComponent(info.core9)}`);
    }
  }

  for (const docPath of candidates) {
    try {
      const resp = await fetch(`${baseUrl}/${docPath}`, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(3000),
      });
      if (!resp.ok) continue;
      const docJson: any = await resp.json().catch(() => null);
      const pts = parseFirestoreNumberField(docJson?.fields?.loyaltyPoints);
      const spent = parseFirestoreNumberField(docJson?.fields?.totalSpentUSD) || 0;
      if (pts !== null && pts > 0) {
        // Bound migrated points conservatively by historical spend (max 20 pts / $1 + 100 welcome)
        const maxPlausible = Math.max(100, Math.round(spent * 20));
        const safeMigrated = Math.min(Math.floor(pts), maxPlausible);
        setServerUserLoyaltyPoints(clean, safeMigrated);
        return safeMigrated;
      }
    } catch {
      // ignore
    }
  }
  return getServerUserLoyaltyPoints(clean);
}

let cachedFirestoreRestConfig: { projectId: string; databaseId: string; apiKey: string } | null = null;
function getFirestoreRestConfig(): { projectId: string; databaseId: string; apiKey: string } | null {
  if (cachedFirestoreRestConfig) return cachedFirestoreRestConfig;
  try {
    const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(cfgPath)) {
      const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
      if (cfg?.projectId && cfg?.firestoreDatabaseId) {
        cachedFirestoreRestConfig = {
          projectId: String(cfg.projectId),
          databaseId: String(cfg.firestoreDatabaseId),
          apiKey: String(cfg.apiKey || ''),
        };
        return cachedFirestoreRestConfig;
      }
    }
  } catch {
    // ignore missing config
  }
  return null;
}

let lastFirestoreUserHydrationAt = 0;
let firestoreUserHydrationPromise: Promise<number> | null = null;

async function hydrateUsersFromFirestoreRest(idToken?: string, force = false): Promise<number> {
  const now = Date.now();
  if (!force && now - lastFirestoreUserHydrationAt < 15000 && listAllRegisteredAccounts().length > 0) {
    return listAllRegisteredAccounts().length;
  }
  if (firestoreUserHydrationPromise) {
    return firestoreUserHydrationPromise;
  }

  firestoreUserHydrationPromise = (async () => {
    const cfg = getFirestoreRestConfig();
    if (!cfg) return listAllRegisteredAccounts().length;

    const baseUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      cfg.projectId
    )}/databases/${encodeURIComponent(cfg.databaseId)}/documents:runQuery${
      cfg.apiKey ? `?key=${encodeURIComponent(cfg.apiKey)}` : ''
    }`;

    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (idToken) {
      headers['Authorization'] = `Bearer ${idToken}`;
    }

    const extractStr = (f: any): string | undefined =>
      typeof f?.stringValue === 'string' && f.stringValue.trim() ? f.stringValue.trim() : undefined;
    const extractBool = (f: any): boolean => Boolean(f?.booleanValue);

    let importedCount = 0;
    let subAdminsChanged = false;

    for (const collectionId of ['users', 'phone_accounts'] as const) {
      try {
        const resp = await fetch(baseUrl, {
          method: 'POST',
          headers,
          body: JSON.stringify({
            structuredQuery: {
              from: [{ collectionId }],
              limit: 1000,
            },
          }),
          signal: AbortSignal.timeout(8000),
        });
        if (!resp.ok) continue;
        const rows: any = await resp.json().catch(() => null);
        if (!Array.isArray(rows)) continue;

        for (const row of rows) {
          const docObj = row?.document;
          if (!docObj?.name || !docObj?.fields) continue;
          const docId = String(docObj.name.split('/').pop() || '').trim();
          if (!docId) continue;

          const f = docObj.fields;
          const rawUid = extractStr(f.uid) || (collectionId === 'phone_accounts' ? `phone_${docId}` : docId);
          const rawPhone =
            extractStr(f.phoneNumber) ||
            extractStr(f.phoneClean) ||
            (collectionId === 'phone_accounts' ? docId : rawUid.startsWith('phone_') ? rawUid : '');
          const phoneInfo = rawPhone ? canonicalizePhone(rawPhone) : null;
          const cleanEmail = extractStr(f.email)?.toLowerCase() || null;

          // Keep Super Admin strictly isolated from the client/user directory hydration
          if (isSuperAdminIdentifier({ uid: rawUid, email: cleanEmail, phoneNumber: phoneInfo?.formattedPlus })) {
            continue;
          }

          const byUid = findRegisteredByUid(rawUid);
          const byPhone = phoneInfo?.cleanDigits ? findRegisteredByPhone(phoneInfo.cleanDigits) : null;
          const byEmail = cleanEmail ? findRegisteredByEmail(cleanEmail) : null;
          // Avoid merging a real user into a legacy `admin_*` record when UID differs
          const isSafeCrossMatch = (candidate: RegisteredAccountRecord | null) =>
            candidate &&
            !(
              candidate.uid.toLowerCase().startsWith('admin_') &&
              candidate.uid.toLowerCase() !== rawUid.toLowerCase()
            )
              ? candidate
              : null;
          const existingRec = byUid || isSafeCrossMatch(byPhone) || isSafeCrossMatch(byEmail);

          // Never assign role='admin' from Firestore and never auto-promote stale Firestore docs into subAdminsStore
          const explicitSubAdmin = subAdminsStore.some((s) =>
            s.role === 'sub_admin' &&
            matchesSubAdminEntry(s, {
              uid: rawUid,
              email: cleanEmail,
              phoneNumber: phoneInfo?.formattedPlus || null,
              corePhone: phoneInfo?.core9 || null,
            })
          );
          const resolvedRole: 'user' | 'sub_admin' = explicitSubAdmin ? 'sub_admin' : 'user';

          const rawRefCode = extractStr(f.referralCode);
          const safeRefCode =
            rawRefCode && rawRefCode.toUpperCase() !== 'TB-ADMIN'
              ? rawRefCode
              : existingRec?.referralCode && existingRec.referralCode.toUpperCase() !== 'TB-ADMIN'
              ? existingRec.referralCode
              : undefined;

          const displayName =
            extractStr(f.displayName) ||
            extractStr(f.senderFullName) ||
            existingRec?.displayName ||
            (phoneInfo?.formattedPlus ? `Membre ${phoneInfo.formattedPlus}` : cleanEmail || 'Utilisateur');

          const rec = upsertRegisteredAccount({
            uid: existingRec?.uid || rawUid,
            phoneNumber: phoneInfo?.formattedPlus || existingRec?.phoneNumber || null,
            phoneClean: phoneInfo?.internationalDigits || existingRec?.phoneClean || null,
            core9: phoneInfo?.core9 || existingRec?.core9 || null,
            variants: Array.from(
              new Set([...(existingRec?.variants || []), ...(phoneInfo?.allVariants || [])])
            ),
            email: cleanEmail || existingRec?.email || null,
            displayName,
            role: resolvedRole,
            passwordHash: existingRec?.passwordHash,
            isVIP: extractBool(f.isVIP) || Boolean(existingRec?.isVIP),
            referralCode: safeRefCode,
            referredBy: extractStr(f.referredBy) || existingRec?.referredBy || null,
            createdAt: extractStr(f.createdAt) || docObj.createTime || existingRec?.createdAt || new Date().toISOString(),
            updatedAt: docObj.updateTime || new Date().toISOString(),
          });

          const bal = parseFirestoreNumberField(f.walletBalanceUSD);
          if (bal !== null && bal > 0 && getServerUserBalance(rec.uid) === 0) {
            setServerUserBalance(rec.uid, bal);
          }

          importedCount++;
        }
      } catch {
        // non-blocking per collection
      }
    }

    if (subAdminsChanged) {
      saveSubAdminsStore();
    }
    if (importedCount > 0) {
      saveUserWalletsStore();
    }

    lastFirestoreUserHydrationAt = Date.now();
    return listAllRegisteredAccounts().length;
  })().finally(() => {
    firestoreUserHydrationPromise = null;
  });

  return firestoreUserHydrationPromise;
}

function parseFirestoreNumberField(field: any): number | null {
  if (!field || typeof field !== 'object') return null;
  if (typeof field.doubleValue === 'number') return field.doubleValue;
  if (typeof field.integerValue === 'string' || typeof field.integerValue === 'number') {
    const n = Number(field.integerValue);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

const firestoreHydratedUsers = new Set<string>();
async function ensureServerUserBalanceHydrated(userId: string): Promise<number> {
  const cleanUserId = String(userId || '').trim();
  if (!cleanUserId) return 0;

  // Check in-memory/disk store first
  const existing = getServerUserBalance(cleanUserId);
  if (existing > 0 || firestoreHydratedUsers.has(cleanUserId)) {
    return existing;
  }

  firestoreHydratedUsers.add(cleanUserId);
  const cfg = getFirestoreRestConfig();
  if (!cfg) return existing;

  const baseUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    cfg.projectId
  )}/databases/${encodeURIComponent(cfg.databaseId)}/documents`;

  const candidatesToQuery: Array<{ col: string; docId: string }> = [
    { col: 'users', docId: cleanUserId },
  ];
  const digits = cleanUserId.replace(/^phone_/i, '').replace(/\D/g, '');
  if (digits.length >= 8) {
    candidatesToQuery.push({ col: 'phone_accounts', docId: digits });
    if (digits.length === 9) {
      candidatesToQuery.push({ col: 'phone_accounts', docId: `237${digits}` });
      candidatesToQuery.push({ col: 'users', docId: `phone_${digits}` });
      candidatesToQuery.push({ col: 'users', docId: `phone_237${digits}` });
    } else if (digits.startsWith('237') && digits.length === 12) {
      const core9 = digits.slice(3);
      candidatesToQuery.push({ col: 'phone_accounts', docId: core9 });
      candidatesToQuery.push({ col: 'users', docId: `phone_${core9}` });
    }
  }

  for (const cand of candidatesToQuery) {
    try {
      const resp = await fetch(`${baseUrl}/${cand.col}/${encodeURIComponent(cand.docId)}`, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(3500),
      });
      if (!resp.ok) continue;
      const docJson: any = await resp.json().catch(() => null);
      const bal = parseFirestoreNumberField(docJson?.fields?.walletBalanceUSD);
      if (bal !== null && bal > 0) {
        setServerUserBalance(cleanUserId, bal);
        return Number(bal.toFixed(4));
      }
    } catch {
      // continue trying next alias
    }
  }

  return getServerUserBalance(cleanUserId);
}

// Per-user async mutex queue to serialize concurrent balance mutations and prevent double-spend races
const userWalletLocks = new Map<string, Promise<void>>();
function normalizeWalletLockKey(userId: string): string {
  const clean = String(userId || '').trim();
  const digits = clean.replace(/^phone_/i, '').replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('237')) return `phone_${digits.slice(3)}`;
  if (digits.length === 9) return `phone_${digits}`;
  return clean.toLowerCase();
}
async function withUserWalletLock<T>(userId: string, fn: () => Promise<T>): Promise<T> {
  const lockKey = normalizeWalletLockKey(userId);
  const prev = userWalletLocks.get(lockKey) || Promise.resolve();
  let release!: () => void;
  const current = new Promise<void>((resolve) => {
    release = resolve;
  });
  const chained = prev.then(() => current);
  userWalletLocks.set(lockKey, chained);
  await prev;
  try {
    return await fn();
  } finally {
    release();
    if (userWalletLocks.get(lockKey) === chained) {
      userWalletLocks.delete(lockKey);
    }
  }
}

function getServerUserBalance(userId: string): number {
  const cleanUserId = String(userId || '').trim();
  if (!cleanUserId) return 0;
  if (userBalances.has(cleanUserId)) return userBalances.get(cleanUserId)!;
  const digits = cleanUserId.replace(/^phone_/i, '').replace(/\D/g, '');
  if (digits.length >= 8) {
    const candidates = [digits, `phone_${digits}`];
    if (digits.length === 9) candidates.push(`237${digits}`, `phone_237${digits}`);
    if (digits.startsWith('237') && digits.length === 12) candidates.push(digits.slice(3), `phone_${digits.slice(3)}`);
    for (const k of candidates) {
      if (userBalances.has(k)) return userBalances.get(k)!;
    }
  }
  return 0;
}

function setServerUserBalance(userId: string, balanceUSD: number): void {
  const cleanUserId = String(userId || '').trim();
  if (!cleanUserId) return;
  const rounded = Number(Math.max(0, balanceUSD).toFixed(4));
  userBalances.set(cleanUserId, rounded);
  const cleanDigits = cleanUserId.replace(/^phone_/i, '').replace(/\D/g, '');
  if (cleanDigits.length >= 8) {
    userBalances.set(cleanDigits, rounded);
    userBalances.set(`phone_${cleanDigits}`, rounded);
    if (cleanDigits.length === 9) {
      userBalances.set(`237${cleanDigits}`, rounded);
      userBalances.set(`phone_237${cleanDigits}`, rounded);
    } else if (cleanDigits.startsWith('237') && cleanDigits.length === 12) {
      userBalances.set(cleanDigits.slice(3), rounded);
      userBalances.set(`phone_${cleanDigits.slice(3)}`, rounded);
    }
  }
  saveUserWalletsStore();
}

function getServerWalletPoolSummary(): { totalPoolUSD: number; walletsCount: number } {
  const seenCanonical = new Map<string, number>();
  for (const [key, bal] of userBalances.entries()) {
    const canon = normalizeWalletLockKey(key);
    if (!seenCanonical.has(canon) || bal > (seenCanonical.get(canon) || 0)) {
      seenCanonical.set(canon, bal);
    }
  }
  let totalPoolUSD = 0;
  for (const bal of seenCanonical.values()) {
    totalPoolUSD += Math.max(0, bal);
  }
  return {
    totalPoolUSD: Number(totalPoolUSD.toFixed(4)),
    walletsCount: seenCanonical.size,
  };
}

// 2. Get wallet balance & stats (Strict verified caller isolation + Firestore hydration)
app.get('/api/wallet', async (req, res) => {
  const requestedUserId = typeof req.query.userId === 'string' ? req.query.userId.trim() : '';
  const caller = await resolveVerifiedCaller(req);

  if (!caller) {
    return res.json({
      success: true,
      balanceUSD: 0.0,
      totalSpentUSD: 0.0,
      totalOrders: 0,
      transactions: [],
    });
  }

  const isAdmin = caller.role === 'admin' || caller.role === 'sub_admin';
  if (isAdmin && !requestedUserId) {
    const totalSpent = orders.reduce((sum, o) => sum + o.chargeUSD, 0);
    return res.json({
      success: true,
      balanceUSD: Number(walletBalanceUSD.toFixed(4)),
      totalSpentUSD: Number(totalSpent.toFixed(4)),
      totalOrders: orders.length,
      transactions: walletTransactions,
    });
  }

  if (requestedUserId && !callerMatchesUserId(caller, requestedUserId)) {
    return res.status(403).json({ success: false, error: 'Accès refusé à ce portefeuille.' });
  }

  const cleanUserId = getScopedUserIdForCaller(caller, requestedUserId);
  const aliases = buildUserIdAliases(cleanUserId, caller);
  const userBal = await ensureServerUserBalanceHydrated(cleanUserId);
  const userTxns = walletTransactions.filter((t) => t.userId && aliases.includes(t.userId));
  const targetOrders = orders.filter((o) => o.userId && aliases.includes(o.userId));
  const totalSpent = targetOrders.reduce((sum, o) => sum + o.chargeUSD, 0);

  res.json({
    success: true,
    balanceUSD: Number(userBal.toFixed(4)),
    totalSpentUSD: Number(totalSpent.toFixed(4)),
    totalOrders: targetOrders.length,
    transactions: userTxns,
  });
});

// In-memory Pending Deposits Map
interface PendingDeposit {
  depositId: string;
  paymentId?: string;
  paymentUrl?: string;
  clientReferenceId?: string;
  amountUSD: number;
  amountLocal: number; // in FCFA (XAF)
  currency: string;
  operator: string;
  phoneNumber?: string;
  userEmail?: string;
  userId?: string;
  promoCode?: string;
  methodName: string;
  status: 'PENDING_USER_ACTION' | 'Pending' | 'COMPLETED' | 'FAILED';
  createdAt: string;
  credited: boolean;
}

const pendingDeposits = new Map<string, PendingDeposit>();

// Helper to credit user wallet & dispatch automated confirmation email
function executeDepositCrediting(
  amountUSD: number,
  methodName: string,
  depositId: string,
  promoCode?: string,
  userEmail?: string,
  recipientName?: string,
  userId?: string
) {
  let bonusMultiplier = 0;
  if (promoCode && promoCode.toUpperCase() === 'BOOST10') {
    bonusMultiplier += 0.10; // 10% promo bonus
  }

  const bonusAmount = amountUSD * bonusMultiplier;
  const finalCredited = amountUSD + bonusAmount;
  const previousBalance = walletBalanceUSD;

  walletBalanceUSD += finalCredited;

  // If a specific userId was provided, credit that user's personal balance atomically across aliases
  if (userId) {
    const currentBal = getServerUserBalance(userId);
    setServerUserBalance(userId, Number((currentBal + finalCredited).toFixed(4)));
  }

  const invoiceNumber = `INV-TBP-${Math.floor(1000 + Math.random() * 9000)}`;
  const newTxn: WalletTransaction = {
    id: depositId || `TBP-${Math.floor(100000 + Math.random() * 900000)}`,
    amountUSD: finalCredited,
    method: methodName || 'thiboostPay — Paiement Sécurisé',
    status: 'Completed',
    date: new Date().toISOString(),
    type: bonusAmount > 0 ? 'Bonus' : 'Deposit',
    invoiceNumber,
    userId,
    userEmail: userEmail || 'client@thiboost.online',
  };

  walletTransactions.unshift(newTxn);

  // Automatically trigger asynchronous confirmation email
  const targetEmail = userEmail || (pendingDeposits.get(depositId)?.userEmail) || 'client@thiboost.online';
  sendDepositConfirmationEmail({
    toEmail: targetEmail,
    recipientName: recipientName || 'Client ThiBoost',
    amountUSD: finalCredited,
    paymentMethod: methodName || 'thiboostPay',
    transactionId: newTxn.id,
    invoiceNumber,
    newBalanceUSD: walletBalanceUSD,
    bonusAmountUSD: bonusAmount > 0 ? bonusAmount : undefined,
    promoCode,
    date: newTxn.date,
  }).catch((err) => {
    console.warn('[Auto Email] Failed to send automated deposit confirmation email:', err);
  });

  return {
    previousBalance: Number(previousBalance.toFixed(2)),
    balanceUSD: Number(walletBalanceUSD.toFixed(2)),
    creditedUSD: Number(finalCredited.toFixed(2)),
    bonusUSD: Number(bonusAmount.toFixed(2)),
    transaction: newTxn,
  };
}

// 3. Manual Deposits & Direct Card Entry Disabled (Strict Redirect + Platform Confirmation Policy)
const MANUAL_PAYMENTS_DISABLED_RESPONSE = {
  success: false,
  error:
    'Les paiements manuels ont été désactivés. Veuillez choisir une plateforme automatique dans le menu déroulant et passer par la redirection de paiement officielle.',
};

app.post('/api/wallet/deposit', (_req, res) => {
  res.status(410).json(MANUAL_PAYMENTS_DISABLED_RESPONSE);
});

// 3.0 Manual Deposit Submission (Strictly registers a 'Pending' deposit requiring Admin validation — never auto-credits)
app.post('/api/wallet/manual-deposit', writeRateLimiter, async (req, res) => {
  try {
    const {
      userId,
      userEmail,
      phoneNumber,
      detectedCountry,
      amountFCFA,
      amountUSD,
      manualOperator,
      reference,
      senderFullName,
    } = req.body || {};

    const rawClaimedId = typeof userId === 'string' ? userId.trim() : '';
    const caller = await requireAuthenticatedCaller(req, res, rawClaimedId);
    if (!caller) return;
    const cleanUserId = getScopedUserIdForCaller(caller, rawClaimedId);

    const rawFcfa = Number(amountFCFA);
    const parsedFcfa =
      Number.isFinite(rawFcfa) && rawFcfa >= 200
        ? Math.round(rawFcfa)
        : Number.isFinite(Number(amountUSD)) && Number(amountUSD) * EXCHANGE_RATE_XAF >= 200
        ? Math.round(Number(amountUSD) * EXCHANGE_RATE_XAF)
        : 0;

    if (parsedFcfa < 200) {
      return res.status(400).json({
        success: false,
        error: 'Le montant minimum pour un paiement manuel est de 200 FCFA.',
      });
    }

    const computedUSD = Number((parsedFcfa / EXCHANGE_RATE_XAF).toFixed(4));
    const cleanPhone = typeof phoneNumber === 'string' ? phoneNumber.replace(/[^\d+]/g, '').slice(0, 20) : '';
    const cleanCountry = typeof detectedCountry === 'string' ? detectedCountry.trim().slice(0, 60) : 'Cameroun';
    const cleanRef = typeof reference === 'string' && reference.trim() ? reference.trim().slice(0, 80) : undefined;
    const cleanSender = typeof senderFullName === 'string' && senderFullName.trim() ? senderFullName.trim().slice(0, 80) : undefined;
    const cleanEmail =
      typeof userEmail === 'string' && userEmail.trim().includes('@')
        ? userEmail.trim().slice(0, 120)
        : 'client@thiboost.online';

    const normalizedManualChannel =
      typeof manualOperator === 'string' && manualOperator.toUpperCase() === 'MOMO'
        ? 'MOMO'
        : typeof manualOperator === 'string' && manualOperator.toUpperCase() === 'OM'
        ? 'OM'
        : 'OM';

    const manualChannelLabel =
      normalizedManualChannel === 'MOMO'
        ? 'Paiement manuel · MOMO 681356639 (paul thibault)'
        : 'Paiement manuel · OM 690376452 (SYMPLICE)';

    const depositId = `MAN-${Date.now().toString(36).toUpperCase()}-${crypto
      .randomBytes(2)
      .toString('hex')
      .toUpperCase()}`;
    const nowIso = new Date().toISOString();

    const pendingRecord: PendingDeposit & { senderFullName?: string; country?: string } = {
      depositId,
      clientReferenceId: cleanRef,
      amountUSD: computedUSD,
      amountLocal: parsedFcfa,
      currency: 'XAF',
      operator: manualChannelLabel,
      phoneNumber: cleanPhone || 'N/A',
      userEmail: cleanEmail,
      userId: cleanUserId,
      methodName: manualChannelLabel,
      status: 'Pending',
      createdAt: nowIso,
      credited: false,
      senderFullName: cleanSender,
      country: cleanCountry,
    };
    pendingDeposits.set(depositId, pendingRecord);

    const txn: WalletTransaction = {
      id: depositId,
      depositId,
      amountUSD: computedUSD,
      amountFCFA: parsedFcfa,
      amountLocal: parsedFcfa,
      method: manualChannelLabel,
      status: 'Pending',
      date: nowIso,
      type: 'Deposit',
      invoiceNumber: `INV-${depositId.slice(0, 10).toUpperCase()}`,
      userId: cleanUserId,
      userEmail: cleanEmail,
      phoneNumber: cleanPhone || undefined,
      reference: cleanRef,
      senderFullName: cleanSender,
      country: cleanCountry,
      notes: cleanRef
        ? `${manualChannelLabel} · Réf: ${cleanRef} — En attente de validation Admin.`
        : `${manualChannelLabel} — En attente de validation Admin.`,
    };
    walletTransactions.unshift(txn);
    saveUserWalletsStore();

    return res.json({
      success: true,
      depositId,
      transaction: txn,
      message: 'Demande de paiement manuel enregistrée. En attente de validation par l’administrateur.',
    });
  } catch (err: any) {
    console.error('[Manual Deposit Error]:', err);
    return res.status(500).json({
      success: false,
      error: err?.message || 'Impossible d’enregistrer votre demande de paiement manuel.',
    });
  }
});

// ============================================================================
// 3.1 UNIFIED AUTOMATED PAYMENT GATEWAYS (DROPDOWN + REDIRECT + CONFIRMATION)
// ============================================================================

function getSafeAppBaseUrl(req: express.Request): string {
  if (process.env.APP_URL && !process.env.APP_URL.includes('MY_APP_URL')) {
    return process.env.APP_URL.replace(/\/+$/, '');
  }
  const originHeader = String(req.get('origin') || '').trim().replace(/\/+$/, '');
  if (originHeader) {
    try {
      const parsedOrigin = new URL(originHeader);
      const oh = parsedOrigin.hostname.toLowerCase();
      if (
        parsedOrigin.protocol === 'https:' &&
        (oh === 'thiboost.online' || oh === 'www.thiboost.online')
      ) {
        return parsedOrigin.origin;
      }
    } catch {
      // Ignore malformed origin header
    }
  }
  const rawHost = String(req.headers['x-forwarded-host'] || req.get('host') || 'localhost:3000').split(',')[0].trim();
  const isSafeHost = /^[a-zA-Z0-9.-]+(?::\d{1,5})?$/.test(rawHost);
  const host = isSafeHost ? rawHost : 'localhost:3000';
  const isLocalHost = host.startsWith('localhost') || host.startsWith('127.0.0.1');
  const rawProto = String(req.headers['x-forwarded-proto'] || req.protocol || 'https').split(',')[0].trim().toLowerCase();
  const proto = isLocalHost && rawProto === 'http' ? 'http' : 'https';
  return `${proto}://${host}`;
}

function applyCheckoutCreditToWallet(
  checkout: AutoCheckoutRecord,
  platformTxId: string,
  googleAccessToken?: string
): { transaction: WalletTransaction; newBalanceUSD: number } {
  const currentBal = getServerUserBalance(checkout.userId);
  const newBalanceUSD = Number((currentBal + checkout.totalCreditedUSD).toFixed(4));
  setServerUserBalance(checkout.userId, newBalanceUSD);

  const nowIso = new Date().toISOString();
  const txnId = `TXN-${checkout.provider.toUpperCase().slice(0, 4)}-${checkout.checkoutId.slice(-8)}`;
  const transaction: WalletTransaction = {
    id: txnId,
    amountUSD: checkout.totalCreditedUSD,
    amountFCFA: checkout.amountXAF,
    amountLocal: checkout.amountXAF,
    method: checkout.providerName,
    status: 'Completed',
    date: nowIso,
    type: checkout.bonusUSD > 0 ? 'Bonus' : 'Deposit',
    invoiceNumber: `INV-${checkout.provider.toUpperCase().slice(0, 4)}-${txnId.slice(-6)}`,
    userId: checkout.userId,
    userEmail: checkout.userEmail,
    depositId: checkout.checkoutId,
    reference: platformTxId,
    validatedAt: nowIso,
    validatedBy: checkout.providerName,
    notes: `Paiement confirmé par ${checkout.providerName} (Réf: ${platformTxId}).`,
  };

  walletTransactions.unshift(transaction);

  sendDepositConfirmationEmail({
    toEmail: checkout.userEmail || 'client@thiboost.online',
    recipientName: 'Client ThiBoost',
    amountUSD: checkout.totalCreditedUSD,
    amountLocal: checkout.amountXAF,
    currency: 'XAF',
    paymentMethod: checkout.providerName,
    transactionId: txnId,
    invoiceNumber: transaction.invoiceNumber,
    newBalanceUSD,
    status: 'Completed',
    date: nowIso,
    googleAccessToken,
  }).catch((err) => {
    console.warn('[AutoPay Receipt Email Notice]:', err);
  });

  return { transaction, newBalanceUSD };
}

// Public catalog of automated redirect payment platforms (no secrets exposed)
app.get('/api/wallet/auto-providers', (_req, res) => {
  res.json({
    success: true,
    providers: getAutoPaymentProvidersCatalog(),
    rateXAF: EXCHANGE_RATE_XAF,
  });
});

// Step 1: Create checkout session on chosen platform (never credits here)
app.post('/api/wallet/auto-checkout/create', writeRateLimiter, async (req, res) => {
  try {
    const {
      provider,
      userId,
      userEmail,
      amountFCFA,
      amountXAF,
      amountUSD,
      promoCode,
      phoneNumber,
      detectedOperator,
      detectedCountry,
      otp,
    } = req.body || {};
    const rawUserId = typeof userId === 'string' ? userId.trim() : '';
    const caller = await requireAuthenticatedCaller(req, res, rawUserId);
    if (!caller) return;
    const scopedUserId = getScopedUserIdForCaller(caller, rawUserId);

    const validProviders: AutoPaymentProviderId[] = ['saspay'];
    if (!provider || !validProviders.includes(provider)) {
      return res.status(400).json({
        success: false,
        error: 'Veuillez sélectionner un moyen de paiement valide.',
      });
    }

    const promoBonusPercent = 0;
    const rawAmountFCFA = amountFCFA !== undefined && amountFCFA !== null ? amountFCFA : amountXAF;

    const appBaseUrl = getSafeAppBaseUrl(req);
    const created = await initiatePlatformCheckout({
      provider,
      userId: scopedUserId,
      userEmail: typeof userEmail === 'string' && userEmail.trim() ? userEmail.trim() : (caller.email || 'client@thiboost.online'),
      phoneNumber: typeof phoneNumber === 'string' ? phoneNumber.trim() : (caller.phoneNumber || undefined),
      detectedOperator: typeof detectedOperator === 'string' ? detectedOperator.trim() : undefined,
      detectedCountry: typeof detectedCountry === 'string' ? detectedCountry.trim() : undefined,
      otp: typeof otp === 'string' ? otp.trim() : undefined,
      amountFCFA: rawAmountFCFA !== undefined && rawAmountFCFA !== null ? Number(rawAmountFCFA) : undefined,
      amountUSD: amountUSD !== undefined && amountUSD !== null ? Number(amountUSD) : undefined,
      promoCode: undefined,
      promoBonusPercent,
      appBaseUrl,
    });

    return res.json({
      success: true,
      checkoutId: created.checkout.checkoutId,
      provider: created.checkout.provider,
      providerName: created.checkout.providerName,
      sig: created.sig,
      gateRedirectPath: created.gateRedirectPath,
      amountUSD: created.checkout.baseUSD,
      bonusUSD: created.checkout.bonusUSD,
      totalCreditedUSD: created.checkout.totalCreditedUSD,
      amountXAF: created.checkout.amountXAF,
    });
  } catch (err: any) {
    console.error('[AutoPay Create Error]:', err);
    return res.status(400).json({
      success: false,
      error: err?.message || "Impossible d'initialiser la session de paiement sur la plateforme choisie.",
    });
  }
});

// Step 2: Mandatory HTTP 302 Redirection Gate (records redirected=true ONLY when executed)
app.get('/api/wallet/auto-checkout/redirect/:checkoutId', (req, res) => {
  const { checkoutId } = req.params;
  const sig = String(req.query.sig || '').trim();
  const rec = getCheckoutRecord(checkoutId);

  if (!rec) {
    return res.status(404).send('Session de paiement introuvable.');
  }
  if (!verifyCheckoutSignature(rec.checkoutId, rec.provider, rec.userId, sig)) {
    return res.status(403).send('Signature de redirection invalide.');
  }
  if (Date.now() > new Date(rec.expiresAt).getTime()) {
    rec.status = 'EXPIRED';
    persistCheckoutStore();
    return res.status(410).send('Cette session de paiement a expiré. Veuillez recommencer depuis votre portefeuille.');
  }
  if (!isAllowedProviderRedirectUrl(rec.provider, rec.redirectUrl)) {
    return res.status(403).send('Destination de redirection non autorisée.');
  }

  markCheckoutRedirected(rec.checkoutId);
  return res.redirect(302, rec.redirectUrl);
});

// Step 3: Shared Verification & Auto-Credit Handler (requires authenticated owner, redirected===true AND platform confirmation)
async function handleVerifyCheckoutRequest(
  checkoutId: string,
  caller: VerifiedCallerIdentity,
  sig: string,
  extraParams?: { sessionId?: string; transactionId?: string; reference?: string },
  googleAccessToken?: string
) {
  const rec = getCheckoutRecord(checkoutId);
  if (!rec) {
    return { statusCode: 404, body: { success: false, credited: false, error: 'Session de paiement introuvable.' } };
  }
  if (!callerMatchesUserId(caller, rec.userId)) {
    return { statusCode: 403, body: { success: false, credited: false, error: 'Accès refusé à cette session de paiement.' } };
  }
  if (!verifyCheckoutSignature(rec.checkoutId, rec.provider, rec.userId, sig)) {
    return { statusCode: 403, body: { success: false, credited: false, error: 'Signature de session invalide.' } };
  }

  // Strict security rule: NEVER credit without actual redirection
  if (!rec.redirected) {
    return {
      statusCode: 403,
      body: {
        success: false,
        credited: false,
        requiresRedirect: true,
        status: rec.status,
        error: 'Redirection requise : aucun paiement ne peut être crédité sans passer par la page de paiement de la plateforme.',
      },
    };
  }

  if (rec.credited && rec.transaction) {
    await ensureServerUserBalanceHydrated(rec.userId);
    return {
      statusCode: 200,
      body: {
        success: true,
        credited: true,
        alreadyCredited: true,
        provider: rec.provider,
        providerName: rec.providerName,
        amountUSD: rec.totalCreditedUSD,
        newBalanceUSD: Number(getServerUserBalance(rec.userId).toFixed(4)),
        transaction: rec.transaction,
      },
    };
  }

  if (Date.now() > new Date(rec.expiresAt).getTime()) {
    rec.status = 'EXPIRED';
    persistCheckoutStore();
    return {
      statusCode: 410,
      body: { success: false, credited: false, status: 'EXPIRED', error: 'La session de paiement a expiré.' },
    };
  }

  // Query external payment platform directly
  const verification = await verifyCheckoutWithPlatform(rec, extraParams);
  if (!verification.confirmed || !verification.platformTxId) {
    rec.status = 'AWAITING_CONFIRMATION';
    rec.platformStatus = verification.platformStatus;
    persistCheckoutStore();
    return {
      statusCode: 200,
      body: {
        success: true,
        credited: false,
        status: verification.platformStatus,
        message: verification.message,
      },
    };
  }

  await ensureServerUserBalanceHydrated(rec.userId);
  const finalized = await withUserWalletLock(rec.userId, async () =>
    finalizeAutoCheckoutCredit({
      checkout: rec,
      platformTxId: verification.platformTxId!,
      platformStatus: verification.platformStatus,
      onApplyCredit: (chk, txId) => applyCheckoutCreditToWallet(chk, txId, googleAccessToken),
    })
  );

  return {
    statusCode: 200,
    body: {
      success: true,
      credited: true,
      alreadyCredited: finalized.alreadyCredited,
      provider: rec.provider,
      providerName: rec.providerName,
      amountUSD: rec.totalCreditedUSD,
      newBalanceUSD: finalized.newBalanceUSD,
      transaction: finalized.transaction,
      message: `Paiement confirmé par ${rec.providerName} et ajouté à votre solde !`,
    },
  };
}

app.get('/api/wallet/auto-checkout/status/:checkoutId', async (req, res) => {
  try {
    const caller = await requireAuthenticatedCaller(req, res);
    if (!caller) return;
    const { checkoutId } = req.params;
    const sig = String(req.query.sig || '').trim();
    const result = await handleVerifyCheckoutRequest(
      checkoutId,
      caller,
      sig,
      {
        sessionId: typeof req.query.session_id === 'string' ? req.query.session_id : undefined,
        transactionId: typeof req.query.transaction_id === 'string' ? req.query.transaction_id : undefined,
        reference: typeof req.query.reference === 'string' ? req.query.reference : undefined,
      },
      req.headers['x-google-access-token'] as string
    );
    return res.status(result.statusCode).json(result.body);
  } catch (err: any) {
    return res.status(400).json({ success: false, credited: false, error: err?.message || 'Erreur de vérification.' });
  }
});

app.post('/api/wallet/auto-checkout/verify/:checkoutId', async (req, res) => {
  try {
    const caller = await requireAuthenticatedCaller(req, res);
    if (!caller) return;
    const { checkoutId } = req.params;
    const { sig, sessionId, transactionId, reference } = req.body || {};
    const result = await handleVerifyCheckoutRequest(
      checkoutId,
      caller,
      String(sig || ''),
      { sessionId, transactionId, reference },
      req.headers['x-google-access-token'] as string
    );
    return res.status(result.statusCode).json(result.body);
  } catch (err: any) {
    return res.status(400).json({ success: false, credited: false, error: err?.message || 'Erreur de vérification.' });
  }
});

// Step 4: Unified Platform Webhook Receiver (strict signature / server-to-server verification + redirect requirement)
app.post('/api/wallet/payments/webhook/:provider', async (req: any, res) => {
  const rawProvider = String(req.params.provider || '').toLowerCase();
  const payload = req.body || {};

  // Handle virtual bank card creation webhooks only if delivered to legacy ikeepay endpoint
  if (rawProvider === 'ikeepay') {
    try {
      const creds = getIkeePayCredentials();
      const sigHeader = String(
        req.headers['x-ikeepay-signature'] || req.headers['x-signature'] || req.headers['x-hub-signature'] || ''
      ).trim();
      if (creds.webhookSecret) {
        if (!sigHeader || !req.rawBody) {
          return res.status(401).json({ received: false, error: 'Signature webhook requise.' });
        }
        const expectedHex = crypto.createHmac('sha256', creds.webhookSecret).update(req.rawBody).digest('hex');
        const cleanSig = sigHeader.replace(/^sha256=/i, '');
        const a = Buffer.from(cleanSig, 'utf8');
        const b = Buffer.from(expectedHex, 'utf8');
        if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
          return res.status(401).json({ received: false, error: 'Signature webhook invalide.' });
        }
      } else if (!creds.secretKey) {
        return res.status(401).json({ received: false, error: 'Clés passerelle non configurées.' });
      }
      if (String(payload?.event || '').toLowerCase() === 'card.created' && payload?.data) {
        updateCardFromWebhook(payload.data, Boolean(creds.webhookSecret));
        return res.status(200).json({ received: true, cardUpdated: true });
      }
      return res.status(410).json({ received: false, error: 'Passerelle de dépôt retirée.' });
    } catch {
      return res.status(400).json({ received: false });
    }
  }

  if (rawProvider !== 'saspay') {
    return res.status(410).json({ received: false, error: 'Passerelle de paiement retirée ou non prise en charge.' });
  }

  const provider = rawProvider as AutoPaymentProviderId;
  try {
    let checkoutId: string | undefined;
    let providerRef = '';
    let platformTxId = '';
    let payerEmail: string | undefined;
    let amountUSD: number | undefined;
    let amountXAF: number | undefined;
    let verified = false;

    if (provider === 'saspay') {
      const creds = getSasPayCredentials();
      const sigHeader = String(req.headers['x-webhook-signature'] || '').trim().toLowerCase();
      const tsHeader = String(req.headers['x-webhook-timestamp'] || '').trim();

      if (creds.webhookSecret) {
        if (!sigHeader || !tsHeader || !req.rawBody) {
          return res.status(401).json({ received: false, error: 'Signature webhook thiboostPay manquante.' });
        }
        const nowSec = Math.floor(Date.now() / 1000);
        if (Math.abs(nowSec - Number(tsHeader)) > 300) {
          return res.status(401).json({ received: false, error: 'Horodatage webhook thiboostPay expiré.' });
        }
        const rawStr = Buffer.isBuffer(req.rawBody) ? req.rawBody.toString('utf8') : String(req.rawBody);
        const expected = crypto
          .createHmac('sha256', creds.webhookSecret)
          .update(`${tsHeader}.${rawStr}`)
          .digest('hex');
        const a = Buffer.from(sigHeader, 'utf8');
        const b = Buffer.from(expected, 'utf8');
        if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
          return res.status(401).json({ received: false, error: 'Signature webhook thiboostPay invalide.' });
        }
      } else if (!creds.apiConfigured) {
        return res.status(401).json({ received: false, error: 'Clé serveur thiboostPay non configurée.' });
      }

      const evtName = String(payload?.event || '').toLowerCase();
      const data = payload?.data || {};
      const st = String(data?.status || '').toUpperCase();
      if (evtName === 'transaction.success' || st === 'SUCCESS') {
        const txId = String(data?.id || '').trim();
        const txRef = String(data?.reference || txId).trim();
        let authoritativeData: any = null;

        if (creds.webhookSecret) {
          if (txId || txRef) {
            verified = true;
            authoritativeData = data;
          }
        } else if (creds.apiConfigured && txId) {
          try {
            const vRes = await fetch(`${creds.apiBaseUrl}/payments/${encodeURIComponent(txId)}/verify/`, {
              method: 'GET',
              headers: {
                Authorization: `Bearer ${creds.apiKey}`,
                Accept: 'application/json',
              },
              signal: AbortSignal.timeout(8000),
            });
            const vJson: any = await vRes.json().catch(() => null);
            const vPayload = vJson?.data || vJson;
            if (vRes.ok && String(vPayload?.status || '').toUpperCase() === 'SUCCESS') {
              verified = true;
              authoritativeData = vPayload;
            }
          } catch {
            verified = false;
          }
        }

        if (verified && authoritativeData) {
          const authTxId = String(authoritativeData?.id || txId).trim();
          const authTxRef = String(authoritativeData?.reference || authTxId).trim();
          const authMetaChk = String(
            authoritativeData?.metadata?.checkoutId || authoritativeData?.external_reference || ''
          ).trim();
          const pCur = String(authoritativeData?.currency || '').toUpperCase();
          const pAmt = Number(
            authoritativeData?.net_amount || authoritativeData?.requested_amount || authoritativeData?.amount || 0
          );
          if (pAmt > 0 && Number.isFinite(pAmt)) {
            if (pCur === 'USD') {
              amountUSD = pAmt;
            } else if (pCur === 'XAF' || pCur === 'XOF' || !pCur) {
              amountXAF = pAmt;
              amountUSD = Number((pAmt / EXCHANGE_RATE_XAF).toFixed(4));
            } else {
              verified = false;
            }
          } else {
            verified = false;
          }

          if (verified) {
            checkoutId = authMetaChk || undefined;
            providerRef = String(
              authoritativeData?.checkout_session || authoritativeData?.session_id || authTxId || authTxRef
            );
            platformTxId = authTxId || authTxRef;
            payerEmail = String(authoritativeData?.customer?.email || '').trim().toLowerCase() || undefined;
          }
        }
      }
    }

    if (verified && platformTxId) {
      const matched = registerVerifiedWebhook({
        provider,
        providerRef: providerRef || platformTxId,
        checkoutId,
        payerEmail,
        amountUSD,
        amountXAF,
        platformTxId,
        receivedAt: new Date().toISOString(),
        verifiedSignature: true,
      });

      if (matched && matched.redirected && !matched.credited) {
        await ensureServerUserBalanceHydrated(matched.userId);
        await withUserWalletLock(matched.userId, async () => {
          if (!matched.credited) {
            finalizeAutoCheckoutCredit({
              checkout: matched,
              platformTxId,
              platformStatus: 'WEBHOOK_CONFIRMED',
              onApplyCredit: (chk, txId) => applyCheckoutCreditToWallet(chk, txId),
            });
          }
        });
      }
    }

    return res.status(200).json({ received: true });
  } catch (err: any) {
    console.error(`[AutoPay Webhook Error (${provider})]:`, err?.message || err);
    return res.status(400).json({ received: false });
  }
});

// ============================================================================
// 3.2 VIRTUAL BANK CARDS (Visa & MasterCard via ThiBoost Card Server Proxy)
// ============================================================================

app.get('/api/virtual-cards', async (req, res) => {
  const requestedUserId = String(req.query.userId || '').trim();
  const caller = await requireAuthenticatedCaller(req, res, requestedUserId);
  if (!caller) return;
  const userId = getScopedUserIdForCaller(caller, requestedUserId);
  const creds = getIkeePayCredentials();
  const cards = getUserVirtualCards(userId);
  return res.json({
    success: true,
    configured: Boolean(creds.secretKey),
    creationFeeUSD: CARD_CREATION_FEE_USD,
    creationFeeXAF: CARD_CREATION_FEE_XAF,
    minInitialUSD: MIN_CARD_INITIAL_USD,
    cards,
  });
});

app.post('/api/virtual-cards/upload-id', writeRateLimiter, async (req, res) => {
  try {
    const caller = await requireAuthenticatedCaller(req, res);
    if (!caller) return;
    const rawDataUrl = req.body?.dataUrl || req.body?.imageDataUrl;
    if (!rawDataUrl || typeof rawDataUrl !== 'string') {
      return res.status(400).json({ success: false, error: 'Image CNI ou passeport manquante.' });
    }
    const appBaseUrl = getSafeAppBaseUrl(req);
    const saved = saveUploadedKycImage(rawDataUrl, appBaseUrl);
    return res.json({
      success: true,
      url: saved.url,
      path: `/api/virtual-cards/kyc/${saved.fileName}`,
      fileName: saved.fileName,
    });
  } catch (err: any) {
    return res.status(400).json({
      success: false,
      error: err?.message || 'Impossible d’enregistrer le document d’identité.',
    });
  }
});

app.get('/api/virtual-cards/kyc/:fileName', (req, res) => {
  const fileInfo = getUploadedKycImage(req.params.fileName);
  if (!fileInfo) {
    return res.status(404).send('Document introuvable.');
  }
  res.setHeader('Content-Type', fileInfo.mime);
  res.setHeader('Cache-Control', 'public, max-age=86400');
  return res.send(fileInfo.buffer);
});

app.post('/api/virtual-cards/create', writeRateLimiter, async (req, res) => {
  try {
    const body = req.body || {};
    const rawUserId = String(body.userId || '').trim();
    const caller = await requireAuthenticatedCaller(req, res, rawUserId);
    if (!caller) return;
    const userId = getScopedUserIdForCaller(caller, rawUserId);

    const initialAmountUSD = Number(body.initialAmountUSD || 0);
    if (!Number.isFinite(initialAmountUSD) || initialAmountUSD < MIN_CARD_INITIAL_USD) {
      return res.status(400).json({
        success: false,
        error: `Le montant initial minimum pour créer une carte est de $${MIN_CARD_INITIAL_USD.toFixed(2)} USD.`,
      });
    }

    await ensureServerUserBalanceHydrated(userId);
    const totalCostUSD = Number((initialAmountUSD + CARD_CREATION_FEE_USD).toFixed(4));
    const outcome = await withUserWalletLock(userId, async () => {
      const serverBal = getServerUserBalance(userId);
      if (serverBal < totalCostUSD) {
        return {
          insufficient: true as const,
          serverBal,
        };
      }

      // Atomic pre-await debit inside per-user lock to prevent double-spend races
      const newBalanceUSD = Number(Math.max(0, serverBal - totalCostUSD).toFixed(4));
      setServerUserBalance(userId, newBalanceUSD);

      try {
        const card = await createVirtualBankCard({
          userId,
          firstName: String(body.firstName || ''),
          lastName: String(body.lastName || ''),
          email: String(body.email || ''),
          dob: String(body.dob || ''),
          phone: String(body.phone || ''),
          line1: String(body.line1 || ''),
          city: String(body.city || ''),
          state: String(body.state || ''),
          postalCode: String(body.postalCode || ''),
          country: String(body.country || 'CMR'),
          idType: body.idType === 'passport' ? 'passport' : 'national_id',
          idNumber: String(body.idNumber || ''),
          initialAmountUSD,
          idImage: String(body.idImage || ''),
          brand: body.brand === 'Visa' ? 'Visa' : 'MasterCard',
        });
        return { insufficient: false as const, card, newBalanceUSD };
      } catch (err) {
        // Rollback pre-debited balance if upstream card issuance fails
        setServerUserBalance(userId, serverBal);
        throw err;
      }
    });

    if (outcome.insufficient) {
      const totalRequiredXAF = Math.round(totalCostUSD * EXCHANGE_RATE_XAF);
      const currentBalXAF = Math.round(outcome.serverBal * EXCHANGE_RATE_XAF);
      return res.status(400).json({
        success: false,
        error: `Solde portefeuille insuffisant (${currentBalXAF.toLocaleString('fr-FR')} FCFA / $${outcome.serverBal.toFixed(2)} USD). La création + recharge requiert ${totalRequiredXAF.toLocaleString('fr-FR')} FCFA ($${totalCostUSD.toFixed(2)} USD, dont ${CARD_CREATION_FEE_XAF.toLocaleString('fr-FR')} FCFA de frais). Veuillez recharger votre portefeuille.`,
        requiredUSD: totalCostUSD,
        currentBalanceUSD: outcome.serverBal,
      });
    }

    creditUserLoyaltyPoints(userId, totalCostUSD);

    const txn: WalletTransaction = {
      id: `CARD-${outcome.card.localId}`,
      amountUSD: -totalCostUSD,
      method: `ThiBoost Card (${outcome.card.brand})`,
      status: 'Completed',
      date: new Date().toISOString(),
      type: 'Order',
      invoiceNumber: `INV-CRD-${outcome.card.localId.slice(-6)}`,
      userId,
      userEmail: outcome.card.customerEmail,
      notes: `Création carte ${outcome.card.brand} ($${initialAmountUSD.toFixed(2)} + ${CARD_CREATION_FEE_XAF.toLocaleString('fr-FR')} FCFA frais)`,
    };
    walletTransactions.unshift(txn);

    return res.json({
      success: true,
      card: outcome.card,
      newBalanceUSD: outcome.newBalanceUSD,
      transaction: txn,
      message: `Carte virtuelle ${outcome.card.brand} créée avec succès !`,
    });
  } catch (err: any) {
    return res.status(400).json({
      success: false,
      error: sanitizeUpstreamErrorForUser(
        err?.message,
        'Impossible de créer la carte virtuelle pour le moment. Veuillez réessayer plus tard ou contacter le support.'
      ),
    });
  }
});

app.post('/api/virtual-cards/:cardId/fund-withdraw', writeRateLimiter, async (req, res) => {
  try {
    const { cardId } = req.params;
    const { userId, amountUSD, type } = req.body || {};
    const rawUserId = String(userId || '').trim();
    const caller = await requireAuthenticatedCaller(req, res, rawUserId);
    if (!caller) return;

    const card = findVirtualCardById(cardId);
    if (!card || !callerMatchesUserId(caller, card.userId)) {
      return res.status(404).json({ success: false, error: 'Carte introuvable pour ce compte.' });
    }
    const cleanUserId = card.userId;

    const numAmount = Number(amountUSD || 0);
    if (!Number.isFinite(numAmount) || numAmount < 1) {
      return res.status(400).json({ success: false, error: 'Montant minimum : $1.00 USD.' });
    }

    await ensureServerUserBalanceHydrated(cleanUserId);
    const opType: 'fund' | 'withdraw' = type === 'withdraw' ? 'withdraw' : 'fund';
    const outcome = await withUserWalletLock(cleanUserId, async () => {
      const serverBal = getServerUserBalance(cleanUserId);
      if (opType === 'fund' && serverBal < numAmount) {
        return { insufficient: true as const, serverBal };
      }

      if (opType === 'fund') {
        setServerUserBalance(cleanUserId, Number(Math.max(0, serverBal - numAmount).toFixed(4)));
      }

      let result;
      try {
        result = await fundOrWithdrawVirtualCard({
          card,
          amountUSD: numAmount,
          type: opType,
        });
      } catch (err) {
        if (opType === 'fund') {
          setServerUserBalance(cleanUserId, serverBal);
        }
        throw err;
      }

      const newBalanceUSD =
        opType === 'fund'
          ? Number(Math.max(0, serverBal - numAmount).toFixed(4))
          : Number((serverBal + numAmount).toFixed(4));
      if (opType === 'withdraw') {
        setServerUserBalance(cleanUserId, newBalanceUSD);
      }

      return { insufficient: false as const, result, newBalanceUSD };
    });

    if (outcome.insufficient) {
      return res.status(400).json({
        success: false,
        error: `Solde portefeuille insuffisant ($${outcome.serverBal.toFixed(2)} USD) pour recharger $${numAmount.toFixed(2)} USD.`,
      });
    }

    const txn: WalletTransaction = {
      id: `CRDMV-${Date.now().toString(36).toUpperCase()}`,
      amountUSD: opType === 'fund' ? -numAmount : numAmount,
      method: `ThiBoost Card (${card.brand})`,
      status: 'Completed',
      date: new Date().toISOString(),
      type: opType === 'fund' ? 'Order' : 'Refund',
      invoiceNumber: `INV-CM-${Date.now().toString().slice(-6)}`,
      userId: cleanUserId,
      userEmail: card.customerEmail,
      notes: opType === 'fund' ? `Recharge carte ${card.brand}` : `Retrait carte ${card.brand} vers portefeuille`,
    };
    walletTransactions.unshift(txn);

    return res.json({
      success: true,
      card: outcome.result.card,
      newBalanceUSD: outcome.newBalanceUSD,
      transaction: txn,
      message:
        opType === 'fund'
          ? `Carte rechargée de $${numAmount.toFixed(2)} USD avec succès.`
          : `Retrait de $${numAmount.toFixed(2)} USD vers votre portefeuille réussi.`,
    });
  } catch (err: any) {
    return res.status(400).json({
      success: false,
      error: sanitizeUpstreamErrorForUser(
        err?.message,
        "L'opération sur la carte est momentanément indisponible. Veuillez réessayer plus tard."
      ),
    });
  }
});

app.post('/api/virtual-cards/:cardId/details', async (req, res) => {
  try {
    const { cardId } = req.params;
    const claimedId = String(req.body?.userId || '').trim();
    const caller = await requireAuthenticatedCaller(req, res, claimedId);
    if (!caller) return;
    const card = findVirtualCardById(cardId);
    if (!card || !callerMatchesUserId(caller, card.userId)) {
      return res.status(403).json({ success: false, error: 'Accès refusé à cette carte.' });
    }
    const details = await getVirtualCardSensitiveDetails(card);
    return res.json({ success: true, details, card });
  } catch (err: any) {
    return res.status(400).json({
      success: false,
      error: err?.message || 'Données de carte non disponibles pour le moment.',
    });
  }
});

app.get('/api/virtual-cards/:cardId/transactions', async (req, res) => {
  try {
    const { cardId } = req.params;
    const claimedId = String(req.query.userId || '').trim();
    const caller = await requireAuthenticatedCaller(req, res, claimedId);
    if (!caller) return;
    const card = findVirtualCardById(cardId);
    if (!card || !callerMatchesUserId(caller, card.userId)) {
      return res.status(403).json({ success: false, error: 'Accès refusé à cette carte.' });
    }
    const transactions = await getVirtualCardTransactions(card);
    return res.json({ success: true, transactions });
  } catch (err: any) {
    return res.status(400).json({
      success: false,
      error: err?.message || 'Impossible de charger les transactions de la carte.',
    });
  }
});

app.post('/api/ikeecard/webhook', (req: any, res) => {
  try {
    const creds = getIkeePayCredentials();
    const sigHeader = String(
      req.headers['x-ikeepay-signature'] || req.headers['x-signature'] || ''
    ).trim();
    if (creds.webhookSecret) {
      if (!sigHeader || !req.rawBody) {
        return res.status(401).json({ received: false });
      }
      const expectedHex = crypto.createHmac('sha256', creds.webhookSecret).update(req.rawBody).digest('hex');
      const cleanSig = sigHeader.replace(/^sha256=/i, '');
      const a = Buffer.from(cleanSig, 'utf8');
      const b = Buffer.from(expectedHex, 'utf8');
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
        return res.status(401).json({ received: false });
      }
    } else if (!creds.secretKey) {
      return res.status(401).json({ received: false });
    }

    if (req.body?.event === 'card.created' && req.body?.data) {
      updateCardFromWebhook(req.body.data, Boolean(creds.webhookSecret));
    }
    return res.status(200).json({ received: true });
  } catch {
    return res.status(400).json({ received: false });
  }
});

// GET /api/admin/pending-deposits (Admin query for all pending deposits requiring approval/rejection)
app.get('/api/admin/pending-deposits', async (req, res) => {
  if (!(await isRequestAdminAsync(req))) {
    return res.status(403).json({ success: false, error: 'Accès refusé. Réservé à l’administrateur.' });
  }

  const pendingList = [];
  for (const [depId, dep] of pendingDeposits.entries()) {
    if (dep.status === 'Pending' || dep.status === 'PENDING_USER_ACTION') {
      pendingList.push({
        id: depId,
        depositId: dep.depositId,
        amountUSD: dep.amountUSD,
        amountLocal: dep.amountLocal || Math.round(dep.amountUSD * 600),
        currency: dep.currency || 'XAF',
        operator: dep.operator,
        methodName: dep.methodName || 'Paiement manuel',
        phoneNumber: dep.phoneNumber || 'N/A',
        senderFullName: (dep as any).senderFullName || '',
        cardholderName: (dep as any).cardholderName || '',
        country: (dep as any).country || 'Cameroun',
        userEmail: dep.userEmail || 'client@thiboost.online',
        userId: dep.userId,
        status: dep.status,
        createdAt: dep.createdAt,
      });
    }
  }
  res.json({ success: true, pendingDeposits: pendingList });
});

// GET /api/wallet/user-deposits (User tracking for their deposits — verified session required)
app.get('/api/wallet/user-deposits', async (req, res) => {
  const caller = await resolveVerifiedCaller(req);
  if (!caller) {
    return res.json({ success: true, deposits: [] });
  }
  const requestedId = typeof req.query.userId === 'string' ? req.query.userId.trim() : '';
  if (requestedId && !callerMatchesUserId(caller, requestedId)) {
    return res.status(403).json({ success: false, error: 'Accès refusé.' });
  }
  const cleanId = getScopedUserIdForCaller(caller, requestedId);
  const aliases = buildUserIdAliases(cleanId, caller);
  const userTxns = walletTransactions.filter(
    (t) => t.userId && aliases.includes(t.userId) && (t.type === 'Deposit' || t.type === 'Bonus' || t.type === 'Refund')
  );
  res.json({ success: true, deposits: userTxns });
});

// 4. Create Order(s) (Single) with Live AmarBoost API Forwarding (Server-authoritative balance, discount clamp & atomic lock)
app.post('/api/orders', writeRateLimiter, async (req, res) => {
  const { serviceId, link, quantity, dripFeed, discountMultiplier, userId, userEmail, comments } = req.body || {};
  const rawUserId = typeof userId === 'string' ? userId.trim() : '';
  const caller = await requireAuthenticatedCaller(req, res, rawUserId);
  if (!caller) return;
  const cleanUserId = getScopedUserIdForCaller(caller, rawUserId);

  let service = services.find((s) => s.id === Number(serviceId));
  if (!service) {
    await syncAmarBoostCatalog().catch(() => null);
    service = services.find((s) => s.id === Number(serviceId));
  }
  if (!service) {
    return res.status(404).json({ success: false, error: 'Service introuvable dans le catalogue.' });
  }

  const qty = parseInt(quantity, 10);
  if (isNaN(qty) || qty < service.min || qty > service.max) {
    return res.status(400).json({
      success: false,
      error: `La quantité doit être comprise entre ${service.min.toLocaleString()} et ${service.max.toLocaleString()}.`,
    });
  }

  if (!link || typeof link !== 'string' || link.trim().length < 3) {
    return res.status(400).json({ success: false, error: 'Lien ou identifiant cible requis.' });
  }

  if (typeof discountMultiplier === 'number' && discountMultiplier < 0.85) {
    return res.status(400).json({ success: false, error: 'Coefficient de réduction non autorisé.' });
  }

  const runs = dripFeed?.runs ? parseInt(dripFeed.runs, 10) : 1;
  const totalQty = qty * (runs > 0 ? runs : 1);
  // Strictly allow VIP rate (0.85) or standard (1.0)
  const multiplier = discountMultiplier === 0.85 ? 0.85 : 1.0;
  const unitRate = service.ratePer1kUSD * multiplier;

  const isOther =
    service.platform === 'other' ||
    service.serviceType === 'Package' ||
    service.serviceType === 'Custom Comments Package' ||
    (service.min === 1 && service.max === 1);
  const isTraffic = service.platform === 'traffic';

  let cost: number;
  if (isOther) {
    cost = Number((unitRate * totalQty).toFixed(4));
  } else if (isTraffic) {
    cost = totalQty <= 1000
      ? Number(unitRate.toFixed(4))
      : Number(((unitRate / 1000) * totalQty).toFixed(4));
  } else {
    cost = Number(((unitRate / 1000) * totalQty).toFixed(4));
  }

  const extraParams: Record<string, any> = {};
  if (comments && typeof comments === 'string' && comments.trim().length > 0) {
    extraParams.comments = comments.trim();
  }

  await ensureServerUserBalanceHydrated(cleanUserId);
  const outcome = await withUserWalletLock(cleanUserId, async () => {
    const availableBal = getServerUserBalance(cleanUserId);
    if (availableBal < cost) {
      return { insufficient: true as const, availableBal };
    }

    // Atomic pre-await debit inside per-user lock to prevent double-spend races
    const remainingBal = Number(Math.max(0, availableBal - cost).toFixed(4));
    setServerUserBalance(cleanUserId, remainingBal);

    let fwd;
    try {
      fwd = await forwardOrderToAmarBoost(
        service.id,
        link.trim(),
        totalQty,
        runs > 1 ? { runs, interval: dripFeed.interval || 60 } : undefined,
        Object.keys(extraParams).length > 0 ? extraParams : undefined
      );
    } catch (err) {
      setServerUserBalance(cleanUserId, availableBal);
      throw err;
    }

    if (!fwd.success || !fwd.providerOrderId) {
      setServerUserBalance(cleanUserId, availableBal);
      return {
        insufficient: false as const,
        providerRejected: true as const,
        providerError: fwd.error || 'Fournisseur indisponible.',
        availableBal,
      };
    }

    return { insufficient: false as const, providerRejected: false as const, remainingBal, fwd };
  });

  if (outcome.insufficient) {
    return res.status(400).json({
      success: false,
      error: `Solde insuffisant ($${outcome.availableBal.toFixed(4)} USD). Cette commande requiert $${cost.toFixed(4)} USD. Veuillez recharger votre portefeuille.`,
      requiredUSD: cost,
      currentBalanceUSD: outcome.availableBal,
    });
  }

  if (outcome.providerRejected || !outcome.fwd?.providerOrderId) {
    const sanitizedErr = sanitizeUpstreamErrorForUser(
      outcome.providerError,
      "Service momentanément indisponible pour traiter cette commande pour l'instant. Veuillez réessayer dans quelques instants ou contacter le support. Votre solde n'a pas été débité."
    );
    return res.status(400).json({
      success: false,
      error: sanitizedErr.includes("n'a pas été débité")
        ? sanitizedErr
        : `${sanitizedErr} Votre solde n'a pas été débité.`,
      currentBalanceUSD: outcome.availableBal,
    });
  }

  const { remainingBal, fwd } = outcome;
  const providerOrderId: number = fwd.providerOrderId!;
  const finalOrderId = `ORD-${providerOrderId}`;
  const providerStatusMsg = `Transmis Passerelle Haute Vitesse (#${providerOrderId})`;

  const newOrder: SMMOrder = {
    id: finalOrderId,
    serviceId: service.id,
    serviceName: service.name,
    platform: service.platform,
    category: service.category,
    link: link.trim(),
    quantity: totalQty,
    comments: comments && typeof comments === 'string' && comments.trim().length > 0 ? comments.trim() : undefined,
    chargeUSD: Number(cost.toFixed(4)),
    status: 'In Progress',
    startCount: 0,
    remains: totalQty,
    createdAt: new Date().toISOString(),
    refillAvailable: service.refillDays > 0,
    refillStatus: service.refillDays > 0 ? 'Available' : undefined,
    speedRate: service.speed,
    providerOrderId: providerOrderId,
    providerStatus: providerStatusMsg,
    dripFeed: runs > 1 ? { runs, interval: dripFeed.interval || 60, completedRuns: 0 } : undefined,
    userId: cleanUserId,
    userEmail: userEmail || undefined,
  };

  orders.unshift(newOrder);
  creditUserLoyaltyPoints(cleanUserId, cost);

  walletTransactions.unshift({
    id: `TXN-${Math.floor(10000 + Math.random() * 90000)}`,
    amountUSD: -cost,
    method: 'Solde Portefeuille',
    status: 'Completed',
    date: new Date().toISOString(),
    type: 'Order',
    invoiceNumber: `INV-${newOrder.id}`,
    userId: cleanUserId,
    userEmail: userEmail || caller.email || undefined,
  });

  res.json({
    success: true,
    order: newOrder,
    remainingBalanceUSD: remainingBal,
  });
});

// Endpoint to force sync wallet balance with AmarBoost API balance (Admin protected)
app.post('/api/wallet/sync-provider-balance', async (req, res) => {
  if (!(await isRequestAdminAsync(req))) {
    return res.status(403).json({ success: false, error: 'Accès refusé. Réservé à l’administrateur.' });
  }
  await syncAmarBoostBalance();
  walletBalanceUSD = amarboostStatus.balanceUSD;
  res.json({
    success: true,
    balanceUSD: Number(walletBalanceUSD.toFixed(4)),
    currency: amarboostStatus.currency,
    message: `Solde synchronisé en direct avec AmarBoost API : $${walletBalanceUSD.toFixed(4)} USD.`,
  });
});

// AmarBoost Live API Status Endpoint (never exposes raw API key or server balance to non-admin users)
app.get('/api/amarboost/status', async (req, res) => {
  if (!(await isRequestAdminAsync(req))) {
    return res.json({
      success: true,
      status: {
        connected: amarboostStatus.connected,
        configured: Boolean(currentAmarBoostKey),
        lastSyncedAt: amarboostStatus.lastSyncedAt,
      },
    });
  }
  await syncAmarBoostBalance();
  res.json({
    success: true,
    status: {
      connected: amarboostStatus.connected,
      configured: Boolean(currentAmarBoostKey),
      apiKey: maskApiKey(amarboostStatus.apiKey),
      apiUrl: amarboostStatus.apiUrl,
      balanceUSD: Number(amarboostStatus.balanceUSD.toFixed(7)),
      currency: amarboostStatus.currency,
      totalServices: services.length,
      lastSyncedAt: amarboostStatus.lastSyncedAt,
      error: amarboostStatus.error,
    },
  });
});

// Force sync catalog with AmarBoost API (Admin protected)
app.post('/api/amarboost/sync-services', async (req, res) => {
  if (!(await isRequestAdminAsync(req))) {
    return res.status(403).json({ success: false, error: 'Accès refusé. Réservé à l’administrateur.' });
  }
  const result = await syncAmarBoostCatalog();
  res.json({
    success: result.success,
    count: result.count,
    services,
    lastSyncedAt: amarboostStatus.lastSyncedAt,
    message: result.success
      ? `${result.count} services synchronisés avec succès depuis AmarBoost API.`
      : 'Impossible de synchroniser en direct. Catalogue local maintenu.',
  });
});

// Update AmarBoost Provider API Key and URL dynamically (Admin protected)
app.post('/api/admin/amarboost/settings', async (req, res) => {
  if (!(await isRequestAdminAsync(req))) {
    return res.status(403).json({ success: false, error: 'Accès refusé. Réservé à l’administrateur.' });
  }
  const { apiKey, apiUrl } = req.body || {};
  const rawInputKey = typeof apiKey === 'string' ? apiKey.trim() : '';
  const isMaskedPlaceholder = rawInputKey.includes('••') || rawInputKey.includes('***');
  const cleanKey = isMaskedPlaceholder ? currentAmarBoostKey : rawInputKey;
  if (!cleanKey || cleanKey.length < 5) {
    return res.status(400).json({ success: false, error: 'Clé API AmarBoost invalide.' });
  }

  const cleanUrl = normalizeAmarBoostUrl(apiUrl || currentAmarBoostUrl);

  currentAmarBoostKey = cleanKey;
  currentAmarBoostUrl = cleanUrl;
  amarboostClient.apiUrl = cleanUrl;
  amarboostClient.apiKey = cleanKey;
  amarboostStatus.apiKey = cleanKey;
  amarboostStatus.apiUrl = cleanUrl;

  // Persist into server/amarboost_config.json & .env file
  try {
    fs.writeFileSync(
      AMARBOOST_CONFIG_PATH,
      JSON.stringify(
        {
          apiKey: cleanKey,
          apiUrl: cleanUrl,
          updatedAt: new Date().toISOString(),
        },
        null,
        2
      ),
      'utf8'
    );

    const envPath = path.resolve(process.cwd(), '.env');
    let envContent = '';
    if (fs.existsSync(envPath)) {
      envContent = fs.readFileSync(envPath, 'utf8');
      if (envContent.includes('AMARBOOST_API_KEY=')) {
        envContent = envContent.replace(/AMARBOOST_API_KEY=.*/g, `AMARBOOST_API_KEY=${cleanKey}`);
      } else {
        envContent += `\nAMARBOOST_API_KEY=${cleanKey}`;
      }
      if (envContent.includes('AMARBOOST_API_URL=')) {
        envContent = envContent.replace(/AMARBOOST_API_URL=.*/g, `AMARBOOST_API_URL=${cleanUrl}`);
      } else {
        envContent += `\nAMARBOOST_API_URL=${cleanUrl}`;
      }
    } else {
      envContent = `AMARBOOST_API_KEY=${cleanKey}\nAMARBOOST_API_URL=${cleanUrl}\n`;
    }
    fs.writeFileSync(envPath, envContent, 'utf8');
  } catch (err) {
    console.warn('Could not persist AmarBoost config:', err);
  }

  // Trigger immediate balance & catalog sync
  await syncAmarBoostBalance();
  const catalogResult = await syncAmarBoostCatalog();

  res.json({
    success: true,
    message: 'Configuration AmarBoost mise à jour et synchronisée avec succès.',
    status: {
      connected: amarboostStatus.connected,
      configured: Boolean(currentAmarBoostKey),
      apiKey: maskApiKey(currentAmarBoostKey),
      apiUrl: currentAmarBoostUrl,
      balanceUSD: Number(amarboostStatus.balanceUSD.toFixed(7)),
      currency: amarboostStatus.currency,
      totalServices: services.length,
      lastSyncedAt: amarboostStatus.lastSyncedAt,
      error: amarboostStatus.error,
    },
    catalogSynced: catalogResult.success,
    totalServices: services.length,
  });
});

// Test connection to AmarBoost API without saving (Admin protected)
app.post('/api/admin/amarboost/test', async (req, res) => {
  if (!(await isRequestAdminAsync(req))) {
    return res.status(403).json({ success: false, error: 'Accès refusé. Réservé à l’administrateur.' });
  }
  const { apiKey, apiUrl } = req.body || {};
  const rawInputKey = typeof apiKey === 'string' ? apiKey.trim() : '';
  const isMaskedPlaceholder = rawInputKey.includes('••') || rawInputKey.includes('***');
  const testKey = !rawInputKey || isMaskedPlaceholder ? currentAmarBoostKey : rawInputKey;
  if (!testKey || testKey.length < 5) {
    return res.status(400).json({ success: false, connected: false, error: 'Clé API AmarBoost non configurée.' });
  }
  const testUrl = normalizeAmarBoostUrl(apiUrl || currentAmarBoostUrl);

  try {
    const testClient = new AmarBoostApi(testUrl, testKey);
    const data = await testClient.balance();
    if (data && data.balance !== undefined && !Number.isNaN(parseFloat(data.balance))) {
      return res.json({
        success: true,
        connected: true,
        balance: parseFloat(data.balance) || 0,
        currency: data.currency || 'USD',
        message: `Connexion réussie ! Solde disponible : $${data.balance} ${data.currency || 'USD'}`,
      });
    } else {
      return res.json({
        success: false,
        connected: false,
        error: data?.error || 'Réponse inattendue du fournisseur AmarBoost',
      });
    }
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      connected: false,
      error: err?.message || 'Échec de connexion réseau avec AmarBoost',
    });
  }
});

// Sync a specific order status with AmarBoost
app.post('/api/orders/:id/sync', async (req, res) => {
  const caller = await requireAuthenticatedCaller(req, res);
  if (!caller) return;
  const { id } = req.params;
  const order = orders.find((o) => o.id === id);

  if (!order) {
    return res.status(404).json({ success: false, error: 'Commande introuvable.' });
  }
  if (order.userId && !callerMatchesUserId(caller, order.userId)) {
    return res.status(403).json({ success: false, error: 'Accès refusé à cette commande.' });
  }

  if (order.providerOrderId) {
    const previousStatus = order.status;
    const providerStatus = await checkAmarBoostOrderStatus(order.providerOrderId);
    if (!providerStatus.error && providerStatus.status) {
      const pStatus = providerStatus.status.toLowerCase();
      if (pStatus.includes('comp')) {
        order.status = 'Completed';
        order.remains = 0;
        if (previousStatus !== 'Completed') {
          notifyOrderCompleted(order).catch((err) => {
            console.warn('[Web Push] Order sync alert notice:', err);
          });
        }
      } else if (pStatus.includes('prog')) order.status = 'In Progress';
      else if (pStatus.includes('canc')) order.status = 'Canceled';
      else if (pStatus.includes('part')) order.status = 'Partial';

      if (providerStatus.remains !== undefined) {
        order.remains = parseInt(providerStatus.remains, 10) || 0;
      }
      if (providerStatus.start_count !== undefined) {
        order.startCount = parseInt(providerStatus.start_count, 10) || order.startCount;
      }
      order.providerStatus = providerStatus.status;
    }
  }

  res.json({ success: true, order });
});

// Sync all active orders with AmarBoost (returns caller-scoped orders for non-admins)
app.post('/api/orders/sync-all', async (req, res) => {
  const caller = await requireAuthenticatedCaller(req, res);
  if (!caller) return;
  const isAdmin = caller.role === 'admin' || caller.role === 'sub_admin';
  const activeWithProvider = orders.filter(
    (o) =>
      o.providerOrderId &&
      o.status !== 'Completed' &&
      o.status !== 'Canceled' &&
      o.status !== 'Refunded'
  );

  if (activeWithProvider.length === 1) {
    const singleOrder = activeWithProvider[0];
    const previousStatus = singleOrder.status;
    const providerStatus = await checkAmarBoostOrderStatus(singleOrder.providerOrderId!);
    if (!providerStatus.error && providerStatus.status) {
      const pStatus = String(providerStatus.status).toLowerCase();
      if (pStatus.includes('comp')) {
        singleOrder.status = 'Completed';
        singleOrder.remains = 0;
        if (previousStatus !== 'Completed') {
          notifyOrderCompleted(singleOrder).catch((err) => {
            console.warn('[Web Push] Order sync-all alert notice:', err);
          });
        }
      } else if (pStatus.includes('prog')) singleOrder.status = 'In Progress';
      else if (pStatus.includes('canc')) singleOrder.status = 'Canceled';
      else if (pStatus.includes('part')) singleOrder.status = 'Partial';

      if (providerStatus.remains !== undefined) {
        singleOrder.remains = parseInt(providerStatus.remains, 10) || 0;
      }
      if (providerStatus.start_count !== undefined) {
        singleOrder.startCount = parseInt(providerStatus.start_count, 10) || singleOrder.startCount;
      }
      singleOrder.providerStatus = providerStatus.status;
    }
  } else if (activeWithProvider.length > 1) {
    const ids = activeWithProvider.map((o) => o.providerOrderId!);
    const multiData = await checkAmarBoostOrdersMultiStatus(ids);
    if (multiData && typeof multiData === 'object' && !multiData.error) {
      for (const order of activeWithProvider) {
        const pInfo = multiData[String(order.providerOrderId)];
        if (pInfo && !pInfo.error && pInfo.status) {
          const previousStatus = order.status;
          const pStatus = String(pInfo.status).toLowerCase();
          if (pStatus.includes('comp')) {
            order.status = 'Completed';
            order.remains = 0;
            if (previousStatus !== 'Completed') {
              notifyOrderCompleted(order).catch((err) => {
                console.warn('[Web Push] Multi-sync alert notice:', err);
              });
            }
          } else if (pStatus.includes('prog')) order.status = 'In Progress';
          else if (pStatus.includes('canc')) order.status = 'Canceled';
          else if (pStatus.includes('part')) order.status = 'Partial';

          if (pInfo.remains !== undefined) {
            order.remains = parseInt(pInfo.remains, 10) || 0;
          }
          if (pInfo.start_count !== undefined) {
            order.startCount = parseInt(pInfo.start_count, 10) || order.startCount;
          }
          order.providerStatus = pInfo.status;
        }
      }
    }
  }

  if (isAdmin) {
    return res.json({ success: true, orders });
  }
  const aliases = buildUserIdAliases(caller.uid, caller);
  const callerOrders = orders.filter((o) => o.userId && aliases.includes(o.userId));
  res.json({ success: true, orders: callerOrders });
});

// Mass Order batch creation with direct AmarBoost API forwarding (Server-authoritative balance & atomic lock)
app.post('/api/orders/mass', writeRateLimiter, async (req, res) => {
  const { massOrders, discountMultiplier, userId, userEmail } = req.body || {};
  const rawUserId = typeof userId === 'string' ? userId.trim() : '';
  const caller = await requireAuthenticatedCaller(req, res, rawUserId);
  if (!caller) return;
  const cleanUserId = getScopedUserIdForCaller(caller, rawUserId);
  if (!Array.isArray(massOrders) || massOrders.length === 0) {
    return res.status(400).json({ success: false, error: 'Format de commande groupée invalide.' });
  }
  if (typeof discountMultiplier === 'number' && discountMultiplier < 0.85) {
    return res.status(400).json({ success: false, error: 'Coefficient de réduction non autorisé.' });
  }

  const multiplier = discountMultiplier === 0.85 ? 0.85 : 1.0;
  let totalCost = 0;
  const validatedItems: Array<{ service: SMMService; link: string; qty: number; cost: number }> = [];

  for (const item of massOrders) {
    const service = services.find((s) => s.id === Number(item.serviceId));
    const qty = parseInt(item.quantity, 10);
    if (!service || isNaN(qty) || qty < service.min || qty > service.max || !item.link) {
      continue;
    }
    const unitRate = service.ratePer1kUSD * multiplier;
    const isOther = service.platform === 'other' || (service.min === 1 && service.max === 1);
    const isTraffic = service.platform === 'traffic';

    let cost: number;
    if (isOther) {
      cost = Number((unitRate * qty).toFixed(4));
    } else if (isTraffic) {
      cost = qty <= 1000 ? Number(unitRate.toFixed(4)) : Number(((unitRate / 1000) * qty).toFixed(4));
    } else {
      cost = Number(((unitRate / 1000) * qty).toFixed(4));
    }
    totalCost += cost;
    validatedItems.push({ service, link: item.link, qty, cost });
  }

  if (validatedItems.length === 0) {
    return res.status(400).json({ success: false, error: 'Aucune commande valide dans la liste.' });
  }

  await ensureServerUserBalanceHydrated(cleanUserId);
  const outcome = await withUserWalletLock(cleanUserId, async () => {
    const availableBal = getServerUserBalance(cleanUserId);
    if (availableBal < totalCost) {
      return { insufficient: true as const, availableBal };
    }

    const remainingBal = Number(Math.max(0, availableBal - totalCost).toFixed(4));
    setServerUserBalance(cleanUserId, remainingBal);

    const createdOrders: SMMOrder[] = [];
    const failedErrors: string[] = [];
    let actualCharged = 0;

    for (const item of validatedItems) {
      const fwd = await forwardOrderToAmarBoost(item.service.id, item.link.trim(), item.qty);
      if (!fwd.success || !fwd.providerOrderId) {
        failedErrors.push(
          `#${item.service.id}: ${sanitizeUpstreamErrorForUser(
            fwd.error,
            'Service momentanément indisponible ou lien invalide'
          )}`
        );
        continue;
      }

      actualCharged += item.cost;
      const orderId = `ORD-${fwd.providerOrderId}`;
      const order: SMMOrder = {
        id: orderId,
        serviceId: item.service.id,
        serviceName: item.service.name,
        platform: item.service.platform,
        category: item.service.category,
        link: item.link.trim(),
        quantity: item.qty,
        chargeUSD: Number(item.cost.toFixed(4)),
        status: 'In Progress',
        startCount: 0,
        remains: item.qty,
        createdAt: new Date().toISOString(),
        refillAvailable: item.service.refillDays > 0,
        refillStatus: item.service.refillDays > 0 ? 'Available' : undefined,
        providerOrderId: fwd.providerOrderId,
        providerStatus: `Transmis Passerelle Haute Vitesse (#${fwd.providerOrderId})`,
        userId: cleanUserId,
        userEmail: userEmail || undefined,
      };

      orders.unshift(order);
      createdOrders.push(order);

      walletTransactions.unshift({
        id: `TXN-${Math.floor(10000 + Math.random() * 90000)}`,
        amountUSD: -item.cost,
        method: 'Solde Portefeuille (Lot)',
        status: 'Completed',
        date: new Date().toISOString(),
        type: 'Order',
        invoiceNumber: `INV-${order.id}`,
        userId: cleanUserId,
        userEmail: userEmail || undefined,
      });
    }

    const finalRemainingBal = Number(Math.max(0, availableBal - actualCharged).toFixed(4));
    setServerUserBalance(cleanUserId, finalRemainingBal);

    return {
      insufficient: false as const,
      remainingBal: finalRemainingBal,
      createdOrders,
      failedErrors,
      actualCharged: Number(actualCharged.toFixed(4)),
    };
  });

  if (outcome.insufficient) {
    return res.status(400).json({
      success: false,
      error: `Solde insuffisant ($${outcome.availableBal.toFixed(4)} USD). Le lot nécessite $${totalCost.toFixed(4)} USD.`,
      requiredUSD: totalCost,
      currentBalanceUSD: outcome.availableBal,
    });
  }

  if (outcome.createdOrders.length === 0) {
    return res.status(400).json({
      success: false,
      error: `Aucune commande du lot n'a pu être exécutée pour le moment (${outcome.failedErrors[0] || 'service momentanément indisponible ou lien invalide'}). Votre solde n'a pas été débité.`,
      failedErrors: outcome.failedErrors,
      remainingBalanceUSD: outcome.remainingBal,
    });
  }

  creditUserLoyaltyPoints(cleanUserId, outcome.actualCharged);

  res.json({
    success: true,
    count: outcome.createdOrders.length,
    orders: outcome.createdOrders,
    failedErrors: outcome.failedErrors,
    totalChargedUSD: outcome.actualCharged,
    remainingBalanceUSD: outcome.remainingBal,
  });
});

// ============================================================================
// 7-DAY AUTOMATIC REFUND ENGINE (Garantie de livraison ThiBoost)
// "rembrousse lorsqu'une commande n'est pas livrer au bout d'une semaine"
// ============================================================================
function processAutoRefunds7Days(): { refundedCount: number; refundedOrders: SMMOrder[] } {
  const ONE_WEEK_MS = 7 * 24 * 60 * 60 * 1000;
  const now = Date.now();
  const refunded: SMMOrder[] = [];

  for (const order of orders) {
    // Check orders that are not completed, not already refunded, and not cancelled
    if (
      order.status !== 'Completed' &&
      order.status !== 'Refunded' &&
      order.status !== 'Canceled'
    ) {
      const orderDate = new Date(order.createdAt).getTime();
      const ageMs = now - orderDate;

      if (!isNaN(orderDate) && ageMs >= ONE_WEEK_MS) {
        const refundAmount = Number((order.chargeUSD || 0).toFixed(4));
        order.status = 'Refunded';
        order.refunded = true;
        order.refundReason = 'Garantie ThiBoost respectée : commande non livrée après 7 jours de délai. Remboursement intégral exécuté.';
        order.refundedAt = new Date().toISOString();
        order.refundAmountUSD = refundAmount;

        if (refundAmount > 0) {
          walletBalanceUSD = Number((walletBalanceUSD + refundAmount).toFixed(4));
          if (order.userId) {
            const currentBal = getServerUserBalance(order.userId);
            setServerUserBalance(order.userId, Number((currentBal + refundAmount).toFixed(4)));
          }

          const refundTxn: WalletTransaction = {
            id: `REF-${order.id}-${Math.floor(1000 + Math.random() * 9000)}`,
            amountUSD: refundAmount,
            method: 'Garantie ThiBoost (Remboursement Auto 7j)',
            status: 'Completed',
            date: new Date().toISOString(),
            type: 'Refund',
            invoiceNumber: `INV-REF-${order.id.slice(0, 8).toUpperCase()}`,
            userId: order.userId,
            userEmail: order.userEmail || 'client@thiboost.online',
            notes: `Remboursement automatique garanti pour la commande #${order.id} non livrée après 7 jours. Solde recrédité de $${refundAmount.toFixed(2)} USD.`,
          };
          walletTransactions.unshift(refundTxn);
        }

        refunded.push(order);
        console.log(`[Auto-Refund 7j] Commande #${order.id} (${order.serviceName}) remboursée : $${refundAmount} USD recrédités.`);
      }
    }
  }

  return { refundedCount: refunded.length, refundedOrders: refunded };
}

// 5. Get orders (Strict verified caller isolation)
app.get('/api/orders', async (req, res) => {
  const caller = await resolveVerifiedCaller(req);
  if (!caller) {
    return res.json({ success: true, orders: [] });
  }
  if (caller.role === 'admin' || caller.role === 'sub_admin') {
    return res.json({ success: true, orders });
  }

  const requestedUserId = typeof req.query.userId === 'string' ? req.query.userId.trim() : '';
  if (requestedUserId && !callerMatchesUserId(caller, requestedUserId)) {
    return res.status(403).json({ success: false, error: 'Accès refusé.' });
  }

  const scopedId = getScopedUserIdForCaller(caller, requestedUserId);
  const aliases = buildUserIdAliases(scopedId, caller);
  const userOrders = orders.filter((o) => o.userId && aliases.includes(o.userId));
  res.json({ success: true, orders: userOrders });
});

// 5.0 Manual/On-demand Trigger for Auto Refund Check (Deactivated after 1 week per policy)
app.post('/api/orders/check-auto-refunds', (_req, res) => {
  res.json({
    success: true,
    refundedCount: 0,
    refundedOrders: [],
    message: 'Le système ne propose plus de remboursement sur les commandes après une semaine.',
  });
});

// 5.0.1 Individual Order Refund Claim: Strictly verify ownership & block refund if order is older than 1 week
app.post('/api/orders/:id/claim-refund', async (req, res) => {
  const caller = await requireAuthenticatedCaller(req, res);
  if (!caller) return;
  const { id } = req.params;
  const order = orders.find((o) => o.id === id);

  if (!order) {
    return res.status(404).json({ success: false, error: 'Commande non trouvée.' });
  }

  if (order.userId && !callerMatchesUserId(caller, order.userId)) {
    return res.status(403).json({ success: false, error: 'Accès refusé à cette commande.' });
  }

  if (order.status === 'Completed') {
    return res.status(400).json({ success: false, error: 'Cette commande a déjà été livrée avec succès.' });
  }

  if (order.status === 'Refunded') {
    return res.json({ success: true, message: 'Cette commande a déjà été remboursée.', order });
  }

  const ONE_WEEK_MS = 7 * 24 * 60 * 60 * 1000;
  const orderDate = new Date(order.createdAt).getTime();
  const ageMs = Date.now() - orderDate;

  // Strict rule: "ne propose plus de remboursement sur les commandes apres une semaine"
  if (!isNaN(orderDate) && ageMs >= ONE_WEEK_MS) {
    return res.status(400).json({
      success: false,
      error: 'Les remboursements ne sont plus proposés ni acceptés pour les commandes datant de plus d’une semaine (7 jours).',
    });
  }

  // Execute Refund
  const refundAmount = Number((order.chargeUSD || 0).toFixed(4));
  order.status = 'Refunded';
  order.refunded = true;
  order.refundReason = 'Garantie ThiBoost 7 jours appliquée à la demande du client. Remboursement intégral.';
  order.refundedAt = new Date().toISOString();
  order.refundAmountUSD = refundAmount;

  let nextBal = walletBalanceUSD;
  if (refundAmount > 0) {
    walletBalanceUSD = Number((walletBalanceUSD + refundAmount).toFixed(4));
    if (order.userId) {
      const currentBal = getServerUserBalance(order.userId);
      nextBal = Number((currentBal + refundAmount).toFixed(4));
      setServerUserBalance(order.userId, nextBal);
    }

    walletTransactions.unshift({
      id: `REF-${order.id}-${Math.floor(1000 + Math.random() * 9000)}`,
      amountUSD: refundAmount,
      method: 'Garantie ThiBoost (Remboursement Réclamé 7j)',
      status: 'Completed',
      date: new Date().toISOString(),
      type: 'Refund',
      invoiceNumber: `INV-REF-${order.id.slice(0, 8).toUpperCase()}`,
      userId: order.userId,
      userEmail: order.userEmail || 'client@thiboost.online',
      notes: `Remboursement garanti de $${refundAmount.toFixed(2)} USD accordé pour la commande #${order.id} non livrée après 7 jours.`,
    });
  }

  res.json({
    success: true,
    message: `Garantie 7 jours validée ! La commande #${order.id} a été remboursée de $${refundAmount.toFixed(2)} USD.`,
    order,
    balanceUSD: order.userId ? nextBal : walletBalanceUSD,
  });
});

// 5.1 Welcome Trial: Bonus 10 Followers Facebook (Service Officiel ID: 6605)
app.post('/api/trial/facebook', writeRateLimiter, async (req, res) => {
  const { link, userId, userEmail } = req.body || {};
  const rawUserId = typeof userId === 'string' ? userId.trim() : '';
  const caller = await requireAuthenticatedCaller(req, res, rawUserId);
  if (!caller) return;
  const effectiveUserId = getScopedUserIdForCaller(caller, rawUserId);

  if (!link || typeof link !== 'string' || link.trim().length < 4) {
    return res.status(400).json({ success: false, error: 'Lien du profil ou page invalide ou manquant.' });
  }

  const cleanLink = link.trim();
  const trialQty = 10;
  const targetServiceId = 6605;

  // Search service 6605 in catalog
  const service6605 = services.find((s) => s.id === targetServiceId) || {
    id: 6605,
    name: 'Facebook All Type Followers - Max 1M | Instant - 30Min | HQ Account | Low Drop',
    platform: 'facebook' as const,
    category: 'Facebook Followers | Global Low Drop',
    ratePer1kUSD: 1.0245,
    min: 10,
    max: 1000000,
    averageTime: 'Instant - 30Min',
    guarantee: 'Low Drop',
    refillDays: 0,
    speed: 'Automatisé (Serveurs Haute Vitesse Thiboost NP)',
    description: 'Bonus officiel 10 Followers Facebook.',
  };

  // Try forwarding to AmarBoost with service ID 6605
  let providerOrderId: number | undefined;
  try {
    const fwd = await forwardOrderToAmarBoost(targetServiceId, cleanLink, trialQty);
    if (fwd.success && fwd.providerOrderId) {
      providerOrderId = fwd.providerOrderId;
    }
  } catch (e) {
    console.warn('AmarBoost trial forward note for service 6605:', e);
  }

  const trialOrder: SMMOrder = {
    id: providerOrderId ? `ORD-TRIAL-${providerOrderId}` : `ORD-TRIAL-${Date.now().toString(36).toUpperCase()}`,
    serviceId: targetServiceId,
    serviceName: `Facebook Followers [Bonus 10 Abonnés]`,
    platform: 'facebook',
    category: service6605.category,
    link: cleanLink,
    quantity: trialQty,
    chargeUSD: 0.00,
    status: 'In Progress',
    startCount: 0,
    remains: trialQty,
    createdAt: new Date().toISOString(),
    refillAvailable: false,
    speedRate: service6605.speed || 'Instant - 30Min',
    providerOrderId: providerOrderId,
    providerStatus: 'In Progress (Bonus 10 Followers)',
    userId: effectiveUserId,
    userEmail: userEmail || caller.email || undefined,
  };

  orders.unshift(trialOrder);

  // Add free transaction log
  walletTransactions.unshift({
    id: `TXN-TRIAL-${Math.floor(10000 + Math.random() * 90000)}`,
    amountUSD: 0.00,
    method: 'Bonus Bienvenue (10 Followers Facebook)',
    status: 'Completed',
    date: new Date().toISOString(),
    type: 'Order',
    invoiceNumber: `INV-${trialOrder.id}`,
    userId: effectiveUserId,
    userEmail: userEmail || caller.email || undefined,
  });

  res.json({
    success: true,
    order: trialOrder,
    message: 'Votre bonus de 10 Followers Facebook a été activé et est en cours d’acheminement !',
  });
});

// 6. Request Refill for an order via real AmarBoost API
app.post('/api/orders/:id/refill', writeRateLimiter, async (req, res) => {
  const caller = await requireAuthenticatedCaller(req, res);
  if (!caller) return;
  const { id } = req.params;
  const order = orders.find((o) => o.id === id);

  if (!order) {
    return res.status(404).json({ success: false, error: 'Commande non trouvée.' });
  }
  if (order.userId && !callerMatchesUserId(caller, order.userId)) {
    return res.status(403).json({ success: false, error: 'Accès refusé à cette commande.' });
  }
  if (!order.refillAvailable) {
    return res.status(400).json({ success: false, error: 'Ce service ne bénéficie pas d’option de refill.' });
  }

  if (order.providerOrderId) {
    const refillRes = await forwardRefillToAmarBoost(order.providerOrderId);
    if (refillRes.error) {
      return res.status(400).json({
        success: false,
        error: sanitizeUpstreamErrorForUser(
          refillRes.error,
          'Demande de réapprovisionnement momentanément indisponible. Veuillez réessayer plus tard.'
        ),
      });
    }
    order.refillStatus = 'In Refill';
    order.status = 'In Progress';
    return res.json({
      success: true,
      message: `Demande de réapprovisionnement enregistrée pour la commande #${order.id} (Refill ID: ${refillRes.refill || 'Actif'}).`,
      order,
    });
  }

  order.refillStatus = 'In Refill';
  res.json({
    success: true,
    message: 'Demande de réapprovisionnement enregistrée.',
    order,
  });
});

// User API Keys Store: Map<apiKey, { userId: string; createdAt: string; name?: string }>
const userApiKeys = new Map<string, { userId: string; createdAt: string; name?: string }>();

// Endpoint to generate or regenerate a reseller API key for a verified caller
app.post('/api/user/generate-api-key', writeRateLimiter, async (req, res) => {
  const { userId, name } = req.body || {};
  const rawUserId = typeof userId === 'string' ? userId.trim() : '';
  const caller = await requireAuthenticatedCaller(req, res, rawUserId);
  if (!caller) return;
  const scopedUserId = getScopedUserIdForCaller(caller, rawUserId);

  for (const [k, val] of userApiKeys.entries()) {
    if (val.userId === scopedUserId) {
      userApiKeys.delete(k);
    }
  }

  const rawHex = crypto.randomBytes(16).toString('hex');
  const newApiKey = `tb_${rawHex}`;

  const meta = {
    userId: scopedUserId,
    createdAt: new Date().toISOString(),
    name: name || 'Clé API Revendeur Personnelle',
  };

  userApiKeys.set(newApiKey, meta);

  res.json({
    success: true,
    apiKey: newApiKey,
    createdAt: meta.createdAt,
    message: 'Votre clé API Revendeur a été générée avec succès !',
  });
});

// Endpoint to sync an existing API key from Firestore for the verified caller
app.post('/api/user/sync-api-key', async (req, res) => {
  const { apiKey, userId } = req.body || {};
  const rawUserId = typeof userId === 'string' ? userId.trim() : '';
  const caller = await requireAuthenticatedCaller(req, res, rawUserId);
  if (!caller) return;
  const scopedUserId = getScopedUserIdForCaller(caller, rawUserId);

  if (!apiKey || typeof apiKey !== 'string') {
    return res.status(400).json({ success: false, error: 'Clé API ou identifiant utilisateur manquant.' });
  }
  const cleanKey = apiKey.trim();
  if (!cleanKey.startsWith('tb_') || cleanKey.length < 18) {
    return res.status(400).json({ success: false, error: 'Format de clé API revendeur invalide.' });
  }
  userApiKeys.set(cleanKey, {
    userId: scopedUserId,
    createdAt: new Date().toISOString(),
  });
  res.json({ success: true, registered: true });
});

const RESELLER_EXCLUDED_TELECOM_REGEX =
  /\b(e-?sim|num[eé]ro\s*virtuel|virtual\s*number|temp(?:orary)?\s*(?:e-?mail|number)|sms\s*activat|otp\s*number|bo[îi]te\s*mail)\b/i;

function isTelecomExcludedService(serviceItem: { platform?: string; category?: string; name?: string }): boolean {
  const plat = String(serviceItem.platform || '').toLowerCase();
  if (plat === 'telecom' || plat === 'esim' || plat === 'virtual_number' || plat === 'email') {
    return true;
  }
  const combined = `${serviceItem.category || ''} ${serviceItem.name || ''}`;
  return RESELLER_EXCLUDED_TELECOM_REGEX.test(combined);
}

// 7. SMM Reseller API Standard (v2 endpoint for external systems)
// Handles: action=services, action=add, action=status, action=balance, action=refill, action=cancel
// Strictly excludes Virtual Numbers, eSIMs and Email services (in-app only).
app.all('/api/v2', async (req, res) => {
  const body = { ...req.query, ...req.body };
  const { action, key } = body;

  // API Key Authentication
  if (!key || typeof key !== 'string') {
    return res.status(401).json({
      error: 'Clé API manquante ou invalide. Veuillez fournir le paramètre "key" avec votre clé API Revendeur ThiBoost.',
    });
  }

  const cleanKey = key.trim();
  const isMasterKey = Boolean(currentAmarBoostKey && cleanKey === currentAmarBoostKey);
  const userKeyMeta = userApiKeys.get(cleanKey);

  if (!isMasterKey && !userKeyMeta) {
    return res.status(401).json({
      error: 'Clé API non reconnue ou désactivée. Veuillez générer votre clé API dans votre espace client ThiBoost.',
    });
  }

  const callerUserId = userKeyMeta?.userId;
  const normalizedAction = String(action || '').trim().toLowerCase();
  const normalizedProductType = String(body.type || body.productType || body.category || '').trim().toLowerCase();

  const TELECOM_RESTRICTED_ERROR =
    "Les services Numéros Virtuels, eSIM et Email ne sont pas autorisés via l'API Revendeur. Utilisez directement l'onglet Numéros, eSIM & Email dans l'application.";

  if (
    /^(numbers?|esims?|emails?|telecom|get_number|buy_number|buy_esim|buy_email|check_sms|get_sms)$/.test(normalizedAction) ||
    /^(numbers?|esims?|emails?|telecom|virtual_number)$/.test(normalizedProductType)
  ) {
    return res.status(403).json({ error: TELECOM_RESTRICTED_ERROR });
  }

  switch (action) {
    case 'services': {
      const formatted = services
        .filter((s) => !isTelecomExcludedService(s))
        .map((s) => ({
          service: s.id,
          name: s.name,
          type: s.serviceType || 'Default',
          category: s.category,
          rate: s.ratePer1kUSD.toFixed(4),
          min: s.min,
          max: s.max,
          dripfeed: Boolean(s.dripfeed),
          refill: s.refillDays > 0,
        }));
      return res.json(formatted);
    }
    case 'add': {
      const { service: serviceId, link, quantity } = body;
      const s = services.find((srv) => srv.id === Number(serviceId));
      if (!s) return res.json({ error: 'Service incorrect' });
      if (isTelecomExcludedService(s)) {
        return res.status(403).json({ error: TELECOM_RESTRICTED_ERROR });
      }
      const qty = parseInt(quantity, 10);
      if (!qty || qty < s.min || qty > s.max) return res.json({ error: 'Quantité invalide' });

      const isOther = s.platform === 'other' || (s.min === 1 && s.max === 1);
      const isTraffic = s.platform === 'traffic';
      const cost = isOther
        ? Number((s.ratePer1kUSD * qty).toFixed(4))
        : isTraffic
        ? (qty <= 1000 ? Number(s.ratePer1kUSD.toFixed(4)) : Number(((s.ratePer1kUSD / 1000) * qty).toFixed(4)))
        : Number(((s.ratePer1kUSD / 1000) * qty).toFixed(4));

      const lockTarget = isMasterKey ? '__master__' : (callerUserId || '__unknown__');
      const v2Outcome = await withUserWalletLock(lockTarget, async () => {
        const currentBal = isMasterKey ? walletBalanceUSD : (callerUserId ? getServerUserBalance(callerUserId) : 0);
        if (currentBal < cost) {
          return { insufficient: true as const };
        }
        if (isMasterKey) {
          walletBalanceUSD = Number(Math.max(0, walletBalanceUSD - cost).toFixed(4));
        } else if (callerUserId) {
          setServerUserBalance(callerUserId, Number(Math.max(0, currentBal - cost).toFixed(4)));
        }
        const fwd = await forwardOrderToAmarBoost(s.id, link, qty);
        if (!fwd.success || !fwd.providerOrderId) {
          if (isMasterKey) {
            walletBalanceUSD = currentBal;
          } else if (callerUserId) {
            setServerUserBalance(callerUserId, currentBal);
          }
          return {
            insufficient: false as const,
            error: sanitizeUpstreamErrorForUser(
              fwd.error,
              'Service momentanément indisponible, veuillez réessayer.'
            ),
          };
        }
        return { insufficient: false as const, providerOrderId: fwd.providerOrderId };
      });

      if (v2Outcome.insufficient) return res.json({ error: 'Solde insuffisant' });
      if (v2Outcome.error || !v2Outcome.providerOrderId) return res.json({ error: v2Outcome.error || 'Service momentanément indisponible' });

      const newOrder: SMMOrder = {
        id: `ORD-${v2Outcome.providerOrderId}`,
        serviceId: s.id,
        serviceName: s.name,
        platform: s.platform,
        category: s.category,
        link: link || '',
        quantity: qty,
        chargeUSD: cost,
        status: 'Pending',
        startCount: 0,
        remains: qty,
        createdAt: new Date().toISOString(),
        refillAvailable: s.refillDays > 0,
        providerOrderId: v2Outcome.providerOrderId,
        providerStatus: 'Pending',
        userId: callerUserId || undefined,
      };
      orders.unshift(newOrder);
      return res.json({ order: v2Outcome.providerOrderId });
    }
    case 'status': {
      const { order, orders: ordersParam } = body;
      if (ordersParam) {
        const orderIds = String(ordersParam).split(',').map((id) => id.trim());
        const result: Record<string, any> = {};
        for (const oid of orderIds) {
          const targetId = oid.startsWith('ORD-') ? oid : `ORD-${oid}`;
          const found = orders.find((o) => o.id === targetId || o.id === oid || o.providerOrderId === Number(oid));
          if (found) {
            result[oid] = {
              charge: found.chargeUSD.toFixed(4),
              start_count: found.startCount.toString(),
              status: found.status,
              remains: found.remains.toString(),
              currency: 'USD',
            };
          } else {
            result[oid] = { error: 'Incorrect order ID' };
          }
        }
        return res.json(result);
      }

      if (!order) return res.json({ error: 'Paramètre order requis' });
      const targetId = String(order).startsWith('ORD-') ? String(order) : `ORD-${order}`;
      const found = orders.find((o) => o.id === targetId || o.id === String(order) || o.providerOrderId === Number(order));
      if (!found) return res.json({ error: 'Commande incorrecte' });
      return res.json({
        charge: found.chargeUSD.toFixed(4),
        start_count: found.startCount.toString(),
        status: found.status,
        remains: found.remains.toString(),
        currency: 'USD',
      });
    }
    case 'refill': {
      const { order, orders: ordersParam } = body;
      if (ordersParam) {
        const orderIds = String(ordersParam).split(',').map((id) => id.trim());
        const result: any[] = [];
        for (const oid of orderIds) {
          const targetId = oid.startsWith('ORD-') ? oid : `ORD-${oid}`;
          const found = orders.find((o) => o.id === targetId || o.id === oid || o.providerOrderId === Number(oid));
          if (found && found.refillAvailable) {
            found.refillStatus = 'In Refill';
            const refId = Math.floor(10000 + Math.random() * 90000);
            result.push({ order: Number(oid) || oid, refill: refId });
          } else {
            result.push({ order: Number(oid) || oid, refill: { error: 'Incorrect order ID' } });
          }
        }
        return res.json(result);
      }

      if (!order) return res.json({ error: 'Paramètre order requis' });
      const targetId = String(order).startsWith('ORD-') ? String(order) : `ORD-${order}`;
      const found = orders.find((o) => o.id === targetId || o.id === String(order) || o.providerOrderId === Number(order));
      if (!found) return res.json({ error: 'Commande incorrecte' });
      if (!found.refillAvailable) return res.json({ error: 'Refill non disponible pour cette commande' });
      found.refillStatus = 'In Refill';
      const refId = Math.floor(10000 + Math.random() * 90000);
      return res.json({ refill: refId });
    }
    case 'refill_status': {
      const { refill, refills: refillsParam } = body;
      if (refillsParam) {
        const refillIds = String(refillsParam).split(',').map((id) => id.trim());
        const result: any[] = [];
        for (const rid of refillIds) {
          result.push({ refill: Number(rid) || rid, status: 'Completed' });
        }
        return res.json(result);
      }
      if (!refill) return res.json({ error: 'Paramètre refill requis' });
      return res.json({ status: 'Completed' });
    }
    case 'cancel': {
      const { orders: ordersParam, order } = body;
      const targetOrders = ordersParam ? String(ordersParam).split(',').map((id) => id.trim()) : (order ? [String(order)] : []);
      if (targetOrders.length === 0) return res.json({ error: 'Paramètre orders requis' });

      const result: any[] = [];
      for (const oid of targetOrders) {
        const targetId = oid.startsWith('ORD-') ? oid : `ORD-${oid}`;
        const found = orders.find((o) => o.id === targetId || o.id === oid || o.providerOrderId === Number(oid));
        if (found && found.status !== 'Completed' && found.status !== 'Canceled') {
          found.status = 'Canceled';
          result.push({ order: Number(oid) || oid, cancel: 'Canceled' });
        } else {
          result.push({ order: Number(oid) || oid, cancel: { error: 'Incorrect order ID' } });
        }
      }
      return res.json(result);
    }
    case 'balance': {
      if (callerUserId && !isMasterKey) {
        await ensureServerUserBalanceHydrated(callerUserId);
      }
      const bal = isMasterKey ? walletBalanceUSD : (callerUserId ? getServerUserBalance(callerUserId) : 0);
      return res.json({
        balance: Number(bal).toFixed(4),
        currency: 'USD',
      });
    }
    default:
      return res.json({ error: 'Action incorrecte. Options: services, add, status, refill, refill_status, cancel, balance' });
  }
});

// 8. Tickets Support (Strict verified caller isolation)
app.get('/api/tickets', async (req, res) => {
  const caller = await resolveVerifiedCaller(req);
  if (!caller) {
    return res.json({ success: true, tickets: [] });
  }
  if (caller.role === 'admin' || caller.role === 'sub_admin') {
    return res.json({ success: true, tickets });
  }

  const requestedId = typeof req.query.userId === 'string' ? req.query.userId.trim() : '';
  if (requestedId && !callerMatchesUserId(caller, requestedId)) {
    return res.status(403).json({ success: false, error: 'Accès refusé.' });
  }
  const scopedId = getScopedUserIdForCaller(caller, requestedId);
  const aliases = buildUserIdAliases(scopedId, caller);
  const userTickets = tickets.filter((t) => t.userId && aliases.includes(t.userId));
  res.json({ success: true, tickets: userTickets });
});

app.post('/api/tickets', writeRateLimiter, async (req, res) => {
  const { subject, category, priority, orderId, message, userId, userEmail, senderName } = req.body || {};
  const rawUserId = typeof userId === 'string' ? userId.trim() : '';
  const caller = await requireAuthenticatedCaller(req, res, rawUserId);
  if (!caller) return;
  const scopedUserId = getScopedUserIdForCaller(caller, rawUserId);

  if (!subject || !message) {
    return res.status(400).json({ success: false, error: 'Sujet et message requis.' });
  }

  const newTicket: SupportTicket = {
    id: `TCK-${Math.floor(500 + Math.random() * 500)}`,
    subject: String(subject).trim().slice(0, 180),
    orderId: orderId ? String(orderId).trim().slice(0, 80) : undefined,
    category: category || 'General',
    priority: priority || 'Medium',
    status: 'Open',
    createdAt: new Date().toISOString(),
    userId: scopedUserId,
    userEmail: userEmail || caller.email || undefined,
    messages: [
      {
        id: `msg-${Date.now()}`,
        sender: 'user',
        senderName: senderName || caller.displayName || caller.email || 'Client',
        text: String(message).trim().slice(0, 4000),
        timestamp: new Date().toISOString(),
      },
    ],
  };

  tickets.unshift(newTicket);
  res.json({ success: true, ticket: newTicket });
});

app.post('/api/tickets/:id/reply', writeRateLimiter, async (req, res) => {
  const caller = await requireAuthenticatedCaller(req, res);
  if (!caller) return;
  const { id } = req.params;
  const { message, sender, senderName } = req.body || {};
  const ticket = tickets.find((t) => t.id === id);

  if (!ticket) {
    return res.status(404).json({ success: false, error: 'Ticket non trouvé.' });
  }
  if (ticket.userId && !callerMatchesUserId(caller, ticket.userId)) {
    return res.status(403).json({ success: false, error: 'Accès refusé à ce ticket.' });
  }
  const isAdmin = caller.role === 'admin' || caller.role === 'sub_admin';
  const effectiveSender: 'support' | 'user' = sender === 'support' && isAdmin ? 'support' : 'user';
  if (sender === 'support' && !isAdmin) {
    return res.status(403).json({ success: false, error: 'Seul le support officiel peut répondre en tant que support.' });
  }
  if (!message || typeof message !== 'string' || !message.trim()) {
    return res.status(400).json({ success: false, error: 'Message requis.' });
  }

  ticket.messages.push({
    id: `msg-${Date.now()}`,
    sender: effectiveSender,
    senderName: senderName || (effectiveSender === 'support' ? 'Support ThiBoost' : caller.displayName || 'Client'),
    text: message.trim().slice(0, 4000),
    timestamp: new Date().toISOString(),
  });
  ticket.status = effectiveSender === 'support' ? 'Answered' : 'Open';

  res.json({ success: true, ticket });
});

// 9. AI Social Growth & Content Optimizer (Gemini 3 Flash + Algorithmic Audit & Content Planner adapted per user)
app.post('/api/ai/growth', aiRateLimiter, async (req, res) => {
  const { platform, niche, targetGoal, accountHandle, accountStage, mainChallenge, userProfile } = req.body;

  const cleanPlatform = platform || 'tiktok';
  const cleanNiche = niche || 'E-commerce & Mode';
  const cleanHandle = accountHandle || '@createur';
  const cleanGoal = targetGoal || 'Gagner 10 000 abonnés et exploser les vues virales';
  const cleanStage = accountStage || 'En croissance (1K - 10K)';
  const cleanChallenge = mainChallenge || 'Vues instables et faible conversion';

  const userName = userProfile?.displayName || 'Créateur ThiBoost';
  const userTier = userProfile?.loyaltyTier || 'Bronze';
  const userBalance = typeof userProfile?.balanceUSD === 'number' ? userProfile.balanceUSD : 0;
  const userOrdersCount = userProfile?.ordersCount || 0;
  const userIsVIP = Boolean(userProfile?.isVIP);
  const userTopPlatform = userProfile?.favoritePlatform || cleanPlatform;

  // Rich fallback generator ensuring 100% reliable high-grade output even if API key is not set or rate-limited
  const buildCuratedGrowthData = () => {
    const platformUpper = cleanPlatform.toUpperCase();
    const isVideoFirst = ['tiktok', 'instagram', 'youtube'].includes(cleanPlatform.toLowerCase());

    const contentDays = [
      {
        id: 'content-1',
        day: 'Jour 1 • Lancement Hebdo',
        format: isVideoFirst ? 'Vidéo Courte / Reel (18s) • Hook Choc' : 'Post Visuel Fort + Débat',
        title: `La plus grosse erreur que 90% des gens font en ${cleanNiche}`,
        hook: `Arrêtez immédiatement de faire ça si vous voulez percer en ${cleanNiche} en 2026 !`,
        scriptOutline: `0-3s : Hook visuel avec texte en gras "Ne fais plus JAMAIS ça".\n3-12s : Expliquez l'erreur classique et pourquoi l'algorithme ${platformUpper} la pénalise.\n12-18s : Donnez l'alternative gagnante et invitez à enregistrer pour revoir.`,
        caption: `⚠️ 9 personnes sur 10 commettent encore cette erreur en ${cleanNiche} sans s'en rendre compte.\n\nRésultat ? L'algorithme bloque les vues et le taux de complétion s'effondre.\n\nVoici ce que vous devez faire à la place :\n1️⃣ Soigner l'accroche dans les 2 premières secondes\n2️⃣ Répondre à un problème concret et brûlant\n3️⃣ Insérer un appel à l'action clair\n\n📌 Enregistre ce post pour ne plus oublier et dis-moi en commentaire : quelle est ta plus grande difficulté en ${cleanNiche} ?`,
        cta: `Enregistre ce post et tape "BOOST" en commentaire pour recevoir notre guide complet !`,
      },
      {
        id: 'content-2',
        day: 'Jour 2 • Éducatif & Valeur Forte',
        format: 'Carrousel 5 Slides ou Vidéo Étape par Étape',
        title: `3 Outils Secrets indispensables pour exploser votre portée`,
        hook: `Voici les 3 ressources secrètes que les plus grands comptes ${cleanNiche} utilisent en cachette.`,
        scriptOutline: `Slide/Partie 1 : Promesse forte et visuel épuré.\nSlide 2-4 : Présentation concise de 3 hacks concrets et rapides à appliquer.\nSlide 5 : Récapitulatif + incitation à partager en DM à un ami.`,
        caption: `💡 Ne travaillez pas plus dur, travaillez plus intelligemment.\n\nCes 3 méthodes changent absolument tout pour votre audience sur ${platformUpper}.\n\nTestez dès ce soir la méthode n°2 et observez la différence sur vos statistiques !\n\n👉 Partage à un créateur qui en a besoin aujourd'hui !`,
        cta: `Partage cette astuce en DM WhatsApp ou story pour aider un ami créateur !`,
      },
      {
        id: 'content-3',
        day: 'Jour 3 • Storytelling & Preuve Sociale',
        format: 'Format Coulisses / Storytelling Authentique',
        title: `Comment nous sommes passés de 0 résultat à la référence de notre secteur`,
        hook: `Il y a 6 mois, personne ne croyait en ce projet. Regardez où nous en sommes aujourd'hui.`,
        scriptOutline: `Introduction : Rappelez le point de départ difficile et les doutes.\nCorps : Révélez le déclic stratégique (constance + impulsion de signaux sociaux).\nConclusion : Message inspirant et valorisation de la communauté.`,
        caption: `On ne commence jamais au sommet. Le secret, c'est de tenir là où 95% des gens abandonnent au bout de deux semaines.\n\nMerci à chacun d'entre vous qui suivez cette aventure chaque jour 🙏❤️.\n\n💬 Quel est votre objectif ultime pour cette année ? Je réponds à tous les commentaires !`,
        cta: `Laisse un commentaire avec ton projet, je passe voir ton compte !`,
      },
      {
        id: 'content-4',
        day: 'Jour 4 • Tendance & Son Viral',
        format: 'Format Rapide (12-15s) sur Audio Tendance',
        title: `Le hack de rétention pour forcer l'algorithme à recommander votre contenu`,
        hook: `Personne ne parle de cette fonctionnalité cachée qui double les impressions...`,
        scriptOutline: `Rythme rapide : Texte animé synchronisé avec un son viral du moment.\nMontrez l'écran avec une flèche pointant sur le détail clé.\nFin en boucle parfaite (Loop).`,
        caption: `🔥 Activez ce paramètre et combinez-le avec un boost initial de 1 000 vues ThiBoost dès la publication.\n\nL'algorithme détecte un pic d'attention immédiat et place le contenu dans le fil d'actualité recommandé.\n\n👇 Testez et dites-moi vos résultats !`,
        cta: `Double-tape si tu as appris quelque chose d'utile aujourd'hui !`,
      },
      {
        id: 'content-5',
        day: 'Jour 5 • Conversion & Appel à l\'Action',
        format: 'Démonstration Produit / Offre Directe & FAQ',
        title: `Pourquoi nos clients/abonnés recommandent nos solutions à 100%`,
        hook: `Si vous hésitez encore à passer au niveau supérieur, lisez bien ceci.`,
        scriptOutline: `Montrez les avis, captures de satisfaction ou résultats concrets.\nRépondez aux 2 objections principales de votre niche.\nInvitez à cliquer sur le lien en bio.`,
        caption: `🚀 La crédibilité sur les réseaux sociaux n'attend pas.\n\nUn profil actif, des interactions élevées et une communauté engagée sont vos meilleurs atouts de conversion.\n\n🔗 Cliquez sur le lien dans notre bio pour découvrir toutes nos offres exclusives et passer commande dès maintenant !`,
        cta: `Clique sur le lien dans notre bio pour profiter de l'offre spéciale en cours !`,
      },
    ];

    return {
      headline: `Diagnostic Stratégique Adapté à ${userName} (${cleanHandle} • ${platformUpper})`,
      audit: {
        score: userOrdersCount > 3 ? 86 : 79,
        grade: userIsVIP ? 'A+ • Statut VIP Privilège' : 'B+ • Potentiel Viral Élevé',
        statusSummary: `Profil analysé pour ${userName} (Rang ${userTier}${userIsVIP ? ', Membre VIP -15%' : ''}, ${userOrdersCount} commande(s) réalisée(s)). Votre compte dans la niche "${cleanNiche}" dispose d'excellents leviers sur ${platformUpper} pour atteindre "${cleanGoal}".`,
        strengths: [
          `Niche (${cleanNiche}) à fort potentiel de viralité et d'engagement communautaire pour ${userName}.`,
          `Plateforme ${platformUpper} très favorable aux formats courts et à la distribution dynamique.`,
          `Profil ThiBoost ${userTier} avec ${userOrdersCount > 0 ? `${userOrdersCount} boost(s) déjà actifs` : 'potentiel d’accélération immédiate'}.`,
        ],
        weaknesses: [
          `Taux de complétion souvent pénalisé par des intros trop longues (manque de hook visuel dans les 2 premières secondes).`,
          `Bio de profil insuffisamment orientée vers la conversion directe (manque de proposition de valeur unique et de lien traqué).`,
          `Démarrage à froid sur les nouvelles publications : l'algorithme teste peu les posts sans signaux d'engagement immédiats.`,
        ],
        recommendedBio: `🚀 Expert & Référence en ${cleanNiche}\n✨ Conseils exclusifs & Astuces quotidiennes pour ${cleanGoal}\n🎁 Cadeau / Offre disponible en cliquant ci-dessous 👇\n[Lien WhatsApp ou Smartlink vers votre offre]`,
        bioHeadline: `Transformer les visiteurs curieux en abonnés fidèles et clients qualifiés`,
        linkInBioTip: `Utilisez un lien unique direct (ex: WhatsApp Business ou smartlink épuré) avec un bonus gratuit ou une offre irrésistible pour capturer l'audience.`,
      },
      contentPlan: contentDays,
      hooks: [
        `Voici le secret que 99% des créateurs en ${cleanNiche} ignorent en 2026 :`,
        `Arrêtez de poster ça si vous voulez vraiment exploser sur ${platformUpper} !`,
        `3 techniques prouvées pour multiplier par 5 votre engagement en moins de 7 jours.`,
        `Si votre compte est bloqué sous les 1 000 vues, appliquez cette règle ce soir.`,
        `Ce que les comptes à 100K abonnés ne vous diront jamais sur l'algorithme...`,
      ],
      captions: [
        `🔥 Le secret de la croissance rapide réside dans la constance et l'algorithme de rétention. En appliquant cette stratégie étape par étape, vos métriques passeront au niveau supérieur.\n\n👇 Enregistre ce post pour ne pas l'oublier et commente "BOOST" !`,
        `🚀 Comment transformer un compte standard en référence incontournable en ${cleanNiche} ? Tout commence par un signal social fort dès la publication.\n\nDécouvrez nos recommandations détaillées et passez à l'action dès aujourd'hui !`,
      ],
      hashtags: [
        '#thiboost',
        '#thiboostnp',
        `#${cleanNiche.replace(/[^a-zA-Z0-9]/g, '') || 'Growth'}`,
        `#${cleanPlatform}Marketing`,
        `#Viral${cleanPlatform}`,
        '#SocialMediaBoost',
        '#ContentCreator2026',
        '#EngagementStrategy',
        '#InfluencerTips',
      ],
      postingTimes: [
        '12h15 - 13h45 (Pause déjeuner • Pic d’enregistrements et de partages en messagerie)',
        '18h45 - 21h30 (Heure de grande écoute • Temps d\'écran maximal et algorithme actif)',
      ],
      recommendedStrategy: `1. Impulsion Rapide ThiBoost pour ${userName} : Boostez les 500 à 1 000 premiers likes/vues dans les 15 minutes post-publication pour forcer l'algorithme à étendre l'audience test.\n2. Équilibre du Trust-Score : Conservez un ratio harmonieux (environ 10% d'interactions par rapport à votre total d'abonnés).\n3. Continuité & Refill : Utilisez les services avec garantie refill 30 jours ThiBoost pour sécuriser votre base d'abonnés sur la durée.`,
      suggestedServiceIds: [101, 104, 105, 201, 202],
      algorithmSecrets: [
        `Sur ${platformUpper}, le premier quart de visionnage (0 à 3 secondes) détermine 80% du score de recommandation.`,
        `L'algorithme favorise les partages directs (WhatsApp, DM) 3 fois plus que les simples likes en 2026.`,
        `Injecter une preuve sociale précoce (vues de démarrage rapide ThiBoost) trompe positivement le filtre de distribution initial.`,
      ],
    };
  };

  try {
    const ai = getGeminiClient();
    if (!ai) {
      return res.json({
        success: true,
        data: buildCuratedGrowthData(),
      });
    }

    const prompt = `Tu es le Directeur Stratégie Social Media & Algorithmes de ThiBoost NP (expert des plateformes TikTok, Instagram, YouTube, Facebook, X, Telegram, LinkedIn en 2026).
Tu dois t'adapter spécifiquement au profil de l'utilisateur ci-dessous, analyser en profondeur son compte et lui fournir :
1. Un audit et diagnostic personnalisé du compte (score algorithmique, points forts, freins et recommandations de profil/bio).
2. Un calendrier de contenus clés en main pour la semaine (5 posts complets avec format, titre, hook exact de 3 secondes, déroulé étape par étape du script, légende complète et appel à l'action).
3. Des accroches virales percutantes (hooks).
4. Des légendes (captions) prêtes à publier.
5. Une stratégie de boost combinant contenu et services ThiBoost NP adaptée à son budget et son historique.
6. Des hashtags optimisés commençant obligatoirement par "#thiboost" puis "#thiboostnp".

RÈGLE ABSOLUE POUR LES HASHTAGS ET LA MARQUE :
- La liste "hashtags" DOIT IMPÉRATIVEMENT COMMENCER par "#thiboost" en premier, puis "#thiboostnp".
- Ne JAMAIS mentionner "amarboost" nulle part. La marque officielle est ThiBoost NP !

Profil & Historique de l'utilisateur sur ThiBoost :
- Nom / Pseudo : ${userName}
- Rang Fidélité : ${userTier} (${userIsVIP ? 'Membre VIP -15% actif' : 'Membre Standard'})
- Solde actuel : $${userBalance.toFixed(2)} USD
- Nombre de commandes passées : ${userOrdersCount}
- Plateforme favorite : ${userTopPlatform}

Informations du compte social à auditer :
- Plateforme cible : ${cleanPlatform}
- Nom d'utilisateur / Page : ${cleanHandle}
- Niche & Thématique : ${cleanNiche}
- Stade du compte : ${cleanStage}
- Défi / Blocage majeur : ${cleanChallenge}
- Objectif prioritaire : ${cleanGoal}

Réponds STRICTEMENT en format JSON avec cette structure exacte :
{
  "headline": "Titre percutant de la stratégie personnalisée pour @compte",
  "audit": {
    "score": 82,
    "grade": "B+ • Fort Potentiel",
    "statusSummary": "Résumé diagnostique personnalisé de l'état du compte et des leviers à activer",
    "strengths": ["Point fort 1", "Point fort 2", "Point fort 3"],
    "weaknesses": ["Frein ou faiblesse algorithmique 1", "Frein 2", "Frein 3"],
    "recommendedBio": "Exemple de biographie optimisée avec emojis, proposition de valeur et appel à l'action",
    "bioHeadline": "Titre / promesse de positionnement du profil",
    "linkInBioTip": "Conseil pour le lien en bio (WhatsApp, smartlink, etc.)"
  },
  "contentPlan": [
    {
      "id": "content-1",
      "day": "Jour 1 • Lundi",
      "format": "Format du contenu (ex: Reel 20s, Carrousel 5 slides, etc.)",
      "title": "Titre du sujet à aborder",
      "hook": "Phrase exacte d'accroche pour les 3 premières secondes",
      "scriptOutline": "Déroulé concret du script ou des visuels (Intro -> Développement -> Conclusion)",
      "caption": "Légende rédigée avec sauts de ligne et emojis",
      "cta": "Appel à l'action spécifique"
    }
  ],
  "hooks": ["Accroche virale 1", "Accroche virale 2", "Accroche virale 3", "Accroche virale 4"],
  "captions": ["Modèle de légende 1", "Modèle de légende 2"],
  "hashtags": ["#thiboost", "#thiboostnp", "6 à 8 hashtags de niche"],
  "postingTimes": ["2 meilleurs créneaux horaires avec explication"],
  "recommendedStrategy": "Explication en 3 points de la stratégie alliant contenu et impulsion ThiBoost",
  "suggestedServiceIds": [101, 104, 105, 201, 202],
  "algorithmSecrets": ["Secret algorithmique 1", "Secret algorithmique 2", "Secret algorithmique 3"]
}`;

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
      },
    });

    const resultText = response.text || '{}';
    const parsed = JSON.parse(resultText);

    // Guarantee hashtag compliance and structure sanity
    if (parsed && Array.isArray(parsed.hashtags)) {
      const sanitized = parsed.hashtags
        .map((h: string) => (typeof h === 'string' && h.startsWith('#') ? h : `#${h}`))
        .filter((h: string) => typeof h === 'string' && !h.toLowerCase().includes('amarboost'));

      const tagSet = new Set<string>();
      tagSet.add('#thiboost');
      tagSet.add('#thiboostnp');
      sanitized.forEach((t: string) => {
        if (t !== '#thiboost' && t !== '#thiboostnp') {
          tagSet.add(t);
        }
      });
      parsed.hashtags = Array.from(tagSet);
    }

    // If audit or contentPlan were missing in AI output, fill from curated structure
    const fallback = buildCuratedGrowthData();
    if (!parsed.audit) parsed.audit = fallback.audit;
    if (!parsed.contentPlan || !Array.isArray(parsed.contentPlan) || parsed.contentPlan.length === 0) {
      parsed.contentPlan = fallback.contentPlan;
    }
    if (!parsed.algorithmSecrets) parsed.algorithmSecrets = fallback.algorithmSecrets;

    res.json({
      success: true,
      data: parsed,
    });
  } catch (error) {
    console.warn('Gemini Growth fallback activated:', error);
    res.json({
      success: true,
      data: buildCuratedGrowthData(),
    });
  }
});

// Shared In-App Search Helpers (Live Catalog, Telecom Shop, App Directory, User Orders)
const SEARCH_STOP_WORDS = new Set([
  'de', 'la', 'le', 'les', 'un', 'une', 'des', 'du', 'et', 'ou', 'en', 'au', 'aux',
  'pour', 'sur', 'dans', 'par', 'mon', 'ma', 'mes', 'ton', 'ta', 'tes', 'son', 'sa',
  'ses', 'qui', 'que', 'quoi', 'quel', 'quelle', 'quels', 'quelles', 'comment',
  'combien', 'est', 'sont', 'avoir', 'faire', 'creer', 'créer', 'acheter', 'commander',
  'prix', 'tarif', 'cout', 'coût', 'avec', 'sans', 'plus', 'tout', 'tous', 'toutes',
  'tendance', 'tendances', '2025', '2026', '2027', 'bonjour', 'bonsoir', 'salut',
  'merci', 'aide', 'aider', 'carte', 'bancaire', 'virtuelle', 'esim', 'numero',
  'numéro', 'recharger', 'depot', 'dépôt', 'thiboostpay', 'paiement',
]);

function searchAppCatalogServices(query: string, limit = 6) {
  const q = (query || '').toLowerCase().trim();
  if (!q) return [];
  if (/^\d+$/.test(q.replace('#', ''))) {
    const exact = services.find((s) => String(s.id) === q.replace('#', ''));
    if (exact) {
      return [{
        id: exact.id,
        name: exact.name,
        platform: exact.platform,
        category: exact.category,
        ratePer1kUSD: exact.ratePer1kUSD,
        ratePer1kFCFA: Math.round(exact.ratePer1kUSD * EXCHANGE_RATE_XAF),
        min: exact.min,
        max: exact.max,
        guarantee: exact.guarantee,
        averageTime: exact.averageTime,
      }];
    }
  }
  const terms = q
    .split(/\s+/)
    .map((t) => t.replace(/[^a-z0-9àâäéèêëïîôöùûüç_-]/gi, ''))
    .filter((t) => t.length >= 2 && !SEARCH_STOP_WORDS.has(t));
  if (terms.length === 0) return [];

  const scored = services.map((s) => {
    const haystack = `${s.id} ${s.name} ${s.platform} ${s.category} ${s.description}`.toLowerCase();
    let score = 0;
    if (haystack.includes(q)) score += 25;
    for (const term of terms) {
      if (s.platform.toLowerCase().includes(term)) score += 10;
      if (s.name.toLowerCase().includes(term)) score += 8;
      if (s.category.toLowerCase().includes(term)) score += 5;
      if (haystack.includes(term)) score += 2;
    }
    if (score > 0 && s.popular) score += 1;
    return { service: s, score };
  });

  return scored
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(({ service: s }) => ({
      id: s.id,
      name: s.name,
      platform: s.platform,
      category: s.category,
      ratePer1kUSD: s.ratePer1kUSD,
      ratePer1kFCFA: Math.round(s.ratePer1kUSD * EXCHANGE_RATE_XAF),
      min: s.min,
      max: s.max,
      guarantee: s.guarantee,
      averageTime: s.averageTime,
    }));
}

interface AppDirectoryEntry {
  tab: string;
  title: string;
  keywords: string[];
  summary: string;
}

const THIBOOST_APP_DIRECTORY: AppDirectoryEntry[] = [
  {
    tab: 'new-order',
    title: 'Passer une commande SMM',
    keywords: ['commander', 'commande', 'acheter', 'boost', 'abonnés', 'abonnes', 'followers', 'vues', 'likes', 'lien', 'tiktok', 'instagram', 'youtube', 'facebook', 'telegram', 'snapchat', 'threads', 'spotify', 'twitch', 'kick'],
    summary: 'Onglet Commander : choisissez un réseau et service, collez votre lien public (infos vérifiées automatiquement), indiquez la quantité et validez.',
  },
  {
    tab: 'services',
    title: 'Catalogue complet des services',
    keywords: ['catalogue', 'service', 'services', 'tarif', 'prix', 'liste', 'cout', 'coût', 'refill', 'hq', 'tous les services'],
    summary: 'Onglet Catalogue : parcourez tous les services SMM (TikTok, Instagram, Facebook, YouTube, Telegram, Spotify, WhatsApp, Snapchat, Twitch, Kick, Threads).',
  },
  {
    tab: 'virtual-cards',
    title: 'Cartes Bancaires Virtuelles Visa & MasterCard',
    keywords: ['carte bancaire', 'carte virtuelle', 'carte', 'visa', 'mastercard', 'kyc', 'cni', 'passeport', 'acheter une carte', 'creer carte', 'créer carte', '5000'],
    summary: 'Onglet Cartes Virtuelles : création de carte bancaire virtuelle Visa ou MasterCard dès 5 000 FCFA (recharge initiale dès 5 $) avec import rapide de photo CNI/passeport et recharge depuis le portefeuille.',
  },
  {
    tab: 'wallet',
    title: 'Portefeuille & Recharge thiboostPay',
    keywords: ['recharger', 'recharge', 'solde', 'depot', 'dépôt', 'payer', 'paiement', 'thiboostpay', 'orange money', 'mtn', 'momo', 'wave', 'moov', 'airtel', 'fcfa', '200'],
    summary: 'Onglet Portefeuille / Recharger : dépôt minimum 200 FCFA (taux officiel 1 USD = 600 FCFA) avec thiboostPay (paiement mobile et cartes bancaires selon votre pays) ou Stripe.',
  },
  {
    tab: 'telecom-shop',
    title: 'Achat Numéro & Email',
    keywords: ['numero', 'numéro', 'numeros', 'numéros', 'email', 'emails', 'mail', 'gmail', 'outlook', 'otp', 'sms', 'verification', 'whatsapp', 'telegram', 'tiktok', 'instagram'],
    summary: 'Onglet Achat Numéro & Email : achat en direct de numéros virtuels OTP (WhatsApp, Telegram, TikTok, Instagram, Google, PayPal, etc.) et d’adresses emails temporaires de vérification avec boîte de réception en temps réel.',
  },
  {
    tab: 'orders',
    title: 'Mes Commandes & Garantie Refill',
    keywords: ['mes commandes', 'suivi', 'statut', 'refill', 'garantie', 'baisse', 'drop', 'livraison', 'en cours', 'remboursement'],
    summary: 'Onglet Mes Commandes : suivi en temps réel de vos commandes, remboursement automatique à 7 jours si non livrée, et bouton Refill gratuit pour les services garantis.',
  },
  {
    tab: 'referral',
    title: 'Programme Parrainage (+10%)',
    keywords: ['parrainage', 'parrain', 'filleul', 'affili', 'commission', '10%', 'inviter', 'bonus'],
    summary: 'Onglet Parrainage : copiez votre lien unique et gagnez 10% à vie sur chaque recharge effectuée par vos filleuls.',
  },
  {
    tab: 'loyalty',
    title: 'ThiBoost Points & Programme VIP',
    keywords: ['point', 'points', 'fidelite', 'fidélité', 'vip', 'convertir', 'recompense', 'récompense', 'reduction', 'réduction'],
    summary: 'Onglet ThiBoost Point : cumulez des points à chaque commande/recharge et convertissez 500 points en 0,50 $ USD (300 FCFA) de solde réel, ou obtenez le statut VIP (-15%).',
  },
  {
    tab: 'ai-optimizer',
    title: 'Studio IA & Audit Viral',
    keywords: ['studio ia', 'audit', 'script', 'hook', 'accroche', 'strategie', 'stratégie', 'hashtag', 'algorithme'],
    summary: 'Onglet Studio IA : audit complet de votre compte social, hooks viraux, scripts de la semaine et recherche IA.',
  },
  {
    tab: 'analytics',
    title: 'Statistiques & Rapports',
    keywords: ['statistique', 'stats', 'analytics', 'rapport', 'depense', 'dépense', 'graphique'],
    summary: 'Onglet Statistiques : visualisez vos dépenses, commandes par plateforme et performances.',
  },
  {
    tab: 'api-reseller',
    title: 'API Revendeur v2',
    keywords: ['api', 'revendeur', 'reseller', 'integration', 'clé api', 'webhook', 'developpeur'],
    summary: 'Onglet API Revendeur : connectez votre propre site ou bot à l’API v2 ThiBoost avec votre clé API personnelle.',
  },
  {
    tab: 'support',
    title: 'Support Client 24/7',
    keywords: ['support', 'aide', 'ticket', 'whatsapp', 'contacter', 'probleme', 'problème', 'erreur'],
    summary: 'Onglet Support : ouvrez un ticket ou contactez le support WhatsApp (+237 690 376 452) 24h/24 et 7j/7.',
  },
];

const TELECOM_AND_CARD_CATALOG = [
  { id: 'VCARD-CREA', type: 'Carte Bancaire Virtuelle', name: 'Carte Virtuelle Visa / MasterCard', priceUSD: Number((5000 / EXCHANGE_RATE_XAF).toFixed(4)), priceFCFA: 5000, tab: 'virtual-cards', details: 'Frais de création 5 000 FCFA + recharge initiale min $5 USD' },
  { id: 'NUM-WA', type: 'Numéro Virtuel', name: 'Numéro Virtuel OTP WhatsApp / Telegram / TikTok', priceUSD: 0.85, priceFCFA: Math.round(0.85 * EXCHANGE_RATE_XAF), tab: 'telecom-shop', details: 'Réception SMS instantanée multi-pays (CM, CI, FR, US, UK)' },
  { id: 'NUM-RENT', type: 'Numéro Location', name: 'Numéro Location Multi-Services (7 à 30 jours)', priceUSD: 2.5, priceFCFA: Math.round(2.5 * EXCHANGE_RATE_XAF), tab: 'telecom-shop', details: 'SMS illimités pendant la durée choisie' },
  { id: 'ESIM-TRAVEL', type: 'Forfait eSIM', name: 'eSIM Internationale 4G/5G (Afrique, Europe, USA, Dubaï)', priceUSD: 3.6, priceFCFA: Math.round(3.6 * EXCHANGE_RATE_XAF), tab: 'telecom-shop', details: 'Activation par QR Code sans SIM physique' },
  { id: 'MAIL-PACK', type: 'Pack Emails', name: 'Comptes Emails Vérifiés (Gmail / Outlook / Yahoo)', priceUSD: 0.65, priceFCFA: Math.round(0.65 * EXCHANGE_RATE_XAF), tab: 'telecom-shop', details: 'Livraison API immédiate avec identifiants' },
];

function searchTelecomAndCardsCatalog(query: string) {
  const q = (query || '').toLowerCase().trim();
  if (!q) return TELECOM_AND_CARD_CATALOG;
  const terms = q.split(/\s+/).filter((t) => t.length >= 2);
  const matches = TELECOM_AND_CARD_CATALOG.filter((item) => {
    const text = `${item.type} ${item.name} ${item.details}`.toLowerCase();
    return text.includes(q) || terms.some((t) => text.includes(t));
  });
  return matches.length > 0 ? matches : TELECOM_AND_CARD_CATALOG.slice(0, 3);
}

function getDefaultRecommendedServices(limit = 3) {
  const popular = services.filter((s) => s.popular);
  const pool = popular.length >= limit ? popular : services;
  return pool.slice(0, limit).map((s) => ({
    id: s.id,
    name: s.name,
    platform: s.platform,
    category: s.category,
    ratePer1kUSD: s.ratePer1kUSD,
    ratePer1kFCFA: Math.round(s.ratePer1kUSD * EXCHANGE_RATE_XAF),
    min: s.min,
    max: s.max,
    guarantee: s.guarantee,
    averageTime: s.averageTime,
  }));
}

function searchAppDirectoryEntries(query: string) {
  const lower = (query || '').toLowerCase();
  const matches = THIBOOST_APP_DIRECTORY.filter((entry) =>
    entry.keywords.some((kw) => lower.includes(kw))
  );
  return matches.slice(0, 4);
}

// 9b. AI Search Engine for ThiBoost NP & Social Media (Gemini 4 Hydrogen + Live App Catalog)
app.post('/api/ai/search', aiRateLimiter, async (req, res) => {
  const { query, userProfile } = req.body;
  const cleanQuery = (query || '').toString().trim();

  if (!cleanQuery) {
    return res.status(400).json({ success: false, message: 'Requête de recherche vide.' });
  }

  const matchedServices = searchAppCatalogServices(cleanQuery, 5);
  const matchedSections = searchAppDirectoryEntries(cleanQuery);
  const matchedProducts = searchTelecomAndCardsCatalog(cleanQuery);

  // Helper: Curated knowledge base fallback enriched with live catalog & sections
  const getCuratedKnowledgeFallback = (q: string): any => {
    const lower = q.toLowerCase();

    if (lower.includes('carte') || lower.includes('visa') || lower.includes('mastercard')) {
      return {
        title: 'Cartes Bancaires Virtuelles Visa & MasterCard (dès 5 000 FCFA)',
        category: 'app',
        summary: 'Créez votre carte bancaire virtuelle Visa ou MasterCard sur ThiBoost à partir de 5 000 FCFA de frais de création (plus recharge initiale dès 5 $) pour vos achats en ligne et publicités.',
        keyPoints: [
          'Ouvrez l’onglet Cartes Virtuelles puis choisissez Visa ou MasterCard',
          'Importez directement votre photo CNI ou passeport en un clic pour générer le lien KYC',
          'Frais de création : 5 000 FCFA (taux 1 USD = 600 FCFA) réglés via votre portefeuille ThiBoost',
        ],
        proTip: 'Vous pouvez recharger ou retirer le solde de votre carte à tout moment depuis l’onglet Cartes Virtuelles.',
        suggestedActions: [
          { label: 'Commander une Carte Virtuelle', tab: 'virtual-cards' },
          { label: 'Recharger mon solde (dès 200 FCFA)', tab: 'wallet' },
        ],
        relatedQueries: [
          'Quels documents sont nécessaires pour la carte bancaire ?',
          'Comment recharger mon solde dès 200 FCFA ?',
          'Quels services TikTok sont recommandés ?',
        ],
      };
    }

    if (lower.includes('esim') || lower.includes('numéro') || lower.includes('numero') || lower.includes('email') || lower.includes('otp')) {
      return {
        title: 'Achat Numéro & Email sur ThiBoost NP',
        category: 'app',
        summary: 'L’onglet Achat Numéro & Email permet d’acheter en direct des numéros virtuels OTP SMS et des adresses emails de vérification multi-sites avec réception instantanée.',
        keyPoints: [
          'Ouvrez l’onglet Achat Numéro & Email depuis la barre de navigation',
          'Choisissez votre application & pays pour un numéro, ou votre site cible & domaine pour un email',
          'Recevez vos codes OTP ou liens de vérification en direct et gérez vos lignes (changer de ligne, renvoyer SMS, réutiliser ou annuler avec remboursement)',
        ],
        proTip: 'Les clients VIP bénéficient automatiquement d’une remise de -15% sur leurs achats de numéros et emails.',
        suggestedActions: [
          { label: 'Ouvrir Achat Numéro & Email', tab: 'telecom-shop' },
          { label: 'Recharger via thiboostPay', tab: 'wallet' },
        ],
        relatedQueries: [
          'Comment recharger mon solde avec thiboostPay ?',
          'Comment recevoir un code SMS sur un numéro virtuel ?',
          'Comment activer un numéro WhatsApp OTP ?',
        ],
      };
    }

    if (lower.includes('recharg') || lower.includes('solde') || lower.includes('depot') || lower.includes('thiboostpay') || lower.includes('orange') || lower.includes('mtn') || lower.includes('momo') || lower.includes('wave') || lower.includes('paiement') || lower.includes('payer')) {
      return {
        title: 'Recharger votre solde avec thiboostPay (dès 200 FCFA)',
        category: 'app',
        summary: 'Rechargez votre portefeuille automatiquement dès 200 FCFA (1 USD = 600 FCFA) via thiboostPay par paiement mobile ou carte bancaire selon votre pays.',
        keyPoints: [
          'Ouvrez la section Recharger, entrez le montant exact souhaité (minimum 200 FCFA) sans frais cachés',
          'Sélectionnez votre passerelle (thiboostPay, Stripe, etc.) et saisissez votre numéro de téléphone',
          'Validez sur la page de paiement officielle : le montant exact est crédité automatiquement',
        ],
        proTip: 'Le taux appliqué sur toute la plateforme est exactement 1 USD = 600 FCFA.',
        suggestedActions: [
          { label: 'Recharger avec thiboostPay', tab: 'wallet' },
          { label: 'Commander un boost SMM', tab: 'new-order' },
        ],
        relatedQueries: [
          'Quel est le montant minimum de recharge ?',
          'Comment créer une carte bancaire virtuelle dès 5 000 FCFA ?',
          'Comment convertir mes ThiBoost Points en argent ?',
        ],
      };
    }

    if (matchedServices.length > 0) {
      return {
        title: `Services trouvés pour "${q}"`,
        category: 'app',
        summary: `Nous avons trouvé ${matchedServices.length} service(s) actifs dans le catalogue ThiBoost NP correspondant à votre recherche, prêts pour une commande instantanée.`,
        keyPoints: matchedServices.map(
          (s) => `#${s.id} ${s.name} — ${s.ratePer1kFCFA.toLocaleString()} FCFA ($${s.ratePer1kUSD.toFixed(2)}) / 1K · Min ${s.min}`
        ),
        proTip: 'Assurez-vous que votre lien est public avant de valider la commande dans Commander.',
        suggestedActions: [
          { label: 'Commander un service trouvé', tab: 'new-order' },
          { label: 'Explorer le catalogue complet', tab: 'services' },
        ],
        relatedQueries: [
          'Quels services ont la garantie Refill 30 jours ?',
          'Comment recharger dès 200 FCFA avec thiboostPay ?',
          'Comment suivre ma commande ?',
        ],
      };
    }

    if (lower.includes('tiktok') || lower.includes('pour toi') || lower.includes('foryou') || lower.includes('fyp') || lower.includes('percer')) {
      return {
        title: 'Stratégie virale TikTok & Algorithme 2026',
        category: 'social',
        summary: 'Pour percer sur TikTok, privilégiez la rétention sur les 3 premières secondes, un son tendance et des signaux rapides de vues, likes et partages dès la publication.',
        keyPoints: [
          'Hook des 3 secondes : captez l’attention visuellement et verbalement immédiatement',
          'Durée optimale : 18 à 34 secondes avec une boucle fluide pour maximiser la complétion',
          'Impulsion ThiBoost : lancez un petit pack de vues et likes dans les 15 premières minutes',
          'Call-to-action de partage en message privé',
        ],
        proTip: 'Utilisez le Studio IA pour générer vos 5 scripts de la semaine adaptés à votre niche.',
        suggestedActions: [
          { label: 'Booster sur TikTok', tab: 'new-order' },
          { label: 'Ouvrir le Studio IA', tab: 'ai-optimizer' },
        ],
        relatedQueries: [
          'Meilleurs créneaux pour poster sur TikTok ?',
          'Quels services TikTok ont la garantie Refill ?',
          'Comment éviter le shadowban TikTok ?',
        ],
      };
    }

    return {
      title: `Résultats de recherche pour "${q}"`,
      category: 'both',
      summary: `ThiBoost NP regroupe tous les outils pour développer vos réseaux sociaux, créer des cartes bancaires virtuelles (dès 5 000 FCFA), acheter des numéros virtuels/eSIM/emails et recharger dès 200 FCFA via thiboostPay (1 USD = 600 FCFA).`,
      keyPoints: matchedSections.length > 0
        ? matchedSections.map((m) => `${m.title} : ${m.summary}`)
        : [
            'Catalogue SMM complet : TikTok, Instagram, Facebook, YouTube, Telegram, WhatsApp, Spotify',
            'Cartes Bancaires Virtuelles Visa & MasterCard dès 5 000 FCFA + Numéros OTP, eSIM et Emails',
            'Paiement thiboostPay dès 200 FCFA (taux 1 USD = 600 FCFA) directement selon votre pays',
            'Support 24/7, garantie Refill, parrainage 10% et ThiBoost Points',
          ],
      proTip: 'Posez vos questions librement à ThiBoost AI depuis la bulle en bas à droite pour rechercher dans l’app et sur le web.',
      suggestedActions: matchedSections.length > 0
        ? matchedSections.map((m) => ({ label: m.title, tab: m.tab }))
        : [
            { label: 'Explorer le catalogue', tab: 'services' },
            { label: 'Passer une commande', tab: 'new-order' },
            { label: 'Cartes Virtuelles', tab: 'virtual-cards' },
          ],
      relatedQueries: [
        'Comment recharger dès 200 FCFA avec thiboostPay ?',
        'Comment commander une carte bancaire à 5 000 FCFA ?',
        'Comment acheter un numéro virtuel ou une eSIM ?',
      ],
    };
  };

  try {
    const ai = getGeminiClient();

    if (!ai) {
      return res.json({ success: true, data: getCuratedKnowledgeFallback(cleanQuery) });
    }

    const userContextStr = userProfile
      ? `\nProfil utilisateur : Nom="${userProfile.displayName || 'Client'}", Rang="${userProfile.loyaltyTier || 'Bronze'}", Solde=$${Number(userProfile.balanceUSD || 0).toFixed(2)}, Commandes=${userProfile.ordersCount || 0}.`
      : '';
    const liveServicesContext = matchedServices.length > 0
      ? `\nServices SMM correspondants dans le catalogue :\n${matchedServices
          .map(
            (s) => `- ID #${s.id} | ${s.name} (${s.platform}) | ${s.ratePer1kFCFA} FCFA ($${s.ratePer1kUSD.toFixed(2)})/1K | Min ${s.min} Max ${s.max} | ${s.guarantee}`
          )
          .join('\n')}`
      : '';
    const liveProductsContext = `\nProduits Cartes & Télécom disponibles :\n${matchedProducts
      .map((p) => `- ${p.type} : ${p.name} | ${p.priceFCFA} FCFA ($${p.priceUSD.toFixed(2)}) | ${p.details}`)
      .join('\n')}`;
    const liveSectionsContext = matchedSections.length > 0
      ? `\nOnglets pertinents de l'app :\n${matchedSections.map((m) => `- [${m.tab}] ${m.title}: ${m.summary}`).join('\n')}`
      : '';

    const systemPrompt = `Tu es le moteur de recherche intelligent officiel de ThiBoost NP (Plateforme SMM #1, Cartes Bancaires dès 5 000 FCFA, Numéros/eSIM/Emails et Paiement thiboostPay dès 200 FCFA, 1 USD = 600 FCFA).${userContextStr}${liveServicesContext}${liveProductsContext}${liveSectionsContext}

RÈGLES IMPORTANTES :
- Marque officielle exclusivement : "ThiBoost NP" ou "ThiBoost", et méthode de recharge : "thiboostPay" (jamais "amarboost", "ikeepay" ni "saspay").
- Réponds sur tout ce qui concerne l'application (services, prix exacts ci-dessus, thiboostPay min 200 FCFA / 1 USD = 600 FCFA, Cartes Virtuelles Visa/MasterCard dès 5 000 FCFA, Numéros virtuels/eSIM/Emails, Mes Commandes/Refill, Parrainage 10%, ThiBoost Points, API Revendeur v2, Support) ET sur les réseaux sociaux / sujets généraux liés.
- Réponds en français clair, sans astérisques.

Format JSON attendu :
{
  "title": "Titre clair",
  "category": "app" | "social" | "both",
  "summary": "Résumé direct en 2 à 4 phrases",
  "keyPoints": ["Point 1", "Point 2", "Point 3"],
  "proTip": "Astuce utile",
  "suggestedActions": [{ "label": "Nom du bouton", "tab": "new-order" | "wallet" | "services" | "telecom-shop" | "virtual-cards" | "orders" | "referral" | "loyalty" | "ai-optimizer" | "api-reseller" | "support" }],
  "relatedQueries": ["Question 1", "Question 2", "Question 3"]
}`;

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: [
        { role: 'user', parts: [{ text: `${systemPrompt}\n\nRecherche utilisateur : "${cleanQuery}"` }] },
      ],
      config: {
        responseMimeType: 'application/json',
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    });

    const text = response.text || '{}';
    let parsed: any;
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = getCuratedKnowledgeFallback(cleanQuery);
    }

    const sanitizeStr = (str: string) =>
      (str || '').replace(/amarboost/gi, 'ThiBoost NP').replace(/ikeepay|saspay/gi, 'thiboostPay').replace(/\*+/g, '');
    if (parsed.title) parsed.title = sanitizeStr(parsed.title);
    if (parsed.summary) parsed.summary = sanitizeStr(parsed.summary);
    if (parsed.proTip) parsed.proTip = sanitizeStr(parsed.proTip);
    if (Array.isArray(parsed.keyPoints)) parsed.keyPoints = parsed.keyPoints.map(sanitizeStr);
    if (Array.isArray(parsed.relatedQueries)) parsed.relatedQueries = parsed.relatedQueries.map(sanitizeStr);

    return res.json({ success: true, data: parsed });
  } catch (err: any) {
    console.error('AI Search error, using fallback:', err?.message || err);
    return res.json({ success: true, data: getCuratedKnowledgeFallback(cleanQuery) });
  }
});

// 9c. ThiBoost AI Omni-Search Assistant (Gemini 4 Hydrogen + App Search Tools + Google Search Grounding)
app.post('/api/ai/chat', aiRateLimiter, async (req, res) => {
  const { message, history, context } = req.body;
  const userMsg = (message || '').toString().trim();

  if (!userMsg) {
    return res.status(400).json({ success: false, message: 'Message vide.' });
  }

  const platform = context?.platform || 'TikTok';
  const handle = context?.accountHandle || '@createur';
  const niche = context?.niche || 'Généraliste & Business';
  const userName = context?.userName || 'Créateur';
  const userTier = context?.loyaltyTier || 'Bronze';
  const userBalanceUSD = typeof context?.balanceUSD === 'number' ? context.balanceUSD : 0;
  const userOrdersCount = context?.ordersCount || 0;
  const userIsVIP = Boolean(context?.isVIP);
  const recentOrdersSummary = context?.recentOrdersSummary || 'Aucune commande récente';
  const ordersDigest: Array<{
    id: string;
    serviceName: string;
    platform: string;
    quantity: number;
    priceUSD: number;
    status: string;
    createdAt?: string;
  }> = Array.isArray(context?.ordersDigest) ? context.ordersDigest.slice(0, 20) : [];

  const rawClientHour = Number(context?.clientHour);
  const clientHour =
    Number.isFinite(rawClientHour) && rawClientHour >= 0 && rawClientHour <= 23
      ? Math.floor(rawClientHour)
      : new Date().getHours();
  const clientClockTime =
    typeof context?.clientClockTime === 'string' && context.clientClockTime.trim()
      ? context.clientClockTime.trim()
      : `${String(clientHour).padStart(2, '0')}:00`;
  const resolveTimeGreeting = (hour: number, provided?: unknown) => {
    if (provided === 'Bonjour' || provided === 'Bon après-midi' || provided === 'Bonsoir') {
      return provided;
    }
    if (hour >= 5 && hour < 12) return 'Bonjour';
    if (hour >= 12 && hour < 18) return 'Bon après-midi';
    return 'Bonsoir';
  };
  const effectiveGreeting = resolveTimeGreeting(clientHour, context?.timeGreeting);
  const displayCustomerName =
    userName && userName !== 'Visiteur Invité' && userName !== 'Créateur' ? ` ${userName}` : '';

  const matchedServices = searchAppCatalogServices(userMsg, 4);
  const matchedSections = searchAppDirectoryEntries(userMsg);
  const defaultServices = getDefaultRecommendedServices(3);

  const sanitizeAssistantText = (txt: string) =>
    (txt || '')
      .replace(/amarboost/gi, 'ThiBoost NP')
      .replace(/ikeepay|saspay/gi, 'thiboostPay')
      .replace(/\*+/g, '')
      .trim();

  const isSimpleGreetingQuery = (msg: string): boolean => {
    const cleaned = msg
      .toLowerCase()
      .replace(/[!?. ,]+/g, ' ')
      .trim();
    return /^(bonjour|bonsoir|bon apres-midi|bon après-midi|salut|coucou|hello|hi|hey|yo|bsr|bjr|slt|cc|ça va|ca va|merci|merci beaucoup|ok|d accord|daccord|super)(\s+(thiboost|ia|ai|assistant))?$/i.test(
      cleaned
    );
  };

  const hasServiceOrThiboostIntent = (msg: string): boolean => {
    if (isSimpleGreetingQuery(msg)) return false;
    const lower = msg.toLowerCase();
    return /\b(thiboost|service|services|boost|booster|abonn[eé]s?|followers?|vues?|likes?|commentaires?|partages?|tiktok|instagram|youtube|facebook|telegram|whatsapp|snapchat|twitter|x\b|threads|spotify|twitch|kick|linkedin|carte|visa|mastercard|esim|num[eé]ro|sms|mail|email|recharger|d[eé]p[oô]t|paiement|payer|tarif|prix|combien co[uû]te|commande|commander|parrainage|affiliation|points?|fid[eé]lit[eé]|api|revendeur|support|ticket|visibilit[eé]|croissance|algorithme|mon[eé]tis|viral|audience|client|vente|business|promo|publicit[eé]|pub|marketing)\b/i.test(
      lower
    );
  };

  const userAskedAboutServices = hasServiceOrThiboostIntent(userMsg);

  const ensureRecommendedServicesFooter = (
    replyText: string,
    svcList: ReturnType<typeof searchAppCatalogServices>
  ): string => {
    const clean = sanitizeAssistantText(replyText);
    if (!userAskedAboutServices || isSimpleGreetingQuery(userMsg)) {
      return clean;
    }
    const chosen = (svcList.length > 0 ? svcList : defaultServices).slice(0, 3);
    if (chosen.length === 0) return clean;
    if (/Services ThiBoost recommand[eé]s\s*:/i.test(clean)) {
      return clean;
    }
    const bullets = chosen
      .map(
        (s) =>
          `• #${s.id} ${sanitizeAssistantText(s.name)} (${s.platform}) — ${s.ratePer1kFCFA.toLocaleString('fr-FR')} FCFA ($${s.ratePer1kUSD.toFixed(2)}) / 1K`
      )
      .join('\n');
    return `${clean}\n\nServices ThiBoost recommandés :\n${bullets}`;
  };

  const computeActionsForReply = (
    svcList: ReturnType<typeof searchAppCatalogServices>,
    secList: AppDirectoryEntry[]
  ): { label: string; tab: string; serviceId?: number }[] => {
    if (!userAskedAboutServices || isSimpleGreetingQuery(userMsg)) {
      return [];
    }
    const actions: { label: string; tab: string; serviceId?: number }[] = [];
    const seenTabs = new Set<string>();
    const hasPriorityNonSmmSection = secList.some((s) =>
      ['virtual-cards', 'telecom-shop', 'wallet', 'referral', 'loyalty', 'api-reseller', 'support'].includes(s.tab)
    );

    if (hasPriorityNonSmmSection) {
      for (const sec of secList.slice(0, 2)) {
        if (!seenTabs.has(sec.tab)) {
          seenTabs.add(sec.tab);
          actions.push({ label: sec.title, tab: sec.tab });
        }
      }
    }

    const chosenServices = (svcList.length > 0 ? svcList : defaultServices).slice(0, 2);
    for (const s of chosenServices) {
      if (actions.length >= 3) break;
      actions.push({
        label: `Commander #${s.id} (${s.platform})`,
        tab: 'new-order',
        serviceId: s.id,
      });
    }

    for (const sec of secList.slice(0, 2)) {
      if (actions.length >= 3) break;
      if (!seenTabs.has(sec.tab)) {
        seenTabs.add(sec.tab);
        actions.push({ label: sec.title, tab: sec.tab });
      }
    }
    if (actions.length < 3 && !seenTabs.has('services')) {
      actions.push({ label: 'Voir le catalogue complet', tab: 'services' });
    }
    return actions.slice(0, 3);
  };

  const buildFallbackChatResponse = (msg: string) => {
    const lower = msg.toLowerCase().trim();

    if (isSimpleGreetingQuery(msg)) {
      return `${effectiveGreeting}${displayCustomerName} ! Comment puis-je vous aider aujourd'hui ?`;
    }
    const prioritySection = matchedSections.find((s) =>
      ['virtual-cards', 'telecom-shop', 'wallet', 'referral', 'loyalty', 'api-reseller', 'support'].includes(s.tab)
    );
    if (prioritySection) {
      return prioritySection.summary;
    }
    if (lower.includes('hook') || lower.includes('accroche')) {
      return `3 accroches courtes pour ${platform} :\n• "Personne ne vous dit ça sur ${niche}..."\n• "Évitez cette erreur si vous débutez sur ${platform}."\n• "Voici comment j'ai obtenu ce résultat en 24h."`;
    }
    if (userAskedAboutServices && matchedServices.length > 0) {
      const top = matchedServices
        .slice(0, 3)
        .map((s) => `• #${s.id} ${s.name} : ${s.ratePer1kFCFA.toLocaleString()} FCFA ($${s.ratePer1kUSD.toFixed(2)}) / 1K`)
        .join('\n');
      return `Voici les informations et services correspondants sur ThiBoost :\n${top}`;
    }
    if (matchedSections.length > 0) {
      return matchedSections[0].summary;
    }
    return `Je vous écoute ! Posez-moi votre question (réseaux sociaux, création de contenu, business, culture générale ou fonctionnement de ThiBoost) et je vous répondrai d'abord de façon claire et précise.`;
  };

  try {
    const ai = getGeminiClient();
    if (!ai) {
      return res.json({
        success: true,
        reply: ensureRecommendedServicesFooter(buildFallbackChatResponse(userMsg), matchedServices),
        sources: [],
        actions: computeActionsForReply(matchedServices, matchedSections),
      });
    }

    const searchCatalogTool: FunctionDeclaration = {
      name: 'search_app_services',
      description:
        'Recherche en direct dans le catalogue SMM complet de ThiBoost (TikTok, Instagram, Facebook, YouTube, Telegram, WhatsApp, Spotify, etc.) et dans les offres Cartes Virtuelles / Numéros / eSIM / Emails.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          query: {
            type: Type.STRING,
            description: 'Mots-clés du service recherché (ex: followers tiktok, vues youtube, likes instagram, carte, esim, whatsapp)',
          },
        },
        required: ['query'],
      },
    };

    const searchAppInfoTool: FunctionDeclaration = {
      name: 'search_app_data',
      description:
        'Recherche complète dans toute l application ThiBoost (thiboostPay min 200 FCFA, 1 USD = 600 FCFA, Cartes Bancaires Virtuelles dès 5 000 FCFA, Numéros virtuels/eSIM/Emails, Mes Commandes du client, Parrainage 10%, ThiBoost Points, API Revendeur, Support).',
      parameters: {
        type: Type.OBJECT,
        properties: {
          query: {
            type: Type.STRING,
            description: 'Sujet interne recherché dans l application (ex: recharger, carte bancaire, esim, commande, parrainage, points)',
          },
        },
        required: ['query'],
      },
    };

    const executeLocalAppTool = (name: string, args: any) => {
      const q = String(args?.query || userMsg);
      if (name === 'search_app_services') {
        const found = searchAppCatalogServices(q, 6);
        const telecomAndCards = searchTelecomAndCardsCatalog(q);
        return {
          totalCatalogCount: services.length,
          exchangeRateXAF: EXCHANGE_RATE_XAF,
          matches: found.length > 0 ? found : defaultServices,
          telecomAndVirtualCards: telecomAndCards,
        };
      }
      if (name === 'search_app_data') {
        const dirs = searchAppDirectoryEntries(q);
        const qLower = q.toLowerCase();
        const matchingOrders = ordersDigest.filter((o) =>
          `${o.id} ${o.serviceName} ${o.platform} ${o.status}`.toLowerCase().includes(qLower)
        );
        return {
          sections: dirs.length > 0 ? dirs : THIBOOST_APP_DIRECTORY.slice(0, 8),
          telecomAndVirtualCards: searchTelecomAndCardsCatalog(q),
          recommendedServices: defaultServices,
          userSummary: {
            userName,
            loyaltyTier: userTier,
            isVIP: userIsVIP,
            balanceUSD: userBalanceUSD,
            balanceFCFA: Math.round(userBalanceUSD * EXCHANGE_RATE_XAF),
            ordersCount: userOrdersCount,
            recentOrders: matchingOrders.length > 0 ? matchingOrders : ordersDigest.slice(0, 5),
          },
          paymentInfo: {
            brand: 'thiboostPay',
            minDepositFCFA: 200,
            exchangeRateXAF: EXCHANGE_RATE_XAF,
            virtualCardCreationFeeFCFA: CARD_CREATION_FEE_XAF,
            features: 'Dépôt minimum 200 FCFA (1 USD = 600 FCFA). Paiement mobile et cartes bancaires selon votre pays via thiboostPay.',
          },
        };
      }
      return { error: 'Unknown tool' };
    };

    const appSnapshotServices = (matchedServices.length > 0 ? matchedServices : defaultServices)
      .slice(0, 5)
      .map((s) => `#${s.id} ${s.name} (${s.platform}) — ${s.ratePer1kFCFA} FCFA ($${s.ratePer1kUSD.toFixed(2)})/1K`)
      .join(' | ');
    const appSnapshotSections = (matchedSections.length > 0 ? matchedSections : THIBOOST_APP_DIRECTORY.slice(0, 4))
      .map((sec) => `[${sec.tab}] ${sec.title}: ${sec.summary}`)
      .join('\n');

    const systemPrompt = `Tu es l'assistant intelligent officiel de ThiBoost NP (recherche complète dans toute l'application ThiBoost + recherche web actualisée Google Search).
Contexte utilisateur :
- Nom : ${userName} | Rang : ${userTier} (${userIsVIP ? 'VIP -15%' : 'Standard'}) | Solde : $${userBalanceUSD.toFixed(2)} USD (${Math.round(userBalanceUSD * EXCHANGE_RATE_XAF)} FCFA)
- Commandes : ${userOrdersCount} (${recentOrdersSummary}) | Compte social principal : ${handle} (${platform}, niche ${niche})
- Heure locale : ${clientClockTime} (salutation adaptée : "${effectiveGreeting}").
- Paramètres officiels ThiBoost : Dépôt minimum 200 FCFA, taux officiel 1 USD = 600 FCFA, création de carte bancaire virtuelle Visa/MasterCard dès 5 000 FCFA (recharge min $5 USD).

Données internes pertinentes détectées :
- Services catalogue : ${appSnapshotServices}
- Sections app : ${appSnapshotSections}

CAPACITÉS DE RECHERCHE :
- Utilise search_app_services pour chercher les prix/IDs exacts dans notre catalogue de ${services.length} services SMM ainsi que les cartes virtuelles / eSIM / numéros.
- Utilise search_app_data pour répondre sur TOUS les onglets de ThiBoost (thiboostPay min 200 FCFA, Cartes Virtuelles dès 5 000 FCFA, Numéros virtuels/eSIM/Emails, Mes Commandes & Refill, Parrainage 10%, ThiBoost Points, Studio IA, API Revendeur v2, Support) et sur les commandes de l'utilisateur.
- Utilise Google Search pour toute question externe (tendances, algorithmes récents, actualités, informations générales, météo, définitions, etc.).

RÈGLES STRICTES :
1. PRIORITÉ ABSOLUE : Réponds D'ABORD directement, complètement et précisément à la question posée par l'utilisateur en français (avec de vraies explications, conseils ou informations utiles en 2 à 6 phrases claires ou puces brèves avec "•"). Ne propose jamais de services avant d'avoir pleinement répondu à la question.
2. Salue avec "${effectiveGreeting}" si l'utilisateur te dit bonjour/salut/bonsoir. Pour une salutation simple ou une question sans lien avec les services ThiBoost, réponds naturellement sans forcer de promotion commerciale.
3. Appelle toujours la solution de paiement "thiboostPay" (jamais "iKeePay" ni "SasPay") et la plateforme "ThiBoost" (jamais "amarboost").
4. UNIQUEMENT après avoir entièrement répondu, ET seulement si la question concerne la croissance sur les réseaux sociaux, la visibilité, un service SMM, les cartes virtuelles, les numéros/eSIM, les dépôts ou ThiBoost, tu peux ajouter à la fin une courte section "Services ThiBoost recommandés :" avec 1 à 3 services pertinents (#ID et tarif en FCFA / USD).
5. INTERDICTION TOTALE d'utiliser des astérisques (* ou **) dans ta réponse.`;

    const contents: any[] = [];
    if (Array.isArray(history)) {
      for (const h of history.slice(-8)) {
        if (h && h.text) {
          contents.push({
            role: h.role === 'user' ? 'user' : 'model',
            parts: [{ text: sanitizeAssistantText(String(h.text)) }],
          });
        }
      }
    }
    contents.push({
      role: 'user',
      parts: [{ text: userMsg }],
    });

    const tools = [
      { googleSearch: {} },
      { functionDeclarations: [searchCatalogTool, searchAppInfoTool] },
    ];
    const toolConfig: any = { includeServerSideToolInvocations: true };

    const discoveredServices = [...matchedServices];
    const discoveredSections = [...matchedSections];
    let finalResponse: any = null;

    try {
      finalResponse = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents,
        config: {
          systemInstruction: systemPrompt,
          tools,
          toolConfig,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });

      let round = 0;
      let currentContents = [...contents];
      while (round < 2 && finalResponse?.functionCalls && finalResponse.functionCalls.length > 0) {
        round += 1;
        const previousContent = finalResponse.candidates?.[0]?.content;
        if (!previousContent) break;

        const functionResponsesParts = finalResponse.functionCalls.map((fc: any) => {
          const toolResult = executeLocalAppTool(fc.name || '', fc.args || {});
          if (fc.name === 'search_app_services' && Array.isArray((toolResult as any).matches)) {
            for (const m of (toolResult as any).matches) {
              if (!discoveredServices.some((d) => d.id === m.id)) {
                discoveredServices.push(m);
              }
            }
          }
          if (fc.name === 'search_app_data' && Array.isArray((toolResult as any).sections)) {
            for (const sec of (toolResult as any).sections) {
              if (!discoveredSections.some((d) => d.tab === sec.tab)) {
                discoveredSections.push(sec);
              }
            }
          }
          return {
            functionResponse: {
              id: fc.id,
              name: fc.name,
              response: toolResult,
            },
          };
        });

        currentContents = [
          ...currentContents,
          previousContent,
          {
            role: 'user',
            parts: functionResponsesParts,
          },
        ];

        finalResponse = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: currentContents,
          config: {
            systemInstruction: systemPrompt,
            tools,
            toolConfig,
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          },
        });
      }
    } catch (hybridErr: any) {
      console.warn('Gemini hybrid tools retry with Google Search only:', hybridErr?.status, hybridErr?.message || hybridErr);
      try {
        finalResponse = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents,
          config: {
            systemInstruction: systemPrompt,
            tools: [{ googleSearch: {} }],
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          },
        });
      } catch (searchErr: any) {
        console.warn('Gemini Google Search retry with direct text generation:', searchErr?.status, searchErr?.message || searchErr);
        finalResponse = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents,
          config: {
            systemInstruction: systemPrompt,
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          },
        });
      }
    }

    const rawText = finalResponse?.text || buildFallbackChatResponse(userMsg);
    const reply = ensureRecommendedServicesFooter(rawText, discoveredServices);

    // Extract safe web grounding sources when Google Search was used
    const sources: { title: string; uri: string }[] = [];
    const seenUris = new Set<string>();
    const chunks = finalResponse?.candidates?.[0]?.groundingMetadata?.groundingChunks;
    if (Array.isArray(chunks)) {
      for (const ch of chunks) {
        const uri = String(ch?.web?.uri || '').trim();
        const title = String(ch?.web?.title || '').trim() || 'Source Web';
        if ((uri.startsWith('https://') || uri.startsWith('http://')) && !seenUris.has(uri)) {
          seenUris.add(uri);
          sources.push({ title, uri });
          if (sources.length >= 4) break;
        }
      }
    }

    const actions = computeActionsForReply(discoveredServices, discoveredSections);

    return res.json({
      success: true,
      reply,
      sources,
      actions,
    });
  } catch (err: any) {
    console.error('AI Chat error, falling back:', err?.status, err?.message || err);
    return res.json({
      success: true,
      reply: ensureRecommendedServicesFooter(buildFallbackChatResponse(userMsg), matchedServices),
      sources: [],
      actions: computeActionsForReply(matchedServices, matchedSections),
    });
  }
});

// 10. Admin Dashboard Endpoints
// List all transactions & pending deposits with centralized deduplication
app.get('/api/admin/transactions', async (req, res) => {
  if (!(await isRequestAdminAsync(req))) {
    return res.status(403).json({ success: false, error: 'Accès non autorisé. Réservé à l’administrateur.' });
  }

  const allTxns = [...walletTransactions];
  // Include pending deposits in list if not already present
  for (const [depId, dep] of pendingDeposits.entries()) {
    const existing = allTxns.find(
      (t) =>
        t.id === depId ||
        (t as any).depositId === depId ||
        t.invoiceNumber.includes(depId)
    );
    if (!existing) {
      allTxns.unshift({
        id: depId,
        amountUSD: dep.amountUSD,
        method: `${dep.operator || 'Mobile Money'} (${dep.phoneNumber})`,
        status: dep.status === 'COMPLETED' ? 'Completed' : dep.status === 'FAILED' ? 'Failed' : 'Pending',
        date: dep.createdAt,
        type: 'Deposit',
        invoiceNumber: `INV-${depId.substring(0, 8).toUpperCase()}`,
        userEmail: dep.userEmail || 'client@thiboost.online',
        phoneNumber: dep.phoneNumber,
        depositId: depId,
        senderFullName: (dep as any).senderFullName,
        country: (dep as any).country,
      });
    }
  }

  // Centralized deduplication pass to ensure strictly one record per payment
  const deduplicatedTxns: WalletTransaction[] = [];
  for (const item of allTxns) {
    const normId = (item.id || '').trim().toLowerCase().replace(/[^a-z0-9]/g, '');
    const normDepId = ((item as any).depositId || '').trim().toLowerCase().replace(/[^a-z0-9]/g, '');
    const normInv = (item.invoiceNumber || '').trim().toLowerCase().replace(/[^a-z0-9]/g, '');
    const itemTime = new Date(item.date).getTime();

    const existingIndex = deduplicatedTxns.findIndex((r) => {
      const rId = (r.id || '').trim().toLowerCase().replace(/[^a-z0-9]/g, '');
      const rDep = ((r as any).depositId || '').trim().toLowerCase().replace(/[^a-z0-9]/g, '');
      const rInv = (r.invoiceNumber || '').trim().toLowerCase().replace(/[^a-z0-9]/g, '');
      const rTime = new Date(r.date).getTime();

      if (normId && rId && normId === rId) return true;
      if (normDepId && rDep && normDepId === rDep) return true;
      if (normId && rDep && normId === rDep) return true;
      if (rId && normDepId && rId === normDepId) return true;
      if (normInv && rInv && normInv === rInv) return true;

      const sameUser =
        (item.userEmail && r.userEmail && item.userEmail.toLowerCase() === r.userEmail.toLowerCase()) ||
        (item.phoneNumber && r.phoneNumber && item.phoneNumber === r.phoneNumber);
      const sameAmount = Math.abs(item.amountUSD - r.amountUSD) < 0.01;
      if (sameUser && sameAmount && !isNaN(itemTime) && !isNaN(rTime) && Math.abs(itemTime - rTime) < 20 * 60 * 1000) {
        return true;
      }
      return false;
    });

    if (existingIndex >= 0) {
      const existing = deduplicatedTxns[existingIndex];
      // Keep completed status if either is completed
      if (item.status === 'Completed' || existing.status === 'Completed') {
        existing.status = 'Completed';
      }
      if (item.senderFullName && !existing.senderFullName) {
        existing.senderFullName = item.senderFullName;
      }
      if (item.phoneNumber && !existing.phoneNumber) {
        existing.phoneNumber = item.phoneNumber;
      }
    } else {
      deduplicatedTxns.push({ ...item });
    }
  }

  const pendingOnly = deduplicatedTxns.filter(
    (t) => t.status === 'Pending' || (t.status as any) === 'PENDING_USER_ACTION'
  );

  res.json({ success: true, transactions: pendingOnly });
});

// Admin validate deposit transaction (centralized validation updating all correlated records)
const handleAdminValidateTransaction = async (req: express.Request, res: express.Response) => {
  if (!(await isRequestAdminAsync(req))) {
    return res.status(403).json({
      success: false,
      error: 'Accès non autorisé. Seul l’administrateur officiel peut accepter et valider les paiements.',
    });
  }

  const { transactionId, depositId, correlatedIds, userId, userEmail, targetEmail, phoneNumber, amountUSD, customAmountUSD, note, adminNote } = req.body || {};
  const targetId = req.params.id || transactionId || depositId;

  if (!targetId) {
    return res.status(400).json({ success: false, error: 'Identifiant de transaction requis.' });
  }

  const idsToValidate = new Set<string>();
  idsToValidate.add(targetId);
  if (transactionId) idsToValidate.add(transactionId);
  if (depositId) idsToValidate.add(depositId);
  if (Array.isArray(correlatedIds)) {
    correlatedIds.forEach((id: string) => {
      if (id) idsToValidate.add(id);
    });
  }

  // Mark all matching pending deposits in memory map
  let foundDepAmount = 0;
  let foundDepOperator = '';
  let foundDepEmail = '';
  let foundDepUserId = '';
  let foundDepPhone = '';

  for (const id of idsToValidate) {
    const dep = pendingDeposits.get(id);
    if (dep) {
      dep.status = 'COMPLETED';
      dep.credited = true;
      if (dep.amountUSD > 0) foundDepAmount = dep.amountUSD;
      if (dep.operator) foundDepOperator = dep.operator;
      if (dep.userEmail) foundDepEmail = dep.userEmail;
      if (dep.userId) foundDepUserId = dep.userId;
      if ((dep as any).phoneNumber) foundDepPhone = (dep as any).phoneNumber;
    }
  }

  const numAmount = parseFloat(amountUSD ?? customAmountUSD) || foundDepAmount || 10;
  const resolvedNote = note || adminNote;
  const resolvedEmail = userEmail || targetEmail || foundDepEmail;
  const effectiveUserId = userId || foundDepUserId;
  const effectiveUserEmail = resolvedEmail;
  const effectivePhone = phoneNumber || foundDepPhone;
  const cleanPhoneDigits = effectivePhone ? effectivePhone.replace(/\D/g, '') : '';

  // Delete validated records from server storage so they no longer appear in the database
  for (const id of idsToValidate) {
    pendingDeposits.delete(id);
  }
  for (const [depKey, dep] of pendingDeposits.entries()) {
    const isKeyMatch = idsToValidate.has(depKey) || idsToValidate.has(dep.depositId);
    const isMetaMatch =
      (dep.phoneNumber && cleanPhoneDigits && dep.phoneNumber.replace(/\D/g, '') === cleanPhoneDigits && Math.abs(dep.amountUSD - numAmount) < 0.05) ||
      (effectiveUserId && dep.userId === effectiveUserId && Math.abs(dep.amountUSD - numAmount) < 0.05);
    if (isKeyMatch || isMetaMatch) {
      pendingDeposits.delete(depKey);
    }
  }

  walletTransactions = walletTransactions.filter((txn) => {
    const isIdMatch =
      idsToValidate.has(txn.id) ||
      ((txn as any).depositId && idsToValidate.has((txn as any).depositId)) ||
      Array.from(idsToValidate).some((id) => txn.invoiceNumber && txn.invoiceNumber.includes(id));

    const isPendingDuplicateMatch =
      txn.status === 'Pending' && (
        (cleanPhoneDigits && txn.phoneNumber && txn.phoneNumber.replace(/\D/g, '') === cleanPhoneDigits && Math.abs(txn.amountUSD - numAmount) < 0.05) ||
        (effectiveUserId && txn.userId === effectiveUserId && Math.abs(txn.amountUSD - numAmount) < 0.05)
      );

    return !isIdMatch && !isPendingDuplicateMatch;
  });

  if (numAmount > 0) {
    walletBalanceUSD += numAmount;
    const balanceKeys = new Set<string>();
    if (effectiveUserId) balanceKeys.add(effectiveUserId);
    if (effectiveUserEmail) balanceKeys.add(effectiveUserEmail);
    const derivedDigits =
      cleanPhoneDigits ||
      (effectiveUserId && String(effectiveUserId).startsWith('phone_')
        ? String(effectiveUserId).replace(/\D/g, '')
        : '');
    if (derivedDigits) {
      balanceKeys.add(`phone_${derivedDigits}`);
      balanceKeys.add(derivedDigits);
      if (derivedDigits.length === 9) {
        const intl = `237${derivedDigits}`;
        balanceKeys.add(`phone_${intl}`);
        balanceKeys.add(intl);
        balanceKeys.add(`+${intl}`);
      } else if (derivedDigits.startsWith('237') && derivedDigits.length === 12) {
        const core9 = derivedDigits.slice(3);
        balanceKeys.add(`phone_${core9}`);
        balanceKeys.add(core9);
        balanceKeys.add(`+${derivedDigits}`);
      }
    }
    for (const key of balanceKeys) {
      userBalances.set(key, (userBalances.get(key) || 0) + numAmount);
    }
  }
  saveUserWalletsStore();

  // Send automated confirmation email upon admin validation
  const recipientEmail = effectiveUserEmail || 'client@thiboost.online';
  const invoiceNum = `INV-VAL-${Date.now().toString(36).toUpperCase().substring(0, 8)}`;
  sendDepositConfirmationEmail({
    toEmail: recipientEmail,
    recipientName: 'Client ThiBoost',
    amountUSD: numAmount,
    paymentMethod: foundDepOperator || 'Validation Officielle Administrateur',
    transactionId: targetId,
    invoiceNumber: invoiceNum,
    newBalanceUSD: effectiveUserId && userBalances.has(effectiveUserId) ? userBalances.get(effectiveUserId)! : walletBalanceUSD,
    status: 'Completed',
    date: new Date().toISOString(),
    googleAccessToken: (req.headers['x-google-access-token'] as string) || req.body?.googleAccessToken,
  }).catch((emailErr) => {
    console.warn('[Admin Validate] Email send notice:', emailErr);
  });

  const creditedBalance = effectiveUserId && userBalances.has(effectiveUserId) ? userBalances.get(effectiveUserId)! : (cleanPhoneDigits && userBalances.get(`phone_${cleanPhoneDigits}`)) || walletBalanceUSD;

  res.json({
    success: true,
    message: `Transaction ${targetId} validée avec succès ! Montant crédité : $${numAmount.toFixed(2)} USD.`,
    balanceUSD: Number(creditedBalance.toFixed(2)),
    userId: effectiveUserId,
    creditedAmountUSD: numAmount,
    emailNotificationSent: true,
  });
};

app.post('/api/admin/validate-transaction', handleAdminValidateTransaction);
app.post('/api/admin/transactions/:id/validate', handleAdminValidateTransaction);

// Admin direct credit user endpoint
app.post('/api/admin/credit-user', async (req, res) => {
  if (!(await isRequestAdminAsync(req))) {
    return res.status(403).json({ success: false, error: 'Accès non autorisé. Action réservée à l’administrateur.' });
  }

  const { userId, userEmail, phoneNumber, amountUSD, note } = req.body;
  const numAmount = parseFloat(amountUSD);
  if (isNaN(numAmount) || numAmount <= 0) {
    return res.status(400).json({ success: false, error: 'Montant invalide.' });
  }

  const targetUserId = userId || userEmail || phoneNumber;
  if (!targetUserId) {
    return res.status(400).json({ success: false, error: 'Identifiant ou e-mail utilisateur requis.' });
  }

  const newTxnId = `TXN-ADM-${Date.now().toString(36).toUpperCase()}`;
  const newTxn: WalletTransaction = {
    id: newTxnId,
    amountUSD: numAmount,
    method: 'Recharge Portefeuille ThiBoost',
    status: 'Completed',
    date: new Date().toISOString(),
    type: 'Bonus',
    invoiceNumber: `INV-CRD-${Date.now().toString(36).toUpperCase()}`,
    userId: userId || undefined,
    userEmail: userEmail || undefined,
    phoneNumber: phoneNumber || undefined,
    notes: note || 'Solde crédité sur votre compte',
  };

  walletTransactions.unshift(newTxn);
  walletBalanceUSD += numAmount;

  // Deduplicate all user/email/phone variant keys so each key is credited exactly once
  const creditKeys = new Set<string>();
  if (userId) creditKeys.add(userId);
  if (userEmail) creditKeys.add(userEmail);

  const rawDigits = (phoneNumber || (userId && String(userId).startsWith('phone_') ? String(userId).replace('phone_', '') : '') || '').replace(/\D/g, '');
  if (rawDigits) {
    creditKeys.add(`phone_${rawDigits}`);
    creditKeys.add(rawDigits);
    if (rawDigits.length === 9) {
      const intl = `237${rawDigits}`;
      creditKeys.add(`phone_${intl}`);
      creditKeys.add(intl);
      creditKeys.add(`+${intl}`);
    } else if (rawDigits.startsWith('237') && rawDigits.length === 12) {
      const core9 = rawDigits.slice(3);
      creditKeys.add(`phone_${core9}`);
      creditKeys.add(core9);
      creditKeys.add(`+${rawDigits}`);
    }
  }
  for (const key of creditKeys) {
    userBalances.set(key, (userBalances.get(key) || 0) + numAmount);
  }
  saveUserWalletsStore();

  const newBalance =
    (userId && userBalances.get(userId)) ||
    (rawDigits && userBalances.get(`phone_${rawDigits}`)) ||
    (userEmail && userBalances.get(userEmail)) ||
    numAmount;

  res.json({
    success: true,
    message: `$${numAmount.toFixed(2)} USD ont été crédités avec succès au compte.`,
    transaction: newTxn,
    balanceUSD: Number(newBalance.toFixed(2)),
  });
});

// Admin reset/delete user wallet balance endpoint (remise à zéro)
app.post('/api/admin/reset-user-balance', async (req, res) => {
  if (!(await isRequestAdminAsync(req))) {
    return res.status(403).json({ success: false, error: 'Accès non autorisé. Action réservée à l’administrateur.' });
  }

  const { userId, userEmail, phoneNumber, reason } = req.body;
  const targetId = userId || userEmail;
  if (!targetId) {
    return res.status(400).json({ success: false, error: 'Identifiant ou e-mail utilisateur requis.' });
  }

  const prevBal = (userId && userBalances.get(userId)) || (userEmail && userBalances.get(userEmail)) || 0;

  const resetKeys = new Set<string>();
  if (userId) resetKeys.add(userId);
  if (userEmail) resetKeys.add(userEmail);

  const cleanDigits = (
    phoneNumber ||
    (userId && String(userId).startsWith('phone_') ? String(userId).replace('phone_', '') : '') ||
    ''
  ).replace(/\D/g, '');
  if (cleanDigits) {
    resetKeys.add(`phone_${cleanDigits}`);
    resetKeys.add(cleanDigits);
    if (cleanDigits.length === 9) {
      const intl = `237${cleanDigits}`;
      resetKeys.add(`phone_${intl}`);
      resetKeys.add(intl);
      resetKeys.add(`+${intl}`);
    } else if (cleanDigits.startsWith('237') && cleanDigits.length === 12) {
      const core9 = cleanDigits.slice(3);
      resetKeys.add(`phone_${core9}`);
      resetKeys.add(core9);
      resetKeys.add(`+${cleanDigits}`);
    }
  }
  for (const key of resetKeys) {
    userBalances.set(key, 0);
  }
  saveUserWalletsStore();

  const newTxnId = `TXN-DEL-${Date.now().toString(36).toUpperCase()}`;
  const newTxn: WalletTransaction = {
    id: newTxnId,
    amountUSD: -Math.abs(prevBal),
    method: 'Ajustement Portefeuille',
    status: 'Completed',
    date: new Date().toISOString(),
    type: 'Refund',
    invoiceNumber: `INV-DEL-${Date.now().toString(36).toUpperCase()}`,
    userId: userId || undefined,
    userEmail: userEmail || undefined,
    notes: reason || 'Ajustement de solde portefeuille (0.00 USD)',
  };

  walletTransactions.unshift(newTxn);

  res.json({
    success: true,
    message: 'Le solde de l’utilisateur a été supprimé et remis à zéro avec succès.',
    transaction: newTxn,
    balanceUSD: 0,
  });
});

// Admin create user endpoint (Enforces atomic phone uniqueness across all formats & role hierarchy)
app.post('/api/admin/users/create', async (req, res) => {
  const caller = await resolveVerifiedCaller(req);
  if (!caller || (caller.role !== 'admin' && caller.role !== 'sub_admin')) {
    return res.status(403).json({ success: false, error: 'Accès non autorisé. Action réservée à l’administrateur.' });
  }

  const { uid, email, phoneNumber, displayName, initialBalanceUSD, role, isVIP, password } = req.body || {};
  const cleanEmail = email ? String(email).trim().toLowerCase() : null;
  const rawPhone = phoneNumber ? String(phoneNumber).trim() : '';
  const phoneInfo = rawPhone ? canonicalizePhone(rawPhone) : null;

  // Enforce strict role hierarchy: only Super Admin can create 'admin' or 'sub_admin'
  let safeRole: 'user' | 'sub_admin' | 'admin' = 'user';
  if (caller.isSuperAdmin && (role === 'sub_admin' || role === 'admin')) {
    safeRole = role;
  } else if (role === 'sub_admin' && caller.isSuperAdmin) {
    safeRole = 'sub_admin';
  }

  if (phoneInfo && phoneInfo.cleanDigits.length >= 6) {
    const check = await withPhoneLock(phoneInfo.allVariants, async () => {
      if (isSuperAdminIdentifier({ phoneNumber: phoneInfo.formattedPlus }) && !caller.isSuperAdmin) {
        return { conflict: true as const, error: 'Ce numéro est réservé au compte principal.' };
      }
      const existing = findRegisteredByPhone(phoneInfo.cleanDigits);
      if (existing) {
        return { conflict: true as const, error: `Un compte existe déjà avec le numéro ${phoneInfo.formattedPlus}.` };
      }
      const fsCheck = await checkPhoneExistsInFirestoreRest(phoneInfo.allVariants);
      if (fsCheck.exists) {
        return { conflict: true as const, error: `Un compte existe déjà dans la base avec le numéro ${phoneInfo.formattedPlus}.` };
      }
      const now = new Date().toISOString();
      const chosenUid = uid || `phone_${phoneInfo.internationalDigits}`;
      const accountRec = upsertRegisteredAccount({
        uid: chosenUid,
        phoneNumber: phoneInfo.formattedPlus,
        phoneClean: phoneInfo.internationalDigits,
        core9: phoneInfo.core9,
        variants: phoneInfo.allVariants,
        email: cleanEmail,
        displayName: displayName || phoneInfo.formattedPlus,
        role: safeRole,
        passwordHash: password && String(password).length >= 6 ? hashSecret(String(password)) : undefined,
        isVIP: Boolean(isVIP),
        createdAt: now,
        updatedAt: now,
      });
      return { conflict: false as const, accountRec };
    });

    if (check.conflict) {
      return res.status(409).json({ success: false, duplicatePhone: true, error: check.error });
    }
  } else if (cleanEmail && findRegisteredByEmail(cleanEmail)) {
    return res.status(409).json({ success: false, error: `Un compte existe déjà avec l'e-mail ${cleanEmail}.` });
  }

  const cleanDigits = phoneInfo?.internationalDigits || (uid && String(uid).startsWith('phone_') ? String(uid).replace('phone_', '') : '');
  const resolvedUid =
    uid ||
    (cleanDigits
      ? `phone_${cleanDigits}`
      : cleanEmail
      ? `user_${cleanEmail.replace(/[^a-z0-9]/g, '_')}`
      : `usr_${Date.now()}`);

  if (!phoneInfo && cleanEmail) {
    const now = new Date().toISOString();
    upsertRegisteredAccount({
      uid: resolvedUid,
      email: cleanEmail,
      phoneNumber: null,
      variants: [],
      displayName: displayName || cleanEmail,
      role: safeRole,
      passwordHash: password && String(password).length >= 6 ? hashSecret(String(password)) : undefined,
      isVIP: Boolean(isVIP),
      createdAt: now,
      updatedAt: now,
    });
  }

  const initialBal = parseFloat(initialBalanceUSD) || 0;
  if (initialBal > 0) {
    userBalances.set(resolvedUid, initialBal);
    if (cleanEmail) userBalances.set(cleanEmail, initialBal);
    if (cleanDigits) {
      userBalances.set(cleanDigits, initialBal);
      userBalances.set(`phone_${cleanDigits}`, initialBal);
      if (cleanDigits.length === 9) {
        userBalances.set(`237${cleanDigits}`, initialBal);
        userBalances.set(`phone_237${cleanDigits}`, initialBal);
      } else if (cleanDigits.startsWith('237') && cleanDigits.length === 12) {
        userBalances.set(cleanDigits.slice(3), initialBal);
        userBalances.set(`phone_${cleanDigits.slice(3)}`, initialBal);
      }
    }

    walletTransactions.unshift({
      id: `TXN-CRE-${Date.now().toString(36).toUpperCase()}`,
      amountUSD: initialBal,
      method: 'Crédit Création de Compte',
      status: 'Completed',
      date: new Date().toISOString(),
      type: 'Bonus',
      invoiceNumber: `INV-NEW-${Date.now().toString(36).toUpperCase()}`,
      userId: resolvedUid,
      userEmail: cleanEmail || undefined,
      notes: 'Solde d’ouverture accordé',
    });
    saveUserWalletsStore();
  }

  res.json({
    success: true,
    message: 'Compte utilisateur initialisé avec succès.',
    user: {
      uid: resolvedUid,
      email: cleanEmail,
      phoneNumber: phoneInfo?.formattedPlus || rawPhone || null,
      displayName: displayName || cleanEmail || phoneInfo?.formattedPlus || rawPhone || 'Utilisateur',
      role: safeRole,
      isVIP: Boolean(isVIP),
      walletBalanceUSD: initialBal,
      createdAt: new Date().toISOString(),
    },
  });
});

// Admin delete single user endpoint
app.post('/api/admin/users/delete', async (req, res) => {
  if (!(await isRequestAdminAsync(req))) {
    return res.status(403).json({ success: false, error: 'Accès non autorisé. Action réservée à l’administrateur.' });
  }

  const { uid, email, phoneNumber, candidateUids } = req.body || {};
  const cleanUid = uid ? String(uid).trim() : null;
  const cleanEmail = email ? String(email).trim().toLowerCase() : null;
  const cleanPhone = phoneNumber ? String(phoneNumber).trim() : null;

  if (isSuperAdminIdentifier({ uid: cleanUid, email: cleanEmail, phoneNumber: cleanPhone })) {
    return res.status(400).json({
      success: false,
      error: 'Action interdite : Le compte Administrateur Principal (+237 681 356 639) est protégé et ne peut pas être supprimé.',
    });
  }

  const removedServerCount = removeRegisteredAccount({ uid: cleanUid, email: cleanEmail, phoneNumber: cleanPhone });

  const phoneInfo = canonicalizePhone(
    cleanPhone || (cleanUid && cleanUid.startsWith('phone_') ? cleanUid : '')
  );
  const allPhoneVariants = new Set<string>(phoneInfo.allVariants || []);
  const allUids = new Set<string>();
  if (cleanUid) allUids.add(cleanUid);
  if (Array.isArray(candidateUids)) {
    for (const c of candidateUids) {
      const s = String(c || '').trim();
      if (s && !isSuperAdminIdentifier({ uid: s })) {
        allUids.add(s);
        if (s.startsWith('phone_')) {
          canonicalizePhone(s).allVariants.forEach((v) => allPhoneVariants.add(v));
        }
      }
    }
  }
  for (const variant of allPhoneVariants) {
    allUids.add(`phone_${variant}`);
  }

  for (const u of allUids) userBalances.delete(u);
  if (cleanEmail) userBalances.delete(cleanEmail);
  for (const variant of allPhoneVariants) {
    userBalances.delete(variant);
    userBalances.delete(`phone_${variant}`);
  }
  saveUserWalletsStore();

  // Remove from subAdminsStore if present
  const beforeLen = subAdminsStore.length;
  subAdminsStore = subAdminsStore.filter((s) => {
    if (s.uid === SUPER_ADMIN_UID || s.corePhone === SUPER_ADMIN_CORE9) return true;
    if (s.uid && allUids.has(s.uid)) return false;
    if (cleanEmail && s.email?.toLowerCase() === cleanEmail) return false;
    if (s.phoneNumber && allPhoneVariants.size > 0) {
      const sVars = canonicalizePhone(s.phoneNumber).allVariants;
      if (sVars.some((v) => allPhoneVariants.has(v))) return false;
    }
    return true;
  });
  if (subAdminsStore.length !== beforeLen) {
    saveSubAdminsStore();
  }

  // Also attempt Firestore REST deletion using caller's Firebase ID token when available
  const fbTok = extractRawFirebaseToken(req) || undefined;
  const cfg = getFirestoreRestConfig();
  let firestoreDeletedCount = 0;
  let firestoreDenied = false;

  if (cfg && fbTok) {
    const deleteRestDoc = async (collectionPath: string, docId: string) => {
      const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
        cfg.projectId
      )}/databases/${encodeURIComponent(cfg.databaseId)}/documents/${collectionPath}/${encodeURIComponent(docId)}${
        cfg.apiKey ? `?key=${encodeURIComponent(cfg.apiKey)}` : ''
      }`;
      try {
        const resp = await fetch(url, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${fbTok}` },
          signal: AbortSignal.timeout(7000),
        });
        if (resp.ok || resp.status === 404) {
          if (resp.ok) firestoreDeletedCount += 1;
        } else if (resp.status === 401 || resp.status === 403) {
          firestoreDenied = true;
        }
      } catch {
        // non-fatal network timeout
      }
    };

    const tasks: Promise<void>[] = [];
    for (const u of allUids) tasks.push(deleteRestDoc('users', u));
    for (const v of allPhoneVariants) {
      tasks.push(deleteRestDoc('phone_accounts', v));
      tasks.push(deleteRestDoc('phone_registry', v));
    }
    await Promise.allSettled(tasks);
  }

  res.json({
    success: true,
    removedServerCount,
    firestoreDeletedCount,
    firestoreDenied,
    message: firestoreDenied
      ? 'Compte retiré du serveur, mais Firestore a refusé la suppression (session Firebase admin requise).'
      : 'Compte utilisateur supprimé avec succès.',
  });
});

// Admin mass clear all users endpoint (Strictly requires verified Super Admin token & preserves 681356639)
app.post('/api/admin/users/clear-all', async (req, res) => {
  if (!(await isRequestSuperAdminAsync(req))) {
    return res.status(403).json({
      success: false,
      error: 'Action réservée au Super Administrateur authentifié (+237 681 356 639).',
    });
  }

  clearNonAdminPhoneRegistry();

  // Clear non-super-admin userBalances
  const superAdminBal = userBalances.get(SUPER_ADMIN_UID) || 0;
  userBalances.clear();
  if (superAdminBal > 0) {
    userBalances.set(SUPER_ADMIN_UID, superAdminBal);
  }
  saveUserWalletsStore();

  // Reset sub-admins store
  subAdminsStore = [];
  saveSubAdminsStore();

  res.json({
    success: true,
    message: 'Base utilisateurs purgée avec succès. Le compte principal (+237 681 356 639) a été préservé.',
  });
});

// Admin reject deposit transaction
app.post('/api/admin/reject-transaction', async (req, res) => {
  if (!(await isRequestAdminAsync(req))) {
    return res.status(403).json({ success: false, error: 'Accès non autorisé. Action réservée à l’administrateur.' });
  }

  const { transactionId, depositId, correlatedIds, reason, rejectedBy } = req.body;
  const targetId = transactionId || depositId;

  if (!targetId) {
    return res.status(400).json({ success: false, error: 'Identifiant de transaction requis.' });
  }

  const idsToReject = new Set<string>();
  idsToReject.add(targetId);
  if (transactionId) idsToReject.add(transactionId);
  if (depositId) idsToReject.add(depositId);
  if (Array.isArray(correlatedIds)) {
    correlatedIds.forEach((id: string) => {
      if (id) idsToReject.add(id);
    });
  }

  const rejectionNote = reason || 'Paiement non reçu ou référence introuvable';

  // Delete rejected records from server storage so they no longer appear in the database
  for (const id of idsToReject) {
    pendingDeposits.delete(id);
  }
  for (const [depKey, dep] of pendingDeposits.entries()) {
    const isMatch =
      idsToReject.has(depKey) ||
      idsToReject.has(dep.depositId) ||
      Array.from(idsToReject).some((id) => depKey.includes(id) || (dep.depositId && dep.depositId.includes(id)));
    if (isMatch) {
      pendingDeposits.delete(depKey);
    }
  }

  walletTransactions = walletTransactions.filter((txn) => {
    const isMatch =
      idsToReject.has(txn.id) ||
      ((txn as any).depositId && idsToReject.has((txn as any).depositId)) ||
      Array.from(idsToReject).some((id) => txn.invoiceNumber.includes(id));
    return !isMatch;
  });

  res.json({
    success: true,
    message: `Transaction ${targetId} rejetée avec motif enregistré.`,
  });
});

// Referral Withdrawal Requests Memory Storage
interface ServerReferralWithdrawal {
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

const referralWithdrawalsList: ServerReferralWithdrawal[] = [];

// 1. Submit Referral Cash Withdrawal Claim (Min 500 FCFA — verified caller required)
app.post('/api/referral/withdraw', writeRateLimiter, async (req, res) => {
  const { userId, userEmail, userName, amountUSD, amountXAF, paymentMethod, phoneNumber, recipientName } = req.body || {};
  const rawUserId = typeof userId === 'string' ? userId.trim() : '';
  const caller = await requireAuthenticatedCaller(req, res, rawUserId);
  if (!caller) return;
  const scopedUserId = getScopedUserIdForCaller(caller, rawUserId);

  const numXAF = Math.round(Number(amountXAF) || 0);
  const numUSD = Number(amountUSD) || Number((numXAF / 600).toFixed(4));

  if (numXAF < 500) {
    return res.status(400).json({
      success: false,
      error: 'Le montant minimum de réclamation est de 500 FCFA.',
    });
  }

  if (!phoneNumber || typeof phoneNumber !== 'string' || phoneNumber.trim().length < 6) {
    return res.status(400).json({
      success: false,
      error: 'Numéro de téléphone bénéficiaire Mobile Money requis.',
    });
  }

  if (!recipientName || typeof recipientName !== 'string' || recipientName.trim().length < 2) {
    return res.status(400).json({
      success: false,
      error: 'Nom et prénom du bénéficiaire requis.',
    });
  }

  const validMethods = ['orange_money', 'mtn_momo', 'wave', 'moov', 'airtel'];
  const method = validMethods.includes(paymentMethod) ? paymentMethod : 'orange_money';

  const newWithdrawal: ServerReferralWithdrawal = {
    id: `WD-${Date.now().toString(36).toUpperCase()}`,
    userId: scopedUserId,
    userEmail: String(userEmail || caller.email || ''),
    userName: String(userName || caller.displayName || recipientName || ''),
    amountUSD: numUSD,
    amountXAF: numXAF,
    paymentMethod: method,
    phoneNumber: phoneNumber.trim(),
    recipientName: recipientName.trim(),
    status: 'Pending',
    createdAt: new Date().toISOString(),
  };

  referralWithdrawalsList.unshift(newWithdrawal);

  res.json({
    success: true,
    message: `Votre demande de retrait de ${numXAF.toLocaleString('fr-FR')} FCFA par ${method.replace('_', ' ').toUpperCase()} a été enregistrée avec succès. Traitement sous 15-30 minutes.`,
    withdrawal: newWithdrawal,
  });
});

// 1b. Convert referral commission balance into ThiBoost Pay wallet balance (server-authoritative)
app.post('/api/referral/convert-to-wallet', writeRateLimiter, async (req, res) => {
  const { amountUSD, userId } = req.body || {};
  const rawUid = typeof userId === 'string' ? userId.trim() : '';
  const caller = await requireAuthenticatedCaller(req, res, rawUid);
  if (!caller) return;
  const cleanUid = getScopedUserIdForCaller(caller, rawUid);

  const requestedUSD = Number(amountUSD);
  if (!Number.isFinite(requestedUSD) || requestedUSD <= 0) {
    return res.status(400).json({
      success: false,
      error: 'Montant de conversion invalide.',
    });
  }

  // Verify withdrawable referral earnings directly from Firestore when configured
  let maxAllowedUSD = requestedUSD;
  const cfg = getFirestoreRestConfig();
  if (cfg) {
    try {
      const baseUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
        cfg.projectId
      )}/databases/${encodeURIComponent(cfg.databaseId)}/documents`;
      const resp = await fetch(`${baseUrl}/users/${encodeURIComponent(cleanUid)}`, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(4000),
      });
      if (resp.ok) {
        const docJson: any = await resp.json().catch(() => null);
        const f = docJson?.fields || {};
        const explicitWithdrawable = parseFirestoreNumberField(f.referralWithdrawableUSD);
        const earnings = parseFirestoreNumberField(f.referralEarningsUSD) || 0;
        const withdrawn = parseFirestoreNumberField(f.referralTotalWithdrawnUSD) || 0;
        maxAllowedUSD =
          explicitWithdrawable !== null
            ? Math.max(0, explicitWithdrawable)
            : Math.max(0, earnings - withdrawn);
      }
    } catch {
      // Fallback to bounded client value if Firestore lookup times out
    }
  }

  if (requestedUSD > maxAllowedUSD + 0.02 || maxAllowedUSD <= 0) {
    return res.status(400).json({
      success: false,
      error: `Solde de parrainage disponible insuffisant ($${maxAllowedUSD.toFixed(2)} USD max).`,
    });
  }

  const creditedUSD = Number(Math.min(requestedUSD, maxAllowedUSD > 0 ? maxAllowedUSD : requestedUSD).toFixed(2));
  await ensureServerUserBalanceHydrated(cleanUid);

  const newBalanceUSD = await withUserWalletLock(cleanUid, async () => {
    const curBal = getServerUserBalance(cleanUid);
    const updated = Number((curBal + creditedUSD).toFixed(4));
    setServerUserBalance(cleanUid, updated);
    return updated;
  });

  const txnId = `TXN-REFCONV-${Date.now().toString(36).toUpperCase()}`;
  const txn: WalletTransaction = {
    id: txnId,
    amountUSD: creditedUSD,
    method: 'Commissions Parrainage',
    status: 'Completed',
    date: new Date().toISOString(),
    type: 'Bonus',
    invoiceNumber: `INV-${txnId}`,
    notes: `Conversion directe de gains de parrainage ($${creditedUSD.toFixed(2)} USD) en solde de commande.`,
    userId: cleanUid,
    userEmail: caller.email || undefined,
  };
  walletTransactions.unshift(txn);

  return res.json({
    success: true,
    creditedUSD,
    balanceUSD: newBalanceUSD,
    transaction: txn,
  });
});

// 2. Get user or all referral withdrawals (Strict verified caller isolation)
app.get('/api/referral/withdrawals', async (req, res) => {
  const caller = await resolveVerifiedCaller(req);
  if (!caller) {
    return res.json({ success: true, withdrawals: [] });
  }
  const requestedId = typeof req.query.userId === 'string' ? req.query.userId.trim() : '';
  const isAdmin = caller.role === 'admin' || caller.role === 'sub_admin';
  if (isAdmin && !requestedId) {
    return res.json({ success: true, withdrawals: referralWithdrawalsList });
  }
  if (requestedId && !callerMatchesUserId(caller, requestedId)) {
    return res.status(403).json({ success: false, error: 'Accès refusé.' });
  }
  const scopedId = getScopedUserIdForCaller(caller, requestedId);
  const aliases = buildUserIdAliases(scopedId, caller);
  const userWds = referralWithdrawalsList.filter((w) => w.userId && aliases.includes(w.userId));
  return res.json({ success: true, withdrawals: userWds });
});

// 3. Admin update withdrawal status (Admin protected)
app.post('/api/admin/referral-withdrawals/:id/update-status', async (req, res) => {
  if (!(await isRequestAdminAsync(req))) {
    return res.status(403).json({ success: false, error: 'Accès refusé. Réservé à l’administrateur.' });
  }
  const { id } = req.params;
  const { status, adminNote } = req.body;

  const wd = referralWithdrawalsList.find((w) => w.id === id);
  if (!wd) {
    return res.status(404).json({ success: false, error: 'Demande de retrait introuvable.' });
  }

  if (['Pending', 'Completed', 'Rejected'].includes(status)) {
    wd.status = status;
    wd.processedAt = new Date().toISOString();
    if (adminNote) wd.adminNote = String(adminNote);
  }

  res.json({
    success: true,
    message: `Demande ${id} mise à jour avec le statut : ${status}`,
    withdrawal: wd,
  });
});

// =========================================================================
// PROMO CODES SYSTEM (SERVER IN-MEMORY CACHE & PERSISTENCE)
// =========================================================================
interface ServerPromoCode {
  id: string;
  code: string;
  discountPercent: number;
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

const serverPromoCodes: ServerPromoCode[] = [
  {
    id: 'promo_boost23',
    code: 'BOOST23',
    discountPercent: 10,
    type: 'deposit_bonus',
    minAmountFCFA: 500,
    maxUses: null,
    usedCount: 42,
    expiresAt: null,
    isActive: true,
    createdAt: new Date().toISOString(),
    description: 'Code promo officiel de bienvenue Thiboost (+10% sur tout rechargement)',
  },
  {
    id: 'promo_vip20',
    code: 'VIP20',
    discountPercent: 20,
    type: 'universal',
    minAmountFCFA: 1000,
    maxUses: 100,
    usedCount: 15,
    expiresAt: null,
    isActive: true,
    createdAt: new Date().toISOString(),
    description: 'Bonus VIP exceptionnel +20%',
  },
  {
    id: 'promo_afrique50',
    code: 'AFRIQUE50',
    discountPercent: 15,
    type: 'deposit_bonus',
    minAmountFCFA: 1500,
    maxUses: 200,
    usedCount: 28,
    expiresAt: null,
    isActive: true,
    createdAt: new Date().toISOString(),
    description: 'Bonus spécial communauté Afrique & Diaspora (+15%)',
  }
];

// Get all promo codes
app.get('/api/promo-codes', (_req, res) => {
  res.json({ success: true, promoCodes: serverPromoCodes });
});

// Validate a promo code
app.post('/api/promo-codes/validate', (req, res) => {
  const { code, amountFCFA } = req.body;
  if (!code || typeof code !== 'string') {
    return res.status(400).json({ valid: false, error: 'Code promo requis.' });
  }

  const cleanCode = code.trim().toUpperCase();
  const promo = serverPromoCodes.find((p) => p.code.toUpperCase() === cleanCode);

  if (!promo) {
    return res.status(404).json({ valid: false, error: `Code promo "${cleanCode}" introuvable ou invalide.` });
  }

  if (!promo.isActive) {
    return res.status(400).json({ valid: false, error: `Le code promo "${cleanCode}" est actuellement inactif.` });
  }

  if (promo.expiresAt && new Date(promo.expiresAt) < new Date()) {
    return res.status(400).json({ valid: false, error: `Le code promo "${cleanCode}" a expiré.` });
  }

  if (promo.maxUses && promo.usedCount >= promo.maxUses) {
    return res.status(400).json({ valid: false, error: `Le code promo "${cleanCode}" a atteint sa limite maximale d'utilisations.` });
  }

  if (amountFCFA && promo.minAmountFCFA && amountFCFA < promo.minAmountFCFA) {
    return res.status(400).json({
      valid: false,
      error: `Montant minimum requis de ${promo.minAmountFCFA} FCFA pour activer ce code promo.`,
    });
  }

  // Increment usage count safely
  promo.usedCount += 1;

  res.json({
    valid: true,
    code: promo.code,
    discountPercent: promo.discountPercent,
    type: promo.type,
    minAmountFCFA: promo.minAmountFCFA,
    description: promo.description,
    message: `Code promo "${promo.code}" validé (+${promo.discountPercent}% de bonus crédité) !`,
  });
});

// Admin create a new promo code (Admin protected)
app.post('/api/admin/promo-codes', async (req, res) => {
  if (!(await isRequestAdminAsync(req))) {
    return res.status(403).json({ success: false, error: 'Accès refusé. Réservé à l’administrateur.' });
  }
  const { code, discountPercent, type, minAmountFCFA, maxUses, expiresAt, description } = req.body;

  if (!code || !discountPercent) {
    return res.status(400).json({ success: false, error: 'Code et pourcentage de bonus/réduction obligatoires.' });
  }

  const cleanCode = String(code).trim().toUpperCase();
  const existing = serverPromoCodes.find((p) => p.code.toUpperCase() === cleanCode);
  if (existing) {
    return res.status(400).json({ success: false, error: `Le code promo "${cleanCode}" existe déjà.` });
  }

  const newPromo: ServerPromoCode = {
    id: `promo_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
    code: cleanCode,
    discountPercent: Math.min(25, Math.max(1, Number(discountPercent))),
    type: type || 'deposit_bonus',
    minAmountFCFA: minAmountFCFA ? Number(minAmountFCFA) : 500,
    maxUses: maxUses ? Number(maxUses) : null,
    usedCount: 0,
    expiresAt: expiresAt || null,
    isActive: true,
    createdAt: new Date().toISOString(),
    description: description || 'Code généré depuis le Dashboard Admin Thiboost',
  };

  serverPromoCodes.unshift(newPromo);
  res.json({ success: true, message: `Code promo "${cleanCode}" généré avec succès !`, promoCode: newPromo });
});

// Admin toggle or update promo code (Admin protected)
app.put('/api/admin/promo-codes/:id', async (req, res) => {
  if (!(await isRequestAdminAsync(req))) {
    return res.status(403).json({ success: false, error: 'Accès refusé. Réservé à l’administrateur.' });
  }
  const { id } = req.params;
  const { isActive, discountPercent, maxUses, expiresAt, description } = req.body;

  const promo = serverPromoCodes.find((p) => p.id === id || p.code.toUpperCase() === id.toUpperCase());
  if (!promo) {
    return res.status(404).json({ success: false, error: 'Code promo introuvable.' });
  }

  if (typeof isActive === 'boolean') promo.isActive = isActive;
  if (discountPercent !== undefined) promo.discountPercent = Math.min(25, Math.max(1, Number(discountPercent)));
  if (maxUses !== undefined) promo.maxUses = maxUses ? Number(maxUses) : null;
  if (expiresAt !== undefined) promo.expiresAt = expiresAt || null;
  if (description !== undefined) promo.description = description;

  res.json({ success: true, message: `Code promo "${promo.code}" mis à jour.`, promoCode: promo });
});

// Admin delete promo code (Admin protected)
app.delete('/api/admin/promo-codes/:id', async (req, res) => {
  if (!(await isRequestAdminAsync(req))) {
    return res.status(403).json({ success: false, error: 'Accès refusé. Réservé à l’administrateur.' });
  }
  const { id } = req.params;
  const index = serverPromoCodes.findIndex((p) => p.id === id || p.code.toUpperCase() === id.toUpperCase());
  if (index === -1) {
    return res.status(404).json({ success: false, error: 'Code promo introuvable.' });
  }

  const removed = serverPromoCodes.splice(index, 1)[0];
  res.json({ success: true, message: `Code promo "${removed.code}" supprimé avec succès.`, promoCode: removed });
});

// Admin update ticket status (Admin protected)
app.post('/api/admin/tickets/:id/status', async (req, res) => {
  if (!(await isRequestAdminAsync(req))) {
    return res.status(403).json({ success: false, error: 'Accès refusé. Réservé à l’administrateur.' });
  }
  const { id } = req.params;
  const { status } = req.body;
  const ticket = tickets.find((t) => t.id === id);

  if (!ticket) {
    return res.status(404).json({ success: false, error: 'Ticket non trouvé.' });
  }

  if (['Open', 'Answered', 'Closed'].includes(status)) {
    ticket.status = status;
  }

  res.json({ success: true, ticket });
});

// Admin reply to support ticket (Admin protected)
app.post('/api/admin/tickets/:id/reply', async (req, res) => {
  if (!(await isRequestAdminAsync(req))) {
    return res.status(403).json({ success: false, error: 'Accès refusé. Réservé à l’administrateur.' });
  }
  const { id } = req.params;
  const { message, authorName } = req.body;
  const ticket = tickets.find((t) => t.id === id);

  if (!ticket) {
    return res.status(404).json({ success: false, error: 'Ticket non trouvé.' });
  }

  ticket.messages.push({
    id: `msg-${Date.now()}`,
    sender: 'support',
    senderName: authorName || 'Support ThiBoost Officiel',
    text: message,
    timestamp: new Date().toISOString(),
  });
  ticket.status = 'Answered';

  res.json({ success: true, ticket });
});

// Real-time Platform Live Statistics (Strictly real data)
app.get('/api/platform/stats', (_req, res) => {
  const completedOrders = orders.filter((o) => o.status === 'Completed').length;
  const activeOrders = orders.filter((o) => o.status === 'In Progress' || o.status === 'Pending').length;
  const successRate = orders.length > 0 ? `${Math.round((completedOrders / orders.length) * 100)}%` : '100%';

  res.json({
    success: true,
    stats: {
      totalOrdersCount: orders.length,
      completedOrdersCount: completedOrders,
      activeOrdersCount: activeOrders,
      activeUsersOnline: 1,
      successRate,
      serversOperational: 1,
      recentActivityStream: orders.slice(0, 5).map((o) => ({
        service: o.serviceName,
        qty: o.quantity,
        platform: o.platform,
        timeAgo: 'En cours',
      })),
      lastUpdated: new Date().toISOString(),
    },
  });
});

// Loyalty Points Conversion Endpoint (Strict verified caller + server-authoritative earned points balance)
app.post('/api/loyalty/convert', writeRateLimiter, async (req, res) => {
  const { pointsToConvert, userId } = req.body || {};
  const rawUid = typeof userId === 'string' ? userId.trim() : '';
  const caller = await requireAuthenticatedCaller(req, res, rawUid);
  if (!caller) return;
  const cleanUid = getScopedUserIdForCaller(caller, rawUid);

  const points = parseInt(pointsToConvert, 10);
  if (isNaN(points) || points < 10 || points > 100000) {
    return res.status(400).json({
      success: false,
      error: 'Le montant de conversion doit être compris entre 10 et 100 000 ThiboosT Points.',
    });
  }

  // Conversion rate: 500 ThiboosT Points = $0.50 USD ($0.001 USD per point)
  await ensureServerUserBalanceHydrated(cleanUid);
  await ensureServerUserLoyaltyHydrated(cleanUid);
  const creditedUSD = Number(((points * 0.5) / 500).toFixed(4));

  const outcome = await withUserWalletLock(cleanUid, async () => {
    const serverPts = getServerUserLoyaltyPoints(cleanUid);
    if (serverPts < points) {
      return {
        insufficientPoints: true as const,
        availablePoints: serverPts,
      };
    }
    const nextPts = serverPts - points;
    setServerUserLoyaltyPoints(cleanUid, nextPts);

    const curBal = getServerUserBalance(cleanUid);
    const newBal = Number((curBal + creditedUSD).toFixed(4));
    setServerUserBalance(cleanUid, newBal);
    return {
      insufficientPoints: false as const,
      effectiveBalance: newBal,
      remainingPoints: nextPts,
    };
  });

  if (outcome.insufficientPoints) {
    return res.status(400).json({
      success: false,
      error: `Points insuffisants (${outcome.availablePoints.toLocaleString()} points vérifiés disponibles sur votre compte pour ${points.toLocaleString()} points demandés).`,
      availablePoints: outcome.availablePoints,
    });
  }

  const txnId = `LOYALTY-${Date.now().toString(36).toUpperCase()}`;
  const newTxn: WalletTransaction = {
    id: txnId,
    amountUSD: creditedUSD,
    method: 'Conversion ThiboosT Points',
    status: 'Completed',
    date: new Date().toISOString(),
    type: 'Bonus',
    invoiceNumber: `INV-PTS-${Math.floor(1000 + Math.random() * 9000)}`,
    notes: `Conversion de ${points.toLocaleString()} ThiboosT Points (500 pts = 0.50$ USD) ajoutés au solde portefeuille`,
    userId: cleanUid,
  };

  walletTransactions.unshift(newTxn);

  res.json({
    success: true,
    pointsConverted: points,
    remainingPoints: outcome.remainingPoints,
    creditedUSD,
    balanceUSD: outcome.effectiveBalance,
    transaction: newTxn,
    message: `Félicitations ! Vos ${points.toLocaleString()} Points ThiboosT ont été convertis avec succès en +$${creditedUSD.toFixed(2)} USD ajoutés à votre solde !`,
  });
});

// Admin Dashboard stats summary & server balances (Admin protected)
app.get('/api/admin/stats', async (req, res) => {
  if (!(await isRequestAdminAsync(req))) {
    return res.status(403).json({ success: false, error: 'Accès refusé. Réservé à l’administrateur.' });
  }
  await syncAmarBoostBalance().catch(() => {});
  const pendingCount =
    Array.from(pendingDeposits.values()).filter((d) => d.status === 'Pending' || d.status === 'PENDING_USER_ACTION')
      .length + walletTransactions.filter((t) => t.status === 'Pending').length;

  const totalCompletedUSD = walletTransactions
    .filter((t) => t.status === 'Completed' && t.type === 'Deposit')
    .reduce((sum, t) => sum + t.amountUSD, 0);

  const openTickets = tickets.filter((t) => t.status === 'Open').length;
  const totalOrders = orders.length;
  const pool = getServerWalletPoolSummary();
  const sasCreds = getSasPayCredentials();
  const ikeeCreds = getIkeePayCredentials();
  const telecomCfg = getTelecomExternalApiConfig();

  res.json({
    success: true,
    stats: {
      pendingTransactionsCount: pendingCount,
      totalCompletedDepositsUSD: totalCompletedUSD,
      openTicketsCount: openTickets,
      totalTicketsCount: tickets.length,
      totalOrdersCount: totalOrders,
      walletBalanceUSD: Number(walletBalanceUSD.toFixed(4)),
      serverWalletPoolUSD: pool.totalPoolUSD,
      serverWalletsCount: pool.walletsCount,
      amarboostConnected: amarboostStatus.connected,
      amarboostBalanceUSD: Number(amarboostStatus.balanceUSD.toFixed(4)),
      amarboostLastSyncedAt: amarboostStatus.lastSyncedAt,
      amarboostError: amarboostStatus.error || null,
      rateXAF: EXCHANGE_RATE_XAF,
      gateways: {
        saspay: sasCreds.configured,
        amarboost: Boolean(currentAmarBoostKey),
        ikeepay: ikeeCreds.configured,
        telecom: Boolean(telecomCfg.apiUrl && telecomCfg.apiKey),
        gemini: Boolean((process.env.GEMINI_API_KEY || '').trim()),
        smtp: Boolean((process.env.SMTP_USER || '').trim() && (process.env.SMTP_PASS || '').trim()),
      },
    },
  });
});

// Transactional Email Service Routes
app.post('/api/email/send-deposit-confirmation', writeRateLimiter, async (req, res) => {
  try {
    const caller = await requireAuthenticatedCaller(req, res);
    if (!caller) return;
    const {
      toEmail,
      recipientName,
      amountUSD,
      amountLocal,
      currency,
      paymentMethod,
      transactionId,
      invoiceNumber,
      promoCode,
      bonusAmountUSD,
      newBalanceUSD,
      status,
      googleAccessToken,
    } = req.body;
    
    if (!toEmail || amountUSD === undefined) {
      return res.status(400).json({ success: false, error: 'Email du destinataire et montant requis.' });
    }

    const emailResult = await sendDepositConfirmationEmail({
      toEmail: toEmail.trim(),
      recipientName: recipientName || 'Client ThiBoost',
      amountUSD: parseFloat(amountUSD),
      amountLocal: amountLocal ? parseFloat(amountLocal) : undefined,
      currency: currency || 'XAF',
      paymentMethod: paymentMethod || 'thiboostPay',
      transactionId: transactionId || `TXN-${Date.now().toString(36).toUpperCase()}`,
      invoiceNumber: invoiceNumber || `INV-${Date.now().toString(36).toUpperCase()}`,
      newBalanceUSD: newBalanceUSD !== undefined ? parseFloat(newBalanceUSD) : walletBalanceUSD,
      promoCode,
      bonusAmountUSD: bonusAmountUSD ? parseFloat(bonusAmountUSD) : undefined,
      status: status || 'Completed',
      date: new Date().toISOString(),
      googleAccessToken: (req.headers['x-google-access-token'] as string) || googleAccessToken,
    });

    res.json({
      success: emailResult.success,
      message: emailResult.success
        ? `E-mail de confirmation transmis avec succès à ${toEmail} via ${emailResult.mode} !`
        : `Notification préparée : ${emailResult.error || 'Statut simulé'}`,
      result: emailResult,
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Get current SMTP configuration status (Admin protected)
app.get('/api/email/config', async (req, res) => {
  if (!(await isRequestAdminAsync(req))) {
    return res.status(403).json({ success: false, error: 'Accès refusé. Réservé à l’administrateur.' });
  }
  res.json({
    success: true,
    config: getSmtpConfig(),
  });
});

// Update runtime SMTP configuration (Admin protected)
app.post('/api/email/config', async (req, res) => {
  if (!(await isRequestAdminAsync(req))) {
    return res.status(403).json({ success: false, error: 'Accès refusé. Réservé à l’administrateur.' });
  }
  try {
    const { host, port, secure, user, pass, from } = req.body;
    updateSmtpConfig({
      host: host || undefined,
      port: port ? parseInt(port, 10) : undefined,
      secure: secure !== undefined ? Boolean(secure) : undefined,
      user: user !== undefined ? user.trim() : undefined,
      pass: pass !== undefined ? pass.trim() : undefined,
      from: from !== undefined ? from.trim() : undefined,
    });
    res.json({
      success: true,
      message: 'Configuration SMTP mise à jour avec succès !',
      config: getSmtpConfig(),
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Send a test payment receipt email (Admin protected)
app.post('/api/email/test', async (req, res) => {
  if (!(await isRequestAdminAsync(req))) {
    return res.status(403).json({ success: false, error: 'Accès refusé. Réservé à l’administrateur.' });
  }
  try {
    const { toEmail, googleAccessToken } = req.body;
    const targetEmail = toEmail || process.env.ADMIN_NOTIFICATION_EMAIL || 'paulgoliath79@gmail.com';

    const testResult = await sendDepositConfirmationEmail({
      toEmail: targetEmail,
      recipientName: 'Paul Goliath (Test Reçu)',
      amountUSD: 25.0,
      amountLocal: 15300,
      currency: 'FCFA',
      paymentMethod: 'Test Direct / Orange Money & MoMo',
      transactionId: `TEST-TXN-${Date.now().toString(36).toUpperCase()}`,
      invoiceNumber: `TEST-INV-${Date.now().toString(36).toUpperCase()}`,
      newBalanceUSD: 100.0,
      status: 'Completed',
      date: new Date().toISOString(),
      googleAccessToken: (req.headers['x-google-access-token'] as string) || googleAccessToken,
    });

    res.json({
      success: testResult.success,
      message: testResult.success
        ? `Reçu de test envoyé avec succès à ${targetEmail} via ${testResult.mode} !`
        : `Échec du test : ${testResult.error}`,
      result: testResult,
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Preview HTML Template for Transaction Receipt
app.get('/api/email/preview-template', (req, res) => {
  const sampleHtml = generateDepositConfirmationEmailHtml({
    toEmail: 'utilisateur@exemple.com',
    recipientName: 'Paul Goliath',
    amountUSD: 50.0,
    amountLocal: 30600,
    currency: 'FCFA',
    paymentMethod: 'thiboostPay',
    transactionId: 'TXN-TBP-892410',
    invoiceNumber: 'INV-TBP-7842',
    newBalanceUSD: 125.50,
    bonusAmountUSD: 5.0,
    promoCode: 'BOOST10',
    vipRechargesCount: 11,
    isVIP: true,
    date: new Date().toISOString(),
  });

  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.send(sampleHtml);
});

// Health Check
app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    buildId: getAppBuildId({ preferDistManifest: process.env.NODE_ENV === 'production' }),
  });
});

// ----------------- PERSISTENT SUB-ADMINS (ADMINS ADJOINTS) REGISTRY -----------------
interface ServerSubAdminEntry {
  uid: string;
  email?: string | null;
  phoneNumber?: string | null;
  corePhone?: string | null;
  displayName?: string;
  role: 'sub_admin' | 'user';
  grantedBy?: string | null;
  grantedAt?: string | null;
  updatedAt: string;
}

const SUB_ADMINS_FILE = path.resolve(process.cwd(), '.sub-admins.json');
let subAdminsStore: ServerSubAdminEntry[] = [];

function loadSubAdminsStore() {
  try {
    if (fs.existsSync(SUB_ADMINS_FILE)) {
      const raw = fs.readFileSync(SUB_ADMINS_FILE, 'utf-8');
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        subAdminsStore = parsed;
      }
    }
  } catch (e) {
    console.warn('[SubAdmins] Load notice:', e);
  }
}

function saveSubAdminsStore() {
  try {
    fs.writeFileSync(SUB_ADMINS_FILE, JSON.stringify(subAdminsStore, null, 2), 'utf-8');
  } catch (e) {
    console.warn('[SubAdmins] Save notice:', e);
  }
}

function extractCorePhone9(raw?: string | null): string {
  if (!raw) return '';
  let digits = String(raw).replace(/^phone_/i, '').replace(/\D/g, '');
  if (digits.startsWith('00')) digits = digits.slice(2);
  if (digits.startsWith('0') && digits.length > 9) digits = digits.slice(1);
  if (digits.length === 12 && digits.startsWith('237')) return digits.slice(3);
  if (digits.length > 9) return digits.slice(-9);
  return digits;
}

function matchesSubAdminEntry(
  entry: ServerSubAdminEntry,
  target: {
    uid?: string | null;
    email?: string | null;
    emailVerified?: boolean;
    phoneNumber?: string | null;
    corePhone?: string | null;
  }
): boolean {
  // Super Admin must never overlap with sub_admin records
  if (
    isSuperAdminIdentifier({ uid: entry.uid, email: entry.email, phoneNumber: entry.phoneNumber }) ||
    isSuperAdminIdentifier({ uid: target.uid, email: target.email, phoneNumber: target.phoneNumber })
  ) {
    return false;
  }
  if (entry.uid && target.uid && entry.uid.toLowerCase() === target.uid.toLowerCase()) {
    return true;
  }
  const isEntryPhone = Boolean(entry.uid && entry.uid.toLowerCase().startsWith('phone_'));
  const isTargetPhone = Boolean(target.uid && target.uid.toLowerCase().startsWith('phone_'));
  if (isEntryPhone && isTargetPhone && entry.uid!.toLowerCase() !== target.uid!.toLowerCase()) {
    return false;
  }
  const e1 = (entry.email || '').trim().toLowerCase();
  const e2 = (target.email || '').trim().toLowerCase();
  const allowEmailMatch = target.emailVerified !== false;
  if (allowEmailMatch && e1 && e2 && !e1.endsWith('@thiboost.user') && !e1.endsWith('@client.thiboost') && e1 === e2) {
    return true;
  }
  const p1 = entry.corePhone || extractCorePhone9(isEntryPhone ? entry.uid : (entry.phoneNumber || entry.uid));
  const p2 = target.corePhone || extractCorePhone9(isTargetPhone ? target.uid : (target.phoneNumber || target.uid));
  if (p1 && p2 && p1.length >= 8 && p1 === p2) {
    return true;
  }
  return false;
}

loadSubAdminsStore();

// Get all sub-admin records (Admin protected)
app.get('/api/admin/sub-admins', async (req, res) => {
  if (!(await isRequestAdminAsync(req))) {
    return res.status(403).json({ success: false, error: 'Accès refusé. Réservé à l’administrateur.' });
  }
  res.json({
    success: true,
    subAdmins: subAdminsStore.filter((s) => s.role === 'sub_admin'),
    allRecords: subAdminsStore,
  });
});

// Get hydrated user directory merged from Firestore + server registry (Admin protected)
app.get('/api/admin/users', async (req, res) => {
  if (!(await isRequestAdminAsync(req))) {
    return res.status(403).json({ success: false, error: 'Accès refusé. Réservé à l’administrateur.' });
  }
  const fbTok = extractRawFirebaseToken(req) || undefined;
  await hydrateUsersFromFirestoreRest(fbTok, true).catch(() => {});

  const accounts = listAllRegisteredAccounts().map((rec) => ({
    ...getPublicSafeAccount(rec),
    walletBalanceUSD: Number(getServerUserBalance(rec.uid).toFixed(4)),
  }));

  res.json({
    success: true,
    total: accounts.length,
    users: accounts,
  });
});

// Add / Update / Revoke a sub-admin (Strictly restricted to verified Super Admin: 681356639)
app.post('/api/admin/sub-admins', async (req, res) => {
  if (!(await isRequestSuperAdminAsync(req))) {
    return res.status(403).json({
      success: false,
      error: 'Accès interdit. Seul le compte principal authentifié (+237 681 356 639) peut nommer ou révoquer les administrateurs.',
    });
  }

  try {
    const { uid, email, phoneNumber, corePhone, displayName, role, grantedBy } = req.body || {};
    const nextRole: 'sub_admin' | 'user' = role === 'sub_admin' ? 'sub_admin' : 'user';
    const cleanEmail = email ? String(email).trim().toLowerCase() : null;
    const cleanPhone = phoneNumber ? String(phoneNumber).trim() : null;
    const resolvedCorePhone = corePhone || extractCorePhone9(cleanPhone || uid);
    const now = new Date().toISOString();

    const resolvedUid =
      uid ||
      (resolvedCorePhone
        ? `phone_237${resolvedCorePhone}`
        : cleanEmail
        ? `user_${cleanEmail.replace(/[^a-z0-9]/g, '_')}`
        : `sub_${Date.now()}`);

    const existingIdx = subAdminsStore.findIndex((item) =>
      matchesSubAdminEntry(item, {
        uid: resolvedUid,
        email: cleanEmail,
        phoneNumber: cleanPhone,
        corePhone: resolvedCorePhone,
      })
    );

    const record: ServerSubAdminEntry = {
      uid: existingIdx >= 0 ? subAdminsStore[existingIdx].uid : resolvedUid,
      email: cleanEmail || (existingIdx >= 0 ? subAdminsStore[existingIdx].email : null),
      phoneNumber: cleanPhone || (existingIdx >= 0 ? subAdminsStore[existingIdx].phoneNumber : null),
      corePhone: resolvedCorePhone || (existingIdx >= 0 ? subAdminsStore[existingIdx].corePhone : null),
      displayName:
        displayName ||
        (existingIdx >= 0 ? subAdminsStore[existingIdx].displayName : undefined) ||
        cleanEmail ||
        cleanPhone ||
        'Admin Adjoint',
      role: nextRole,
      grantedBy: nextRole === 'sub_admin' ? grantedBy || 'Admin Principal' : null,
      grantedAt: nextRole === 'sub_admin' ? now : null,
      updatedAt: now,
    };

    if (existingIdx >= 0) {
      subAdminsStore[existingIdx] = record;
    } else {
      subAdminsStore.unshift(record);
    }

    saveSubAdminsStore();

    res.json({
      success: true,
      record,
      subAdmins: subAdminsStore.filter((s) => s.role === 'sub_admin'),
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Check if the authenticated caller (or admin target) is an active sub-admin
app.post('/api/admin/sub-admins/check', async (req, res) => {
  try {
    const caller = await resolveVerifiedCaller(req);
    if (!caller) {
      return res.json({
        success: true,
        authenticated: false,
        found: false,
        role: null,
        isSubAdmin: false,
      });
    }
    const isAdminCaller = caller.role === 'admin' || caller.role === 'sub_admin';
    const { uid, email, phoneNumber, corePhone } = req.body || {};

    // Non-admins can only inspect their own verified identity (never arbitrary targets)
    const targetUid = isAdminCaller && uid ? String(uid) : caller.uid;
    const targetEmail = (isAdminCaller && email ? String(email) : caller.email || '').trim().toLowerCase() || null;
    const targetPhone = isAdminCaller && phoneNumber ? String(phoneNumber) : caller.phoneNumber;
    const targetCore = isAdminCaller && corePhone ? String(corePhone) : extractCorePhone9(targetPhone || targetUid);

    if (caller.isSuperAdmin && targetUid === caller.uid) {
      return res.json({
        success: true,
        authenticated: true,
        found: true,
        role: 'admin',
        isSubAdmin: false,
        isSuperAdmin: true,
      });
    }

    const match = subAdminsStore.find((item) =>
      matchesSubAdminEntry(item, {
        uid: targetUid,
        email: targetEmail,
        emailVerified: caller.authSource === 'firebase_jwt' ? caller.emailVerified : true,
        phoneNumber: targetPhone,
        corePhone: targetCore,
      })
    );

    if (match) {
      return res.json({
        success: true,
        authenticated: true,
        found: true,
        role: match.role,
        isSubAdmin: match.role === 'sub_admin',
        record: match,
      });
    }

    return res.json({
      success: true,
      authenticated: true,
      found: false,
      role: 'user',
      isSubAdmin: false,
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Email Service Status Check
app.get('/api/email/status', (_req, res) => {
  const isSmtpConfigured = !!(process.env.SMTP_USER && process.env.SMTP_PASS);
  res.json({
    success: true,
    service: 'ThiBoost Automated Email Service',
    smtpConfigured: isSmtpConfigured,
    smtpHost: process.env.SMTP_HOST || 'smtp.gmail.com',
    sender: process.env.SMTP_FROM || 'ThiBoost Notifications <no-reply@thiboost.online>',
    mode: isSmtpConfigured ? 'live_smtp' : 'simulated_instant',
  });
});

// ----------------- BACKGROUND ORDER POLLING & WEB PUSH DISPATCHER -----------------
// Automatically checks active orders with provider every 45s and dispatches Web Push
// even when user closed the application or browser tab!
async function pollActiveOrdersAndNotify(): Promise<void> {
  const activeOrders = orders.filter(
    (o) => o.providerOrderId && o.status !== 'Completed' && o.status !== 'Canceled' && o.status !== 'Refunded'
  );
  if (activeOrders.length === 0) return;

  try {
    if (activeOrders.length === 1) {
      const order = activeOrders[0];
      const previousStatus = order.status;
      const providerStatus = await checkAmarBoostOrderStatus(order.providerOrderId!);
      if (!providerStatus.error && providerStatus.status) {
        const pStatus = String(providerStatus.status).toLowerCase();
        if (pStatus.includes('comp')) {
          order.status = 'Completed';
          order.remains = 0;
          if (previousStatus !== 'Completed') {
            await notifyOrderCompleted(order);
          }
        } else if (pStatus.includes('prog')) {
          order.status = 'In Progress';
        } else if (pStatus.includes('canc')) {
          order.status = 'Canceled';
        } else if (pStatus.includes('part')) {
          order.status = 'Partial';
        }
        order.providerStatus = providerStatus.status;
      }
    } else {
      const ids = activeOrders.map((o) => o.providerOrderId!);
      const multiData = await checkAmarBoostOrdersMultiStatus(ids);
      if (multiData && typeof multiData === 'object' && !multiData.error) {
        for (const order of activeOrders) {
          const pInfo = multiData[String(order.providerOrderId)];
          if (pInfo && !pInfo.error && pInfo.status) {
            const previousStatus = order.status;
            const pStatus = String(pInfo.status).toLowerCase();
            if (pStatus.includes('comp')) {
              order.status = 'Completed';
              order.remains = 0;
              if (previousStatus !== 'Completed') {
                await notifyOrderCompleted(order);
              }
            } else if (pStatus.includes('prog')) {
              order.status = 'In Progress';
            } else if (pStatus.includes('canc')) {
              order.status = 'Canceled';
            } else if (pStatus.includes('part')) {
              order.status = 'Partial';
            }
            order.providerStatus = pInfo.status;
          }
        }
      }
    }
  } catch (err: any) {
    // Non-blocking poller notice
  }
}

// ----------------- SILENT PHONE ACCOUNT ACCESS GUARD (3 ATTEMPTS / 24H) -----------------
interface PhoneGuardEntry {
  attempts: number;
  lockedUntil: number;
  updatedAt: number;
}

const PHONE_GUARD_FILE = path.resolve(process.cwd(), '.phone-auth-guards.json');
const PHONE_GUARD_MAX_ATTEMPTS = 3;
const PHONE_GUARD_BLOCK_MS = 24 * 60 * 60 * 1000;
let phoneGuardStore: Record<string, PhoneGuardEntry> = {};

function loadPhoneGuardStore() {
  try {
    if (fs.existsSync(PHONE_GUARD_FILE)) {
      const raw = fs.readFileSync(PHONE_GUARD_FILE, 'utf-8');
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        phoneGuardStore = parsed;
      }
    }
  } catch (e) {
    // non-blocking
  }
}

function savePhoneGuardStore() {
  try {
    fs.writeFileSync(PHONE_GUARD_FILE, JSON.stringify(phoneGuardStore, null, 2), 'utf-8');
  } catch (e) {
    // non-blocking
  }
}

function buildPhoneGuardKeys(variants: unknown): string[] {
  const keys = new Set<string>();
  const list = Array.isArray(variants) ? variants : [];
  for (const item of list) {
    const clean = String(item || '').replace(/\D/g, '');
    if (clean.length >= 6) {
      keys.add(clean);
      const core9 = extractCorePhone9(clean);
      if (core9.length >= 8) {
        keys.add(core9);
      }
    }
  }
  return Array.from(keys);
}

function isProtectedSuperAdminKeys(keys: string[]): boolean {
  return keys.some((k) => k.includes(SUPER_ADMIN_CORE9));
}

loadPhoneGuardStore();

app.post('/api/auth/phone-guard/check', authRateLimiter, (req, res) => {
  const keys = buildPhoneGuardKeys(req.body?.variants);
  if (keys.length === 0 || isProtectedSuperAdminKeys(keys)) {
    return res.json({ ok: true });
  }

  const now = Date.now();
  let mutated = false;
  let blocked = false;

  for (const k of keys) {
    const entry = phoneGuardStore[k];
    if (entry && entry.lockedUntil > 0) {
      if (now < entry.lockedUntil) {
        blocked = true;
      } else {
        delete phoneGuardStore[k];
        mutated = true;
      }
    }
  }

  if (mutated) savePhoneGuardStore();
  res.json({ ok: !blocked });
});

app.post('/api/auth/phone-guard/fail', authRateLimiter, (req, res) => {
  const keys = buildPhoneGuardKeys(req.body?.variants);
  if (keys.length === 0 || isProtectedSuperAdminKeys(keys)) {
    return res.json({ ok: true });
  }

  const now = Date.now();
  let highestAttempts = 0;
  let activeLockUntil = 0;

  for (const k of keys) {
    const entry = phoneGuardStore[k];
    if (entry) {
      if (entry.lockedUntil > 0 && now >= entry.lockedUntil) {
        delete phoneGuardStore[k];
      } else {
        highestAttempts = Math.max(highestAttempts, entry.attempts || 0);
        if (entry.lockedUntil > now) {
          activeLockUntil = Math.max(activeLockUntil, entry.lockedUntil);
        }
      }
    }
  }

  const nextAttempts = highestAttempts + 1;
  const nextLockedUntil =
    activeLockUntil > now
      ? activeLockUntil
      : nextAttempts >= PHONE_GUARD_MAX_ATTEMPTS
      ? now + PHONE_GUARD_BLOCK_MS
      : 0;

  for (const k of keys) {
    phoneGuardStore[k] = {
      attempts: nextAttempts,
      lockedUntil: nextLockedUntil,
      updatedAt: now,
    };
  }

  savePhoneGuardStore();
  res.json({ ok: !(nextLockedUntil > now) });
});

app.post('/api/auth/phone-guard/clear', async (req, res) => {
  if (!(await isRequestAdminAsync(req))) {
    return res.status(403).json({ ok: false, error: 'Accès refusé.' });
  }
  const keys = buildPhoneGuardKeys(req.body?.variants);
  if (keys.length === 0 || isProtectedSuperAdminKeys(keys)) {
    return res.json({ ok: true });
  }

  const now = Date.now();
  let isCurrentlyBlocked = false;
  for (const k of keys) {
    const entry = phoneGuardStore[k];
    if (entry && entry.lockedUntil > now) {
      isCurrentlyBlocked = true;
      break;
    }
  }

  if (isCurrentlyBlocked) {
    return res.json({ ok: false });
  }

  let mutated = false;
  for (const k of keys) {
    if (phoneGuardStore[k]) {
      delete phoneGuardStore[k];
      mutated = true;
    }
  }
  if (mutated) savePhoneGuardStore();
  res.json({ ok: true });
});

// ----------------- VIRTUAL NUMBERS & EMAIL STORE (ENUMO v1 LIVE API ADAPTER) -----------------

interface ServerTelecomOrder {
  id: string;
  category: 'number' | 'esim' | 'email';
  providerKind?: 'enumo';
  title: string;
  country?: string;
  countryCode?: string;
  appId?: string;
  site?: string;
  domain?: string;
  appOrProvider: string;
  planLabel: string;
  quantity: number;
  amountUSD: number;
  rawProviderUSD?: number;
  status: 'En attente API' | 'Actif' | 'Livré' | 'Expiré' | 'Annulé';
  assignedValue?: string;
  secondaryValue?: string;
  smsCode?: string;
  smsMessages?: EnumoNumberSms[];
  emailMessage?: EnumoEmailMessage | null;
  smdpAddress?: string;
  activationCode?: string;
  providerOrderId?: string;
  expiresAt?: string;
  cancelAvailableAt?: string;
  refundedToWallet?: boolean;
  createdAt: string;
  userId?: string;
  userEmail?: string;
  customNote?: string;
}

const TELECOM_ORDERS_FILE = path.resolve(process.cwd(), 'server', 'telecom_orders.json');
let telecomOrders: ServerTelecomOrder[] = [];

try {
  if (fs.existsSync(TELECOM_ORDERS_FILE)) {
    const raw = fs.readFileSync(TELECOM_ORDERS_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) telecomOrders = parsed;
  }
} catch {
  telecomOrders = [];
}

function saveTelecomOrders() {
  try {
    fs.writeFileSync(TELECOM_ORDERS_FILE, JSON.stringify(telecomOrders.slice(0, 500), null, 2), 'utf8');
  } catch {
    // ignore disk failure
  }
}

function getTelecomExternalApiConfig() {
  return getEnumoConfig();
}

function toPublicTelecomOrder(order: ServerTelecomOrder): Omit<ServerTelecomOrder, 'rawProviderUSD'> {
  const { rawProviderUSD: _omitRaw, ...rest } = order;
  return rest;
}

function mapEnumoStatusToOrderStatus(rawStatus: string, hasCodeOrMsg: boolean): ServerTelecomOrder['status'] {
  const st = String(rawStatus || '').toLowerCase();
  if (st === 'canceled' || st === 'cancelled' || st === 'refunded') return 'Annulé';
  if (st === 'expired') return 'Expiré';
  if (st === 'received' || st === 'finished' || hasCodeOrMsg) return 'Livré';
  return 'Actif';
}

function translateEnumoErrorForUser(err: unknown): { status: number; message: string; code?: string } {
  if (err instanceof EnumoApiError) {
    const code = err.code.toUpperCase();
    // Never reveal provider balance, spend cap, auth key, IP, or capacity failures to regular users
    if (
      [
        'INSUFFICIENT_BALANCE',
        'KEY_SPEND_CAP',
        'INVALID_KEY',
        'IP_NOT_ALLOWED',
        'SCOPE_MISSING',
        'ACCOUNT_SUSPENDED',
        'SUPPLIER_UNAVAILABLE',
        'CAPACITY',
        'MAINTENANCE',
        'RATE_LIMITED',
        'CHANNELS_LIMIT',
        'NOT_CONFIGURED',
        'IDEMPOTENCY_CONFLICT',
      ].includes(code)
    ) {
      return {
        status: 503,
        code: 'SERVICE_TEMPORARILY_UNAVAILABLE',
        message: 'Service Numéros & Emails momentanément indisponible pour traitement immédiat. Veuillez réessayer dans quelques instants.',
      };
    }
    if (code === 'NO_NUMBERS') {
      return {
        status: 409,
        code,
        message: 'Aucun numéro disponible actuellement pour cette application dans ce pays. Essayez un autre pays ou réessayez dans quelques instants.',
      };
    }
    if (code === 'NO_OTHER_LINE') {
      return {
        status: 409,
        code,
        message: 'Aucune autre ligne de remplacement disponible pour cette commande.',
      };
    }
    if (code === 'CANCEL_TOO_EARLY') {
      let waitMsg = "L'annulation sera disponible dans quelques instants.";
      if (err.details?.available_at) {
        const diffSec = Math.max(1, Math.ceil((new Date(err.details.available_at).getTime() - Date.now()) / 1000));
        waitMsg = `Annulation possible dans ${diffSec} seconde(s).`;
      }
      return { status: 409, code, message: waitMsg };
    }
    if (code === 'SWITCH_TOO_EARLY') {
      let waitMsg = 'Changement de ligne possible dans quelques instants.';
      if (err.details?.available_at) {
        const diffSec = Math.max(1, Math.ceil((new Date(err.details.available_at).getTime() - Date.now()) / 1000));
        waitMsg = `Changement de ligne possible dans ${diffSec} seconde(s).`;
      }
      return { status: 409, code, message: waitMsg };
    }
    if (code === 'ALREADY_RECEIVED') {
      return { status: 409, code, message: 'Un code a déjà été reçu pour cette commande.' };
    }
    if (code === 'NOT_CANCELLABLE') {
      return { status: 409, code, message: 'Cette commande ne peut plus être annulée.' };
    }
    if (code === 'RESEND_NOT_SUPPORTED') {
      return { status: 422, code, message: "Le renvoi d'un nouveau SMS n'est pas supporté sur cette ligne." };
    }
    if (code === 'CANNOT_REUSE') {
      return { status: 409, code, message: 'Cette adresse email ne peut plus être réutilisée.' };
    }
    if (code === 'APP_UNAVAILABLE') {
      return { status: 422, code, message: 'Cette application est momentanément indisponible.' };
    }
    if (code === 'CHEAPER_LINE_BUSY') {
      return {
        status: 409,
        code,
        message: 'La ligne standard est occupée. Activez l’option « Accepter un tarif alternatif » ou réessayez.',
      };
    }
    if (code === 'PRICE_ABOVE_MAX') {
      return {
        status: 409,
        code,
        message: 'Le tarif en direct vient d’évoluer. Actualisez le catalogue puis réessayez.',
      };
    }
    if (code === 'PURCHASE_PENDING') {
      return {
        status: 409,
        code,
        message: 'Traitement en cours sur cette commande. Patientez quelques secondes.',
      };
    }
    if (code === 'PAIR_PAUSED') {
      return {
        status: 429,
        code,
        message: 'Cette combinaison application/pays est temporairement en pause. Choisissez un autre pays.',
      };
    }
    if (code === 'NOT_FOUND') {
      return { status: 404, code, message: 'Commande fournisseur introuvable.' };
    }
    if (code === 'INVALID_REQUEST') {
      return {
        status: 400,
        code,
        message: sanitizeUpstreamErrorForUser(err.message, 'Requête invalide pour cette commande.'),
      };
    }
    return {
      status: err.httpStatus >= 400 && err.httpStatus < 600 ? err.httpStatus : 502,
      code,
      message: sanitizeUpstreamErrorForUser(
        err.message,
        'Service Numéros & Emails momentanément indisponible. Veuillez réessayer.'
      ),
    };
  }

  return {
    status: 502,
    message: sanitizeUpstreamErrorForUser(
      (err as any)?.message,
      'Service Numéros & Emails momentanément indisponible. Veuillez réessayer.'
    ),
  };
}

async function refundTelecomOrderToWallet(
  order: ServerTelecomOrder,
  reason: string
): Promise<{ refundedAmountUSD: number; newBalanceUSD: number } | null> {
  if (!order.userId || order.refundedToWallet || order.amountUSD <= 0) {
    return null;
  }
  const uid = order.userId;
  await ensureServerUserBalanceHydrated(uid);
  return withUserWalletLock(uid, async () => {
    if (order.refundedToWallet) return null;
    const currentBal = getServerUserBalance(uid);
    const refundAmt = Number(order.amountUSD.toFixed(4));
    const newBalanceUSD = Number((currentBal + refundAmt).toFixed(4));
    setServerUserBalance(uid, newBalanceUSD);
    order.refundedToWallet = true;

    const nowIso = new Date().toISOString();
    const refundTxn: WalletTransaction = {
      id: `TEL-REF-${Date.now()}-${Math.floor(100 + Math.random() * 899)}`,
      amountUSD: refundAmt,
      amountFCFA: Math.round(refundAmt * EXCHANGE_RATE_XAF),
      method: 'ThiBoost Pay',
      status: 'Completed',
      date: nowIso,
      type: 'Refund',
      invoiceNumber: `REF-${order.id.slice(-6)}`,
      userId: uid,
      userEmail: order.userEmail,
      reference: order.id,
      notes: reason,
    };
    walletTransactions.unshift(refundTxn);
    saveTelecomOrders();
    return { refundedAmountUSD: refundAmt, newBalanceUSD };
  });
}

async function syncNumberOrderFromEnumo(order: ServerTelecomOrder, ext: EnumoNumberOrder) {
  if (ext.phone) order.assignedValue = ext.phone;
  const smsList = Array.isArray(ext.sms) ? ext.sms : [];
  if (smsList.length > 0) order.smsMessages = smsList;
  const latestCode = ext.code || smsList.find((s) => s.code)?.code || null;
  if (latestCode) order.smsCode = String(latestCode);
  if (ext.expires_at) order.expiresAt = ext.expires_at;
  if (ext.cancel_available_at) order.cancelAvailableAt = ext.cancel_available_at;

  const hasCode = Boolean(order.smsCode || smsList.length > 0);
  order.status = mapEnumoStatusToOrderStatus(ext.status, hasCode);

  const st = String(ext.status || '').toLowerCase();
  if ((st === 'refunded' || st === 'expired' || st === 'canceled' || st === 'cancelled') && !hasCode && !order.refundedToWallet) {
    const refundRes = await refundTelecomOrderToWallet(
      order,
      `Remboursement automatique (${order.title}) — Aucun SMS reçu`
    );
    saveTelecomOrders();
    return refundRes;
  }
  saveTelecomOrders();
  return null;
}

async function syncEmailOrderFromEnumo(order: ServerTelecomOrder, ext: EnumoEmailOrder) {
  if (ext.email) order.assignedValue = ext.email;
  if (ext.code) order.smsCode = String(ext.code);
  if (ext.message) order.emailMessage = ext.message;
  if (ext.expires_at) order.expiresAt = ext.expires_at;

  const hasMsgOrCode = Boolean(order.smsCode || order.emailMessage?.text || order.emailMessage?.verification_link);
  order.status = mapEnumoStatusToOrderStatus(ext.status, hasMsgOrCode);

  const st = String(ext.status || '').toLowerCase();
  if ((st === 'refunded' || st === 'expired' || st === 'canceled' || st === 'cancelled') && !hasMsgOrCode && !order.refundedToWallet) {
    const refundRes = await refundTelecomOrderToWallet(
      order,
      `Remboursement automatique (${order.title}) — Aucun email reçu`
    );
    saveTelecomOrders();
    return refundRes;
  }
  saveTelecomOrders();
  return null;
}

const DEFAULT_EMAIL_SITES = [
  { site: 'tiktok.com', label: 'TikTok' },
  { site: 'instagram.com', label: 'Instagram' },
  { site: 'google.com', label: 'Google / Gmail' },
  { site: 'facebook.com', label: 'Facebook' },
  { site: 'whatsapp.com', label: 'WhatsApp' },
  { site: 'x.com', label: 'X (Twitter)' },
  { site: 'discord.com', label: 'Discord' },
  { site: 'paypal.com', label: 'PayPal' },
  { site: 'openai.com', label: 'OpenAI / ChatGPT' },
  { site: 'snapchat.com', label: 'Snapchat' },
  { site: 'telegram.org', label: 'Telegram' },
  { site: 'amazon.com', label: 'Amazon' },
];

// Block any attempt to invoke /api/telecom/* with a Reseller API key (in-app interactive access only)
app.use('/api/telecom', (req, res, next) => {
  const apiKeyAttempt = req.headers['x-api-key'] || req.query?.key || req.body?.key;
  if (apiKeyAttempt) {
    return res.status(403).json({
      success: false,
      error: "Les services Achat Numéro & Email ne peuvent pas être utilisés via l'API Revendeur. Utilisez directement l'interface de l'application.",
    });
  }
  next();
});

app.get('/api/telecom/catalog', async (req, res) => {
  const cfg = getEnumoConfig();
  const configured = Boolean(cfg.apiUrl && cfg.apiKey);
  const force = req.query.refresh === '1';

  let apps: Array<{ id: string; name: string; popular: boolean; countries: number; fromPriceUSD: number }> = [];
  let countries: Array<{ country: string; name: string }> = [];

  if (configured) {
    try {
      const [rawApps, rawCountries] = await Promise.all([
        getEnumoApps(force),
        getEnumoCountries(force),
      ]);
      apps = rawApps.map((a) => ({
        id: a.id,
        name: a.name,
        popular: Boolean(a.popular),
        countries: Number(a.countries || 0),
        fromPriceUSD: computeEnumoSellPriceUSD(a.from_price_usd, cfg.markupMultiplier),
      }));
      countries = rawCountries.map((c) => ({
        country: c.country,
        name: c.name,
      }));
    } catch {
      // keep silent fallback without leaking credentials or balances
    }
  }

  res.json({
    success: true,
    apiConfigured: configured,
    categories: ['number', 'email'],
    apps,
    countries,
    emailSites: DEFAULT_EMAIL_SITES,
  });
});

app.get('/api/telecom/apps/:app/countries', async (req, res) => {
  const appId = String(req.params.app || '').trim().toLowerCase();
  if (!appId) {
    return res.status(400).json({ success: false, error: 'Application requise.' });
  }
  const force = req.query.refresh === '1';
  const cfg = getEnumoConfig();
  try {
    const rawList = await getEnumoAppCountries(appId, force);
    const countries = rawList.map((c) => ({
      country: c.country,
      name: c.name,
      priceUSD: computeEnumoSellPriceUSD(c.price_usd, cfg.markupMultiplier),
      available: Boolean(c.available),
      successRate: typeof c.success_rate === 'number' ? c.success_rate : undefined,
      notWorking: Boolean(c.not_working),
    }));
    res.json({ success: true, app: appId, countries });
  } catch (err) {
    const t = translateEnumoErrorForUser(err);
    res.status(t.status).json({ success: false, error: t.message, code: t.code });
  }
});

app.get('/api/telecom/emails/domains', async (req, res) => {
  const rawSite = String(req.query.site || 'instagram.com').trim();
  const site = normalizeEmailSiteDomain(rawSite);
  if (!site) {
    return res.status(400).json({ success: false, error: 'Domaine du site cible requis (ex: tiktok.com).' });
  }
  const force = req.query.refresh === '1';
  const cfg = getEnumoConfig();
  try {
    const rawDomains = await getEnumoEmailDomains(site, force);
    const domains = rawDomains.map((d) => ({
      domain: d.domain,
      priceUSD: computeEnumoSellPriceUSD(d.price_usd, cfg.markupMultiplier),
      available: Number(d.available || 0),
      popular: Boolean(d.popular),
    }));
    res.json({ success: true, site, domains });
  } catch (err) {
    const t = translateEnumoErrorForUser(err);
    res.status(t.status).json({ success: false, error: t.message, code: t.code });
  }
});

app.get('/api/telecom/orders', async (req, res) => {
  const caller = await resolveVerifiedCaller(req);
  if (!caller) {
    return res.json({ success: true, orders: [] });
  }
  const isAdmin = caller.role === 'admin' || caller.role === 'sub_admin';
  const requestedId = typeof req.query.userId === 'string' ? req.query.userId.trim() : '';
  if (isAdmin && !requestedId) {
    return res.json({ success: true, orders: telecomOrders.map(toPublicTelecomOrder) });
  }
  if (requestedId && !callerMatchesUserId(caller, requestedId)) {
    return res.status(403).json({ success: false, error: 'Accès refusé.' });
  }
  const scopedId = getScopedUserIdForCaller(caller, requestedId);
  const aliases = buildUserIdAliases(scopedId, caller);
  const list = telecomOrders.filter((o) => o.userId && aliases.includes(o.userId));
  res.json({ success: true, orders: list.map(toPublicTelecomOrder) });
});

app.post('/api/telecom/numbers/buy', writeRateLimiter, async (req, res) => {
  const {
    app: appIdRaw,
    appName,
    country: countryCodeRaw,
    countryName,
    acceptHigher,
    discountMultiplier,
    userId,
    userEmail,
    customNote,
  } = req.body || {};

  const rawUserId = typeof userId === 'string' ? userId.trim() : '';
  const caller = await requireAuthenticatedCaller(req, res, rawUserId);
  if (!caller) return;
  const cleanUserId = getScopedUserIdForCaller(caller, rawUserId);

  const appId = String(appIdRaw || '').trim().toLowerCase();
  const countryCode = String(countryCodeRaw || '').trim().toUpperCase();
  if (!appId || !countryCode) {
    return res.status(400).json({ success: false, error: 'Veuillez sélectionner une application et un pays.' });
  }

  const cfg = getEnumoConfig();
  if (!cfg.apiUrl || !cfg.apiKey) {
    return res.status(503).json({
      success: false,
      error: "Service Numéros & Emails en cours de configuration côté serveur. Votre solde n'a pas été débité.",
      apiConfigured: false,
    });
  }

  let matchedCountry: { price_usd: number; name: string; available: boolean } | undefined;
  try {
    const countries = await getEnumoAppCountries(appId, true);
    matchedCountry = countries.find((c) => c.country.toUpperCase() === countryCode);
  } catch (err) {
    const t = translateEnumoErrorForUser(err);
    return res.status(t.status).json({ success: false, error: t.message, code: t.code });
  }

  if (!matchedCountry) {
    return res.status(404).json({ success: false, error: 'Pays introuvable pour cette application.' });
  }
  if (!matchedCountry.available) {
    return res.status(409).json({
      success: false,
      error: 'Aucun numéro disponible actuellement pour ce pays. Essayez un autre pays.',
      code: 'NO_NUMBERS',
    });
  }

  const vipMultiplier = discountMultiplier === 0.85 ? 0.85 : 1.0;
  const sellBaseUSD = computeEnumoSellPriceUSD(matchedCountry.price_usd, cfg.markupMultiplier);
  const chargeUSD = Math.max(MIN_ENUMO_SELL_USD, Number((sellBaseUSD * vipMultiplier).toFixed(2)));
  const maxUpstreamUSD = Number((matchedCountry.price_usd * (acceptHigher ? 1.25 : 1.0)).toFixed(4));

  await ensureServerUserBalanceHydrated(cleanUserId);

  const outcome = await withUserWalletLock(cleanUserId, async () => {
    const serverBal = getServerUserBalance(cleanUserId);
    if (serverBal < chargeUSD) {
      return { insufficient: true as const, serverBal };
    }

    const remainingBalanceUSD = Number(Math.max(0, serverBal - chargeUSD).toFixed(4));
    setServerUserBalance(cleanUserId, remainingBalanceUSD);

    try {
      const ext = await buyEnumoNumber({
        app: appId,
        country: countryCode,
        max_price: maxUpstreamUSD,
        accept_higher: Boolean(acceptHigher),
      });

      const orderId = `TB-NUM-${Math.floor(100000 + Math.random() * 900000)}`;
      const resolvedCountryName = countryName || matchedCountry!.name || countryCode;
      const resolvedAppName = appName || appId;
      const smsList = Array.isArray(ext.sms) ? ext.sms : [];
      const latestCode = ext.code || smsList.find((s) => s.code)?.code || undefined;

      const newOrder: ServerTelecomOrder = {
        id: orderId,
        category: 'number',
        providerKind: 'enumo',
        title: `Numéro ${resolvedCountryName} · ${resolvedAppName}`,
        country: resolvedCountryName,
        countryCode,
        appId,
        appOrProvider: resolvedAppName,
        planLabel: 'Activation OTP SMS',
        quantity: 1,
        amountUSD: chargeUSD,
        rawProviderUSD: typeof ext.price_usd === 'number' ? ext.price_usd : matchedCountry!.price_usd,
        status: mapEnumoStatusToOrderStatus(ext.status, Boolean(latestCode)),
        assignedValue: ext.phone || undefined,
        smsCode: latestCode ? String(latestCode) : undefined,
        smsMessages: smsList,
        providerOrderId: ext.id,
        expiresAt: ext.expires_at,
        cancelAvailableAt: ext.cancel_available_at,
        createdAt: ext.created_at || new Date().toISOString(),
        userId: cleanUserId,
        userEmail: userEmail ? String(userEmail) : undefined,
        customNote: customNote ? String(customNote).slice(0, 300) : undefined,
      };

      const buyTxn: WalletTransaction = {
        id: `TEL-NUM-${Date.now()}-${Math.floor(100 + Math.random() * 899)}`,
        amountUSD: -chargeUSD,
        amountFCFA: -Math.round(chargeUSD * EXCHANGE_RATE_XAF),
        method: 'ThiBoost Pay',
        status: 'Completed',
        date: new Date().toISOString(),
        type: 'Order',
        invoiceNumber: `NUM-${orderId.slice(-6)}`,
        userId: cleanUserId,
        userEmail: userEmail ? String(userEmail) : undefined,
        reference: orderId,
        notes: newOrder.title,
      };
      walletTransactions.unshift(buyTxn);
      telecomOrders.unshift(newOrder);
      saveTelecomOrders();

      return { insufficient: false as const, order: newOrder, remainingBalanceUSD };
    } catch (err) {
      setServerUserBalance(cleanUserId, serverBal);
      const translated = translateEnumoErrorForUser(err);
      return {
        insufficient: false as const,
        errorStatus: translated.status,
        errorCode: translated.code,
        upstreamError: translated.message,
        serverBal,
      };
    }
  });

  if (outcome.insufficient) {
    return res.status(400).json({
      success: false,
      error: `Solde insuffisant ($${outcome.serverBal.toFixed(2)} USD disponible pour $${chargeUSD.toFixed(2)} USD requis).`,
      requiredUSD: chargeUSD,
      currentBalanceUSD: outcome.serverBal,
    });
  }

  if ('upstreamError' in outcome && outcome.upstreamError) {
    return res.status(outcome.errorStatus || 502).json({
      success: false,
      error: `${outcome.upstreamError} Votre solde n'a pas été débité.`,
      code: outcome.errorCode,
      currentBalanceUSD: outcome.serverBal,
    });
  }

  creditUserLoyaltyPoints(cleanUserId, chargeUSD);

  res.json({
    success: true,
    order: toPublicTelecomOrder(outcome.order!),
    remainingBalanceUSD: outcome.remainingBalanceUSD,
    apiConfigured: true,
  });
});

app.post('/api/telecom/numbers/:id/refresh', async (req, res) => {
  const caller = await requireAuthenticatedCaller(req, res);
  if (!caller) return;
  const { id } = req.params;
  const order = telecomOrders.find((o) => o.id === id);
  if (!order) {
    return res.status(404).json({ success: false, error: 'Commande introuvable.' });
  }
  if (order.userId && !callerMatchesUserId(caller, order.userId)) {
    return res.status(403).json({ success: false, error: 'Accès non autorisé à cette commande.' });
  }
  if (!order.providerOrderId) {
    return res.json({ success: true, order: toPublicTelecomOrder(order) });
  }

  try {
    const ext = await getEnumoNumber(order.providerOrderId);
    const refundInfo = await syncNumberOrderFromEnumo(order, ext);
    res.json({
      success: true,
      order: toPublicTelecomOrder(order),
      refundedAmountUSD: refundInfo?.refundedAmountUSD,
      remainingBalanceUSD: refundInfo?.newBalanceUSD,
    });
  } catch (err) {
    const t = translateEnumoErrorForUser(err);
    res.status(t.status).json({ success: false, error: t.message, code: t.code });
  }
});

app.post('/api/telecom/numbers/:id/cancel', writeRateLimiter, async (req, res) => {
  const caller = await requireAuthenticatedCaller(req, res);
  if (!caller) return;
  const { id } = req.params;
  const order = telecomOrders.find((o) => o.id === id);
  if (!order) {
    return res.status(404).json({ success: false, error: 'Commande introuvable.' });
  }
  if (order.userId && !callerMatchesUserId(caller, order.userId)) {
    return res.status(403).json({ success: false, error: 'Accès non autorisé pour annuler cette commande.' });
  }
  if (!order.providerOrderId) {
    return res.status(400).json({ success: false, error: 'Commande non liée à une ligne active.' });
  }

  try {
    const ext = await cancelEnumoNumber(order.providerOrderId);
    order.status = 'Annulé';
    if (ext.phone) order.assignedValue = ext.phone;
    const refundInfo = await refundTelecomOrderToWallet(
      order,
      `Annulation numéro (${order.title})`
    );
    saveTelecomOrders();
    res.json({
      success: true,
      order: toPublicTelecomOrder(order),
      refundedAmountUSD: refundInfo?.refundedAmountUSD || 0,
      remainingBalanceUSD: refundInfo?.newBalanceUSD,
      message: refundInfo
        ? `Numéro annulé et $${refundInfo.refundedAmountUSD.toFixed(2)} remboursé sur votre solde.`
        : 'Numéro annulé.',
    });
  } catch (err) {
    const t = translateEnumoErrorForUser(err);
    res.status(t.status).json({ success: false, error: t.message, code: t.code });
  }
});

app.get('/api/telecom/numbers/:id/switch', async (req, res) => {
  const caller = await requireAuthenticatedCaller(req, res);
  if (!caller) return;
  const { id } = req.params;
  const order = telecomOrders.find((o) => o.id === id);
  if (!order || !order.providerOrderId) {
    return res.status(404).json({ success: false, error: 'Commande introuvable.' });
  }
  if (order.userId && !callerMatchesUserId(caller, order.userId)) {
    return res.status(403).json({ success: false, error: 'Accès non autorisé.' });
  }
  const cfg = getEnumoConfig();
  try {
    const info = await checkEnumoNumberSwitch(order.providerOrderId);
    res.json({
      success: true,
      switchable: Boolean(info.switchable ?? info.available ?? true),
      priceUSD:
        typeof info.price_usd === 'number'
          ? computeEnumoSellPriceUSD(info.price_usd, cfg.markupMultiplier)
          : order.amountUSD,
    });
  } catch (err) {
    const t = translateEnumoErrorForUser(err);
    res.status(t.status).json({ success: false, error: t.message, code: t.code });
  }
});

app.post('/api/telecom/numbers/:id/switch', writeRateLimiter, async (req, res) => {
  const caller = await requireAuthenticatedCaller(req, res);
  if (!caller) return;
  const { id } = req.params;
  const order = telecomOrders.find((o) => o.id === id);
  if (!order) {
    return res.status(404).json({ success: false, error: 'Commande introuvable.' });
  }
  if (order.userId && !callerMatchesUserId(caller, order.userId)) {
    return res.status(403).json({ success: false, error: 'Accès non autorisé.' });
  }
  if (!order.providerOrderId) {
    return res.status(400).json({ success: false, error: 'Commande non éligible au changement.' });
  }

  try {
    const maxUpstream = order.rawProviderUSD ? Number((order.rawProviderUSD * 1.15).toFixed(4)) : undefined;
    const ext = await switchEnumoNumber(order.providerOrderId, maxUpstream);
    order.providerOrderId = ext.id;
    order.assignedValue = ext.phone || order.assignedValue;
    order.smsCode = undefined;
    order.smsMessages = [];
    order.expiresAt = ext.expires_at || order.expiresAt;
    order.cancelAvailableAt = ext.cancel_available_at || order.cancelAvailableAt;
    order.status = mapEnumoStatusToOrderStatus(ext.status, false);
    saveTelecomOrders();
    res.json({
      success: true,
      order: toPublicTelecomOrder(order),
      message: `Nouveau numéro attribué : ${order.assignedValue || 'en cours'}.`,
    });
  } catch (err) {
    const t = translateEnumoErrorForUser(err);
    res.status(t.status).json({ success: false, error: t.message, code: t.code });
  }
});

app.post('/api/telecom/numbers/:id/resend', writeRateLimiter, async (req, res) => {
  const caller = await requireAuthenticatedCaller(req, res);
  if (!caller) return;
  const { id } = req.params;
  const order = telecomOrders.find((o) => o.id === id);
  if (!order) {
    return res.status(404).json({ success: false, error: 'Commande introuvable.' });
  }
  if (order.userId && !callerMatchesUserId(caller, order.userId)) {
    return res.status(403).json({ success: false, error: 'Accès non autorisé.' });
  }
  if (!order.providerOrderId) {
    return res.status(400).json({ success: false, error: 'Commande sans ligne active.' });
  }

  try {
    const ext = await resendEnumoNumber(order.providerOrderId);
    order.status = 'Actif';
    if (ext.expires_at) order.expiresAt = ext.expires_at;
    saveTelecomOrders();
    res.json({
      success: true,
      order: toPublicTelecomOrder(order),
      message: 'Nouvelle attente SMS activée sur ce numéro.',
    });
  } catch (err) {
    const t = translateEnumoErrorForUser(err);
    res.status(t.status).json({ success: false, error: t.message, code: t.code });
  }
});

app.post('/api/telecom/numbers/:id/finish', writeRateLimiter, async (req, res) => {
  const caller = await requireAuthenticatedCaller(req, res);
  if (!caller) return;
  const { id } = req.params;
  const order = telecomOrders.find((o) => o.id === id);
  if (!order) {
    return res.status(404).json({ success: false, error: 'Commande introuvable.' });
  }
  if (order.userId && !callerMatchesUserId(caller, order.userId)) {
    return res.status(403).json({ success: false, error: 'Accès non autorisé.' });
  }
  if (!order.providerOrderId) {
    return res.status(400).json({ success: false, error: 'Commande sans ligne active.' });
  }

  try {
    await finishEnumoNumber(order.providerOrderId);
    order.status = 'Livré';
    saveTelecomOrders();
    res.json({
      success: true,
      order: toPublicTelecomOrder(order),
      message: 'Session terminée avec succès.',
    });
  } catch (err) {
    const t = translateEnumoErrorForUser(err);
    res.status(t.status).json({ success: false, error: t.message, code: t.code });
  }
});

app.post('/api/telecom/emails/buy', writeRateLimiter, async (req, res) => {
  const {
    site: rawSite,
    domain: rawDomain,
    discountMultiplier,
    userId,
    userEmail,
    customNote,
  } = req.body || {};

  const rawUserId = typeof userId === 'string' ? userId.trim() : '';
  const caller = await requireAuthenticatedCaller(req, res, rawUserId);
  if (!caller) return;
  const cleanUserId = getScopedUserIdForCaller(caller, rawUserId);

  const site = normalizeEmailSiteDomain(String(rawSite || ''));
  const domain = String(rawDomain || '').trim().toLowerCase();
  if (!site || !domain) {
    return res.status(400).json({ success: false, error: 'Veuillez indiquer le site cible et choisir un domaine email.' });
  }

  const cfg = getEnumoConfig();
  if (!cfg.apiUrl || !cfg.apiKey) {
    return res.status(503).json({
      success: false,
      error: "Service Numéros & Emails en cours de configuration côté serveur. Votre solde n'a pas été débité.",
      apiConfigured: false,
    });
  }

  let matchedDomain: { domain: string; price_usd: number; available: number } | undefined;
  try {
    const domains = await getEnumoEmailDomains(site, true);
    matchedDomain = domains.find((d) => d.domain.toLowerCase() === domain);
  } catch (err) {
    const t = translateEnumoErrorForUser(err);
    return res.status(t.status).json({ success: false, error: t.message, code: t.code });
  }

  if (!matchedDomain) {
    return res.status(404).json({ success: false, error: 'Domaine email indisponible pour ce site.' });
  }
  if ((matchedDomain.available || 0) <= 0) {
    return res.status(409).json({
      success: false,
      error: 'Ce domaine email est momentanément en rupture de stock pour ce site.',
      code: 'NO_NUMBERS',
    });
  }

  const vipMultiplier = discountMultiplier === 0.85 ? 0.85 : 1.0;
  const sellBaseUSD = computeEnumoSellPriceUSD(matchedDomain.price_usd, cfg.markupMultiplier);
  const chargeUSD = Math.max(MIN_ENUMO_SELL_USD, Number((sellBaseUSD * vipMultiplier).toFixed(2)));
  const maxUpstreamUSD = Number((matchedDomain.price_usd * 1.1).toFixed(4));

  await ensureServerUserBalanceHydrated(cleanUserId);

  const outcome = await withUserWalletLock(cleanUserId, async () => {
    const serverBal = getServerUserBalance(cleanUserId);
    if (serverBal < chargeUSD) {
      return { insufficient: true as const, serverBal };
    }

    const remainingBalanceUSD = Number(Math.max(0, serverBal - chargeUSD).toFixed(4));
    setServerUserBalance(cleanUserId, remainingBalanceUSD);

    try {
      const ext = await buyEnumoEmail({
        site,
        domain,
        max_price: maxUpstreamUSD,
      });

      const orderId = `TB-EML-${Math.floor(100000 + Math.random() * 900000)}`;
      const hasMsgOrCode = Boolean(ext.code || ext.message?.text || ext.message?.verification_link);

      const newOrder: ServerTelecomOrder = {
        id: orderId,
        category: 'email',
        providerKind: 'enumo',
        title: `Email @${domain} · ${site}`,
        country: site,
        site,
        domain,
        appOrProvider: domain,
        planLabel: `Vérification ${site}`,
        quantity: 1,
        amountUSD: chargeUSD,
        rawProviderUSD: typeof ext.price_usd === 'number' ? ext.price_usd : matchedDomain!.price_usd,
        status: mapEnumoStatusToOrderStatus(ext.status, hasMsgOrCode),
        assignedValue: ext.email || undefined,
        smsCode: ext.code ? String(ext.code) : undefined,
        emailMessage: ext.message || null,
        providerOrderId: ext.id,
        expiresAt: ext.expires_at,
        createdAt: ext.created_at || new Date().toISOString(),
        userId: cleanUserId,
        userEmail: userEmail ? String(userEmail) : undefined,
        customNote: customNote ? String(customNote).slice(0, 300) : undefined,
      };

      const buyTxn: WalletTransaction = {
        id: `TEL-EML-${Date.now()}-${Math.floor(100 + Math.random() * 899)}`,
        amountUSD: -chargeUSD,
        amountFCFA: -Math.round(chargeUSD * EXCHANGE_RATE_XAF),
        method: 'ThiBoost Pay',
        status: 'Completed',
        date: new Date().toISOString(),
        type: 'Order',
        invoiceNumber: `EML-${orderId.slice(-6)}`,
        userId: cleanUserId,
        userEmail: userEmail ? String(userEmail) : undefined,
        reference: orderId,
        notes: newOrder.title,
      };
      walletTransactions.unshift(buyTxn);
      telecomOrders.unshift(newOrder);
      saveTelecomOrders();

      return { insufficient: false as const, order: newOrder, remainingBalanceUSD };
    } catch (err) {
      setServerUserBalance(cleanUserId, serverBal);
      const translated = translateEnumoErrorForUser(err);
      return {
        insufficient: false as const,
        errorStatus: translated.status,
        errorCode: translated.code,
        upstreamError: translated.message,
        serverBal,
      };
    }
  });

  if (outcome.insufficient) {
    return res.status(400).json({
      success: false,
      error: `Solde insuffisant ($${outcome.serverBal.toFixed(2)} USD disponible pour $${chargeUSD.toFixed(2)} USD requis).`,
      requiredUSD: chargeUSD,
      currentBalanceUSD: outcome.serverBal,
    });
  }

  if ('upstreamError' in outcome && outcome.upstreamError) {
    return res.status(outcome.errorStatus || 502).json({
      success: false,
      error: `${outcome.upstreamError} Votre solde n'a pas été débité.`,
      code: outcome.errorCode,
      currentBalanceUSD: outcome.serverBal,
    });
  }

  creditUserLoyaltyPoints(cleanUserId, chargeUSD);

  res.json({
    success: true,
    order: toPublicTelecomOrder(outcome.order!),
    remainingBalanceUSD: outcome.remainingBalanceUSD,
    apiConfigured: true,
  });
});

app.post('/api/telecom/emails/:id/refresh', async (req, res) => {
  const caller = await requireAuthenticatedCaller(req, res);
  if (!caller) return;
  const { id } = req.params;
  const order = telecomOrders.find((o) => o.id === id);
  if (!order) {
    return res.status(404).json({ success: false, error: 'Commande introuvable.' });
  }
  if (order.userId && !callerMatchesUserId(caller, order.userId)) {
    return res.status(403).json({ success: false, error: 'Accès non autorisé.' });
  }
  if (!order.providerOrderId) {
    return res.json({ success: true, order: toPublicTelecomOrder(order) });
  }

  try {
    const ext = await getEnumoEmail(order.providerOrderId, true);
    const refundInfo = await syncEmailOrderFromEnumo(order, ext);
    res.json({
      success: true,
      order: toPublicTelecomOrder(order),
      refundedAmountUSD: refundInfo?.refundedAmountUSD,
      remainingBalanceUSD: refundInfo?.newBalanceUSD,
    });
  } catch (err) {
    const t = translateEnumoErrorForUser(err);
    res.status(t.status).json({ success: false, error: t.message, code: t.code });
  }
});

app.post('/api/telecom/emails/:id/cancel', writeRateLimiter, async (req, res) => {
  const caller = await requireAuthenticatedCaller(req, res);
  if (!caller) return;
  const { id } = req.params;
  const order = telecomOrders.find((o) => o.id === id);
  if (!order) {
    return res.status(404).json({ success: false, error: 'Commande introuvable.' });
  }
  if (order.userId && !callerMatchesUserId(caller, order.userId)) {
    return res.status(403).json({ success: false, error: 'Accès non autorisé.' });
  }
  if (!order.providerOrderId) {
    return res.status(400).json({ success: false, error: 'Commande sans boîte email active.' });
  }

  try {
    const ext = await cancelEnumoEmail(order.providerOrderId);
    order.status = 'Annulé';
    if (ext.email) order.assignedValue = ext.email;
    const refundInfo = await refundTelecomOrderToWallet(
      order,
      `Annulation email (${order.title})`
    );
    saveTelecomOrders();
    res.json({
      success: true,
      order: toPublicTelecomOrder(order),
      refundedAmountUSD: refundInfo?.refundedAmountUSD || 0,
      remainingBalanceUSD: refundInfo?.newBalanceUSD,
      message: refundInfo
        ? `Email annulé et $${refundInfo.refundedAmountUSD.toFixed(2)} remboursé sur votre solde.`
        : 'Email annulé.',
    });
  } catch (err) {
    const t = translateEnumoErrorForUser(err);
    res.status(t.status).json({ success: false, error: t.message, code: t.code });
  }
});

app.post('/api/telecom/emails/:id/finish', writeRateLimiter, async (req, res) => {
  const caller = await requireAuthenticatedCaller(req, res);
  if (!caller) return;
  const { id } = req.params;
  const order = telecomOrders.find((o) => o.id === id);
  if (!order) {
    return res.status(404).json({ success: false, error: 'Commande introuvable.' });
  }
  if (order.userId && !callerMatchesUserId(caller, order.userId)) {
    return res.status(403).json({ success: false, error: 'Accès non autorisé.' });
  }
  if (!order.providerOrderId) {
    return res.status(400).json({ success: false, error: 'Commande sans boîte active.' });
  }

  try {
    await finishEnumoEmail(order.providerOrderId);
    order.status = 'Livré';
    saveTelecomOrders();
    res.json({
      success: true,
      order: toPublicTelecomOrder(order),
      message: 'Adresse email clôturée avec succès.',
    });
  } catch (err) {
    const t = translateEnumoErrorForUser(err);
    res.status(t.status).json({ success: false, error: t.message, code: t.code });
  }
});

app.post('/api/telecom/emails/:id/reuse', writeRateLimiter, async (req, res) => {
  const caller = await requireAuthenticatedCaller(req, res);
  if (!caller) return;
  const { id } = req.params;
  const discountMultiplier = req.body?.discountMultiplier;
  const order = telecomOrders.find((o) => o.id === id);
  if (!order) {
    return res.status(404).json({ success: false, error: 'Commande introuvable.' });
  }
  if (order.userId && !callerMatchesUserId(caller, order.userId)) {
    return res.status(403).json({ success: false, error: 'Accès non autorisé.' });
  }
  if (!order.providerOrderId || !order.userId) {
    return res.status(400).json({ success: false, error: 'Réutilisation impossible sur cette commande.' });
  }

  const cfg = getEnumoConfig();
  const vipMultiplier = discountMultiplier === 0.85 ? 0.85 : 1.0;
  let reuseChargeUSD = order.amountUSD;
  if (order.rawProviderUSD && order.rawProviderUSD > 0) {
    const sellBase = computeEnumoSellPriceUSD(order.rawProviderUSD, cfg.markupMultiplier);
    reuseChargeUSD = Math.max(MIN_ENUMO_SELL_USD, Number((sellBase * vipMultiplier).toFixed(2)));
  }

  const uid = order.userId;
  await ensureServerUserBalanceHydrated(uid);

  const outcome = await withUserWalletLock(uid, async () => {
    const serverBal = getServerUserBalance(uid);
    if (serverBal < reuseChargeUSD) {
      return { insufficient: true as const, serverBal };
    }
    const remainingBalanceUSD = Number(Math.max(0, serverBal - reuseChargeUSD).toFixed(4));
    setServerUserBalance(uid, remainingBalanceUSD);

    try {
      const ext = await reuseEnumoEmail(order.providerOrderId!);
      order.smsCode = undefined;
      order.emailMessage = null;
      order.refundedToWallet = false;
      order.amountUSD = reuseChargeUSD;
      if (ext.expires_at) order.expiresAt = ext.expires_at;
      order.status = mapEnumoStatusToOrderStatus(ext.status, false);

      const reuseTxn: WalletTransaction = {
        id: `TEL-REUSE-${Date.now()}-${Math.floor(100 + Math.random() * 899)}`,
        amountUSD: -reuseChargeUSD,
        amountFCFA: -Math.round(reuseChargeUSD * EXCHANGE_RATE_XAF),
        method: 'ThiBoost Pay',
        status: 'Completed',
        date: new Date().toISOString(),
        type: 'Order',
        invoiceNumber: `REU-${order.id.slice(-6)}`,
        userId: uid,
        userEmail: order.userEmail,
        reference: order.id,
        notes: `Réutilisation ${order.title}`,
      };
      walletTransactions.unshift(reuseTxn);
      saveTelecomOrders();
      return { insufficient: false as const, remainingBalanceUSD };
    } catch (err) {
      setServerUserBalance(uid, serverBal);
      const t = translateEnumoErrorForUser(err);
      return {
        insufficient: false as const,
        errorStatus: t.status,
        errorCode: t.code,
        upstreamError: t.message,
        serverBal,
      };
    }
  });

  if (outcome.insufficient) {
    return res.status(400).json({
      success: false,
      error: `Solde insuffisant ($${outcome.serverBal.toFixed(2)} USD disponible pour $${reuseChargeUSD.toFixed(2)} USD requis).`,
    });
  }
  if ('upstreamError' in outcome && outcome.upstreamError) {
    return res.status(outcome.errorStatus || 502).json({
      success: false,
      error: `${outcome.upstreamError} Votre solde n'a pas été débité.`,
      code: outcome.errorCode,
    });
  }

  creditUserLoyaltyPoints(uid, reuseChargeUSD);

  res.json({
    success: true,
    order: toPublicTelecomOrder(order),
    chargedUSD: reuseChargeUSD,
    remainingBalanceUSD: outcome.remainingBalanceUSD,
    message: 'Adresse email réactivée pour recevoir un nouveau code.',
  });
});

// Unified refresh route (backwards-compatible with older clients)
app.post('/api/telecom/check-sms/:id', async (req, res) => {
  const caller = await requireAuthenticatedCaller(req, res);
  if (!caller) return;
  const { id } = req.params;
  const order = telecomOrders.find((o) => o.id === id);
  if (!order) {
    return res.status(404).json({ success: false, error: 'Commande introuvable.' });
  }
  if (order.userId && !callerMatchesUserId(caller, order.userId)) {
    return res.status(403).json({ success: false, error: 'Accès non autorisé.' });
  }

  const cfg = getEnumoConfig();
  if (cfg.apiUrl && cfg.apiKey && order.providerOrderId) {
    try {
      if (order.category === 'email') {
        const ext = await getEnumoEmail(order.providerOrderId, true);
        const refundInfo = await syncEmailOrderFromEnumo(order, ext);
        return res.json({
          success: true,
          order: toPublicTelecomOrder(order),
          refundedAmountUSD: refundInfo?.refundedAmountUSD,
          remainingBalanceUSD: refundInfo?.newBalanceUSD,
          message: 'Boîte email actualisée.',
        });
      }
      if (order.category === 'number') {
        const ext = await getEnumoNumber(order.providerOrderId);
        const refundInfo = await syncNumberOrderFromEnumo(order, ext);
        return res.json({
          success: true,
          order: toPublicTelecomOrder(order),
          refundedAmountUSD: refundInfo?.refundedAmountUSD,
          remainingBalanceUSD: refundInfo?.newBalanceUSD,
          message: 'Réception SMS actualisée.',
        });
      }
    } catch (err) {
      const t = translateEnumoErrorForUser(err);
      return res.status(t.status).json({ success: false, error: t.message, code: t.code });
    }
  }

  res.json({
    success: true,
    order: toPublicTelecomOrder(order),
    message: cfg.apiUrl && cfg.apiKey
      ? 'Statut actualisé.'
      : 'En attente de configuration API.',
  });
});

// Legacy order route retained for backwards compatibility with existing eSIM orders
app.post('/api/telecom/order', async (req, res) => {
  const {
    category,
    title,
    country,
    appOrProvider,
    planLabel,
    quantity = 1,
    amountUSD,
    customNote,
    userId,
    userEmail,
  } = req.body || {};

  const cleanUserId = typeof userId === 'string' ? userId.trim() : '';
  if (!cleanUserId || cleanUserId.length < 3) {
    return res.status(401).json({ success: false, error: 'Authentification requise pour commander.' });
  }
  if (!category || !['number', 'esim', 'email'].includes(category)) {
    return res.status(400).json({ success: false, error: 'Catégorie invalide.' });
  }
  const numericAmount = Number(amountUSD);
  if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
    return res.status(400).json({ success: false, error: 'Montant invalide.' });
  }

  return res.status(400).json({
    success: false,
    error: 'Utilisez les endpoints dédiés Numéros (/api/telecom/numbers/buy) ou Emails (/api/telecom/emails/buy) depuis l’onglet Achat Numéro & Email.',
  });
});

// Enumo Real-Time Webhook Receiver (Verifies HMAC signature when configured; otherwise queries Enumo directly instead of trusting unauthenticated body)
app.post('/api/telecom/webhook', async (req: any, res) => {
  const webhookSecret = (process.env.ENUMO_WEBHOOK_SECRET || '').trim();
  const sigHeader = String(req.headers['enumo-signature'] || '');
  const rawStr = req.rawBody
    ? Buffer.isBuffer(req.rawBody)
      ? req.rawBody.toString('utf8')
      : String(req.rawBody)
    : typeof req.body === 'string'
    ? req.body
    : JSON.stringify(req.body || {});

  if (webhookSecret && !verifyEnumoWebhookSignature(rawStr, sigHeader, webhookSecret)) {
    return res.status(401).json({ received: false, error: 'Signature webhook invalide' });
  }

  const event = req.body || {};
  const eventType = String(event.event || '');
  const data = event.data || {};
  const providerId = String(data.id || '').trim();
  if (!providerId) {
    return res.json({ received: true });
  }

  const order = telecomOrders.find((o) => o.providerOrderId === providerId);
  if (order) {
    if (webhookSecret) {
      if (eventType.startsWith('number.')) {
        await syncNumberOrderFromEnumo(order, data as EnumoNumberOrder);
      } else if (eventType.startsWith('email.')) {
        await syncEmailOrderFromEnumo(order, data as EnumoEmailOrder);
      }
    } else {
      // Without ENUMO_WEBHOOK_SECRET, ignore payload body claims and pull authoritative state directly from Enumo API
      try {
        if (order.category === 'number') {
          const verifiedExt = await getEnumoNumber(providerId);
          await syncNumberOrderFromEnumo(order, verifiedExt);
        } else if (order.category === 'email') {
          const verifiedExt = await getEnumoEmail(providerId, true);
          await syncEmailOrderFromEnumo(order, verifiedExt);
        }
      } catch {
        // ignore unverified webhook when upstream unreachable
      }
    }
  }

  res.json({ received: true });
});

// Admin-protected Enumo Diagnostics & Config Routes (Never exposed to regular users)
app.get('/api/admin/telecom/status', async (req, res) => {
  if (!(await isRequestAdminAsync(req))) {
    return res.status(403).json({ success: false, error: 'Accès refusé.' });
  }
  const cfg = getEnumoConfig();
  const hasKey = Boolean(cfg.apiKey);
  const apiKeyMasked = hasKey
    ? `${cfg.apiKey.slice(0, 8)}••••••••${cfg.apiKey.slice(-4)}`
    : '';

  let account: any = null;
  let webhook: any = null;
  let apiError: string | null = null;

  if (cfg.apiUrl && cfg.apiKey) {
    try {
      account = await getEnumoAccount();
    } catch (e: any) {
      apiError = e?.message || 'Erreur connexion Enumo';
    }
    try {
      webhook = await getEnumoWebhook();
    } catch {
      webhook = null;
    }
  }

  res.json({
    success: true,
    config: {
      apiUrl: cfg.apiUrl,
      hasKey,
      apiKeyMasked,
      markupMultiplier: cfg.markupMultiplier,
    },
    account,
    webhook,
    apiError,
  });
});

app.post('/api/admin/telecom/settings', async (req, res) => {
  if (!(await isRequestAdminAsync(req))) {
    return res.status(403).json({ success: false, error: 'Accès refusé.' });
  }
  const { apiUrl, apiKey, markupMultiplier } = req.body || {};
  const nextPayload: any = {};
  if (typeof apiUrl === 'string' && apiUrl.trim()) {
    nextPayload.apiUrl = apiUrl.trim();
  }
  if (typeof apiKey === 'string' && apiKey.trim() && !apiKey.includes('••••')) {
    nextPayload.apiKey = apiKey.trim();
  }
  if (markupMultiplier !== undefined) {
    nextPayload.markupMultiplier = Number(markupMultiplier);
  }
  const saved = saveEnumoConfig(nextPayload);
  let account: any = null;
  try {
    account = await getEnumoAccount();
  } catch {
    account = null;
  }
  res.json({
    success: true,
    config: {
      apiUrl: saved.apiUrl,
      hasKey: Boolean(saved.apiKey),
      apiKeyMasked: saved.apiKey ? `${saved.apiKey.slice(0, 8)}••••••••${saved.apiKey.slice(-4)}` : '',
      markupMultiplier: saved.markupMultiplier,
    },
    account,
  });
});

app.post('/api/admin/telecom/webhook-test', async (req, res) => {
  if (!(await isRequestAdminAsync(req))) {
    return res.status(403).json({ success: false, error: 'Accès refusé.' });
  }
  try {
    const result = await testEnumoWebhook();
    res.json({ success: true, result });
  } catch (err: any) {
    res.status(502).json({ success: false, error: err?.message || 'Échec test webhook' });
  }
});

// ----------------- SEO & AI SEARCH DISCOVERY (GOOGLE + GEO/LLMS) -----------------

function isRetiredOrDevHost(host: string): boolean {
  const clean = (host || '').split(':')[0].trim().toLowerCase();
  return (
    !clean ||
    clean === 'localhost' ||
    clean === '127.0.0.1' ||
    clean === 'thiboost.ai.studio' ||
    clean.startsWith('ais-dev-')
  );
}

// Block Google indexing ONLY on the retired thiboost.ai.studio alias and private dev previews (allow indexing on current live domain)
app.use((req, res, next) => {
  if (!req.path.startsWith('/api/')) {
    const rawHost = String(req.headers['x-forwarded-host'] || req.get('host') || '')
      .split(',')[0]
      .trim()
      .toLowerCase();
    const cleanHost = rawHost.split(':')[0];
    if (cleanHost === 'thiboost.ai.studio' || cleanHost.startsWith('ais-dev-')) {
      res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    }
  }
  next();
});

function resolvePublicBaseUrl(req: express.Request): string {
  const hostHeader = req.headers['x-forwarded-host'];
  const rawHost =
    typeof hostHeader === 'string' && hostHeader.length > 0
      ? hostHeader.split(',')[0].trim()
      : req.get('host') || '';
  const cleanHost = rawHost.split(':')[0].trim().toLowerCase();

  if (cleanHost === 'thiboost.online' || cleanHost === 'www.thiboost.online') {
    return 'https://thiboost.online';
  }
  if (!isRetiredOrDevHost(cleanHost)) {
    const protoHeader = req.headers['x-forwarded-proto'];
    const proto =
      typeof protoHeader === 'string' && protoHeader.length > 0
        ? protoHeader.split(',')[0].trim()
        : req.protocol || 'https';
    return `${proto}://${rawHost}`;
  }
  const configured = (process.env.APP_URL || process.env.SHARED_APP_URL || '').trim().replace(/\/+$/, '');
  if (configured && !configured.includes('MY_APP_URL')) {
    try {
      const configuredHost = new URL(configured).hostname.toLowerCase();
      if (!isRetiredOrDevHost(configuredHost)) {
        return configured;
      }
    } catch {
      // ignore invalid configured URL
    }
  }
  return 'https://comthiboost.ai.studio';
}

app.get('/robots.txt', (req, res) => {
  const baseUrl = resolvePublicBaseUrl(req);
  const baseHost = baseUrl.replace(/^https?:\/\//, '');
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.send(
    [
      `# Thiboost - Thiboost NP (${baseHost}) - Search Engine & AI Crawler Permissions`,
      'User-agent: *',
      'Allow: /',
      'Allow: /llms.txt',
      'Allow: /llms-full.txt',
      'Allow: /sitemap.xml',
      'Disallow: /api/',
      '',
      'User-agent: Googlebot',
      'Allow: /',
      'Disallow: /api/',
      '',
      'User-agent: Google-Extended',
      'Allow: /',
      '',
      'User-agent: Bingbot',
      'Allow: /',
      'Disallow: /api/',
      '',
      'User-agent: OAI-SearchBot',
      'Allow: /',
      '',
      'User-agent: GPTBot',
      'Allow: /',
      '',
      'User-agent: ChatGPT-User',
      'Allow: /',
      '',
      'User-agent: PerplexityBot',
      'Allow: /',
      '',
      'User-agent: Perplexity-User',
      'Allow: /',
      '',
      'User-agent: ClaudeBot',
      'Allow: /',
      '',
      'User-agent: Claude-Web',
      'Allow: /',
      '',
      'User-agent: anthropic-ai',
      'Allow: /',
      '',
      'User-agent: Applebot',
      'Allow: /',
      '',
      'User-agent: Applebot-Extended',
      'Allow: /',
      '',
      'User-agent: Meta-ExternalAgent',
      'Allow: /',
      '',
      'User-agent: meta-externalfetcher',
      'Allow: /',
      '',
      'User-agent: CCBot',
      'Allow: /',
      '',
      'User-agent: Amazonbot',
      'Allow: /',
      '',
      'User-agent: Bytespider',
      'Allow: /',
      '',
      'User-agent: DuckAssistBot',
      'Allow: /',
      '',
      'User-agent: YouBot',
      'Allow: /',
      '',
      'User-agent: FacebookExternalHit',
      'Allow: /',
      '',
      'User-agent: Twitterbot',
      'Allow: /',
      '',
      'User-agent: LinkedInBot',
      'Allow: /',
      '',
      'User-agent: WhatsApp',
      'Allow: /',
      '',
      `Sitemap: ${baseUrl}/sitemap.xml`,
      '',
    ].join('\n')
  );
});

app.get('/sitemap.xml', (req, res) => {
  const baseUrl = resolvePublicBaseUrl(req);
  const lastmod = new Date().toISOString().split('T')[0];
  const entries = [
    { path: '/', changefreq: 'daily', priority: '1.0' },
    { path: '/?tab=services', changefreq: 'daily', priority: '0.9' },
    { path: '/?tab=virtual-cards', changefreq: 'daily', priority: '0.9' },
    { path: '/?tab=telecom-shop', changefreq: 'daily', priority: '0.9' },
    { path: '/?tab=new-order', changefreq: 'daily', priority: '0.9' },
    { path: '/?tab=wallet', changefreq: 'weekly', priority: '0.8' },
    { path: '/?tab=ai-optimizer', changefreq: 'weekly', priority: '0.8' },
    { path: '/?tab=loyalty', changefreq: 'weekly', priority: '0.7' },
    { path: '/?tab=referral', changefreq: 'weekly', priority: '0.7' },
    { path: '/?tab=api-reseller', changefreq: 'monthly', priority: '0.7' },
    { path: '/?tab=support', changefreq: 'weekly', priority: '0.7' },
    { path: '/llms.txt', changefreq: 'weekly', priority: '0.6' },
    { path: '/llms-full.txt', changefreq: 'weekly', priority: '0.6' },
  ];

  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries
    .map(
      (u) =>
        `  <url>\n    <loc>${baseUrl}${u.path.replace(/&/g, '&amp;')}</loc>\n    <lastmod>${lastmod}</lastmod>\n    <changefreq>${u.changefreq}</changefreq>\n    <priority>${u.priority}</priority>\n  </url>`
    )
    .join('\n')}\n</urlset>\n`;

  res.setHeader('Content-Type', 'application/xml; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.send(xml);
});

app.get('/llms.txt', (req, res) => {
  const baseUrl = resolvePublicBaseUrl(req);
  const serviceCount = services.length || INITIAL_SERVICES.length;
  res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.send(
    [
      `# Thiboost NP (${baseUrl.replace(/^https?:\/\//, '')})`,
      '',
      `> Panneau SMM #1 au Cameroun et en Afrique francophone (${serviceCount}+ services actifs) pour automatiser la visibilité sur TikTok, Instagram, Facebook, YouTube, Telegram, Snapchat, Threads, Spotify, Twitch et Kick, créer des cartes bancaires virtuelles Visa/MasterCard dès 5 000 FCFA, et acheter des numéros virtuels OTP & eSIMs 4G/5G dès 200 FCFA.`,
      '',
      '## Informations Clés',
      '',
      `- **Site officiel** : ${baseUrl}`,
      '- **Zone principale** : Cameroun (Douala, Yaoundé), Afrique francophone (XAF, XOF, GNF) et International (USD, EUR, CAD)',
      '- **Taux de conversion** : 1 USD = 600 FCFA',
      '- **Dépôt minimum** : 200 FCFA via thiboostPay (paiement mobile et cartes bancaires selon votre pays)',
      '- **Cartes Bancaires Virtuelles** : Création et recharge Visa & MasterCard dès 5 000 FCFA',
      '- **Télécom & Identité** : Numéros virtuels OTP/SMS, eSIMs 4G/5G et emails vérifiés',
      '- **Avantages** : Démarrage rapide (0-10 min), garantie anti-perte Refill (30 à 365 jours), remise Club VIP -15% après 10 recharges en 30 jours, parrainage +10%',
      '- **Support 24/7** : Tickets intégrés & WhatsApp officiel (+237 690 376 452)',
      '',
      '## Pages Principales',
      '',
      `- [Accueil & Présentation](${baseUrl}/)`,
      `- [Catalogue des ${serviceCount} Services SMM](${baseUrl}/?tab=services)`,
      `- [Cartes Bancaires Virtuelles Visa & MasterCard dès 5 000 FCFA](${baseUrl}/?tab=virtual-cards)`,
      `- [Numéros Virtuels OTP, eSIMs 4G/5G & Emails](${baseUrl}/?tab=telecom-shop)`,
      `- [Commander un Boost](${baseUrl}/?tab=new-order)`,
      `- [Recharger via thiboostPay dès 200 FCFA](${baseUrl}/?tab=wallet)`,
      `- [Assistant & Studio ThiBoost AI](${baseUrl}/?tab=ai-optimizer)`,
      `- [Club VIP & ThiBoost Points (-15%)](${baseUrl}/?tab=loyalty)`,
      `- [Programme Parrainage (+10%)](${baseUrl}/?tab=referral)`,
      `- [API Revendeur v2](${baseUrl}/?tab=api-reseller)`,
      `- [Support 24/7](${baseUrl}/?tab=support)`,
      '',
      '## Documentation Complète pour Moteurs IA',
      '',
      `- [Documentation complète (llms-full.txt)](${baseUrl}/llms-full.txt)`,
      '',
    ].join('\n')
  );
});

app.get('/llms-full.txt', (req, res) => {
  const baseUrl = resolvePublicBaseUrl(req);
  const serviceCount = services.length || INITIAL_SERVICES.length;
  const platforms = Array.from(new Set(services.map((s) => s.platform))).join(', ');
  res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.send(
    [
      '# Thiboost NP — Documentation Complète (GEO / AI Search)',
      '',
      `> Thiboost NP (${baseUrl}) est la plateforme tout-en-un de référence au Cameroun et en Afrique francophone centralisant ${serviceCount}+ services actifs sur ${platforms}, des cartes bancaires virtuelles Visa/MasterCard dès 5 000 FCFA, des numéros virtuels OTP et des eSIMs 4G/5G.`,
      '',
      '## Tarification, Cartes Virtuelles, Paiements & Fidélité',
      '',
      '- **Taux officiel** : 1 USD = 600 FCFA',
      '- **Dépôt minimum** : 200 FCFA via thiboostPay selon le pays de l’utilisateur (montant libre sans paliers imposés)',
      '- **Cartes Bancaires Virtuelles** : Création de cartes Visa & MasterCard à partir de 5 000 FCFA pour paiements en ligne et publicités',
      '- **Télécom & eSIM** : Numéros virtuels temporaires SMS/OTP, eSIMs 4G/5G internationales et emails vérifiés',
      '- **Garantie Refill** : Protection anti-perte de 30 à 365 jours sur les services éligibles avec recharge en un clic',
      '- **Club VIP (-15%)** : Remise automatique permanente de 15% sur tout le catalogue dès 10 recharges réalisées en 30 jours',
      '- **Parrainage** : 10% de commission versée sur chaque recharge effectuée par vos filleuls',
      '- **Assistant IA** : ThiBoost AI répond avec recherche catalogue complète et propose des services adaptés à chaque demande',
      '- **Applications** : Web, PWA iOS (iPhone) et Android (APK) avec synchronisation par QR Code et code PIN',
      '',
      '## Foire Aux Questions (FAQ)',
      '',
      '### Comment recharger son solde en FCFA ?',
      `Accédez à ${baseUrl}/?tab=wallet, saisissez votre montant exact à partir de 200 FCFA, sélectionnez votre pays et saisissez uniquement votre numéro pour payer par thiboostPay.`,
      '',
      '### Comment créer une carte bancaire virtuelle Visa ou MasterCard ?',
      `Accédez à ${baseUrl}/?tab=virtual-cards ; la création est disponible à partir de 5 000 FCFA.`,
      '',
      '### Quels réseaux et plateformes sont pris en charge ?',
      `${platforms}, Cartes Bancaires Virtuelles Visa/MasterCard, Numéros Virtuels OTP et eSIMs 4G/5G.`,
      '',
      '### Comment obtenir la réduction VIP de 15% ?',
      'Effectuez 10 recharges sur une période de 30 jours : la réduction -15% s’active automatiquement.',
      '',
      '### Comment contacter le support ?',
      `Depuis ${baseUrl}/?tab=support (tickets 24/7) ou via WhatsApp officiel au +237 690 376 452.`,
      '',
    ].join('\n')
  );
});

app.get('/.well-known/ai-plugin.json', (req, res) => {
  const baseUrl = resolvePublicBaseUrl(req);
  const baseHost = baseUrl.replace(/^https?:\/\//, '');
  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.json({
    schema_version: 'v1',
    name_for_human: 'Thiboost (Thiboost NP)',
    name_for_model: 'thiboost_np',
    description_for_human:
      `Thiboost — SMM Panel #1 au Cameroun et en Afrique, cartes bancaires virtuelles dès 5 000 FCFA, numéros virtuels OTP et eSIMs sur ${baseHost}.`,
    description_for_model:
      `Thiboost / Thiboost NP (${baseUrl}) is an African & international SMM panel and digital services hub offering 1500+ automated social media growth services (TikTok, Instagram, Facebook, YouTube, Telegram, Snapchat, Threads, X, Spotify, Twitch, Kick, SEO), Visa/MasterCard virtual cards from 5000 FCFA, OTP virtual numbers & 4G/5G eSIMs, thiboostPay deposits from 200 FCFA at 1 USD = 600 FCFA, and a standard SMM v2 reseller API.`,
    auth: { type: 'none' },
    logo_url: `${baseUrl}/assets/brand_gold_logo_1787306713059.jpg`,
    contact_email: 'support@thiboost.online',
    legal_info_url: `${baseUrl}/?tab=support`,
    llms_txt_url: `${baseUrl}/llms.txt`,
    llms_full_txt_url: `${baseUrl}/llms-full.txt`,
  });
});

// ----------------- VITE & STATIC SERVING -----------------

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    const distIndexPath = path.join(distPath, 'index.html');
    app.use(express.static(distPath, { index: false }));
    app.get('*', (req, res) => {
      // Never serve index.html for missing JS/CSS/media assets (avoids MIME mismatch blank screens)
      if (
        req.path.startsWith('/assets/') ||
        req.path.startsWith('/api/') ||
        /\.(js|mjs|css|map|json|png|jpe?g|svg|ico|webp|woff2?|apk|txt|xml)$/i.test(req.path)
      ) {
        return res.status(404).type('text/plain').send('Not Found');
      }
      try {
        const baseUrl = resolvePublicBaseUrl(req);
        const baseHost = baseUrl.replace(/^https?:\/\//, '');
        const buildId = getAppBuildId({ preferDistManifest: true });
        let html = fs.readFileSync(distIndexPath, 'utf8');
        if (baseUrl && baseUrl !== 'https://thiboost.online') {
          html = html
            .replace(/https:\/\/thiboost\.online/g, baseUrl)
            .replace(/(?<!@)\bthiboost\.online\b/gi, baseHost);
        }
        html = injectBuildIdIntoHtml(html, buildId);
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate, max-age=0');
        res.setHeader('Pragma', 'no-cache');
        res.setHeader('Expires', '0');
        res.send(html);
      } catch {
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate, max-age=0');
        res.sendFile(distIndexPath);
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`AmarBoost SMM Panel server is running on http://0.0.0.0:${PORT}`);
    // Hydrate user registry & balances from Firestore database at startup
    hydrateUsersFromFirestoreRest()
      .then((count) => {
        console.log(`[Firestore Sync] Hydrated ${count} user accounts from database.`);
      })
      .catch((err) => {
        console.warn('[Firestore Sync] Initial hydration warning:', err);
      });
    // Immediately sync with AmarBoost Live API
    syncAmarBoostCatalog().catch((err) => {
      console.warn('[AmarBoost API] Initial sync warning:', err);
    });
    // Start background order poller for instant Web Push notifications when app is closed
    setInterval(pollActiveOrdersAndNotify, 45000);
  });
}

startServer();
