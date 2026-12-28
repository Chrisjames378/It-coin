export type BlockRange = { fromBlock: bigint; toBlock: bigint };

export function getSafeTip(latestBlock: bigint, confirmations: bigint): bigint {
  if (confirmations < 0n) throw new Error('Confirmation depth cannot be negative.');
  return latestBlock > confirmations ? latestBlock - confirmations : 0n;
}

export function getInitialCursor(startBlock: bigint, safeTip: bigint, backfillWindow = 2000n): bigint {
  if (startBlock < 0n || safeTip < 0n || backfillWindow < 1n) throw new Error('Indexer block configuration is invalid.');
  const firstBlock = startBlock > 0n ? startBlock : (safeTip > backfillWindow ? safeTip - backfillWindow : 0n);
  return firstBlock > 0n ? firstBlock - 1n : 0n;
}

export function getNextBlockRange(cursor: bigint, safeTip: bigint, chunkSize: bigint): BlockRange | null {
  if (cursor < 0n || safeTip < 0n || chunkSize < 1n) throw new Error('Indexer block range is invalid.');
  if (cursor >= safeTip) return null;
  const fromBlock = cursor + 1n;
  const proposedEnd = fromBlock + chunkSize - 1n;
  return { fromBlock, toBlock: proposedEnd > safeTip ? safeTip : proposedEnd };
}

export function getRewindBlock(cursor: bigint, reorgWindow = 12n): bigint {
  if (cursor < 0n || reorgWindow < 0n) throw new Error('Indexer reorganisation window is invalid.');
  return cursor > reorgWindow ? cursor - reorgWindow : 0n;
}

export function hasCanonicalHash(storedHash: string | null | undefined, currentHash: string | null | undefined): boolean {
  if (!storedHash || !currentHash) return false;
  return storedHash.toLowerCase() === currentHash.toLowerCase();
}

export function getReorgResetCursor(indexStartBlock: bigint, safeTip?: bigint): bigint {
  if (indexStartBlock < 0n || (safeTip !== undefined && safeTip < 0n)) throw new Error('Indexer start block cannot be negative.');
  const initial = indexStartBlock > 0n ? indexStartBlock - 1n : 0n;
  return safeTip !== undefined && initial > safeTip ? safeTip : initial;
}

export function getEffectiveScanCursor(persistedCursor: bigint, indexStartBlock: bigint): bigint {
  if (persistedCursor < 0n || indexStartBlock < 0n) throw new Error('Indexer cursor cannot be negative.');
  const minimumCursor = indexStartBlock > 0n ? indexStartBlock - 1n : 0n;
  return persistedCursor > minimumCursor ? persistedCursor : minimumCursor;
}
