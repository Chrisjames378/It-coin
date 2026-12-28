import assert from 'node:assert/strict';
import test from 'node:test';
import { StoatGatewayWorker } from './stoat-gateway-worker.js';

class FakeSocket {
  readyState = 1;
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: unknown }) => void) | null = null;
  onclose: (() => void) | null = null;
  onerror: (() => void) | null = null;
  sent: string[] = [];
  closed = false;
  send(data: string) { this.sent.push(data); }
  close() { this.closed = true; this.readyState = 3; this.onclose?.(); }
  open() { this.onopen?.(); }
  emit(value: unknown) { this.onmessage?.({ data: JSON.stringify(value) }); }
}

const config = (socket: FakeSocket, onMessage: (principal: { userId: string; serverId: string }) => void) => ({
  url: 'wss://stoat.chat/events?version=1&format=json',
  token: 'test-token-not-a-real-secret',
  botUserId: 'bot1',
  serverId: 'server1',
  createSocket: () => socket,
  onMessage: (principal: { userId: string; serverId: string }) => onMessage(principal),
});

test('authenticates over the socket and waits for Ready before accepting messages', () => {
  const socket = new FakeSocket();
  const principals: Array<{ userId: string; serverId: string }> = [];
  const worker = new StoatGatewayWorker(config(socket, (principal) => principals.push(principal)));
  worker.start();
  socket.open();
  assert.deepEqual(JSON.parse(socket.sent[0]), { type: 'Authenticate', token: 'test-token-not-a-real-secret' });
  socket.emit({ type: 'Message', author: 'member1', channel: 'channel1' });
  assert.equal(principals.length, 0);
  socket.emit({ type: 'Authenticated' });
  socket.emit({ type: 'Ready', channels: [{ _id: 'channel1', server: 'server1' }] });
  socket.emit({ type: 'Message', author: 'member1', channel: 'channel1' });
  assert.deepEqual(principals, [{ userId: 'member1', serverId: 'server1', channelId: 'channel1' }]);
  worker.stop();
});

test('rejects a Ready payload that does not include the configured server', () => {
  const socket = new FakeSocket();
  const worker = new StoatGatewayWorker(config(socket, () => assert.fail('no message expected')));
  worker.start();
  socket.open();
  socket.emit({ type: 'Authenticated' });
  socket.emit({ type: 'Ready', channels: [{ _id: 'channel1', server: 'other-server' }] });
  assert.equal(socket.closed, true);
  worker.stop();
});

test('requires secure gateway URL and non-empty identity configuration', () => {
  const socket = new FakeSocket();
  assert.throws(() => new StoatGatewayWorker({ ...config(socket, () => {}), url: 'ws://stoat.chat/events' }));
  assert.throws(() => new StoatGatewayWorker({ ...config(socket, () => {}), url: 'wss://evil.example/events' }));
  assert.throws(() => new StoatGatewayWorker({ ...config(socket, () => {}), url: 'wss://stoat.chat.evil.example/events' }));
  assert.throws(() => new StoatGatewayWorker({ ...config(socket, () => {}), url: 'wss://user:pass@stoat.chat/events' }));
  assert.throws(() => new StoatGatewayWorker({ ...config(socket, () => {}), url: 'wss://stoat.chat:9443/events' }));
  assert.throws(() => new StoatGatewayWorker({ ...config(socket, () => {}), url: 'wss://stoat.chat/other' }));
  assert.throws(() => new StoatGatewayWorker({ ...config(socket, () => {}), url: 'wss://stoat.chat/events?token=leak' }));
  assert.throws(() => new StoatGatewayWorker({ ...config(socket, () => {}), url: 'wss://stoat.chat/events?version=2' }));
  assert.throws(() => new StoatGatewayWorker({ ...config(socket, () => {}), url: 'wss://stoat.chat/events?format=msgpack' }));
  assert.throws(() => new StoatGatewayWorker({ ...config(socket, () => {}), token: ' ' }));
});

test('stop closes the socket and suppresses subsequent callbacks', () => {
  const socket = new FakeSocket();
  let received = 0;
  const worker = new StoatGatewayWorker(config(socket, () => { received += 1; }));
  worker.start();
  socket.open();
  socket.emit({ type: 'Authenticated' });
  socket.emit({ type: 'Ready', channels: [{ _id: 'channel1', server: 'server1' }] });
  worker.stop();
  assert.equal(socket.closed, true);
  assert.equal(received, 0);
});
