export interface TabSeoMeta {
  title: string;
  description: string;
  keywords?: string;
  canonicalPath: string;
  robots?: string;
}

export const DEFAULT_APP_TITLE = 'Thiboost — Thiboost NP | SMM Panel #1 Afrique, Cartes Virtuelles & eSIM';
export const DEFAULT_APP_DESCRIPTION =
  'Thiboost (Thiboost NP) : plateforme SMM #1 au Cameroun et en Afrique pour boost TikTok, Instagram, Facebook, YouTube, Telegram, cartes Visa/MasterCard dès 5 000 FCFA, eSIM et numéros OTP dès 200 FCFA.';
export const DEFAULT_APP_KEYWORDS =
  'thiboost, Thiboost, ThiBoost, Thiboost NP, thiboost app, thiboost smm, thiboost panel, Thiboost Africa, SMM Panel Cameroun, SMM Panel Afrique, boost TikTok Instagram Facebook YouTube Telegram, carte bancaire virtuelle Visa MasterCard 5000 FCFA, numéro virtuel OTP eSIM, thiboostPay 200 FCFA, 1 USD 600 FCFA, API revendeur SMM v2';

const FALLBACK_PUBLIC_ORIGIN = 'https://comthiboost.ai.studio';

export function getPublicAppOrigin(): string {
  if (typeof window === 'undefined') return FALLBACK_PUBLIC_ORIGIN;
  const host = window.location.hostname.toLowerCase();
  if (host === 'thiboost.online' || host === 'www.thiboost.online') {
    return 'https://thiboost.online';
  }
  const isRetiredOrDev =
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host.startsWith('ais-dev-') ||
    host === 'thiboost.ai.studio';
  return isRetiredOrDev ? FALLBACK_PUBLIC_ORIGIN : window.location.origin;
}

export function getShareableAppOrigin(): string {
  if (typeof window === 'undefined') return FALLBACK_PUBLIC_ORIGIN;
  const host = window.location.hostname.toLowerCase();
  if (host === 'thiboost.online' || host === 'www.thiboost.online') {
    return 'https://thiboost.online';
  }
  if (host === 'thiboost.ai.studio') {
    return FALLBACK_PUBLIC_ORIGIN;
  }
  return window.location.origin;
}

const TAB_SEO_MAP: Record<string, TabSeoMeta> = {
  landing: {
    title: DEFAULT_APP_TITLE,
    description: DEFAULT_APP_DESCRIPTION,
    keywords: DEFAULT_APP_KEYWORDS,
    canonicalPath: '/',
  },
  'new-order': {
    title: 'Commander un Boost SMM | Thiboost (Thiboost NP)',
    description:
      'Lancez vos commandes TikTok, Instagram, Facebook, YouTube et Telegram en quelques secondes sur Thiboost. Démarrage instantané et paiement en FCFA.',
    keywords: 'thiboost, commander boost TikTok, acheter vues Instagram YouTube Facebook, SMM Panel rapide Cameroun',
    canonicalPath: '/?tab=new-order',
  },
  services: {
    title: 'Catalogue des Services SMM & SEO (1500+) | Thiboost NP',
    description:
      'Explorez plus de 1 500 services SMM vérifiés sur Thiboost : abonnés, vues, likes, trafic web et SEO pour TikTok, Instagram, Facebook, YouTube, Spotify, Twitch, Kick et Telegram.',
    keywords: 'thiboost services, catalogue services SMM, tarifs abonnés TikTok FCFA, vues YouTube Afrique, streams Spotify Twitch Kick SEO',
    canonicalPath: '/?tab=services',
  },
  'virtual-cards': {
    title: 'Cartes Bancaires Virtuelles Visa & MasterCard dès 5 000 FCFA | Thiboost NP',
    description:
      'Créez et rechargez votre carte bancaire virtuelle Visa ou MasterCard dès 5 000 FCFA sur Thiboost pour vos paiements internationaux et publicités en ligne.',
    keywords: 'thiboost carte virtuelle, carte bancaire virtuelle Cameroun, carte Visa virtuelle 5000 FCFA, MasterCard virtuelle Afrique, payer pub Facebook TikTok Ads',
    canonicalPath: '/?tab=virtual-cards',
  },
  'telecom-shop': {
    title: 'Achat Numéro Virtuel & Email OTP | Thiboost NP',
    description:
      'Achetez vos numéros virtuels SMS/OTP (WhatsApp, Telegram, TikTok, Instagram, Google) et adresses emails de vérification en temps réel avec votre solde sur Thiboost.',
    keywords: 'thiboost, achat numéro virtuel, numéro temporaire OTP SMS Afrique, acheter email vérification TikTok Instagram WhatsApp Telegram',
    canonicalPath: '/?tab=telecom-shop',
  },
  orders: {
    title: 'Suivi de Commandes en Direct & Refill | Thiboost NP',
    description:
      'Suivez vos commandes SMM en temps réel, vérifiez la livraison et activez la garantie anti-perte Refill en un clic depuis votre tableau de bord Thiboost.',
    keywords: 'thiboost commandes, suivi commande SMM, garantie refill anti-perte, tableau de bord Thiboost NP',
    canonicalPath: '/?tab=orders',
  },
  wallet: {
    title: 'Recharger par thiboostPay dès 200 FCFA | Thiboost NP',
    description:
      'Créditez votre portefeuille thiboostPay en FCFA ou USD dès 200 FCFA (1 USD = 600 FCFA) directement selon votre pays sur Thiboost.',
    keywords: 'thiboost recharge, recharger Thiboost NP, thiboostPay 200 FCFA, taux 600 FCFA, paiement mobile Afrique',
    canonicalPath: '/?tab=wallet',
  },
  loyalty: {
    title: 'Club VIP & ThiBoost Points (-15%) | Thiboost NP',
    description:
      'Cumulez des ThiBoost Points à chaque action et débloquez la remise VIP automatique de -15% sur tout le catalogue Thiboost après 10 recharges en 1 mois.',
    keywords: 'Club VIP Thiboost, réduction 15% SMM panel, ThiBoost Points fidélité',
    canonicalPath: '/?tab=loyalty',
  },
  referral: {
    title: 'Programme Parrainage (+10% Commission) | Thiboost NP',
    description:
      'Partagez votre lien de parrainage Thiboost et recevez 10% de commission sur chaque recharge effectuée par vos filleuls.',
    keywords: 'parrainage Thiboost NP, affiliation SMM panel Afrique, gagner 10% commission FCFA',
    canonicalPath: '/?tab=referral',
  },
  'ai-optimizer': {
    title: 'Assistant & Studio Stratégique ThiBoost AI | Thiboost NP',
    description:
      'Optimisez votre croissance sur TikTok, Instagram, YouTube et Facebook grâce à l’assistant intelligent ThiBoost AI, la recherche catalogue et ses audits personnalisés.',
    keywords: 'ThiBoost AI assistant viralité, recherche services SMM IA, stratégie TikTok Instagram Cameroun',
    canonicalPath: '/?tab=ai-optimizer',
  },
  'api-reseller': {
    title: 'API Revendeur SMM v2 pour Agences | Thiboost NP',
    description:
      'Connectez votre site ou agence à l’API Revendeur Thiboost (/api/v2) pour automatiser vos commandes SMM en gros avec tarifs préférentiels.',
    keywords: 'API revendeur SMM v2 Thiboost, fournisseur SMM Afrique, automatiser commandes SMM REST API',
    canonicalPath: '/?tab=api-reseller',
  },
  analytics: {
    title: 'Statistiques & Performances Sociales | Thiboost NP',
    description:
      'Analysez l’évolution de vos commandes, dépenses et performances multi-plateformes en temps réel sur Thiboost NP.',
    canonicalPath: '/?tab=analytics',
  },
  support: {
    title: 'Centre d’Aide & Support 24/7 | Thiboost NP',
    description:
      'Contactez l’équipe officielle Thiboost NP 24h/24 et 7j/7 par ticket ou WhatsApp pour vos recharges, commandes, cartes virtuelles et garanties Refill.',
    keywords: 'support Thiboost NP, service client SMM Cameroun, contact WhatsApp Thiboost',
    canonicalPath: '/?tab=support',
  },
  admin: {
    title: 'Thiboost NP - Espace de Gestion',
    description: DEFAULT_APP_DESCRIPTION,
    canonicalPath: '/',
    robots: 'noindex, nofollow',
  },
};

function upsertMetaTag(attrName: 'name' | 'property', attrValue: string, content: string) {
  if (typeof document === 'undefined') return;
  let el = document.querySelector<HTMLMetaElement>(`meta[${attrName}="${attrValue}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attrName, attrValue);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertLinkTag(rel: string, href: string, extraAttrs?: Record<string, string>) {
  if (typeof document === 'undefined') return;
  const selector = extraAttrs?.hreflang
    ? `link[rel="${rel}"][hreflang="${extraAttrs.hreflang}"]`
    : `link[rel="${rel}"]`;
  let el = document.querySelector<HTMLLinkElement>(selector);
  if (!el) {
    el = document.createElement('link');
    el.setAttribute('rel', rel);
    if (extraAttrs) {
      Object.entries(extraAttrs).forEach(([k, v]) => el!.setAttribute(k, v));
    }
    document.head.appendChild(el);
  }
  el.setAttribute('href', href);
}

export function syncDocumentSeo(activeTab: string, lang: string = 'fr') {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;

  const meta = TAB_SEO_MAP[activeTab] || TAB_SEO_MAP.landing;
  const origin = getPublicAppOrigin();
  const canonicalUrl = `${origin}${meta.canonicalPath}`;
  const ogImageUrl = `${origin}/assets/brand_gold_logo_1787306713059.jpg`;

  document.title = meta.title;

  const cleanLang = (lang || 'fr').slice(0, 2).toLowerCase();
  document.documentElement.setAttribute('lang', cleanLang);
  document.documentElement.setAttribute('dir', cleanLang === 'ar' ? 'rtl' : 'ltr');

  upsertMetaTag('name', 'description', meta.description);
  upsertMetaTag('name', 'keywords', meta.keywords || DEFAULT_APP_KEYWORDS);
  upsertMetaTag(
    'name',
    'robots',
    meta.robots || 'index, follow, max-snippet:-1, max-image-preview:large, max-video-preview:-1'
  );
  upsertMetaTag('property', 'og:title', meta.title);
  upsertMetaTag('property', 'og:description', meta.description);
  upsertMetaTag('property', 'og:url', canonicalUrl);
  upsertMetaTag('property', 'og:image', ogImageUrl);
  upsertMetaTag('name', 'twitter:title', meta.title);
  upsertMetaTag('name', 'twitter:description', meta.description);
  upsertMetaTag('name', 'twitter:image', ogImageUrl);

  upsertLinkTag('canonical', canonicalUrl);
  upsertLinkTag('alternate', canonicalUrl, { hreflang: 'fr' });
  upsertLinkTag('alternate', canonicalUrl, { hreflang: 'x-default' });
}
