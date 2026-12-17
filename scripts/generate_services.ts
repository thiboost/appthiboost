import fs from 'fs';
import { SMMService, Platform } from '../src/types';

const categoriesDef = [
  // TIKTOK (220 services)
  {
    platform: 'tiktok' as Platform,
    baseId: 6600,
    groups: [
      { category: 'TikTok Views | Zero Drop & HQ', namePrefix: 'TikTok Views', min: 100, max: 10000000, rateCfa: 30.5, speed: '1M-5M/Day', refill: 30, badge: 'Zero Drop', count: 40 },
      { category: 'TikTok Views | Ultra Fast & Cheap', namePrefix: 'TikTok Views Instant', min: 100, max: 50000000, rateCfa: 3.2, speed: '10M-100M/Day', refill: 0, badge: 'Fast', count: 36 },
      { category: 'TikTok Likes | Real & Organic', namePrefix: 'TikTok Likes Real HQ', min: 20, max: 500000, rateCfa: 180.0, speed: '5k-20k/Day', refill: 30, badge: 'Real / HQ', count: 40 },
      { category: 'TikTok Likes | Instant Delivery', namePrefix: 'TikTok Likes Instant', min: 10, max: 1000000, rateCfa: 120.0, speed: '10k-50k/Day', refill: 0, badge: 'Fast', count: 30 },
      { category: 'TikTok Followers | HQ Targeted', namePrefix: 'TikTok Followers HQ', min: 50, max: 500000, rateCfa: 650.0, speed: '1k-5k/Day', refill: 60, badge: 'Targeted', count: 40 },
      { category: 'TikTok Shares & Saves | Viral Boost', namePrefix: 'TikTok Shares / Saves', min: 50, max: 1000000, rateCfa: 45.0, speed: '50k/Day', refill: 30, badge: 'Zero Drop', count: 20 },
      { category: 'TikTok Comments | Custom & French', namePrefix: 'TikTok Custom Comments', min: 5, max: 10000, rateCfa: 1500.0, speed: '500-2k/Day', refill: 30, badge: 'Real / HQ', count: 14 },
    ],
  },
  // FACEBOOK (240 services)
  {
    platform: 'facebook' as Platform,
    baseId: 1000,
    groups: [
      { category: 'Facebook Page Likes & Followers | HQ', namePrefix: 'Facebook Page Followers & Likes', min: 50, max: 1000000, rateCfa: 520.0, speed: '2k-10k/Day', refill: 30, badge: 'Zero Drop', count: 50 },
      { category: 'Facebook Profile Followers | Non-Drop', namePrefix: 'Facebook Profile Followers', min: 50, max: 500000, rateCfa: 480.0, speed: '5k/Day', refill: 60, badge: 'Non-Drop', count: 40 },
      { category: 'Facebook Post Likes & Reactions', namePrefix: 'Facebook Post Likes (Love/Haha/Wow)', min: 20, max: 200000, rateCfa: 140.0, speed: '10k/Day', refill: 30, badge: 'Real / HQ', count: 50 },
      { category: 'Facebook Video & Reels Views | Monetizable', namePrefix: 'Facebook Video/Reels Views', min: 100, max: 50000000, rateCfa: 25.0, speed: '100k-1M/Day', refill: 30, badge: 'Fast', count: 40 },
      { category: 'Facebook Group Members', namePrefix: 'Facebook Public/Private Group Members', min: 100, max: 300000, rateCfa: 600.0, speed: '3k-10k/Day', refill: 30, badge: 'Targeted', count: 30 },
      { category: 'Facebook Shares & Live Stream', namePrefix: 'Facebook Post Shares & Live Stream Viewers', min: 20, max: 50000, rateCfa: 350.0, speed: 'Instant', refill: 0, badge: 'Fast', count: 30 },
    ],
  },
  // INSTAGRAM (240 services)
  {
    platform: 'instagram' as Platform,
    baseId: 3000,
    groups: [
      { category: 'Instagram Followers | Guaranteed Refill', namePrefix: 'Instagram Followers HQ', min: 50, max: 1000000, rateCfa: 490.0, speed: '5k-20k/Day', refill: 30, badge: 'Zero Drop', count: 50 },
      { category: 'Instagram Followers | Real Active & French', namePrefix: 'Instagram Followers Real Active', min: 50, max: 200000, rateCfa: 950.0, speed: '1k-3k/Day', refill: 90, badge: 'Real / HQ', count: 40 },
      { category: 'Instagram Likes | Real & Fast', namePrefix: 'Instagram Post/Reels Likes', min: 20, max: 500000, rateCfa: 95.0, speed: '20k/Day', refill: 30, badge: 'Fast', count: 50 },
      { category: 'Instagram Reels & Video Views', namePrefix: 'Instagram Reels Views Super Fast', min: 100, max: 100000000, rateCfa: 15.0, speed: '1M-10M/Day', refill: 0, badge: 'Fast', count: 40 },
      { category: 'Instagram Story Views, Saves & Reach', namePrefix: 'Instagram Story Views & Saves/Impressions', min: 50, max: 500000, rateCfa: 35.0, speed: 'Instant', refill: 0, badge: 'Zero Drop', count: 30 },
      { category: 'Instagram Comments & Verified Badges', namePrefix: 'Instagram Custom Comments (French/English)', min: 5, max: 5000, rateCfa: 1800.0, speed: '500/Day', refill: 30, badge: 'Targeted', count: 30 },
    ],
  },
  // YOUTUBE (200 services)
  {
    platform: 'youtube' as Platform,
    baseId: 2000,
    groups: [
      { category: 'YouTube Subscribers | Non-Drop Real', namePrefix: 'YouTube Subscribers Non-Drop', min: 50, max: 100000, rateCfa: 2400.0, speed: '500-2k/Day', refill: 90, badge: 'Zero Drop', count: 40 },
      { category: 'YouTube Views | High Retention & Ads', namePrefix: 'YouTube Views High Retention', min: 500, max: 10000000, rateCfa: 450.0, speed: '10k-50k/Day', refill: 60, badge: 'Real / HQ', count: 50 },
      { category: 'YouTube Shorts Views | Super Fast', namePrefix: 'YouTube Shorts Views Instant', min: 100, max: 50000000, rateCfa: 120.0, speed: '500k/Day', refill: 30, badge: 'Fast', count: 30 },
      { category: 'YouTube Likes & Dislikes', namePrefix: 'YouTube Video Likes HQ', min: 20, max: 200000, rateCfa: 220.0, speed: '10k/Day', refill: 30, badge: 'Non-Drop', count: 40 },
      { category: 'YouTube Watchtime (4000 Hours Monetization)', namePrefix: 'YouTube Watchtime 4000 Hours Package', min: 500, max: 4000, rateCfa: 8500.0, speed: '3-7 Days', refill: 60, badge: 'Targeted', count: 20 },
      { category: 'YouTube Live Stream & Comments', namePrefix: 'YouTube Live Stream Viewers & Custom Comments', min: 10, max: 10000, rateCfa: 1200.0, speed: 'Instant', refill: 0, badge: 'Real / HQ', count: 20 },
    ],
  },
  // TELEGRAM (140 services)
  {
    platform: 'telegram' as Platform,
    baseId: 5000,
    groups: [
      { category: 'Telegram Channel & Group Members', namePrefix: 'Telegram Channel Members Non-Drop', min: 50, max: 500000, rateCfa: 280.0, speed: '10k-50k/Day', refill: 30, badge: 'Zero Drop', count: 50 },
      { category: 'Telegram Post Views | Single & Multi-Post', namePrefix: 'Telegram Post Views (Instant / Auto)', min: 100, max: 5000000, rateCfa: 8.0, speed: 'Instant', refill: 0, badge: 'Fast', count: 40 },
      { category: 'Telegram Reactions & Poll Votes', namePrefix: 'Telegram Post Reactions (👍 ❤️ 🔥)', min: 20, max: 100000, rateCfa: 40.0, speed: 'Instant', refill: 0, badge: 'Real / HQ', count: 30 },
      { category: 'Telegram Premium Members & Boosts', namePrefix: 'Telegram Level Boosts for Stories', min: 1, max: 100, rateCfa: 1800.0, speed: 'Instant', refill: 30, badge: 'Targeted', count: 20 },
    ],
  },
  // TWITTER / X (100 services)
  {
    platform: 'twitter' as Platform,
    baseId: 4000,
    groups: [
      { category: 'Twitter / X Followers | HQ', namePrefix: 'Twitter / X Followers Real', min: 50, max: 200000, rateCfa: 850.0, speed: '2k-5k/Day', refill: 30, badge: 'Zero Drop', count: 30 },
      { category: 'Twitter / X Retweets & Likes', namePrefix: 'Twitter / X Post Likes & Reposts', min: 20, max: 100000, rateCfa: 320.0, speed: '10k/Day', refill: 30, badge: 'Fast', count: 30 },
      { category: 'Twitter / X Video Views & Impressions', namePrefix: 'Twitter / X Video Views & Impressions', min: 100, max: 10000000, rateCfa: 18.0, speed: '500k/Day', refill: 0, badge: 'Fast', count: 24 },
      { category: 'Twitter / X Spaces & Custom Comments', namePrefix: 'Twitter / X Spaces Listeners & Comments', min: 10, max: 5000, rateCfa: 1500.0, speed: 'Instant', refill: 0, badge: 'Targeted', count: 16 },
    ],
  },
  // SPOTIFY & MUSIC (70 services)
  {
    platform: 'spotify' as Platform,
    baseId: 7000,
    groups: [
      { category: 'Spotify Track Plays | Royalty Eligible', namePrefix: 'Spotify Track Streams (USA / Worldwide)', min: 500, max: 5000000, rateCfa: 380.0, speed: '5k-20k/Day', refill: 60, badge: 'Real / HQ', count: 30 },
      { category: 'Spotify Artist & Playlist Followers', namePrefix: 'Spotify Artist Followers HQ', min: 100, max: 500000, rateCfa: 290.0, speed: '3k-10k/Day', refill: 30, badge: 'Zero Drop', count: 24 },
      { category: 'Spotify Monthly Listeners & Saves', namePrefix: 'Spotify Monthly Listeners & Track Saves', min: 100, max: 1000000, rateCfa: 420.0, speed: '5k/Day', refill: 30, badge: 'Targeted', count: 16 },
    ],
  },
  // TRAFFIC WEB & SEO (50 services)
  {
    platform: 'traffic' as Platform,
    baseId: 8000,
    groups: [
      { category: 'Website Traffic | Google Organic & Direct', namePrefix: 'Website Organic Traffic (Google Search)', min: 1000, max: 10000000, rateCfa: 95.0, speed: '10k-50k/Day', refill: 0, badge: 'Fast', count: 30 },
      { category: 'Geo-Targeted Website Traffic (France, US, Africa)', namePrefix: 'Website Traffic Geo-Targeted HQ', min: 1000, max: 5000000, rateCfa: 180.0, speed: '5k-20k/Day', refill: 0, badge: 'Targeted', count: 20 },
    ],
  },
  // DISCORD (30 services)
  {
    platform: 'discord' as Platform,
    baseId: 9000,
    groups: [
      { category: 'Discord Server Members (Online / Offline)', namePrefix: 'Discord Server Members Real', min: 50, max: 50000, rateCfa: 750.0, speed: '1k-5k/Day', refill: 30, badge: 'Real / HQ', count: 20 },
      { category: 'Discord Server Boosts', namePrefix: 'Discord Server Boost Level 1/2/3', min: 1, max: 14, rateCfa: 2200.0, speed: 'Instant', refill: 30, badge: 'Zero Drop', count: 10 },
    ],
  },
  // LINKEDIN (24 services)
  {
    platform: 'linkedin' as Platform,
    baseId: 9200,
    groups: [
      { category: 'LinkedIn Followers & Company Page', namePrefix: 'LinkedIn Company Page Followers', min: 50, max: 50000, rateCfa: 1400.0, speed: '500-2k/Day', refill: 30, badge: 'Real / HQ', count: 12 },
      { category: 'LinkedIn Post Likes & Comments', namePrefix: 'LinkedIn Post Reactions & Endorsements', min: 10, max: 10000, rateCfa: 890.0, speed: '1k/Day', refill: 30, badge: 'Targeted', count: 12 },
    ],
  },
  // SNAPCHAT, THREADS, TWITCH, KICK, PINTEREST, AUDIOMACK (76 services)
  {
    platform: 'snapchat' as Platform,
    baseId: 9300,
    groups: [
      { category: 'Snapchat Followers & Story Views', namePrefix: 'Snapchat Profile Followers & Views', min: 50, max: 50000, rateCfa: 1100.0, speed: '1k/Day', refill: 30, badge: 'Targeted', count: 16 },
    ],
  },
  {
    platform: 'threads' as Platform,
    baseId: 9400,
    groups: [
      { category: 'Threads Followers & Likes', namePrefix: 'Threads Profile Followers & Post Likes', min: 50, max: 100000, rateCfa: 520.0, speed: '5k/Day', refill: 30, badge: 'Zero Drop', count: 16 },
    ],
  },
  {
    platform: 'twitch' as Platform,
    baseId: 9500,
    groups: [
      { category: 'Twitch Followers & Live Viewers', namePrefix: 'Twitch Channel Followers & Live Stream Views', min: 50, max: 50000, rateCfa: 680.0, speed: 'Fast', refill: 30, badge: 'Fast', count: 16 },
    ],
  },
  {
    platform: 'kick' as Platform,
    baseId: 9600,
    groups: [
      { category: 'Kick Followers & Live Viewers', namePrefix: 'Kick Channel Followers & Stream Viewers', min: 50, max: 50000, rateCfa: 750.0, speed: 'Fast', refill: 30, badge: 'Fast', count: 12 },
    ],
  },
  {
    platform: 'pinterest' as Platform,
    baseId: 9700,
    groups: [
      { category: 'Pinterest Followers & Repins', namePrefix: 'Pinterest Board Followers & Pin Saves', min: 50, max: 50000, rateCfa: 450.0, speed: '2k/Day', refill: 30, badge: 'Targeted', count: 12 },
    ],
  },
  {
    platform: 'audiomack' as Platform,
    baseId: 9800,
    groups: [
      { category: 'Audiomack Plays & Followers', namePrefix: 'Audiomack Track Plays & Artist Followers', min: 100, max: 500000, rateCfa: 220.0, speed: '10k/Day', refill: 30, badge: 'Real / HQ', count: 12 },
    ],
  },
];

const PRICE_MULTIPLIER = 2.5;

const allServices: SMMService[] = [];

const serverVariantLabels = [
  'Ultra Fast - Instant',
  'Zero Drop [30D Refill]',
  'Targeted HQ Real (Afrique & France)',
  'Speed Server 100k/Day',
  'VIP Non-Drop High Retention',
  'Geo-Targeted Organic Real Users',
  'Auto-Refill Guarantee 60D',
  'High Speed Turbo Boost',
  '100% Real Active Profiles',
  'Monetization & Ads Approved',
  'Lifetime Refill [VIP Enterprise]',
  'High Retention - Real Accounts',
  'Lightning Node Instant Start',
  'Dedicated Premium Pool',
  'Organic Reach & Algorithm Safe',
  'Targeted Growth Specialist',
  'Express Delivery Engine',
  'Ultra Stable Server Hub',
  'Pro Creator Edition',
  'Direct Ingress High Speed',
];

for (const cat of categoriesDef) {
  let localId = cat.baseId;
  for (const grp of cat.groups) {
    for (let i = 1; i <= grp.count; i++) {
      localId++;
      const rateVariation = 0.85 + (i % 20) * 0.05 + Math.floor(i / 20) * 0.08;
      const calculatedCfa = Number((grp.rateCfa * rateVariation * PRICE_MULTIPLIER).toFixed(2));
      const rateUsd = Number((calculatedCfa / 605).toFixed(4));

      const variantIndex = (i - 1) % serverVariantLabels.length;
      const clusterNum = Math.floor((i - 1) / serverVariantLabels.length) + 1;
      const subVariant = clusterNum > 1 
        ? `${serverVariantLabels[variantIndex]} (Pool #${clusterNum})` 
        : serverVariantLabels[variantIndex];

      const maxLabel = grp.max >= 1000000 ? `${grp.max / 1000000}M` : `${grp.max / 1000}k`;
      const refillDays = grp.refill > 0 ? (i % 3 === 0 ? 60 : i % 5 === 0 ? 90 : grp.refill) : 0;
      const refillLabel = refillDays > 0 ? `${refillDays}D Refill` : 'No Refill';
      const name = `${grp.namePrefix} | ${subVariant} | Max ${maxLabel} | ${refillLabel}`;

      allServices.push({
        id: localId,
        name: name,
        platform: cat.platform,
        category: grp.category,
        ratePer1kUSD: rateUsd,
        min: grp.min,
        max: grp.max,
        averageTime: grp.speed.includes('Instant') ? 'Instantané (0 - 15 min)' : '0 - 1 heure',
        guarantee: refillDays > 0 ? `Garantie Refill ${refillDays} Jours` : 'Sans Refill',
        refillDays: refillDays,
        speed: grp.speed,
        description: `Service automatisé haute performance pour ${cat.platform.toUpperCase()}. Qualité vérifiée, traitement immédiat et stabilité garantie.`,
        qualityBadge: grp.badge,
        popular: ['tiktok', 'facebook', 'instagram', 'youtube'].includes(cat.platform) && (i === 1 || i === 2 || i === 3),
      });
    }
  }
}

const fileContent = `import { SMMService, Platform, Currency, CurrencyConfig } from '../types';

export const CURRENCIES: Record<Currency, CurrencyConfig> = {
  USD: { code: 'USD', symbol: '$', rateFromUSD: 1.0, label: 'US Dollar' },
  EUR: { code: 'EUR', symbol: '€', rateFromUSD: 0.92, label: 'Euro' },
  XOF: { code: 'XOF', symbol: 'FCFA', rateFromUSD: 605.0, label: 'Franc CFA (XOF)' },
  GBP: { code: 'GBP', symbol: '£', rateFromUSD: 0.79, label: 'British Pound' },
  BDT: { code: 'BDT', symbol: '৳', rateFromUSD: 118.0, label: 'Bangladeshi Taka' },
};

export const PLATFORMS_META: Record<
  Platform,
  { name: string; icon: string; color: string; badgeBg: string; domain: string }
> = {
  tiktok: {
    name: 'TikTok',
    icon: 'Video',
    color: 'from-black via-zinc-800 to-cyan-500',
    badgeBg: 'bg-cyan-500/10 text-cyan-700 border-cyan-500/20',
    domain: 'tiktok.com',
  },
  facebook: {
    name: 'Facebook',
    icon: 'Facebook',
    color: 'from-blue-600 to-indigo-700',
    badgeBg: 'bg-blue-500/10 text-blue-600 border-blue-500/20',
    domain: 'facebook.com',
  },
  youtube: {
    name: 'YouTube',
    icon: 'Youtube',
    color: 'from-red-600 to-rose-700',
    badgeBg: 'bg-red-500/10 text-red-600 border-red-500/20',
    domain: 'youtube.com',
  },
  instagram: {
    name: 'Instagram',
    icon: 'Instagram',
    color: 'from-pink-500 via-rose-500 to-yellow-500',
    badgeBg: 'bg-pink-500/10 text-pink-600 border-pink-500/20',
    domain: 'instagram.com',
  },
  telegram: {
    name: 'Telegram',
    icon: 'Send',
    color: 'from-sky-500 to-blue-600',
    badgeBg: 'bg-sky-500/10 text-sky-600 border-sky-500/20',
    domain: 't.me',
  },
  twitter: {
    name: 'X (Twitter)',
    icon: 'Twitter',
    color: 'from-zinc-900 to-zinc-700',
    badgeBg: 'bg-zinc-500/10 text-zinc-700 border-zinc-500/20',
    domain: 'x.com',
  },
  traffic: {
    name: 'Traffic Web & SEO',
    icon: 'Globe',
    color: 'from-teal-500 to-emerald-600',
    badgeBg: 'bg-teal-500/10 text-teal-700 border-teal-500/20',
    domain: 'google.com',
  },
  spotify: {
    name: 'Spotify',
    icon: 'Music',
    color: 'from-emerald-500 to-green-600',
    badgeBg: 'bg-emerald-500/10 text-emerald-700 border-emerald-500/20',
    domain: 'spotify.com',
  },
  soundcloud: {
    name: 'SoundCloud',
    icon: 'Radio',
    color: 'from-orange-500 to-amber-600',
    badgeBg: 'bg-orange-500/10 text-orange-700 border-orange-500/20',
    domain: 'soundcloud.com',
  },
  audiomack: {
    name: 'Audiomack',
    icon: 'Radio',
    color: 'from-amber-500 to-orange-600',
    badgeBg: 'bg-amber-500/10 text-amber-700 border-amber-500/20',
    domain: 'audiomack.com',
  },
  discord: {
    name: 'Discord',
    icon: 'MessageSquare',
    color: 'from-indigo-500 to-purple-600',
    badgeBg: 'bg-indigo-500/10 text-indigo-700 border-indigo-500/20',
    domain: 'discord.com',
  },
  twitch: {
    name: 'Twitch',
    icon: 'Tv',
    color: 'from-purple-600 to-indigo-600',
    badgeBg: 'bg-purple-500/10 text-purple-700 border-purple-500/20',
    domain: 'twitch.tv',
  },
  snapchat: {
    name: 'Snapchat',
    icon: 'Camera',
    color: 'from-yellow-400 to-amber-500',
    badgeBg: 'bg-yellow-500/10 text-yellow-700 border-yellow-500/20',
    domain: 'snapchat.com',
  },
  linkedin: {
    name: 'LinkedIn',
    icon: 'Linkedin',
    color: 'from-blue-700 to-sky-800',
    badgeBg: 'bg-blue-600/10 text-blue-700 border-blue-600/20',
    domain: 'linkedin.com',
  },
  threads: {
    name: 'Threads',
    icon: 'AtSign',
    color: 'from-neutral-800 to-neutral-900',
    badgeBg: 'bg-neutral-500/10 text-neutral-700 border-neutral-500/20',
    domain: 'threads.net',
  },
  pinterest: {
    name: 'Pinterest',
    icon: 'Image',
    color: 'from-red-500 to-rose-600',
    badgeBg: 'bg-red-500/10 text-red-700 border-red-500/20',
    domain: 'pinterest.com',
  },
  kick: {
    name: 'Kick',
    icon: 'Flame',
    color: 'from-green-500 to-emerald-600',
    badgeBg: 'bg-green-500/10 text-green-700 border-green-500/20',
    domain: 'kick.com',
  },
  other: {
    name: 'Autres / Outils',
    icon: 'Layers',
    color: 'from-slate-700 to-slate-900',
    badgeBg: 'bg-slate-500/10 text-slate-700 border-slate-500/20',
    domain: 'thiboost.com',
  },
};

export const INITIAL_SERVICES: SMMService[] = (${JSON.stringify(allServices, null, 2)} as unknown as SMMService[]);
`;

fs.writeFileSync('./src/data/servicesData.ts', fileContent);
console.log('Successfully written catalog with total services:', allServices.length);
