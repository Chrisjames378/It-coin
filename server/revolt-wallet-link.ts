import { getAddress, verifyMessage, type Address, type Hex } from 'viem';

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
