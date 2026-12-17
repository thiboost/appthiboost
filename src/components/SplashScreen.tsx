import React, { useState, useEffect } from 'react';
import { Zap, ShieldCheck, Sparkles } from 'lucide-react';
const brandLogoImg = '/assets/brand_gold_logo_1787306713059.jpg';

interface SplashScreenProps {
  onComplete?: () => void;
  minDuration?: number; // duration in ms, default 2000ms
  autoDismiss?: boolean;
}

export const SplashScreen: React.FC<SplashScreenProps> = ({
  onComplete,
  minDuration = 2000,
  autoDismiss = true,
}) => {
  const [progress, setProgress] = useState(15);
  const [statusText, setStatusText] = useState('Démarrage de ThiBoost...');
  const [isFadingOut, setIsFadingOut] = useState(false);

  useEffect(() => {
    // Stage 1
    const t1 = setTimeout(() => {
      setProgress(45);
      setStatusText('Initialisation de votre espace client...');
    }, minDuration * 0.25);

    // Stage 2
    const t2 = setTimeout(() => {
      setProgress(85);
      setStatusText('Chargement des services & comptes Mobile Money...');
    }, minDuration * 0.6);

    // Stage 3
    const t3 = setTimeout(() => {
      setProgress(100);
      setStatusText('Prêt ! Bienvenue sur ThiBoost');
    }, minDuration * 0.9);

    // Fadeout & dismiss
    const t4 = setTimeout(() => {
      if (autoDismiss) {
        setIsFadingOut(true);
        setTimeout(() => {
          if (onComplete) onComplete();
        }, 400);
      }
    }, minDuration);

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
      clearTimeout(t4);
    };
  }, [minDuration, autoDismiss, onComplete]);

  const handleSkip = () => {
    setIsFadingOut(true);
    setTimeout(() => {
      if (onComplete) onComplete();
    }, 200);
  };

  return (
    <div
      id="thiboost-splash-screen"
      className={`fixed inset-0 z-[9999] flex flex-col items-center justify-center bg-gradient-to-b from-slate-950 via-indigo-950 to-slate-950 text-white select-none transition-opacity duration-500 ${
        isFadingOut ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
      style={{
        backgroundImage:
          'radial-gradient(circle at 50% 40%, rgba(79, 70, 229, 0.25) 0%, rgba(15, 23, 42, 0.95) 70%, #020617 100%)',
      }}
    >
      {/* Decorative ambient glowing circles */}
      <div className="absolute top-1/4 w-72 h-72 bg-amber-500/15 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-1/4 w-80 h-80 bg-indigo-500/20 rounded-full blur-3xl pointer-events-none" />

      {/* Main Content Container */}
      <div className="relative z-10 flex flex-col items-center text-center px-6 max-w-sm w-full space-y-6 animate-in fade-in zoom-in-95 duration-500">
        
        {/* ================= ROTATING APP LOGO ================= */}
        <div className="relative flex items-center justify-center">
          {/* Outer rotating neon glow ring */}
          <div
            className="absolute -inset-4 rounded-full bg-gradient-to-tr from-amber-400 via-indigo-500 to-purple-600 opacity-80 blur-md animate-spin"
            style={{ animationDuration: '4s' }}
          />

          {/* Secondary rotating dashed border */}
          <div
            className="absolute -inset-2.5 rounded-full border-2 border-dashed border-amber-300/60 animate-spin"
            style={{ animationDuration: '8s', animationDirection: 'reverse' }}
          />

          {/* App Logo Emblem: Continuously rotating as requested by the user */}
          <div
            id="splash-rotating-logo"
            className="w-28 h-28 sm:w-32 sm:h-32 relative rounded-3xl overflow-hidden border-2 border-amber-300 shadow-2xl shadow-amber-500/40 bg-slate-950 flex items-center justify-center animate-spin"
            style={{ animationDuration: '3.5s' }}
          >
            <img
              src={brandLogoImg}
              alt="ThiBoost Logo"
              className="w-full h-full object-cover rounded-3xl"
            />
          </div>

          {/* Sparkle badge */}
          <div className="absolute -bottom-1 -right-1 w-8 h-8 rounded-full bg-amber-500 text-slate-950 flex items-center justify-center font-black shadow-lg border-2 border-slate-900">
            <Sparkles className="w-4 h-4" />
          </div>
        </div>

        {/* Brand Text */}
        <div className="space-y-1.5 pt-2">
          <div className="flex items-center justify-center gap-2">
            <h1 className="text-3xl sm:text-4xl font-black tracking-tight text-white">
              Thiboost
            </h1>
            <span className="text-3xl sm:text-4xl font-black tracking-tight text-transparent bg-clip-text bg-gradient-to-r from-amber-400 via-yellow-400 to-amber-500">
              NP
            </span>
          </div>

          <div className="flex items-center justify-center gap-1.5 text-xs text-amber-300 font-bold">
            <Zap className="w-3.5 h-3.5 text-emerald-400" />
            <span>SMM Panel #1 • Android & iPhone</span>
          </div>
        </div>

        {/* Progress Bar & Status */}
        <div className="w-full space-y-2 pt-2">
          <div className="w-full bg-slate-800/80 rounded-full h-2 p-0.5 border border-slate-700/80 overflow-hidden shadow-inner">
            <div
              className="h-full bg-gradient-to-r from-amber-400 via-indigo-500 to-emerald-400 rounded-full transition-all duration-300 ease-out"
              style={{ width: `${progress}%` }}
            />
          </div>
          <p className="text-[11px] font-medium text-slate-400 h-4 truncate">
            {statusText}
          </p>
        </div>

        {/* Skip button for fast opening */}
        <button
          type="button"
          onClick={handleSkip}
          className="text-xs text-slate-500 hover:text-white transition underline cursor-pointer pt-1"
        >
          Accéder directement →
        </button>
      </div>

      {/* Footer Security Badge */}
      <div className="absolute bottom-6 flex items-center gap-1.5 text-[11px] text-slate-500 font-medium">
        <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
        <span>Application officielle certifiée ThiBoost Cameroun 🇨🇲</span>
      </div>
    </div>
  );
};
