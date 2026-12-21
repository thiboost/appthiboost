import React, { useState, useMemo, useRef, useEffect } from 'react';
import {
  Search,
  Zap,
  Shield,
  Clock,
  Gauge,
  Sparkles,
  ChevronRight,
  ChevronLeft,
  Filter,
  Check,
  Flame,
  ArrowUpDown,
  Tag,
  Star,
  Award,
  X,
  Layers,
  ChevronDown,
} from 'lucide-react';
import { SMMService, Platform, Currency } from '../types';
import { PLATFORMS_META } from '../data/servicesData';
import { formatCurrency } from '../lib/formatters';
import { VIPDiscountStatus } from '../lib/loyaltyDiscount';
import { VIPDiscountTracker } from './VIPDiscountTracker';
import { ServicesSkeletonLoader } from './ServicesSkeletonLoader';
import { PlatformIcon } from './PlatformIcon';

interface ServicesCatalogTabProps {
  services: SMMService[];
  currency: Currency;
  onSelectServiceToOrder: (serviceId: number) => void;
  vipStatus?: VIPDiscountStatus;
  onOpenDeposit?: () => void;
  isLoading?: boolean;
  isAdmin?: boolean;
}

export const ServicesCatalogTab: React.FC<ServicesCatalogTabProps> = ({
  services,
  currency,
  onSelectServiceToOrder,
  vipStatus = {
    completedRecharges1Month: 0,
    completedRecharges2Months: 0,
    isEligibleForDiscount: false,
    discountPercent: 0,
    discountMultiplier: 1.0,
    rechargesNeeded: 10,
    progressPercent: 0,
    targetRecharges: 10,
  },
  onOpenDeposit,
  isLoading = false,
  isAdmin = false,
}) => {
  const [selectedPlatform, setSelectedPlatform] = useState<Platform | 'all'>('all');
  const [selectedBadge, setSelectedBadge] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState(() => {
    try {
      return new URLSearchParams(window.location.search).get('q') || '';
    } catch {
      return '';
    }
  });
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(30);
  const [sortBy, setSortBy] = useState<'id' | 'price-asc' | 'price-desc' | 'speed'>('id');

  const searchContainerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const isVIP = vipStatus.isEligibleForDiscount;

  // Click outside listener for predictive search dropdown
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (searchContainerRef.current && !searchContainerRef.current.contains(event.target as Node)) {
        setIsSearchFocused(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Keyboard shortcut listener (Ctrl+K / Cmd+K or /) to focus predictive search
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
        setIsSearchFocused(true);
      } else if (e.key === 'Escape') {
        setIsSearchFocused(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Predictive search calculations
  const predictiveSuggestions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return null;

    // Platform matches (e.g. user typed "tik", "you", "face", "insta", "tele")
    const platformMatches = (Object.keys(PLATFORMS_META) as Platform[]).filter((plt) => {
      const meta = PLATFORMS_META[plt];
      return meta.name.toLowerCase().includes(q) || plt.toLowerCase().includes(q);
    });

    // Top keyword chips dynamically extracted from services matching query
    const sampleKeywords = [
      'Abonnés',
      'Followers',
      'Vues',
      'Views',
      'Likes',
      'Shares',
      'Commentaires',
      'Retweet',
      'Members',
      'Cameroun',
      'Afrique',
      'Non Drop',
      'Zero Drop',
      'Monétisation',
      'Live Stream',
    ];

    const matchedKeywords = sampleKeywords.filter((kw) => kw.toLowerCase().includes(q));

    // Top 6 service instant preview results matching query (and platform if selected)
    const instantServices = services
      .filter((s) => {
        const matchPlatform = selectedPlatform === 'all' || s.platform === selectedPlatform;
        const matchBadge = selectedBadge === 'all' || s.qualityBadge === selectedBadge;
        const matchSearch =
          s.name.toLowerCase().includes(q) ||
          s.category.toLowerCase().includes(q) ||
          s.id.toString().includes(q) ||
          (s.description && s.description.toLowerCase().includes(q));
        return matchPlatform && matchBadge && matchSearch;
      })
      .slice(0, 6);

    // Total count across all services matching the query
    const totalMatchingCount = services.filter((s) => {
      const matchSearch =
        s.name.toLowerCase().includes(q) ||
        s.category.toLowerCase().includes(q) ||
        s.id.toString().includes(q) ||
        (s.description && s.description.toLowerCase().includes(q));
      return matchSearch;
    }).length;

    return {
      platformMatches,
      matchedKeywords,
      instantServices,
      totalMatchingCount,
    };
  }, [searchQuery, services, selectedPlatform, selectedBadge]);

  const filtered = useMemo(() => {
    let result = services.filter((s) => {
      const matchPlatform = selectedPlatform === 'all' || s.platform === selectedPlatform;
      const matchBadge = selectedBadge === 'all' || s.qualityBadge === selectedBadge;
      const matchSearch =
        s.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        s.category.toLowerCase().includes(searchQuery.toLowerCase()) ||
        s.id.toString().includes(searchQuery) ||
        (s.description && s.description.toLowerCase().includes(searchQuery.toLowerCase()));
      return matchPlatform && matchBadge && matchSearch;
    });

    if (sortBy === 'price-asc') {
      result.sort((a, b) => {
        const rateA = isVIP ? a.ratePer1kUSD * 0.85 : a.ratePer1kUSD;
        const rateB = isVIP ? b.ratePer1kUSD * 0.85 : b.ratePer1kUSD;
        return rateA - rateB;
      });
    } else if (sortBy === 'price-desc') {
      result.sort((a, b) => {
        const rateA = isVIP ? a.ratePer1kUSD * 0.85 : a.ratePer1kUSD;
        const rateB = isVIP ? b.ratePer1kUSD * 0.85 : b.ratePer1kUSD;
        return rateB - rateA;
      });
    } else if (sortBy === 'id') {
      result.sort((a, b) => a.id - b.id);
    }

    return result;
  }, [services, selectedPlatform, selectedBadge, searchQuery, sortBy, isVIP]);

  // Available platforms with active service counts
  const availablePlatforms = useMemo(() => {
    return (Object.keys(PLATFORMS_META) as Platform[])
      .map((plt) => ({
        platform: plt,
        meta: PLATFORMS_META[plt],
        count: services.filter((s) => s.platform === plt).length,
      }))
      .filter((p) => p.count > 0);
  }, [services]);

  // Reset to page 1 on filter changes
  React.useEffect(() => {
    setCurrentPage(1);
  }, [selectedPlatform, selectedBadge, searchQuery, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const paginatedServices = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filtered.slice(start, start + pageSize);
  }, [filtered, currentPage, pageSize]);

  const goToPage = (page: number) => {
    const target = Math.min(totalPages, Math.max(1, page));
    setCurrentPage(target);
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    if (document.documentElement) document.documentElement.scrollTop = 0;
    if (document.body) document.body.scrollTop = 0;
    const mainEl = document.querySelector('main');
    if (mainEl) mainEl.scrollTop = 0;
  };

  return (
    <div id="services-catalog-container" className="space-y-4 sm:space-y-6">
      {/* VIP Loyalty Tracker Banner */}
      <VIPDiscountTracker
        vipStatus={vipStatus}
        onOpenDeposit={onOpenDeposit}
        currency={currency}
      />

      {/* Header Banner */}
      <div className="bg-white dark:bg-slate-900 p-4 sm:p-5 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-2xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 sm:gap-4">
        <div>
          <h1 className="text-lg sm:text-xl font-black text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-indigo-600 dark:text-indigo-400 shrink-0" />
            <span>Catalogue Officiel des Services SMM</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            {isAdmin
              ? `${services.length} services automatisés pour TikTok, Instagram, Facebook, YouTube, Telegram, X / Twitter et Traffic Web.`
              : 'Services automatisés pour TikTok, Instagram, Facebook, YouTube, Telegram, X / Twitter et Traffic Web.'}
          </p>
        </div>

        <div className="flex items-center gap-3 w-full sm:w-auto justify-between sm:justify-end flex-wrap tabular-nums-data">
          {isVIP ? (
            <span className="text-xs font-bold text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5 whitespace-nowrap">
              <Zap className="w-3.5 h-3.5 text-emerald-500 fill-emerald-500" />
              <span>VIP -15% Actif</span>
            </span>
          ) : (
            <span className="text-xs font-semibold text-amber-700 dark:text-amber-300 flex items-center gap-1.5 whitespace-nowrap">
              <Award className="w-3.5 h-3.5 text-amber-500" />
              <span>-15% VIP dès 10 recharges/mois</span>
            </span>
          )}

          {isAdmin && (
            <>
              <span className="text-slate-300 dark:text-slate-700 hidden sm:inline">•</span>
              <span className="text-xs font-bold text-indigo-600 dark:text-indigo-400 whitespace-nowrap">
                {filtered.length} services
              </span>
            </>
          )}

          <div className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 min-h-[40px]">
            <ArrowUpDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as any)}
              className="bg-transparent font-semibold focus:outline-none cursor-pointer text-xs dark:text-slate-200"
              aria-label="Trier par"
            >
              <option value="id" className="dark:bg-slate-900">Tri: ID Service</option>
              <option value="price-asc" className="dark:bg-slate-900">Prix: Moins cher</option>
              <option value="price-desc" className="dark:bg-slate-900">Prix: Plus élevé</option>
            </select>
          </div>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="space-y-3">
        {/* Quick Access Platform Pills Row */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar -mx-1 px-1">
          <button
            onClick={() => setSelectedPlatform('all')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition border cursor-pointer shrink-0 ${
              selectedPlatform === 'all'
                ? 'bg-indigo-600 text-white border-indigo-600 shadow-2xs'
                : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            {isAdmin ? `Tous (${services.length})` : 'Tous'}
          </button>

          {availablePlatforms.map(({ platform, meta, count }) => {
            const isSel = selectedPlatform === platform;
            return (
              <button
                key={platform}
                onClick={() => setSelectedPlatform(platform)}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition border cursor-pointer shrink-0 ${
                  isSel
                    ? 'bg-indigo-50/90 dark:bg-indigo-950/80 text-slate-900 dark:text-slate-100 border-indigo-400 dark:border-indigo-600 ring-2 ring-indigo-100 dark:ring-indigo-900/40 shadow-2xs'
                    : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                <PlatformIcon platform={platform} className="w-5 h-5 rounded-md shadow-2xs shrink-0" />
                <span>
                  {meta.name} ({count})
                </span>
              </button>
            );
          })}
        </div>

        {/* Quality badges and Search Bar */}
        <div className="flex flex-col sm:flex-row gap-2.5 sm:gap-3 items-stretch sm:items-center justify-between">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar -mx-1 px-1">
            {['all', 'Zero Drop', 'Non-Drop', 'Real / HQ', 'Fast', 'Targeted'].map((b) => (
              <button
                key={b}
                onClick={() => setSelectedBadge(b)}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold whitespace-nowrap transition cursor-pointer border shrink-0 ${
                  selectedBadge === b
                    ? 'bg-indigo-50 dark:bg-indigo-950/80 text-indigo-700 dark:text-indigo-300 border-indigo-300 dark:border-indigo-700 font-bold shadow-2xs'
                    : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                {b === 'all' ? 'Toutes Qualités' : b}
              </button>
            ))}
          </div>

          {/* Predictive Search Bar with Platform and Keyword Filtering */}
          <div ref={searchContainerRef} className="relative w-full sm:w-96">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onFocus={() => setIsSearchFocused(true)}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setIsSearchFocused(true);
                }}
                placeholder="Rechercher service, plateforme (ex: tiktok, abonnés)..."
                className={`w-full bg-white dark:bg-slate-900 border text-slate-900 dark:text-slate-100 text-xs rounded-xl pl-9 pr-16 py-2.5 transition shadow-2xs focus:outline-none ${
                  isSearchFocused && searchQuery
                    ? 'border-indigo-500 ring-2 ring-indigo-500/20 dark:border-indigo-500'
                    : 'border-slate-300 dark:border-slate-700 hover:border-slate-400 dark:hover:border-slate-600 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20'
                }`}
                aria-label="Rechercher des services"
              />

              <div className="absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center gap-1">
                {searchQuery ? (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      searchInputRef.current?.focus();
                    }}
                    className="p-1 rounded-md text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                    title="Effacer la recherche"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                ) : (
                  <kbd className="hidden sm:inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[10px] font-mono text-slate-400 dark:text-slate-500 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded shadow-2xs">
                    ⌘K
                  </kbd>
                )}
              </div>
            </div>

            {/* Predictive Dropdown Results Overlay */}
            {isSearchFocused && searchQuery.trim() && (
              <div className="absolute left-0 right-0 top-full mt-2 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xl z-50 overflow-hidden divide-y divide-slate-100 dark:divide-slate-800 animate-in fade-in zoom-in-95 duration-150">
                {/* Header with real-time matching stats */}
                <div className="px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800/60 flex items-center justify-between text-[11px]">
                  <span className="font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-indigo-500" />
                    <span>Suggestions prédictives en direct</span>
                  </span>
                  <span className="text-slate-500 dark:text-slate-400 font-semibold">
                    {filtered.length} service{filtered.length > 1 ? 's' : ''} trouvé{filtered.length > 1 ? 's' : ''}
                  </span>
                </div>

                {/* 1. Filter by Matched Platforms Shortcut */}
                {predictiveSuggestions && predictiveSuggestions.platformMatches.length > 0 && (
                  <div className="p-3 bg-indigo-50/40 dark:bg-indigo-950/20">
                    <div className="text-[10px] font-bold text-indigo-950 dark:text-indigo-200 uppercase tracking-wider mb-2 flex items-center gap-1">
                      <Layers className="w-3 h-3 text-indigo-500" />
                      <span>Filtrer par Plateforme</span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {predictiveSuggestions.platformMatches.map((plt) => {
                        const meta = PLATFORMS_META[plt];
                        const count = services.filter((s) => s.platform === plt).length;
                        return (
                          <button
                            key={plt}
                            type="button"
                            onClick={() => {
                              setSelectedPlatform(plt);
                              setIsSearchFocused(false);
                            }}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 border border-indigo-200 dark:border-indigo-900/60 hover:bg-indigo-600 hover:text-white dark:hover:bg-indigo-600 transition shadow-2xs cursor-pointer"
                          >
                            <PlatformIcon platform={plt} className="w-4 h-4 rounded-xs shadow-2xs shrink-0" />
                            <span>{meta.name}</span>
                            <span className="text-[10px] text-slate-400 dark:text-slate-500 font-normal">
                              ({count})
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* 2. Quick Keywords Suggestions */}
                {predictiveSuggestions && predictiveSuggestions.matchedKeywords.length > 0 && (
                  <div className="p-3">
                    <div className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider mb-2 flex items-center gap-1">
                      <Tag className="w-3 h-3 text-slate-400" />
                      <span>Mots-clés suggérés</span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {predictiveSuggestions.matchedKeywords.map((kw) => (
                        <button
                          key={kw}
                          type="button"
                          onClick={() => {
                            setSearchQuery(kw);
                            setIsSearchFocused(false);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium bg-slate-100 dark:bg-slate-800 hover:bg-indigo-50 hover:text-indigo-600 dark:hover:bg-indigo-950/60 dark:hover:text-indigo-300 text-slate-700 dark:text-slate-300 border border-slate-200/80 dark:border-slate-700 transition cursor-pointer"
                        >
                          <span>{kw}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* 3. Instant Top Services Matches */}
                <div className="max-h-72 overflow-y-auto p-1.5 divide-y divide-slate-100 dark:divide-slate-800/60">
                  {predictiveSuggestions && predictiveSuggestions.instantServices.length > 0 ? (
                    predictiveSuggestions.instantServices.map((service) => {
                      const meta = PLATFORMS_META[service.platform] || PLATFORMS_META.other;
                      const baseRate = service.ratePer1kUSD;
                      const vipRate = Number((baseRate * 0.85).toFixed(4));
                      const activeRate = isVIP ? vipRate : baseRate;

                      return (
                        <div
                          key={service.id}
                          onClick={() => {
                            onSelectServiceToOrder(service.id);
                            setIsSearchFocused(false);
                          }}
                          className="p-2.5 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800/80 transition flex items-center justify-between gap-3 cursor-pointer group"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 mb-1">
                              <span className={`text-[10px] font-bold px-1.5 py-0.2 rounded border ${meta.badgeBg}`}>
                                {meta.name}
                              </span>
                              <span className="font-mono text-[11px] font-bold text-slate-400">
                                #{service.id}
                              </span>
                              {service.qualityBadge && (
                                <span className="text-[10px] font-semibold px-1.5 py-0.2 rounded bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                                  {service.qualityBadge}
                                </span>
                              )}
                            </div>
                            <div className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate group-hover:text-indigo-600 dark:group-hover:text-indigo-400">
                              {service.name}
                            </div>
                            <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                              {service.category} • {service.min} - {service.max >= 1000000 ? `${service.max / 1000000}M` : `${service.max / 1000}k`}
                            </div>
                          </div>

                          <div className="text-right shrink-0">
                            <div className="text-xs font-black text-slate-900 dark:text-slate-100 group-hover:text-indigo-600 dark:group-hover:text-indigo-400">
                              {formatCurrency(activeRate, currency)}
                            </div>
                            <div className="text-[9px] text-slate-400">
                              pour 1 000
                            </div>
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-indigo-600 dark:text-indigo-400 mt-1 opacity-0 group-hover:opacity-100 transition">
                              <span>Commander</span>
                              <ChevronRight className="w-3 h-3" />
                            </span>
                          </div>
                        </div>
                      );
                    })
                  ) : (
                    <div className="p-4 text-center text-xs text-slate-500 dark:text-slate-400">
                      Aucun service ne correspond directement à « {searchQuery} »
                    </div>
                  )}
                </div>

                {/* Footer with quick action to view all filtered */}
                <div className="p-2.5 bg-slate-50 dark:bg-slate-800/60 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                  <span>Appuyez sur Entrée ou cliquez pour explorer</span>
                  <button
                    type="button"
                    onClick={() => setIsSearchFocused(false)}
                    className="font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                  >
                    Voir les {filtered.length} résultats
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* SKELETON LOADER STATE */}
      {isLoading ? (
        <ServicesSkeletonLoader count={pageSize >= 30 ? 10 : 6} />
      ) : paginatedServices.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-8 sm:p-12 text-center shadow-xs">
          <div className="w-12 h-12 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 mx-auto flex items-center justify-center mb-3">
            <Search className="w-6 h-6" />
          </div>
          <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
            Aucun service ne correspond à vos filtres
          </h3>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto mt-1">
            Essayez de réinitialiser vos critères de recherche, de changer de réseau social ou de sélectionner « Toutes Qualités ».
          </p>
          <button
            onClick={() => {
              setSelectedPlatform('all');
              setSelectedBadge('all');
              setSearchQuery('');
            }}
            className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition shadow-xs cursor-pointer"
          >
            Réinitialiser les filtres
          </button>
        </div>
      ) : (
        <>
          {/* MOBILE & TABLET PORTRAIT VIEW (< lg): Responsive 1-col (phone) & 2-col (tablet) Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 lg:hidden">
            {paginatedServices.map((service) => {
              const meta = PLATFORMS_META[service.platform] || PLATFORMS_META.other;
              const baseRate = service.ratePer1kUSD;
              const vipRate = Number((baseRate * 0.85).toFixed(4));
              const activeRate = isVIP ? vipRate : baseRate;
              const isOther = service.platform === 'other' || (service.min === 1 && service.max === 1);

              return (
                <div
                  key={service.id}
                  className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded border inline-flex items-center gap-1.5 ${meta.badgeBg}`}>
                        <PlatformIcon platform={service.platform} className="w-3 h-3 shrink-0" />
                        <span>{meta.name}</span>
                      </span>
                      <span className="font-mono text-xs font-bold text-slate-500 dark:text-slate-400">
                        #{service.id}
                      </span>
                      {service.qualityBadge && (
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                          {service.qualityBadge}
                        </span>
                      )}
                    </div>

                    <div className="text-right tabular-nums-data">
                      {isVIP ? (
                        <div>
                          <div className="flex items-center justify-end gap-1.5">
                            <span className="text-[11px] text-slate-400 line-through">
                              {formatCurrency(baseRate, currency)}
                            </span>
                            <span className="text-sm font-black text-emerald-600 dark:text-emerald-400">
                              {formatCurrency(vipRate, currency)}
                            </span>
                          </div>
                          <div className="text-[9px] text-emerald-700 dark:text-emerald-300 font-bold">
                            VIP -15% • {isOther ? 'par unité' : 'pour 1 000'}
                          </div>
                        </div>
                      ) : (
                        <div>
                          <div className="text-sm font-black text-slate-900 dark:text-slate-100">
                            {formatCurrency(baseRate, currency)}
                          </div>
                          <div className="text-[9px] text-slate-400">
                            {isOther ? 'par unité' : 'pour 1k'} <span className="text-amber-600 dark:text-amber-400 font-semibold">(VIP: {formatCurrency(vipRate, currency)})</span>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  <div>
                    <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100 leading-snug">
                      {service.name}
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2 mt-1">
                      {service.description}
                    </p>
                  </div>

                  <div className="grid grid-cols-3 gap-1.5 bg-slate-50 dark:bg-slate-800/70 p-2.5 rounded-xl border border-slate-100 dark:border-slate-700 text-[11px] tabular-nums-data">
                    <div>
                      <div className="text-[10px] text-slate-400">Min / Max</div>
                      <div className="font-semibold text-slate-700 dark:text-slate-200 truncate">
                        {service.min >= 1000 ? `${service.min / 1000}k` : service.min} - {service.max >= 1000000 ? `${service.max / 1000000}M` : `${service.max / 1000}k`}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-400">Vitesse</div>
                      <div className="font-semibold text-slate-700 dark:text-slate-200 truncate">{service.speed || 'Automatisé'}</div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-400">Garantie</div>
                      <div className="font-semibold text-emerald-600 dark:text-emerald-400 truncate">{service.refillDays > 0 ? `${service.refillDays}j Refill` : 'Sans Refill'}</div>
                    </div>
                  </div>

                  <button
                    onClick={() => onSelectServiceToOrder(service.id)}
                    className="w-full min-h-[44px] bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white font-bold text-xs py-2.5 px-4 rounded-xl flex items-center justify-center gap-1.5 shadow-xs transition active:scale-[0.98] cursor-pointer tabular-nums-data"
                  >
                    <Zap className="w-3.5 h-3.5 shrink-0" />
                    <span>Commander à {formatCurrency(activeRate, currency)} {isOther ? '/ unité' : '/ 1k'}</span>
                  </button>
                </div>
              );
            })}
          </div>

          {/* Mobile & Tablet Pagination Bar (< lg) */}
          <div className="flex lg:hidden items-center justify-between gap-2 bg-white dark:bg-slate-900 px-3.5 py-3 rounded-2xl border border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300 shadow-2xs tabular-nums-data">
            <span className="font-semibold text-slate-700 dark:text-slate-200">
              {isAdmin ? `Page ${currentPage} / ${totalPages} (${filtered.length})` : `Page ${currentPage} / ${totalPages}`}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                disabled={currentPage === 1}
                onClick={() => goToPage(currentPage - 1)}
                className="min-h-[40px] px-3.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold disabled:opacity-40 cursor-pointer"
              >
                Préc.
              </button>
              <button
                disabled={currentPage === totalPages}
                onClick={() => goToPage(currentPage + 1)}
                className="min-h-[40px] px-3.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold disabled:opacity-40 cursor-pointer"
              >
                Suiv.
              </button>
            </div>
          </div>

          {/* DESKTOP VIEW (>= lg): Rich Table */}
          <div className="hidden lg:block bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400 uppercase font-bold text-[11px] border-b border-slate-200 dark:border-slate-800 tracking-wider">
                  <tr>
                    <th className="py-3.5 px-4 w-16">ID</th>
                    <th className="py-3.5 px-4">Service</th>
                    <th className="py-3.5 px-4 whitespace-nowrap">Tarif / 1k</th>
                    <th className="py-3.5 px-4 whitespace-nowrap">Min / Max</th>
                    <th className="py-3.5 px-4 whitespace-nowrap">Délai Moyen</th>
                    <th className="py-3.5 px-4 whitespace-nowrap">Garantie</th>
                    <th className="py-3.5 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {paginatedServices.map((service) => {
                    const meta = PLATFORMS_META[service.platform] || PLATFORMS_META.other;
                    const baseRate = service.ratePer1kUSD;
                    const vipRate = Number((baseRate * 0.85).toFixed(4));
                    const activeRate = isVIP ? vipRate : baseRate;
                    const isOther = service.platform === 'other' || (service.min === 1 && service.max === 1);

                    return (
                      <tr
                        key={service.id}
                        className="hover:bg-slate-50/80 dark:hover:bg-slate-800/50 transition duration-150 group"
                      >
                        <td className="py-3.5 px-4 font-mono font-bold text-slate-500 dark:text-slate-400">
                          #{service.id}
                        </td>

                        <td className="py-3.5 px-4 max-w-md">
                          <div className="space-y-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded border inline-flex items-center gap-1 ${meta.badgeBg}`}>
                                <PlatformIcon platform={service.platform} className="w-3.5 h-3.5 rounded-xs shrink-0" />
                                <span>{meta.name}</span>
                              </span>
                              {service.qualityBadge && (
                                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                                  {service.qualityBadge}
                                </span>
                              )}
                              <span className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                                {service.category}
                              </span>
                            </div>
                            <div className="text-slate-900 dark:text-slate-100 font-bold text-xs sm:text-sm group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition">
                              {service.name}
                            </div>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1">
                              {service.description}
                            </p>
                          </div>
                        </td>

                        <td className="py-3.5 px-4 whitespace-nowrap">
                          {isVIP ? (
                            <div>
                              <div className="flex items-center gap-1.5">
                                <span className="text-xs text-slate-400 line-through font-semibold">
                                  {formatCurrency(baseRate, currency)}
                                </span>
                                <span className="font-extrabold text-sm text-emerald-600 dark:text-emerald-400">
                                  {formatCurrency(vipRate, currency)}
                                </span>
                              </div>
                              <span className="inline-flex items-center gap-1 text-[9px] font-black text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/80 border border-emerald-200 dark:border-emerald-800 px-1.5 py-0.2 rounded mt-0.5">
                                VIP -15% {isOther ? '• unité' : ''}
                              </span>
                            </div>
                          ) : (
                            <div>
                              <div className="font-extrabold text-sm text-slate-900 dark:text-slate-100">
                                {formatCurrency(baseRate, currency)}
                              </div>
                              <div className="text-[10px] text-slate-400">
                                {isOther ? (
                                  <span className="font-bold text-indigo-600 dark:text-indigo-400">/ unité</span>
                                ) : (
                                  <>VIP: <span className="text-amber-600 dark:text-amber-400 font-semibold">{formatCurrency(vipRate, currency)}</span></>
                                )}
                              </div>
                            </div>
                          )}
                        </td>

                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span className="font-semibold text-slate-700 dark:text-slate-200">
                            {service.min.toLocaleString()}
                          </span>
                          <span className="text-slate-400 mx-1">/</span>
                          <span className="font-semibold text-slate-700 dark:text-slate-200">
                            {service.max >= 1000000 ? `${service.max / 1000000}M` : service.max.toLocaleString()}
                          </span>
                        </td>

                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <div className="flex items-center gap-1 text-slate-600 dark:text-slate-300 font-medium">
                            <Clock className="w-3.5 h-3.5 text-slate-400" />
                            <span>{service.averageTime || '0 - 1 h'}</span>
                          </div>
                        </td>

                        <td className="py-3.5 px-4 whitespace-nowrap">
                          {service.refillDays > 0 ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/80 border border-emerald-200 dark:border-emerald-800 px-2 py-0.5 rounded-md">
                              <Shield className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                              <span>{service.refillDays}j Refill</span>
                            </span>
                          ) : (
                            <span className="text-[11px] text-slate-400 font-medium">Sans Refill</span>
                          )}
                        </td>

                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <button
                            onClick={() => onSelectServiceToOrder(service.id)}
                            className="inline-flex items-center gap-1 bg-indigo-50 dark:bg-indigo-950 hover:bg-indigo-600 dark:hover:bg-indigo-600 text-indigo-700 dark:text-indigo-300 hover:text-white dark:hover:text-white font-bold text-xs px-3 py-1.5 rounded-xl border border-indigo-200 dark:border-indigo-800 hover:border-transparent transition-all shadow-2xs group-hover:bg-indigo-600 group-hover:text-white cursor-pointer"
                          >
                            <span>Commander</span>
                            <ChevronRight className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Pagination Toolbar */}
            <div className="bg-slate-50 dark:bg-slate-800/80 px-4 py-3 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-600 dark:text-slate-300">
              <div className="flex items-center gap-2">
                <span>Affichage :</span>
                <select
                  value={pageSize}
                  onChange={(e) => {
                    setPageSize(Number(e.target.value));
                    setCurrentPage(1);
                  }}
                  className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg px-2 py-1 font-semibold text-xs focus:outline-none cursor-pointer"
                  aria-label="Nombre d'éléments par page"
                >
                  <option value={15}>15 par page</option>
                  <option value={30}>30 par page</option>
                  <option value={50}>50 par page</option>
                  <option value={100}>100 par page</option>
                </select>
                {isAdmin && (
                  <span>
                    (Total {filtered.length} services filtrés)
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2">
                <span className="font-semibold text-slate-700 dark:text-slate-200">
                  Page {currentPage} sur {totalPages}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    disabled={currentPage === 1}
                    onClick={() => goToPage(currentPage - 1)}
                    className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition shadow-2xs"
                    title="Page précédente"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    disabled={currentPage === totalPages}
                    onClick={() => goToPage(currentPage + 1)}
                    className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition shadow-2xs"
                    title="Page suivante"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
