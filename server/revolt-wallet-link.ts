import { createHash, randomBytes } from 'node:crypto';
import { getAddress, verifyMessage, type Address, type Hex } from 'viem';
import type { Pool, PoolClient } from 'pg';

export interface RevoltWalletLinkChallenge {
  domain: string;
  revoltUserId: string;
  walletAddress: string;
  nonce: string;
  issuedAt: number;
  expiresAt: number;
  chainId: 84532;
}

const noncePattern = /^[a-f0-9]{64}$/i;
const userIdPattern = /^[A-Za-z0-9_-]{1,64}$/;
const signaturePattern = /^0x[a-fA-F0-9]{130}$/;
const domainPattern = /^[a-z0-9.-]+(?::[0-9]{1,5})?$/i;
const nonceHash = (nonce: string) => createHash('sha256').update(nonce.toLowerCase()).digest('hex');

export function formatRevoltWalletLinkMessage(challenge: RevoltWalletLinkChallenge): string {
  if (!domainPattern.test(challenge.domain)) throw new Error('Invalid wallet-link domain.');
  if (!userIdPattern.test(challenge.revoltUserId)) throw new Error('Invalid Stoat user ID.');
  if (!noncePattern.test(challenge.nonce)) throw new Error('Invalid wallet-link nonce.');
  if (!Number.isSafeInteger(challenge.issuedAt) || !Number.isSafeInteger(challenge.expiresAt)
    || challenge.issuedAt <= 0 || challenge.expiresAt <= challenge.issuedAt) {
    throw new Error('Invalid wallet-link challenge timestamps.');
  }
  if (challenge.chainId !== 84532) throw new Error('Wallet linking is restricted to Base Sepolia.');
  const wallet = getAddress(challenge.walletAddress);
  return [
    `${challenge.domain} requests proof of wallet ownership for Stoat account:`,
    challenge.revoltUserId,
    '',
    `Wallet: ${wallet}`,
    'Purpose: Link this Stoat account to this IT-Coin wallet.',
    `Chain ID: ${challenge.chainId}`,
    `Nonce: ${challenge.nonce.toLowerCase()}`,
    `Issued At: ${new Date(challenge.issuedAt * 1000).toISOString()}`,
    `Expires At: ${new Date(challenge.expiresAt * 1000).toISOString()}`,
    '',
    'Signing this message does not authorize a token transfer or Treasury transaction.',
  ].join('\n');
}

export async function verifyRevoltWalletLinkSignature(
  challenge: RevoltWalletLinkChallenge,
  signature: string,
  nowSeconds = Math.floor(Date.now() / 1000),
): Promise<boolean> {
  if (!signaturePattern.test(signature)) return false;
  if (!Number.isSafeInteger(nowSeconds) || nowSeconds < challenge.issuedAt || nowSeconds >= challenge.expiresAt) return false;
  try {
    const message = formatRevoltWalletLinkMessage(challenge);
    return await verifyMessage({
      address: getAddress(challenge.walletAddress) as Address,
      message,
      signature: signature as Hex,
    });
  } catch {
    return false;
  }
}

/** Create inside a caller-owned transaction; issuance is limited to five active challenges per user or wallet per 15 minutes. */
export async function createRevoltWalletLinkChallenge(
  client: PoolClient,
  input: { domain: string; revoltUserId: string; walletAddress: string },
  nowSeconds = Math.floor(Date.now() / 1000),
  ttlSeconds = 300,
): Promise<RevoltWalletLinkChallenge> {
  const challenge: RevoltWalletLinkChallenge = {
    ...input,
    walletAddress: getAddress(input.walletAddress),
    nonce: randomBytes(32).toString('hex'),
    issuedAt: nowSeconds,
    expiresAt: nowSeconds + ttlSeconds,
    chainId: 84532,
  };
  formatRevoltWalletLinkMessage(challenge);
  if (!Number.isSafeInteger(ttlSeconds) || ttlSeconds < 60 || ttlSeconds > 600) {
    throw new Error('Wallet-link challenge lifetime must be between 60 and 600 seconds.');
  }
  // The caller must keep challenge creation inside a transaction so these
  // advisory locks serialize concurrent challenge issuance for this identity.
  await client.query(
    `select pg_advisory_xact_lock(hashtextextended('stoat-wallet-user:' || $1, 0))`,
    [challenge.revoltUserId],
  );
  await client.query(
    `select pg_advisory_xact_lock(hashtextextended('stoat-wallet-address:' || $1, 0))`,
    [challenge.walletAddress.toLowerCase()],
  );
  const recent = await client.query(
    `select count(*)::int as count
       from stoat_wallet_link_challenges
      where consumed_at is null
        and expires_at > to_timestamp($3)
        and issued_at > to_timestamp($3) - interval '15 minutes'
        and (stoat_user_id = $1 or wallet_address = $2)`,
    [challenge.revoltUserId, challenge.walletAddress.toLowerCase(), nowSeconds],
  );
  if (recent.rows[0].count >= 5) {
    throw new Error('Too many pending wallet-link challenges. Try again later.');
  }
  await client.query(
    `insert into stoat_wallet_link_challenges
      (nonce_hash, stoat_user_id, wallet_address, domain, issued_at, expires_at)
     values ($1, $2, $3, $4, to_timestamp($5), to_timestamp($6))`,
    [nonceHash(challenge.nonce), challenge.revoltUserId, challenge.walletAddress.toLowerCase(),
      challenge.domain.toLowerCase(), challenge.issuedAt, challenge.expiresAt],
  );
  return challenge;
}

/**
 * Must be called inside a caller-owned PostgreSQL transaction. The conditional
 * consume is the single-use gate; unique constraints prevent account takeover
 * by linking an already-linked Stoat identity or wallet to another account.
 */
export async function consumeRevoltWalletLinkChallenge(
  client: PoolClient,
  challenge: RevoltWalletLinkChallenge,
  signature: string,
  nowSeconds = Math.floor(Date.now() / 1000),
): Promise<boolean> {
  if (!await verifyRevoltWalletLinkSignature(challenge, signature, nowSeconds)) return false;
  const consumed = await client.query(
    `update stoat_wallet_link_challenges
        set consumed_at = to_timestamp($2)
      where nonce_hash = $1
        and stoat_user_id = $3
        and wallet_address = $4
        and domain = $5
        and issued_at = to_timestamp($6)
        and expires_at = to_timestamp($7)
        and consumed_at is null
        and expires_at > to_timestamp($2)
      returning nonce_hash`,
    [nonceHash(challenge.nonce), nowSeconds, challenge.revoltUserId,
      challenge.walletAddress.toLowerCase(), challenge.domain.toLowerCase(),
      challenge.issuedAt, challenge.expiresAt],
  );
  if (consumed.rowCount !== 1) return false;
  const linked = await client.query(
    `insert into stoat_wallet_links (stoat_user_id, wallet_address, chain_id)
     values ($1, $2, 84532)
     on conflict do nothing
     returning stoat_user_id`,
    [challenge.revoltUserId, challenge.walletAddress.toLowerCase()],
  );
  return linked.rowCount === 1;
}


/**
 * Transaction-owning entry point. The authenticated Stoat identity must come
 * from the verified provider session, never from an untrusted request body.
 * A failed uniqueness check rolls back challenge consumption as well.
 */
export async function linkRevoltWalletForAuthenticatedStoatUser(
  pool: Pool,
  authenticatedStoatUserId: string,
  challenge: RevoltWalletLinkChallenge,
  signature: string,
  nowSeconds = Math.floor(Date.now() / 1000),
): Promise<boolean> {
  if (challenge.revoltUserId !== authenticatedStoatUserId) return false;
  const client = await pool.connect();
  try {
    await client.query('begin');
    const linked = await consumeRevoltWalletLinkChallenge(client, challenge, signature, nowSeconds);
    if (!linked) {
      await client.query('rollback');
      return false;
    }
    await client.query('commit');
    return true;
  } catch (error) {
    await client.query('rollback');
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Bounded cleanup for expired or old consumed challenges. Call from a
 * scheduled maintenance task; the limit prevents a large delete transaction.
 */
export async function pruneRevoltWalletLinkChallenges(
  client: PoolClient,
  batchSize = 250,
  nowSeconds = Math.floor(Date.now() / 1000),
): Promise<number> {
  if (!Number.isSafeInteger(batchSize) || batchSize < 1 || batchSize > 1000) {
    throw new Error('Challenge cleanup batch size must be between 1 and 1000.');
  }
  const result = await client.query(
    `with stale as (
       select nonce_hash
         from stoat_wallet_link_challenges
        where expires_at < to_timestamp($1) - interval '24 hours'
           or consumed_at < to_timestamp($1) - interval '24 hours'
        order by expires_at asc
        limit $2
        for update skip locked
     )
     delete from stoat_wallet_link_challenges challenge
      using stale
      where challenge.nonce_hash = stale.nonce_hash
      returning challenge.nonce_hash`,
    [nowSeconds, batchSize],
  );
  return result.rowCount ?? 0;
}


/**
 * Consume a challenge using only its public nonce and signature. The Stoat
 * identity is recovered from the stored challenge, never accepted from the
 * HTTP request. Row locking makes simultaneous submissions single-use.
 */
export async function submitRevoltWalletLinkSignature(
  pool: Pool,
  nonce: string,
  signature: string,
  nowSeconds = Math.floor(Date.now() / 1000),
): Promise<{ linked: boolean; stoatUserId?: string; walletAddress?: string }> {
  if (!noncePattern.test(nonce)) return { linked: false };
  const client = await pool.connect();
  try {
    await client.query('begin');
    const stored = await client.query(
      `select stoat_user_id, wallet_address, domain, issued_at, expires_at
         from stoat_wallet_link_challenges
        where nonce_hash = $1 and consumed_at is null and expires_at > to_timestamp($2)
        for update`,
      [nonceHash(nonce), nowSeconds],
    );
    if (stored.rowCount !== 1) {
      await client.query('rollback');
      return { linked: false };
    }
    const row = stored.rows[0];
    const challenge: RevoltWalletLinkChallenge = {
      domain: row.domain,
      revoltUserId: row.stoat_user_id,
      walletAddress: getAddress(row.wallet_address),
      nonce,
      issuedAt: Math.floor(new Date(row.issued_at).getTime() / 1000),
      expiresAt: Math.floor(new Date(row.expires_at).getTime() / 1000),
      chainId: 84532,
    };
    const linked = await consumeRevoltWalletLinkChallenge(client, challenge, signature, nowSeconds);
    if (!linked) {
      await client.query('rollback');
      return { linked: false };
    }
    await client.query('commit');
    return { linked: true, stoatUserId: row.stoat_user_id, walletAddress: challenge.walletAddress };
  } catch (error) {
    await client.query('rollback').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}
