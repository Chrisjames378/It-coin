import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getEffectiveScanCursor,
  getInitialCursor,
  getNextBlockRange,
  getRewindBlock,
  getReorgResetCursor,
  getSafeTip,
  hasCanonicalHash,
} from './chain-indexer-utils.js';

test('safe tip never advances beyond configured confirmations', () => {
  assert.equal(getSafeTip(100n, 12n), 88n);
  assert.equal(getSafeTip(12n, 12n), 0n);
  assert.equal(getSafeTip(4n, 12n), 0n);
});

test('initial cursor starts immediately before the first block to scan', () => {
  assert.equal(getInitialCursor(500n, 900n), 499n);
  assert.equal(getInitialCursor(0n, 5000n), 2999n);
  assert.equal(getInitialCursor(0n, 100n), 0n);
});

test('block ranges are contiguous, bounded and never exceed safe tip', () => {
  assert.deepEqual(getNextBlockRange(99n, 250n, 100n), { fromBlock: 100n, toBlock: 199n });
  assert.deepEqual(getNextBlockRange(199n, 250n, 100n), { fromBlock: 200n, toBlock: 250n });
  assert.equal(getNextBlockRange(250n, 250n, 100n), null);
  assert.equal(getNextBlockRange(251n, 250n, 100n), null);
});

test('reorg rewind stays within the chain start boundary', () => {
  assert.equal(getRewindBlock(100n, 12n), 88n);
  assert.equal(getRewindBlock(5n, 12n), 0n);
  assert.equal(getRewindBlock(0n, 12n), 0n);
});

test('canonical hash comparison is case insensitive and rejects missing hashes', () => {
  assert.equal(hasCanonicalHash('0xAbCd', '0xabcd'), true);
  assert.equal(hasCanonicalHash('0x1234', '0xabcd'), false);
  assert.equal(hasCanonicalHash(null, '0xabcd'), false);
  assert.equal(hasCanonicalHash('0xabcd', undefined), false);
});

test('invalid block configuration is rejected', () => {
  assert.throws(() => getSafeTip(10n, -1n), /negative/);
  assert.throws(() => getInitialCursor(-1n, 10n), /invalid/);
  assert.throws(() => getNextBlockRange(0n, 10n, 0n), /invalid/);
  assert.throws(() => getRewindBlock(1n, -1n), /invalid/);
});

test('deep reorg recovery resets to the first configured index block', () => {
  assert.equal(getReorgResetCursor(500n), 499n);
  assert.equal(getReorgResetCursor(500n, 300n), 300n);
  assert.equal(getReorgResetCursor(500n, 0n), 0n);
  assert.equal(getReorgResetCursor(0n), 0n);
  assert.throws(() => getReorgResetCursor(-1n), /negative/);
});

test('effective scan cursor never scans below the configured start block', () => {
  assert.equal(getEffectiveScanCursor(3000n, 5000n), 4999n);
  assert.equal(getEffectiveScanCursor(6000n, 5000n), 6000n);
  assert.equal(getEffectiveScanCursor(0n, 0n), 0n);
  assert.throws(() => getEffectiveScanCursor(-1n, 10n), /negative/);
});
