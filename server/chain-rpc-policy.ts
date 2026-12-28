export type RpcRetryOptions = {
  attempts?: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
  sleep?: (milliseconds: number) => Promise<void>;
  shouldRetry?: (error: unknown) => boolean;
};

const transientCodes = new Set([
  'ECONNRESET', 'ETIMEDOUT', 'EAI_AGAIN', 'ECONNREFUSED',
  'EPIPE', 'UND_ERR_CONNECT_TIMEOUT', 'UND_ERR_SOCKET',
]);

export function isRetryableRpcError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const value = error as { code?: unknown; status?: unknown; statusCode?: unknown; message?: unknown; cause?: unknown };
  const code = typeof value.code === 'string' ? value.code.toUpperCase() : '';
  if (transientCodes.has(code)) return true;
  const status = Number(value.status ?? value.statusCode);
  if (Number.isFinite(status) && (status === 408 || status === 429 || status >= 500)) return true;
  const message = typeof value.message === 'string' ? value.message.toLowerCase() : '';
  if (/timeout|timed out|network error|fetch failed|socket hang up|rate limit|too many requests|temporarily unavailable|bad gateway|service unavailable|gateway timeout/.test(message)) return true;
  return value.cause !== undefined && value.cause !== error ? isRetryableRpcError(value.cause) : false;
}

const defaultSleep = (milliseconds: number) => new Promise<void>((resolve) => setTimeout(resolve, milliseconds));

export async function withRpcRetry<T>(
  operation: () => Promise<T>,
  options: RpcRetryOptions = {},
): Promise<T> {
  const attempts = Math.max(1, Math.min(5, Math.floor(options.attempts ?? 3)));
  const baseDelayMs = Math.max(0, Math.min(5000, Math.floor(options.baseDelayMs ?? 250)));
  const maxDelayMs = Math.max(baseDelayMs, Math.min(10000, Math.floor(options.maxDelayMs ?? 2000)));
  const sleep = options.sleep ?? defaultSleep;
  const shouldRetry = options.shouldRetry ?? isRetryableRpcError;

  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      return await operation();
    } catch (error) {
      if (attempt >= attempts || !shouldRetry(error)) throw error;
      const delay = Math.min(maxDelayMs, baseDelayMs * (2 ** (attempt - 1)));
      await sleep(delay);
    }
  }
  throw new Error('RPC retry loop ended unexpectedly.');
}
