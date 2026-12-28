import test from 'node:test';
import assert from 'node:assert/strict';
import { privateKeyToAccount } from 'viem/accounts';
import { formatRevoltWalletLinkMessage, verifyRevoltWalletLinkSignature, type RevoltWalletLinkChallenge } from './revolt-wallet-link.js';

const account = privateKeyToAccount('0x0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef');
const challenge: RevoltWalletLinkChallenge = {
  domain: 'it-coin-testnet.onrender.com',
  revoltUserId: 'stoatUser_123',
  walletAddress: account.address,
  nonce: 'a'.repeat(64),
  issuedAt: 1_800_000_000,
  expiresAt: 1_800_000_300,
  chainId: 84532,
};

test('wallet-link message binds Stoat identity, wallet, Base Sepolia and expiry', () => {
  const message = formatRevoltWalletLinkMessage(challenge);
  assert.match(message, /stoatUser_123/);
  assert.match(message, new RegExp(account.address));
  assert.match(message, /Chain ID: 84532/);
  assert.match(message, /Nonce: a{64}/);
  assert.match(message, /does not authorize a token transfer/);
});

test('valid wallet signature verifies only within the challenge time window', async () => {
  const message = formatRevoltWalletLinkMessage(challenge);
  const signature = await account.signMessage({ message });
  assert.equal(await verifyRevoltWalletLinkSignature(challenge, signature, 1_800_000_100), true);
  assert.equal(await verifyRevoltWalletLinkSignature(challenge, signature, 1_800_000_300), false);
  assert.equal(await verifyRevoltWalletLinkSignature(challenge, signature, 1_799_999_999), false);
});

test('signature cannot be reused for a different Stoat identity, wallet or nonce', async () => {
  const signature = await account.signMessage({ message: formatRevoltWalletLinkMessage(challenge) });
  assert.equal(await verifyRevoltWalletLinkSignature({ ...challenge, revoltUserId: 'another-user' }, signature, 1_800_000_100), false);
  assert.equal(await verifyRevoltWalletLinkSignature({ ...challenge, nonce: 'b'.repeat(64) }, signature, 1_800_000_100), false);
  assert.equal(await verifyRevoltWalletLinkSignature({ ...challenge, walletAddress: '0x0000000000000000000000000000000000000001' }, signature, 1_800_000_100), false);
});

test('malformed challenges and signatures are rejected', async () => {
  assert.throws(() => formatRevoltWalletLinkMessage({ ...challenge, chainId: 1 } as unknown as RevoltWalletLinkChallenge), /Base Sepolia/);
  assert.throws(() => formatRevoltWalletLinkMessage({ ...challenge, domain: 'https://evil.example' }), /domain/);
  assert.equal(await verifyRevoltWalletLinkSignature(challenge, 'not-a-signature', 1_800_000_100), false);
});
