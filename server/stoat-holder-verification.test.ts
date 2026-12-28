import test from 'node:test';
import assert from 'node:assert/strict';
import { getStoatHolderSnapshot } from './stoat-holder-verification.js';

const wallet = '0x0000000000000000000000000000000000000001';
const token = '0x0000000000000000000000000000000000000002';

function dependencies(options: { chainId?: number; linked?: boolean; balance?: bigint } = {}) {
  const queries: unknown[] = [];
  const reads: unknown[] = [];
  const database = {
    async query(sql: string, params: unknown[]) {
      queries.push({ sql, params });
      return options.linked === false
        ? { rowCount: 0, rows: [] }
        : { rowCount: 1, rows: [{ wallet_address: wallet }] };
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
