import assert from 'node:assert/strict';
import test from 'node:test';
import { createStoatWalletCommandHandler } from './stoat-wallet-command-handler.js';

const baseConfig = (overrides: Record<string, unknown> = {}) => ({
  pool: { connect: async () => { throw new Error('unexpected database connection'); }, query: async () => ({ rows: [{ request_count: 1 }], rowCount: 1 }) },
  chainClient: { chain: { id: 84532 }, readContract: async () => 0n },
  configuredServerId: 'server1',
  walletLinkDomain: 'it-coin.example',
  tokenAddress: '0x1111111111111111111111111111111111111111',
  minimumHolderBalanceBaseUnits: '100',
  onReply: async (_principal: unknown, _message: string) => {},
  ...overrides,
});

test('ignores events from another server before database or reply access', async () => {
  let replied = false;
  const handler = createStoatWalletCommandHandler(baseConfig({ onReply: async () => { replied = true; } }) as never);
  await handler({ userId: 'member1', serverId: 'other' }, { type: 'Message', content: '!itcoin help' });
  assert.equal(replied, false);
});

test('help is replied to using the trusted principal', async () => {
  let reply = '';
  let actor = '';
  const handler = createStoatWalletCommandHandler(baseConfig({ onReply: async (principal: { userId: string }, message: string) => { actor = principal.userId; reply = message; } }) as never);
  await handler({ userId: 'member1', serverId: 'server1' }, { type: 'Message', content: '!itcoin help' });
  assert.equal(actor, 'member1');
  assert.match(reply, /never requests a seed phrase or private key/i);
});

test('ignores non-message events and unrecognized commands', async () => {
  let calls = 0;
  const handler = createStoatWalletCommandHandler(baseConfig({ onReply: async () => { calls += 1; } }) as never);
  await handler({ userId: 'member1', serverId: 'server1' }, { type: 'Ready' });
  await handler({ userId: 'member1', serverId: 'server1' }, { type: 'Message', content: '!itcoin admin' });
  assert.equal(calls, 0);
});


test('silently drops commands when the durable rate limit is exhausted', async () => {
  let replied = false;
  const pool = {
    connect: async () => { throw new Error('unexpected database connection'); },
    query: async () => ({ rows: [], rowCount: 0 }),
  };
  const handler = createStoatWalletCommandHandler(baseConfig({
    pool,
    onReply: async () => { replied = true; },
  }) as never);
  await handler({ userId: 'member1', serverId: 'server1' }, { type: 'Message', content: '!itcoin help' });
  assert.equal(replied, false);
});
