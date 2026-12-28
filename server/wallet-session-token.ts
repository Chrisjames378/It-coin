import { createHmac, timingSafeEqual } from 'node:crypto';

export interface WalletSessionClaims {
  sub: string;
  exp: number;
  jti: string;
}

const addressPattern = /^0x[a-fA-F0-9]{40}$/;
const sessionIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function createWalletSessionToken(address: string, expiresAt: number, sessionId: string, secret: string): string {
  if (!addressPattern.test(address)) throw new Error('Invalid wallet address.');
  if (!Number.isSafeInteger(expiresAt) || expiresAt <= 0) throw new Error('Invalid session expiry.');
  if (!sessionIdPattern.test(sessionId)) throw new Error('Invalid session ID.');
  if (!secret) throw new Error('Session secret is required.');
  const payload = Buffer.from(JSON.stringify({ sub: address.toLowerCase(), exp: expiresAt, jti: sessionId })).toString('base64url');
  const signature = createHmac('sha256', secret).update(payload).digest('base64url');
  return `${payload}.${signature}`;
}

export function verifyWalletSessionToken(token: string | undefined, secret: string | undefined, nowSeconds = Math.floor(Date.now() / 1000)): WalletSessionClaims | null {
  if (!secret || !token?.startsWith('Bearer ')) return null;
  const parts = token.slice(7).split('.');
  if (parts.length !== 2) return null;
  const [payload, signature] = parts;
  if (!payload || !signature || !/^[A-Za-z0-9_-]+$/.test(payload) || !/^[A-Za-z0-9_-]+$/.test(signature)) return null;
  const expected = createHmac('sha256', secret).update(payload).digest('base64url');
  const suppliedBytes = Buffer.from(signature);
  const expectedBytes = Buffer.from(expected);
  if (suppliedBytes.length !== expectedBytes.length || !timingSafeEqual(suppliedBytes, expectedBytes)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString()) as { sub?: unknown; exp?: unknown; jti?: unknown };
    if (typeof parsed.sub !== 'string' || !addressPattern.test(parsed.sub)) return null;
    if (typeof parsed.exp !== 'number' || !Number.isSafeInteger(parsed.exp) || parsed.exp <= nowSeconds) return null;
    if (typeof parsed.jti !== 'string' || !sessionIdPattern.test(parsed.jti)) return null;
    return { sub: parsed.sub, exp: parsed.exp, jti: parsed.jti };
  } catch {
    return null;
  }
}
