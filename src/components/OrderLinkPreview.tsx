import React, { useState, useEffect, useMemo } from 'react';
import {
  ExternalLink,
  Play,
  X,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  Globe,
  Check,
  Copy,
  ShieldCheck,
  Link2,
  User,
  Tag,
} from 'lucide-react';
import { Platform } from '../types';
import { PlatformIcon } from './PlatformIcon';
import { authFetch } from '../lib/authSession';
import { sanitizeSafeHttpUrl } from '../lib/urlSafety';

export interface PreviewData {
  url: string;
  cleanUrl: string;
  platform: string;
  platformLabel: string;
  contentType: string;
  title: string;
  description: string;
  image?: string;
  author?: string;
  handle?: string;
  siteName?: string;
  domain: string;
  embedUrl?: string;
  canIframe: boolean;
  verified: boolean;
}

interface OrderLinkPreviewProps {
  targetLink: string;
  platform?: Platform;
  isValidLink: boolean;
  serviceName?: string;
  onSwitchPlatform?: (newPlatform: Platform) => void;
}

/**
 * Extracts platform, domain, handle and link verification details locally (0ms)
 * so the confirmation preview renders immediately when a user types or pastes a link.
 */
function extractLocalPreview(rawLink: string, fallbackPlatform?: Platform) {
  const link = (rawLink || '').trim();
  if (!link) return null;

  const lower = link.toLowerCase();

  // Normalize full URL
  let fullUrl = link;
  if (!/^https?:\/\//i.test(fullUrl) && !fullUrl.startsWith('@')) {
    fullUrl = `https://${fullUrl}`;
  }

  let domain = '';
  try {
    if (fullUrl.startsWith('@')) {
      domain = fallbackPlatform ? `${fallbackPlatform}.com` : 'thiboost.online';
    } else {
      domain = new URL(fullUrl).hostname.replace(/^www\./i, '');
    }
  } catch {
    domain = link.replace(/^https?:\/\//i, '').split('/')[0] || '';
  }

  // Detect platform
  let detectedPlatform: Platform = fallbackPlatform || 'other';
  let platformLabel = domain || 'Web';
  let contentType = 'Lien Cible';
  let handle: string | undefined;
  let videoId: string | undefined;
  let instantThumbnail: string | undefined;
  let embedUrl: string | undefined;
  let canIframe = false;

  // 1. YouTube
  if (lower.includes('youtube.com') || lower.includes('youtu.be')) {
    detectedPlatform = 'youtube';
    platformLabel = 'YouTube';

    let id: string | null = null;
    if (lower.includes('youtu.be/')) {
      const parts = link.split('youtu.be/')[1];
      if (parts) id = parts.split('?')[0].split('/')[0];
    } else if (lower.includes('/watch')) {
      const match = link.match(/[?&]v=([a-zA-Z0-9_-]{11})/);
      if (match) id = match[1];
    } else if (lower.includes('/shorts/')) {
      const match = link.match(/\/shorts\/([a-zA-Z0-9_-]+)/);
      if (match) id = match[1];
    } else if (lower.includes('/embed/')) {
      const match = link.match(/\/embed\/([a-zA-Z0-9_-]+)/);
      if (match) id = match[1];
    }

    if (id && /^[a-zA-Z0-9_-]{11}$/.test(id)) {
      videoId = id;
      instantThumbnail = `https://img.youtube.com/vi/${id}/hqdefault.jpg`;
      embedUrl = `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0`;
      canIframe = true;
      contentType = lower.includes('/shorts/') ? 'YouTube Shorts' : 'Vidéo YouTube';
    } else if (lower.includes('/@')) {
      const match = link.match(/@([a-zA-Z0-9_.-]+)/);
      if (match) handle = `@${match[1]}`;
      contentType = 'Chaîne YouTube';
    } else {
      contentType = 'Contenu YouTube';
    }
  }
  // 2. TikTok
  else if (lower.includes('tiktok.com')) {
    detectedPlatform = 'tiktok';
    platformLabel = 'TikTok';

    const vMatch = link.match(/\/video\/(\d+)/);
    const uMatch = link.match(/@([a-zA-Z0-9_.-]+)/);
    if (uMatch) handle = `@${uMatch[1]}`;

    if (vMatch) {
      videoId = vMatch[1];
      contentType = 'Vidéo TikTok';
      embedUrl = `https://www.tiktok.com/embed/v2/${vMatch[1]}`;
      canIframe = true;
    } else if (handle) {
      contentType = 'Profil TikTok';
    } else {
      contentType = 'Contenu TikTok';
    }
  }
  // 3. Instagram
  else if (lower.includes('instagram.com')) {
    detectedPlatform = 'instagram';
    platformLabel = 'Instagram';

    const pMatch = link.match(/\/(p|reel|tv)\/([a-zA-Z0-9_-]+)/i);
    const uMatch = link.match(/instagram\.com\/([a-zA-Z0-9_.-]+)\/?(?:\?.*)?$/i);

    if (pMatch) {
      contentType = pMatch[1].toLowerCase() === 'reel' ? 'Reel Instagram' : 'Publication Instagram';
      videoId = pMatch[2];
    } else if (uMatch && !['explore', 'reels', 'stories', 'direct'].includes(uMatch[1].toLowerCase())) {
      handle = `@${uMatch[1]}`;
      contentType = 'Profil Instagram';
    } else {
      contentType = 'Contenu Instagram';
    }
  }
  // 4. Facebook
  else if (lower.includes('facebook.com') || lower.includes('fb.watch') || lower.includes('fb.com')) {
    detectedPlatform = 'facebook';
    platformLabel = 'Facebook';

    const pageMatch = link.match(/facebook\.com\/([a-zA-Z0-9_.-]+)\/?(?:\?.*)?$/i);
    if (lower.includes('watch') || lower.includes('/videos/') || lower.includes('/reel/')) {
      contentType = 'Vidéo / Reel Facebook';
    } else if (lower.includes('/posts/') || lower.includes('/photo')) {
      contentType = 'Publication Facebook';
    } else if (lower.includes('/groups/')) {
      const grpMatch = link.match(/\/groups\/([a-zA-Z0-9_.-]+)/i);
      if (grpMatch) handle = grpMatch[1];
      contentType = 'Groupe Facebook';
    } else {
      if (pageMatch && !['profile.php', 'watch', 'reel', 'share', 'groups'].includes(pageMatch[1].toLowerCase())) {
        handle = `@${pageMatch[1]}`;
      }
      contentType = 'Page / Profil Facebook';
    }
  }
  // 5. Telegram
  else if (lower.includes('t.me') || lower.includes('telegram.me')) {
    detectedPlatform = 'telegram';
    platformLabel = 'Telegram';

    const postMatch = link.match(/t\.me\/([a-zA-Z0-9_]+)\/(\d+)/i);
    const chanMatch = link.match(/t\.me\/([a-zA-Z0-9_]+)/i);

    if (postMatch) {
      handle = `@${postMatch[1]}`;
      videoId = postMatch[2];
      contentType = 'Post Telegram';
      embedUrl = `https://t.me/${postMatch[1]}/${postMatch[2]}?embed=1`;
      canIframe = true;
    } else if (chanMatch) {
      handle = `@${chanMatch[1]}`;
      contentType = 'Canal Telegram';
    }
  }
  // 6. X (Twitter)
  else if (lower.includes('twitter.com') || lower.includes('x.com')) {
    detectedPlatform = 'twitter';
    platformLabel = 'X (Twitter)';

    const tweetMatch = link.match(/status\/(\d+)/);
    const uMatch = link.match(/(?:twitter|x)\.com\/([a-zA-Z0-9_]+)/i);

    if (uMatch && !['i', 'home', 'explore', 'search'].includes(uMatch[1].toLowerCase())) {
      handle = `@${uMatch[1]}`;
    }
    if (tweetMatch) {
      videoId = tweetMatch[1];
      contentType = 'Post X';
    } else if (handle) {
      contentType = 'Compte X';
    }
  }
  // 7. Spotify
  else if (lower.includes('spotify.com')) {
    detectedPlatform = 'spotify';
    platformLabel = 'Spotify';

    const sMatch = link.match(/\/(track|album|playlist|artist)\/([a-zA-Z0-9]+)/);
    if (sMatch) {
      contentType = `Spotify ${sMatch[1]}`;
      embedUrl = `https://open.spotify.com/embed/${sMatch[1]}/${sMatch[2]}`;
      canIframe = true;
    }
  }
  // 8. Snapchat
  else if (lower.includes('snapchat.com')) {
    detectedPlatform = 'snapchat';
    platformLabel = 'Snapchat';

    const spotlightMatch = link.match(/\/spotlight\/([a-zA-Z0-9_-]+)/i);
    const addMatch = link.match(/\/(?:add|p|profile)\/([a-zA-Z0-9_.-]+)/i);
    const userMatch = link.match(/snapchat\.com\/([a-zA-Z0-9_.-]+)/i);

    if (spotlightMatch) {
      contentType = 'Vidéo Spotlight';
      videoId = spotlightMatch[1];
    } else if (addMatch) {
      handle = `@${addMatch[1]}`;
      contentType = 'Profil / Compte Snapchat';
    } else if (userMatch && !['add', 'spotlight', 'unlock', 'lens'].includes(userMatch[1].toLowerCase())) {
      handle = `@${userMatch[1]}`;
      contentType = 'Profil Snapchat';
    } else {
      contentType = 'Contenu Snapchat';
    }
  }
  // 9. Threads / Twitch / Kick / SoundCloud / Audiomack / WhatsApp
  else if (lower.includes('threads.net') || lower.includes('threads.com')) {
    detectedPlatform = 'threads';
    platformLabel = 'Threads';
    const uMatch = link.match(/@([a-zA-Z0-9_.-]+)/i);
    if (uMatch) handle = `@${uMatch[1]}`;
    contentType = lower.includes('/post/') ? 'Publication Threads' : 'Profil Threads';
  } else if (lower.includes('twitch.tv')) {
    detectedPlatform = 'twitch';
    platformLabel = 'Twitch';
    const uMatch = link.match(/twitch\.tv\/([a-zA-Z0-9_]+)/i);
    if (uMatch) handle = `@${uMatch[1]}`;
    contentType = lower.includes('/clip/') ? 'Clip Twitch' : 'Chaîne Twitch';
  } else if (lower.includes('kick.com')) {
    detectedPlatform = 'kick';
    platformLabel = 'Kick';
    const uMatch = link.match(/kick\.com\/([a-zA-Z0-9_.-]+)/i);
    if (uMatch) handle = `@${uMatch[1]}`;
    contentType = 'Chaîne Kick';
  } else if (lower.includes('soundcloud.com')) {
    detectedPlatform = 'soundcloud';
    platformLabel = 'SoundCloud';
    contentType = 'Piste / Profil SoundCloud';
  } else if (lower.includes('audiomack.com')) {
    detectedPlatform = 'audiomack';
    platformLabel = 'Audiomack';
    contentType = 'Titre / Profil Audiomack';
  } else if (lower.includes('whatsapp.com') || lower.includes('wa.me')) {
    detectedPlatform = 'whatsapp';
    platformLabel = 'WhatsApp';
    contentType = lower.includes('/channel/') ? 'Chaîne WhatsApp' : 'Lien WhatsApp';
  }
  // 10. Handle format like @username
  else if (link.startsWith('@')) {
    handle = link;
    detectedPlatform = fallbackPlatform || 'tiktok';
    platformLabel = detectedPlatform.charAt(0).toUpperCase() + detectedPlatform.slice(1);
    contentType = `Profil ${platformLabel}`;
  }

  // Clean display link
  const cleanDisplay = link.replace(/^https?:\/\//i, '').replace(/^www\./i, '').replace(/\/$/, '');

  // Default title
  let defaultTitle = handle || cleanDisplay;
  if (contentType.includes('Vidéo') && videoId) {
    defaultTitle = `${contentType} (#${videoId.slice(0, 10)})`;
  }

  return {
    rawLink: link,
    fullUrl: fullUrl.startsWith('http') ? fullUrl : `https://${fullUrl}`,
    cleanDisplay,
    domain,
    detectedPlatform,
    platformLabel,
    contentType,
    handle,
    videoId,
    instantThumbnail,
    embedUrl,
    canIframe,
    defaultTitle,
  };
}

export const OrderLinkPreview: React.FC<OrderLinkPreviewProps> = ({
  targetLink,
  platform,
  isValidLink,
  serviceName,
  onSwitchPlatform,
}) => {
  const [loadingServerData, setLoadingServerData] = useState(false);
  const [serverPreview, setServerPreview] = useState<PreviewData | null>(null);
  const [imageFailed, setImageFailed] = useState(false);
  const [showInteractivePlayer, setShowInteractivePlayer] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  // 1. Instant local extraction (0ms lag)
  const localPreview = useMemo(() => {
    return extractLocalPreview(targetLink, platform);
  }, [targetLink, platform]);

  // Check for platform mismatch
  const hasPlatformMismatch = useMemo(() => {
    if (!platform || !localPreview) return false;
    if (platform === 'other' || platform === 'traffic') return false;
    return localPreview.detectedPlatform !== platform && localPreview.detectedPlatform !== 'other';
  }, [platform, localPreview]);

  // 2. Fetch rich server-side metadata in background
  useEffect(() => {
    const trimmed = (targetLink || '').trim();

    if (!trimmed || trimmed.length < 3) {
      setServerPreview(null);
      setImageFailed(false);
      setLoadingServerData(false);
      setShowInteractivePlayer(false);
      return;
    }

    setLoadingServerData(true);
    setImageFailed(false);

    const timer = setTimeout(async () => {
      try {
        const query = new URLSearchParams({
          url: trimmed,
          platform: localPreview?.detectedPlatform || platform || '',
        });

        const res = await authFetch(`/api/link-preview?${query.toString()}`);
        if (res.ok) {
          const data = await res.json();
          if (data.success && data.preview) {
            setServerPreview(data.preview);
          }
        }
      } catch (err) {
        console.warn('Link preview fetch error (non-fatal):', err);
      } finally {
        setLoadingServerData(false);
      }
    }, 200);

    return () => clearTimeout(timer);
  }, [targetLink, platform, localPreview?.detectedPlatform]);

  if (!localPreview) return null;

  // Reject generic favicon placeholders so missing thumbnails strictly show link verification info
  const rawServerImg = serverPreview?.image?.trim();
  const isRealServerImage = Boolean(
    rawServerImg &&
      !rawServerImg.includes('google.com/s2/favicons') &&
      !rawServerImg.includes('favicon.ico')
  );

  const activeThumbnail = !imageFailed
    ? (isRealServerImage ? rawServerImg : undefined) || localPreview.instantThumbnail
    : undefined;

  const displayPlatformLabel = serverPreview?.platformLabel || localPreview.platformLabel;
  const displayContentType = serverPreview?.contentType || localPreview.contentType;
  const displayDomain = (serverPreview?.domain || localPreview.domain || '').replace(/^www\./i, '');
  const displayTitle = serverPreview?.title || localPreview.defaultTitle;
  const displayAuthor = serverPreview?.author || serverPreview?.handle || localPreview.handle || null;
  const displayUrl = serverPreview?.url || localPreview.fullUrl;
  const displayDescription =
    serverPreview?.description && !serverPreview.description.includes('Connexion •')
      ? serverPreview.description
      : '';

  const canEmbed = Boolean(serverPreview?.embedUrl || localPreview.embedUrl);
  const activeEmbedUrl = serverPreview?.embedUrl || localPreview.embedUrl;

  const handleCopy = () => {
    navigator.clipboard.writeText(displayUrl);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  return (
    <div
      id="order-link-live-preview-card"
      className="mt-3 rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm transition-all animate-fadeIn"
    >
      {/* Header bar */}
      <div className="px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2 min-w-0">
          <PlatformIcon platform={localPreview.detectedPlatform} className="w-4 h-4 rounded-xs shrink-0" />
          <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
            {displayPlatformLabel}
          </span>
          <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
          <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 truncate">
            {displayContentType}
          </span>

          {loadingServerData && (
            <span className="inline-flex items-center gap-1 text-[11px] text-indigo-600 dark:text-indigo-400 shrink-0">
              <RefreshCw className="w-3 h-3 animate-spin" />
              <span className="hidden sm:inline">Vérification...</span>
            </span>
          )}
        </div>

        {/* Right action tools */}
        <div className="flex items-center gap-1.5 ml-auto">
          {canEmbed && (
            <button
              type="button"
              onClick={() => setShowInteractivePlayer((v) => !v)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 transition cursor-pointer"
            >
              <Play className="w-3 h-3 fill-current" />
              <span>{showInteractivePlayer ? 'Masquer lecteur' : 'Aperçu vidéo'}</span>
            </button>
          )}

          <a
            href={sanitizeSafeHttpUrl(displayUrl) || '#'}
            target="_blank"
            rel="noopener noreferrer"
            title="Ouvrir le lien dans un nouvel onglet pour confirmer la cible"
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 transition"
          >
            <span>Tester / Ouvrir</span>
            <ExternalLink className="w-3 h-3 text-slate-400" />
          </a>

          <button
            type="button"
            onClick={handleCopy}
            title="Copier le lien cible"
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-800 transition cursor-pointer"
          >
            {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* Warning if platform mismatch */}
      {hasPlatformMismatch && (
        <div className="px-3.5 py-2 bg-amber-50 dark:bg-amber-950/40 border-b border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            <span>
              Lien détecté comme <strong>{localPreview.platformLabel}</strong>, mais le service sélectionné est pour{' '}
              <strong>{platform?.toUpperCase()}</strong>.
            </span>
          </div>
          {onSwitchPlatform && (
            <button
              type="button"
              onClick={() => onSwitchPlatform(localPreview.detectedPlatform)}
              className="px-2.5 py-1 rounded-md text-[11px] font-bold bg-amber-600 hover:bg-amber-700 text-white shrink-0 transition cursor-pointer"
            >
              Basculer vers {localPreview.platformLabel}
            </button>
          )}
        </div>
      )}

      {/* Main Preview Card Body */}
      <div className="p-3.5">
        <div className="flex flex-col sm:flex-row items-start gap-3.5">
          {/* Show image ONLY when an actual preview image loads successfully */}
          {activeThumbnail && (
            <div className="relative shrink-0 w-full sm:w-36 h-28 sm:h-24 rounded-xl overflow-hidden bg-slate-950 border border-slate-200 dark:border-slate-800 flex items-center justify-center group">
              {sanitizeSafeHttpUrl(activeThumbnail) && (
                <img
                  src={sanitizeSafeHttpUrl(activeThumbnail)}
                  alt={displayTitle}
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                onLoad={(e) => {
                  if (e.currentTarget.naturalWidth < 24 && e.currentTarget.naturalHeight < 24) {
                    setImageFailed(true);
                  }
                }}
                onError={() => setImageFailed(true)}
                referrerPolicy="no-referrer"
              />
              )}

              {canEmbed && !showInteractivePlayer && (
                <button
                  type="button"
                  onClick={() => setShowInteractivePlayer(true)}
                  className="absolute inset-0 bg-black/35 hover:bg-black/20 flex items-center justify-center transition-all cursor-pointer"
                  title="Cliquer pour prévisualiser le média"
                >
                  <div className="w-9 h-9 rounded-full bg-white text-slate-900 flex items-center justify-center shadow-lg transition-transform group-hover:scale-110">
                    <Play className="w-4 h-4 fill-current ml-0.5" />
                  </div>
                </button>
              )}
            </div>
          )}

          {/* Target Verification & Link Details */}
          <div className="flex-1 min-w-0 w-full space-y-2">
            {/* Title + Validated State */}
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[10px] uppercase tracking-wide font-semibold text-slate-500 dark:text-slate-400">
                  Confirmation du lien cible
                </div>
                <h4 className="text-sm font-bold text-slate-900 dark:text-white break-words line-clamp-2">
                  {displayTitle}
                </h4>
              </div>
              {isValidLink && !hasPlatformMismatch && (
                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-400 shrink-0">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>Lien Confirmé</span>
                </span>
              )}
            </div>

            {/* Structured Link Metadata Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1.5 text-xs bg-slate-50 dark:bg-slate-800/50 p-2.5 rounded-xl border border-slate-200/70 dark:border-slate-800">
              <div className="flex items-center gap-1.5 min-w-0">
                <Globe className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span className="text-slate-500 dark:text-slate-400 shrink-0">Domaine :</span>
                <span className="font-semibold text-slate-800 dark:text-slate-100 truncate">
                  {displayDomain || displayPlatformLabel}
                </span>
              </div>

              <div className="flex items-center gap-1.5 min-w-0">
                <Tag className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span className="text-slate-500 dark:text-slate-400 shrink-0">Type :</span>
                <span className="font-semibold text-slate-800 dark:text-slate-100 truncate">
                  {displayContentType}
                </span>
              </div>

              {displayAuthor && (
                <div className="flex items-center gap-1.5 min-w-0 sm:col-span-2">
                  <User className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                  <span className="text-slate-500 dark:text-slate-400 shrink-0">Compte / Auteur :</span>
                  <span className="font-mono font-semibold text-indigo-600 dark:text-indigo-400 truncate">
                    {displayAuthor}
                  </span>
                </div>
              )}

              <div className="flex items-start gap-1.5 min-w-0 sm:col-span-2 pt-1 border-t border-slate-200/60 dark:border-slate-700/60">
                <Link2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                <div className="min-w-0 flex-1">
                  <span className="text-slate-500 dark:text-slate-400 mr-1.5">URL exacte :</span>
                  <span className="font-mono text-[11px] text-slate-800 dark:text-slate-200 break-all">
                    {displayUrl}
                  </span>
                </div>
              </div>
            </div>

            {displayDescription && (
              <p className="text-[11px] text-slate-600 dark:text-slate-400 line-clamp-2 leading-relaxed">
                {displayDescription}
              </p>
            )}

            <div className="flex items-center flex-wrap gap-2 text-[11px] text-slate-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-semibold">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                Compte public requis · Aucun mot de passe
              </span>
              {serviceName && (
                <>
                  <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
                  <span className="truncate text-slate-600 dark:text-slate-300">{serviceName}</span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Embedded Interactive Player Inline view (YouTube, TikTok, Spotify, Telegram) */}
        {showInteractivePlayer && canEmbed && activeEmbedUrl && (
          <div className="mt-3 pt-3 border-t border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                <Play className="w-3.5 h-3.5 text-red-600 fill-current" />
                <span>Lecteur direct de validation</span>
              </span>
              <button
                type="button"
                onClick={() => setShowInteractivePlayer(false)}
                className="text-[11px] text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 flex items-center gap-1 px-2 py-0.5 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-3 h-3" />
                <span>Fermer le lecteur</span>
              </button>
            </div>

            <div className="relative w-full aspect-video rounded-xl overflow-hidden bg-black shadow-inner border border-slate-700">
              <iframe
                src={activeEmbedUrl}
                title="Prévisualisation direct"
                className="w-full h-full border-0"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
