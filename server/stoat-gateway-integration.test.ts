import assert from 'node:assert/strict';
import test from 'node:test';
import { createStoatGatewayIntegration } from './stoat-gateway-integration.js';

class FakeSocket {
  readyState = 1;
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: unknown }) => void) | null = null;
  onclose: (() => void) | null = null;
  onerror: (() => void) | null = null;
  sent: string[] = [];
  send(data: string) { this.sent.push(data); }
  close() { this.readyState = 3; this.onclose?.(); }
  open() { this.onopen?.(); }
  emit(value: unknown) { this.onmessage?.({ data: JSON.stringify(value) }); }
}

test('authenticated Stoat command is replied to in its originating channel', async () => {
  const socket = new FakeSocket();
  const requests: Array<{ url: string; init: { method: string; headers: Record<string, string>; body: string } }> = [];
  const integration = createStoatGatewayIntegration({
    gateway: {
      url: 'wss://stoat.chat/events?version=1&format=json',
      token: 'server-side-test-token',
      botUserId: 'bot1',
      serverId: 'server1',
      createSocket: () => socket,
    },
    commands: {
      pool: {
        query: async () => ({ rows: [{ request_count: 1 }], rowCount: 1 }),
        connect: async () => { throw new Error('unexpected database connection'); },
      },
      chainClient: { chain: { id: 84532 }, readContract: async () => 0n },
      configuredServerId: 'server1',
      walletLinkDomain: 'it-coin.example',
      tokenAddress: '0x1111111111111111111111111111111111111111',
      minimumHolderBalanceBaseUnits: '100',
    } as never,
    replyFetchImpl: async (url, init) => {
      requests.push({ url, init });
      return { ok: true, status: 200 };
    },
  });

  integration.start();
  socket.open();
  socket.emit({ type: 'Authenticated' });
  socket.emit({ type: 'Ready', channels: [{ _id: 'channel1', server: 'server1' }] });
  socket.emit({ type: 'Message', author: 'member1', channel: 'channel1', content: '!itcoin help' });
  await new Promise((resolve) => setImmediate(resolve));

  assert.equal(requests.length, 1);
  assert.equal(requests[0].url, 'https://stoat.chat/api/channels/channel1/messages');
  assert.deepEqual(JSON.parse(requests[0].init.body), { content: 'IT-Coin commands:' });
  assert.equal(requests[0].init.headers['X-Bot-Token'], 'server-side-test-token');
  integration.stop();
});
