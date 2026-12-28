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


test('holder command reports read-only eligibility from the linked Base Sepolia wallet', async () => {
  const queries: string[] = [];
  let balanceReads = 0;
  let reply = '';
  const pool = {
    connect: async () => { throw new Error('unexpected database connection'); },
    query: async (sql: string) => {
      queries.push(sql);
      if (sql.includes('stoat_command_rate_limits')) return { rows: [{ request_count: 1 }], rowCount: 1 };
      if (sql.includes('stoat_wallet_links')) return {
        rows: [{ wallet_address: '0x2222222222222222222222222222222222222222' }],
        rowCount: 1,
      };
      throw new Error('unexpected SQL query');
    },
  };
  const chainClient = {
    chain: { id: 84532 },
    readContract: async () => { balanceReads += 1; return 150n; },
  };
  const handler = createStoatWalletCommandHandler(baseConfig({
    pool,
    chainClient,
    onReply: async (_principal: unknown, message: string) => { reply = message; },
  }) as never);
  await handler({ userId: 'member1', serverId: 'server1' }, { type: 'Message', content: '!itcoin holder' });
  assert.equal(balanceReads, 1);
  assert.match(reply, /meets the configured Base Sepolia holder threshold/i);
  assert.match(reply, /No role changes have been made/i);
  const walletLinkQueries = queries.filter((sql) => sql.includes('stoat_wallet_links'));
  assert.equal(walletLinkQueries.length, 1);
  assert.equal(walletLinkQueries.some((sql) => /\\b(insert|update|delete)\\b/i.test(sql)), false);
});

test('holder command refuses to query balances on a non-Base-Sepolia chain', async () => {
  let reply = '';
  const pool = {
    connect: async () => { throw new Error('unexpected database connection'); },
    query: async (sql: string) => sql.includes('stoat_command_rate_limits')
      ? { rows: [{ request_count: 1 }], rowCount: 1 }
      : { rows: [{ wallet_address: '0x2222222222222222222222222222222222222222' }], rowCount: 1 },
  };
  const handler = createStoatWalletCommandHandler(baseConfig({
    pool,
    chainClient: { chain: { id: 1 }, readContract: async () => { throw new Error('must not read'); } },
    onReply: async (_principal: unknown, message: string) => { reply = message; },
  }) as never);
  await assert.rejects(
    handler({ userId: 'member1', serverId: 'server1' }, { type: 'Message', content: '!itcoin holder' }),
    /Base Sepolia/,
  );
  assert.equal(reply, '');
});
