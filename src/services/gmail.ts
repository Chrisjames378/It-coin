export interface GmailProfile {
  emailAddress: string;
  messagesTotal: number;
  threadsTotal: number;
  historyId?: string;
}

export interface GmailMessageItem {
  id: string;
  threadId: string;
  from: string;
  to: string;
  subject: string;
  date: string;
  snippet: string;
  bodyText: string;
  unread: boolean;
}

export class GmailAuthError extends Error {
  constructor(message = 'Your Gmail session expired. Please reconnect your Google account.') {
    super(message);
    this.name = 'GmailAuthError';
  }
}

const GMAIL_BASE = 'https://gmail.googleapis.com/gmail/v1/users/me';

function decodeBase64Url(input: string): string {
  try {
    const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
    const pad = normalized.length % 4;
    const padded = pad ? normalized + '='.repeat(4 - pad) : normalized;
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder('utf-8', { fatal: false }).decode(bytes);
  } catch {
    return '';
  }
}

function encodeBase64UrlUtf8(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

interface GmailPart {
  mimeType?: string;
  body?: { data?: string };
  parts?: GmailPart[];
}

function extractPlainText(payload?: GmailPart): string {
  if (!payload) return '';
  if (payload.mimeType === 'text/plain' && payload.body?.data) {
    return decodeBase64Url(payload.body.data);
  }
  if (Array.isArray(payload.parts)) {
    for (const part of payload.parts) {
      if (part.mimeType === 'text/plain' && part.body?.data) {
        return decodeBase64Url(part.body.data);
      }
    }
    for (const part of payload.parts) {
      const nested = extractPlainText(part);
      if (nested) return nested;
    }
  }
  if (payload.body?.data && payload.mimeType !== 'text/html') {
    return decodeBase64Url(payload.body.data);
  }
  if (payload.mimeType === 'text/html' && payload.body?.data) {
    // Strip HTML tags safely to plain text without injecting raw HTML
    const raw = decodeBase64Url(payload.body.data);
    return raw.replace(/<style[\s\S]*?<\/style>/gi, '').replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  }
  return '';
}

function headerValue(headers: Array<{ name?: string; value?: string }> | undefined, target: string): string {
  if (!headers) return '';
  const match = headers.find((h) => h.name?.toLowerCase() === target.toLowerCase());
  return match?.value || '';
}

function sanitizeHeaderField(val: string): string {
  // Prevent CRLF header injection
  return val.replace(/[\r\n]+/g, ' ').trim();
}

async function gmailFetch(path: string, accessToken: string, init?: RequestInit): Promise<Response> {
  const res = await fetch(`${GMAIL_BASE}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      ...(init?.headers || {}),
    },
  });
  if (res.status === 401) {
    throw new GmailAuthError();
  }
  if (!res.ok) {
    let detail = `Gmail API request failed (${res.status}).`;
    try {
      const errJson = (await res.json()) as { error?: { message?: string } };
      if (errJson?.error?.message) detail = errJson.error.message;
    } catch {
      // keep default error text
    }
    throw new Error(detail);
  }
  return res;
}

export async function fetchGmailProfile(accessToken: string): Promise<GmailProfile> {
  const res = await gmailFetch('/profile', accessToken);
  const data = (await res.json()) as {
    emailAddress?: string;
    messagesTotal?: number;
    threadsTotal?: number;
    historyId?: string;
  };
  return {
    emailAddress: String(data.emailAddress || ''),
    messagesTotal: Number(data.messagesTotal || 0),
    threadsTotal: Number(data.threadsTotal || 0),
    historyId: data.historyId ? String(data.historyId) : undefined,
  };
}

export async function fetchGmailMessages(
  accessToken: string,
  options: { maxResults?: number; query?: string } = {}
): Promise<GmailMessageItem[]> {
  const params = new URLSearchParams();
  params.set('maxResults', String(Math.min(20, Math.max(1, options.maxResults || 12))));
  if (options.query && options.query.trim()) {
    params.set('q', options.query.trim());
  }

  const listRes = await gmailFetch(`/messages?${params.toString()}`, accessToken);
  const listJson = (await listRes.json()) as { messages?: Array<{ id: string; threadId: string }> };
  const refs = listJson.messages || [];
  if (refs.length === 0) return [];

  const detailed = await Promise.all(
    refs.map(async (ref): Promise<GmailMessageItem | null> => {
      try {
        const msgRes = await gmailFetch(`/messages/${encodeURIComponent(ref.id)}?format=full`, accessToken);
        const m = (await msgRes.json()) as {
          id?: string;
          threadId?: string;
          snippet?: string;
          labelIds?: string[];
          payload?: GmailPart & { headers?: Array<{ name?: string; value?: string }> };
        };
        const headers = m.payload?.headers;
        const bodyText = extractPlainText(m.payload) || String(m.snippet || '');
        return {
          id: String(m.id || ref.id),
          threadId: String(m.threadId || ref.threadId),
          from: headerValue(headers, 'From') || 'Unknown sender',
          to: headerValue(headers, 'To'),
          subject: headerValue(headers, 'Subject') || '(No subject)',
          date: headerValue(headers, 'Date'),
          snippet: String(m.snippet || ''),
          bodyText,
          unread: Array.isArray(m.labelIds) && m.labelIds.includes('UNREAD'),
        };
      } catch (err) {
        if (err instanceof GmailAuthError) throw err;
        return null;
      }
    })
  );

  return detailed.filter((item): item is GmailMessageItem => item !== null);
}

export async function sendGmailMessage(
  accessToken: string,
  payload: { to: string; subject: string; body: string }
): Promise<{ id: string }> {
  const cleanTo = sanitizeHeaderField(payload.to);
  const cleanSubject = sanitizeHeaderField(payload.subject);
  if (!cleanTo || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanTo)) {
    throw new Error('Enter a valid recipient email address.');
  }
  if (!cleanSubject) {
    throw new Error('Enter a subject line before sending.');
  }

  const rfcMessage = [
    `To: ${cleanTo}`,
    `Subject: ${cleanSubject}`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset="UTF-8"',
    '',
    payload.body,
  ].join('\r\n');

  const raw = encodeBase64UrlUtf8(rfcMessage);
  const res = await gmailFetch('/messages/send', accessToken, {
    method: 'POST',
    body: JSON.stringify({ raw }),
  });
  const json = (await res.json()) as { id?: string };
  return { id: String(json.id || '') };
}
