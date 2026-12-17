import React, { useState, useEffect } from 'react';
import {
  Globe,
  Check,
  Smartphone,
  MapPin,
  Sparkles,
  X,
  Languages,
  RotateCcw,
} from 'lucide-react';
import {
  SUPPORTED_LANGUAGES,
  detectUserEnvironment,
  setAppLanguage,
  getSavedLanguage,
  DetectedUserEnvironment,
} from '../services/translationService';

interface TranslationModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentLang: string;
  onLangChange: (langCode: string) => void;
}

export const TranslationModal: React.FC<TranslationModalProps> = ({
  isOpen,
  onClose,
  currentLang,
  onLangChange,
}) => {
  const [detected, setDetected] = useState<DetectedUserEnvironment | null>(null);
  const [applying, setApplying] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      const info = detectUserEnvironment(currentLang);
      setDetected(info);
    }
  }, [isOpen, currentLang]);

  if (!isOpen) return null;

  const handleSelectLanguage = (langCode: string) => {
    setApplying(langCode);
    setAppLanguage(langCode);
    onLangChange(langCode);
    setTimeout(() => {
      setApplying(null);
      onClose();
    }, 280);
  };

  const currentLangObj =
    SUPPORTED_LANGUAGES.find((l) => l.code === currentLang) || SUPPORTED_LANGUAGES[0];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="translation-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/70 backdrop-blur-sm animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh] animate-in zoom-in-95 duration-200"
      >
        {/* Header */}
        <div className="relative p-5 sm:p-6 bg-gradient-to-r from-indigo-600 via-purple-600 to-indigo-700 text-white">
          <button
            type="button"
            onClick={onClose}
            className="absolute top-4 right-4 p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition cursor-pointer"
            aria-label="Fermer"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-white/15 backdrop-blur-md border border-white/20 flex items-center justify-center shrink-0 shadow-inner">
              <Globe className="w-6 h-6 text-white" />
            </div>
            <div>
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-black uppercase tracking-wider bg-white/20 text-white border border-white/30 mb-1">
                <Sparkles className="w-3 h-3 text-amber-300" />
                <span>Traducteur Intelligent Multi-Pays</span>
              </div>
              <h2 id="translation-modal-title" className="text-lg sm:text-xl font-black text-white leading-tight">
                Langues & Traduction
              </h2>
              <p className="text-xs text-indigo-100 mt-0.5">
                Adaptez automatiquement toute l’application à votre pays et votre appareil.
              </p>
            </div>
          </div>
        </div>

        {/* Content Body */}
        <div className="p-4 sm:p-6 overflow-y-auto space-y-4 sm:space-y-5">
          {/* Detected Device & Country Banner */}
          {detected && (
            <div className="p-4 rounded-2xl bg-gradient-to-br from-indigo-50/90 to-purple-50/90 dark:from-indigo-950/60 dark:to-purple-950/60 border border-indigo-200/80 dark:border-indigo-800/80 shadow-2xs">
              <div className="flex items-start justify-between gap-2 mb-3">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                    <Smartphone className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-xs font-black uppercase tracking-wider text-indigo-950 dark:text-indigo-200">
                      Détection Automatique (Votre Appareil)
                    </h3>
                    <p className="text-[11px] text-slate-600 dark:text-slate-400">
                      Paramètres régionaux détectés en temps réel
                    </p>
                  </div>
                </div>

                <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-white dark:bg-slate-800 border border-indigo-200 dark:border-indigo-700 text-indigo-700 dark:text-indigo-300">
                  <MapPin className="w-3 h-3 text-rose-500" />
                  <span>{detected.countryFlag} {detected.countryName}</span>
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs bg-white/80 dark:bg-slate-900/80 rounded-xl p-3 border border-indigo-100 dark:border-indigo-900/40 mb-3">
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-500 block">Langue appareil</span>
                  <span className="font-extrabold text-slate-800 dark:text-slate-200 flex items-center gap-1 mt-0.5">
                    <span>{detected.languageFlag}</span>
                    <span>{detected.languageName}</span>
                    <span className="text-[10px] text-slate-400 font-normal">({detected.rawLocale})</span>
                  </span>
                </div>
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-500 block">Fuseau / Pays</span>
                  <span className="font-extrabold text-slate-800 dark:text-slate-200 truncate block mt-0.5" title={detected.timeZone}>
                    {detected.countryFlag} {detected.countryName}
                  </span>
                </div>
              </div>

              {/* One-click Action to apply detected language if not current */}
              {detected.languageCode !== currentLang ? (
                <button
                  type="button"
                  onClick={() => handleSelectLanguage(detected.languageCode)}
                  disabled={Boolean(applying)}
                  className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white font-black text-xs sm:text-sm flex items-center justify-center gap-2 shadow-md hover:shadow-indigo-500/25 transition cursor-pointer"
                >
                  <Sparkles className="w-4 h-4 text-amber-300" />
                  <span>
                    {applying === detected.languageCode
                      ? 'Activation en cours...'
                      : `⚡ Activer la Traduction en ${detected.languageName} (${detected.languageFlag})`}
                  </span>
                </button>
              ) : (
                <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-300 text-xs font-bold bg-emerald-50 dark:bg-emerald-950/60 p-2.5 rounded-xl border border-emerald-200 dark:border-emerald-800">
                  <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>Votre appareil utilise déjà sa langue native ({detected.languageName}).</span>
                </div>
              )}
            </div>
          )}

          {/* All Languages Grid */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                <Languages className="w-4 h-4 text-indigo-500" />
                <span>Toutes les Langues Disponibles :</span>
              </label>

              {currentLang !== 'fr' && (
                <button
                  type="button"
                  onClick={() => handleSelectLanguage('fr')}
                  className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Rétablir Français 🇫🇷</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-2 gap-2">
              {SUPPORTED_LANGUAGES.map((lang) => {
                const isSelected = currentLang === lang.code;
                const isDetected = detected?.languageCode === lang.code;

                return (
                  <button
                    key={lang.code}
                    type="button"
                    onClick={() => handleSelectLanguage(lang.code)}
                    disabled={Boolean(applying)}
                    className={`flex items-center justify-between min-h-[52px] p-3 rounded-2xl border text-left transition cursor-pointer group ${
                      isSelected
                        ? 'bg-indigo-600 text-white border-indigo-600 shadow-md ring-2 ring-indigo-500/30'
                        : 'bg-slate-50 dark:bg-slate-800/80 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="text-xl shrink-0">{lang.flag}</span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1">
                          <span className="font-extrabold text-xs sm:text-sm truncate">
                            {lang.name}
                          </span>
                          {isDetected && (
                            <span
                              className={`text-[9px] px-1.5 py-0.2 rounded-md font-bold uppercase ${
                                isSelected
                                  ? 'bg-white/20 text-white'
                                  : 'bg-indigo-100 dark:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300'
                              }`}
                              title="Détecté sur votre appareil"
                            >
                              Appareil
                            </span>
                          )}
                        </div>
                        <span
                          className={`text-[11px] block truncate ${
                            isSelected ? 'text-indigo-100' : 'text-slate-400'
                          }`}
                        >
                          {lang.nativeName}
                        </span>
                      </div>
                    </div>

                    {isSelected && (
                      <div className="w-5 h-5 rounded-full bg-white text-indigo-600 flex items-center justify-center shrink-0 shadow-xs ml-1">
                        <Check className="w-3.5 h-3.5 stroke-[3]" />
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="p-3.5 sm:p-4 bg-slate-50 dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs">
          <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400">
            <span>Langue active :</span>
            <strong className="text-slate-800 dark:text-slate-200 font-bold flex items-center gap-1">
              <span>{currentLangObj.flag}</span>
              <span>{currentLangObj.name}</span>
            </strong>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-4 py-2 rounded-xl bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 dark:hover:bg-slate-600 font-bold text-slate-800 dark:text-slate-200 transition cursor-pointer"
          >
            Fermer
          </button>
        </div>
      </div>
    </div>
  );
};
