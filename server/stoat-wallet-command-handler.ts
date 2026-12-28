import type { Pool, PoolClient } from 'pg';
import type { PublicClient } from 'viem';
import {
  createRevoltWalletLinkChallenge,
  formatRevoltWalletLinkMessage,
  type RevoltWalletLinkChallenge,
} from './revolt-wallet-link.js';
import {
  evaluateStoatHolderEligibility,
  getStoatHolderSnapshot,
} from './stoat-holder-verification.js';
import {
  parseStoatWalletCommand,
  STOAT_WALLET_COMMAND_HELP,
} from './stoat-wallet-commands.js';
import type { StoatGatewayEvent } from './stoat-gateway-identity.js';
import { consumeStoatCommandRateLimit } from './stoat-command-rate-limit.js';

export interface StoatCommandPrincipal {
  userId: string;
  serverId: string;
  channelId: string;
}

export interface StoatCommandHandlerConfig {
  pool: Pool;
  chainClient: Pick<PublicClient, 'chain' | 'readContract'>;
  configuredServerId: string;
  walletLinkDomain: string;
  tokenAddress: string;
  minimumHolderBalanceBaseUnits: string;
  onReply: (principal: StoatCommandPrincipal, message: string) => void | Promise<void>;
}

/**
 * Application bridge for messages delivered by StoatGatewayWorker. It accepts
 * only the trusted principal supplied by that worker and refuses any server
 * other than the configured one. Reply transport is injected separately.
 */
export function createStoatWalletCommandHandler(config: StoatCommandHandlerConfig) {
  return async (principal: StoatCommandPrincipal, event: StoatGatewayEvent): Promise<void> => {
    if (!principal || principal.serverId !== config.configuredServerId) return;
    if (event.type !== 'Message' || typeof event.content !== 'string') return;
    const command = parseStoatWalletCommand(event.content);
    if (!command) return;
    const rateLimitKind = command.kind === 'holder-status' ? 'holder' : command.kind;
    if (!await consumeStoatCommandRateLimit(config.pool, principal.userId, rateLimitKind)) return;

    if (command.kind === 'help') {
      await config.onReply(principal, STOAT_WALLET_COMMAND_HELP);
      return;
    }

    if (command.kind === 'link') {
      const client: PoolClient = await config.pool.connect();
      let challenge: RevoltWalletLinkChallenge;
      try {
        await client.query('begin');
        challenge = await createRevoltWalletLinkChallenge(client, {
          domain: config.walletLinkDomain,
          revoltUserId: principal.userId,
          walletAddress: command.walletAddress,
        });
        await client.query('commit');
      } catch (error) {
        await client.query('rollback');
        throw error;
      } finally {
        client.release();
      }
      const message = [
        'Sign this message in your wallet to prove ownership. Do not share your seed phrase or private key.',
        '',
        formatRevoltWalletLinkMessage(challenge),
        '',
        'Then submit your signature using the secure IT-Coin wallet-link page. This challenge expires shortly.',
      ].join('\n');
      await config.onReply(principal, message);
      return;
    }

    const snapshot = await getStoatHolderSnapshot(
      config.pool,
      config.chainClient,
      principal.userId,
      config.tokenAddress,
    );
    const eligibility = evaluateStoatHolderEligibility(
      snapshot,
      config.minimumHolderBalanceBaseUnits,
    );
    const message = !snapshot.linked
      ? 'No verified wallet is linked to this Stoat account yet. Use !itcoin link 0xYourWalletAddress.'
      : eligibility.eligible
        ? `Linked wallet ${snapshot.walletAddress} meets the configured Base Sepolia holder threshold. Current balance: ${snapshot.balance} base units. No role changes have been made.`
        : `Linked wallet ${snapshot.walletAddress} does not currently meet the configured holder threshold (${eligibility.reason}). Current balance: ${snapshot.balance} base units. No role changes have been made.`;
    await config.onReply(principal, message);
  };
}
