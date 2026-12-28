import test from 'node:test';
import assert from 'node:assert/strict';
import { isRetryableRpcError, withRpcRetry } from './chain-rpc-policy.js';

test('transient transport, rate-limit and server errors are retryable', () => {
  assert.equal(isRetryableRpcError({ code: 'ECONNRESET' }), true);
  assert.equal(isRetryableRpcError({ status: 429 }), true);
  assert.equal(isRetryableRpcError({ statusCode: 503 }), true);
  assert.equal(isRetryableRpcError(new Error('request timed out')), true);
  assert.equal(isRetryableRpcError({ cause: { code: 'ETIMEDOUT' } }), true);
});

test('deterministic request errors are not retried', () => {
  assert.equal(isRetryableRpcError(new Error('invalid address')), false);
  assert.equal(isRetryableRpcError({ status: 400 }), false);
  assert.equal(isRetryableRpcError(null), false);
});

test('retry uses bounded exponential delays and returns successful result', async () => {
  let calls = 0;
  const delays: number[] = [];
  const result = await withRpcRetry(async () => {
    calls += 1;
    if (calls < 3) throw Object.assign(new Error('temporary timeout'), { code: 'ETIMEDOUT' });
    return 'ok';
  }, { baseDelayMs: 10, maxDelayMs: 15, sleep: async (ms) => { delays.push(ms); } });
  assert.equal(result, 'ok');
  assert.equal(calls, 3);
  assert.deepEqual(delays, [10, 15]);
});

test('retry stops after the configured maximum and preserves the final error', async () => {
  let calls = 0;
  const failure = Object.assign(new Error('gateway timeout'), { status: 504 });
  await assert.rejects(
    withRpcRetry(async () => { calls += 1; throw failure; }, { attempts: 2, sleep: async () => undefined }),
    (error) => error === failure,
  );
  assert.equal(calls, 2);
});

test('non-retryable errors fail immediately', async () => {
  let calls = 0;
  await assert.rejects(
    withRpcRetry(async () => { calls += 1; throw new Error('invalid params'); }, { sleep: async () => undefined }),
    /invalid params/,
  );
  assert.equal(calls, 1);
});


test('nested RPC error causes are inspected without looping on cyclic causes', () => {
  const outer: { cause?: unknown } = {};
  const inner: { cause?: unknown; code?: string } = { code: 'ECONNRESET' };
  outer.cause = inner;
  inner.cause = outer;
  assert.equal(isRetryableRpcError(outer), true);

  const cycleA: { cause?: unknown } = {};
  const cycleB: { cause?: unknown } = {};
  cycleA.cause = cycleB;
  cycleB.cause = cycleA;
  assert.equal(isRetryableRpcError(cycleA), false);
});

test('non-finite retry settings fall back to safe defaults', async () => {
  let calls = 0;
  const delays: number[] = [];
  const result = await withRpcRetry(async () => {
    calls += 1;
    if (calls === 1) throw Object.assign(new Error('temporary timeout'), { code: 'ETIMEDOUT' });
    return 'recovered';
  }, {
    attempts: Number.NaN,
    baseDelayMs: Number.NaN,
    maxDelayMs: Number.POSITIVE_INFINITY,
    sleep: async (ms) => { delays.push(ms); },
  });
  assert.equal(result, 'recovered');
  assert.equal(calls, 2);
  assert.deepEqual(delays, [250]);
});
