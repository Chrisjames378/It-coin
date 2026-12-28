import { getAddress, parseAbiItem, type Address } from 'viem';
import { withRpcRetry } from './chain-rpc-policy.js';
import { createPublicClient, defineChain, http } from 'viem';
import type { PoolClient } from 'pg';
import { pool } from './db.js';
import { getEffectiveScanCursor, getInitialCursor, getNextBlockRange, getReorgResetCursor, getSafeTip, hasCanonicalHash } from './chain-indexer-utils.js';

const transferEvent = parseAbiItem('event Transfer(address indexed from, address indexed to, uint256 value)');
const confirmationDepth = BigInt(Math.max(1, Number(process.env.IT_INDEXER_CONFIRMATIONS || 12)));
const chunkSize = BigInt(Math.max(100, Math.min(1000, Number(process.env.IT_INDEXER_CHUNK_SIZE || 500))));
const pollIntervalMs = Math.max(5000, Number(process.env.IT_INDEXER_POLL_MS || 10000));

function indexerConfig() {
  const chainId = Number(process.env.IT_CHAIN_ID);
  if (chainId !== 84532) throw new Error('Chain indexer is restricted to Base Sepolia (84532).');
  const rpcUrl = process.env.IT_RPC_URL;
  const tokenValue = process.env.IT_TOKEN_ADDRESS;
  if (!rpcUrl || !tokenValue) throw new Error('IT_RPC_URL and IT_TOKEN_ADDRESS are required for chain indexing.');
  const tokenAddress = getAddress(tokenValue);
  const chain = defineChain({
    id: chainId,
    name: process.env.IT_CHAIN_NAME || 'Base Sepolia',
    nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 },
    rpcUrls: { default: { http: [rpcUrl] } },
    blockExplorers: { default: { name: 'BaseScan', url: process.env.IT_EXPLORER_URL || 'https://sepolia.basescan.org' } },
  });
  return { chainId, tokenAddress, client: createPublicClient({ chain, transport: http(rpcUrl, { timeout: 12000 }) }) };
}

export function startChainIndexer() {
  const config = indexerConfig();
  let stopped = false;
  let running = false;
  let lastError: string | null = null;
  let lastSuccessAt: string | null = null;
  let timer: ReturnType<typeof setInterval> | undefined;

  const tick = async () => {
    if (stopped || running) return;
    running = true;
    let db: PoolClient;
    try {
      db = await pool.connect();
    } catch (error) {
      running = false;
      lastError = error instanceof Error ? error.message : 'Database connection unavailable.';
      console.error('IT Coin chain indexer could not connect to PostgreSQL', lastError);
      return;
    }
    const lockName = `itcoin-chain-indexer:${config.chainId}:${config.tokenAddress.toLowerCase()}`;
    let locked = false;
    try {
      const lock = await db.query('select pg_try_advisory_lock(hashtext($1)) as locked', [lockName]);
      locked = lock.rows[0]?.locked === true;
      if (!locked) return;

      const latestBlock = await withRpcRetry(() => config.client.getBlockNumber());
      const safeTip = getSafeTip(latestBlock, confirmationDepth);
      const startBlock = BigInt(Math.max(0, Number(process.env.IT_INDEXER_START_BLOCK || 0)));
      const firstBlock = startBlock > 0n ? startBlock : (safeTip > 2000n ? safeTip - 2000n : 0n);
      const initialCursor = getInitialCursor(startBlock, safeTip);
      await db.query(
        `insert into chain_indexer_state (chain_id, token_address, last_scanned_block, index_start_block)
         values ($1, $2, $3, $4) on conflict (chain_id, token_address) do nothing`,
        [config.chainId, config.tokenAddress.toLowerCase(), initialCursor.toString(), firstBlock.toString()],
      );

      let state = await db.query(
        'select last_scanned_block, index_start_block, last_scanned_hash from chain_indexer_state where chain_id = $1 and token_address = $2',
        [config.chainId, config.tokenAddress.toLowerCase()],
      );
      let cursor = BigInt(state.rows[0].last_scanned_block);
      const storedHash = state.rows[0].last_scanned_hash as string | null;
      const indexStartBlock = BigInt(state.rows[0].index_start_block || 0);

      if (cursor > 0n && storedHash) {
        const canonical = cursor <= latestBlock ? await withRpcRetry(() => config.client.getBlock({ blockNumber: cursor })) : null;
        if (!canonical || !hasCanonicalHash(storedHash, canonical.hash)) {
          // Reset the entire configured indexing window: a fixed 12-block rewind can leave
          // orphaned events behind when a provider reports a deeper reorganisation.
          const rewindTo = getReorgResetCursor(indexStartBlock, safeTip);
          const rewindBlock = await withRpcRetry(() => config.client.getBlock({ blockNumber: rewindTo }));
          await db.query('begin');
          try {
            await db.query(
              'delete from chain_transfer_events where chain_id = $1 and token_address = $2 and block_number > $3',
              [config.chainId, config.tokenAddress.toLowerCase(), rewindTo.toString()],
            );
            await db.query(
              `update chain_indexer_state set last_scanned_block = $3, last_scanned_hash = $4,
               last_error = null, updated_at = now() where chain_id = $1 and token_address = $2`,
              [config.chainId, config.tokenAddress.toLowerCase(), rewindTo.toString(), rewindBlock.hash],
            );
            await db.query('commit');
            cursor = rewindTo;
          } catch (error) {
            await db.query('rollback');
            throw error;
          }
        }
      }

      cursor = getEffectiveScanCursor(cursor, indexStartBlock);

      while (!stopped) {
        const range = getNextBlockRange(cursor, safeTip, chunkSize);
        if (!range) break;
        const { fromBlock, toBlock } = range;
        const logs = await withRpcRetry(() => config.client.getLogs({
          address: config.tokenAddress,
          event: transferEvent,
          fromBlock,
          toBlock,
        }));
        const endBlock = await withRpcRetry(() => config.client.getBlock({ blockNumber: toBlock }));

        await db.query('begin');
        try {
          for (const log of logs) {
            if (!log.transactionHash || !log.blockHash || log.blockNumber === null || log.logIndex === null || !log.args.from || !log.args.to || log.args.value === undefined) continue;
            await db.query(
              `insert into chain_transfer_events
               (chain_id, token_address, transaction_hash, log_index, block_number, block_hash,
                from_address, to_address, amount_base_units, finalized)
               values ($1, $2, $3, $4, $5, $6, $7, $8, $9, true)
               on conflict (chain_id, token_address, transaction_hash, log_index) do update
               set block_number = excluded.block_number, block_hash = excluded.block_hash,
                   from_address = excluded.from_address, to_address = excluded.to_address,
                   amount_base_units = excluded.amount_base_units, finalized = true, indexed_at = now()`,
              [
                config.chainId, config.tokenAddress.toLowerCase(), log.transactionHash.toLowerCase(),
                log.logIndex, log.blockNumber.toString(), log.blockHash.toLowerCase(),
                (log.args.from as Address).toLowerCase(), (log.args.to as Address).toLowerCase(),
                log.args.value.toString(),
              ],
            );
          }
          await db.query(
            `update chain_indexer_state set last_scanned_block = $3, last_scanned_hash = $4,
             last_error = null, updated_at = now() where chain_id = $1 and token_address = $2`,
            [config.chainId, config.tokenAddress.toLowerCase(), toBlock.toString(), endBlock.hash],
          );
          await db.query('commit');
        } catch (error) {
          await db.query('rollback');
          throw error;
        }
        cursor = toBlock;
      }

      lastError = null;
      lastSuccessAt = new Date().toISOString();
    } catch (error) {
      lastError = error instanceof Error ? error.message : 'Indexer cycle failed.';
      await pool.query(
        'update chain_indexer_state set last_error = $3, updated_at = now() where chain_id = $1 and token_address = $2',
        [config.chainId, config.tokenAddress.toLowerCase(), lastError],
      ).catch(() => undefined);
      console.error('IT Coin chain indexer cycle failed', lastError);
    } finally {
      if (locked) await db.query('select pg_advisory_unlock(hashtext($1))', [lockName]).catch(() => undefined);
      db.release();
      running = false;
    }
  };

  void tick();
  timer = setInterval(() => void tick(), pollIntervalMs);
  return {
    stop() {
      stopped = true;
      if (timer) clearInterval(timer);
    },
    status() {
      return {
        enabled: true,
        chainId: config.chainId,
        tokenAddress: config.tokenAddress,
        confirmationDepth: confirmationDepth.toString(),
        pollIntervalMs,
        running,
        lastError,
        lastSuccessAt,
      };
    },
  };
}
