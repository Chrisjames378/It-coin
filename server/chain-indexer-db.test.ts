import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import pg from 'pg';

const connectionString = process.env.TEST_DATABASE_URL;
const enabled = Boolean(connectionString);
const { Pool } = pg;
const pool = enabled ? new Pool({ connectionString, max: 2 }) : null;
const tokenAddress = `0x${randomBytes(20).toString('hex')}`;
const chainId = 84532;

before(async () => {
  if (!pool) return;
  const schemaPath = path.join(path.dirname(fileURLToPath(import.meta.url)), 'schema.sql');
  await pool.query(await readFile(schemaPath, 'utf8'));
});

after(async () => {
  if (pool) {
    await pool.query('delete from chain_transfer_events where chain_id = $1 and token_address = $2', [chainId, tokenAddress]);
    await pool.query('delete from chain_indexer_state where chain_id = $1 and token_address = $2', [chainId, tokenAddress]);
    await pool.end();
  }
});

function insertEvent(txHash: string, logIndex: number, blockNumber: number) {
  return pool!.query(
    `insert into chain_transfer_events
      (chain_id, token_address, transaction_hash, log_index, block_number, block_hash,
       from_address, to_address, amount_base_units, finalized)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9, true)
     on conflict (chain_id, token_address, transaction_hash, log_index) do nothing
     returning transaction_hash`,
    [chainId, tokenAddress, txHash, logIndex, blockNumber, `0x${'a'.repeat(64)}`,
      `0x${'1'.repeat(40)}`, `0x${'2'.repeat(40)}`, '12345678901234567890'],
  );
}

test('PostgreSQL indexer event identity is idempotent across duplicate delivery', { skip: !enabled }, async () => {
  const txHash = `0x${randomBytes(32).toString('hex')}`;
  const first = await insertEvent(txHash, 0, 101);
  const duplicate = await insertEvent(txHash, 0, 101);
  const distinctLog = await insertEvent(txHash, 1, 101);
  assert.equal(first.rowCount, 1);
  assert.equal(duplicate.rowCount, 0);
  assert.equal(distinctLog.rowCount, 1);
  const count = await pool!.query(
    'select count(*)::int as count from chain_transfer_events where chain_id = $1 and token_address = $2 and transaction_hash = $3',
    [chainId, tokenAddress, txHash],
  );
  assert.equal(count.rows[0].count, 2);
});

test('PostgreSQL indexer event and cursor updates roll back atomically', { skip: !enabled }, async () => {
  const txHash = `0x${randomBytes(32).toString('hex')}`;
  const client = await pool!.connect();
  try {
    await client.query('begin');
    await client.query(
      'insert into chain_indexer_state (chain_id, token_address, last_scanned_block, index_start_block) values ($1, $2, 90, 80)',
      [chainId, tokenAddress],
    );
    await client.query(
      `insert into chain_transfer_events
        (chain_id, token_address, transaction_hash, log_index, block_number, block_hash,
         from_address, to_address, amount_base_units, finalized)
       values ($1, $2, $3, 0, 91, $4, $5, $6, '100', true)`,
      [chainId, tokenAddress, txHash, `0x${'b'.repeat(64)}`, `0x${'1'.repeat(40)}`, `0x${'2'.repeat(40)}`],
    );
    await client.query('rollback');
  } finally {
    client.release();
  }
  const state = await pool!.query(
    'select 1 from chain_indexer_state where chain_id = $1 and token_address = $2',
    [chainId, tokenAddress],
  );
  const event = await pool!.query(
    'select 1 from chain_transfer_events where chain_id = $1 and token_address = $2 and transaction_hash = $3',
    [chainId, tokenAddress, txHash],
  );
  assert.equal(state.rowCount, 0);
  assert.equal(event.rowCount, 0);
});

test('PostgreSQL deep-reorg cleanup removes orphaned events above the reset cursor', { skip: !enabled }, async () => {
  const txA = `0x${randomBytes(32).toString('hex')}`;
  const txB = `0x${randomBytes(32).toString('hex')}`;
  await insertEvent(txA, 0, 120);
  await insertEvent(txB, 0, 121);
  await pool!.query(
    'delete from chain_transfer_events where chain_id = $1 and token_address = $2 and block_number > $3',
    [chainId, tokenAddress, 120],
  );
  const remaining = await pool!.query(
    'select transaction_hash from chain_transfer_events where chain_id = $1 and token_address = $2 and transaction_hash = any($3::text[])',
    [chainId, tokenAddress, [txA, txB]],
  );
  assert.deepEqual(remaining.rows.map((row: { transaction_hash: string }) => row.transaction_hash), [txA]);
});
