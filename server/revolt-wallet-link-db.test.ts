import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import pg from 'pg';
import { privateKeyToAccount } from 'viem/accounts';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import {
  createRevoltWalletLinkChallenge,
  consumeRevoltWalletLinkChallenge,
  linkRevoltWalletForAuthenticatedStoatUser,
  pruneRevoltWalletLinkChallenges,
  submitRevoltWalletLinkSignature,
  formatRevoltWalletLinkMessage,
} from './revolt-wallet-link.js';

const connectionString = process.env.TEST_DATABASE_URL;
const enabled = Boolean(connectionString);
const { Pool } = pg;
const pool = enabled ? new Pool({ connectionString, max: 2 }) : null;
const account = privateKeyToAccount('0x0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef');
const domain = 'it-coin-testnet.onrender.com';
const userPrefix = `stoat_test_${randomBytes(5).toString('hex')}`;
const nonceHashes: string[] = [];

before(async () => {
  if (!pool) return;
  const schemaPath = path.join(path.dirname(fileURLToPath(import.meta.url)), 'schema.sql');
  await pool.query(await readFile(schemaPath, 'utf8'));
});

after(async () => {
  if (!pool) return;
  if (nonceHashes.length) {
    await pool.query('delete from stoat_wallet_link_challenges where nonce_hash = any($1::text[])', [nonceHashes]);
  }
  await pool.query('delete from stoat_wallet_links where stoat_user_id like $1', [`${userPrefix}%`]);
  await pool.end();
});

test('PostgreSQL challenge is hashed at rest and can be consumed once', { skip: !enabled }, async () => {
  const client = await pool!.connect();
  const userId = `${userPrefix}_one`;
  try {
    await client.query('begin');
    const challenge = await createRevoltWalletLinkChallenge(client, {
      domain, revoltUserId: userId, walletAddress: account.address,
    }, 1_800_000_000, 300);
    const hash = (await import('node:crypto')).createHash('sha256').update(challenge.nonce).digest('hex');
    nonceHashes.push(hash);
    const stored = await client.query(
      'select nonce_hash from stoat_wallet_link_challenges where nonce_hash = $1',
      [hash],
    );
    assert.equal(stored.rowCount, 1);
    assert.notEqual(stored.rows[0].nonce_hash, challenge.nonce);
    const signature = await account.signMessage({
      message: [
        `${domain} requests proof of wallet ownership for Stoat account:`,
        userId, '', `Wallet: ${account.address}`,
        'Purpose: Link this Stoat account to this IT-Coin wallet.',
        'Chain ID: 84532', `Nonce: ${challenge.nonce}`,
        `Issued At: ${new Date(challenge.issuedAt * 1000).toISOString()}`,
        `Expires At: ${new Date(challenge.expiresAt * 1000).toISOString()}`, '',
        'Signing this message does not authorize a token transfer or Treasury transaction.',
      ].join('\n'),
    });
    assert.equal(await consumeRevoltWalletLinkChallenge(client, challenge, signature, 1_800_000_100), true);
    assert.equal(await consumeRevoltWalletLinkChallenge(client, challenge, signature, 1_800_000_100), false);
    const link = await client.query(
      'select stoat_user_id, wallet_address, chain_id from stoat_wallet_links where stoat_user_id = $1',
      [userId],
    );
    assert.equal(link.rowCount, 1);
    assert.equal(link.rows[0].wallet_address, account.address.toLowerCase());
    assert.equal(link.rows[0].chain_id, 84532);
    await client.query('commit');
  } catch (error) {
    await client.query('rollback').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
});

test('PostgreSQL rejects a second Stoat identity for an already-linked wallet', { skip: !enabled }, async () => {
  const secondAccount = privateKeyToAccount('0xabcdefabcdefabcdefabcdefabcdefabcdefabcdefabcdefabcdefabcdefabcd');
  const client = await pool!.connect();
  try {
    await client.query('begin');
    const challenge = await createRevoltWalletLinkChallenge(client, {
      domain, revoltUserId: `${userPrefix}_two`, walletAddress: secondAccount.address,
    }, 1_800_000_000, 300);
    const hash = (await import('node:crypto')).createHash('sha256').update(challenge.nonce).digest('hex');
    nonceHashes.push(hash);
    const signature = await secondAccount.signMessage({
      message: [
        `${domain} requests proof of wallet ownership for Stoat account:`,
        challenge.revoltUserId, '', `Wallet: ${secondAccount.address}`,
        'Purpose: Link this Stoat account to this IT-Coin wallet.',
        'Chain ID: 84532', `Nonce: ${challenge.nonce}`,
        `Issued At: ${new Date(challenge.issuedAt * 1000).toISOString()}`,
        `Expires At: ${new Date(challenge.expiresAt * 1000).toISOString()}`, '',
        'Signing this message does not authorize a token transfer or Treasury transaction.',
      ].join('\n'),
    });
    // Reserve the wallet for a different identity to exercise the uniqueness guard.
    await client.query(
      'insert into stoat_wallet_links (stoat_user_id, wallet_address, chain_id) values ($1, $2, 84532)',
      [`${userPrefix}_reserved`, secondAccount.address.toLowerCase()],
    );
    await client.query('commit');
    assert.equal(await linkRevoltWalletForAuthenticatedStoatUser(
      pool!, challenge.revoltUserId, challenge, signature, 1_800_000_100,
    ), false);
    const pending = await pool!.query(
      'select consumed_at from stoat_wallet_link_challenges where nonce_hash = $1',
      [hash],
    );
    assert.equal(pending.rows[0].consumed_at, null);
  } catch (error) {
    await client.query('rollback');
    throw error;
  } finally {
    client.release();
  }
});

test('challenge creation rejects an excessive lifetime', { skip: !enabled }, async () => {
  const client = await pool!.connect();
  try {
    await client.query('begin');
    await assert.rejects(
      createRevoltWalletLinkChallenge(client, {
        domain, revoltUserId: `${userPrefix}_ttl`, walletAddress: account.address,
      }, 1_800_000_000, 601),
      /between 60 and 600 seconds/,
    );
    await client.query('rollback');
  } finally {
    client.release();
  }
});


test('transaction wrapper rejects an untrusted Stoat identity and cleanup is bounded', { skip: !enabled }, async () => {
  const client = await pool!.connect();
  let hash = '';
  try {
    await client.query('begin');
    const challenge = await createRevoltWalletLinkChallenge(client, {
      domain, revoltUserId: `${userPrefix}_auth`, walletAddress: account.address,
    }, 1_800_000_000, 300);
    hash = (await import('node:crypto')).createHash('sha256').update(challenge.nonce).digest('hex');
    nonceHashes.push(hash);
    await client.query('commit');
    assert.equal(await linkRevoltWalletForAuthenticatedStoatUser(
      pool!, `${userPrefix}_impostor`, challenge, '0x', 1_800_000_100,
    ), false);
    await assert.rejects(pruneRevoltWalletLinkChallenges(client, 1001), /between 1 and 1000/);
    const removed = await pruneRevoltWalletLinkChallenges(client, 10, 1_800_100_000);
    assert.ok(removed >= 0);
  } finally {
    client.release();
  }
});


test('challenge issuance is rate-limited per Stoat identity and wallet', { skip: !enabled }, async () => {
  const client = await pool!.connect();
  try {
    await client.query('begin');
    for (let i = 0; i < 5; i += 1) {
      const challenge = await createRevoltWalletLinkChallenge(client, {
        domain, revoltUserId: `${userPrefix}_rate`, walletAddress: account.address,
      }, 1_800_000_000 + i, 300);
      nonceHashes.push((await import('node:crypto')).createHash('sha256').update(challenge.nonce).digest('hex'));
    }
    await assert.rejects(
      createRevoltWalletLinkChallenge(client, {
        domain, revoltUserId: `${userPrefix}_rate`, walletAddress: account.address,
      }, 1_800_000_010, 300),
      /Too many pending wallet-link challenges/,
    );
    await client.query('commit');
  } catch (error) {
    await client.query('rollback').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
});


test('concurrent wallet-link attempts can consume a challenge only once', { skip: !enabled }, async () => {
  const raceAccount = privateKeyToAccount('0x1111111111111111111111111111111111111111111111111111111111111111');
  const userId = `${userPrefix}_race`;
  const client = await pool!.connect();
  try {
    await client.query('begin');
    const challenge = await createRevoltWalletLinkChallenge(client, {
      domain, revoltUserId: userId, walletAddress: raceAccount.address,
    }, 1_800_000_000, 300);
    const hash = (await import('node:crypto')).createHash('sha256').update(challenge.nonce).digest('hex');
    nonceHashes.push(hash);
    await client.query('commit');

    const { formatRevoltWalletLinkMessage } = await import('./revolt-wallet-link.js');
    const signature = await raceAccount.signMessage({
      message: formatRevoltWalletLinkMessage(challenge),
    });
    const attempts = await Promise.all([
      linkRevoltWalletForAuthenticatedStoatUser(pool!, userId, challenge, signature, 1_800_000_100),
      linkRevoltWalletForAuthenticatedStoatUser(pool!, userId, challenge, signature, 1_800_000_100),
    ]);
    assert.deepEqual(attempts.sort(), [false, true]);
    const links = await pool!.query(
      'select stoat_user_id from stoat_wallet_links where stoat_user_id = $1',
      [userId],
    );
    assert.equal(links.rowCount, 1);
  } finally {
    client.release();
  }
});


test('HTTP-style nonce submission links only the identity stored with the challenge and is single-use', { skip: !enabled }, async () => {
  const wallet = privateKeyToAccount('0x2222222222222222222222222222222222222222222222222222222222222222');
  const userId = `${userPrefix}_http_submit`;
  const client = await pool!.connect();
  let hash = '';
  try {
    await client.query('begin');
    const challenge = await createRevoltWalletLinkChallenge(client, {
      domain, revoltUserId: userId, walletAddress: wallet.address,
    });
    hash = (await import('node:crypto')).createHash('sha256').update(challenge.nonce).digest('hex');
    nonceHashes.push(hash);
    await client.query('commit');
    const signature = await wallet.signMessage({ message: formatRevoltWalletLinkMessage(challenge) });
    const result = await submitRevoltWalletLinkSignature(pool!, challenge.nonce, signature);
    assert.equal(result.linked, true);
    assert.equal(result.stoatUserId, userId);
    assert.equal(result.walletAddress, wallet.address);
    assert.deepEqual(await submitRevoltWalletLinkSignature(pool!, challenge.nonce, signature), { linked: false });
    const storedLink = await pool!.query('select wallet_address from stoat_wallet_links where stoat_user_id = $1', [userId]);
    assert.equal(storedLink.rowCount, 1);
    assert.equal(storedLink.rows[0].wallet_address, wallet.address.toLowerCase());
  } finally {
    client.release();
  }
});

test('nonce submission rejects invalid signatures without consuming the challenge', { skip: !enabled }, async () => {
  const isolatedWallet = privateKeyToAccount('0x3333333333333333333333333333333333333333333333333333333333333333');
  const userId = `${userPrefix}_http_bad_sig`;
  const client = await pool!.connect();
  let hash = '';
  try {
    await client.query('begin');
    const challenge = await createRevoltWalletLinkChallenge(client, {
      domain, revoltUserId: userId, walletAddress: isolatedWallet.address,
    });
    hash = (await import('node:crypto')).createHash('sha256').update(challenge.nonce).digest('hex');
    nonceHashes.push(hash);
    await client.query('commit');
    const result = await submitRevoltWalletLinkSignature(pool!, challenge.nonce, '0x' + '11'.repeat(65));
    assert.equal(result.linked, false);
    const pending = await pool!.query('select consumed_at from stoat_wallet_link_challenges where nonce_hash = $1', [hash]);
    assert.equal(pending.rows[0].consumed_at, null);
  } finally {
    client.release();
  }
});


test('concurrent submissions of the same nonce can link only once', { skip: !enabled }, async () => {
  const concurrencyWallet = privateKeyToAccount('0x4444444444444444444444444444444444444444444444444444444444444444');
  const userId = `${userPrefix}_http_race`;
  const client = await pool!.connect();
  let hash = '';
  try {
    await client.query('begin');
    const challenge = await createRevoltWalletLinkChallenge(client, {
      domain, revoltUserId: userId, walletAddress: concurrencyWallet.address,
    });
    hash = (await import('node:crypto')).createHash('sha256').update(challenge.nonce).digest('hex');
    nonceHashes.push(hash);
    await client.query('commit');
    const signature = await concurrencyWallet.signMessage({ message: formatRevoltWalletLinkMessage(challenge) });
    const outcomes = await Promise.all([
      submitRevoltWalletLinkSignature(pool!, challenge.nonce, signature),
      submitRevoltWalletLinkSignature(pool!, challenge.nonce, signature),
    ]);
    assert.equal(outcomes.filter((result) => result.linked).length, 1);
    assert.equal(outcomes.filter((result) => !result.linked).length, 1);
    const linked = await pool!.query('select wallet_address from stoat_wallet_links where stoat_user_id = $1', [userId]);
    assert.equal(linked.rowCount, 1);
  } finally {
    client.release();
  }
});
