import React, { useState } from 'react';
import {
  X,
  Sparkles,
  Facebook,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { SMMOrder, UserAccount } from '../types';
import { db, doc, updateDoc } from '../firebase';
import { authFetch } from '../lib/authSession';

interface FreeTrialFacebookModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: UserAccount | null;
  onTrialSuccess: (order: SMMOrder) => void;
  onOpenAuth: () => void;
}

export const FreeTrialFacebookModal: React.FC<FreeTrialFacebookModalProps> = ({
  isOpen,
  onClose,
  currentUser,
  onTrialSuccess,
  onOpenAuth,
}) => {
  const [fbLink, setFbLink] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successOrder, setSuccessOrder] = useState<SMMOrder | null>(null);

  if (!isOpen) return null;

  const handleSubmitTrial = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanLink = fbLink.trim();
    if (!cleanLink || cleanLink.length < 5) {
      setError('Veuillez entrer le lien de votre page ou profil Facebook.');
      return;
    }

    if (!cleanLink.toLowerCase().includes('facebook.com') && !cleanLink.toLowerCase().includes('fb.me') && !cleanLink.toLowerCase().includes('fb.com')) {
      setError('Le lien doit être une URL Facebook valide (ex: https://facebook.com/votrepage).');
      return;
    }

    setSubmitting(true);
    try {
      const res = await authFetch('/api/trial/facebook', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          link: cleanLink,
          userId: currentUser?.uid,
          userEmail: currentUser?.email,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Erreur lors de la réclamation du test gratuit.');
      }

      setSuccessOrder(data.order);
      confetti({
        particleCount: 150,
        spread: 90,
        origin: { y: 0.6 },
      });

      // Update Firestore if user logged in
      if (currentUser?.uid) {
        const userRef = doc(db, 'users', currentUser.uid);
        updateDoc(userRef, { hasClaimedFbTrial: true }).catch(() => {});
      }

      onTrialSuccess(data.order);
    } catch (err: any) {
      setError(err.message || 'Impossible de réclamer l’essai gratuit actuellement.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 bg-slate-950/75 backdrop-blur-sm z-50 flex items-center justify-center p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-lg w-full max-h-[92vh] overflow-y-auto shadow-2xl p-5 sm:p-6 space-y-5 text-slate-800 dark:text-slate-100 animate-in fade-in zoom-in-95 duration-150 relative"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Close Button */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Fermer"
          className="absolute right-4 top-4 text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 transition cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Modal Header */}
        <div className="flex items-center gap-3 pr-10">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-blue-600 to-indigo-600 flex items-center justify-center text-white shadow-md shadow-blue-500/20 shrink-0">
            <Facebook className="w-7 h-7" />
          </div>
          <div className="min-w-0">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-300 border border-amber-300 dark:border-amber-800 text-[10px] font-black uppercase tracking-wider mb-1">
              <Sparkles className="w-3 h-3 text-amber-600 dark:text-amber-400" />
              <span>Cadeau de Bienvenue 100% Offert</span>
            </div>
            <h2 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white leading-tight">
              Bonus : 10 Followers Facebook Offerts
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">Facebook Followers HQ Low Drop • Offre Découverte</p>
          </div>
        </div>

        {/* Success View */}
        {successOrder ? (
          <div className="py-4 space-y-4 text-center">
            <div className="w-16 h-16 bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 rounded-full flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-10 h-10" />
            </div>

            <div>
              <h3 className="text-lg font-black text-slate-900 dark:text-white">
                Commande de Bonus Envoyée avec Succès !
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-sm mx-auto">
                Vos <strong>10 Followers Facebook</strong> sont en cours d'acheminement automatique en toute sécurité.
              </p>
            </div>

            <div className="bg-slate-50 dark:bg-slate-800/70 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 text-left text-xs space-y-2">
              <div className="flex justify-between text-slate-600 dark:text-slate-300">
                <span>Numéro de commande :</span>
                <span className="font-mono font-bold text-slate-900 dark:text-white tabular-nums-data">{successOrder.id}</span>
              </div>
              <div className="flex justify-between text-slate-600 dark:text-slate-300">
                <span>Service :</span>
                <span className="font-bold text-slate-900 dark:text-white">{successOrder.serviceName?.replace(/\s*\([#\d]+\)/g, '') || 'Facebook Followers'}</span>
              </div>
              <div className="flex justify-between text-slate-600 dark:text-slate-300">
                <span>Quantité offerte :</span>
                <span className="font-bold text-emerald-700 dark:text-emerald-400">10 Abonnés Facebook (Cadeau Offert)</span>
              </div>
              <div className="flex justify-between text-slate-600 dark:text-slate-300">
                <span>Coût :</span>
                <span className="font-black text-emerald-600 dark:text-emerald-400 tabular-nums-data">0.00 $ USD (100% Gratuit)</span>
              </div>
              <div className="flex justify-between text-slate-600 dark:text-slate-300 items-center">
                <span>Statut :</span>
                <span className="px-2 py-0.5 bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 font-bold rounded border border-amber-200 dark:border-amber-800">
                  {successOrder.status}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="w-full min-h-[44px] py-3 bg-slate-900 dark:bg-indigo-600 hover:bg-black dark:hover:bg-indigo-700 text-white font-bold text-xs rounded-xl transition cursor-pointer"
            >
              Fermer et Voir mes Commandes
            </button>
          </div>
        ) : (
          /* Form View */
          !currentUser ? (
            <div className="space-y-4 py-2 text-center">
              <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 p-4 rounded-2xl text-left space-y-2">
                <div className="flex items-center gap-2 text-amber-900 dark:text-amber-300 font-bold text-xs">
                  <Sparkles className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                  <span>Inscription Requise pour Réclamer le Cadeau</span>
                </div>
                <p className="text-xs text-amber-800 dark:text-amber-200/90 leading-relaxed">
                  L'offre d'essai gratuit de <strong>10 Followers Facebook</strong> est réservée aux nouveaux comptes inscrits. Créez votre compte en 10 secondes pour débloquer immédiatement votre cadeau de bienvenue !
                </p>
              </div>

              <button
                type="button"
                onClick={onOpenAuth}
                className="w-full min-h-[44px] py-3.5 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-black text-xs sm:text-sm rounded-xl shadow-md flex items-center justify-center gap-2 transition active:scale-95 cursor-pointer"
              >
                <Sparkles className="w-4 h-4 text-amber-300" />
                <span>Créer un Compte & Réclamer mes Followers</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                100% Gratuit • Aucun mot de passe Facebook requis • Une seule fois par utilisateur
              </p>
            </div>
          ) : (
          <form onSubmit={handleSubmitTrial} className="space-y-4">
            <div className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed bg-blue-50/70 dark:bg-blue-950/40 p-3.5 rounded-2xl border border-blue-200 dark:border-blue-800/70 space-y-2">
              <p>
                Découvrez la rapidité et la fiabilité de <strong>ThiBoost</strong> en toute sérénité ! Entrez le lien public de votre profil ou page Facebook pour recevoir <strong>10 abonnés gratuits</strong>.
              </p>
              <div className="flex items-center gap-1.5 text-blue-900 dark:text-blue-200 font-medium text-[11px]">
                <ShieldCheck className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                <span><strong>100% Sécurisé :</strong> Aucun mot de passe requis, aucun accès à votre compte demandé, confidentialité totale.</span>
              </div>
            </div>

            {error && (
              <div className="p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 rounded-xl text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-600 dark:text-rose-400" />
                <span>{error}</span>
              </div>
            )}

            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                Lien public de votre Profil ou Page Facebook :
              </label>
              <div className="relative">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 font-bold text-xs">
                  https://
                </span>
                <input
                  type="text"
                  placeholder="facebook.com/votrepage_ou_profil"
                  value={fbLink}
                  onChange={(e) => setFbLink(e.target.value)}
                  className="w-full min-h-[44px] bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-xs font-semibold rounded-xl pl-18 pr-3.5 py-3 focus:ring-2 focus:ring-blue-500 focus:outline-none focus:bg-white dark:focus:bg-slate-900 transition"
                />
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Exemple : https://facebook.com/mon.profil ou https://facebook.com/ma_page_officielle
              </p>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex items-center justify-between text-xs">
              <div className="flex items-center gap-2">
                <Zap className="w-4 h-4 text-amber-500" />
                <span className="font-bold text-slate-700 dark:text-slate-300">Quantité d'essai offerte :</span>
              </div>
              <span className="font-black text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/60 px-2 py-0.5 rounded border border-blue-200 dark:border-blue-800 tabular-nums-data">
                10 Followers (0.00$)
              </span>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[44px] py-3.5 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-bold text-xs rounded-xl shadow-md flex items-center justify-center gap-2 transition active:scale-95 cursor-pointer disabled:opacity-50"
            >
              {submitting ? (
                <>
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  <span>Envoi de la commande de test...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4 text-amber-300" />
                  <span>Recevoir mes 10 Followers Gratuits</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>

            <div className="text-[11px] text-slate-500 dark:text-slate-400 text-center flex items-center justify-center gap-1.5 pt-1">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>Sans engagement, sans carte bancaire et sans mot de passe requis.</span>
            </div>
          </form>
          )
        )}
      </div>
    </div>
  );
};
