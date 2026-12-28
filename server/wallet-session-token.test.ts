import assert from 'node:assert/strict';
import test from 'node:test';
import { createHmac } from 'node:crypto';
import { createWalletSessionToken, verifyWalletSessionToken } from './wallet-session-token.js';

const secret = 'test-only-session-secret-with-sufficient-entropy';
const address = '0x1234567890abcdef1234567890abcdef12345678';
const sessionId = '550e8400-e29b-41d4-a716-446655440000';
const expiry = 2_000_000_000;

test('creates and verifies a wallet session bound to its session ID', () => {
  const token = createWalletSessionToken(address, expiry, sessionId, secret);
  assert.deepEqual(verifyWalletSessionToken(`Bearer ${token}`, secret, 1_900_000_000), {
    sub: address,
    exp: expiry,
    jti: sessionId,
  });
});

test('rejects a token signed with a different secret', () => {
  const token = createWalletSessionToken(address, expiry, sessionId, secret);
  assert.equal(verifyWalletSessionToken(`Bearer ${token}`, 'different-secret', 1_900_000_000), null);
});

test('rejects payload or signature tampering', () => {
  const token = createWalletSessionToken(address, expiry, sessionId, secret);
  const [payload, signature] = token.split('.');
  const alterFirst = (value: string) => `${value[0] === 'A' ? 'B' : 'A'}${value.slice(1)}`;
  const changedPayload = `${alterFirst(payload)}.${signature}`;
  const changedSignature = `${payload}.${alterFirst(signature)}`;
  assert.equal(verifyWalletSessionToken(`Bearer ${changedPayload}`, secret, 1_900_000_000), null);
  assert.equal(verifyWalletSessionToken(`Bearer ${changedSignature}`, secret, 1_900_000_000), null);
});

test('rejects expired, malformed and extra-segment bearer tokens', () => {
  const token = createWalletSessionToken(address, expiry, sessionId, secret);
  assert.equal(verifyWalletSessionToken(`Bearer ${token}`, secret, expiry), null);
  assert.equal(verifyWalletSessionToken(`Bearer ${token}.extra`, secret, 1_900_000_000), null);
  assert.equal(verifyWalletSessionToken('Basic token', secret, 1_900_000_000), null);
  assert.equal(verifyWalletSessionToken(undefined, secret, 1_900_000_000), null);
});

test('rejects claims without a valid wallet address or session UUID', () => {
  const invalidAddressPayload = Buffer.from(JSON.stringify({ sub: 'not-an-address', exp: expiry, jti: sessionId })).toString('base64url');
  const invalidAddressSig = createHmac('sha256', secret).update(invalidAddressPayload).digest('base64url');
  assert.equal(verifyWalletSessionToken(`Bearer ${invalidAddressPayload}.${invalidAddressSig}`, secret, 1_900_000_000), null);

  const invalidSessionPayload = Buffer.from(JSON.stringify({ sub: address, exp: expiry, jti: 'not-a-uuid' })).toString('base64url');
  const invalidSessionSig = createHmac('sha256', secret).update(invalidSessionPayload).digest('base64url');
  assert.equal(verifyWalletSessionToken(`Bearer ${invalidSessionPayload}.${invalidSessionSig}`, secret, 1_900_000_000), null);
});

test('rejects invalid token inputs at creation', () => {
  assert.throws(() => createWalletSessionToken('bad', expiry, sessionId, secret));
  assert.throws(() => createWalletSessionToken(address, 0, sessionId, secret));
  assert.throws(() => createWalletSessionToken(address, expiry, 'bad-id', secret));
  assert.throws(() => createWalletSessionToken(address, expiry, sessionId, ''));
});

import { revokeWalletSession } from './wallet-session-revocation.js';

test('revokes only the active session matching the signed ID and wallet', async () => {
  const calls: Array<{ sql: string; values: unknown[] }> = [];
  const revoked = await revokeWalletSession(async (sql, values) => {
    calls.push({ sql, values });
    return { rowCount: 1 };
  }, { sub: address.toUpperCase().replace('0X', '0x'), jti: sessionId });

  assert.equal(revoked, true);
  assert.equal(calls.length, 1);
  assert.match(calls[0].sql, /session_id = \\$1 and address = \\$2 and revoked_at is null/);
  assert.deepEqual(calls[0].values, [sessionId, address]);
});

test('treats missing or previously revoked sessions as an idempotent logout', async () => {
  let calls = 0;
  const revoked = await revokeWalletSession(async () => {
    calls += 1;
    return { rowCount: 0 };
  }, { sub: address, jti: sessionId });

  assert.equal(revoked, false);
  assert.equal(calls, 1);
});
