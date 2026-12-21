import React, { useState, useEffect } from 'react';
import {
  X,
  Smartphone,
  Download,
  ShieldCheck,
  CheckCircle2,
  ExternalLink,
  HelpCircle,
  Zap,
  Sparkles,
  ArrowRight,
  Info,
  RotateCw,
  Play,
} from 'lucide-react';
const brandLogoImg = '/assets/brand_gold_logo_1787306713059.jpg';

interface ApkDownloadModalProps {
  isOpen: boolean;
  onClose: () => void;
  onReplaySplash?: () => void;
}

export const ApkDownloadModal: React.FC<ApkDownloadModalProps> = ({
  isOpen,
  onClose,
  onReplaySplash,
}) => {
  const [selectedPlatform, setSelectedPlatform] = useState<'android' | 'ios'>('android');
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [downloadStarted, setDownloadStarted] = useState(false);
  const [apkSizeText, setApkSizeText] = useState<string>('~9.0 Mo');
  const [showPwaGuide, setShowPwaGuide] = useState(false);

  // Catch PWA beforeinstallprompt if available on mobile
  useEffect(() => {
    fetch('/api/app/apk-info')
      .then((r) => r.json())
      .then((data) => {
        if (data?.sizeFormatted && data.sizeFormatted !== 'N/A') {
          setApkSizeText(data.sizeFormatted);
        }
      })
      .catch(() => {});

    const isIOSDevice = /iPad|iPhone|iPod/.test(navigator.userAgent) && !(window as any).MSStream;
    if (isIOSDevice) {
      setSelectedPlatform('ios');
    }

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);

    if (window.matchMedia('(display-mode: standalone)').matches) {
      setIsInstalled(true);
    }

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    };
  }, []);

  if (!isOpen) return null;

  const handleDownloadApk = () => {
    setDownloadStarted(true);
    const link = document.createElement('a');
    link.href = '/downloads/thiboost-app.apk';
    link.setAttribute('download', 'thiboost-app.apk');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleInstallPWA = async () => {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === 'accepted') {
        setIsInstalled(true);
        setShowPwaGuide(false);
      }
      setDeferredPrompt(null);
    } else {
      setShowPwaGuide((prev) => !prev);
    }
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs animate-in fade-in duration-200"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white dark:bg-slate-900 w-full max-w-lg rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col max-h-[92vh]"
      >
        {/* Header Banner */}
        <div className="bg-gradient-to-r from-indigo-700 via-purple-700 to-indigo-900 p-6 text-white relative">
          <button
            type="button"
            onClick={onClose}
            className="absolute top-4 right-4 p-2 rounded-full bg-white/20 hover:bg-white/30 text-white transition cursor-pointer"
            aria-label="Fermer"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="flex items-center gap-3 mb-4">
            <div className="w-12 h-12 rounded-2xl bg-white/20 backdrop-blur-md flex items-center justify-center shadow-inner">
              <Smartphone className="w-6 h-6 text-white" />
            </div>
            <div>
              <span className="text-[10px] uppercase tracking-widest font-black text-indigo-200">
                Applications Mobiles Dédiées
              </span>
              <h3 className="text-xl font-black tracking-tight text-white flex items-center gap-2">
                <span>ThiBoost Mobile</span>
                <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-emerald-400 text-slate-950">
                  Android & iPhone
                </span>
              </h3>
            </div>
          </div>

          {/* Platform Switcher Buttons */}
          <div className="grid grid-cols-2 gap-2 bg-black/25 p-1 rounded-2xl border border-white/10">
            <button
              type="button"
              onClick={() => setSelectedPlatform('android')}
              className={`py-2 px-3 rounded-xl text-xs font-black transition flex items-center justify-center gap-2 cursor-pointer ${
                selectedPlatform === 'android'
                  ? 'bg-white text-indigo-900 shadow-md'
                  : 'text-white/80 hover:text-white hover:bg-white/10'
              }`}
            >
              <span>🤖 Android (APK & PWA)</span>
            </button>
            <button
              type="button"
              onClick={() => setSelectedPlatform('ios')}
              className={`py-2 px-3 rounded-xl text-xs font-black transition flex items-center justify-center gap-2 cursor-pointer ${
                selectedPlatform === 'ios'
                  ? 'bg-white text-indigo-900 shadow-md'
                  : 'text-white/80 hover:text-white hover:bg-white/10'
              }`}
            >
              <span>🍏 iPhone / iPad (iOS)</span>
            </button>
          </div>
        </div>

        {/* Modal Content */}
        <div className="p-6 overflow-y-auto space-y-5">
          {/* App Experience Highlight Box */}
          <div className="p-4 rounded-2xl bg-gradient-to-r from-amber-50 to-indigo-50 dark:from-slate-800/80 dark:to-indigo-950/40 border-2 border-amber-300/80 dark:border-indigo-800 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="relative w-12 h-12 rounded-xl bg-slate-950 border border-amber-300 flex items-center justify-center shrink-0 overflow-hidden shadow-md">
                <img
                  src={brandLogoImg}
                  alt="ThiBoost Logo"
                  className="w-full h-full object-cover"
                />
              </div>
              <div>
                <h4 className="text-xs font-black text-slate-900 dark:text-white uppercase tracking-wider flex items-center gap-1.5">
                  <span>Application Mobile Officielle</span>
                  <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                </h4>
                <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">
                  Profitez d'une expérience plein écran native, fluide et sécurisée conçue pour votre smartphone.
                </p>
              </div>
            </div>
          </div>

          {/* Account Sync Highlight Banner */}
          <div className="p-3 rounded-2xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 flex items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2 text-indigo-900 dark:text-indigo-200">
              <Zap className="w-4 h-4 text-indigo-600 shrink-0" />
              <span><strong>Synchronisation Automatique :</strong> Votre compte et votre solde créés sur le navigateur sont immédiatement reconnus sur l'application mobile.</span>
            </div>
            <button
              type="button"
              onClick={() => {
                onClose();
                window.dispatchEvent(new CustomEvent('thiboost_open_device_sync', { detail: { initialTab: 'share' } }));
              }}
              className="py-1 px-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-lg shrink-0 cursor-pointer text-[11px]"
            >
              Scanner QR
            </button>
          </div>

          {selectedPlatform === 'android' ? (
            <>
              {/* Quick Specifications Card */}
              <div className="grid grid-cols-3 gap-3">
                <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-center">
                  <span className="block text-[10px] text-slate-500 font-semibold">Taille Fichier</span>
                  <span className="text-xs font-black text-slate-900 dark:text-white">{apkSizeText}</span>
                </div>
                <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-center">
                  <span className="block text-[10px] text-slate-500 font-semibold">Compatibilité</span>
                  <span className="text-xs font-black text-emerald-600 dark:text-emerald-400">Android 6.0+</span>
                </div>
                <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-center">
                  <span className="block text-[10px] text-slate-500 font-semibold">Version</span>
                  <span className="text-xs font-black text-indigo-600 dark:text-indigo-400 truncate block">
                    v2.4 Pro
                  </span>
                </div>
              </div>

              {/* Download Action Box */}
              <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border-2 border-emerald-500/30 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h4 className="text-sm font-black text-emerald-950 dark:text-emerald-200">
                      Télécharger le Package Android (.apk)
                    </h4>
                    <p className="text-xs text-emerald-800 dark:text-emerald-400 mt-0.5">
                      Installe l'application officielle ThiBoost optimisée pour smartphones Android.
                    </p>
                  </div>
                  <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-md">
                    <Download className="w-5 h-5" />
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleDownloadApk}
                  className="w-full py-3.5 px-4 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white font-black text-sm rounded-xl shadow-lg shadow-emerald-600/30 flex items-center justify-center gap-2 transition cursor-pointer active:scale-98"
                >
                  <Download className="w-4 h-4" />
                  <span>
                    {downloadStarted
                      ? 'Télécharger à nouveau thiboost-app.apk'
                      : "Télécharger l'APK Android (Gratuit)"}
                  </span>
                </button>

                {downloadStarted && (
                  <div className="flex items-center gap-2 p-2 bg-emerald-100/70 dark:bg-emerald-900/50 rounded-xl text-xs text-emerald-900 dark:text-emerald-200 font-medium">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>Fichier téléchargé ! Ouvrez le fichier pour installer l'application.</span>
                  </div>
                )}
              </div>

              {/* Installation Steps Guide */}
              <div className="space-y-2.5">
                <h5 className="text-xs font-black uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                  <HelpCircle className="w-3.5 h-3.5" />
                  <span>Installation rapide Android</span>
                </h5>

                <div className="space-y-2 text-xs">
                  <div className="p-3 rounded-xl border bg-slate-50 dark:bg-slate-800/50 border-slate-200 dark:border-slate-800 flex items-start gap-3">
                    <span className="w-5 h-5 rounded-full bg-indigo-600 text-white font-black text-[10px] flex items-center justify-center shrink-0 mt-0.5">
                      1
                    </span>
                    <div>
                      <p className="font-bold text-slate-900 dark:text-white">Téléchargez le fichier APK</p>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Appuyez sur le bouton vert ci-dessus pour obtenir <code className="font-mono text-[10px] bg-slate-200 dark:bg-slate-700 px-1 py-0.5 rounded">thiboost-app.apk</code>.
                      </p>
                    </div>
                  </div>

                  <div className="p-3 rounded-xl border bg-slate-50 dark:bg-slate-800/50 border-slate-200 dark:border-slate-800 flex items-start gap-3">
                    <span className="w-5 h-5 rounded-full bg-indigo-600 text-white font-black text-[10px] flex items-center justify-center shrink-0 mt-0.5">
                      2
                    </span>
                    <div>
                      <p className="font-bold text-slate-900 dark:text-white">Autorisez l'installation</p>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Ouvrez le fichier téléchargé et confirmez l'installation.
                      </p>
                    </div>
                  </div>

                  <div className="p-3 rounded-xl border bg-slate-50 dark:bg-slate-800/50 border-slate-200 dark:border-slate-800 flex items-start gap-3">
                    <span className="w-5 h-5 rounded-full bg-indigo-600 text-white font-black text-[10px] flex items-center justify-center shrink-0 mt-0.5">
                      3
                    </span>
                    <div>
                      <p className="font-bold text-slate-900 dark:text-white">Lancez ThiBoost</p>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        L'application officielle ThiBoost est prête sur votre écran d'accueil !
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </>
          ) : (
            /* iOS / iPhone Tab */
            <div className="space-y-4 animate-fade-in">
              <div className="p-4 rounded-2xl bg-indigo-50 dark:bg-indigo-950/40 border-2 border-indigo-500/30 space-y-2.5">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                  <h4 className="text-sm font-black text-indigo-950 dark:text-indigo-200">
                    Application iPhone & iPad (iOS)
                  </h4>
                </div>
                <p className="text-xs text-indigo-900 dark:text-indigo-300 leading-relaxed">
                  Sur iOS, Apple permet d'installer ThiBoost directement sur votre écran d'accueil sans passer par l'App Store. Elle s'ouvre en plein écran autonome avec une navigation ultra-rapide.
                </p>
              </div>

              {/* iPhone Step-by-Step */}
              <div className="space-y-3">
                <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex items-start gap-3">
                  <div className="w-7 h-7 rounded-xl bg-indigo-600 text-white font-black text-xs flex items-center justify-center shrink-0 mt-0.5 shadow-xs">
                    1
                  </div>
                  <div>
                    <h5 className="font-bold text-xs text-slate-900 dark:text-white">
                      Ouvrez ThiBoost dans Safari
                    </h5>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      Sur votre iPhone, ouvrez le navigateur <strong>Safari</strong> sur cette page.
                    </p>
                  </div>
                </div>

                <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex items-start gap-3">
                  <div className="w-7 h-7 rounded-xl bg-indigo-600 text-white font-black text-xs flex items-center justify-center shrink-0 mt-0.5 shadow-xs">
                    2
                  </div>
                  <div>
                    <h5 className="font-bold text-xs text-slate-900 dark:text-white flex items-center gap-1.5">
                      <span>Appuyez sur le bouton « Partager »</span>
                      <span className="text-[10px] bg-slate-200 dark:bg-slate-700 px-1.5 py-0.5 rounded font-mono">
                        ⎋ / [↑]
                      </span>
                    </h5>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      C'est l'icône carrée avec une flèche vers le haut au centre de la barre d'outils Safari.
                    </p>
                  </div>
                </div>

                <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex items-start gap-3">
                  <div className="w-7 h-7 rounded-xl bg-indigo-600 text-white font-black text-xs flex items-center justify-center shrink-0 mt-0.5 shadow-xs">
                    3
                  </div>
                  <div>
                    <h5 className="font-bold text-xs text-slate-900 dark:text-white">
                      Touchez « Sur l'écran d'accueil »
                    </h5>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      Faites défiler le menu et appuyez sur <strong>« Sur l'écran d'accueil »</strong>, puis appuyez sur <strong>« Ajouter »</strong> en haut à droite.
                    </p>
                  </div>
                </div>
              </div>

              {/* iPhone Guarantee Box */}
              <div className="p-3 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 rounded-2xl flex items-center gap-2.5 text-xs text-emerald-800 dark:text-emerald-200">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>
                  L'icône officielle ThiBoost s'affiche directement sur votre écran d'accueil d'iPhone.
                </span>
              </div>
            </div>
          )}

          {/* Instant PWA Install Button for Chrome/Android */}
          <div className="p-4 rounded-2xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                <span>Installation Directe sur l'appareil</span>
              </span>
            </div>
            <p className="text-[11px] text-slate-500">
              Ajoute instantanément le raccourci sur votre écran d'accueil avec affichage plein écran autonome.
            </p>
            <button
              type="button"
              onClick={handleInstallPWA}
              className="w-full min-h-[44px] py-2.5 px-3 bg-white dark:bg-slate-700 hover:bg-slate-50 dark:hover:bg-slate-600 text-slate-800 dark:text-white font-bold text-xs rounded-xl border border-slate-300 dark:border-slate-600 flex items-center justify-center gap-2 transition cursor-pointer"
            >
              <Smartphone className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
              <span>
                {isInstalled
                  ? 'Application déjà installée sur cet appareil'
                  : "Installer l'application sur l'appareil"}
              </span>
            </button>

            {showPwaGuide && (
              <div className="mt-2 p-3 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 text-[11px] text-indigo-950 dark:text-indigo-200 space-y-1">
                <p className="font-bold">Pour installer sur votre écran d'accueil :</p>
                <p>1. Ouvrez le menu du navigateur (3 points sur Chrome ou bouton Partager sur Safari).</p>
                <p>2. Sélectionnez « Ajouter à l'écran d'accueil » ou « Installer l'application ».</p>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 bg-slate-50 dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2 text-[11px] text-slate-500">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            <span>Certifié ThiBoost Cameroun 🇨🇲</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-bold text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition cursor-pointer"
          >
            Fermer
          </button>
        </div>
      </div>
    </div>
  );
};
