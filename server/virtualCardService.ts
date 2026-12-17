import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { getIkeePayCredentials } from './autoPaymentService';

export interface VirtualBankCardRecord {
  localId: string;
  userId: string;
  ikeepayCardId: string;
  externalCardId?: string;
  brand: 'MasterCard' | 'Visa';
  cardHolderName: string;
  customerEmail: string;
  countryIso3: string;
  maskedNumber: string;
  balanceUSD: number;
  creationFeeUSD: number;
  status: string;
  createdAt: string;
  updatedAt: string;
}

export const CARD_CREATION_FEE_XAF = 5000;
// Exact 5000 FCFA at 600 FCFA/USD (8.3333 * 600 ≈ 5000 FCFA)
export const CARD_CREATION_FEE_USD = Number((CARD_CREATION_FEE_XAF / 600).toFixed(4));
// Upstream iKeeCard API creationFee parameter expected by provider
export const PROVIDER_CARD_CREATION_FEE_USD = 2.0;
export const MIN_CARD_INITIAL_USD = 5.0;

const KYC_UPLOADS_DIR = path.resolve(process.cwd(), 'server', 'kyc_uploads');
const CARDS_STORE_PATH = path.resolve(process.cwd(), 'server', 'virtual_cards.json');
const cardsList: VirtualBankCardRecord[] = [];

try {
  if (fs.existsSync(CARDS_STORE_PATH)) {
    const raw = JSON.parse(fs.readFileSync(CARDS_STORE_PATH, 'utf8'));
    if (Array.isArray(raw)) {
      for (const c of raw) {
        if (c?.localId && c?.userId) cardsList.push(c);
      }
    }
  }
} catch {
  // ignore corrupted local cache
}

export function persistCardsStore(): void {
  try {
    fs.mkdirSync(path.dirname(CARDS_STORE_PATH), { recursive: true });
    fs.writeFileSync(CARDS_STORE_PATH, JSON.stringify(cardsList.slice(-500), null, 2), 'utf8');
  } catch (err) {
    console.warn('[VirtualCard] Persistence notice:', err);
  }
}

export function getUserVirtualCards(userId: string): VirtualBankCardRecord[] {
  return cardsList
    .filter((c) => c.userId === userId)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

export function findVirtualCardById(cardIdOrLocal: string): VirtualBankCardRecord | undefined {
  return cardsList.find(
    (c) =>
      c.localId === cardIdOrLocal ||
      c.ikeepayCardId === cardIdOrLocal ||
      c.externalCardId === cardIdOrLocal
  );
}

export function updateCardFromWebhook(
  eventData: any,
  verifiedSignature: boolean = false
): VirtualBankCardRecord | undefined {
  if (!eventData || typeof eventData !== 'object') return undefined;
  const ikeeCardId = String(
    eventData.ikeepay_card_id || eventData.card_id || eventData.strowallet_card_id || ''
  ).trim();
  const extId = String(eventData.id || '').trim();
  const email = String(eventData.customer_email || '').trim().toLowerCase();

  let matched = cardsList.find(
    (c) =>
      (ikeeCardId && c.ikeepayCardId === ikeeCardId) ||
      (extId && c.externalCardId === extId)
  );
  if (!matched && email) {
    matched = cardsList.find(
      (c) => c.customerEmail.toLowerCase() === email && c.status === 'processing'
    );
  }
  if (!matched) return undefined;

  if (ikeeCardId) matched.ikeepayCardId = ikeeCardId;
  if (extId) matched.externalCardId = extId;
  if (eventData.status) matched.status = String(eventData.status);
  if (verifiedSignature && typeof eventData.balance === 'number' && !isNaN(eventData.balance)) {
    matched.balanceUSD = Number(eventData.balance.toFixed(2));
  }
  if (eventData.card_number) {
    const digits = String(eventData.card_number).replace(/\D/g, '');
    if (digits.length >= 4) {
      matched.maskedNumber = `•••• •••• •••• ${digits.slice(-4)}`;
    }
  }
  matched.updatedAt = new Date().toISOString();
  persistCardsStore();
  return matched;
}

function validatePublicHttpUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:') return false;
    const h = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
    if (
      h === 'localhost' ||
      h === '127.0.0.1' ||
      h === '0.0.0.0' ||
      h === '::1' ||
      h.endsWith('.local') ||
      h.endsWith('.internal') ||
      h.startsWith('10.') ||
      h.startsWith('192.168.') ||
      h.startsWith('169.254.') ||
      h.startsWith('fc') ||
      h.startsWith('fd') ||
      h.startsWith('fe80') ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(h)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function saveUploadedKycImage(dataUrl: string, publicBaseUrl: string): { fileName: string; url: string } {
  const match = /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=]+)$/i.exec(String(dataUrl || '').trim());
  if (!match) {
    throw new Error('Format image invalide. Veuillez importer un fichier JPG, PNG ou WebP.');
  }
  const mime = match[1].toLowerCase();
  const buffer = Buffer.from(match[2], 'base64');
  if (buffer.length === 0 || buffer.length > 3 * 1024 * 1024) {
    throw new Error('Image trop volumineuse (maximum 3 Mo).');
  }
  const ext = mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : 'jpg';
  const fileName = `${crypto.randomBytes(16).toString('hex')}.${ext}`;
  fs.mkdirSync(KYC_UPLOADS_DIR, { recursive: true });
  fs.writeFileSync(path.join(KYC_UPLOADS_DIR, fileName), buffer);
  const cleanBase = publicBaseUrl.replace(/\/+$/, '');
  return {
    fileName,
    url: `${cleanBase}/api/virtual-cards/kyc/${fileName}`,
  };
}

export function getUploadedKycImage(fileName: string): { buffer: Buffer; mime: string } | null {
  if (!/^[a-f0-9]{32}\.(jpg|png|webp)$/i.test(fileName)) return null;
  const fullPath = path.join(KYC_UPLOADS_DIR, path.basename(fileName));
  if (!fs.existsSync(fullPath)) return null;
  const ext = path.extname(fileName).toLowerCase();
  const mime = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
  return { buffer: fs.readFileSync(fullPath), mime };
}

async function callIkeeCardApi(action: string, payload: Record<string, any>) {
  const creds = getIkeePayCredentials();
  if (!creds.secretKey) {
    throw new Error(
      'Le service Cartes Bancaires nécessite la variable serveur IKEEPAY_SECRET_KEY dans Settings → Secrets.'
    );
  }
  const endpoint = `${creds.apiBaseUrl}/ikeecard`;
  const resp = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      'x-ikeepay-api-key': creds.secretKey,
    },
    body: JSON.stringify({ action, payload }),
    signal: AbortSignal.timeout(15000),
  });
  const rawText = await resp.text().catch(() => '');
  let data: any = null;
  try {
    data = rawText ? JSON.parse(rawText) : null;
  } catch {
    data = null;
  }
  if (!resp.ok || data?.success === false || data?.status === 'error') {
    const upstreamMsg =
      data?.error ||
      data?.message ||
      data?.detail ||
      data?.data?.message ||
      data?.response?.message ||
      (rawText ? rawText.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 220) : '');
    console.warn(`[iKeeCard] action=${action} HTTP ${resp.status}:`, upstreamMsg || '(empty body)');
    throw new Error(
      upstreamMsg
        ? `${upstreamMsg} (HTTP ${resp.status})`
        : `Le fournisseur de cartes a refusé l'opération (HTTP ${resp.status}).`
    );
  }
  return data;
}

export async function createVirtualBankCard(params: {
  userId: string;
  firstName: string;
  lastName: string;
  email: string;
  dob: string;
  phone: string;
  line1: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  idType: 'national_id' | 'passport';
  idNumber: string;
  initialAmountUSD: number;
  idImage: string;
  brand: 'MasterCard' | 'Visa';
}): Promise<VirtualBankCardRecord> {
  const initialUSD = Number(params.initialAmountUSD);
  if (isNaN(initialUSD) || initialUSD < MIN_CARD_INITIAL_USD) {
    throw new Error(`Le chargement initial minimum est de $${MIN_CARD_INITIAL_USD.toFixed(2)} USD.`);
  }
  if (!params.firstName.trim() || !params.lastName.trim() || !params.email.includes('@')) {
    throw new Error('Nom, prénom et e-mail valide requis pour créer la carte.');
  }
  if (!params.idNumber.trim() || !validatePublicHttpUrl(params.idImage)) {
    throw new Error("Numéro et lien HTTPS valide d'une pièce d'identité requis.");
  }

  // Normalize YYYY-MM-DD into MM/DD/YYYY as expected by /ikeecard
  let formattedDob = params.dob.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(formattedDob)) {
    const [yyyy, mm, dd] = formattedDob.split('-');
    formattedDob = `${mm}/${dd}/${yyyy}`;
  }

  const countryIso3 = params.country.trim().toUpperCase().slice(0, 3) || 'CMR';
  const brand: 'MasterCard' | 'Visa' = params.brand === 'Visa' ? 'Visa' : 'MasterCard';

  const apiRes = await callIkeeCardApi('create-card', {
    firstName: params.firstName.trim(),
    lastName: params.lastName.trim(),
    email: params.email.trim(),
    dob: formattedDob,
    phone: params.phone.trim(),
    line1: params.line1.trim(),
    city: params.city.trim(),
    state: params.state.trim(),
    postalCode: params.postalCode.trim(),
    country: countryIso3,
    idType: params.idType === 'passport' ? 'passport' : 'national_id',
    idNumber: params.idNumber.trim(),
    initialAmountCents: Math.round(initialUSD * 100),
    creationFee: PROVIDER_CARD_CREATION_FEE_USD,
    idImage: params.idImage.trim(),
    brand,
  });

  const d = apiRes?.data || apiRes?.card || apiRes;
  const ikeeCardId = String(
    d?.ikeepay_card_id || d?.strowallet_card_id || d?.card_id || d?.id || `CARD-${Date.now()}`
  );
  const nowIso = new Date().toISOString();

  const cardRecord: VirtualBankCardRecord = {
    localId: `TCARD-${Date.now().toString(36).toUpperCase()}`,
    userId: params.userId,
    ikeepayCardId: ikeeCardId,
    externalCardId: d?.id ? String(d.id) : undefined,
    brand,
    cardHolderName: `${params.firstName.trim()} ${params.lastName.trim()}`,
    customerEmail: params.email.trim(),
    countryIso3,
    maskedNumber: '•••• •••• •••• ••••',
    balanceUSD:
      typeof d?.balance === 'number' && !isNaN(d.balance)
        ? Number(d.balance.toFixed(2))
        : Number(initialUSD.toFixed(2)),
    creationFeeUSD: CARD_CREATION_FEE_USD,
    status: String(d?.status || 'processing'),
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  cardsList.unshift(cardRecord);
  persistCardsStore();
  return cardRecord;
}

export async function fundOrWithdrawVirtualCard(params: {
  card: VirtualBankCardRecord;
  amountUSD: number;
  type: 'fund' | 'withdraw';
}): Promise<{ card: VirtualBankCardRecord; apiResponse: any }> {
  const amountCents = Math.round(Number(params.amountUSD) * 100);
  if (isNaN(amountCents) || amountCents < 100) {
    throw new Error('Le montant minimum est de $1.00 USD.');
  }
  if (params.type === 'withdraw' && params.amountUSD > params.card.balanceUSD + 0.01) {
    throw new Error('Solde insuffisant sur la carte bancaire.');
  }

  const apiResponse = await callIkeeCardApi('fund-withdraw', {
    cardId: params.card.ikeepayCardId,
    amountCents,
    type: params.type,
  });

  const delta = params.type === 'fund' ? params.amountUSD : -params.amountUSD;
  params.card.balanceUSD = Number(Math.max(0, params.card.balanceUSD + delta).toFixed(2));
  params.card.updatedAt = new Date().toISOString();
  persistCardsStore();
  return { card: params.card, apiResponse };
}

export async function getVirtualCardSensitiveDetails(card: VirtualBankCardRecord) {
  const res = await callIkeeCardApi('get-details', { cardId: card.ikeepayCardId });
  const detail = res?.response?.card_detail || res?.data || res;
  const cardNumber = String(detail?.cardNumber || detail?.card_number || '');
  const expiry = String(detail?.expiry || detail?.expiry_date || '');
  const cvv = String(detail?.cvv || '');
  if (cardNumber.replace(/\D/g, '').length >= 4) {
    card.maskedNumber = `•••• •••• •••• ${cardNumber.replace(/\D/g, '').slice(-4)}`;
    card.status = 'active';
    card.updatedAt = new Date().toISOString();
    persistCardsStore();
  }
  return { cardNumber, expiry, cvv, billingAddress: detail?.billing_address };
}

export async function getVirtualCardTransactions(card: VirtualBankCardRecord) {
  const res = await callIkeeCardApi('get-transactions', { cardId: card.ikeepayCardId });
  return Array.isArray(res?.data) ? res.data : Array.isArray(res?.transactions) ? res.transactions : [];
}
