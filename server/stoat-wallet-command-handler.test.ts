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
  await handler({ userId: 'member1', serverId: 'other', channelId: 'channel1' }, { type: 'Message', content: '!itcoin help' });
  assert.equal(replied, false);
});

test('help is replied to using the trusted principal', async () => {
  let reply = '';
  let actor = '';
  const handler = createStoatWalletCommandHandler(baseConfig({ onReply: async (principal: { userId: string }, message: string) => { actor = principal.userId; reply = message; } }) as never);
  await handler({ userId: 'member1', serverId: 'server1', channelId: 'channel1' }, { type: 'Message', content: '!itcoin help' });
  assert.equal(actor, 'member1');
  assert.match(reply, /never requests a seed phrase or private key/i);
});

test('ignores non-message events and unrecognized commands', async () => {
  let calls = 0;
  const handler = createStoatWalletCommandHandler(baseConfig({ onReply: async () => { calls += 1; } }) as never);
  await handler({ userId: 'member1', serverId: 'server1', channelId: 'channel1' }, { type: 'Ready' });
  await handler({ userId: 'member1', serverId: 'server1', channelId: 'channel1' }, { type: 'Message', content: '!itcoin admin' });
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
  await handler({ userId: 'member1', serverId: 'server1', channelId: 'channel1' }, { type: 'Message', content: '!itcoin help' });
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
  await handler({ userId: 'member1', serverId: 'server1', channelId: 'channel1' }, { type: 'Message', content: '!itcoin holder' });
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
    handler({ userId: 'member1', serverId: 'server1', channelId: 'channel1' }, { type: 'Message', content: '!itcoin holder' }),
    /Base Sepolia/,
  );
  assert.equal(reply, '');
});


test('link command creates a short-lived challenge for the trusted Stoat principal in a transaction', async () => {
  const sql: string[] = [];
  let replied = '';
  let released = false;
  const client = {
    query: async (statement: string) => {
      sql.push(statement);
      if (statement.includes('select count(*)::int as count')) return { rows: [{ count: 0 }], rowCount: 1 };
      return { rows: [], rowCount: 1 };
    },
    release: () => { released = true; },
  };
  const pool = {
    query: async () => ({ rows: [{ request_count: 1 }], rowCount: 1 }),
    connect: async () => client,
  };
  const handler = createStoatWalletCommandHandler(baseConfig({
    pool,
    onReply: async (_principal: unknown, message: string) => { replied = message; },
  }) as never);
  await handler(
    { userId: 'trusted_member', serverId: 'server1', channelId: 'channel1' },
    { type: 'Message', content: '!itcoin link 0x2222222222222222222222222222222222222222' },
  );
  assert.equal(sql[0], 'begin');
  assert.ok(sql.some((statement) => statement.includes('pg_advisory_xact_lock')));
  assert.ok(sql.some((statement) => statement.includes('insert into stoat_wallet_link_challenges')));
  assert.equal(sql.at(-1), 'commit');
  assert.equal(released, true);
  assert.match(replied, /trusted_member/);
  assert.match(replied, /Nonce: [a-f0-9]{64}/);
  assert.match(replied, /does not authorize a token transfer/i);
});

test('link command rolls back and releases its database client when challenge creation fails', async () => {
  const sql: string[] = [];
  let released = false;
  let replied = false;
  const client = {
    query: async (statement: string) => {
      sql.push(statement);
      if (statement.includes('select count(*)::int as count')) return { rows: [{ count: 5 }], rowCount: 1 };
      return { rows: [], rowCount: 1 };
    },
    release: () => { released = true; },
  };
  const pool = {
    query: async () => ({ rows: [{ request_count: 1 }], rowCount: 1 }),
    connect: async () => client,
  };
  const handler = createStoatWalletCommandHandler(baseConfig({
    pool,
    onReply: async () => { replied = true; },
  }) as never);
  await assert.rejects(
    handler(
      { userId: 'trusted_member', serverId: 'server1', channelId: 'channel1' },
      { type: 'Message', content: '!itcoin link 0x2222222222222222222222222222222222222222' },
    ),
    /Too many pending wallet-link challenges/,
  );
  assert.ok(sql.includes('rollback'));
  assert.equal(sql.includes('commit'), false);
  assert.equal(released, true);
  assert.equal(replied, false);
});
