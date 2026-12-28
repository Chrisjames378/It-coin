const idPattern = /^[A-Za-z0-9_-]{1,64}$/;
const MAX_MESSAGE_LENGTH = 2_000;
const STOAT_API_BASE = 'https://stoat.chat/api';

export interface StoatReplyTarget {
  userId: string;
  serverId: string;
  channelId: string;
}

export type StoatReplyFetch = NonNullable<StoatReplyTransportConfig['fetchImpl']>;

export interface StoatReplyTransportConfig {
  token: string;
  fetchImpl?: (input: string, init: {
    method: string;
    headers: Record<string, string>;
    body: string;
  }) => Promise<{ ok: boolean; status: number }>;
}

/**
 * Sends bot replies only to the channel associated with the authenticated
 * gateway event. The API origin is fixed to Stoat's official service.
 */
export function createStoatRestReplyTransport(config: StoatReplyTransportConfig) {
  if (!config.token.trim()) throw new Error('Stoat bot token is required.');
  const fetchImpl = config.fetchImpl ?? (globalThis.fetch as unknown as StoatReplyTransportConfig['fetchImpl']);
  if (!fetchImpl) throw new Error('A fetch implementation is required for Stoat replies.');

  return async (target: StoatReplyTarget, message: string): Promise<void> => {
    if (!target || !idPattern.test(target.userId) || !idPattern.test(target.serverId)
      || !idPattern.test(target.channelId)) {
      throw new Error('Stoat reply target is invalid.');
    }
    if (typeof message !== 'string' || !message.trim() || message.length > MAX_MESSAGE_LENGTH) {
      throw new Error('Stoat reply message must contain 1 to 2000 characters.');
    }

    const response = await fetchImpl(
      `${STOAT_API_BASE}/channels/${target.channelId}/messages`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Bot-Token': config.token,
        },
        body: JSON.stringify({ content: message }),
      },
    );
    if (!response.ok) {
      throw new Error(`Stoat message send failed with HTTP ${response.status}.`);
    }
  };
}
