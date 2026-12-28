import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateStoatHolderEligibility, getStoatHolderSnapshot } from './stoat-holder-verification.js';

const wallet = '0x0000000000000000000000000000000000000001';
const token = '0x0000000000000000000000000000000000000002';

function dependencies(options: { chainId?: number; linked?: boolean; balance?: bigint; walletAddress?: string } = {}) {
  const queries: unknown[] = [];
  const reads: unknown[] = [];
  const database = {
    async query(sql: string, params: unknown[]) {
      queries.push({ sql, params });
      return options.linked === false
        ? { rowCount: 0, rows: [] }
        : { rowCount: 1, rows: [{ wallet_address: options.walletAddress ?? wallet }] };
    },
  };
  const chainClient = {
    chain: { id: options.chainId ?? 84532 },
    async readContract(args: unknown) {
      reads.push(args);
      return options.balance ?? 123456789n;
    },
  };
  return { database, chainClient, queries, reads };
}

test('returns linked wallet and raw token balance from Base Sepolia', async () => {
  const deps = dependencies();
  const result = await getStoatHolderSnapshot(deps.database as never, deps.chainClient as never, 'stoat_user_1', token);
  assert.deepEqual(result, {
    linked: true,
    walletAddress: wallet,
    chainId: 84532,
    balance: '123456789',
  });
  assert.equal(deps.reads.length, 1);
  assert.match((deps.queries[0] as { sql: string }).sql, /chain_id = 84532/);
});

test('returns unlinked without making an RPC request', async () => {
  const deps = dependencies({ linked: false });
  const result = await getStoatHolderSnapshot(deps.database as never, deps.chainClient as never, 'stoat_user_2', token);
  assert.deepEqual(result, { linked: false });
  assert.equal(deps.reads.length, 0);
});

test('rejects a non-Base-Sepolia chain before querying the database', async () => {
  const deps = dependencies({ chainId: 1 });
  await assert.rejects(
    getStoatHolderSnapshot(deps.database as never, deps.chainClient as never, 'stoat_user_3', token),
    /restricted to Base Sepolia/,
  );
  assert.equal(deps.queries.length, 0);
});

test('rejects malformed Stoat identity before querying the database', async () => {
  const deps = dependencies();
  await assert.rejects(
    getStoatHolderSnapshot(deps.database as never, deps.chainClient as never, 'bad user id', token),
    /Stoat user ID is invalid/,
  );
  assert.equal(deps.queries.length, 0);
});

test('holder threshold uses exact integer base units and includes the boundary', () => {
  assert.deepEqual(
    evaluateStoatHolderEligibility({ linked: true, balance: '1000000000000000000' }, '1000000000000000000'),
    { eligible: true, reason: 'threshold_met', balance: '1000000000000000000' },
  );
  assert.deepEqual(
    evaluateStoatHolderEligibility({ linked: true, balance: '999999999999999999' }, '1000000000000000000'),
    { eligible: false, reason: 'below_threshold' },
  );
});

test('unlinked wallets and invalid thresholds can never qualify', () => {
  assert.deepEqual(
    evaluateStoatHolderEligibility({ linked: false }, '1'),
    { eligible: false, reason: 'wallet_not_linked' },
  );
  assert.deepEqual(
    evaluateStoatHolderEligibility({ linked: true, balance: '999' }, '-1'),
    { eligible: false, reason: 'invalid_threshold' },
  );
  assert.deepEqual(
    evaluateStoatHolderEligibility({ linked: true, balance: '999' }, '0'),
    { eligible: false, reason: 'invalid_threshold' },
  );
});


test('rejects an untrusted or malformed token address before querying the database', async () => {
  const deps = dependencies();
  await assert.rejects(
    getStoatHolderSnapshot(deps.database as never, deps.chainClient as never, 'stoat_user_4', 'not-an-address'),
  );
  assert.equal(deps.queries.length, 0);
  assert.equal(deps.reads.length, 0);
});

test('propagates Base Sepolia RPC failures instead of returning a false zero balance', async () => {
  const deps = dependencies();
  deps.chainClient.readContract = async () => {
    throw new Error('Base Sepolia RPC unavailable');
  };
  await assert.rejects(
    getStoatHolderSnapshot(deps.database as never, deps.chainClient as never, 'stoat_user_5', token),
    /Base Sepolia RPC unavailable/,
  );
});


test('rejects a zero token contract before querying the database', async () => {
  const deps = dependencies();
  await assert.rejects(
    getStoatHolderSnapshot(
      deps.database as never,
      deps.chainClient as never,
      'stoat_user_6',
      '0x0000000000000000000000000000000000000000',
    ),
    /must not be the zero address/,
  );
  assert.equal(deps.queries.length, 0);
  assert.equal(deps.reads.length, 0);
});

test('rejects a zero linked wallet before making an RPC request', async () => {
  const deps = dependencies({ walletAddress: '0x0000000000000000000000000000000000000000' });
  await assert.rejects(
    getStoatHolderSnapshot(deps.database as never, deps.chainClient as never, 'stoat_user_7', token),
    /Linked wallet address must not be the zero address/,
  );
  assert.equal(deps.reads.length, 0);
});


test('malformed balances and non-integer thresholds never qualify', () => {
  for (const balance of ['', '-1', '1.2', 'NaN']) {
    assert.deepEqual(
      evaluateStoatHolderEligibility({ linked: true, balance }, '1'),
      { eligible: false, reason: 'below_threshold' },
    );
  }
  for (const threshold of ['', '-1', '1.5', '0']) {
    assert.deepEqual(
      evaluateStoatHolderEligibility({ linked: true, balance: '999' }, threshold),
      { eligible: false, reason: 'invalid_threshold' },
    );
  }
});

test('does not treat a linked snapshot without a valid balance as eligible', () => {
  assert.deepEqual(
    evaluateStoatHolderEligibility({ linked: true, balance: 'not-a-number' }, '1'),
    { eligible: false, reason: 'below_threshold' },
  );
});
