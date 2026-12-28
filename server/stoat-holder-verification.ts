import { getAddress, type Address, type PublicClient } from 'viem';
import type { Pool } from 'pg';

const balanceOfAbi = [{
  type: 'function',
  name: 'balanceOf',
  stateMutability: 'view',
  inputs: [{ name: 'account', type: 'address' }],
  outputs: [{ name: '', type: 'uint256' }],
}] as const;

const stoatUserIdPattern = /^[A-Za-z0-9_-]{1,64}$/;

/**
 * Read-only Base Sepolia holder snapshot for a previously verified Stoat link.
 * This deliberately returns a balance, not a role decision or authorization.
 */
export async function getStoatHolderSnapshot(
  database: Pick<Pool, 'query'>,
  chainClient: Pick<PublicClient, 'chain' | 'readContract'>,
  stoatUserId: string,
  configuredTokenAddress: string,
): Promise<{ linked: false } | { linked: true; walletAddress: Address; chainId: 84532; balance: string }> {
  if (!stoatUserIdPattern.test(stoatUserId)) throw new Error('Stoat user ID is invalid.');
  if (chainClient.chain?.id !== 84532) throw new Error('Holder verification is restricted to Base Sepolia (84532).');
  // Caller must supply the server-configured IT_TOKEN_ADDRESS, never request input.
  const token = getAddress(configuredTokenAddress);
  if (token === '0x0000000000000000000000000000000000000000') {
    throw new Error('Configured IT token address must not be the zero address.');
  }
  const result = await database.query<{ wallet_address: string }>(
    'select wallet_address from stoat_wallet_links where stoat_user_id = $1 and chain_id = 84532',
    [stoatUserId],
  );
  if (result.rowCount !== 1 || !result.rows[0]) return { linked: false };
  const walletAddress = getAddress(result.rows[0].wallet_address);
  if (walletAddress === '0x0000000000000000000000000000000000000000') {
    throw new Error('Linked wallet address must not be the zero address.');
  }
  const balance = await chainClient.readContract({
    address: token,
    abi: balanceOfAbi,
    functionName: 'balanceOf',
    args: [walletAddress],
  });
  return { linked: true, walletAddress, chainId: 84532, balance: balance.toString() };
}

/**
 * Evaluate a read-only holder snapshot against a configured minimum balance.
 * Threshold is expressed in raw ERC-20 base units to avoid decimal ambiguity.
 */
export function evaluateStoatHolderEligibility(
  snapshot: { linked: false } | { linked: true; balance: string },
  minimumBalanceBaseUnits: string,
): { eligible: false; reason: 'wallet_not_linked' | 'invalid_threshold' | 'below_threshold' }
 | { eligible: true; reason: 'threshold_met'; balance: string } {
  if (!/^\d+$/.test(minimumBalanceBaseUnits) || BigInt(minimumBalanceBaseUnits) === 0n) {
    return { eligible: false, reason: 'invalid_threshold' };
  }
  if (!snapshot.linked) return { eligible: false, reason: 'wallet_not_linked' };
  if (!/^\d+$/.test(snapshot.balance)) {
    return { eligible: false, reason: 'below_threshold' };
  }
  const balance = BigInt(snapshot.balance);
  if (balance < BigInt(minimumBalanceBaseUnits)) {
    return { eligible: false, reason: 'below_threshold' };
  }
  return { eligible: true, reason: 'threshold_met', balance: balance.toString() };
}
