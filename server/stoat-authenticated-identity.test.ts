import assert from 'node:assert/strict';
import test from 'node:test';
import type { Request, Response } from 'express';
import {
  createStoatIdentityMiddleware,
  getStoatAuthenticatedIdentity,
  type StoatAuthenticatedIdentity,
} from './stoat-authenticated-identity.js';

function harness() {
  const request = { body: { userId: 'attacker-controlled' } } as Request;
  const locals: Record<string, unknown> = {};
  let statusCode = 200;
  let responseBody: unknown;
  let nextCalls = 0;
  const response = {
    locals,
    status(code: number) { statusCode = code; return this; },
    json(body: unknown) { responseBody = body; return this; },
  } as unknown as Response;
  const next = () => { nextCalls += 1; };
  return {
    request, response, next, locals,
    get statusCode() { return statusCode; },
    get responseBody() { return responseBody; },
    get nextCalls() { return nextCalls; },
  };
}

const verified: StoatAuthenticatedIdentity = { userId: 'trusted-user', serverId: 'trusted-server' };

test('accepts only the provider-verified identity for the configured server', async () => {
  const h = harness();
  const middleware = createStoatIdentityMiddleware('trusted-server', async () => verified);
  await middleware(h.request, h.response, h.next);
  assert.equal(h.nextCalls, 1);
  assert.deepEqual(h.locals.stoatIdentity, verified);
  assert.deepEqual(getStoatAuthenticatedIdentity(h.response), verified,
    'identity is retrieved from response locals established by middleware');
});

test('rejects a null provider identity', async () => {
  const h = harness();
  const middleware = createStoatIdentityMiddleware('trusted-server', async () => null);
  await middleware(h.request, h.response, h.next);
  assert.equal(h.statusCode, 401);
  assert.equal(h.nextCalls, 0);
});

test('rejects provider identities from another Stoat server', async () => {
  const h = harness();
  const middleware = createStoatIdentityMiddleware('trusted-server', async () => ({
    userId: 'trusted-user', serverId: 'other-server',
  }));
  await middleware(h.request, h.response, h.next);
  assert.equal(h.statusCode, 403);
  assert.equal(h.nextCalls, 0);
});

test('fails closed when provider verification throws', async () => {
  const h = harness();
  const middleware = createStoatIdentityMiddleware('trusted-server', async () => {
    throw new Error('invalid signature');
  });
  await middleware(h.request, h.response, h.next);
  assert.equal(h.statusCode, 401);
  assert.equal(h.nextCalls, 0);
});

test('rejects malformed identities and invalid configured server IDs', async () => {
  const h = harness();
  const middleware = createStoatIdentityMiddleware('trusted-server', async () => ({
    userId: '../admin', serverId: 'trusted-server',
  }));
  await middleware(h.request, h.response, h.next);
  assert.equal(h.statusCode, 401);
  assert.throws(() => createStoatIdentityMiddleware('', async () => verified));
});
