import React, { useState, useEffect, useCallback } from 'react';
import {
  Mail,
  Send,
  Trash2,
  Star,
  RefreshCw,
  Search,
  Inbox,
  AlertCircle,
  CheckCircle2,
  Clock,
  Sparkles,
  User as UserIcon,
  LogOut,
  ChevronRight,
  Reply,
  ShieldCheck,
  FileText,
  Filter,
  Check,
  X,
  ExternalLink,
} from 'lucide-react';
import {
  GMAIL_SCOPES,
  connectGmail,
  disconnectGmail,
  isGmailConnected,
  fetchGmailProfile,
  listGmailMessages,
  getGmailMessageDetail,
  sendGmailMessage,
  trashGmailMessage,
  toggleMessageStar,
  markMessageAsRead,
  markMessageAsUnread,
  type GmailProfile,
  type GmailMessageSummary,
  type GmailMessageDetail,
  type SendEmailPayload,
} from '../services/gmailService';
import { Currency, UserAccount } from '../types';
import { authFetch } from '../lib/authSession';
import { sanitizeEmailHtml } from '../lib/urlSafety';

interface GmailTabProps {
  currentUser?: UserAccount | null;
  currency?: Currency;
  isDark?: boolean;
}

type GmailFolder = 'INBOX' | 'SENT' | 'STARRED' | 'DRAFT' | 'TRASH';

export const GmailTab: React.FC<GmailTabProps> = ({
  currentUser,
  currency = 'XAF',
  isDark = true,
}) => {
  // Connection state
  const [isConnected, setIsConnected] = useState<boolean>(isGmailConnected());
  const [isConnecting, setIsConnecting] = useState<boolean>(false);
  const [profile, setProfile] = useState<GmailProfile | null>(null);

  // Email listing state
  const [currentFolder, setCurrentFolder] = useState<GmailFolder>('INBOX');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [activeFilterQuery, setActiveFilterQuery] = useState<string>('');
  const [messages, setMessages] = useState<GmailMessageSummary[]>([]);
  const [loadingMessages, setLoadingMessages] = useState<boolean>(false);
  const [selectedMessage, setSelectedMessage] = useState<GmailMessageDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState<boolean>(false);

  // Compose modal state
  const [isComposeOpen, setIsComposeOpen] = useState<boolean>(false);
  const [composeTo, setComposeTo] = useState<string>('');
  const [composeSubject, setComposeSubject] = useState<string>('');
  const [composeBody, setComposeBody] = useState<string>('');
  const [isSending, setIsSending] = useState<boolean>(false);
  const [aiGenerating, setAiGenerating] = useState<boolean>(false);

  // Mandatory confirmation dialogs
  const [showSendConfirmModal, setShowSendConfirmModal] = useState<boolean>(false);
  const [showDeleteConfirmModal, setShowDeleteConfirmModal] = useState<boolean>(false);
  const [messageToDeleteId, setMessageToDeleteId] = useState<string | null>(null);

  // Status feedback
  const [toastMessage, setToastMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const showToast = (type: 'success' | 'error', text: string) => {
    setToastMessage({ type, text });
    setTimeout(() => {
      setToastMessage(null);
    }, 4000);
  };

  // Check initial connection and load profile
  useEffect(() => {
    if (isGmailConnected()) {
      setIsConnected(true);
      fetchGmailProfile()
        .then((p) => setProfile(p))
        .catch(() => {
          setIsConnected(false);
        });
    }
  }, []);

  // Fetch messages for current folder / filter
  const loadMessages = useCallback(async (folder: GmailFolder, customQuery: string = '') => {
    setLoadingMessages(true);
    setSelectedMessage(null);
    try {
      let labelIds: string[] = [];
      if (folder === 'INBOX') labelIds = ['INBOX'];
      else if (folder === 'SENT') labelIds = ['SENT'];
      else if (folder === 'STARRED') labelIds = ['STARRED'];
      else if (folder === 'DRAFT') labelIds = ['DRAFT'];
      else if (folder === 'TRASH') labelIds = ['TRASH'];

      const result = await listGmailMessages({
        labelIds: labelIds.length > 0 ? labelIds : undefined,
        q: customQuery || undefined,
        maxResults: 20,
      });

      setMessages(result.messages);
    } catch (err: any) {
      console.error('Erreur chargement emails:', err);
      showToast('error', err.message || 'Impossible de récupérer les emails.');
    } finally {
      setLoadingMessages(false);
    }
  }, []);

  useEffect(() => {
    if (isConnected) {
      loadMessages(currentFolder, activeFilterQuery);
    }
  }, [isConnected, currentFolder, activeFilterQuery, loadMessages]);

  // Connect via Google OAuth
  const handleConnectGmail = async () => {
    setIsConnecting(true);
    try {
      const { user } = await connectGmail();
      setIsConnected(true);
      const prof = await fetchGmailProfile();
      setProfile(prof);
      showToast('success', `Compte Gmail connecté avec succès (${prof.emailAddress || user.email}) !`);
      loadMessages('INBOX');
    } catch (err: any) {
      console.error('Erreur lors de la connexion:', err);
      if (err.code !== 'auth/popup-closed-by-user') {
        showToast('error', err.message || 'La connexion à Gmail a échoué. Veuillez réessayer.');
      }
    } finally {
      setIsConnecting(false);
    }
  };

  const handleDisconnect = () => {
    disconnectGmail();
    setIsConnected(false);
    setProfile(null);
    setMessages([]);
    setSelectedMessage(null);
    showToast('success', 'Déconnexion de Gmail effectuée.');
  };

  // View message details
  const handleSelectMessage = async (msg: GmailMessageSummary) => {
    setLoadingDetail(true);
    try {
      const detail = await getGmailMessageDetail(msg.id);
      setSelectedMessage(detail);
      // Mark as read in UI & API if it was unread
      if (msg.isUnread) {
        await markMessageAsRead(msg.id);
        setMessages((prev) =>
          prev.map((m) => (m.id === msg.id ? { ...m, isUnread: false } : m))
        );
      }
    } catch (err: any) {
      console.error('Erreur lecture message:', err);
      showToast('error', "Impossible d'afficher le contenu complet du message.");
    } finally {
      setLoadingDetail(false);
    }
  };

  // Toggle star
  const handleToggleStar = async (e: React.MouseEvent, msgId: string, currentStarred: boolean) => {
    e.stopPropagation();
    try {
      await toggleMessageStar(msgId, currentStarred);
      setMessages((prev) =>
        prev.map((m) => (m.id === msgId ? { ...m, isStarred: !currentStarred } : m))
      );
      if (selectedMessage && selectedMessage.id === msgId) {
        setSelectedMessage({ ...selectedMessage, isStarred: !currentStarred });
      }
    } catch (err) {
      console.error('Erreur étoile:', err);
    }
  };

  // Request deletion (Mandatory confirmation dialog)
  const handlePromptDelete = (e: React.MouseEvent, msgId: string) => {
    e.stopPropagation();
    setMessageToDeleteId(msgId);
    setShowDeleteConfirmModal(true);
  };

  // Execute deletion after confirmation
  const handleConfirmDelete = async () => {
    if (!messageToDeleteId) return;
    try {
      await trashGmailMessage(messageToDeleteId);
      setMessages((prev) => prev.filter((m) => m.id !== messageToDeleteId));
      if (selectedMessage?.id === messageToDeleteId) {
        setSelectedMessage(null);
      }
      showToast('success', 'Email déplacé vers la corbeille Gmail.');
    } catch (err: any) {
      console.error('Erreur corbeille:', err);
      showToast('error', err.message || 'Échec du déplacement vers la corbeille.');
    } finally {
      setShowDeleteConfirmModal(false);
      setMessageToDeleteId(null);
    }
  };

  // Apply quick smart filters
  const handleApplyQuickFilter = (query: string) => {
    setActiveFilterQuery(query);
    setSearchQuery(query);
  };

  // Execute search
  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setActiveFilterQuery(searchQuery);
  };

  // Templates pre-filler for composer
  const handleSelectTemplate = (type: string) => {
    if (type === 'order') {
      setComposeSubject('Confirmation & Détails de Commande ThiBoost');
      setComposeBody(
        `<p>Bonjour cher(e) client(e),</p>
<p>Nous vous remercions pour votre commande sur <strong>ThiBoost Africa</strong>.</p>
<p>Votre demande est actuellement en cours de traitement par notre infrastructure à haute vitesse.</p>
<br>
<p><strong>Garanties incluses :</strong></p>
<ul>
  <li>Démarrage rapide & stable</li>
  <li>Bouton Refill disponible depuis votre tableau de bord</li>
  <li>Support client 24/7</li>
</ul>
<br>
<p>Cordialement,<br>L'équipe Thiboost NP 🚀</p>`
      );
    } else if (type === 'payment') {
      setComposeSubject('Reçu de Paiement & Recharge de Portefeuille ThiBoost');
      setComposeBody(
        `<p>Bonjour,</p>
<p>Nous confirmons la bonne réception de votre transaction Mobile Money (Orange Money / MTN MoMo).</p>
<p>Votre solde ThiBoost a été crédité avec succès.</p>
<p>Vous pouvez dès à présent lancer vos campagnes de visibilité sur TikTok, Facebook, Instagram et YouTube.</p>
<br>
<p>Merci pour votre confiance !<br>Service Comptabilité ThiBoost</p>`
      );
    } else if (type === 'support') {
      setComposeSubject('Assistance Clientèle ThiBoost - Suivi de votre ticket');
      setComposeBody(
        `<p>Bonjour,</p>
<p>Notre équipe technique a bien pris note de votre demande concernant votre compte.</p>
<p>Veuillez nous transmettre l'identifiant de votre commande (#ID) ainsi que le lien public de votre profil afin d'effectuer une vérification immédiate.</p>
<br>
<p>Bien à vous,<br>Le Support Dédié ThiBoost 24/7</p>`
      );
    } else if (type === 'collab') {
      setComposeSubject('Proposition de Partenariat & Visibilité avec ThiBoost Africa');
      setComposeBody(
        `<p>Bonjour,</p>
<p>Nous suivons votre contenu avec beaucoup d'attention sur les réseaux sociaux et apprécions l'engagement de votre communauté.</p>
<p>Nous aimerions vous proposer une collaboration exclusive avec <strong>ThiBoost</strong>, incluant des crédits de boosting offerts et une commission de 10% sur le programme d'affiliation.</p>
<p>Seriez-vous ouvert(e) à en discuter ?</p>
<br>
<p>Chaleureusement,<br>L'équipe Marketing ThiBoost</p>`
      );
    }
  };

  // AI draft generator using Gemini
  const handleGenerateAiEmail = async () => {
    if (!composeSubject && !composeTo) {
      showToast('error', 'Veuillez au moins spécifier un sujet ou un contexte avant de générer avec ThiBoost IA.');
      return;
    }
    setAiGenerating(true);
    try {
      const response = await authFetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: `Rédige un email professionnel, poli, clair et percutant en français.
Sujet de l'email : "${composeSubject || 'Message important ThiBoost'}"
Destinataire : "${composeTo || 'Client'}"
Contexte : Plateforme SMM ThiBoost Africa.
Fournis directement le corps de l'email au format HTML propre (<p>, <strong>, etc.) sans balises markdown de code.`,
          chatHistory: [],
        }),
      });

      if (!response.ok) {
        throw new Error('Erreur de communication avec le serveur IA');
      }

      const data = await response.json();
      const generatedText = data.text || '';
      // Clean any potential markdown wrappers
      const cleaned = generatedText.replace(/```html/gi, '').replace(/```/g, '').trim();
      setComposeBody(cleaned);
      showToast('success', 'Email rédigé avec succès par ThiBoost IA !');
    } catch (err: any) {
      console.error('Erreur IA rédaction:', err);
      showToast('error', "Échec de la génération automatique avec l'IA.");
    } finally {
      setAiGenerating(false);
    }
  };

  // Prompt Send Email (Mandatory confirmation dialog)
  const handlePromptSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!composeTo.trim()) {
      showToast('error', 'Veuillez saisir un destinataire.');
      return;
    }
    if (!composeSubject.trim()) {
      showToast('error', 'Veuillez saisir un objet pour votre email.');
      return;
    }
    setShowSendConfirmModal(true);
  };

  // Confirm and actually send email via Gmail API
  const handleConfirmSend = async () => {
    setIsSending(true);
    try {
      const payload: SendEmailPayload = {
        to: composeTo.trim(),
        subject: composeSubject.trim(),
        body: composeBody,
        isHtml: true,
      };

      await sendGmailMessage(payload);
      showToast('success', `Email envoyé avec succès à ${composeTo} !`);
      setIsComposeOpen(false);
      setShowSendConfirmModal(false);
      setComposeTo('');
      setComposeSubject('');
      setComposeBody('');
      // Reload sent folder if on sent
      if (currentFolder === 'SENT') {
        loadMessages('SENT');
      }
    } catch (err: any) {
      console.error('Erreur envoi Gmail:', err);
      showToast('error', err.message || "Échec lors de l'envoi de l'email via Gmail.");
    } finally {
      setIsSending(false);
      setShowSendConfirmModal(false);
    }
  };

  // Reply to selected message
  const handleReply = () => {
    if (!selectedMessage) return;
    const recipient = selectedMessage.from || '';
    // Extract raw email from format "Name <email@example.com>"
    const emailMatch = recipient.match(/<([^>]+)>/) || [null, recipient];
    setComposeTo(emailMatch[1] || recipient);
    const prevSub = selectedMessage.subject || '';
    setComposeSubject(prevSub.toLowerCase().startsWith('re:') ? prevSub : `Re: ${prevSub}`);
    setComposeBody(
      `<br><br><hr><p><em>Le ${selectedMessage.date || 'date inconnue'}, ${selectedMessage.from} a écrit :</em></p><blockquote>${selectedMessage.bodyHtml || selectedMessage.bodyText || selectedMessage.snippet}</blockquote>`
    );
    setIsComposeOpen(true);
  };

  return (
    <div id="gmail-hub-container" className="space-y-4 animate-in fade-in duration-200">
      {/* Toast notification */}
      {toastMessage && (
        <div
          id="gmail-toast"
          className={`fixed top-16 right-4 z-50 px-4 py-3 rounded-2xl shadow-xl border flex items-center gap-2 text-sm font-semibold transition-all ${
            toastMessage.type === 'success'
              ? 'bg-emerald-50 text-emerald-900 border-emerald-300 dark:bg-emerald-950 dark:text-emerald-100 dark:border-emerald-700'
              : 'bg-rose-50 text-rose-900 border-rose-300 dark:bg-rose-950 dark:text-rose-100 dark:border-rose-700'
          }`}
        >
          {toastMessage.type === 'success' ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
          ) : (
            <AlertCircle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0" />
          )}
          <span>{toastMessage.text}</span>
        </div>
      )}

      {/* Main Glassmorphic Header Card */}
      <div className="bg-white/80 dark:bg-slate-900/80 backdrop-blur-md rounded-2xl p-4 sm:p-6 border border-slate-200 dark:border-slate-800 shadow-sm">
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-red-500 to-rose-600 flex items-center justify-center text-white shadow-md shadow-red-500/20 shrink-0">
              <Mail className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight">
                  Messagerie Gmail ThiBoost
                </h1>
                <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-red-100 dark:bg-red-950/80 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-800">
                  Google Workspace
                </span>
              </div>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                Consultez vos emails, envoyez des notifications de commande et répondez avec ThiBoost IA en toute sécurité.
              </p>
            </div>
          </div>

          {/* Connect / User status header controls */}
          <div className="flex items-center gap-2.5 w-full md:w-auto justify-between md:justify-end">
            {isConnected ? (
              <div className="flex items-center gap-2 bg-slate-100 dark:bg-slate-800 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs">
                <div className="w-2.5 h-2.5 rounded-full bg-emerald-500 shrink-0" />
                <div className="max-w-[170px] sm:max-w-[220px] truncate font-bold text-slate-800 dark:text-slate-200">
                  {profile?.emailAddress || currentUser?.email || 'Gmail Connecté'}
                </div>
                <button
                  id="gmail-btn-disconnect"
                  onClick={handleDisconnect}
                  title="Déconnecter Gmail"
                  className="p-1 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg text-slate-500 hover:text-rose-600 dark:hover:text-rose-400 transition cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : null}

            {isConnected && (
              <button
                id="gmail-btn-compose"
                onClick={() => {
                  setComposeTo('');
                  setComposeSubject('');
                  setComposeBody('');
                  setIsComposeOpen(true);
                }}
                className="flex items-center gap-2 px-3.5 sm:px-4 py-2 bg-gradient-to-r from-red-600 to-rose-600 hover:from-red-500 hover:to-rose-500 text-white text-xs sm:text-sm font-bold rounded-xl shadow-sm transition cursor-pointer shrink-0"
              >
                <Send className="w-4 h-4" />
                <span>Nouveau Message</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* When NOT connected: Official Sign In with Google presentation card */}
      {!isConnected ? (
        <div
          id="gmail-auth-card"
          className="bg-white/90 dark:bg-slate-900/90 backdrop-blur-md rounded-2xl p-6 sm:p-10 border border-slate-200 dark:border-slate-800 shadow-md text-center max-w-2xl mx-auto space-y-6"
        >
          <div className="w-16 h-16 rounded-3xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 mx-auto flex items-center justify-center text-red-600 dark:text-red-400 shadow-inner">
            <Mail className="w-8 h-8" />
          </div>

          <div className="space-y-2">
            <h2 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white">
              Connectez votre compte Gmail
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 max-w-lg mx-auto leading-relaxed">
              Pour consulter vos emails, suivre vos commandes ou envoyer des messages directement depuis la plateforme, connectez votre compte Google en toute sécurité.
            </p>
          </div>

          {/* Official Google Identity Services Sign In Button */}
          <div className="flex flex-col items-center justify-center pt-2">
            <button
              id="gmail-signin-btn"
              onClick={handleConnectGmail}
              disabled={isConnecting}
              className="group relative inline-flex items-center justify-center gap-3 px-6 py-3.5 bg-white hover:bg-slate-50 text-slate-800 font-bold text-sm sm:text-base rounded-xl border border-slate-300 shadow-sm hover:shadow-md transition-all duration-200 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isConnecting ? (
                <RefreshCw className="w-5 h-5 text-indigo-600 animate-spin" />
              ) : (
                <svg
                  className="w-5 h-5 shrink-0"
                  viewBox="0 0 48 48"
                  xmlns="http://www.w3.org/2000/svg"
                >
                  <path
                    fill="#EA4335"
                    d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                  />
                  <path
                    fill="#4285F4"
                    d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                  />
                  <path
                    fill="#34A853"
                    d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                  />
                </svg>
              )}
              <span>{isConnecting ? 'Connexion à Google en cours...' : 'Se connecter avec Google'}</span>
            </button>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 mt-3 flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
              Accès protégé avec autorisations Gmail explicites (lecture, composition, envoi contrôlé)
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-4 border-t border-slate-100 dark:border-slate-800 text-left text-xs">
            <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700">
              <div className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5 mb-1">
                <Check className="w-3.5 h-3.5 text-emerald-500" />
                Lecture de la boîte
              </div>
              <p className="text-slate-500 dark:text-slate-400">
                Consultez vos messages entrants et filtrages automatiques pour ThiBoost.
              </p>
            </div>
            <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700">
              <div className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5 mb-1">
                <Sparkles className="w-3.5 h-3.5 text-indigo-500" />
                Rédaction avec ThiBoost IA
              </div>
              <p className="text-slate-500 dark:text-slate-400">
                L'IA génère des réponses rapides et des propositions de partenariat sur mesure.
              </p>
            </div>
            <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700">
              <div className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5 mb-1">
                <ShieldCheck className="w-3.5 h-3.5 text-red-500" />
                Contrôle Total & Sécurité
              </div>
              <p className="text-slate-500 dark:text-slate-400">
                Chaque envoi d'email nécessite une confirmation explicite de votre part.
              </p>
            </div>
          </div>
        </div>
      ) : (
        /* CONNECTED VIEW: EMAIL HUB */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Left Column: Folders & Quick Filters */}
          <div className="lg:col-span-3 space-y-3">
            {/* Folder Navigation */}
            <div className="bg-white/80 dark:bg-slate-900/80 backdrop-blur-md rounded-2xl p-3 border border-slate-200 dark:border-slate-800 shadow-sm space-y-1">
              {[
                { id: 'INBOX' as GmailFolder, label: 'Boîte de réception', icon: Inbox },
                { id: 'SENT' as GmailFolder, label: 'Messages envoyés', icon: Send },
                { id: 'STARRED' as GmailFolder, label: 'Messages suivis', icon: Star },
                { id: 'DRAFT' as GmailFolder, label: 'Brouillons', icon: FileText },
                { id: 'TRASH' as GmailFolder, label: 'Corbeille', icon: Trash2 },
              ].map((f) => {
                const Icon = f.icon;
                const isActive = currentFolder === f.id && !activeFilterQuery;
                return (
                  <button
                    key={f.id}
                    id={`gmail-folder-${f.id.toLowerCase()}`}
                    onClick={() => {
                      setCurrentFolder(f.id);
                      setActiveFilterQuery('');
                      setSearchQuery('');
                    }}
                    className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition cursor-pointer ${
                      isActive
                        ? 'bg-red-50 dark:bg-red-950/60 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-800/60'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/80'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <Icon
                        className={`w-4 h-4 ${
                          isActive ? 'text-red-600 dark:text-red-400' : 'text-slate-400'
                        }`}
                      />
                      <span>{f.label}</span>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Smart Preset Filters for ThiBoost */}
            <div className="bg-white/80 dark:bg-slate-900/80 backdrop-blur-md rounded-2xl p-3 border border-slate-200 dark:border-slate-800 shadow-sm space-y-2">
              <div className="text-[11px] font-black uppercase text-slate-400 dark:text-slate-500 tracking-wider px-2 flex items-center gap-1.5">
                <Filter className="w-3 h-3" />
                <span>Filtres Intelligents</span>
              </div>
              <div className="space-y-1">
                {[
                  { label: 'Tous les messages', query: '' },
                  { label: 'Non lus', query: 'is:unread' },
                  { label: 'Commandes ThiBoost', query: 'ThiBoost OR commande OR order' },
                  { label: 'Reçus Mobile Money', query: 'Orange OR MoMo OR Wave OR reçu OR transfert' },
                  { label: 'Support & Tickets', query: 'support OR problème OR aide' },
                ].map((item, idx) => (
                  <button
                    key={idx}
                    onClick={() => handleApplyQuickFilter(item.query)}
                    className={`w-full text-left px-3 py-2 rounded-xl text-xs font-semibold transition cursor-pointer flex items-center justify-between ${
                      activeFilterQuery === item.query
                        ? 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800'
                        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    <span>{item.label}</span>
                    {activeFilterQuery === item.query && <Check className="w-3 h-3 text-indigo-600" />}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Right Column: Search bar, Message List or Detail View */}
          <div className="lg:col-span-9 space-y-3">
            {/* Search & Actions Bar */}
            <div className="bg-white/80 dark:bg-slate-900/80 backdrop-blur-md rounded-2xl p-3 border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col sm:flex-row items-center justify-between gap-2.5">
              <form onSubmit={handleSearchSubmit} className="relative w-full sm:max-w-md">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Rechercher dans Gmail (expéditeur, sujet, mot-clé)..."
                  className="w-full pl-9 pr-8 py-2 bg-slate-100 dark:bg-slate-800/80 rounded-xl text-xs text-slate-800 dark:text-slate-200 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-red-500/50 border border-transparent focus:border-red-500/30"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setActiveFilterQuery('');
                    }}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </form>

              <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
                <button
                  id="gmail-btn-refresh"
                  onClick={() => loadMessages(currentFolder, activeFilterQuery)}
                  disabled={loadingMessages}
                  className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition cursor-pointer disabled:opacity-50"
                  title="Actualiser la boîte"
                >
                  <RefreshCw className={`w-4 h-4 ${loadingMessages ? 'animate-spin text-red-500' : ''}`} />
                </button>
                {selectedMessage && (
                  <button
                    onClick={() => setSelectedMessage(null)}
                    className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-bold transition cursor-pointer"
                  >
                    ← Retour à la liste
                  </button>
                )}
              </div>
            </div>

            {/* View Area: Either Message Detail or Message List */}
            {selectedMessage ? (
              /* MESSAGE DETAIL VIEW */
              <div className="bg-white/80 dark:bg-slate-900/80 backdrop-blur-md rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
                  <div>
                    <h2 className="text-base sm:text-xl font-bold text-slate-900 dark:text-white">
                      {selectedMessage.subject}
                    </h2>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mt-1">
                      <span className="font-semibold text-slate-800 dark:text-slate-200">
                        De : {selectedMessage.from}
                      </span>
                      <span>•</span>
                      <span>{selectedMessage.date}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={(e) => handleToggleStar(e, selectedMessage.id, Boolean(selectedMessage.isStarred))}
                      className={`p-2 rounded-xl border transition cursor-pointer ${
                        selectedMessage.isStarred
                          ? 'bg-amber-50 dark:bg-amber-950/50 border-amber-300 text-amber-500'
                          : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-400 hover:text-amber-500'
                      }`}
                      title="Suivre avec étoile"
                    >
                      <Star className="w-4 h-4 fill-current" />
                    </button>
                    <button
                      onClick={handleReply}
                      className="flex items-center gap-1.5 px-3 py-2 bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 rounded-xl text-xs font-bold transition cursor-pointer"
                    >
                      <Reply className="w-4 h-4" />
                      <span>Répondre</span>
                    </button>
                    <button
                      onClick={(e) => handlePromptDelete(e, selectedMessage.id)}
                      className="p-2 bg-rose-50 dark:bg-rose-950/60 hover:bg-rose-100 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-800 rounded-xl transition cursor-pointer"
                      title="Supprimer (Déplacer à la corbeille)"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Email Body */}
                <div className="py-2 text-sm text-slate-800 dark:text-slate-200 leading-relaxed overflow-x-auto">
                  {selectedMessage.bodyHtml ? (
                    <iframe
                      sandbox=""
                      referrerPolicy="no-referrer"
                      srcDoc={sanitizeEmailHtml(selectedMessage.bodyHtml)}
                      title="Contenu de l'email"
                      className="w-full min-h-[340px] bg-white rounded-xl border border-slate-200 dark:border-slate-700"
                    />
                  ) : selectedMessage.bodyText ? (
                    <pre className="whitespace-pre-wrap font-sans text-xs sm:text-sm">
                      {selectedMessage.bodyText}
                    </pre>
                  ) : (
                    <p className="text-slate-500 italic">{selectedMessage.snippet || '(Aucun contenu)'}</p>
                  )}
                </div>

                {/* Quick Reply Bar */}
                <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex justify-end">
                  <button
                    onClick={handleReply}
                    className="flex items-center gap-2 px-4 py-2 bg-red-600 hover:bg-red-500 text-white font-bold text-xs rounded-xl shadow-xs transition cursor-pointer"
                  >
                    <Reply className="w-4 h-4" />
                    <span>Répondre à cet expéditeur</span>
                  </button>
                </div>
              </div>
            ) : (
              /* MESSAGE LIST VIEW */
              <div className="bg-white/80 dark:bg-slate-900/80 backdrop-blur-md rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
                {loadingMessages ? (
                  <div className="py-16 text-center space-y-3">
                    <RefreshCw className="w-8 h-8 text-red-500 animate-spin mx-auto" />
                    <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                      Chargement de vos emails Gmail...
                    </p>
                  </div>
                ) : messages.length === 0 ? (
                  <div className="py-16 text-center space-y-3 px-4">
                    <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-slate-800 mx-auto flex items-center justify-center text-slate-400">
                      <Inbox className="w-6 h-6" />
                    </div>
                    <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">
                      Aucun message trouvé
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                      {activeFilterQuery
                        ? `Aucun résultat pour le filtre "${activeFilterQuery}".`
                        : 'Ce dossier Gmail est actuellement vide.'}
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {messages.map((msg) => (
                      <div
                        key={msg.id}
                        id={`gmail-msg-${msg.id}`}
                        onClick={() => handleSelectMessage(msg)}
                        className={`p-3.5 sm:p-4 flex items-center gap-3 transition cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/60 ${
                          msg.isUnread
                            ? 'bg-red-50/30 dark:bg-red-950/20 font-bold text-slate-900 dark:text-white'
                            : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {/* Star Icon */}
                        <button
                          onClick={(e) => handleToggleStar(e, msg.id, Boolean(msg.isStarred))}
                          className={`p-1 rounded-lg transition cursor-pointer shrink-0 ${
                            msg.isStarred
                              ? 'text-amber-500'
                              : 'text-slate-300 dark:text-slate-600 hover:text-amber-400'
                          }`}
                        >
                          <Star className="w-4 h-4 fill-current" />
                        </button>

                        {/* Unread indicator dot */}
                        {msg.isUnread && (
                          <div className="w-2 h-2 rounded-full bg-red-600 shrink-0" />
                        )}

                        {/* Sender & Subject snippet */}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs sm:text-sm font-bold truncate max-w-[140px] sm:max-w-[220px]">
                              {msg.from?.replace(/<.*>/, '').trim() || msg.from || '(Sans expéditeur)'}
                            </span>
                            <span className="text-[10px] text-slate-400 shrink-0">
                              {msg.date?.slice(0, 16) || ''}
                            </span>
                          </div>
                          <div className="text-xs text-slate-800 dark:text-slate-200 truncate mt-0.5">
                            {msg.subject}
                          </div>
                          <div className="text-[11px] text-slate-400 dark:text-slate-500 truncate mt-0.5">
                            {msg.snippet}
                          </div>
                        </div>

                        {/* Delete action button */}
                        <button
                          onClick={(e) => handlePromptDelete(e, msg.id)}
                          className="p-1.5 text-slate-300 hover:text-rose-600 dark:text-slate-600 dark:hover:text-rose-400 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40 transition cursor-pointer shrink-0"
                          title="Supprimer l'email"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================================== */}
      {/* COMPOSE EMAIL MODAL WITH AI INTEGRATION    */}
      {/* ========================================== */}
      {isComposeOpen && (
        <div
          id="gmail-compose-modal"
          onClick={() => setIsComposeOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/70 backdrop-blur-xs animate-in fade-in duration-150"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-slate-900 rounded-2xl w-full max-w-2xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
          >
            {/* Modal Header */}
            <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-800/60">
              <div className="flex items-center gap-2">
                <Send className="w-4 h-4 text-red-600" />
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Rédiger un email Gmail
                </h3>
              </div>
              <button
                onClick={() => setIsComposeOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Smart Templates selector & AI generator */}
            <div className="p-3 bg-indigo-50/50 dark:bg-indigo-950/30 border-b border-indigo-100 dark:border-indigo-900/50 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs text-indigo-900 dark:text-indigo-200 font-bold">
                <FileText className="w-3.5 h-3.5 text-indigo-600" />
                <span>Modèles rapides :</span>
                <select
                  onChange={(e) => {
                    if (e.target.value) handleSelectTemplate(e.target.value);
                  }}
                  defaultValue=""
                  className="bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 border border-indigo-200 dark:border-indigo-800 rounded-lg px-2 py-1 text-xs font-semibold focus:outline-none"
                >
                  <option value="" disabled>
                    Choisir un modèle...
                  </option>
                  <option value="order">Confirmation de Commande</option>
                  <option value="payment">Reçu Mobile Money</option>
                  <option value="support">Réponse Support Client</option>
                  <option value="collab">Proposition Partenariat Influenceur</option>
                </select>
              </div>

              <button
                type="button"
                onClick={handleGenerateAiEmail}
                disabled={aiGenerating}
                className="flex items-center gap-1.5 px-3 py-1 bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white rounded-lg text-xs font-bold transition shadow-2xs cursor-pointer disabled:opacity-50"
              >
                <Sparkles className={`w-3.5 h-3.5 ${aiGenerating ? 'animate-spin' : ''}`} />
                <span>{aiGenerating ? 'ThiBoost IA rédige...' : 'Rédiger avec ThiBoost IA'}</span>
              </button>
            </div>

            {/* Form */}
            <form onSubmit={handlePromptSend} className="p-5 space-y-3.5 overflow-y-auto flex-1">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Destinataire (À) *
                </label>
                <input
                  type="email"
                  required
                  value={composeTo}
                  onChange={(e) => setComposeTo(e.target.value)}
                  placeholder="Adresse email du destinataire"
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 rounded-xl text-xs text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-red-500/50"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Objet *
                </label>
                <input
                  type="text"
                  required
                  value={composeSubject}
                  onChange={(e) => setComposeSubject(e.target.value)}
                  placeholder="Objet clair de l'email"
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 rounded-xl text-xs text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-red-500/50"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Contenu du message (Texte ou HTML) *
                </label>
                <textarea
                  rows={8}
                  required
                  value={composeBody}
                  onChange={(e) => setComposeBody(e.target.value)}
                  placeholder="Rédigez votre email ici ou utilisez le bouton 'Rédiger avec ThiBoost IA'..."
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 rounded-xl text-xs text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-red-500/50 font-sans"
                />
              </div>

              <div className="pt-2 flex items-center justify-between border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsComposeOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="flex items-center gap-2 px-5 py-2.5 bg-gradient-to-r from-red-600 to-rose-600 hover:from-red-500 hover:to-rose-500 text-white rounded-xl text-xs font-bold shadow-md transition cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                  <span>Envoyer l'email</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MANDATORY CONFIRMATION MODAL: SEND EMAIL MUTATION       */}
      {/* ======================================================== */}
      {showSendConfirmModal && (
        <div
          id="gmail-send-confirmation-modal"
          onClick={() => {
            if (!isSending) setShowSendConfirmModal(false);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs animate-in fade-in duration-100"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-slate-900 rounded-2xl w-full max-w-md border border-slate-200 dark:border-slate-800 shadow-2xl p-5 space-y-4"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-red-100 dark:bg-red-950/80 text-red-600 flex items-center justify-center shrink-0">
                <Send className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Confirmer l'envoi de l'email
                </h3>
                <p className="text-xs text-slate-500">
                  Cette action enverra un véritable email depuis votre boîte Gmail.
                </p>
              </div>
            </div>

            <div className="bg-slate-50 dark:bg-slate-800/80 p-3.5 rounded-xl text-xs space-y-2 border border-slate-200 dark:border-slate-700">
              <div>
                <span className="font-semibold text-slate-500">Expéditeur : </span>
                <span className="font-bold text-slate-800 dark:text-slate-200">
                  {profile?.emailAddress || 'Votre compte Google'}
                </span>
              </div>
              <div>
                <span className="font-semibold text-slate-500">Destinataire : </span>
                <span className="font-bold text-slate-800 dark:text-slate-200">{composeTo}</span>
              </div>
              <div>
                <span className="font-semibold text-slate-500">Objet : </span>
                <span className="font-bold text-slate-800 dark:text-slate-200">{composeSubject}</span>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setShowSendConfirmModal(false)}
                disabled={isSending}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={handleConfirmSend}
                disabled={isSending}
                className="flex items-center gap-2 px-5 py-2.5 bg-red-600 hover:bg-red-500 text-white rounded-xl text-xs font-bold shadow-md transition cursor-pointer disabled:opacity-50"
              >
                {isSending ? (
                  <RefreshCw className="w-4 h-4 animate-spin" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
                <span>{isSending ? 'Envoi en cours...' : 'Confirmer et envoyer'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MANDATORY CONFIRMATION MODAL: DELETE / TRASH EMAIL      */}
      {/* ======================================================== */}
      {showDeleteConfirmModal && (
        <div
          id="gmail-delete-confirmation-modal"
          onClick={() => setShowDeleteConfirmModal(false)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs animate-in fade-in duration-100"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-slate-900 rounded-2xl w-full max-w-md border border-slate-200 dark:border-slate-800 shadow-2xl p-5 space-y-4"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-100 dark:bg-rose-950/80 text-rose-600 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Déplacer vers la corbeille Gmail ?
                </h3>
                <p className="text-xs text-slate-500">
                  Cet email sera transféré dans votre corbeille Gmail. Vous pourrez le restaurer depuis la corbeille pendant 30 jours.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => {
                  setShowDeleteConfirmModal(false);
                  setMessageToDeleteId(null);
                }}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="flex items-center gap-2 px-5 py-2.5 bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-xs font-bold shadow-md transition cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                <span>Déplacer dans la corbeille</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
