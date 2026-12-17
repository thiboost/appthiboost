import dns from 'dns';
import net from 'net';

export interface LinkPreviewData {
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

// In-memory cache for fast responsive previews (15 min TTL)
const cache = new Map<string, { data: LinkPreviewData; timestamp: number }>();
const CACHE_TTL_MS = 15 * 60 * 1000;

function isPrivateOrForbiddenIp(rawIp: string): boolean {
  const ip = String(rawIp || '').trim().toLowerCase().replace(/^\[|\]$/g, '');
  const ipVer = net.isIP(ip);
  if (ipVer === 4) {
    const parts = ip.split('.').map((p) => Number(p));
    if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
      return true;
    }
    const [a, b, c] = parts;
    if (a === 0) return true; // 0.0.0.0/8
    if (a === 10) return true; // 10.0.0.0/8
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT 100.64.0.0/10
    if (a === 127) return true; // 127.0.0.0/8 loopback
    if (a === 169 && b === 254) return true; // link-local & cloud metadata 169.254.0.0/16
    if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
    if (a === 192 && b === 0 && (c === 0 || c === 2)) return true; // 192.0.0.0/24, TEST-NET-1
    if (a === 192 && b === 168) return true; // 192.168.0.0/16
    if (a === 198 && (b === 18 || b === 19)) return true; // 198.18.0.0/15
    if (a === 198 && b === 51 && c === 100) return true; // TEST-NET-2
    if (a === 203 && b === 0 && c === 113) return true; // TEST-NET-3
    if (a >= 224) return true; // multicast & reserved
    return false;
  }
  if (ipVer === 6) {
    const zoneStripped = ip.split('%')[0];
    if (zoneStripped === '::' || zoneStripped === '::1') return true;
    if (zoneStripped.startsWith('::ffff:')) {
      const embeddedV4 = zoneStripped.slice('::ffff:'.length);
      return isPrivateOrForbiddenIp(embeddedV4);
    }
    if (/^fe[89ab][0-9a-f]:/i.test(zoneStripped) || /^fe[89ab][0-9a-f]$/i.test(zoneStripped)) return true; // fe80::/10
    if (/^f[cd][0-9a-f]{2}:/i.test(zoneStripped)) return true; // fc00::/7 ULA
    if (/^ff[0-9a-f]{2}:/i.test(zoneStripped)) return true; // ff00::/8 multicast
    if (zoneStripped.startsWith('100::')) return true;
    return false;
  }
  return true;
}

function isPrivateOrLocalHostnameSyntax(hostRaw: string): boolean {
  const host = String(hostRaw || '').trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!host) return true;
  if (
    host === 'localhost' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.localhost') ||
    host.endsWith('.arpa')
  ) {
    return true;
  }
  // Reject integer, octal, or hex encoded IP obfuscations (e.g. 2130706433, 0x7f000001, 0177.0.0.1)
  if (/^\d+$/.test(host) || /^0x[0-9a-f]+$/i.test(host) || /^0[0-7]+\./.test(host)) {
    return true;
  }
  if (net.isIP(host) && isPrivateOrForbiddenIp(host)) {
    return true;
  }
  return false;
}

async function assertSafePublicUrl(urlString: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(urlString);
  } catch {
    throw new Error('URL invalide ou mal formée.');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Accès interdit : protocole non autorisé.');
  }
  if (parsed.username || parsed.password) {
    throw new Error('Accès interdit : identifiants dans l’URL non autorisés.');
  }
  if (parsed.port && parsed.port !== '80' && parsed.port !== '443') {
    throw new Error('Accès interdit : port non autorisé.');
  }

  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (isPrivateOrLocalHostnameSyntax(host)) {
    throw new Error('Accès interdit aux adresses locales ou privées.');
  }

  if (net.isIP(host)) {
    if (isPrivateOrForbiddenIp(host)) {
      throw new Error('Accès interdit aux adresses locales ou privées.');
    }
    return parsed;
  }

  let resolved: Array<{ address: string; family: number }> = [];
  try {
    resolved = await dns.promises.lookup(host, { all: true, verbatim: true });
  } catch {
    throw new Error('Nom de domaine introuvable ou inaccessible.');
  }
  if (!Array.isArray(resolved) || resolved.length === 0) {
    throw new Error('Impossible de résoudre le domaine demandé.');
  }
  for (const entry of resolved) {
    if (isPrivateOrForbiddenIp(entry.address)) {
      throw new Error('Accès interdit aux adresses locales ou privées.');
    }
  }
  return parsed;
}

async function safeFetchPublicWithRedirects(
  urlString: string,
  init: RequestInit = {},
  maxRedirects = 3
): Promise<Response> {
  let currentUrl = urlString;
  for (let hop = 0; hop <= maxRedirects; hop++) {
    await assertSafePublicUrl(currentUrl);
    const res = await fetch(currentUrl, {
      ...init,
      redirect: 'manual',
    });
    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get('location');
      if (!location || hop === maxRedirects) {
        throw new Error('Trop de redirections ou redirection invalide.');
      }
      currentUrl = new URL(location, currentUrl).toString();
      continue;
    }
    return res;
  }
  throw new Error('Trop de redirections.');
}

function sanitizePreviewImageUrl(rawImg?: string): string | undefined {
  if (!rawImg || typeof rawImg !== 'string') return undefined;
  try {
    const u = new URL(rawImg.trim());
    if (u.protocol === 'https:' || u.protocol === 'http:') {
      if (isPrivateOrLocalHostnameSyntax(u.hostname)) return undefined;
      return u.toString();
    }
  } catch {
    return undefined;
  }
  return undefined;
}

function isPrivateOrLocalUrl(urlString: string): boolean {
  try {
    const parsed = new URL(urlString);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return true;
    return isPrivateOrLocalHostnameSyntax(parsed.hostname);
  } catch {
    return true;
  }
}

function cleanHtmlText(text?: string): string {
  if (!text) return '';
  return text
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => {
      try {
        return String.fromCodePoint(parseInt(hex, 16));
      } catch {
        return '';
      }
    })
    .replace(/&#([0-9]+);/g, (_, dec) => {
      try {
        return String.fromCodePoint(parseInt(dec, 10));
      } catch {
        return '';
      }
    })
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Normalizes user input into a valid URL based on expected platform
 */
export function normalizeUserLink(input: string, platformHint?: string): string {
  let link = (input || '').trim();
  if (!link) return '';

  const plat = (platformHint || '').toLowerCase();

  // If handle format like @username or username without dot/slash
  if (link.startsWith('@') || (!link.includes('/') && !link.includes('.') && /^[a-zA-Z0-9_.-]{2,40}$/.test(link))) {
    const handle = link.replace(/^@/, '');
    if (plat === 'tiktok') return `https://www.tiktok.com/@${handle}`;
    if (plat === 'instagram') return `https://www.instagram.com/${handle}/`;
    if (plat === 'telegram') return `https://t.me/${handle}`;
    if (plat === 'youtube') return `https://www.youtube.com/@${handle}`;
    if (plat === 'twitter' || plat === 'x') return `https://x.com/${handle}`;
    if (plat === 'facebook') return `https://www.facebook.com/${handle}`;
    return `https://t.me/${handle}`;
  }

  // Prepend https:// if missing
  if (!/^https?:\/\//i.test(link)) {
    link = `https://${link}`;
  }

  return link;
}

export async function fetchLinkPreview(rawInput: string, platformHint?: string): Promise<LinkPreviewData> {
  const targetUrl = normalizeUserLink(rawInput, platformHint);
  const cacheKey = `${targetUrl}::${platformHint || ''}`;

  const cached = cache.get(cacheKey);
  if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
    return cached.data;
  }

  const parsedUrl = await assertSafePublicUrl(targetUrl);

  const hostname = parsedUrl.hostname.toLowerCase();
  const pathname = parsedUrl.pathname;

  // Defaults based on heuristics
  let platform = (platformHint || '').toLowerCase();
  let platformLabel = 'Web';
  let contentType = 'Lien Web';
  let title = `${parsedUrl.hostname}${pathname !== '/' ? pathname : ''}`;
  let description = 'Lien cible pour la commande de boost ThiBoost NP.';
  let image: string | undefined;
  let author: string | undefined;
  let handle: string | undefined;
  let siteName: string = parsedUrl.hostname;
  let embedUrl: string | undefined;
  let canIframe = false;

  // 1. Detect platform from hostname
  if (hostname.includes('tiktok.com')) {
    platform = 'tiktok';
    platformLabel = 'TikTok';
    siteName = 'TikTok';
  } else if (hostname.includes('instagram.com')) {
    platform = 'instagram';
    platformLabel = 'Instagram';
    siteName = 'Instagram';
  } else if (hostname.includes('youtube.com') || hostname.includes('youtu.be')) {
    platform = 'youtube';
    platformLabel = 'YouTube';
    siteName = 'YouTube';
  } else if (hostname.includes('facebook.com') || hostname.includes('fb.watch') || hostname.includes('fb.com')) {
    platform = 'facebook';
    platformLabel = 'Facebook';
    siteName = 'Facebook';
  } else if (hostname.includes('t.me') || hostname.includes('telegram.me') || hostname.includes('telegram.org')) {
    platform = 'telegram';
    platformLabel = 'Telegram';
    siteName = 'Telegram';
  } else if (hostname.includes('twitter.com') || hostname.includes('x.com')) {
    platform = 'twitter';
    platformLabel = 'X (Twitter)';
    siteName = 'X';
  } else if (hostname.includes('spotify.com')) {
    platform = 'spotify';
    platformLabel = 'Spotify';
    siteName = 'Spotify';
  } else if (hostname.includes('snapchat.com')) {
    platform = 'snapchat';
    platformLabel = 'Snapchat';
    siteName = 'Snapchat';
  } else if (hostname.includes('threads.net') || hostname.includes('threads.com')) {
    platform = 'threads';
    platformLabel = 'Threads';
    siteName = 'Threads';
  } else if (hostname.includes('twitch.tv')) {
    platform = 'twitch';
    platformLabel = 'Twitch';
    siteName = 'Twitch';
  } else if (hostname.includes('kick.com')) {
    platform = 'kick';
    platformLabel = 'Kick';
    siteName = 'Kick';
  } else if (hostname.includes('soundcloud.com')) {
    platform = 'soundcloud';
    platformLabel = 'SoundCloud';
    siteName = 'SoundCloud';
  } else if (hostname.includes('audiomack.com')) {
    platform = 'audiomack';
    platformLabel = 'Audiomack';
    siteName = 'Audiomack';
  } else if (hostname.includes('whatsapp.com') || hostname.includes('wa.me')) {
    platform = 'whatsapp';
    platformLabel = 'WhatsApp';
    siteName = 'WhatsApp';
  }

  // 2. Specialized Platform Processing & Embeds
  // --- YOUTUBE ---
  if (platform === 'youtube') {
    let videoId: string | null = null;

    if (hostname.includes('youtu.be')) {
      videoId = pathname.slice(1).split('/')[0].split('?')[0];
    } else if (pathname.includes('/watch')) {
      videoId = parsedUrl.searchParams.get('v');
    } else if (pathname.includes('/shorts/')) {
      const match = pathname.match(/\/shorts\/([a-zA-Z0-9_-]+)/);
      if (match) videoId = match[1];
    } else if (pathname.includes('/embed/')) {
      const match = pathname.match(/\/embed\/([a-zA-Z0-9_-]+)/);
      if (match) videoId = match[1];
    }

    if (videoId && /^[a-zA-Z0-9_-]{11}$/.test(videoId)) {
      embedUrl = `https://www.youtube-nocookie.com/embed/${videoId}?rel=0`;
      image = `https://img.youtube.com/vi/${videoId}/hqdefault.jpg`;
      canIframe = true;
      contentType = pathname.includes('/shorts/') ? 'YouTube Shorts' : 'Vidéo YouTube';
      title = `Vidéo YouTube (${videoId})`;
      description = `Vidéo prête à recevoir votre boost ThiBoost. Cliquez sur l'onglet iFrame pour prévisualiser la lecture.`;

      // Try official oEmbed for exact title and author
      try {
        const oembedRes = await fetch(
          `https://www.youtube.com/oembed?url=${encodeURIComponent(targetUrl)}&format=json`,
          { signal: AbortSignal.timeout(3000) }
        );
        if (oembedRes.ok) {
          const oData: any = await oembedRes.json();
          if (oData.title) title = oData.title;
          if (oData.author_name) author = oData.author_name;
          if (oData.thumbnail_url) image = oData.thumbnail_url;
        }
      } catch {
        // Fallback is already solid
      }
    } else {
      // Channel or profile
      contentType = 'Chaîne / Profil YouTube';
      const channelMatch = pathname.match(/@([a-zA-Z0-9_.-]+)/);
      if (channelMatch) {
        handle = `@${channelMatch[1]}`;
        title = `Chaîne YouTube ${handle}`;
      }
    }
  }

  // --- TIKTOK ---
  else if (platform === 'tiktok') {
    const videoMatch = pathname.match(/\/video\/(\d+)/);
    const userMatch = pathname.match(/@([a-zA-Z0-9_.-]+)/);
    if (userMatch) {
      handle = `@${userMatch[1]}`;
    }

    if (videoMatch) {
      const videoId = videoMatch[1];
      contentType = 'Vidéo TikTok';
      title = handle ? `Vidéo TikTok de ${handle}` : `Vidéo TikTok (#${videoId})`;
      description = `Publication TikTok prête à recevoir vos vues, likes ou partages.`;
      embedUrl = `https://www.tiktok.com/embed/v2/${videoId}`;
      canIframe = true;

      // Try TikTok official public oEmbed
      try {
        const oembedRes = await fetch(
          `https://www.tiktok.com/oembed?url=${encodeURIComponent(targetUrl)}`,
          { signal: AbortSignal.timeout(3000) }
        );
        if (oembedRes.ok) {
          const oData: any = await oembedRes.json();
          if (oData.title) description = oData.title;
          if (oData.author_name) author = oData.author_name;
          if (oData.thumbnail_url) image = oData.thumbnail_url;
        }
      } catch {
        // Fallback is ready
      }
    } else if (handle) {
      contentType = 'Profil / Compte TikTok';
      title = `Compte TikTok ${handle}`;
      description = `Profil créateur prêt à recevoir des abonnés réels avec ThiBoost.`;
    }
  }

  // --- TELEGRAM ---
  else if (platform === 'telegram') {
    const postMatch = pathname.match(/^\/([a-zA-Z0-9_]+)\/(\d+)/);
    const channelMatch = pathname.match(/^\/([a-zA-Z0-9_]+)/);

    if (postMatch) {
      const channel = postMatch[1];
      const postId = postMatch[2];
      contentType = 'Publication / Post Telegram';
      handle = `@${channel}`;
      title = `Message #${postId} dans ${handle}`;
      description = `Publication Telegram publique prête pour le boost de vues et réactions.`;
      embedUrl = `https://t.me/${channel}/${postId}?embed=1`;
      canIframe = true;
    } else if (channelMatch) {
      const channel = channelMatch[1];
      handle = `@${channel}`;
      contentType = 'Canal / Groupe Telegram';
      title = `Canal Telegram ${handle}`;
      description = `Canal public prêt à recevoir des membres actifs avec ThiBoost.`;
      embedUrl = `https://t.me/${channel}?embed=1`;
      canIframe = true;
    }
  }

  // --- INSTAGRAM ---
  else if (platform === 'instagram') {
    const postMatch = pathname.match(/\/(p|reel|tv)\/([a-zA-Z0-9_-]+)/i);
    const profileMatch = pathname.match(/^\/([a-zA-Z0-9_.-]+)\/?$/);

    if (postMatch) {
      const type = postMatch[1].toLowerCase() === 'reel' ? 'Reel Instagram' : 'Publication Instagram';
      contentType = type;
      title = `${type} (${postMatch[2]})`;
      description = `Contenu Instagram prêt à recevoir vos likes, vues ou commentaires. Assurez-vous que le profil est en mode PUBLIC.`;
    } else if (profileMatch && !['explore', 'reels', 'stories', 'direct'].includes(profileMatch[1].toLowerCase())) {
      handle = `@${profileMatch[1]}`;
      contentType = 'Profil Instagram';
      title = `Profil Instagram ${handle}`;
      description = `Compte Instagram prêt pour le boost d'abonnés de haute qualité. Le profil doit être en mode PUBLIC.`;
    }
  }

  // --- X / TWITTER ---
  else if (platform === 'twitter') {
    const tweetMatch = pathname.match(/status\/(\d+)/);
    const userMatch = pathname.match(/^\/([a-zA-Z0-9_]+)\/?$/);

    if (tweetMatch) {
      contentType = 'Post X (Tweet)';
      title = `Publication X #${tweetMatch[1]}`;
      description = `Post X prêt pour le boost de retweets, likes ou impressions.`;

      try {
        const oembedRes = await fetch(
          `https://publish.twitter.com/oembed?url=${encodeURIComponent(targetUrl)}`,
          { signal: AbortSignal.timeout(3000) }
        );
        if (oembedRes.ok) {
          const oData: any = await oembedRes.json();
          if (oData.author_name) author = oData.author_name;
        }
      } catch {
        // Fallback
      }
    } else if (userMatch) {
      handle = `@${userMatch[1]}`;
      contentType = 'Compte X (Twitter)';
      title = `Profil X ${handle}`;
      description = `Compte X prêt pour recevoir des followers ciblés.`;
    }
  }

  // --- SPOTIFY ---
  else if (platform === 'spotify') {
    const match = pathname.match(/\/(track|album|playlist|artist)\/([a-zA-Z0-9]+)/);
    if (match) {
      const type = match[1];
      const id = match[2];
      embedUrl = `https://open.spotify.com/embed/${type}/${id}`;
      canIframe = true;
      contentType = `Spotify ${type.charAt(0).toUpperCase() + type.slice(1)}`;
      title = `Contenu Spotify (${type})`;
      description = `Écoutez directement votre titre via le lecteur intégré avant de valider la commande de streams.`;
    }
  }

  // --- SNAPCHAT ---
  else if (platform === 'snapchat') {
    const addMatch = pathname.match(/\/(add|p|profile)\/([a-zA-Z0-9_.-]+)/i);
    const userMatch = pathname.match(/^\/([a-zA-Z0-9_.-]+)\/?$/);
    const spotlightMatch = pathname.match(/\/spotlight\/([a-zA-Z0-9_-]+)/i);

    if (spotlightMatch) {
      contentType = 'Vidéo Spotlight Snapchat';
      title = `Spotlight Snapchat (${spotlightMatch[1]})`;
      description = `Vidéo Spotlight prête pour le boost de vues, likes et partages.`;
    } else if (addMatch) {
      const snapUser = addMatch[2];
      handle = `@${snapUser}`;
      contentType = 'Profil Snapchat';
      title = `Compte Snapchat ${handle}`;
      description = `Profil Snapchat prêt pour recevoir des abonnés, amis et vues de story.`;
    } else if (userMatch && !['add', 'spotlight', 'unlock', 'lens'].includes(userMatch[1].toLowerCase())) {
      handle = `@${userMatch[1]}`;
      contentType = 'Profil Snapchat';
      title = `Compte Snapchat ${handle}`;
      description = `Profil Snapchat prêt pour recevoir des abonnés, amis et vues de story.`;
    }
  }

  // --- THREADS ---
  else if (platform === 'threads') {
    const postMatch = pathname.match(/@([a-zA-Z0-9_.-]+)\/post\/([a-zA-Z0-9_-]+)/i);
    const userMatch = pathname.match(/@([a-zA-Z0-9_.-]+)/i);
    if (postMatch) {
      handle = `@${postMatch[1]}`;
      contentType = 'Publication Threads';
      title = `Post Threads de ${handle}`;
      description = `Discussion Threads prête pour le boost de likes, reposts et commentaires.`;
    } else if (userMatch) {
      handle = `@${userMatch[1]}`;
      contentType = 'Profil Threads';
      title = `Compte Threads ${handle}`;
      description = `Profil Threads prêt pour recevoir des abonnés réels.`;
    }
  }

  // --- TWITCH ---
  else if (platform === 'twitch') {
    const clipMatch = pathname.match(/\/clip\/([a-zA-Z0-9_-]+)/i);
    const userMatch = pathname.match(/^\/([a-zA-Z0-9_]+)\/?$/i);
    if (clipMatch) {
      contentType = 'Clip Twitch';
      title = `Clip Twitch (${clipMatch[1]})`;
      description = `Clip prêt pour recevoir des vues express.`;
    } else if (userMatch && !['directory', 'p', 'videos'].includes(userMatch[1].toLowerCase())) {
      handle = `@${userMatch[1]}`;
      contentType = 'Chaîne Twitch';
      title = `Chaîne Twitch ${handle}`;
      description = `Chaîne prête pour recevoir des followers ou spectateurs live.`;
    }
  }

  // --- KICK ---
  else if (platform === 'kick') {
    const userMatch = pathname.match(/^\/([a-zA-Z0-9_.-]+)\/?$/i);
    if (userMatch && !['categories', 'following'].includes(userMatch[1].toLowerCase())) {
      handle = `@${userMatch[1]}`;
      contentType = 'Chaîne Kick';
      title = `Chaîne Kick ${handle}`;
      description = `Chaîne de streaming Kick prête pour followers et spectateurs en direct.`;
    }
  }

  // --- SOUNDCLOUD ---
  else if (platform === 'soundcloud') {
    const trackMatch = pathname.match(/^\/([a-zA-Z0-9_-]+)\/([a-zA-Z0-9_-]+)/i);
    const userMatch = pathname.match(/^\/([a-zA-Z0-9_-]+)\/?$/i);
    if (trackMatch && !['discover', 'stream', 'charts', 'you'].includes(trackMatch[1].toLowerCase())) {
      contentType = 'Morceau SoundCloud';
      title = `Titre SoundCloud : ${trackMatch[2].replace(/-/g, ' ')}`;
      description = `Piste audio prête pour booster les écoutes (plays), likes et reposts.`;
    } else if (userMatch) {
      handle = `@${userMatch[1]}`;
      contentType = 'Profil Artiste SoundCloud';
      title = `Profil SoundCloud ${handle}`;
      description = `Artiste prêt pour recevoir des followers permanents.`;
    }
  }

  // --- FACEBOOK ---
  else if (platform === 'facebook') {
    const cleanFbPath = pathname.replace(/\/+$/, '');
    if (pathname.includes('/watch') || pathname.includes('/videos/') || pathname.includes('/reel/')) {
      contentType = 'Vidéo / Reel Facebook';
      title = `Vidéo Facebook (${parsedUrl.hostname}${cleanFbPath})`;
    } else if (pathname.includes('/posts/') || pathname.includes('/photo')) {
      contentType = 'Publication Facebook';
      title = `Publication Facebook (${parsedUrl.hostname}${cleanFbPath})`;
    } else if (pathname.includes('/groups/')) {
      const grp = pathname.match(/\/groups\/([a-zA-Z0-9_.-]+)/i);
      if (grp) handle = grp[1];
      contentType = 'Groupe Facebook';
      title = grp ? `Groupe Facebook : ${grp[1]}` : 'Groupe Facebook';
    } else {
      const pageMatch = pathname.match(/^\/([a-zA-Z0-9_.-]+)\/?$/);
      if (pageMatch && !['profile.php', 'watch', 'reel', 'share', 'groups'].includes(pageMatch[1].toLowerCase())) {
        handle = `@${pageMatch[1]}`;
        title = `Page / Profil Facebook ${handle}`;
      }
      contentType = 'Page / Profil Facebook';
    }
  }

  // --- WHATSAPP ---
  else if (platform === 'whatsapp') {
    if (pathname.includes('/channel/')) {
      contentType = 'Chaîne WhatsApp';
      const chanId = pathname.split('/channel/')[1]?.split('/')[0];
      title = chanId ? `Chaîne WhatsApp (${chanId.slice(0, 14)})` : 'Chaîne WhatsApp Officielle';
    } else {
      contentType = 'Lien / Groupe WhatsApp';
    }
  }

  // --- AUDIOMACK ---
  else if (platform === 'audiomack') {
    const songMatch = pathname.match(/^\/([a-zA-Z0-9_-]+)\/song\/([a-zA-Z0-9_-]+)/i);
    const albumMatch = pathname.match(/^\/([a-zA-Z0-9_-]+)\/album\/([a-zA-Z0-9_-]+)/i);
    const artistMatch = pathname.match(/^\/([a-zA-Z0-9_-]+)\/?$/i);
    if (songMatch) {
      contentType = 'Morceau Audiomack';
      title = `Titre Audiomack : ${songMatch[2].replace(/-/g, ' ')}`;
      description = `Titre prêt pour streams éligibles aux classements tendances.`;
    } else if (albumMatch) {
      contentType = 'Album Audiomack';
      title = `Album Audiomack : ${albumMatch[2].replace(/-/g, ' ')}`;
      description = `Projet musical prêt pour streams et likes.`;
    } else if (artistMatch) {
      handle = `@${artistMatch[1]}`;
      contentType = 'Profil Artiste Audiomack';
      title = `Artiste Audiomack ${handle}`;
      description = `Profil prêt pour abonnés et notoriété musicale.`;
    }
  }

  // 3. If image or title is still generic, attempt HTML scrape with Social Bot User-Agent
  if (!image || title.startsWith(parsedUrl.hostname)) {
    try {
      const scrapeRes = await safeFetchPublicWithRedirects(targetUrl, {
        headers: {
          'User-Agent':
            'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php) Twitterbot/1.0 Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'fr-FR,fr;q=0.9,en-US;q=0.8,en;q=0.7',
        },
        signal: AbortSignal.timeout(3500),
      });

      if (scrapeRes.ok) {
        const html = await scrapeRes.text();
        const headMatch = html.match(/<head[^>]*>([\s\S]*?)<\/head>/i);
        const headContent = headMatch ? headMatch[1] : html.slice(0, 15000);

        // og:title or twitter:title or <title>
        const ogTitleMatch =
          headContent.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i) ||
          headContent.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:title["']/i) ||
          headContent.match(/<meta[^>]+name=["']twitter:title["'][^>]+content=["']([^"']+)["']/i);
        const htmlTitleMatch = headContent.match(/<title[^>]*>([^<]+)<\/title>/i);

        let candidateTitle = '';
        if (ogTitleMatch && ogTitleMatch[1]) {
          candidateTitle = cleanHtmlText(ogTitleMatch[1]);
        } else if (htmlTitleMatch && htmlTitleMatch[1]) {
          candidateTitle = cleanHtmlText(htmlTitleMatch[1]);
        }

        const isGenericLoginWall =
          /^(connexion|login|log in|se connecter|sign in|instagram)$/i.test(candidateTitle.trim()) ||
          candidateTitle.includes('Connexion • Instagram') ||
          candidateTitle.includes('Login • Instagram');

        if (candidateTitle && !isGenericLoginWall) {
          title = candidateTitle;
        }

        // og:description
        const ogDescMatch =
          headContent.match(/<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']+)["']/i) ||
          headContent.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:description["']/i) ||
          headContent.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i);

        if (ogDescMatch && ogDescMatch[1]) {
          description = cleanHtmlText(ogDescMatch[1]);
        }

        // og:image
        if (!image) {
          const ogImgMatch =
            headContent.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i) ||
            headContent.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i) ||
            headContent.match(/<meta[^>]+name=["']twitter:image["'][^>]+content=["']([^"']+)["']/i);

          if (ogImgMatch && ogImgMatch[1]) {
            let imgUrl = ogImgMatch[1].trim();
            if (imgUrl.startsWith('//')) imgUrl = `https:${imgUrl}`;
            else if (imgUrl.startsWith('/')) imgUrl = `${parsedUrl.origin}${imgUrl}`;
            image = sanitizePreviewImageUrl(imgUrl);
          }
        }

        // og:site_name
        const ogSiteMatch =
          headContent.match(/<meta[^>]+property=["']og:site_name["'][^>]+content=["']([^"']+)["']/i) ||
          headContent.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:site_name["']/i);
        if (ogSiteMatch && ogSiteMatch[1]) {
          siteName = cleanHtmlText(ogSiteMatch[1]);
        }
      }
    } catch {
      // Scrape timed out or blocked by platform anti-bot, fallback heuristic metadata remains intact
    }
  }

  // Keep `image` undefined when no real preview image is found so the UI displays pure link verification info.

  const result: LinkPreviewData = {
    url: targetUrl,
    cleanUrl: targetUrl.replace(/^https?:\/\//, '').replace(/\/$/, ''),
    platform,
    platformLabel,
    contentType,
    title,
    description,
    image,
    author,
    handle,
    siteName,
    domain: parsedUrl.hostname,
    embedUrl,
    canIframe,
    verified: true,
  };

  cache.set(cacheKey, { data: result, timestamp: Date.now() });
  return result;
}
