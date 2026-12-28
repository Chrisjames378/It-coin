import assert from 'node:assert/strict';
import test from 'node:test';
import { consumeStoatCommandRateLimit } from './stoat-command-rate-limit.js';

test('uses one atomic database upsert for a command window', async () => {
  let captured: { sql: string; values: unknown[] } | undefined;
  const allowed = await consumeStoatCommandRateLimit({
    query: async (sql: string, values: unknown[]) => {
      captured = { sql, values };
      return { rowCount: 1, rows: [{ request_count: 1 }] };
    },
  } as never, 'member_1', 'holder', 8, 45);
  assert.equal(allowed, true);
  assert.match(captured!.sql, /on conflict \(stoat_user_id, command_kind\) do update/i);
  assert.match(captured!.sql, /returning request_count/i);
  assert.deepEqual(captured!.values, ['member_1', 'holder', 45, 8]);
});

test('denies a command when the atomic upsert hits its limit', async () => {
  const allowed = await consumeStoatCommandRateLimit({
    query: async () => ({ rowCount: 0, rows: [] }),
  } as never, 'member_1', 'help');
  assert.equal(allowed, false);
});

test('rejects malformed identities and unsafe limits before database access', async () => {
  let calls = 0;
  const pool = { query: async () => { calls += 1; return { rowCount: 1, rows: [] }; } };
  await assert.rejects(consumeStoatCommandRateLimit(pool as never, 'bad user', 'help'), /Invalid Stoat user ID/);
  await assert.rejects(consumeStoatCommandRateLimit(pool as never, 'member1', 'help', 0), /between 1 and 100/);
  await assert.rejects(consumeStoatCommandRateLimit(pool as never, 'member1', 'help', 10, 2), /between 5 and 3600/);
  assert.equal(calls, 0);
});
