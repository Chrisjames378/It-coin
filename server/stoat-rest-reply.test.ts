import assert from 'node:assert/strict';
import test from 'node:test';
import { createStoatRestReplyTransport } from './stoat-rest-reply.js';

const target = { userId: 'member1', serverId: 'server1', channelId: 'channel1' };

test('posts reply to the authenticated event channel using the bot token header', async () => {
  const requests: Array<{ url: string; init: { method: string; headers: Record<string, string>; body: string } }> = [];
  const send = createStoatRestReplyTransport({
    token: 'server-side-test-token',
    fetchImpl: async (url, init) => {
      requests.push({ url, init });
      return { ok: true, status: 200 };
    },
  });
  await send(target, 'Wallet link instructions');
  const request = requests[0];
  assert.ok(request);
  assert.equal(request.url, 'https://stoat.chat/api/channels/channel1/messages');
  assert.equal(request.init.method, 'POST');
  assert.equal(request.init.headers['X-Bot-Token'], 'server-side-test-token');
  assert.deepEqual(JSON.parse(request.init.body), { content: 'Wallet link instructions' });
});

test('rejects invalid target IDs and invalid message bodies before network access', async () => {
  let requests = 0;
  const send = createStoatRestReplyTransport({
    token: 'server-side-test-token',
    fetchImpl: async () => { requests += 1; return { ok: true, status: 200 }; },
  });
  await assert.rejects(send({ ...target, channelId: '../attacker' }, 'hello'), /target is invalid/i);
  await assert.rejects(send(target, '  '), /1 to 2000 characters/i);
  await assert.rejects(send(target, 'x'.repeat(2001)), /1 to 2000 characters/i);
  assert.equal(requests, 0);
});

test('reports provider HTTP failures without exposing response bodies or credentials', async () => {
  const send = createStoatRestReplyTransport({
    token: 'server-side-test-token',
    fetchImpl: async () => ({ ok: false, status: 429 }),
  });
  await assert.rejects(send(target, 'hello'), /HTTP 429/);
});

test('requires a non-empty server-side bot token', () => {
  assert.throws(() => createStoatRestReplyTransport({ token: ' ' }), /token is required/i);
});
