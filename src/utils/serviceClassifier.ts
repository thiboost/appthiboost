import { SMMService } from '../types';

export type ServiceActionType =
  | 'all'
  | 'views'
  | 'likes'
  | 'followers'
  | 'comments'
  | 'shares'
  | 'watchtime'
  | 'other';

export interface ActionTypeMeta {
  id: ServiceActionType;
  label: string;
  shortLabel: string;
  icon: string;
  badgeClass: string;
  activeClass: string;
}

export const ACTION_TYPES_CONFIG: Record<ServiceActionType, ActionTypeMeta> = {
  all: {
    id: 'all',
    label: 'Tous les types de boosts',
    shortLabel: 'Tous',
    icon: '🌟',
    badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800',
    activeClass: 'bg-indigo-600 text-white border-indigo-600 shadow-sm ring-2 ring-indigo-200 dark:ring-indigo-900',
  },
  views: {
    id: 'views',
    label: 'Vues / Views (Vidéos, Live, Stories)',
    shortLabel: 'Vues',
    icon: '👁️',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800',
    activeClass: 'bg-emerald-600 text-white border-emerald-600 shadow-sm ring-2 ring-emerald-200 dark:ring-emerald-900',
  },
  likes: {
    id: 'likes',
    label: 'Likes & Réactions (J\'aime, Coeurs)',
    shortLabel: 'Likes',
    icon: '❤️',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800',
    activeClass: 'bg-rose-600 text-white border-rose-600 shadow-sm ring-2 ring-rose-200 dark:ring-rose-900',
  },
  followers: {
    id: 'followers',
    label: 'Followers & Abonnés (Pages, Profils, Membres)',
    shortLabel: 'Followers / Abonnés',
    icon: '👥',
    badgeClass: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800',
    activeClass: 'bg-blue-600 text-white border-blue-600 shadow-sm ring-2 ring-blue-200 dark:ring-blue-900',
  },
  comments: {
    id: 'comments',
    label: 'Commentaires (Custom, Emoji, Random)',
    shortLabel: 'Commentaires',
    icon: '💬',
    badgeClass: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800',
    activeClass: 'bg-amber-600 text-white border-amber-600 shadow-sm ring-2 ring-amber-200 dark:ring-amber-900',
  },
  shares: {
    id: 'shares',
    label: 'Partages & Reposts (Shares, Retweets, Saves)',
    shortLabel: 'Partages / Reposts',
    icon: '🔄',
    badgeClass: 'bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/60 dark:text-purple-300 dark:border-purple-800',
    activeClass: 'bg-purple-600 text-white border-purple-600 shadow-sm ring-2 ring-purple-200 dark:ring-purple-900',
  },
  watchtime: {
    id: 'watchtime',
    label: 'Heures de visionnage & Monétisation',
    shortLabel: 'Heures / Watch Time',
    icon: '⏱️',
    badgeClass: 'bg-cyan-50 text-cyan-700 border-cyan-200 dark:bg-cyan-950/60 dark:text-cyan-300 dark:border-cyan-800',
    activeClass: 'bg-cyan-600 text-white border-cyan-600 shadow-sm ring-2 ring-cyan-200 dark:ring-cyan-900',
  },
  other: {
    id: 'other',
    label: 'Autres services (Votes, Visites, Clics...)',
    shortLabel: 'Autres',
    icon: '✨',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
    activeClass: 'bg-slate-800 text-white border-slate-800 dark:bg-slate-700 shadow-sm ring-2 ring-slate-300 dark:ring-slate-600',
  },
};

/**
 * Classifies a given SMM service into its primary interaction category
 */
export function getServiceActionType(service: SMMService): ServiceActionType {
  const text = `${service.name} ${service.category} ${service.description || ''}`.toLowerCase();

  // 1. Comments & Reviews
  if (/\b(comment|comments|commentaires|commentaire|avis|reviews|review)\b/i.test(text)) {
    return 'comments';
  }

  // 2. Shares, Reposts, Retweets, Saves
  if (/\b(shares?|partages?|retweets?|reposts?|saves?|enregistrements?)\b/i.test(text)) {
    return 'shares';
  }

  // 3. Watch Time / Monétisation
  if (/watch\s*time|watchtime|mon[ée]tisation|heures\s+de\s+visionnage|4000\s*hours/i.test(text)) {
    return 'watchtime';
  }

  // 4. Followers, Abonnés, Membres, Subscribers, Fans
  if (/\b(followers?|abonn[ée]s?|subscribers?|membres?|members?|fans?|rejoindre)\b/i.test(text)) {
    return 'followers';
  }

  // 5. Likes, Mentions J'aime, Réactions, Coeurs
  if (/\b(likes?|j[' ]aime|r[ée]actions?|coeurs?|hearts?|favorites?|upvotes?)\b/i.test(text)) {
    return 'likes';
  }

  // 6. Views, Vues, Spectateurs, Plays, Écoutes, Stream
  if (/\b(views?|vues?|spectateurs?|plays?|[ée]coutes?|streams?|listeners?)\b/i.test(text)) {
    return 'views';
  }

  return 'other';
}

/**
 * Counts available services per action type within a given subset of services
 */
export function countServicesByActionType(services: SMMService[]): Record<ServiceActionType, number> {
  const counts: Record<ServiceActionType, number> = {
    all: services.length,
    views: 0,
    likes: 0,
    followers: 0,
    comments: 0,
    shares: 0,
    watchtime: 0,
    other: 0,
  };

  for (const s of services) {
    const type = getServiceActionType(s);
    counts[type] = (counts[type] || 0) + 1;
  }

  return counts;
}
