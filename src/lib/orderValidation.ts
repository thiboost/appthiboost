import { Platform, SMMService } from '../types';

export interface LinkValidationResult {
  isValid: boolean;
  error?: string;
  warning?: string;
  platformMismatch?: string;
  helperTip?: string;
  detectedType: 'url' | 'handle' | 'invalid' | 'empty';
}

export interface QuantityValidationResult {
  isValid: boolean;
  error?: string;
  isTooLow: boolean;
  isTooHigh: boolean;
  min: number;
  max: number;
}

export interface MassOrderParsedLine {
  lineNumber: number;
  rawLine: string;
  isValid: boolean;
  serviceId?: number;
  link?: string;
  quantity?: number;
  serviceName?: string;
  ratePer1kUSD?: number;
  estimatedCostUSD?: number;
  error?: string;
  warning?: string;
}

const PLATFORM_DOMAINS: Partial<Record<Platform, { domains: string[]; name: string; example: string }>> = {
  instagram: {
    domains: ['instagram.com', 'instagr.am'],
    name: 'Instagram',
    example: 'https://instagram.com/p/CXYZ... ou @nom_utilisateur',
  },
  tiktok: {
    domains: ['tiktok.com', 'vm.tiktok.com', 'vt.tiktok.com'],
    name: 'TikTok',
    example: 'https://tiktok.com/@utilisateur/video/123... ou @nom_utilisateur',
  },
  youtube: {
    domains: ['youtube.com', 'youtu.be'],
    name: 'YouTube',
    example: 'https://youtube.com/watch?v=... ou https://youtu.be/...',
  },
  facebook: {
    domains: ['facebook.com', 'fb.watch', 'fb.me', 'fb.com'],
    name: 'Facebook',
    example: 'https://facebook.com/... ou https://fb.watch/...',
  },
  telegram: {
    domains: ['t.me', 'telegram.me', 'telegram.dog'],
    name: 'Telegram',
    example: 'https://t.me/nom_canal ou @nom_canal',
  },
  twitter: {
    domains: ['twitter.com', 'x.com'],
    name: 'X (Twitter)',
    example: 'https://x.com/compte/status/123... ou @compte',
  },
  spotify: {
    domains: ['spotify.com', 'open.spotify.com'],
    name: 'Spotify',
    example: 'https://open.spotify.com/track/... ou playlist',
  },
  linkedin: {
    domains: ['linkedin.com'],
    name: 'LinkedIn',
    example: 'https://linkedin.com/posts/... ou profil',
  },
  traffic: {
    domains: [],
    name: 'Site Web / URL',
    example: 'https://monsite.com/article',
  },
  discord: {
    domains: ['discord.gg', 'discord.com'],
    name: 'Discord',
    example: 'https://discord.gg/invitation',
  },
  twitch: {
    domains: ['twitch.tv'],
    name: 'Twitch',
    example: 'https://twitch.tv/streameur',
  },
  threads: {
    domains: ['threads.net'],
    name: 'Threads',
    example: 'https://threads.net/@utilisateur/post/...',
  },
  pinterest: {
    domains: ['pinterest.com', 'pin.it'],
    name: 'Pinterest',
    example: 'https://pinterest.com/pin/...',
  },
  audiomack: {
    domains: ['audiomack.com'],
    name: 'Audiomack',
    example: 'https://audiomack.com/artiste/song/...',
  },
  soundcloud: {
    domains: ['soundcloud.com'],
    name: 'SoundCloud',
    example: 'https://soundcloud.com/artiste/track',
  },
  kick: {
    domains: ['kick.com'],
    name: 'Kick',
    example: 'https://kick.com/streameur',
  },
  snapchat: {
    domains: ['snapchat.com', 'story.snapchat.com'],
    name: 'Snapchat',
    example: 'https://snapchat.com/add/pseudo ou pseudo ou Spotlight',
  },
};

/**
 * Validates target link or username strictly against platform criteria
 */
export function validateOrderLink(rawLink: string, platform?: Platform): LinkValidationResult {
  const link = (rawLink || '').trim();

  if (!link) {
    return {
      isValid: false,
      detectedType: 'empty',
      error: 'Veuillez saisir un lien cible ou un nom d’utilisateur.',
      helperTip: platform && PLATFORM_DOMAINS[platform] ? PLATFORM_DOMAINS[platform]?.example : undefined,
    };
  }

  // Detect spaces in the middle of link
  if (/\s/.test(link)) {
    return {
      isValid: false,
      detectedType: 'invalid',
      error: 'Le lien ou identifiant ne doit pas contenir d’espaces.',
    };
  }

  // Minimum length check
  if (link.length < 3) {
    return {
      isValid: false,
      detectedType: 'invalid',
      error: 'Le lien est trop court (minimum 3 caractères).',
    };
  }

  // Handle detection (@username or simple handle)
  const isHandle = link.startsWith('@') || (/^[a-zA-Z0-9_.-]{3,30}$/.test(link) && !link.includes('.'));
  
  if (isHandle) {
    // If handle is allowed for this platform
    if (platform === 'traffic') {
      return {
        isValid: false,
        detectedType: 'invalid',
        error: 'Pour le trafic web, vous devez renseigner une URL complète (ex: https://monsite.com).',
      };
    }
    return {
      isValid: true,
      detectedType: 'handle',
      warning: link.startsWith('@') ? undefined : 'Conseil : Ajoutez "@" devant l’identifiant si c’est un profil.',
    };
  }

  // URL format detection
  const isUrl = /^https?:\/\//i.test(link) || /^(www\.|[a-zA-Z0-9-]+\.[a-z]{2,})/i.test(link);
  if (!isUrl && !link.includes('/')) {
    // If not a recognized URL or handle
    return {
      isValid: false,
      detectedType: 'invalid',
      error: 'Format de lien non reconnu. Saisissez une URL valide (https://...) ou un identifiant (@compte).',
    };
  }

  let parsedHostname = '';
  try {
    const withProto = /^https?:\/\//i.test(link) ? link : `https://${link}`;
    parsedHostname = new URL(withProto).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    parsedHostname = '';
  }

  const hostMatchesDomain = (host: string, domains: string[]): boolean => {
    if (!host) return false;
    return domains.some((d) => host === d || host.endsWith(`.${d}`));
  };

  // Cross-platform advisory / mismatch check using exact hostname matching (no substring false positives)
  if (platform && parsedHostname) {
    for (const [otherPlat, meta] of Object.entries(PLATFORM_DOMAINS)) {
      if (otherPlat !== platform && meta?.domains?.length) {
        if (hostMatchesDomain(parsedHostname, meta.domains)) {
          // For 'other' or 'traffic' tools, allow any valid URL with just a helpful note
          if (platform === 'other' || platform === 'traffic') {
            return {
              isValid: true,
              detectedType: 'url',
              helperTip: PLATFORM_DOMAINS[platform]?.example,
            };
          }
          return {
            isValid: false,
            detectedType: 'url',
            platformMismatch: meta.name,
            error: `Ce lien correspond à ${meta.name}, mais vous avez sélectionné un service ${
              PLATFORM_DOMAINS[platform]?.name || platform
            }.`,
          };
        }
      }
    }

    // Check if link matches the expected platform domains
    const expectedMeta = PLATFORM_DOMAINS[platform];
    if (expectedMeta && expectedMeta.domains.length > 0) {
      const matchesExpected = hostMatchesDomain(parsedHostname, expectedMeta.domains);
      if (!matchesExpected && !isHandle) {
        return {
          isValid: true, // Allow shortened/custom links with gentle non-blocking tip
          detectedType: 'url',
          warning: `Vérifiez que ce lien mène bien vers un contenu ${expectedMeta.name}.`,
          helperTip: expectedMeta.example,
        };
      }
    }
  } else if (platform && !parsedHostname) {
    // Fallback for unusual/custom identifiers accepted by SMM providers
    const expectedMeta = PLATFORM_DOMAINS[platform];
    if (expectedMeta && !isUrl && !isHandle) {
      return {
        isValid: true,
        detectedType: 'handle',
        warning: `Assurez-vous que ce lien ou identifiant correspond bien à ${expectedMeta.name}.`,
        helperTip: expectedMeta.example,
      };
    }
  }

  return {
    isValid: true,
    detectedType: 'url',
    helperTip: platform && PLATFORM_DOMAINS[platform] ? PLATFORM_DOMAINS[platform]?.example : undefined,
  };
}

/**
 * Validates order quantity strictly against service limits (min, max)
 */
export function validateOrderQuantity(
  quantity: number | undefined | null,
  min: number,
  max: number
): QuantityValidationResult {
  const num = typeof quantity === 'number' ? quantity : parseInt(String(quantity || 0), 10);

  if (isNaN(num) || num <= 0) {
    return {
      isValid: false,
      isTooLow: true,
      isTooHigh: false,
      min,
      max,
      error: `Veuillez spécifier une quantité valide supérieure à 0. (Minimum : ${min.toLocaleString()})`,
    };
  }

  if (num < min) {
    return {
      isValid: false,
      isTooLow: true,
      isTooHigh: false,
      min,
      max,
      error: `Quantité inférieure au minimum autorisé (${min.toLocaleString()} requis).`,
    };
  }

  if (num > max) {
    return {
      isValid: false,
      isTooLow: false,
      isTooHigh: true,
      min,
      max,
      error: `Quantité supérieure au maximum autorisé (${max.toLocaleString()} max).`,
    };
  }

  return {
    isValid: true,
    isTooLow: false,
    isTooHigh: false,
    min,
    max,
  };
}

/**
 * Validates mass order text line-by-line with deep checks
 */
export function validateMassOrderText(
  text: string,
  services: SMMService[]
): {
  lines: MassOrderParsedLine[];
  validCount: number;
  invalidCount: number;
  totalQuantity: number;
  totalEstimatedCostUSD: number;
} {
  const serviceMap = new Map<number, SMMService>();
  services.forEach((s) => serviceMap.set(s.id, s));

  const rawLines = text.split('\n');
  const parsedLines: MassOrderParsedLine[] = [];
  let validCount = 0;
  let invalidCount = 0;
  let totalQuantity = 0;
  let totalEstimatedCostUSD = 0;

  rawLines.forEach((rawLine, idx) => {
    const trimmed = rawLine.trim();
    if (!trimmed) return; // Skip empty lines

    const lineNum = idx + 1;
    const parts = trimmed.split('|').map((p) => p.trim());

    if (parts.length < 3) {
      invalidCount++;
      parsedLines.push({
        lineNumber: lineNum,
        rawLine: trimmed,
        isValid: false,
        error: 'Format invalide. 3 éléments requis séparés par "|" : service_id | lien | quantité',
      });
      return;
    }

    const serviceId = parseInt(parts[0], 10);
    const link = parts[1];
    const qty = parseInt(parts[2], 10);

    if (isNaN(serviceId)) {
      invalidCount++;
      parsedLines.push({
        lineNumber: lineNum,
        rawLine: trimmed,
        isValid: false,
        error: `ID de service invalide "${parts[0]}".`,
      });
      return;
    }

    const service = serviceMap.get(serviceId);
    if (!service) {
      invalidCount++;
      parsedLines.push({
        lineNumber: lineNum,
        rawLine: trimmed,
        isValid: false,
        serviceId,
        error: `Service #${serviceId} introuvable dans le catalogue.`,
      });
      return;
    }

    const linkValidation = validateOrderLink(link, service.platform);
    if (!linkValidation.isValid) {
      invalidCount++;
      parsedLines.push({
        lineNumber: lineNum,
        rawLine: trimmed,
        isValid: false,
        serviceId,
        serviceName: service.name,
        link,
        error: `Lien invalide : ${linkValidation.error}`,
      });
      return;
    }

    const qtyValidation = validateOrderQuantity(qty, service.min, service.max);
    if (!qtyValidation.isValid) {
      invalidCount++;
      parsedLines.push({
        lineNumber: lineNum,
        rawLine: trimmed,
        isValid: false,
        serviceId,
        serviceName: service.name,
        link,
        quantity: qty,
        error: qtyValidation.error,
      });
      return;
    }

    // Valid Line: Apply exact displayed price for other (unit) and traffic (minimum displayed price)
    const isOther = service.platform === 'other' || (service.min === 1 && service.max === 1);
    const isTraffic = service.platform === 'traffic';
    let estimatedCost: number;
    if (isOther) {
      estimatedCost = service.ratePer1kUSD * qty;
    } else if (isTraffic) {
      estimatedCost = qty <= 1000 ? service.ratePer1kUSD : (service.ratePer1kUSD / 1000) * qty;
    } else {
      estimatedCost = (service.ratePer1kUSD / 1000) * qty;
    }
    validCount++;
    totalQuantity += qty;
    totalEstimatedCostUSD += estimatedCost;

    parsedLines.push({
      lineNumber: lineNum,
      rawLine: trimmed,
      isValid: true,
      serviceId,
      serviceName: service.name,
      link,
      quantity: qty,
      ratePer1kUSD: service.ratePer1kUSD,
      estimatedCostUSD: estimatedCost,
      warning: linkValidation.warning,
    });
  });

  return {
    lines: parsedLines,
    validCount,
    invalidCount,
    totalQuantity,
    totalEstimatedCostUSD: Number(totalEstimatedCostUSD.toFixed(4)),
  };
}
