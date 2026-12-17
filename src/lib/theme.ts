import { useState, useEffect } from 'react';

export type Theme = 'dark' | 'light';
export type DayThemeId =
  | 'lundi'
  | 'mardi'
  | 'mercredi'
  | 'jeudi'
  | 'vendredi'
  | 'samedi'
  | 'dimanche';

export interface DayThemeConfig {
  id: DayThemeId;
  label: string;
  dayLabel: string;
  scheduleLabel: string;
  description: string;
  primaryHex: string;
  primaryHoverHex: string;
  accentHex: string;
  darkAccentTextHex: string;
  softLightHex: string;
  softDarkHex: string;
  borderLightHex: string;
  borderDarkHex: string;
  bgLightHex: string;
  bgDarkHex: string;
  surfaceLightHex: string;
  surfaceDarkHex: string;
  gradientClass: string;
  pillGradient: string;
  badgeClass: string;
  glowColor: string;
  borderHover: string;
}

export const DAY_THEMES: Record<DayThemeId, DayThemeConfig> = {
  lundi: {
    id: 'lundi',
    label: 'Bleu-Orange',
    dayLabel: 'Lundi',
    scheduleLabel: 'Lundi · Bleu-Orange',
    description: 'Thème Bleu Océanique & Accents Orange Énergique',
    primaryHex: '#2563eb',
    primaryHoverHex: '#1d4ed8',
    accentHex: '#f97316',
    darkAccentTextHex: '#60a5fa',
    softLightHex: '#eff6ff',
    softDarkHex: '#172554',
    borderLightHex: '#bfdbfe',
    borderDarkHex: '#1e40af',
    bgLightHex: '#f4f8ff',
    bgDarkHex: '#070c18',
    surfaceLightHex: '#ffffff',
    surfaceDarkHex: '#0f172a',
    gradientClass: 'from-blue-600 via-blue-500 to-orange-500',
    pillGradient: 'bg-gradient-to-r from-blue-600 to-orange-500',
    badgeClass: 'bg-orange-500/15 text-orange-600 dark:text-orange-300 border-orange-500/30',
    glowColor: 'rgba(37, 99, 235, 0.35)',
    borderHover: 'hover:border-orange-500',
  },
  mardi: {
    id: 'mardi',
    label: 'Bleu Saphir',
    dayLabel: 'Mardi',
    scheduleLabel: 'Mardi · Bleu Saphir',
    description: 'Thème Bleu Saphir & Cyan Haute Clarté',
    primaryHex: '#0284c7',
    primaryHoverHex: '#0369a1',
    accentHex: '#06b6d4',
    darkAccentTextHex: '#38bdf8',
    softLightHex: '#f0f9ff',
    softDarkHex: '#082f49',
    borderLightHex: '#bae6fd',
    borderDarkHex: '#075985',
    bgLightHex: '#f2f9ff',
    bgDarkHex: '#050e1a',
    surfaceLightHex: '#ffffff',
    surfaceDarkHex: '#0c192c',
    gradientClass: 'from-sky-600 via-blue-600 to-cyan-500',
    pillGradient: 'bg-gradient-to-r from-sky-600 to-cyan-500',
    badgeClass: 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border-cyan-500/30',
    glowColor: 'rgba(2, 132, 199, 0.35)',
    borderHover: 'hover:border-cyan-500',
  },
  mercredi: {
    id: 'mercredi',
    label: 'Marron & Bronze',
    dayLabel: 'Mercredi',
    scheduleLabel: 'Mercredi · Marron & Bronze',
    description: 'Thème Marron Espresso, Bronze & Doré',
    primaryHex: '#92400e',
    primaryHoverHex: '#78350f',
    accentHex: '#d97706',
    darkAccentTextHex: '#fbbf24',
    softLightHex: '#fffbeb',
    softDarkHex: '#451a03',
    borderLightHex: '#fde68a',
    borderDarkHex: '#92400e',
    bgLightHex: '#fdf8f3',
    bgDarkHex: '#130c06',
    surfaceLightHex: '#ffffff',
    surfaceDarkHex: '#1c120a',
    gradientClass: 'from-amber-900 via-amber-700 to-yellow-600',
    pillGradient: 'bg-gradient-to-r from-amber-800 to-amber-600',
    badgeClass: 'bg-amber-600/15 text-amber-800 dark:text-amber-300 border-amber-600/30',
    glowColor: 'rgba(217, 119, 6, 0.35)',
    borderHover: 'hover:border-amber-600',
  },
  jeudi: {
    id: 'jeudi',
    label: 'Rouge Rubis',
    dayLabel: 'Jeudi',
    scheduleLabel: 'Jeudi · Rouge Rubis',
    description: 'Thème Rouge Rubis & Corail Dynamique',
    primaryHex: '#dc2626',
    primaryHoverHex: '#b91c1c',
    accentHex: '#f43f5e',
    darkAccentTextHex: '#fb7185',
    softLightHex: '#fef2f2',
    softDarkHex: '#450a0a',
    borderLightHex: '#fecaca',
    borderDarkHex: '#991b1b',
    bgLightHex: '#fff5f6',
    bgDarkHex: '#16070a',
    surfaceLightHex: '#ffffff',
    surfaceDarkHex: '#200b10',
    gradientClass: 'from-red-600 via-rose-600 to-orange-500',
    pillGradient: 'bg-gradient-to-r from-red-600 to-rose-600',
    badgeClass: 'bg-red-500/15 text-red-600 dark:text-red-300 border-red-500/30',
    glowColor: 'rgba(220, 38, 38, 0.35)',
    borderHover: 'hover:border-red-500',
  },
  vendredi: {
    id: 'vendredi',
    label: 'Émeraude & Or',
    dayLabel: 'Vendredi',
    scheduleLabel: 'Vendredi · Émeraude & Or',
    description: 'Thème Vert Émeraude & Reflets Dorés',
    primaryHex: '#059669',
    primaryHoverHex: '#047857',
    accentHex: '#eab308',
    darkAccentTextHex: '#34d399',
    softLightHex: '#ecfdf5',
    softDarkHex: '#022c22',
    borderLightHex: '#a7f3d0',
    borderDarkHex: '#065f46',
    bgLightHex: '#f3fbf7',
    bgDarkHex: '#06140e',
    surfaceLightHex: '#ffffff',
    surfaceDarkHex: '#0a1f16',
    gradientClass: 'from-emerald-600 via-teal-600 to-amber-500',
    pillGradient: 'bg-gradient-to-r from-emerald-600 to-teal-500',
    badgeClass: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
    glowColor: 'rgba(5, 150, 105, 0.35)',
    borderHover: 'hover:border-emerald-500',
  },
  samedi: {
    id: 'samedi',
    label: 'Violet Impérial',
    dayLabel: 'Samedi',
    scheduleLabel: 'Samedi · Violet Impérial',
    description: 'Thème Violet Royal & Accents Ambre',
    primaryHex: '#7c3aed',
    primaryHoverHex: '#6d28d9',
    accentHex: '#f59e0b',
    darkAccentTextHex: '#a78bfa',
    softLightHex: '#f5f3ff',
    softDarkHex: '#2e1065',
    borderLightHex: '#ddd6fe',
    borderDarkHex: '#5b21b6',
    bgLightHex: '#f8f5ff',
    bgDarkHex: '#0e0818',
    surfaceLightHex: '#ffffff',
    surfaceDarkHex: '#160d26',
    gradientClass: 'from-violet-600 via-purple-600 to-amber-500',
    pillGradient: 'bg-gradient-to-r from-violet-600 to-purple-600',
    badgeClass: 'bg-violet-500/15 text-violet-700 dark:text-violet-300 border-violet-500/30',
    glowColor: 'rgba(124, 58, 237, 0.35)',
    borderHover: 'hover:border-violet-500',
  },
  dimanche: {
    id: 'dimanche',
    label: 'Or Royal',
    dayLabel: 'Dimanche',
    scheduleLabel: 'Dimanche · Or Royal',
    description: 'Thème Or Prestige & Obsidienne Profonde',
    primaryHex: '#b45309',
    primaryHoverHex: '#92400e',
    accentHex: '#f59e0b',
    darkAccentTextHex: '#facc15',
    softLightHex: '#fefce8',
    softDarkHex: '#422006',
    borderLightHex: '#fde047',
    borderDarkHex: '#854d0e',
    bgLightHex: '#fefbf2',
    bgDarkHex: '#110d05',
    surfaceLightHex: '#ffffff',
    surfaceDarkHex: '#1a1408',
    gradientClass: 'from-amber-600 via-yellow-600 to-amber-500',
    pillGradient: 'bg-gradient-to-r from-amber-600 to-yellow-500',
    badgeClass: 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30',
    glowColor: 'rgba(245, 158, 11, 0.38)',
    borderHover: 'hover:border-amber-500',
  },
};

export const DAY_THEME_ORDER: DayThemeId[] = [
  'lundi',
  'mardi',
  'mercredi',
  'jeudi',
  'vendredi',
  'samedi',
  'dimanche',
];

const THEME_STORAGE_KEY = 'thiboost_theme';
const LEGACY_DAY_THEME_STORAGE_KEY = 'thiboost_day_theme_override';

/**
 * Automatic daily theme across all 7 days of the week (Lundi -> Dimanche).
 */
export function getAutomaticDayThemeId(date: Date = new Date()): DayThemeId {
  const day = date.getDay(); // 0 = Dimanche, 1 = Lundi ... 6 = Samedi
  switch (day) {
    case 1:
      return 'lundi';
    case 2:
      return 'mardi';
    case 3:
      return 'mercredi';
    case 4:
      return 'jeudi';
    case 5:
      return 'vendredi';
    case 6:
      return 'samedi';
    case 0:
      return 'dimanche';
    default:
      return 'lundi';
  }
}

export function getInitialTheme(): Theme {
  if (typeof window === 'undefined') return 'dark';

  const storedTheme = localStorage.getItem(THEME_STORAGE_KEY) as Theme | null;
  if (storedTheme === 'dark' || storedTheme === 'light') {
    return storedTheme;
  }

  if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
    return 'dark';
  }
  return 'dark';
}

export function getInitialDayTheme(): DayThemeId {
  if (typeof window !== 'undefined') {
    try {
      localStorage.removeItem(LEGACY_DAY_THEME_STORAGE_KEY);
    } catch {
      // ignore storage error
    }
  }
  return getAutomaticDayThemeId();
}

export function applyTheme(theme: Theme, dayThemeId: DayThemeId = getAutomaticDayThemeId()) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;

  // 1. Dark/Light mode class
  if (theme === 'dark') {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }

  // 2. Day theme class
  DAY_THEME_ORDER.forEach((id) => root.classList.remove(`theme-day-${id}`));
  root.classList.remove('theme-day-blue-orange', 'theme-day-blue', 'theme-day-brown', 'theme-day-red');
  root.classList.add(`theme-day-${dayThemeId}`);
  root.setAttribute('data-day-theme', dayThemeId);

  // 3. Apply CSS variables across root so the entire app adapts to the active day's theme
  const cfg = DAY_THEMES[dayThemeId] || DAY_THEMES.lundi;
  root.style.setProperty('--color-theme-primary', cfg.primaryHex);
  root.style.setProperty('--color-theme-primary-hover', cfg.primaryHoverHex);
  root.style.setProperty('--color-theme-accent', cfg.accentHex);
  root.style.setProperty('--color-theme-dark-text', cfg.darkAccentTextHex);
  root.style.setProperty('--color-theme-soft-light', cfg.softLightHex);
  root.style.setProperty('--color-theme-soft-dark', cfg.softDarkHex);
  root.style.setProperty('--color-theme-border-light', cfg.borderLightHex);
  root.style.setProperty('--color-theme-border-dark', cfg.borderDarkHex);
  root.style.setProperty('--color-theme-bg-light', cfg.bgLightHex);
  root.style.setProperty('--color-theme-bg-dark', cfg.bgDarkHex);
  root.style.setProperty('--color-theme-surface-light', cfg.surfaceLightHex);
  root.style.setProperty('--color-theme-surface-dark', cfg.surfaceDarkHex);
  root.style.setProperty('--color-theme-glow', cfg.glowColor);

  // Map primary Tailwind accent palette variables to active day theme
  root.style.setProperty('--color-indigo-50', cfg.softLightHex);
  root.style.setProperty('--color-indigo-100', cfg.softLightHex);
  root.style.setProperty('--color-indigo-200', cfg.borderLightHex);
  root.style.setProperty('--color-indigo-300', cfg.darkAccentTextHex);
  root.style.setProperty('--color-indigo-400', cfg.darkAccentTextHex);
  root.style.setProperty('--color-indigo-500', cfg.primaryHex);
  root.style.setProperty('--color-indigo-600', cfg.primaryHex);
  root.style.setProperty('--color-indigo-700', cfg.primaryHoverHex);
  root.style.setProperty('--color-indigo-800', cfg.borderDarkHex);
  root.style.setProperty('--color-indigo-900', cfg.softDarkHex);
  root.style.setProperty('--color-indigo-950', cfg.softDarkHex);

  const metaTheme = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', cfg.primaryHex);
  }

  localStorage.setItem(THEME_STORAGE_KEY, theme);
}

export function useTheme() {
  const [theme, setThemeState] = useState<Theme>(getInitialTheme);
  const [dayTheme, setDayThemeState] = useState<DayThemeId>(getInitialDayTheme);

  useEffect(() => {
    applyTheme(theme, dayTheme);
  }, [theme, dayTheme]);

  // Keep daily theme automatically synchronized with the current day of the week
  useEffect(() => {
    const syncDayTheme = () => {
      const autoTheme = getAutomaticDayThemeId();
      setDayThemeState((current) => (current !== autoTheme ? autoTheme : current));
    };

    const checkInterval = setInterval(syncDayTheme, 60000);
    window.addEventListener('focus', syncDayTheme);
    document.addEventListener('visibilitychange', syncDayTheme);

    return () => {
      clearInterval(checkInterval);
      window.removeEventListener('focus', syncDayTheme);
      document.removeEventListener('visibilitychange', syncDayTheme);
    };
  }, []);

  const toggleTheme = () => {
    setThemeState((prev) => {
      const nextTheme = prev === 'dark' ? 'light' : 'dark';
      applyTheme(nextTheme, dayTheme);
      return nextTheme;
    });
  };

  const setTheme = (newTheme: Theme) => {
    setThemeState(newTheme);
    applyTheme(newTheme, dayTheme);
  };

  const currentDayThemeConfig = DAY_THEMES[dayTheme] || DAY_THEMES.lundi;

  return {
    theme,
    isDark: theme === 'dark',
    dayTheme,
    dayThemeConfig: currentDayThemeConfig,
    toggleTheme,
    setTheme,
  };
}
