/**
 * Translation & Device Locale Service for ThiBoost NP
 * Detects user country, timezone, and device language,
 * and integrates seamless multilingual translation.
 */

export interface SupportedLanguage {
  code: string;
  name: string;
  nativeName: string;
  flag: string;
  direction?: 'ltr' | 'rtl';
}

export const SUPPORTED_LANGUAGES: SupportedLanguage[] = [
  { code: 'fr', name: 'Français', nativeName: 'Français', flag: '🇫🇷' },
  { code: 'en', name: 'Anglais', nativeName: 'English', flag: '🇬🇧' },
  { code: 'es', name: 'Espagnol', nativeName: 'Español', flag: '🇪🇸' },
  { code: 'pt', name: 'Portugais', nativeName: 'Português', flag: '🇵🇹' },
  { code: 'ar', name: 'Arabe', nativeName: 'العربية', flag: '🇸🇦', direction: 'rtl' },
  { code: 'de', name: 'Allemand', nativeName: 'Deutsch', flag: '🇩🇪' },
  { code: 'it', name: 'Italien', nativeName: 'Italiano', flag: '🇮🇹' },
  { code: 'ru', name: 'Russe', nativeName: 'Русский', flag: '🇷🇺' },
  { code: 'zh-CN', name: 'Chinois', nativeName: '简体中文', flag: '🇨🇳' },
  { code: 'tr', name: 'Turc', nativeName: 'Türkçe', flag: '🇹🇷' },
  { code: 'nl', name: 'Néerlandais', nativeName: 'Nederlands', flag: '🇳🇱' },
  { code: 'sw', name: 'Swahili', nativeName: 'Kiswahili', flag: '🇰🇪' },
  { code: 'hi', name: 'Hindi', nativeName: 'हिन्दी', flag: '🇮🇳' },
  { code: 'ja', name: 'Japonais', nativeName: '日本語', flag: '🇯🇵' },
];

export interface DetectedUserEnvironment {
  languageCode: string;
  languageName: string;
  languageFlag: string;
  countryName: string;
  countryFlag: string;
  timeZone: string;
  isSameAsCurrent: boolean;
  rawLocale: string;
}

// Timezone to Country approximation
const TIMEZONE_COUNTRY_MAP: Record<string, { country: string; flag: string }> = {
  'Africa/Douala': { country: 'Cameroun', flag: '🇨🇲' },
  'Africa/Yaounde': { country: 'Cameroun', flag: '🇨🇲' },
  'Africa/Abidjan': { country: "Côte d'Ivoire", flag: '🇨🇮' },
  'Africa/Dakar': { country: 'Sénégal', flag: '🇸🇳' },
  'Africa/Lagos': { country: 'Nigeria', flag: '🇳🇬' },
  'Africa/Kinshasa': { country: 'RD Congo', flag: '🇨🇩' },
  'Africa/Libreville': { country: 'Gabon', flag: '🇬🇦' },
  'Africa/Brazzaville': { country: 'Congo', flag: '🇨🇬' },
  'Africa/Bamako': { country: 'Mali', flag: '🇲🇱' },
  'Africa/Ouagadougou': { country: 'Burkina Faso', flag: '🇧🇫' },
  'Africa/Lome': { country: 'Togo', flag: '🇹🇬' },
  'Africa/Cotonou': { country: 'Bénin', flag: '🇧🇯' },
  'Africa/Nairobi': { country: 'Kenya', flag: '🇰🇪' },
  'Africa/Casablanca': { country: 'Maroc', flag: '🇲🇦' },
  'Africa/Tunis': { country: 'Tunisie', flag: '🇹🇳' },
  'Africa/Algiers': { country: 'Algérie', flag: '🇩🇿' },
  'Europe/Paris': { country: 'France', flag: '🇫🇷' },
  'Europe/Brussels': { country: 'Belgique', flag: '🇧🇪' },
  'Europe/Zurich': { country: 'Suisse', flag: '🇨🇭' },
  'Europe/London': { country: 'Royaume-Uni', flag: '🇬🇧' },
  'Europe/Madrid': { country: 'Espagne', flag: '🇪🇸' },
  'Europe/Berlin': { country: 'Allemagne', flag: '🇩🇪' },
  'Europe/Rome': { country: 'Italie', flag: '🇮🇹' },
  'Europe/Lisbon': { country: 'Portugal', flag: '🇵🇹' },
  'America/New_York': { country: 'États-Unis', flag: '🇺🇸' },
  'America/Chicago': { country: 'États-Unis', flag: '🇺🇸' },
  'America/Los_Angeles': { country: 'États-Unis', flag: '🇺🇸' },
  'America/Toronto': { country: 'Canada', flag: '🇨🇦' },
  'America/Montreal': { country: 'Canada', flag: '🇨🇦' },
  'America/Sao_Paulo': { country: 'Brésil', flag: '🇧🇷' },
  'America/Buenos_Aires': { country: 'Argentine', flag: '🇦🇷' },
  'Asia/Dubai': { country: 'Émirats Arabes Unis', flag: '🇦🇪' },
  'Asia/Riyadh': { country: 'Arabie Saoudite', flag: '🇸🇦' },
  'Asia/Tokyo': { country: 'Japon', flag: '🇯🇵' },
  'Asia/Shanghai': { country: 'Chine', flag: '🇨🇳' },
};

/**
 * Detects device language and country based on navigator.language, navigator.languages, and timezone
 */
export function detectUserEnvironment(currentLang = 'fr'): DetectedUserEnvironment {
  let rawLocale = 'fr-FR';
  if (typeof navigator !== 'undefined') {
    rawLocale =
      (navigator.languages && navigator.languages.length > 0
        ? navigator.languages[0]
        : navigator.language) || 'fr-FR';
  }

  // Extract base language code (e.g., 'en-US' -> 'en')
  const baseCode = rawLocale.split('-')[0].toLowerCase();
  const subCode = rawLocale.split('-')[1]?.toUpperCase();

  // Find matching supported language or fallback to 'en' if non-fr
  let matchedLang = SUPPORTED_LANGUAGES.find(
    (l) => l.code === baseCode || l.code.toLowerCase() === rawLocale.toLowerCase()
  );
  if (!matchedLang) {
    matchedLang = baseCode === 'fr' ? SUPPORTED_LANGUAGES[0] : SUPPORTED_LANGUAGES[1]; // English fallback
  }

  // Detect Country from Timezone
  let timeZone = 'UTC';
  try {
    timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    // fallback
  }

  let countryName = 'International';
  let countryFlag = '🌍';

  if (TIMEZONE_COUNTRY_MAP[timeZone]) {
    countryName = TIMEZONE_COUNTRY_MAP[timeZone].country;
    countryFlag = TIMEZONE_COUNTRY_MAP[timeZone].flag;
  } else if (subCode) {
    // Try to guess from country code subtag (e.g., CM, FR, US, CI, SN, NG)
    const codeMap: Record<string, { country: string; flag: string }> = {
      CM: { country: 'Cameroun', flag: '🇨🇲' },
      CI: { country: "Côte d'Ivoire", flag: '🇨🇮' },
      SN: { country: 'Sénégal', flag: '🇸🇳' },
      GA: { country: 'Gabon', flag: '🇬🇦' },
      CD: { country: 'RD Congo', flag: '🇨🇩' },
      CG: { country: 'Congo', flag: '🇨🇬' },
      FR: { country: 'France', flag: '🇫🇷' },
      US: { country: 'États-Unis', flag: '🇺🇸' },
      GB: { country: 'Royaume-Uni', flag: '🇬🇧' },
      CA: { country: 'Canada', flag: '🇨🇦' },
      ES: { country: 'Espagne', flag: '🇪🇸' },
      DE: { country: 'Allemagne', flag: '🇩🇪' },
      IT: { country: 'Italie', flag: '🇮🇹' },
      BR: { country: 'Brésil', flag: '🇧🇷' },
      BE: { country: 'Belgique', flag: '🇧🇪' },
      CH: { country: 'Suisse', flag: '🇨🇭' },
    };
    if (codeMap[subCode]) {
      countryName = codeMap[subCode].country;
      countryFlag = codeMap[subCode].flag;
    }
  }

  return {
    languageCode: matchedLang.code,
    languageName: matchedLang.name,
    languageFlag: matchedLang.flag,
    countryName,
    countryFlag,
    timeZone,
    isSameAsCurrent: matchedLang.code === currentLang,
    rawLocale,
  };
}

declare global {
  interface Window {
    google?: any;
    googleTranslateElementInit?: () => void;
  }
}

let isScriptLoading = false;
let comboRetryTimeout: any = null;

/**
 * Initializes Google Translate hidden widget and applies saved language
 */
export function initGoogleTranslate(): void {
  if (typeof window === 'undefined') return;

  // Ensure mount container exists
  if (!document.getElementById('google_translate_element')) {
    const div = document.createElement('div');
    div.id = 'google_translate_element';
    div.style.position = 'fixed';
    div.style.top = '-9999px';
    div.style.left = '-9999px';
    div.style.width = '1px';
    div.style.height = '1px';
    div.style.overflow = 'hidden';
    div.style.opacity = '0';
    div.style.pointerEvents = 'none';
    div.setAttribute('aria-hidden', 'true');
    document.body.appendChild(div);
  }

  // Inject CSS to clean up Google Translate top banners without shifting layout
  if (!document.getElementById('google-translate-custom-styles')) {
    const style = document.createElement('style');
    style.id = 'google-translate-custom-styles';
    style.innerHTML = `
      .goog-te-banner-frame.skiptranslate,
      .goog-te-banner-frame { display: none !important; visibility: hidden !important; height: 0 !important; }
      body { top: 0px !important; position: static !important; }
      #goog-gt-tt, .goog-te-balloon-frame { display: none !important; visibility: hidden !important; }
      .goog-text-highlight { background: none !important; box-shadow: none !important; }
      .skiptranslate iframe { display: none !important; visibility: hidden !important; }
      #google_translate_element { position: fixed !important; top: -9999px !important; left: -9999px !important; width: 1px !important; height: 1px !important; opacity: 0 !important; pointer-events: none !important; }
    `;
    document.head.appendChild(style);
  }

  const savedLang = getSavedLanguage();

  // Apply HTML attributes immediately
  if (document.documentElement) {
    document.documentElement.lang = savedLang;
    document.documentElement.dir = savedLang === 'ar' ? 'rtl' : 'ltr';
  }

  if (window.google?.translate?.TranslateElement) {
    if (savedLang && savedLang !== 'fr') {
      applyLanguageToCombo(savedLang);
    }
    return;
  }

  if (isScriptLoading) return;
  isScriptLoading = true;

  window.googleTranslateElementInit = () => {
    try {
      new window.google.translate.TranslateElement(
        {
          pageLanguage: 'fr',
          includedLanguages: 'fr,en,es,pt,ar,de,it,ru,zh-CN,tr,nl,sw,hi,ja',
          autoDisplay: false,
        },
        'google_translate_element'
      );

      // Once initialized, sync saved language without reloading
      const target = getSavedLanguage();
      if (target && target !== 'fr') {
        applyLanguageToCombo(target);
      }
    } catch (e) {
      console.warn('Google Translate initialization notice:', e);
    }
  };

  const script = document.createElement('script');
  script.src = 'https://translate.google.com/translate_a/element.js?cb=googleTranslateElementInit';
  script.async = true;
  script.onerror = () => {
    console.warn('Google Translate script could not be loaded (offline or adblocker). Falling back to native strings.');
    isScriptLoading = false;
  };
  document.body.appendChild(script);
}

/**
 * Applies a language translation to the entire page seamlessly without reloading
 */
export function setAppLanguage(targetLang: string): void {
  try {
    localStorage.setItem('thiboost_user_language', targetLang);
    localStorage.setItem('thiboost_lang', targetLang);
  } catch {
    // ignore
  }

  if (typeof document !== 'undefined' && document.documentElement) {
    document.documentElement.lang = targetLang;
    document.documentElement.dir = targetLang === 'ar' ? 'rtl' : 'ltr';
  }

  // Cancel any ongoing polling
  if (comboRetryTimeout) {
    clearTimeout(comboRetryTimeout);
    comboRetryTimeout = null;
  }

  if (targetLang === 'fr') {
    clearTranslateCookie();
    resetGoogleTranslateToOriginal();
    dispatchLanguageEvent('fr');
    return;
  }

  setTranslateCookie(targetLang);
  applyLanguageToCombo(targetLang);
  dispatchLanguageEvent(targetLang);
}

/**
 * Dispatches custom event to notify components of language change
 */
function dispatchLanguageEvent(lang: string) {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('thiboost_language_changed', { detail: { lang } }));
  }
}

function setTranslateCookie(lang: string) {
  if (typeof document === 'undefined') return;
  const host = window.location.hostname;
  document.cookie = `googtrans=/fr/${lang}; path=/; max-age=31536000; SameSite=Lax`;
  document.cookie = `googtrans=/auto/${lang}; path=/; max-age=31536000; SameSite=Lax`;
  if (host && host !== 'localhost') {
    document.cookie = `googtrans=/fr/${lang}; domain=${host}; path=/; max-age=31536000; SameSite=Lax`;
  }
}

function clearTranslateCookie() {
  if (typeof document === 'undefined') return;
  const host = window.location.hostname;
  const past = 'expires=Thu, 01 Jan 1970 00:00:00 UTC';
  document.cookie = `googtrans=; ${past}; path=/;`;
  document.cookie = `googtrans=; ${past}; path=/; domain=${host};`;
  document.cookie = `googtrans=; ${past}; path=/; domain=.${host};`;
  const parts = host.split('.');
  if (parts.length > 2) {
    const rootDomain = parts.slice(-2).join('.');
    document.cookie = `googtrans=; ${past}; path=/; domain=.${rootDomain};`;
  }
}

/**
 * Retries applying the language to Google Translate combo selector
 */
export function applyLanguageToCombo(lang: string, attempt = 0): boolean {
  if (typeof document === 'undefined') return false;

  try {
    const select = document.querySelector('.goog-te-combo') as HTMLSelectElement | null;
    if (select) {
      if (select.value !== lang) {
        select.value = lang;
        select.dispatchEvent(new Event('change', { bubbles: true }));
      }
      return true;
    }
  } catch (err) {
    console.warn('Google Translate combo selection error:', err);
  }

  // Retry up to 30 times (3 seconds total)
  if (attempt < 30) {
    comboRetryTimeout = setTimeout(() => {
      applyLanguageToCombo(lang, attempt + 1);
    }, 100);
  }
  return false;
}

/**
 * Safely resets Google Translate back to French (original) without reloading the page
 */
export function resetGoogleTranslateToOriginal(): void {
  if (typeof document === 'undefined') return;

  try {
    // 1. Try to set select back to empty or 'fr'
    const select = document.querySelector('.goog-te-combo') as HTMLSelectElement | null;
    if (select) {
      // In Google Translate, the default untranslated option is often value ""
      select.value = '';
      select.dispatchEvent(new Event('change', { bubbles: true }));
      setTimeout(() => {
        if (select) {
          select.value = 'fr';
          select.dispatchEvent(new Event('change', { bubbles: true }));
        }
      }, 50);
    }

    // 2. Try to trigger "Show original" in Google banner iframe
    const bannerFrame = document.querySelector('iframe.goog-te-banner-frame') as HTMLIFrameElement | null;
    if (bannerFrame && bannerFrame.contentDocument) {
      const btn = bannerFrame.contentDocument.querySelector('.goog-te-button button') as HTMLElement | null;
      if (btn) btn.click();
    }
  } catch {
    // fallback
  }

  // 3. Clean up any leftover Google font wrappers safely
  try {
    const fontTags = document.querySelectorAll('font[style], font.goog-text-highlight');
    fontTags.forEach((font) => {
      const parent = font.parentNode;
      if (parent) {
        while (font.firstChild) {
          parent.insertBefore(font.firstChild, font);
        }
        parent.removeChild(font);
      }
    });
  } catch {
    // ignore
  }

  // 4. Ensure body top offset is zero
  if (document.body) {
    document.body.style.top = '0px';
    document.body.style.position = 'static';
  }
}

/**
 * Retrieves the currently saved language code
 */
export function getSavedLanguage(): string {
  try {
    const saved = localStorage.getItem('thiboost_user_language') || localStorage.getItem('thiboost_lang');
    if (saved) return saved;

    const match = document.cookie.match(/googtrans=\/[^/]+\/([a-zA-Z-]+)/);
    if (match && match[1] && match[1] !== 'fr') {
      return match[1];
    }
    return 'fr';
  } catch {
    return 'fr';
  }
}

