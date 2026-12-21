import React, { useState, useRef, useEffect } from 'react';
import { X, Send, Clock, ArrowRight, ExternalLink, PhoneCall, Eye, EyeOff, LifeBuoy } from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { IconWhatsAppExec, IconRefillShield } from './ThiBoostIcons';

interface WhatsAppFloatingButtonProps {
  phoneNumber?: string;
  onOpenTickets?: () => void;
}

export const WhatsAppFloatingButton: React.FC<WhatsAppFloatingButtonProps> = ({
  phoneNumber = '237690376452',
  onOpenTickets,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [customMsg, setCustomMsg] = useState('');
  const [showNumber, setShowNumber] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  // Close automatically when clicking/tapping outside or pressing Escape
  useEffect(() => {
    if (!isOpen) return;

    const handleOutsideClick = (event: MouseEvent | TouchEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (containerRef.current?.contains(target)) return;
      setIsOpen(false);
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('touchstart', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('touchstart', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const displayPhone = '+237 690 376 452';

  const quickTopics = [
    {
      title: 'Aide Rechargement Solde',
      desc: 'Mobile Money, Carte Visa, Orange Money, MTN MoMo',
      text: "Bonjour ThiBoost, j'ai besoin d'aide pour recharger mon compte.",
    },
    {
      title: 'Suivi de Commande',
      desc: 'Statut, livraison, démarrage rapide',
      text: "Bonjour ThiBoost, je souhaite vérifier le statut de ma commande.",
    },
    {
      title: 'Recharge Refill Garantie',
      desc: 'Réapprovisionnement gratuit sous garantie',
      text: "Bonjour ThiBoost, je sollicite un Refill sous garantie sur mon lien.",
    },
    {
      title: 'Devenir Revendeur VIP',
      desc: 'Tarifs de gros et intégration API',
      text: "Bonjour ThiBoost, j'aimerais des informations pour devenir revendeur officiel.",
    },
  ];

  const handleOpenWhatsApp = (text?: string) => {
    const messageToSend = text || customMsg.trim() || "Bonjour ThiBoost, j'aimerais avoir des informations sur vos services SMM.";
    const url = `https://wa.me/${phoneNumber}?text=${encodeURIComponent(messageToSend)}`;
    const a = document.createElement('a');
    a.href = url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setIsOpen(false);
  };

  return (
    <>
      {/* Floating Action Button (Positioned bottom-left for seamless UX alongside notifications) */}
      <div
        ref={containerRef}
        className="fixed bottom-[84px] lg:bottom-5 left-2.5 sm:left-5 z-40 flex flex-col items-start pointer-events-auto max-w-[calc(100vw-1.25rem)]"
      >
        {/* Expanded Quick Chat Card */}
        {isOpen && (
          <div className="mb-3 w-[calc(100vw-1.5rem)] max-w-[340px] sm:max-w-[360px] bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden animate-in fade-in slide-in-from-bottom-5 duration-200">
            {/* Header */}
            <div className="bg-gradient-to-r from-emerald-600 via-teal-700 to-slate-900 p-4 text-white relative">
              <button
                id="close-whatsapp-card-btn"
                onClick={() => setIsOpen(false)}
                className="absolute top-3 right-3 min-h-[36px] min-w-[36px] flex items-center justify-center text-emerald-100 hover:text-white rounded-full hover:bg-white/10 transition cursor-pointer"
                title="Fermer"
              >
                <X className="w-4 h-4" />
              </button>

              <div className="flex items-center gap-3 pr-8">
                <div className="w-11 h-11 rounded-2xl bg-white/15 backdrop-blur-xs border border-white/30 flex items-center justify-center p-1 shrink-0">
                  <BrandLogo size="sm" showText={false} />
                </div>

                <div>
                  <h3 className="font-bold text-sm text-white">Support WhatsApp ThiBoost</h3>
                  <p className="text-[11px] text-emerald-100/90 flex items-center gap-1 mt-0.5">
                    <Clock className="w-3 h-3 shrink-0" />
                    <span>Assistance officielle · 24/7</span>
                  </p>
                </div>
              </div>
            </div>

            {/* Content Body */}
            <div className="p-4 space-y-3 bg-slate-50/70 dark:bg-slate-950/60 max-h-[360px] overflow-y-auto">
              <div className="bg-white dark:bg-slate-900 p-3 rounded-2xl border border-slate-200 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-200 shadow-2xs">
                <p className="leading-relaxed">
                  <strong>Besoin d'aide ?</strong> Échangez directement sur WhatsApp avec notre équipe d'assistance pour vos commandes, paiements Mobile Money ou questions.
                </p>
                <div className="mt-2 pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                  <span>Numéro direct :</span>
                  {showNumber ? (
                    <div className="flex items-center gap-1.5">
                      <strong className="text-emerald-700 dark:text-emerald-400 font-mono tabular-nums-data">{displayPhone}</strong>
                      <button
                        type="button"
                        onClick={() => setShowNumber(false)}
                        className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 cursor-pointer"
                        title="Masquer le numéro"
                      >
                        <EyeOff className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setShowNumber(true)}
                      className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400 hover:text-emerald-800 dark:hover:text-emerald-300 flex items-center gap-1 hover:underline cursor-pointer"
                    >
                      <Eye className="w-3 h-3" />
                      <span>Découvrir le numéro</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Espace Ticket Support */}
              {onOpenTickets && (
                <button
                  id="open-tickets-from-whatsapp-btn"
                  type="button"
                  onClick={() => {
                    setIsOpen(false);
                    onOpenTickets();
                  }}
                  className="w-full min-h-[48px] text-left p-3 rounded-2xl bg-indigo-50/90 dark:bg-indigo-950/50 hover:bg-indigo-100/90 dark:hover:bg-indigo-900/60 border border-indigo-200 dark:border-indigo-800/80 transition-all flex items-center justify-between gap-2.5 group shadow-2xs cursor-pointer active:scale-[0.99]"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                      <LifeBuoy className="w-4.5 h-4.5" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold text-indigo-950 dark:text-indigo-100 truncate">
                        Espace Ticket Support
                      </div>
                      <div className="text-[11px] text-indigo-700/90 dark:text-indigo-300/90 truncate">
                        Ouvrir ou suivre un ticket d'assistance
                      </div>
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0 group-hover:translate-x-0.5 transition-transform" />
                </button>
              )}

              {/* Quick Prompt Buttons */}
              <div className="space-y-1.5">
                <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 px-1">
                  Sujets fréquents
                </div>
                {quickTopics.map((topic, i) => (
                  <button
                    key={i}
                    onClick={() => handleOpenWhatsApp(topic.text)}
                    className="w-full text-left p-2.5 rounded-xl bg-white dark:bg-slate-900 hover:bg-emerald-50/80 dark:hover:bg-emerald-950/40 border border-slate-200 dark:border-slate-800 hover:border-emerald-300 dark:hover:border-emerald-700 transition-all text-xs group flex items-center justify-between gap-2 shadow-2xs cursor-pointer"
                  >
                    <div>
                      <div className="font-bold text-slate-800 dark:text-slate-100 group-hover:text-emerald-800 dark:group-hover:text-emerald-300 text-[11px]">
                        {topic.title}
                      </div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400">
                        {topic.desc}
                      </div>
                    </div>
                    <ArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-emerald-600 dark:group-hover:text-emerald-400 shrink-0 group-hover:translate-x-0.5 transition-transform" />
                  </button>
                ))}
              </div>

              {/* Custom Input */}
              <div className="space-y-2 pt-1">
                <input
                  type="text"
                  value={customMsg}
                  onChange={(e) => setCustomMsg(e.target.value)}
                  placeholder="Ou écrivez votre message..."
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleOpenWhatsApp();
                  }}
                  className="w-full min-h-[42px] bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 text-xs rounded-xl px-3.5 py-2.5 focus:ring-2 focus:ring-emerald-500 focus:outline-none placeholder-slate-400 dark:placeholder-slate-500 shadow-2xs"
                />

                <div className="flex gap-2">
                  <button
                    id="send-whatsapp-direct-btn"
                    onClick={() => handleOpenWhatsApp()}
                    className="flex-1 min-h-[42px] py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-sm transition active:scale-95 cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>WhatsApp</span>
                    <ExternalLink className="w-3 h-3 opacity-70" />
                  </button>

                  <a
                    id="call-direct-btn"
                    href="tel:+237690376452"
                    className="min-h-[42px] py-2.5 px-3.5 rounded-xl bg-slate-900 dark:bg-slate-800 hover:bg-black dark:hover:bg-slate-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-sm transition active:scale-95 cursor-pointer"
                    title="Appeler directement par téléphone"
                  >
                    <PhoneCall className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Appel</span>
                  </a>
                </div>
              </div>

              <div className="flex items-center justify-center gap-1.5 text-[10px] text-slate-500 dark:text-slate-400 pt-1">
                <IconRefillShield className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>Assistance officielle certifiée ThiBoost</span>
              </div>
            </div>
          </div>
        )}

        {/* Main Floating Trigger Button */}
        <button
          id="floating-whatsapp-btn"
          onClick={() => setIsOpen(!isOpen)}
          className="group min-h-[44px] min-w-[44px] flex items-center gap-2.5 pl-2 pr-2 sm:pr-4 py-1.5 bg-slate-950 hover:bg-slate-900 text-white rounded-full shadow-xl shadow-slate-950/30 border border-amber-400/50 backdrop-blur-md transition-all active:scale-95 cursor-pointer"
          title="Assistance WhatsApp Directe"
          aria-label="Assistance WhatsApp Directe"
        >
          <div className="w-8 h-8 rounded-full bg-emerald-600/20 border border-emerald-400/60 flex items-center justify-center group-hover:scale-105 transition-transform shrink-0 text-emerald-400">
            <IconWhatsAppExec className="w-4.5 h-4.5" />
          </div>

          <div className="text-left leading-tight hidden sm:block">
            <div className="text-xs font-bold tracking-tight whitespace-nowrap text-white">
              WhatsApp <span className="text-amber-400">24/7</span>
            </div>
            <div className="text-[10px] text-slate-300 font-mono tabular-nums-data">
              {displayPhone}
            </div>
          </div>
        </button>
      </div>
    </>
  );
};
