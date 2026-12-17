import React, { useState } from 'react';
import {
  Sparkles,
  ArrowRight,
  CheckCircle2,
  Star,
  Globe,
  Users,
  ChevronDown,
  ChevronUp,
  HelpCircle,
  Sun,
  Moon,
  Lightbulb,
  Clock,
  Target,
  Shuffle,
} from 'lucide-react';
import { Currency, SMMService, UserAccount } from '../types';
import { CURRENCIES } from '../data/servicesData';
import { formatCurrency } from '../lib/formatters';
import { BrandLogo } from './BrandLogo';
import { MaleAIIcon } from './MaleAIIcon';
import { PlatformIcon } from './PlatformIcon';
import { PaymentIcon } from './PaymentIcon';
import {
  IconQuickOrder,
  IconCatalogGrid,
  IconWalletGold,
  IconLoyaltyCrown,
  IconAnalyticsChart,
  IconSupportHeadset,
  IconMobileApp,
  IconRefillShield,
  IconCompassGuide,
  IconAccountUser,
  IconSignInDoor,
} from './ThiBoostIcons';
interface LandingPageTabProps {
  currency: Currency;
  onCurrencyChange?: (c: Currency) => void;
  lang?: string;
  onOpenTranslationModal?: () => void;
  isDark?: boolean;
  onToggleTheme?: () => void;
  currentUser?: UserAccount | null;
  onNavigateToOrder: (serviceId?: number) => void;
  onNavigateToDeposit: () => void;
  onNavigateToServices: () => void;
  onOpenAuthModal: (mode?: 'signin' | 'signup', targetTab?: string) => void;
  onStartTour: () => void;
  onOpenFreeTrial?: () => void;
  onOpenApkModal?: () => void;
  onOpenDeviceSync?: () => void;
}

export const LandingPageTab: React.FC<LandingPageTabProps> = ({
  currency,
  onCurrencyChange,
  lang = 'fr',
  onOpenTranslationModal,
  isDark,
  onToggleTheme,
  currentUser,
  onNavigateToOrder,
  onNavigateToDeposit,
  onNavigateToServices,
  onOpenAuthModal,
  onStartTour,
  onOpenFreeTrial,
  onOpenApkModal,
  onOpenDeviceSync,
}) => {
  // Interactive Calculator State
  const [calcPlatform, setCalcPlatform] = useState<'tiktok' | 'instagram' | 'facebook' | 'youtube' | 'telegram' | 'snapchat' | 'threads' | 'spotify'>('tiktok');
  const [calcServiceType, setCalcServiceType] = useState<'followers' | 'views' | 'likes'>('followers');
  const [calcQuantity, setCalcQuantity] = useState<number>(1000);

  // FAQ Accordion state
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);

  // Growth Tips State & Data
  const [selectedTipCategory, setSelectedTipCategory] = useState<'all' | 'tiktok' | 'instagram' | 'facebook' | 'youtube' | 'whatsapp'>('all');
  const [dailyTipIndex, setDailyTipIndex] = useState<number>(0);

  const growthTips = [
    {
      id: 'tip-1',
      category: 'tiktok' as const,
      categoryLabel: 'TikTok & Reels',
      platformIcon: '🎵',
      badge: 'Règle d’Or 2026',
      badgeColor: 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20',
      title: 'Le "Hook" Visuel des 3 Premières Secondes',
      summary: 'Plus de 80% des utilisateurs swipent une vidéo dès les 3 premières secondes. Si votre accroche ne captive pas immédiatement, l’algorithme coupe la distribution For You.',
      actionableSteps: [
        'Commencez directement par l’action ou le résultat final avant d’expliquer les étapes.',
        'Affichez un texte en gros caractères au centre pour capter les utilisateurs sans le son.',
        'Ajoutez un micro-changement visuel (zoom, cut ou transition) avant la 4ème seconde.',
      ],
      bestTimeAfrica: '12h30 - 14h00 & 19h30 - 22h30 (GMT/GMT+1)',
      recommendedService: 'Vues TikTok FYP & Likes Turbo',
      targetMetric: 'Taux de Rétention (> 65%)',
    },
    {
      id: 'tip-2',
      category: 'all' as const,
      categoryLabel: 'Multi-Réseaux',
      platformIcon: '🚀',
      badge: 'Stratégie Algorithmique',
      badgeColor: 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-500/20',
      title: 'L’Effet de Levier "Boost Initial" (0-30 min)',
      summary: 'Les algorithmes de Meta, TikTok et YouTube évaluent l’accélération initiale de chaque post. Un afflux immédiat de vues et interactions déclenche la propagation organique vers un public plus large.',
      actionableSteps: [
        'Préparez votre commande Thiboost NP dès la publication de votre média.',
        'Injectez un palier initial de 500 à 2,000 vues pour simuler un pic d’intérêt.',
        'Répondez avec des questions à vos 10 premiers commentaires pour doubler les interactions.',
      ],
      bestTimeAfrica: 'Dès les 15 premières minutes post-publication',
      recommendedService: 'Boost Instantané Vues & Likes',
      targetMetric: 'Score d’Accélération Initiale',
    },
    {
      id: 'tip-3',
      category: 'instagram' as const,
      categoryLabel: 'Instagram & Threads',
      platformIcon: '📸',
      badge: 'Engagement Maximal',
      badgeColor: 'bg-pink-500/10 text-pink-600 dark:text-pink-400 border-pink-500/20',
      title: 'Privilégiez les Partages (DM) & Enregistrements (Saves)',
      summary: 'L’algorithme Instagram accorde aujourd’hui 3x plus de valeur à un post envoyé en message privé ou enregistré qu’à un simple like.',
      actionableSteps: [
        'Créez des carrousels éducatifs ou des listes pratiques de 5 à 7 diapositives.',
        'Terminez la dernière diapositive par : "Enregistre ce post pour l’appliquer plus tard !".',
        'Partagez votre publication dans vos propres Stories avec un sondage interactif.',
      ],
      bestTimeAfrica: '07h30 - 09h00 & 18h00 - 21h00 (GMT/GMT+1)',
      recommendedService: 'Abonnés Instagram HQ & Partages Reels',
      targetMetric: 'Taux de Partage & Enregistrement',
    },
    {
      id: 'tip-4',
      category: 'facebook' as const,
      categoryLabel: 'Facebook & Pages',
      platformIcon: '👥',
      badge: 'Conversations & Débats',
      badgeColor: 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20',
      title: 'Créez des Boucles de Commentaires Actifs',
      summary: 'Facebook favorise les publications qui suscitent des débats cordiaux et des échanges riches entre les utilisateurs.',
      actionableSteps: [
        'Posez une question ouverte ou un choix binaire direct à la fin de votre texte.',
        'Épinglez un commentaire humoristique ou percutant tout en haut.',
        'Partagez le post dans 2 groupes thématiques actifs avec un mot d’introduction personnalisé.',
      ],
      bestTimeAfrica: '11h30 - 13h30 & 17h30 - 20h30 (GMT/GMT+1)',
      recommendedService: 'Abonnés Page Facebook & Réactions',
      targetMetric: 'Volume de Commentaires Longs',
    },
    {
      id: 'tip-5',
      category: 'whatsapp' as const,
      categoryLabel: 'WhatsApp & Chaînes',
      platformIcon: '💬',
      badge: 'Conversion & Ventes',
      badgeColor: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20',
      title: 'Le Tunnel de Vente "Statuts 24H & Chaîne Officielle"',
      summary: 'En Afrique, WhatsApp enregistre le taux d’ouverture le plus spectaculaire (98%). Associer une Chaîne WhatsApp à vos Statuts fidélise durablement vos prospects.',
      actionableSteps: [
        'Limitez vos Statuts à 4-6 slides par jour : Problème -> Solution -> Preuve Client -> Appel à l’action.',
        'Affichez des preuves sociales régulières (captures de transfert OM/MoMo, avis positifs).',
        'Créez une Chaîne WhatsApp pour diffuser vos offres flash et liens promotionnels.',
      ],
      bestTimeAfrica: '08h30 - 10h00, 13h00 & 20h00 - 22h00',
      recommendedService: 'Membres Chaînes WhatsApp Officielles',
      targetMetric: 'Taux de Conversion Vente Directe',
    },
    {
      id: 'tip-6',
      category: 'youtube' as const,
      categoryLabel: 'YouTube & Shorts',
      platformIcon: '🎬',
      badge: 'Référencement & Monétisation',
      badgeColor: 'bg-red-500/10 text-red-600 dark:text-red-400 border-red-500/20',
      title: 'Optimisez le Titre SEO et le "Click-Through Rate" (CTR)',
      summary: 'Sur YouTube, la miniature et les 40 premiers caractères du titre déterminent plus de 70% de la décision de clic de l’internaute.',
      actionableSteps: [
        'Utilisez des miniatures épurées avec un visage expressif et 3 mots percutants.',
        'Insérez vos mots-clés recherchés en début de titre (ex: "Comment...", "Top 5...").',
        'Soignez la description avec des chapitres et des liens cliquables dès les 3 premières lignes.',
      ],
      bestTimeAfrica: '16h00 - 19h00 (Semaine) & 10h00 - 14h00 (Week-end)',
      recommendedService: 'Vues Monétisables YouTube & Abonnés Réels',
      targetMetric: 'CTR Miniatures (> 8%) & Durée Moyenne',
    },
  ];

  const filteredGrowthTips = selectedTipCategory === 'all'
    ? growthTips
    : growthTips.filter((t) => t.category === selectedTipCategory);

  const activeDailyTip = growthTips[dailyTipIndex % growthTips.length];

  const priceRatesPer1kUSD: Record<string, Record<string, { rate: number; name: string; speed: string; refill: boolean }>> = {
    tiktok: {
      followers: { rate: 2.8, name: 'Abonnés TikTok Haute Qualité', speed: '5K-10K/jour', refill: true },
      views: { rate: 0.12, name: 'Vues Vidéo TikTok Algorithme Pour Toi', speed: '100K/heure', refill: false },
      likes: { rate: 0.95, name: 'Likes TikTok Organiques Réels', speed: '20K/jour', refill: true },
    },
    instagram: {
      followers: { rate: 2.4, name: 'Followers Instagram HQ Profils Actifs', speed: '3K-8K/jour', refill: true },
      views: { rate: 0.15, name: 'Vues Reels Instagram & Explorer Boost', speed: '50K/heure', refill: false },
      likes: { rate: 0.8, name: 'Likes Instagram Instantanés HQ', speed: '15K/jour', refill: true },
    },
    facebook: {
      followers: { rate: 3.2, name: 'Abonnés Page & Profil Facebook', speed: '2K-5K/jour', refill: true },
      views: { rate: 0.25, name: 'Vues Vidéo & Watch Facebook', speed: '20K/jour', refill: false },
      likes: { rate: 1.1, name: 'Likes & Réactions Publications Facebook', speed: '10K/jour', refill: true },
    },
    youtube: {
      followers: { rate: 12.5, name: 'Abonnés Chaîne YouTube Sans Perte', speed: '500-1K/jour', refill: true },
      views: { rate: 1.8, name: 'Vues YouTube Monétisables Haute Rétention', speed: '10K-30K/jour', refill: true },
      likes: { rate: 2.2, name: 'Likes YouTube Vidéo & Shorts', speed: '5K/jour', refill: true },
    },
    telegram: {
      followers: { rate: 1.9, name: 'Membres Canal & Groupe Telegram', speed: '10K-50K/jour', refill: true },
      views: { rate: 0.08, name: 'Vues Post Telegram Récentes', speed: '100K/heure', refill: false },
      likes: { rate: 0.6, name: 'Réactions Émojis Telegram', speed: '10K/jour', refill: false },
    },
    snapchat: {
      followers: { rate: 9.8, name: 'Abonnés Profil Public Snapchat HQ', speed: '1K-3K/jour', refill: true },
      views: { rate: 1.95, name: 'Vues Story Snapchat Complètes 24h', speed: '20K/heure', refill: false },
      likes: { rate: 3.2, name: 'Likes & Favoris Vidéos Spotlight', speed: '5K/jour', refill: true },
    },
    threads: {
      followers: { rate: 4.5, name: 'Abonnés Threads Meta Non-Drop', speed: '2K-5K/jour', refill: true },
      views: { rate: 0.9, name: 'Vues & Impressions Discussions Threads', speed: '20K/heure', refill: false },
      likes: { rate: 2.2, name: 'Likes & Cœurs Posts Threads', speed: '10K/jour', refill: true },
    },
    spotify: {
      followers: { rate: 3.2, name: 'Abonnés Profil Artiste Spotify', speed: '1K-5K/jour', refill: true },
      views: { rate: 1.75, name: 'Streams Spotify Premium Monétisables', speed: '10K-20K/jour', refill: true },
      likes: { rate: 2.1, name: 'Sauvegardes / Saves & Cœurs Titres', speed: '5K/jour', refill: true },
    },
  };

  const currentCalcConfig = priceRatesPer1kUSD[calcPlatform][calcServiceType];
  const calculatedCostUSD = (currentCalcConfig.rate * calcQuantity) / 1000;

  const platforms = [
    {
      id: 'tiktok',
      name: 'TikTok',
      color: 'from-rose-500 via-pink-600 to-slate-900',
      icon: '🎵',
      badge: 'Très Populaire 🔥',
      description: 'Abonnés éligibles monétisation (fonds créateur), vues Pour Toi & likes instantanés.',
      stat: '500K+ abonnés livrés / sem.',
    },
    {
      id: 'instagram',
      name: 'Instagram',
      color: 'from-amber-500 via-rose-500 to-purple-600',
      icon: '📸',
      badge: 'Haute Rétention',
      description: 'Followers réels ciblés, likes avec profils vérifiés, vues Reels pour propulser l’Explorer.',
      stat: '99.4% taux de rétention',
    },
    {
      id: 'facebook',
      name: 'Facebook',
      color: 'from-blue-600 to-indigo-700',
      icon: '👍',
      badge: 'Page & Profil Pro',
      description: 'Abonnés de page, followers profil professionnel, membres de groupe et vues Facebook Watch.',
      stat: 'Livraison 0-15 min',
    },
    {
      id: 'youtube',
      name: 'YouTube',
      color: 'from-red-600 to-rose-700',
      icon: '▶️',
      badge: 'Monétisation',
      description: 'Heures de visionnage (4000h), abonnés certifiés anti-drop et vues monétisables haute rétention.',
      stat: 'Garantie Refill 365j',
    },
    {
      id: 'telegram',
      name: 'Telegram',
      color: 'from-sky-500 to-blue-600',
      icon: '✈️',
      badge: 'Canal & Crypto',
      description: 'Membres réels pour vos canaux et groupes de trading, e-commerce, formation et divertissement.',
      stat: 'Jusqu’à 100K membres/j',
    },
    {
      id: 'whatsapp',
      name: 'WhatsApp & X',
      color: 'from-emerald-500 to-teal-700',
      icon: '💬',
      badge: 'Chaînes & Retweets',
      description: 'Membres pour Chaînes WhatsApp Officielles, retweets Twitter/X, abonnés et impressions certifiées.',
      stat: 'Activation immédiate',
    },
    {
      id: 'snapchat',
      name: 'Snapchat',
      color: 'from-yellow-400 via-amber-500 to-yellow-600',
      icon: '👻',
      badge: 'Spotlight & Score',
      description: 'Abonnés Profil Public, vues Story 24h complètes, boost SnapScore garanti et viralité Spotlight.',
      stat: 'Score Boost garanti',
    },
    {
      id: 'threads',
      name: 'Threads (Meta)',
      color: 'from-neutral-800 via-neutral-900 to-black',
      icon: '🧵',
      badge: 'Nouveau Meta 🚀',
      description: 'Abonnés réels, likes rapides, reposts et engagement élevé pour développer votre audience Threads.',
      stat: 'Sync Instagram 100%',
    },
    {
      id: 'spotify',
      name: 'Plateformes de Streaming',
      color: 'from-emerald-500 via-purple-600 to-indigo-800',
      icon: '🎧',
      badge: 'Spotify • Twitch • Kick',
      description: 'Streams Spotify monétisables, spectateurs live Twitch & Kick, écoutes certifiées SoundCloud & Audiomack.',
      stat: 'Monétisation & Royalties',
    },
  ];

  const testimonials = [
    {
      name: 'Brenda N.',
      initials: 'BN',
      avatarBg: 'from-rose-500 to-amber-500',
      role: 'Influenceuse & Créatrice de Mode (Douala / Yaoundé, Cameroun 🇨🇲)',
      comment:
        'Fierté nationale ! Thiboost NP est de loin le panneau le plus rapide que j’ai utilisé au Cameroun. Les recharges par Orange Money (#150#) et MTN MoMo (*126#) sont créditées en 2 secondes chrono !',
      rating: 5,
      platform: 'TikTok & Instagram',
    },
    {
      name: 'Alexandre B.',
      initials: 'AB',
      avatarBg: 'from-indigo-500 to-sky-500',
      role: 'Directeur Agence Digitale (Douala & Paris 🇨🇲)',
      comment:
        'Nous utilisons l’API Revendeur Thiboost NP pour automatiser les commandes de nos 40 clients. Stabilité à 100%, prix imbattables en FCFA et remise VIP de 15% très avantageuse.',
      rating: 5,
      platform: 'API Revendeur & VIP',
    },
    {
      name: 'Sarah K.',
      initials: 'SK',
      avatarBg: 'from-emerald-500 to-teal-600',
      role: 'Fondatrice E-commerce Mode & Beauté (Abidjan, Côte d’Ivoire 🇨🇮)',
      comment:
        'La crédibilité de ma page Instagram a explosé. Les commandes affluent naturellement depuis que nos vidéos ont dépassé les 100K vues. Le service client répond même à 23h sur WhatsApp !',
      rating: 5,
      platform: 'Instagram & Facebook',
    },
  ];

  const faqs = [
    {
      q: 'Est-ce une plateforme 100% camerounaise ?',
      a: 'Oui ! Thiboost NP est fièrement conçue, développée et opérée au Cameroun (Douala & Yaoundé). Nous offrons une intégration directe avec les passerelles de télécommunication locales (Orange Money Cameroun, MTN Mobile Money) tout en connectant nos utilisateurs à des serveurs haute vitesse dans le monde entier.',
    },
    {
      q: 'Est-ce sécurisé pour mes comptes sociaux ?',
      a: 'Absolument. Nous ne demandons JAMAIS vos mots de passe. Nos méthodes respectent scrupuleusement les flux algorithmiques des plateformes (TikTok, Instagram, Facebook, YouTube) avec une injection progressive et naturelle.',
    },
    {
      q: 'Quels sont les moyens de paiement acceptés au Cameroun et en Afrique ?',
      a: 'Vous pouvez recharger instantanément via Orange Money Cameroun (#150#), MTN Mobile Money (*126#), Wave, et Carte Bancaire Visa / Mastercard. Le crédit est ajouté automatiquement sur votre solde en FCFA (XAF/XOF) ou USD.',
    },
    {
      q: 'En combien de temps ma commande est-elle livrée ?',
      a: 'La quasi-totalité des services démarrent automatiquement entre 0 et 10 minutes après la validation. Vous pouvez suivre l’avancement en direct dans l’onglet "Mes Commandes".',
    },
    {
      q: 'Comment fonctionne la garantie de recharge (Refill) ?',
      a: 'Si vous constatez une légère baisse naturelle dans la période de garantie (30 à 365 jours selon le service), il vous suffit de cliquer sur le bouton "Refill" dans votre historique pour réapprovisionner gratuitement votre compte.',
    },
    {
      q: 'Comment débloquer la réduction VIP de -15% ?',
      a: 'Effectuez simplement 10 recharges au cours de 1 mois (30 jours glissants). Votre statut VIP s’activera automatiquement et appliquera une remise de 15% sur l’intégralité du catalogue !',
    },
  ];

  return (
    <div id="landing-page-root" className="space-y-8 sm:space-y-12 py-2">
      {/* LANDING DEDICATED HEADER */}
      <nav className="sticky top-2 z-40 w-full flex items-center justify-between gap-2 sm:gap-3 bg-white/90 dark:bg-slate-900/90 backdrop-blur-xl border border-slate-200/80 dark:border-slate-800 px-3 sm:px-6 py-2.5 sm:py-3 rounded-2xl shadow-sm transition-colors">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0 shrink-0">
          <BrandLogo size="lg" showSubtitle={false} className="min-w-0 shrink-0" />
          <span className="hidden md:inline-flex items-center gap-1.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-400 shrink-0 pl-2 border-l border-slate-200 dark:border-slate-800">
            <IconRefillShield className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            Service Actif
          </span>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
          {/* Currency selector */}
          {onCurrencyChange && (
            <div className="relative">
              <select
                value={currency}
                onChange={(e) => onCurrencyChange(e.target.value as Currency)}
                className="bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 font-bold text-[11px] sm:text-xs px-2 sm:px-3 py-2 rounded-xl cursor-pointer focus:outline-none focus:ring-2 focus:ring-indigo-500 max-w-[78px] sm:max-w-[120px] truncate min-h-[40px]"
                aria-label="Sélectionner la devise"
              >
                {Object.keys(CURRENCIES).map((cKey) => {
                  const cfg = CURRENCIES[cKey as Currency];
                  const flag = cfg.flag ? `${cfg.flag} ` : '🌍 ';
                  return (
                    <option key={cKey} value={cKey} className="bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100">
                      {flag}{cfg.code} — {cfg.label}
                    </option>
                  );
                })}
              </select>
            </div>
          )}

          {/* Language button */}
          {onOpenTranslationModal && (
            <button
              id="landing-lang-btn"
              type="button"
              onClick={onOpenTranslationModal}
              className="flex items-center gap-1.5 bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 px-2.5 sm:px-3 py-2 rounded-xl border border-indigo-200 dark:border-indigo-800/60 transition active:scale-95 cursor-pointer font-bold text-[11px] sm:text-xs min-h-[40px] whitespace-nowrap shrink-0"
              title="Changer de langue / Activer le traducteur"
              aria-label="Changer de langue"
            >
              <Globe className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
              <span className="uppercase tracking-wider">{(lang ? lang.slice(0, 2) : 'FR').toUpperCase()}</span>
            </button>
          )}

          {onToggleTheme && (
            <button
              type="button"
              onClick={onToggleTheme}
              className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 transition cursor-pointer min-h-[40px] min-w-[40px] flex items-center justify-center shrink-0"
              aria-label={isDark ? 'Passer en mode clair' : 'Passer en mode sombre'}
              title={isDark ? 'Mode Clair' : 'Mode Sombre'}
            >
              {isDark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
            </button>
          )}

          {currentUser ? (
            <div className="flex items-center gap-1.5 bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300 px-3 py-2 rounded-xl text-xs font-bold shrink-0 min-h-[40px]">
              <IconAccountUser className="w-4 h-4 shrink-0" />
              <span className="max-w-[75px] sm:max-w-[120px] truncate">{currentUser.displayName || currentUser.email}</span>
            </div>
          ) : (
            <button
              onClick={() => onOpenAuthModal('signin')}
              className="inline-flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs px-3.5 sm:px-4 py-2 rounded-xl shadow-xs transition cursor-pointer shrink-0 min-h-[40px] whitespace-nowrap"
            >
              <IconSignInDoor className="w-4 h-4 shrink-0" />
              <span>Connexion</span>
            </button>
          )}
        </div>
      </nav>

      {/* 1. HERO SECTION */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-950 border border-slate-800 text-white p-6 sm:p-10 lg:p-14 shadow-2xl">
        <div className="absolute -top-24 -right-24 w-96 h-96 bg-indigo-500/20 rounded-full blur-3xl pointer-events-none"></div>
        <div className="absolute -bottom-24 -left-24 w-96 h-96 bg-amber-500/15 rounded-full blur-3xl pointer-events-none"></div>

        <div className="relative z-10 max-w-4xl mx-auto text-center space-y-6">
          <div className="inline-flex items-center gap-2 text-xs font-bold text-amber-300 uppercase tracking-wider">
            <Sparkles className="w-4 h-4 text-amber-400 shrink-0" />
            <span>🇨🇲 SMM Panel #1 Cameroun & Afrique • Édition 2026</span>
          </div>

          <h1 className="text-3xl sm:text-5xl lg:text-6xl font-black tracking-tight leading-tight">
            Propulsez vos <span className="text-transparent bg-clip-text bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-500">Réseaux Sociaux</span> avec la tech camerounaise n°1
          </h1>

          <p className="text-sm sm:text-lg text-slate-300 max-w-2xl mx-auto leading-relaxed">
            Abonnés réels, millions de vues, likes et notoriété instantanée pour <strong className="text-white">TikTok, Instagram, Facebook, YouTube & Telegram</strong>. Paiement direct en FCFA par <span className="text-amber-300 font-semibold">Orange Money Cameroun, MTN MoMo, Wave et Carte Visa</span>.
          </p>

          {/* Hero Primary Focal Anchor + Clean Secondary Action */}
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
            <button
              id="hero-cta-order"
              onClick={() => onNavigateToOrder()}
              className="w-full sm:w-auto min-h-[52px] inline-flex items-center justify-center gap-2.5 bg-gradient-to-r from-indigo-500 via-indigo-600 to-indigo-700 hover:from-indigo-400 hover:to-indigo-600 text-white font-black text-sm sm:text-base px-8 py-3.5 rounded-2xl shadow-xl shadow-indigo-500/25 transition active:scale-95 cursor-pointer whitespace-nowrap"
            >
              <IconQuickOrder className="w-5 h-5 text-white shrink-0" />
              <span>Entrer sur la plateforme</span>
              <ArrowRight className="w-4 h-4 shrink-0" />
            </button>

            <button
              id="hero-cta-services"
              onClick={onNavigateToServices}
              className="w-full sm:w-auto min-h-[52px] inline-flex items-center justify-center gap-2 bg-white/10 hover:bg-white/15 border border-white/20 text-white font-bold text-sm px-6 py-3.5 rounded-2xl backdrop-blur-md transition cursor-pointer whitespace-nowrap"
            >
              <IconCatalogGrid className="w-4 h-4 text-white shrink-0" />
              <span>Voir le Catalogue</span>
            </button>
          </div>

          {/* Compact Utility Row */}
          <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 pt-1 text-xs text-slate-300">
            <button
              id="hero-cta-tour"
              onClick={onStartTour}
              className="inline-flex items-center gap-1.5 hover:text-white transition cursor-pointer min-h-[40px] px-2 font-semibold whitespace-nowrap"
            >
              <IconCompassGuide className="w-4 h-4 text-slate-200 shrink-0" />
              <span>Visite Guidée</span>
            </button>

            {onOpenApkModal && (
              <button
                id="hero-cta-apk"
                onClick={onOpenApkModal}
                className="inline-flex items-center gap-1.5 hover:text-emerald-300 text-emerald-200 transition cursor-pointer min-h-[40px] px-2 font-semibold whitespace-nowrap"
              >
                <IconMobileApp className="w-4 h-4 text-emerald-300 shrink-0" />
                <span>Installer l&apos;App (Android & iPhone)</span>
              </button>
            )}

            <button
              id="hero-cta-sync"
              onClick={() => {
                if (onOpenDeviceSync) onOpenDeviceSync();
                else window.dispatchEvent(new CustomEvent('thiboost_open_device_sync', { detail: { initialTab: currentUser ? 'share' : 'claim' } }));
              }}
              className="inline-flex items-center gap-1.5 hover:text-indigo-200 text-indigo-300 transition cursor-pointer min-h-[40px] px-2 font-semibold whitespace-nowrap"
            >
              <IconMobileApp className="w-4 h-4 text-indigo-300 shrink-0" />
              <span>Synchroniser Téléphone</span>
            </button>
          </div>

          {/* Trust metrics */}
          <div className="pt-6 border-t border-white/10 grid grid-cols-2 sm:grid-cols-4 gap-4 text-center">
            <div>
              <div className="text-lg sm:text-xl font-black text-white">API Directe</div>
              <div className="text-[11px] text-slate-400 font-medium">Infrastructure Thiboost</div>
            </div>
            <div>
              <div className="text-lg sm:text-xl font-black text-emerald-400 tabular-nums-data">0 - 5 min</div>
              <div className="text-[11px] text-slate-400 font-medium">Démarrage en Temps Réel</div>
            </div>
            <div>
              <div className="text-lg sm:text-xl font-black text-amber-400">Orange & MTN</div>
              <div className="text-[11px] text-slate-400 font-medium">Recharges Locales Sécurisées</div>
            </div>
            <div>
              <div className="text-lg sm:text-xl font-black text-indigo-400 tabular-nums-data">100% Réel</div>
              <div className="text-[11px] text-slate-400 font-medium">Suivi Direct des Commandes</div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. INTERACTIVE GROWTH SIMULATOR & CALCULATOR */}
      <section className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6 sm:p-10 shadow-sm space-y-8">
        <div className="text-center max-w-2xl mx-auto space-y-2">
          <div className="inline-flex items-center gap-2 text-indigo-600 dark:text-indigo-400 font-extrabold text-xs uppercase tracking-wider">
            <IconAnalyticsChart className="w-4 h-4" />
            Simulateur de Croissance Instantané
          </div>
          <h2 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-slate-100">
            Calculez le coût exact de votre prochain boost
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Sélectionnez votre plateforme, le type d'engagement et la quantité souhaitée pour voir immédiatement le prix dans votre devise.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          {/* Left Controls (7 cols) */}
          <div className="lg:col-span-7 space-y-5">
            {/* Step 1: Platform Selection */}
            <div className="space-y-2">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                1. Choisissez la plateforme :
              </label>
              <div className="grid grid-cols-4 sm:grid-cols-4 md:grid-cols-8 gap-2">
                {[
                  { id: 'tiktok', label: 'TikTok' },
                  { id: 'instagram', label: 'Instagram' },
                  { id: 'facebook', label: 'Facebook' },
                  { id: 'youtube', label: 'YouTube' },
                  { id: 'telegram', label: 'Telegram' },
                  { id: 'snapchat', label: 'Snapchat' },
                  { id: 'threads', label: 'Threads' },
                  { id: 'spotify', label: 'Spotify' },
                ].map((p) => (
                  <button
                    key={p.id}
                    onClick={() => setCalcPlatform(p.id as any)}
                    className={`p-3 rounded-2xl border text-center transition cursor-pointer flex flex-col items-center gap-1.5 group ${
                      calcPlatform === p.id
                        ? 'bg-indigo-50 dark:bg-indigo-950/80 border-indigo-500 text-indigo-700 dark:text-indigo-300 font-bold shadow-xs scale-102'
                        : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700/50'
                    }`}
                  >
                    <PlatformIcon platform={p.id} className="w-7 h-7 rounded-lg shadow-2xs transition group-hover:scale-105" />
                    <span className="text-xs font-bold truncate max-w-full">{p.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Step 2: Service Type */}
            <div className="space-y-2">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                2. Type de service :
              </label>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { id: 'followers', label: 'Abonnés / Followers' },
                  { id: 'views', label: 'Vues Vidéos' },
                  { id: 'likes', label: 'Likes / Réactions' },
                ].map((t) => (
                  <button
                    key={t.id}
                    onClick={() => setCalcServiceType(t.id as any)}
                    className={`py-2.5 px-3 rounded-xl border text-xs font-bold transition cursor-pointer text-center ${
                      calcServiceType === t.id
                        ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 border-slate-900 dark:border-slate-100 shadow-2xs'
                        : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Step 3: Quantity Slider */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs font-bold">
                <span className="text-slate-700 dark:text-slate-300 uppercase tracking-wider">3. Quantité :</span>
                <span className="text-indigo-600 dark:text-indigo-400 text-sm font-black tabular-nums-data">
                  {calcQuantity.toLocaleString()} {calcServiceType === 'followers' ? 'Abonnés' : calcServiceType === 'views' ? 'Vues' : 'Likes'}
                </span>
              </div>
              <input
                type="range"
                min={calcServiceType === 'views' ? 1000 : 100}
                max={calcServiceType === 'views' ? 100000 : 20000}
                step={calcServiceType === 'views' ? 1000 : 250}
                value={calcQuantity}
                onChange={(e) => setCalcQuantity(Number(e.target.value))}
                className="w-full h-2 bg-slate-200 dark:bg-slate-700 rounded-lg appearance-none cursor-pointer accent-indigo-600"
              />
              <div className="flex justify-between text-[10px] text-slate-400 font-semibold tabular-nums-data">
                <span>Min: {calcServiceType === 'views' ? '1,000' : '100'}</span>
                <span>Max: {calcServiceType === 'views' ? '100,000' : '20,000'}</span>
              </div>
            </div>
          </div>

          {/* Right Summary Card (5 cols) */}
          <div className="lg:col-span-5 bg-gradient-to-br from-indigo-900 to-slate-900 text-white rounded-3xl p-6 sm:p-7 shadow-xl border border-indigo-800/60 space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-indigo-700/50">
              <span className="text-xs font-bold text-indigo-300 uppercase tracking-wider">Estimation Instantanée</span>
              <span className="text-[10px] text-emerald-400 font-bold uppercase tracking-wider">
                Tarif en direct
              </span>
            </div>

            <div>
              <div className="text-xs text-indigo-200 font-medium">{currentCalcConfig.name}</div>
              <div className="text-3xl sm:text-4xl font-black text-white mt-1 tabular-nums-data">
                {formatCurrency(calculatedCostUSD, currency)}
              </div>
              <div className="text-[11px] text-indigo-300 mt-0.5 tabular-nums-data">
                Soit ~{(currentCalcConfig.rate).toFixed(2)}$ USD pour 1 000 unités
              </div>
            </div>

            <div className="space-y-2 pt-2 border-t border-indigo-800/60 text-xs">
              <div className="flex items-center justify-between text-indigo-200">
                <span className="flex items-center gap-1.5">
                  <IconQuickOrder className="w-4 h-4 text-white" />
                  Vitesse de livraison :
                </span>
                <strong className="text-white font-bold tabular-nums-data">{currentCalcConfig.speed}</strong>
              </div>
              <div className="flex items-center justify-between text-indigo-200">
                <span className="flex items-center gap-1.5">
                  <IconRefillShield className="w-4 h-4 text-emerald-300" />
                  Garantie Refill Anti-Perte :
                </span>
                <strong className="text-white font-bold">{currentCalcConfig.refill ? 'Inclus (30 jours)' : 'Non applicable'}</strong>
              </div>
              <div className="flex items-center justify-between text-indigo-200">
                <span className="flex items-center gap-1.5">
                  <IconLoyaltyCrown className="w-4 h-4 text-white" />
                  Tarif Club VIP (-15%) :
                </span>
                <strong className="text-amber-300 font-bold tabular-nums-data">{formatCurrency(calculatedCostUSD * 0.85, currency)}</strong>
              </div>
            </div>

            <button
              onClick={() => onNavigateToOrder()}
              className="w-full min-h-[48px] flex items-center justify-center gap-2 bg-gradient-to-r from-amber-400 via-yellow-400 to-amber-500 hover:from-amber-500 hover:to-yellow-500 text-slate-950 font-black text-sm py-3.5 rounded-2xl shadow-lg shadow-amber-500/20 active:scale-95 transition cursor-pointer"
            >
              <span>Commander Maintenant</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </section>


      {/* 3. PLATFORMS & COMPREHENSIVE PACKAGES */}
      <section className="space-y-6">
        <div className="text-center max-w-2xl mx-auto space-y-2">
          <div className="inline-flex items-center gap-2 text-indigo-600 dark:text-indigo-400 font-extrabold text-xs uppercase tracking-wider">
            <Globe className="w-4 h-4" />
            Couverture Multi-Plateformes Complète
          </div>
          <h2 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-slate-100">
            Tous vos réseaux sociaux préférés réunis en un seul endroit
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Des services testés et optimisés pour chaque algorithme pour garantir une croissance organique et pérenne.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {platforms.map((plat) => (
            <div
              key={plat.id}
              className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6 shadow-xs hover:shadow-md transition flex flex-col justify-between space-y-4 group"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <PlatformIcon platform={plat.id} className="w-10 h-10 rounded-xl shadow-xs shrink-0" />
                    <div>
                      <h3 className="text-lg font-black text-slate-900 dark:text-slate-100">{plat.name}</h3>
                      <span className="text-[10px] font-bold text-slate-400">{plat.stat}</span>
                    </div>
                  </div>
                  <span className="text-[10px] font-extrabold px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                    {plat.badge}
                  </span>
                </div>

                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  {plat.description}
                </p>
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
                <button
                  onClick={() => onNavigateToServices()}
                  className="text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:text-indigo-800 dark:hover:text-indigo-300 flex items-center gap-1 cursor-pointer"
                >
                  <span>Voir le catalogue {plat.name}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => onNavigateToOrder()}
                  className="px-3 py-1.5 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-bold hover:bg-slate-800 transition cursor-pointer"
                >
                  Booster
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 4. KEY ADVANTAGES & WHY THIBOOST NP */}
      <section className="bg-gradient-to-br from-indigo-50/70 via-white to-amber-50/50 dark:from-slate-900 dark:via-slate-900/90 dark:to-slate-950 rounded-3xl border border-indigo-100 dark:border-slate-800 p-6 sm:p-10 space-y-8">
        <div className="text-center max-w-2xl mx-auto space-y-2">
          <div className="inline-flex items-center gap-2 text-indigo-600 dark:text-indigo-400 font-extrabold text-xs uppercase tracking-wider">
            <IconLoyaltyCrown className="w-4 h-4" />
            La Référence Incontestée du SMM
          </div>
          <h2 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-slate-100">
            Pourquoi choisir Thiboost NP ?
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Découvrez nos avantages exclusifs pensés pour les créateurs, entreprises et agences en Afrique et dans le monde.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          <div className="bg-white dark:bg-slate-800/80 p-6 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-2xs space-y-3">
            <div className="w-11 h-11 rounded-xl bg-slate-950 text-white border border-amber-400/70 shadow-sm shadow-amber-500/20 flex items-center justify-center">
              <IconQuickOrder className="w-5 h-5" />
            </div>
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">Démarrage 0-10 Minutes</h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Serveurs ultra-rapides connectés en direct aux passerelles SMM mondiales pour un traitement instantané sans attente.
            </p>
          </div>

          <div className="bg-white dark:bg-slate-800/80 p-6 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-2xs space-y-3">
            <div className="flex items-center -space-x-1.5 min-h-[44px]">
              <PaymentIcon operator="Orange Money" className="w-10 h-10 rounded-xl shadow-xs ring-2 ring-white dark:ring-slate-900 shrink-0" />
              <PaymentIcon operator="MTN MoMo" className="w-10 h-10 rounded-xl shadow-xs ring-2 ring-white dark:ring-slate-900 shrink-0" />
              <PaymentIcon operator="Wave" className="w-10 h-10 rounded-xl shadow-xs ring-2 ring-white dark:ring-slate-900 shrink-0" />
            </div>
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">Orange Money & MTN MoMo & Wave</h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Payez directement dans votre monnaie locale (XOF, XAF, GNF) avec validation automatique par USSD sans frais cachés.
            </p>
          </div>

          <div className="bg-white dark:bg-slate-800/80 p-6 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-2xs space-y-3">
            <div className="w-11 h-11 rounded-xl bg-slate-950 text-white border border-amber-400/70 shadow-sm shadow-amber-500/20 flex items-center justify-center">
              <IconLoyaltyCrown className="w-5 h-5" />
            </div>
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">Club VIP & -15% de Remise</h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Effectuez 10 recharges en 1 mois pour débloquer automatiquement 15% de réduction sur l'ensemble du catalogue.
            </p>
          </div>

          <div className="bg-white dark:bg-slate-800/80 p-6 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-2xs space-y-3">
            <div className="w-11 h-11 rounded-xl bg-slate-950 text-white border border-amber-400/70 shadow-sm shadow-amber-500/20 flex items-center justify-center">
              <IconRefillShield className="w-5 h-5" />
            </div>
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">Garantie Refill Anti-Perte</h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Protection maximale jusqu’à 365 jours. Un simple clic sur le bouton Refill compense automatiquement toute variation.
            </p>
          </div>

          <div className="bg-white dark:bg-slate-800/80 p-6 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-2xs space-y-3">
            <div className="w-11 h-11 rounded-xl bg-slate-950 border border-amber-400/70 shadow-sm shadow-amber-500/20 overflow-hidden flex items-center justify-center">
              <MaleAIIcon className="w-full h-full" bare />
            </div>
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">Assistant IA de Viralité</h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Moteur Thiboost IA intégré pour générer des accroches captivantes, légendes à fort engagement et hashtags tendance.
            </p>
          </div>

          <div className="bg-white dark:bg-slate-800/80 p-6 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-2xs space-y-3">
            <div className="w-11 h-11 rounded-xl bg-slate-950 text-white border border-amber-400/70 shadow-sm shadow-amber-500/20 flex items-center justify-center">
              <IconSupportHeadset className="w-5 h-5" />
            </div>
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">Assistance 24/7 & WhatsApp</h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Une équipe d'experts dédiée répond à toutes vos questions en moins de 15 minutes via tickets et canal WhatsApp direct.
            </p>
          </div>
        </div>
      </section>

      {/* 5. STEP-BY-STEP GETTING STARTED GUIDE */}
      <section className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6 sm:p-10 shadow-xs space-y-8">
        <div className="text-center max-w-2xl mx-auto space-y-2">
          <div className="inline-flex items-center gap-2 text-indigo-600 dark:text-indigo-400 font-extrabold text-xs uppercase tracking-wider">
            <IconCatalogGrid className="w-4 h-4" />
            Simple & Rapide
          </div>
          <h2 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-slate-100">
            Démarrez en 3 étapes simples
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Aucune compétence technique nécessaire. Votre premier boost commence en moins de 2 minutes.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 relative">
          <div
            onClick={() => onOpenAuthModal('signup', 'new-order')}
            className="p-6 rounded-2xl bg-slate-50 dark:bg-slate-800/60 hover:bg-indigo-50/70 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-indigo-400 space-y-3 relative transition cursor-pointer group"
          >
            <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white font-black text-sm flex items-center justify-center shadow-md group-hover:scale-105 transition">
              1
            </div>
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">Créez votre compte</h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Inscription en 10 secondes avec votre numéro de téléphone mobile ou votre compte Google.
            </p>
            <div className="text-xs font-bold text-indigo-600 dark:text-indigo-400 flex items-center gap-1 pt-1">
              <span>S'inscrire maintenant</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </div>
          </div>

          <div
            onClick={() => onNavigateToDeposit()}
            className="p-6 rounded-2xl bg-slate-50 dark:bg-slate-800/60 hover:bg-indigo-50/70 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-indigo-400 space-y-3 relative transition cursor-pointer group"
          >
            <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white font-black text-sm flex items-center justify-center shadow-md group-hover:scale-105 transition">
              2
            </div>
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">Rechargez votre solde</h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Créditez votre portefeuille par Orange Money, MTN MoMo, Wave ou Carte Visa sans attente.
            </p>
            <div className="text-xs font-bold text-indigo-600 dark:text-indigo-400 flex items-center gap-1 pt-1">
              <span>Ouvrir l'onglet Recharger</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </div>
          </div>

          <div
            onClick={() => onNavigateToOrder()}
            className="p-6 rounded-2xl bg-slate-50 dark:bg-slate-800/60 hover:bg-emerald-50/70 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-emerald-400 space-y-3 relative transition cursor-pointer group"
          >
            <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white font-black text-sm flex items-center justify-center shadow-md group-hover:scale-105 transition">
              3
            </div>
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">Recevez vos résultats</h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Entrez le lien de votre profil ou publication et observez vos compteurs grimper en temps réel !
            </p>
            <div className="text-xs font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1 pt-1">
              <span>Ouvrir l'onglet Commander</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </div>
          </div>
        </div>

        <div className="text-center pt-2">
          <button
            onClick={() => onNavigateToDeposit()}
            className="inline-flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs sm:text-sm px-6 py-3 rounded-xl shadow-xs transition cursor-pointer"
          >
            <IconWalletGold className="w-4 h-4" />
            <span>Recharger mon Portefeuille ThiboostPay</span>
          </button>
        </div>
      </section>

      {/* 6. CONSEILS DE CROISSANCE & ENGAGEMENT QUOTIDIENS */}
      <section id="growth-tips-section" className="space-y-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 text-amber-600 dark:text-amber-400 font-extrabold text-xs uppercase tracking-wider bg-amber-500/10 border border-amber-500/20 px-3 py-1 rounded-full">
              <Lightbulb className="w-4 h-4 text-amber-500" />
              <span>Conseils de Croissance & Engagement Quotidiens</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-slate-100">
              Secrets & Bonnes Pratiques pour Dominer les Algorithmes
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              Combinez l'accélération de <strong>Thiboost NP</strong> avec des techniques d'engagement testées par nos créateurs et experts en visibilité.
            </p>
          </div>

          {/* Randomizer CTA */}
          <button
            onClick={() => setDailyTipIndex((prev) => (prev + 1) % growthTips.length)}
            className="self-start md:self-auto inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-bold text-xs border border-slate-300 dark:border-slate-700 transition cursor-pointer active:scale-95 shadow-2xs"
            title="Générer un autre conseil d'expert"
          >
            <Shuffle className="w-3.5 h-3.5 text-indigo-500" />
            <span>Changer de Pépite du Jour 🎲</span>
          </button>
        </div>

        {/* FEATURED DAILY TIP HERO CARD */}
        <div className="bg-gradient-to-br from-indigo-950 via-slate-900 to-slate-950 rounded-3xl border border-indigo-500/30 p-6 sm:p-8 text-white shadow-xl relative overflow-hidden">
          <div className="absolute -top-12 -right-12 w-64 h-64 bg-amber-500/10 rounded-full blur-3xl pointer-events-none"></div>

          <div className="relative z-10 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="text-2xl">{activeDailyTip.platformIcon}</span>
                <span className="px-3 py-1 rounded-full bg-amber-400 text-slate-950 font-black text-[11px] uppercase tracking-wider shadow-sm flex items-center gap-1.5">
                  <Sparkles className="w-3 h-3 text-slate-950" />
                  Conseil du Jour #{dailyTipIndex + 1}
                </span>
                <span className="text-xs font-bold text-slate-300 bg-white/10 px-2.5 py-1 rounded-lg border border-white/10">
                  {activeDailyTip.categoryLabel}
                </span>
              </div>

              <div className="flex items-center gap-2 text-xs font-semibold text-amber-300">
                <Target className="w-4 h-4 text-amber-400" />
                <span>Objectif : {activeDailyTip.targetMetric}</span>
              </div>
            </div>

            <div className="space-y-2">
              <h3 className="text-xl sm:text-2xl font-black text-white tracking-tight">
                {activeDailyTip.title}
              </h3>
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed max-w-3xl">
                {activeDailyTip.summary}
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
              <div className="bg-white/5 border border-white/10 rounded-2xl p-4 space-y-2 md:col-span-2">
                <div className="text-xs font-extrabold text-amber-400 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  <span>3 Actions Concrètes à Appliquer Dès Aujourd'hui :</span>
                </div>
                <ul className="space-y-2 text-xs text-slate-200">
                  {activeDailyTip.actionableSteps.map((step, sIdx) => (
                    <li key={sIdx} className="flex items-start gap-2">
                      <span className="w-5 h-5 rounded-full bg-indigo-500/30 text-indigo-300 font-bold flex items-center justify-center shrink-0 text-[10px] mt-0.5">
                        {sIdx + 1}
                      </span>
                      <span className="leading-snug">{step}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="bg-white/5 border border-white/10 rounded-2xl p-4 space-y-3 flex flex-col justify-between">
                <div className="space-y-2">
                  <div className="flex items-center gap-2 text-slate-400 text-xs font-semibold">
                    <Clock className="w-4 h-4 text-amber-400" />
                    <span>Meilleurs Horaires (Afrique) :</span>
                  </div>
                  <div className="text-xs font-black text-white bg-white/10 px-3 py-1.5 rounded-xl border border-white/10">
                    {activeDailyTip.bestTimeAfrica}
                  </div>
                </div>

                <button
                  onClick={() => onNavigateToOrder()}
                  className="w-full py-2.5 px-3 rounded-xl bg-gradient-to-r from-amber-400 to-yellow-500 hover:from-amber-500 hover:to-yellow-600 text-slate-950 font-black text-xs transition cursor-pointer flex items-center justify-center gap-1.5 shadow-md active:scale-95"
                >
                  <IconQuickOrder className="w-4 h-4 text-slate-950" />
                  <span>Booster avec Thiboost</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* CATEGORY FILTER TABS */}
        <div className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-none">
          {[
            { id: 'all', label: 'Tous les Réseaux', iconPlat: 'traffic' },
            { id: 'tiktok', label: 'TikTok & Reels', iconPlat: 'tiktok' },
            { id: 'instagram', label: 'Instagram', iconPlat: 'instagram' },
            { id: 'facebook', label: 'Facebook', iconPlat: 'facebook' },
            { id: 'whatsapp', label: 'WhatsApp & Chaînes', iconPlat: 'whatsapp' },
            { id: 'youtube', label: 'YouTube', iconPlat: 'youtube' },
          ].map((cat) => (
            <button
              key={cat.id}
              onClick={() => setSelectedTipCategory(cat.id as any)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition cursor-pointer border flex items-center gap-2 ${
                selectedTipCategory === cat.id
                  ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                  : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700'
              }`}
            >
              <PlatformIcon platform={cat.iconPlat} className="w-4 h-4 rounded-md shadow-2xs shrink-0" />
              <span>{cat.label}</span>
            </button>
          ))}
        </div>

        {/* GRID OF OTHER GROWTH CARDS */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredGrowthTips.map((tip) => (
            <div
              key={tip.id}
              className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-xs hover:border-indigo-400 dark:hover:border-indigo-600 transition flex flex-col justify-between space-y-4"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <PlatformIcon platform={tip.category === 'all' ? 'traffic' : tip.category} className="w-5 h-5 rounded-md shadow-2xs shrink-0" />
                    <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                      {tip.categoryLabel}
                    </span>
                  </div>
                  <span className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-md border ${tip.badgeColor}`}>
                    {tip.badge}
                  </span>
                </div>

                <h3 className="text-sm font-black text-slate-900 dark:text-slate-100 leading-snug">
                  {tip.title}
                </h3>

                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed line-clamp-3">
                  {tip.summary}
                </p>

                <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-100 dark:border-slate-700/60 space-y-1.5 text-[11px]">
                  <div className="text-slate-500 dark:text-slate-400 font-semibold flex items-center gap-1.5">
                    <Clock className="w-3 h-3 text-amber-500" />
                    <span>Créneau idéal :</span>
                    <strong className="text-slate-800 dark:text-slate-200">{tip.bestTimeAfrica}</strong>
                  </div>
                  <div className="text-slate-500 dark:text-slate-400 font-semibold flex items-center gap-1.5">
                    <Target className="w-3 h-3 text-indigo-500" />
                    <span>Cible :</span>
                    <strong className="text-slate-800 dark:text-slate-200">{tip.targetMetric}</strong>
                  </div>
                </div>
              </div>

              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                <span className="text-[10px] text-slate-400 font-medium truncate">
                  💡 {tip.recommendedService}
                </span>
                <button
                  onClick={() => onNavigateToOrder()}
                  className="px-3 py-1.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-600 hover:text-white font-bold text-xs transition cursor-pointer shrink-0 flex items-center gap-1"
                >
                  <span>Booster</span>
                  <ArrowRight className="w-3 h-3" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 7. VERIFIED TESTIMONIALS */}
      <section className="space-y-6">
        <div className="text-center max-w-2xl mx-auto space-y-2">
          <div className="inline-flex items-center gap-2 text-indigo-600 dark:text-indigo-400 font-extrabold text-xs uppercase tracking-wider">
            <Users className="w-4 h-4" />
            Avis Clients Vérifiés
          </div>
          <h2 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-slate-100">
            Ils nous font confiance au quotidien
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Découvrez les retours d’expérience de nos utilisateurs réguliers.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {testimonials.map((item, idx) => (
            <div
              key={idx}
              className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6 shadow-xs flex flex-col justify-between space-y-4"
            >
              <div className="space-y-3">
                <div className="flex items-center gap-1 text-amber-400">
                  {[...Array(item.rating)].map((_, i) => (
                    <Star key={i} className="w-4 h-4 fill-amber-400" />
                  ))}
                </div>
                <p className="text-xs text-slate-700 dark:text-slate-300 italic leading-relaxed">
                  "{item.comment}"
                </p>
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center gap-3">
                <div
                  className={`w-10 h-10 rounded-xl bg-gradient-to-br ${item.avatarBg} text-white font-black text-xs flex items-center justify-center shrink-0 shadow-xs`}
                  aria-label={item.name}
                >
                  {item.initials}
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-900 dark:text-slate-100">{item.name}</div>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400 line-clamp-1">{item.role}</div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 7. FREQUENTLY ASKED QUESTIONS (FAQ) */}
      <section className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6 sm:p-10 shadow-xs space-y-6">
        <div className="text-center max-w-2xl mx-auto space-y-2">
          <div className="inline-flex items-center gap-2 text-indigo-600 dark:text-indigo-400 font-extrabold text-xs uppercase tracking-wider">
            <HelpCircle className="w-4 h-4" />
            Questions Fréquentes
          </div>
          <h2 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-slate-100">
            Tout ce que vous devez savoir
          </h2>
        </div>

        <div className="max-w-3xl mx-auto space-y-3">
          {faqs.map((faq, idx) => {
            const isOpen = openFaqIndex === idx;
            return (
              <div
                key={idx}
                className="bg-slate-50 dark:bg-slate-800/60 rounded-2xl border border-slate-200 dark:border-slate-700 overflow-hidden transition"
              >
                <button
                  onClick={() => setOpenFaqIndex(isOpen ? null : idx)}
                  className="w-full p-4 text-left text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center justify-between hover:text-indigo-600 transition cursor-pointer"
                >
                  <span>{faq.q}</span>
                  {isOpen ? (
                    <ChevronUp className="w-4 h-4 text-indigo-600 shrink-0" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                  )}
                </button>
                {isOpen && (
                  <div className="p-4 pt-0 text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed border-t border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/40">
                    {faq.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* 8. FINAL CALL TO ACTION */}
      <section className="rounded-3xl bg-gradient-to-r from-indigo-900 via-purple-950 to-slate-900 border border-indigo-800 text-white p-8 sm:p-12 text-center space-y-6 shadow-2xl relative overflow-hidden">
        <div className="absolute top-0 right-0 w-80 h-80 bg-amber-500/10 rounded-full blur-3xl pointer-events-none"></div>

        <div className="relative z-10 max-w-2xl mx-auto space-y-4">
          <h2 className="text-2xl sm:text-4xl font-black tracking-tight">
            Prêt à faire exploser votre visibilité ?
          </h2>
          <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
            Rejoignez les créateurs et entrepreneurs qui propulsent leurs réseaux sociaux avec Thiboost NP en temps réel.
          </p>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2 flex-wrap">
            <button
              onClick={() => onNavigateToOrder()}
              className="w-full sm:w-auto px-8 py-4 rounded-2xl bg-gradient-to-r from-amber-400 via-yellow-400 to-amber-500 hover:from-amber-500 hover:to-yellow-600 text-slate-950 font-black text-sm sm:text-base shadow-xl active:scale-95 transition cursor-pointer flex items-center justify-center gap-2"
            >
              <IconQuickOrder className="w-5 h-5 text-slate-950" accentColor="#0F172A" />
              <span>Entrer sur la plateforme</span>
            </button>
            {!currentUser && (
              <button
                onClick={() => onOpenAuthModal('signin')}
                className="w-full sm:w-auto px-6 py-4 rounded-2xl bg-indigo-600 hover:bg-indigo-500 text-white font-black text-xs sm:text-sm shadow-lg active:scale-95 transition cursor-pointer flex items-center justify-center gap-2"
              >
                <IconSignInDoor className="w-4 h-4" />
                <span>Connexion</span>
              </button>
            )}
            <button
              onClick={onNavigateToServices}
              className="w-full sm:w-auto px-6 py-3.5 rounded-2xl bg-white/10 hover:bg-white/20 text-white font-bold text-xs sm:text-sm border border-white/20 transition cursor-pointer flex items-center justify-center gap-2"
            >
              <IconCatalogGrid className="w-4 h-4 text-white" />
              <span>Voir le Catalogue</span>
            </button>
            <button
              onClick={onStartTour}
              className="w-full sm:w-auto px-6 py-3.5 rounded-2xl bg-slate-800/80 hover:bg-slate-700 text-slate-200 font-bold text-xs sm:text-sm border border-slate-700 transition cursor-pointer flex items-center justify-center gap-2"
            >
              <IconCompassGuide className="w-4 h-4 text-slate-200" />
              <span>Visite Guidée</span>
            </button>
          </div>
        </div>
      </section>
    </div>
  );
};
