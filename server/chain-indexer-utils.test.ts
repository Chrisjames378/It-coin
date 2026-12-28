import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getEffectiveScanCursor,
  getInitialCursor,
  getNextBlockRange,
  getReorgResetCursor,
  getRewindBlock,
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


test('reorg rewind window is bounded at genesis and rejects invalid values', () => {
  assert.equal(getRewindBlock(100n, 12n), 88n);
  assert.equal(getRewindBlock(12n, 12n), 0n);
  assert.equal(getRewindBlock(3n, 12n), 0n);
  assert.equal(getRewindBlock(100n, 0n), 100n);
  assert.throws(() => getRewindBlock(-1n), /invalid/);
  assert.throws(() => getRewindBlock(10n, -1n), /invalid/);
});

test('block range planner remains contiguous for a wide set of cursors and chunk sizes', () => {
  for (let safeTip = 0n; safeTip <= 80n; safeTip += 1n) {
    for (let chunkSize = 1n; chunkSize <= 13n; chunkSize += 1n) {
      let cursor = 0n;
      let expectedNext = 1n;
      while (cursor < safeTip) {
        const range = getNextBlockRange(cursor, safeTip, chunkSize);
        assert.ok(range, 'a range must exist while the cursor is behind the safe tip');
        assert.equal(range.fromBlock, expectedNext);
        assert.ok(range.toBlock >= range.fromBlock);
        assert.ok(range.toBlock <= safeTip);
        assert.ok(range.toBlock - range.fromBlock + 1n <= chunkSize);
        cursor = range.toBlock;
        expectedNext = cursor + 1n;
      }
      assert.equal(getNextBlockRange(cursor, safeTip, chunkSize), null);
    }
  }
});

test('initial backfill cursor never moves past the safe tip or below genesis', () => {
  for (let safeTip = 0n; safeTip <= 5000n; safeTip += 37n) {
    const cursor = getInitialCursor(0n, safeTip);
    assert.ok(cursor >= 0n);
    assert.ok(cursor <= safeTip);
    assert.equal(getEffectiveScanCursor(cursor, 0n), cursor);
  }
  assert.throws(() => getInitialCursor(0n, 10n, 0n), /invalid/);
});
