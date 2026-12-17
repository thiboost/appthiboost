import { GoogleAuthProvider, signInWithPopup, onAuthStateChanged, User } from 'firebase/auth';
import { auth } from '../firebase';
import firebaseConfig from '../../firebase-applet-config.json';

// Official Gmail OAuth Scopes requested and configured
export const GMAIL_SCOPES: string[] = [
  'https://mail.google.com/',
  'https://www.googleapis.com/auth/gmail.addons.current.action.compose',
  'https://www.googleapis.com/auth/gmail.addons.current.message.action',
  'https://www.googleapis.com/auth/gmail.addons.current.message.metadata',
  'https://www.googleapis.com/auth/gmail.addons.current.message.readonly',
  'https://www.googleapis.com/auth/gmail.compose',
  'https://www.googleapis.com/auth/gmail.insert',
  'https://www.googleapis.com/auth/gmail.labels',
  'https://www.googleapis.com/auth/gmail.metadata',
  'https://www.googleapis.com/auth/gmail.modify',
  'https://www.googleapis.com/auth/gmail.readonly',
  'https://www.googleapis.com/auth/gmail.send',
  'https://www.googleapis.com/auth/gmail.settings.basic',
  'https://www.googleapis.com/auth/gmail.settings.sharing',
];

// IN-MEMORY CACHE FOR ACCESS TOKEN (MANDATORY: DO NOT PERSIST TO LOCALSTORAGE)
let cachedAccessToken: string | null = null;
let cachedGmailProfile: GmailProfile | null = null;
let isSigningIn = false;

export interface GmailProfile {
  emailAddress: string;
  messagesTotal: number;
  threadsTotal: number;
  historyId: string;
}

export interface GmailHeader {
  name: string;
  value: string;
}

export interface GmailMessageSummary {
  id: string;
  threadId: string;
  snippet?: string;
  internalDate?: string;
  labelIds?: string[];
  from?: string;
  to?: string;
  subject?: string;
  date?: string;
  isUnread?: boolean;
  isStarred?: boolean;
}

export interface GmailMessageDetail extends GmailMessageSummary {
  bodyText?: string;
  bodyHtml?: string;
  headers: GmailHeader[];
  attachments?: Array<{
    filename: string;
    mimeType: string;
    size: number;
    attachmentId: string;
  }>;
}

export interface SendEmailPayload {
  to: string;
  subject: string;
  body: string;
  cc?: string;
  bcc?: string;
  isHtml?: boolean;
}

// Clear in-memory token on Firebase sign out
onAuthStateChanged(auth, (user: User | null) => {
  if (!user) {
    cachedAccessToken = null;
    cachedGmailProfile = null;
  }
});

/**
 * Get current in-memory access token
 */
export const getAccessToken = async (): Promise<string | null> => {
  return cachedAccessToken;
};

/**
 * Check if Gmail is currently connected with a valid token
 */
export const isGmailConnected = (): boolean => {
  return Boolean(cachedAccessToken);
};

/**
 * Sign in and request Gmail scopes using Firebase GoogleAuthProvider
 */
export const connectGmail = async (): Promise<{ user: User; accessToken: string }> => {
  if (isSigningIn) {
    throw new Error('Connexion Google déjà en cours...');
  }

  isSigningIn = true;
  try {
    const provider = new GoogleAuthProvider();
    // Add all specified Gmail scopes
    GMAIL_SCOPES.forEach((scope) => {
      provider.addScope(scope);
    });
    // Ensure account selection and explicit consent
    provider.setCustomParameters({
      prompt: 'consent select_account',
      access_type: 'offline',
    });

    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);

    if (!credential?.accessToken) {
      throw new Error("Impossible d'obtenir le jeton d'accès Google avec les autorisations Gmail.");
    }

    cachedAccessToken = credential.accessToken;
    return {
      user: result.user,
      accessToken: cachedAccessToken,
    };
  } catch (error: any) {
    console.error('Erreur de connexion Gmail OAuth:', error);
    throw error;
  } finally {
    isSigningIn = false;
  }
};
export const signInWithGmail = connectGmail;

/**
 * Disconnect Gmail from in-memory cache
 */
export const disconnectGmail = (): void => {
  cachedAccessToken = null;
  cachedGmailProfile = null;
};
export const signOutGmail = disconnectGmail;

/**
 * Helper to make authorized calls to the Gmail REST API
 */
async function gmailApiFetch(endpoint: string, options: RequestInit = {}): Promise<any> {
  const token = await getAccessToken();
  if (!token) {
    throw new Error('Aucun compte Gmail connecté. Veuillez vous connecter avec Google.');
  }

  const url = endpoint.startsWith('http') ? endpoint : `https://gmail.googleapis.com/gmail/v1/users/me${endpoint}`;

  const headers = new Headers(options.headers || {});
  headers.set('Authorization', `Bearer ${token}`);
  if (!headers.has('Content-Type') && options.method && options.method !== 'GET') {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(url, {
    ...options,
    headers,
  });

  if (!res.ok) {
    let errorDetail = '';
    try {
      const errJson = await res.json();
      errorDetail = errJson.error?.message || JSON.stringify(errJson);
    } catch {
      errorDetail = await res.text();
    }

    if (res.status === 401) {
      cachedAccessToken = null;
      throw new Error("Session Gmail expirée ou non autorisée. Veuillez vous reconnecter.");
    }
    throw new Error(`Erreur Gmail (${res.status}): ${errorDetail || res.statusText}`);
  }

  // Handle 204 No Content
  if (res.status === 204) {
    return true;
  }

  return res.json();
}

/**
 * Fetch connected Gmail user profile
 */
export const fetchGmailProfile = async (): Promise<GmailProfile> => {
  const data = await gmailApiFetch('/profile');
  cachedGmailProfile = {
    emailAddress: data.emailAddress,
    messagesTotal: data.messagesTotal || 0,
    threadsTotal: data.threadsTotal || 0,
    historyId: data.historyId || '',
  };
  return cachedGmailProfile;
};

/**
 * List messages with optional label filter and search query
 */
export const listGmailMessages = async (params: {
  labelIds?: string[];
  q?: string;
  maxResults?: number;
  pageToken?: string;
} = {}): Promise<{
  messages: GmailMessageSummary[];
  nextPageToken?: string;
  resultSizeEstimate?: number;
}> => {
  const queryParts: string[] = [];
  if (params.maxResults) queryParts.push(`maxResults=${params.maxResults}`);
  if (params.pageToken) queryParts.push(`pageToken=${encodeURIComponent(params.pageToken)}`);
  if (params.q) queryParts.push(`q=${encodeURIComponent(params.q)}`);
  if (params.labelIds && params.labelIds.length > 0) {
    params.labelIds.forEach((label) => queryParts.push(`labelIds=${encodeURIComponent(label)}`));
  }

  const queryString = queryParts.length > 0 ? `?${queryParts.join('&')}` : '';
  const data = await gmailApiFetch(`/messages${queryString}`);

  const rawMessages: Array<{ id: string; threadId: string }> = data.messages || [];

  if (rawMessages.length === 0) {
    return {
      messages: [],
      nextPageToken: data.nextPageToken,
      resultSizeEstimate: data.resultSizeEstimate || 0,
    };
  }

  // Fetch metadata details for the messages in parallel (up to 15 at a time for performance)
  const summaries: GmailMessageSummary[] = await Promise.all(
    rawMessages.slice(0, 20).map(async (msg) => {
      try {
        const detail = await gmailApiFetch(
          `/messages/${msg.id}?format=metadata&metadataHeaders=Subject&metadataHeaders=From&metadataHeaders=To&metadataHeaders=Date`
        );
        const headers: GmailHeader[] = detail.payload?.headers || [];
        const getHeader = (name: string) => headers.find((h) => h.name.toLowerCase() === name.toLowerCase())?.value || '';

        return {
          id: detail.id,
          threadId: detail.threadId,
          snippet: detail.snippet ? decodeHtmlEntities(detail.snippet) : '',
          internalDate: detail.internalDate,
          labelIds: detail.labelIds || [],
          from: getHeader('From'),
          to: getHeader('To'),
          subject: getHeader('Subject') || '(Sans objet)',
          date: getHeader('Date'),
          isUnread: Boolean(detail.labelIds?.includes('UNREAD')),
          isStarred: Boolean(detail.labelIds?.includes('STARRED')),
        };
      } catch (err) {
        console.warn(`Erreur de chargement metadata message ${msg.id}:`, err);
        return {
          id: msg.id,
          threadId: msg.threadId,
          subject: '(Message non disponible)',
        };
      }
    })
  );

  return {
    messages: summaries,
    nextPageToken: data.nextPageToken,
    resultSizeEstimate: data.resultSizeEstimate || 0,
  };
};

/**
 * Fetch complete message details including parsed body
 */
export const getGmailMessageDetail = async (id: string): Promise<GmailMessageDetail> => {
  const detail = await gmailApiFetch(`/messages/${id}?format=full`);
  const headers: GmailHeader[] = detail.payload?.headers || [];
  const getHeader = (name: string) => headers.find((h) => h.name.toLowerCase() === name.toLowerCase())?.value || '';

  const { bodyText, bodyHtml, attachments } = extractMessageBody(detail.payload);

  return {
    id: detail.id,
    threadId: detail.threadId,
    snippet: detail.snippet ? decodeHtmlEntities(detail.snippet) : '',
    internalDate: detail.internalDate,
    labelIds: detail.labelIds || [],
    from: getHeader('From'),
    to: getHeader('To'),
    subject: getHeader('Subject') || '(Sans objet)',
    date: getHeader('Date'),
    isUnread: Boolean(detail.labelIds?.includes('UNREAD')),
    isStarred: Boolean(detail.labelIds?.includes('STARRED')),
    headers,
    bodyText,
    bodyHtml,
    attachments,
  };
};

/**
 * Send an email via Gmail REST API
 * (MUST be called ONLY after explicit user confirmation)
 */
export const sendGmailMessage = async (payload: SendEmailPayload): Promise<{ id: string; threadId: string }> => {
  const encodedEmail = createRfc2822Message(payload);
  const data = await gmailApiFetch('/messages/send', {
    method: 'POST',
    body: JSON.stringify({
      raw: encodedEmail,
    }),
  });

  return {
    id: data.id,
    threadId: data.threadId,
  };
};

/**
 * Move message to Trash
 * (MUST be called ONLY after explicit user confirmation)
 */
export const trashGmailMessage = async (id: string): Promise<void> => {
  await gmailApiFetch(`/messages/${id}/trash`, {
    method: 'POST',
  });
};

/**
 * Modify message labels (mark read/unread, star/unstar)
 */
export const modifyGmailLabels = async (
  id: string,
  addLabelIds: string[] = [],
  removeLabelIds: string[] = []
): Promise<any> => {
  return await gmailApiFetch(`/messages/${id}/modify`, {
    method: 'POST',
    body: JSON.stringify({
      addLabelIds,
      removeLabelIds,
    }),
  });
};

/**
 * Mark a message as read
 */
export const markMessageAsRead = async (id: string): Promise<void> => {
  await modifyGmailLabels(id, [], ['UNREAD']);
};

/**
 * Mark a message as unread
 */
export const markMessageAsUnread = async (id: string): Promise<void> => {
  await modifyGmailLabels(id, ['UNREAD'], []);
};

/**
 * Toggle Star status of a message
 */
export const toggleMessageStar = async (id: string, currentlyStarred: boolean): Promise<void> => {
  if (currentlyStarred) {
    await modifyGmailLabels(id, [], ['STARRED']);
  } else {
    await modifyGmailLabels(id, ['STARRED'], []);
  }
};

// ==========================================
// INTERNAL HELPERS (RFC 2822 & MIME ENCODING)
// ==========================================

function decodeHtmlEntities(str: string): string {
  const txt = document.createElement('textarea');
  txt.innerHTML = str;
  return txt.value;
}

function base64UrlEncode(str: string): string {
  // UTF-8 safe base64 encoding
  const utf8Bytes = encodeURIComponent(str).replace(/%([0-9A-F]{2})/g, (_, p1) =>
    String.fromCharCode(parseInt(p1, 16))
  );
  return btoa(utf8Bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlDecode(str: string): string {
  let base64 = str.replace(/-/g, '+').replace(/_/g, '/');
  while (base64.length % 4) {
    base64 += '=';
  }
  try {
    const rawBinary = atob(base64);
    return decodeURIComponent(
      Array.prototype.map.call(rawBinary, (c: string) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2)).join('')
    );
  } catch {
    return atob(base64);
  }
}

function createRfc2822Message(payload: SendEmailPayload): string {
  const boundary = `__ThiBoost_Boundary_${Date.now()}__`;
  const isHtml = payload.isHtml !== false;

  const headers: string[] = [
    `To: ${payload.to}`,
    `Subject: =?utf-8?B?${btoa(encodeURIComponent(payload.subject).replace(/%([0-9A-F]{2})/g, (_, p1) => String.fromCharCode(parseInt(p1, 16))))}?=`,
    'MIME-Version: 1.0',
  ];

  if (payload.cc) headers.push(`Cc: ${payload.cc}`);
  if (payload.bcc) headers.push(`Bcc: ${payload.bcc}`);

  if (isHtml) {
    headers.push(`Content-Type: text/html; charset="UTF-8"`);
    headers.push('Content-Transfer-Encoding: 7bit');
    return base64UrlEncode(`${headers.join('\r\n')}\r\n\r\n${payload.body}`);
  } else {
    headers.push(`Content-Type: text/plain; charset="UTF-8"`);
    headers.push('Content-Transfer-Encoding: 7bit');
    return base64UrlEncode(`${headers.join('\r\n')}\r\n\r\n${payload.body}`);
  }
}

function extractMessageBody(payload: any): {
  bodyText?: string;
  bodyHtml?: string;
  attachments?: Array<{ filename: string; mimeType: string; size: number; attachmentId: string }>;
} {
  let bodyText = '';
  let bodyHtml = '';
  const attachments: Array<{ filename: string; mimeType: string; size: number; attachmentId: string }> = [];

  if (!payload) return { bodyText, bodyHtml, attachments };

  function parsePart(part: any) {
    if (part.filename && part.body?.attachmentId) {
      attachments.push({
        filename: part.filename,
        mimeType: part.mimeType,
        size: part.body.size || 0,
        attachmentId: part.body.attachmentId,
      });
    }

    if (part.mimeType === 'text/plain' && part.body?.data) {
      bodyText += base64UrlDecode(part.body.data);
    } else if (part.mimeType === 'text/html' && part.body?.data) {
      bodyHtml += base64UrlDecode(part.body.data);
    }

    if (part.parts && Array.isArray(part.parts)) {
      part.parts.forEach(parsePart);
    }
  }

  parsePart(payload);

  return {
    bodyText: bodyText.trim(),
    bodyHtml: bodyHtml.trim(),
    attachments,
  };
}
