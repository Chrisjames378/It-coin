export const DEFAULT_PROTONMAIL_ADDRESS = 'it.coin.crytpoapp@protonmail.com';
export const PROTON_WEBMAIL_URL = 'https://mail.proton.me/';
export const PROTONMAIL_STORAGE_KEY = 'it_coin_protonmail_address';

export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isValidEmail(email: string): boolean {
  const clean = email.trim();
  return clean.length >= 5 && clean.length <= 160 && EMAIL_REGEX.test(clean);
}

export function loadSavedProtonMail(): string {
  try {
    const saved = localStorage.getItem(PROTONMAIL_STORAGE_KEY);
    if (saved && isValidEmail(saved)) return saved.trim();
  } catch {
    // ignore storage errors
  }
  return DEFAULT_PROTONMAIL_ADDRESS;
}

export function saveProtonMail(email: string): void {
  try {
    localStorage.setItem(PROTONMAIL_STORAGE_KEY, email.trim());
  } catch {
    // ignore storage errors
  }
}

export function sanitizeEmailHeader(val: string): string {
  return val.replace(/[\r\n]+/g, ' ').trim();
}

export function buildSafeMailtoHref(
  to: string,
  subject?: string,
  body?: string
): string | null {
  const cleanTo = sanitizeEmailHeader(to);
  if (!isValidEmail(cleanTo)) return null;

  const params: string[] = [];
  if (subject && subject.trim()) {
    params.push(`subject=${encodeURIComponent(sanitizeEmailHeader(subject).slice(0, 140))}`);
  }
  if (body && body.trim()) {
    // Keep mailto URI safely within browser/client length limits
    params.push(`body=${encodeURIComponent(body.trim().slice(0, 1600))}`);
  }
  return params.length > 0 ? `mailto:${cleanTo}?${params.join('&')}` : `mailto:${cleanTo}`;
}
