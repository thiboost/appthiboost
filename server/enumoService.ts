import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

export const DEFAULT_ENUMO_API_URL = 'https://api.enumo.com/v1';
export const DEFAULT_ENUMO_MARKUP = 2.0;
export const MIN_ENUMO_SELL_USD = 0.2;

export const TELECOM_CONFIG_PATH = path.resolve(process.cwd(), 'server', 'telecom_api_config.json');

export interface EnumoConfig {
  apiUrl: string;
  apiKey: string;
  markupMultiplier: number;
}

export function normalizeEnumoApiUrl(rawUrl?: string): string {
  const clean = (rawUrl || '').trim().replace(/\/+$/, '');
  if (!clean) return DEFAULT_ENUMO_API_URL;
  return clean;
}

export function getEnumoConfig(): EnumoConfig {
  let apiUrl = normalizeEnumoApiUrl(process.env.TELECOM_API_URL || DEFAULT_ENUMO_API_URL);
  let apiKey = (process.env.TELECOM_API_KEY || '').trim();
  let markupMultiplier = DEFAULT_ENUMO_MARKUP;

  try {
    if (fs.existsSync(TELECOM_CONFIG_PATH)) {
      const raw = JSON.parse(fs.readFileSync(TELECOM_CONFIG_PATH, 'utf8'));
      if (raw?.apiUrl && typeof raw.apiUrl === 'string' && raw.apiUrl.trim()) {
        apiUrl = normalizeEnumoApiUrl(raw.apiUrl);
      }
      if (raw?.apiKey && typeof raw.apiKey === 'string' && raw.apiKey.trim()) {
        apiKey = raw.apiKey.trim();
      }
      const m = Number(raw?.markupMultiplier);
      if (Number.isFinite(m) && m >= 1.2 && m <= 10) {
        markupMultiplier = m;
      }
    }
  } catch {
    // ignore malformed runtime config
  }

  return { apiUrl, apiKey, markupMultiplier };
}

export function saveEnumoConfig(next: Partial<EnumoConfig>): EnumoConfig {
  const current = getEnumoConfig();
  const updated: EnumoConfig = {
    apiUrl: next.apiUrl ? normalizeEnumoApiUrl(next.apiUrl) : current.apiUrl,
    apiKey: next.apiKey !== undefined ? String(next.apiKey).trim() : current.apiKey,
    markupMultiplier:
      next.markupMultiplier !== undefined && Number.isFinite(Number(next.markupMultiplier))
        ? Math.min(10, Math.max(1.2, Number(next.markupMultiplier)))
        : current.markupMultiplier,
  };
  fs.writeFileSync(TELECOM_CONFIG_PATH, JSON.stringify(updated, null, 2), 'utf8');
  // Clear cached catalog when config changes
  appsCache = null;
  countriesCache = null;
  appCountriesCache.clear();
  emailDomainsCache.clear();
  return updated;
}

export function computeEnumoSellPriceUSD(rawProviderUSD: number, markup = getEnumoConfig().markupMultiplier): number {
  const raw = Number(rawProviderUSD);
  if (!Number.isFinite(raw) || raw <= 0) return MIN_ENUMO_SELL_USD;
  return Number(Math.max(MIN_ENUMO_SELL_USD, raw * markup).toFixed(2));
}

export interface EnumoApiErrorShape {
  code?: string;
  message?: string;
  retryable?: boolean;
  details?: Record<string, any>;
  httpStatus?: number;
}

export class EnumoApiError extends Error {
  code: string;
  httpStatus: number;
  retryable: boolean;
  details: Record<string, any>;

  constructor(info: EnumoApiErrorShape) {
    super(info.message || 'Erreur API Enumo');
    this.name = 'EnumoApiError';
    this.code = String(info.code || 'ENUMO_ERROR');
    this.httpStatus = Number(info.httpStatus || 500);
    this.retryable = Boolean(info.retryable);
    this.details = info.details || {};
  }
}

export interface EnumoAppItem {
  id: string;
  name: string;
  popular: boolean;
  countries: number;
  from_price_usd: number;
  from_price?: number;
  currency?: string;
}

export interface EnumoCountryItem {
  country: string;
  name: string;
  sa_id?: number;
}

export interface EnumoAppCountryPrice {
  country: string;
  name: string;
  price_usd: number;
  price?: number;
  currency?: string;
  available: boolean;
  success_rate?: number;
  not_working?: boolean;
}

export interface EnumoNumberSms {
  code?: string | null;
  text?: string | null;
  received_at?: string | null;
}

export interface EnumoNumberOrder {
  id: string;
  object: 'number';
  app: string;
  country: string;
  phone: string | null;
  status: 'provisioning' | 'waiting' | 'received' | 'canceled' | 'cancelled' | 'refunded' | 'expired' | string;
  price?: number;
  currency?: string;
  price_usd?: number;
  created_at?: string;
  expires_at?: string;
  cancel_available_at?: string;
  code?: string | null;
  sms?: EnumoNumberSms[];
  switched_from?: string | null;
  switched_to?: string | null;
  refund?: any;
}

export interface EnumoEmailDomainItem {
  domain: string;
  price_usd: number;
  price?: number;
  currency?: string;
  available: number;
  popular?: boolean;
}

export interface EnumoEmailMessage {
  subject?: string | null;
  from?: string | null;
  text?: string | null;
  html?: string | null;
  received_at?: string | null;
  verification_link?: string | null;
}

export interface EnumoEmailOrder {
  id: string;
  object: 'email';
  site: string;
  domain: string;
  email: string | null;
  status: 'waiting' | 'received' | 'canceled' | 'cancelled' | 'refunded' | 'expired' | 'finished' | string;
  price?: number;
  currency?: string;
  price_usd?: number;
  created_at?: string;
  expires_at?: string;
  code?: string | null;
  message?: EnumoEmailMessage | null;
  refund?: any;
}

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

let appsCache: CacheEntry<EnumoAppItem[]> | null = null;
let countriesCache: CacheEntry<EnumoCountryItem[]> | null = null;
const appCountriesCache = new Map<string, CacheEntry<EnumoAppCountryPrice[]>>();
const emailDomainsCache = new Map<string, CacheEntry<EnumoEmailDomainItem[]>>();

async function enumoRequest<T>(
  method: 'GET' | 'POST',
  endpointPath: string,
  options?: {
    body?: Record<string, any>;
    idempotencyKey?: string;
    timeoutMs?: number;
  }
): Promise<T> {
  const cfg = getEnumoConfig();
  if (!cfg.apiUrl || !cfg.apiKey) {
    throw new EnumoApiError({
      code: 'NOT_CONFIGURED',
      message: 'API Numéros & Emails non configurée.',
      httpStatus: 503,
    });
  }

  const headers: Record<string, string> = {
    Authorization: `Bearer ${cfg.apiKey}`,
    Accept: 'application/json',
  };
  if (options?.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (options?.idempotencyKey) {
    headers['Idempotency-Key'] = options.idempotencyKey;
  }

  const url = `${cfg.apiUrl}${endpointPath.startsWith('/') ? endpointPath : `/${endpointPath}`}`;
  const res = await fetch(url, {
    method,
    headers,
    body: options?.body !== undefined ? JSON.stringify(options.body) : undefined,
    signal: AbortSignal.timeout(options?.timeoutMs || 15000),
  });

  const text = await res.text().catch(() => '');
  let parsed: any = null;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    parsed = null;
  }

  if (!res.ok) {
    const errObj = parsed?.error || {};
    throw new EnumoApiError({
      code: errObj.code || `HTTP_${res.status}`,
      message: errObj.message || parsed?.message || `HTTP ${res.status}`,
      retryable: Boolean(errObj.retryable),
      details: errObj.details || {},
      httpStatus: res.status,
    });
  }

  return parsed as T;
}

export async function getEnumoAccount() {
  return enumoRequest<any>('GET', '/account');
}

export async function getEnumoApps(forceRefresh = false): Promise<EnumoAppItem[]> {
  if (!forceRefresh && appsCache && appsCache.expiresAt > Date.now()) {
    return appsCache.value;
  }
  const res = await enumoRequest<{ data: EnumoAppItem[] }>('GET', '/apps');
  const list = Array.isArray(res?.data) ? res.data : [];
  appsCache = { value: list, expiresAt: Date.now() + 3 * 60 * 1000 };
  return list;
}

export async function getEnumoCountries(forceRefresh = false): Promise<EnumoCountryItem[]> {
  if (!forceRefresh && countriesCache && countriesCache.expiresAt > Date.now()) {
    return countriesCache.value;
  }
  const res = await enumoRequest<{ data: EnumoCountryItem[] }>('GET', '/countries');
  const list = Array.isArray(res?.data) ? res.data : [];
  countriesCache = { value: list, expiresAt: Date.now() + 10 * 60 * 1000 };
  return list;
}

export async function getEnumoAppCountries(app: string, forceRefresh = false): Promise<EnumoAppCountryPrice[]> {
  const cleanApp = encodeURIComponent(app.trim().toLowerCase());
  const cached = appCountriesCache.get(cleanApp);
  if (!forceRefresh && cached && cached.expiresAt > Date.now()) {
    return cached.value;
  }
  const res = await enumoRequest<{ data: EnumoAppCountryPrice[] }>('GET', `/apps/${cleanApp}/countries`);
  const list = Array.isArray(res?.data) ? res.data : [];
  appCountriesCache.set(cleanApp, { value: list, expiresAt: Date.now() + 45 * 1000 });
  return list;
}

export async function buyEnumoNumber(params: {
  app: string;
  country: string;
  max_price?: number;
  accept_higher?: boolean;
  idempotencyKey?: string;
}): Promise<EnumoNumberOrder> {
  const body: Record<string, any> = {
    app: params.app.trim().toLowerCase(),
    country: params.country.trim().toUpperCase(),
  };
  if (typeof params.max_price === 'number' && params.max_price > 0) {
    body.max_price = params.max_price;
  }
  if (params.accept_higher) {
    body.accept_higher = true;
  }
  return enumoRequest<EnumoNumberOrder>('POST', '/numbers', {
    body,
    idempotencyKey: params.idempotencyKey || crypto.randomUUID(),
    timeoutMs: 20000,
  });
}

export async function listEnumoNumbers(limit = 50): Promise<EnumoNumberOrder[]> {
  const res = await enumoRequest<{ data: EnumoNumberOrder[] }>('GET', `/numbers?limit=${Math.min(100, Math.max(1, limit))}`);
  return Array.isArray(res?.data) ? res.data : [];
}

export async function getEnumoNumber(numberId: string): Promise<EnumoNumberOrder> {
  return enumoRequest<EnumoNumberOrder>('GET', `/numbers/${encodeURIComponent(numberId)}`);
}

export async function cancelEnumoNumber(numberId: string): Promise<EnumoNumberOrder> {
  return enumoRequest<EnumoNumberOrder>('POST', `/numbers/${encodeURIComponent(numberId)}/cancel`);
}

export async function checkEnumoNumberSwitch(numberId: string): Promise<{ switchable?: boolean; price_usd?: number; available?: boolean; [k: string]: any }> {
  return enumoRequest<any>('GET', `/numbers/${encodeURIComponent(numberId)}/switch`);
}

export async function switchEnumoNumber(numberId: string, maxPrice?: number): Promise<EnumoNumberOrder> {
  const body = typeof maxPrice === 'number' && maxPrice > 0 ? { max_price: maxPrice } : undefined;
  return enumoRequest<EnumoNumberOrder>('POST', `/numbers/${encodeURIComponent(numberId)}/switch`, { body });
}

export async function finishEnumoNumber(numberId: string): Promise<EnumoNumberOrder> {
  return enumoRequest<EnumoNumberOrder>('POST', `/numbers/${encodeURIComponent(numberId)}/finish`);
}

export async function resendEnumoNumber(numberId: string): Promise<EnumoNumberOrder> {
  return enumoRequest<EnumoNumberOrder>('POST', `/numbers/${encodeURIComponent(numberId)}/resend`);
}

export function normalizeEmailSiteDomain(rawSite: string): string {
  let clean = (rawSite || '').trim().toLowerCase();
  clean = clean.replace(/^https?:\/\//, '').replace(/^www\./, '').split('/')[0].split('?')[0];
  if (clean && !clean.includes('.')) {
    clean = `${clean}.com`;
  }
  return clean;
}

export async function getEnumoEmailDomains(site: string, forceRefresh = false): Promise<EnumoEmailDomainItem[]> {
  const normalizedSite = normalizeEmailSiteDomain(site);
  if (!normalizedSite) return [];
  const cached = emailDomainsCache.get(normalizedSite);
  if (!forceRefresh && cached && cached.expiresAt > Date.now()) {
    return cached.value;
  }
  const res = await enumoRequest<{ data: EnumoEmailDomainItem[] }>(
    'GET',
    `/emails/domains?site=${encodeURIComponent(normalizedSite)}`
  );
  const list = Array.isArray(res?.data) ? res.data : [];
  emailDomainsCache.set(normalizedSite, { value: list, expiresAt: Date.now() + 45 * 1000 });
  return list;
}

export async function buyEnumoEmail(params: {
  site: string;
  domain: string;
  max_price?: number;
  idempotencyKey?: string;
}): Promise<EnumoEmailOrder> {
  const body: Record<string, any> = {
    site: normalizeEmailSiteDomain(params.site),
    domain: params.domain.trim().toLowerCase(),
  };
  if (typeof params.max_price === 'number' && params.max_price > 0) {
    body.max_price = params.max_price;
  }
  return enumoRequest<EnumoEmailOrder>('POST', '/emails', {
    body,
    idempotencyKey: params.idempotencyKey || crypto.randomUUID(),
    timeoutMs: 20000,
  });
}

export async function listEnumoEmails(limit = 50): Promise<EnumoEmailOrder[]> {
  const res = await enumoRequest<{ data: EnumoEmailOrder[] }>('GET', `/emails?limit=${Math.min(100, Math.max(1, limit))}`);
  return Array.isArray(res?.data) ? res.data : [];
}

export async function getEnumoEmail(emailId: string, includeMessage = true): Promise<EnumoEmailOrder> {
  const suffix = includeMessage ? '?include=message' : '';
  return enumoRequest<EnumoEmailOrder>('GET', `/emails/${encodeURIComponent(emailId)}${suffix}`);
}

export async function cancelEnumoEmail(emailId: string): Promise<EnumoEmailOrder> {
  return enumoRequest<EnumoEmailOrder>('POST', `/emails/${encodeURIComponent(emailId)}/cancel`);
}

export async function finishEnumoEmail(emailId: string): Promise<EnumoEmailOrder> {
  return enumoRequest<EnumoEmailOrder>('POST', `/emails/${encodeURIComponent(emailId)}/finish`);
}

export async function reuseEnumoEmail(emailId: string): Promise<EnumoEmailOrder> {
  return enumoRequest<EnumoEmailOrder>('POST', `/emails/${encodeURIComponent(emailId)}/reuse`);
}

export async function getEnumoWebhook() {
  return enumoRequest<any>('GET', '/webhook');
}

export async function testEnumoWebhook() {
  return enumoRequest<any>('POST', '/webhook/test');
}

export function verifyEnumoWebhookSignature(rawBody: string, headerValue: string, secret: string): boolean {
  if (!secret || !headerValue) return false;
  try {
    const parts = headerValue.split(',').map((p) => p.trim().split('='));
    const tStr = (parts.find(([k]) => k === 't') || [])[1];
    const t = Number(tStr);
    const sigs = parts.filter(([k]) => k === 'v1').map(([, v]) => v);
    if (!t || !Number.isFinite(t) || Math.abs(Date.now() / 1000 - t) > 300) {
      return false;
    }
    const expected = crypto.createHmac('sha256', secret).update(`${tStr}.${rawBody}`).digest('hex');
    return sigs.some((s) => {
      if (!s || s.length !== expected.length) return false;
      return crypto.timingSafeEqual(Buffer.from(s), Buffer.from(expected));
    });
  } catch {
    return false;
  }
}
