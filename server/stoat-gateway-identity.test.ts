import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildStoatChannelServerIndex,
  flattenStoatGatewayEvents,
  stoatMessagePrincipal,
} from './stoat-gateway-identity.js';

test('requires an authenticated gateway before trusting Ready channel data', () => {
  assert.throws(() => buildStoatChannelServerIndex(false, {
    type: 'Ready', channels: [{ _id: 'channel1', server: 'server1' }],
  }));
});

test('maps server channels from Ready data and ignores group channels', () => {
  const index = buildStoatChannelServerIndex(true, {
    type: 'Ready',
    channels: [
      { _id: 'channel1', server: 'server1' },
      { _id: 'groupchan' },
      { _id: 'invalid id', server: 'server1' },
    ],
  });
  assert.equal(index.get('channel1'), 'server1');
  assert.equal(index.has('groupchan'), false);
  assert.equal(index.has('invalid id'), false);
});

test('extracts a principal only from a valid message in the configured server', () => {
  const index = new Map([['channel1', 'server1']]);
  assert.deepEqual(stoatMessagePrincipal(true, {
    type: 'Message', author: 'member1', channel: 'channel1',
  }, index, 'bot1'), { userId: 'member1', serverId: 'server1', channelId: 'channel1' });
});

test('rejects unauthenticated, bot-authored, malformed and unmapped messages', () => {
  const index = new Map([['channel1', 'server1']]);
  const message = { type: 'Message', author: 'member1', channel: 'channel1' };
  assert.equal(stoatMessagePrincipal(false, message, index, 'bot1'), null);
  assert.equal(stoatMessagePrincipal(true, { ...message, author: 'bot1' }, index, 'bot1'), null);
  assert.equal(stoatMessagePrincipal(true, { ...message, author: '../bad' }, index, 'bot1'), null);
  assert.equal(stoatMessagePrincipal(true, { ...message, channel: 'unknown' }, index, 'bot1'), null);
  assert.equal(stoatMessagePrincipal(true, { ...message, type: 'MessageUpdate' }, index, 'bot1'), null);
});

test('flattens Bulk events and ignores malformed wrappers', () => {
  assert.deepEqual(flattenStoatGatewayEvents({
    type: 'Bulk',
    v: [{ type: 'Message' }, { type: 'Bulk', v: [{ type: 'Ready' }] }],
  }), [{ type: 'Message' }, { type: 'Ready' }]);
  assert.deepEqual(flattenStoatGatewayEvents({ type: 'Bulk', v: 'not-an-array' }), []);
  assert.deepEqual(flattenStoatGatewayEvents(null), []);
});
