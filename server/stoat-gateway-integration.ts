import type { StoatCommandHandlerConfig } from './stoat-wallet-command-handler.js';
import { createStoatWalletCommandHandler } from './stoat-wallet-command-handler.js';
import { StoatGatewayWorker, type StoatGatewayConfig } from './stoat-gateway-worker.js';
import { createStoatRestReplyTransport, type StoatReplyFetch } from './stoat-rest-reply.js';

/**
 * Compose the authenticated gateway, command application handler, and
 * channel-scoped REST reply transport. The caller explicitly controls start
 * and stop; importing this module never opens a network connection.
 */
export function createStoatGatewayIntegration(config: {
  gateway: Omit<StoatGatewayConfig, 'onMessage'>;
  commands: Omit<StoatCommandHandlerConfig, 'onReply'>;
  replyFetchImpl?: StoatReplyFetch;
}) {
  const reply = createStoatRestReplyTransport({ token: config.gateway.token, fetchImpl: config.replyFetchImpl });
  const onMessage = createStoatWalletCommandHandler({
    ...config.commands,
    onReply: reply,
  });
  const worker = new StoatGatewayWorker({
    ...config.gateway,
    onMessage,
  });

  return {
    start: () => worker.start(),
    stop: () => worker.stop(),
  };
}
