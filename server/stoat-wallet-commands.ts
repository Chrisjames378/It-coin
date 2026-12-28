import { getAddress, type Address } from 'viem';

export type StoatWalletCommand =
  | { kind: 'link'; walletAddress: Address }
  | { kind: 'holder-status' }
  | { kind: 'help' };

/**
 * Parse a deliberately small command surface. The caller must first establish
 * a trusted gateway principal and enforce per-user rate limits. This parser
 * does not create challenges, trust message text as identity, or perform
 * blockchain/role actions.
 */
export function parseStoatWalletCommand(content: unknown): StoatWalletCommand | null {
  if (typeof content !== 'string' || content.length > 500) return null;
  const normalized = content.trim();
  if (/^!itcoin[ \t]+help$/i.test(normalized)) return { kind: 'help' };
  if (/^!itcoin[ \t]+holder(?:-status)?$/i.test(normalized)) return { kind: 'holder-status' };
  const link = normalized.match(/^!itcoin[ \t]+link[ \t]+(0x[a-fA-F0-9]{40})$/i);
  if (!link) return null;
  try {
    const walletAddress = getAddress(link[1]);
    if (walletAddress === '0x0000000000000000000000000000000000000000') return null;
    return { kind: 'link', walletAddress };
  } catch {
    return null;
  }
}

export const STOAT_WALLET_COMMAND_HELP = [
  '!itcoin link 0xYourWalletAddress — request a short-lived wallet ownership challenge.',
  '!itcoin holder — check linked-wallet holder status (read-only).',
  '!itcoin help — show these commands.',
  'Wallet linking requires signing a message in your wallet; it never requests a seed phrase or private key.',
].join('\n');
