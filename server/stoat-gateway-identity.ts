export interface StoatGatewayMessage {
  type: 'Message';
  author: string;
  channel: string;
}

export interface StoatGatewayReady {
  type: 'Ready';
  channels?: Array<{ _id?: string; id?: string; server?: string }>;
}

export interface StoatGatewayEvent {
  type: string;
  [key: string]: unknown;
}

const idPattern = /^[A-Za-z0-9_-]{1,64}$/;

/**
 * Build this index only from the Ready payload received on a gateway
 * connection after its Authenticated event. Group/DM channels have no server
 * and are intentionally excluded.
 */
export function buildStoatChannelServerIndex(
  authenticated: boolean,
  ready: StoatGatewayReady,
): ReadonlyMap<string, string> {
  if (!authenticated || ready.type !== 'Ready') {
    throw new Error('Stoat gateway must authenticate before Ready data is trusted.');
  }
  const index = new Map<string, string>();
  for (const channel of ready.channels ?? []) {
    const channelId = channel._id ?? channel.id;
    if (typeof channelId !== 'string' || !idPattern.test(channelId)
      || typeof channel.server !== 'string' || !idPattern.test(channel.server)) continue;
    index.set(channelId, channel.server);
  }
  return index;
}

/**
 * Convert a gateway Message into a trusted actor/server pair. Call only from
 * the message handler of the same authenticated Stoat bot gateway session.
 * The channel-to-server map must come from that session's Ready payload.
 */
export function stoatMessagePrincipal(
  authenticated: boolean,
  event: StoatGatewayEvent,
  channelServerIndex: ReadonlyMap<string, string>,
  botUserId: string,
): { userId: string; serverId: string; channelId: string } | null {
  if (!authenticated || !idPattern.test(botUserId)) return null;
  if (event.type !== 'Message') return null;
  const message = event as unknown as StoatGatewayMessage;
  if (typeof message.author !== 'string' || !idPattern.test(message.author)
    || typeof message.channel !== 'string' || !idPattern.test(message.channel)) return null;
  if (message.author === botUserId) return null;
  const serverId = channelServerIndex.get(message.channel);
  if (!serverId || !idPattern.test(serverId)) return null;
  return { userId: message.author, serverId, channelId: message.channel };
}

/** Process gateway Bulk wrappers without trusting arbitrary nested values. */
export function flattenStoatGatewayEvents(event: unknown): StoatGatewayEvent[] {
  if (!event || typeof event !== 'object' || Array.isArray(event)) return [];
  const candidate = event as Record<string, unknown>;
  if (candidate.type === 'Bulk') {
    if (!Array.isArray(candidate.v)) return [];
    return candidate.v.flatMap(flattenStoatGatewayEvents);
  }
  if (typeof candidate.type !== 'string') return [];
  return [candidate as StoatGatewayEvent];
}
