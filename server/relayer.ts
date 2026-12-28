import 'dotenv/config';
import { randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import express, { type Request, type Response, type NextFunction } from 'express';
import cors from 'cors';
import Redis from 'ioredis';
import { z } from 'zod';
import { GoogleGenAI } from '@google/genai';
import {
  createPublicClient,
  createWalletClient,
  defineChain,
  http,
  verifyTypedData,
  verifyMessage,
  getAddress,
  formatUnits,
  parseAbiItem,
  type Address,
  type Hex,
} from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import type { PoolClient } from 'pg';
import { pool, ensureSchema } from './db.js';
import { createWalletSessionToken, verifyWalletSessionToken } from './wallet-session-token.js';
import { revokeWalletSession } from './wallet-session-revocation.js';
import { startChainIndexer } from './chain-indexer.js';
import { submitRevoltWalletLinkSignature } from './revolt-wallet-link.js';
import { createStoatGatewayIntegration } from './stoat-gateway-integration.js';
import { readStoatGatewayRuntimeConfig } from './stoat-gateway-runtime-config.js';

const required = (name: string) => {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is required`);
  return value;
};

const chainId = Number(required('IT_CHAIN_ID'));
if (chainId !== 84532) throw new Error('This build is restricted to Base Sepolia (84532). Mainnet relayer operations are disabled pending explicit owner approval.');
const tokenAddress = getAddress(required('IT_TOKEN_ADDRESS'));
const spenderAddress = getAddress(required('IT_PERMIT_SPENDER'));
const relayerKey = required('RELAYER_PRIVATE_KEY') as Hex;
const relayer = privateKeyToAccount(relayerKey);
const treasuryAddressValue = process.env.IT_TREASURY_ADDRESS?.trim();
const treasuryAddress: Address | null = treasuryAddressValue ? getAddress(treasuryAddressValue) : null;
const chain = defineChain({ id: chainId, name: process.env.IT_CHAIN_NAME || `IT Coin Chain ${chainId}`, nativeCurrency: { name: process.env.IT_NATIVE_NAME || 'Native', symbol: process.env.IT_NATIVE_SYMBOL || 'NATIVE', decimals: 18 }, rpcUrls: { default: { http: [required('IT_RPC_URL')] } }, blockExplorers: { default: { name: 'Explorer', url: process.env.IT_EXPLORER_URL || '' } } });
const publicClient = createPublicClient({ chain, transport: http(required('IT_RPC_URL')) });
const walletClient = createWalletClient({ account: relayer, chain, transport: http(required('IT_RPC_URL')) });
const redis = new Redis(required('REDIS_URL'), { maxRetriesPerRequest: 2 });
const ai = process.env.GEMINI_API_KEY ? new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY }) : null;
const app = express();
let chainIndexer: ReturnType<typeof startChainIndexer> | null = null;
let stoatGateway: ReturnType<typeof createStoatGatewayIntegration> | null = null;
const allowedOrigins = (process.env.RELAYER_ALLOWED_ORIGINS || process.env.APP_ORIGIN || 'http://localhost:3000').split(',').map((origin) => origin.trim()).filter(Boolean);
app.use(cors({ origin: (origin, callback) => {
  if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
  return callback(new Error('Origin is not allowed by the relayer CORS policy.'));
} }));
app.use(express.json({ limit: '32kb' }));
app.set('trust proxy', 1);
app.use((req, res, next) => {
  res.setHeader('x-relayer-chain-id', String(chainId));
  res.setHeader('x-content-type-options', 'nosniff');
  next();
});

const requestMetrics = new Map<string, { count: number; errors: number; totalMs: number }>();
const MAX_METRIC_ROUTES = 100;

// Liveness is intentionally dependency-free so orchestrators can distinguish a
// running process from a temporarily unavailable backing service.
app.get('/health', (_req, res) => {
  return res.status(200).json({ ok: true, service: 'it-coin-relayer', chainId, relayer: relayer.address, treasuryServerSigning: false });
});

// Readiness verifies the dependencies required to serve wallet and chain APIs.
app.get('/ready', async (_req, res) => {
  const [database, redisStatus, rpc] = await Promise.allSettled([
    pool.query('select 1'),
    redis.ping(),
    publicClient.getBlockNumber(),
  ]);
  const services = {
    database: database.status === 'fulfilled',
    redis: redisStatus.status === 'fulfilled',
    rpc: rpc.status === 'fulfilled',
  };
  const ready = Object.values(services).every(Boolean);
  return res.status(ready ? 200 : 503).json({
    ok: ready,
    service: 'it-coin-relayer',
    chainId,
    services,
    integrations: { stoatGateway: process.env.STOAT_GATEWAY_ENABLED === 'true' ? 'enabled' : 'disabled' },
    treasuryServerSigning: false,
    checkedAt: new Date().toISOString(),
  });
});
app.use((req, res, next) => {
  const started = Date.now();
  res.on('finish', () => {
    // Use Express's registered route template, never the raw URL path. Unknown
    // paths share one bucket so random URLs cannot grow this map without bound.
    const route = typeof req.route?.path === 'string' ? req.route.path : 'unmatched';
    const key = `${req.method} ${route}`;
    const current = requestMetrics.get(key);
    if (current) {
      current.count += 1;
      current.errors += res.statusCode >= 500 ? 1 : 0;
      current.totalMs += Date.now() - started;
      return;
    }
    if (requestMetrics.size >= MAX_METRIC_ROUTES) return;
    requestMetrics.set(key, {
      count: 1,
      errors: res.statusCode >= 500 ? 1 : 0,
      totalMs: Date.now() - started,
    });
  });
  next();
});

const permitSchema = z.object({
  requestId: z.string().uuid(),
  chainId: z.coerce.number().int(),
  owner: z.string().regex(/^0x[a-fA-F0-9]{40}$/),
  value: z.string().regex(/^\d+$/),
  nonce: z.string().regex(/^\d+$/),
  deadline: z.string().regex(/^\d+$/),
  v: z.number().int().min(0).max(255),
  r: z.string().regex(/^0x[a-fA-F0-9]{64}$/),
  s: z.string().regex(/^0x[a-fA-F0-9]{64}$/),
});

const agentSchema = z.object({
  agent: z.enum(['market', 'risk', 'launch']),
  context: z.string().trim().min(1).max(6000),
});
const automationCreateSchema = z.object({
  name: z.string().trim().min(1).max(80),
  agent: z.enum(['market', 'risk', 'launch']),
  cadenceSeconds: z.coerce.number().int().refine((value) => [900, 3600, 21600, 86400].includes(value)),
  context: z.string().trim().max(4000).default(''),
});
const automationPatchSchema = z.object({ enabled: z.boolean() });
const automationIdSchema = z.string().uuid();
const revoltNotifySchema = z.object({ eventId: z.string().uuid(), eventType: z.enum(['chain.transfer', 'treasury.alert', 'service.alert']), message: z.string().trim().min(1).max(1800) });
const stoatWalletLinkSignatureSchema = z.object({ nonce: z.string().regex(/^[a-fA-F0-9]{64}$/), signature: z.string().regex(/^0x[a-fA-F0-9]{130}$/) });
const walletAddressSchema = z.string().regex(/^0x[a-fA-F0-9]{40}$/);
const authVerifySchema = z.object({ address: walletAddressSchema, nonce: z.string().min(32).max(128), signature: z.string().regex(/^0x[a-fA-F0-9]{130}$/) });
const dexQuoteSchema = z.object({ sellToken: walletAddressSchema, buyToken: walletAddressSchema, sellAmountBaseUnits: z.string().regex(/^\d+$/).refine((value) => BigInt(value) > 0n), takerAddress: walletAddressSchema.optional() });
const paypalLinkSchema = z.object({ subscriptionId: z.string().min(10).max(120), planId: z.string().min(3).max(120), walletAddress: z.string().regex(/^0x[a-fA-F0-9]{40}$/) });

type PermitInput = z.infer<typeof permitSchema>;

const permitAbi = [{ type: 'function', name: 'permit', stateMutability: 'nonpayable', inputs: [
  { name: 'owner', type: 'address' }, { name: 'spender', type: 'address' }, { name: 'value', type: 'uint256' },
  { name: 'deadline', type: 'uint256' }, { name: 'v', type: 'uint8' }, { name: 'r', type: 'bytes32' }, { name: 's', type: 'bytes32' },
], outputs: [] }] as const;
const nonceAbi = [{ type: 'function', name: 'nonces', stateMutability: 'view', inputs: [{ name: 'owner', type: 'address' }], outputs: [{ type: 'uint256' }] }] as const;
const balanceOfAbi = [{ type: 'function', name: 'balanceOf', stateMutability: 'view', inputs: [{ name: 'owner', type: 'address' }], outputs: [{ type: 'uint256' }] }] as const;
const transferEvent = parseAbiItem('event Transfer(address indexed from, address indexed to, uint256 value)');

const agentInstructions = {
  market: 'Act as a neutral crypto market analyst. Summarize observed market data, uncertainty, liquidity concerns, and scenarios. Never give a buy, sell, or price guarantee.',
  risk: 'Act as a Web3 security and transaction-risk sentinel. Identify contract, network, allowance, slippage, liquidity, phishing, and operational risks. Give a short checklist of mitigations. Never approve a transaction.',
  launch: 'Act as a crypto product launch and support advisor. Explain configuration, compliance, documentation, monitoring, and user-support next steps. Do not provide legal or financial advice.',
} as const;

function requireAutomationAdmin(req: Request, res: Response) {
  const adminToken = process.env.AUTOMATION_ADMIN_TOKEN;
  const supplied = req.header('authorization') || '';
  const expected = adminToken ? `Bearer ${adminToken}` : '';
  const suppliedBytes = Buffer.from(supplied);
  const expectedBytes = Buffer.from(expected);
  const valid = Boolean(adminToken) && suppliedBytes.length === expectedBytes.length
    && timingSafeEqual(suppliedBytes, expectedBytes);
  if (!valid) {
    res.status(401).json({ error: 'Automation authorization required.' });
    return false;
  }
  return true;
}

async function requireWalletSession(req: Request, res: Response) {
  const session = verifyWalletSessionToken(req.header('authorization'), process.env.AUTH_SESSION_SECRET);
  if (!session) {
    res.status(401).json({ error: 'Valid wallet session required.' });
    return null;
  }
  const active = await pool.query(
    'select 1 from auth_sessions where session_id = $1 and address = $2 and revoked_at is null and expires_at > now()',
    [session.jti, session.sub.toLowerCase()],
  );
  if (!active.rowCount) {
    res.status(401).json({ error: 'Wallet session is no longer active.' });
    return null;
  }
  return getAddress(session.sub);
}

function planBonus(planId: string) {
  const plans: Record<string, string> = {
    [process.env.VITE_PAYPAL_PLAN_SEEKER || process.env.PAYPAL_PLAN_SEEKER || '']: process.env.PAYPAL_BONUS_SEEKER || '500',
    [process.env.VITE_PAYPAL_PLAN_MASTER || process.env.PAYPAL_PLAN_MASTER || '']: process.env.PAYPAL_BONUS_MASTER || '2500',
    [process.env.VITE_PAYPAL_PLAN_SYNDICATE || process.env.PAYPAL_PLAN_SYNDICATE || '']: process.env.PAYPAL_BONUS_SYNDICATE || '10000',
  };
  const bonus = plans[planId];
  if (!bonus || !/^\d+$/.test(bonus) || !planId) throw new Error('Unknown PayPal plan.');
  return BigInt(bonus) * 10n ** 18n;
}

async function paypalAccessToken() {
  const clientId = process.env.PAYPAL_CLIENT_ID;
  const secret = process.env.PAYPAL_CLIENT_SECRET;
  if (!clientId || !secret) throw new Error('PayPal server credentials are not configured.');
  const base = process.env.PAYPAL_API_BASE || 'https://api-m.paypal.com';
  const response = await fetch(`${base}/v1/oauth2/token`, { method: 'POST', headers: { authorization: `Basic ${Buffer.from(`${clientId}:${secret}`).toString('base64')}`, 'content-type': 'application/x-www-form-urlencoded' }, body: 'grant_type=client_credentials' });
  if (!response.ok) throw new Error('PayPal access token request failed.');
  const body = await response.json() as { access_token?: string };
  if (!body.access_token) throw new Error('PayPal access token missing.');
  return body.access_token;
}

async function verifyPaypalWebhook(req: Request) {
  const webhookId = process.env.PAYPAL_WEBHOOK_ID;
  if (!webhookId) throw new Error('PayPal webhook is not configured.');
  const token = await paypalAccessToken();
  const base = process.env.PAYPAL_API_BASE || 'https://api-m.paypal.com';
  const response = await fetch(`${base}/v1/notifications/verify-webhook-signature`, { method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify({ auth_algo: req.header('paypal-auth-algo'), cert_url: req.header('paypal-cert-url'), transmission_id: req.header('paypal-transmission-id'), transmission_sig: req.header('paypal-transmission-sig'), transmission_time: req.header('paypal-transmission-time'), webhook_id: webhookId, webhook_event: req.body }) });
  if (!response.ok) throw new Error('PayPal webhook verification request failed.');
  const body = await response.json() as { verification_status?: string };
  if (body.verification_status !== 'SUCCESS') throw new Error('PayPal webhook signature was not verified.');
}

function signatureFromParts(input: PermitInput): Hex {
  const v = input.v < 27 ? input.v + 27 : input.v;
  return `${input.r}${input.s.slice(2)}${v.toString(16).padStart(2, '0')}` as Hex;
}

async function redisRateLimit(req: Request, res: Response, next: NextFunction) {
  const owner = typeof req.body?.owner === 'string' ? req.body.owner.toLowerCase() : 'anonymous';
  const key = `itcoin:permit-rate:${req.ip}:${owner}`;
  try {
    const count = await redis.incr(key);
    if (count === 1) await redis.expire(key, 60);
    if (count > Number(process.env.RELAYER_RATE_LIMIT || 10)) return res.status(429).json({ error: 'Too many permit requests. Try again later.' });
    return next();
  } catch (error) {
    console.error('redis rate limiter unavailable', error);
    return res.status(503).json({ error: 'Rate limiter unavailable.' });
  }
}

async function updateRequest(requestId: string, status: string, txHash?: string, error?: string) {
  await pool.query('update relayer_requests set status = $2, tx_hash = coalesce($3, tx_hash), error = $4, updated_at = now() where request_id = $1', [requestId, status, txHash || null, error || null]);
}

async function claimRequest(input: PermitInput) {
  const owner = getAddress(input.owner);
  const inserted = await pool.query(
    `insert into relayer_requests (request_id, owner, chain_id, token_address, spender, permit_nonce)
     values ($1, $2, $3, $4, $5, $6)
     on conflict do nothing returning request_id, status, tx_hash, error`,
    [input.requestId, owner.toLowerCase(), chainId, tokenAddress.toLowerCase(), spenderAddress.toLowerCase(), input.nonce],
  );
  if (inserted.rowCount) return { kind: 'claimed' as const };
  const existing = await pool.query('select request_id, status, tx_hash, error from relayer_requests where request_id = $1 or (chain_id = $2 and token_address = $3 and owner = $4 and permit_nonce = $5) limit 1', [input.requestId, chainId, tokenAddress.toLowerCase(), owner.toLowerCase(), input.nonce]);
  return { kind: 'existing' as const, record: existing.rows[0] };
}

app.get('/metrics', (_req, res) => {
  res.type('text/plain').send([...requestMetrics.entries()].map(([route, value]) => {
    const [method, ...pathParts] = route.split(' ');
    const path = pathParts.join(' ').replace(/[^a-zA-Z0-9_]/g, '_');
    const average = value.count ? value.totalMs / value.count : 0;
    return `itcoin_http_requests_total{method="${method}",route="${path}"} ${value.count}\nitcoin_http_errors_total{method="${method}",route="${path}"} ${value.errors}\nitcoin_http_request_duration_ms_avg{method="${method}",route="${path}"} ${average.toFixed(2)}`;
  }).join('\n') || '# no requests recorded\n');
});

async function fetchProviderJson(url: string) {
  const response = await fetch(url, { signal: AbortSignal.timeout(8000), headers: { accept: 'application/json' } });
  if (!response.ok) throw new Error(`Provider returned ${response.status}.`);
  return response.json();
}

async function buildAutomationContext(customContext: string) {
  const [marketResult, tokenResult, statusResult] = await Promise.allSettled([
    fetchProviderJson('https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&ids=bitcoin,ethereum,solana&price_change_percentage=24h'),
    fetchProviderJson(`https://api.dexscreener.com/latest/dex/tokens/${tokenAddress}`),
    Promise.resolve({ chainId, relayer: relayer.address, treasurySigningMode: 'hardware-wallet-required', treasuryServerSignerConfigured: false }),
  ]);
  const market = marketResult.status === 'fulfilled' ? marketResult.value : { unavailable: true };
  const token = tokenResult.status === 'fulfilled' ? tokenResult.value : { unavailable: true };
  const status = statusResult.status === 'fulfilled' ? statusResult.value : { unavailable: true };
  return JSON.stringify({ generatedAt: new Date().toISOString(), customContext, market, token, status }).slice(0, 6000);
}

async function runAgent(agent: keyof typeof agentInstructions, context: string) {
  if (!ai) throw new Error('AI agents are not configured on this deployment.');
  const response = await ai.models.generateContent({
    model: process.env.GEMINI_MODEL || 'gemini-2.5-flash',
    contents: `${agentInstructions[agent]}\n\nUser-visible context:\n${context}\n\nKeep the answer under 180 words. Use plain text with short paragraphs. State when data is missing. This is an automated review; never take an external action.`,
    config: { temperature: 0.2, maxOutputTokens: 400 },
  });
  return response.text || 'The agent returned no analysis.';
}

async function runAutomation(automation: { automation_id: string; agent: keyof typeof agentInstructions; context: string }) {
  const runId = randomUUID();
  await pool.query('insert into ai_automation_runs (run_id, automation_id, status, agent, input_context) values ($1, $2, $3, $4, $5)', [runId, automation.automation_id, 'running', automation.agent, automation.context]);
  try {
    const context = await buildAutomationContext(automation.context);
    const text = await runAgent(automation.agent, context);
    await pool.query('update ai_automation_runs set status = $2, input_context = $3, output_text = $4, finished_at = now() where run_id = $1', [runId, 'completed', context, text]);
    await pool.query('update ai_automations set last_run_at = now(), next_run_at = now() + make_interval(secs => cadence_seconds), updated_at = now() where automation_id = $1', [automation.automation_id]);
    return { runId, status: 'completed' as const, text };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Automation failed.';
    await pool.query('update ai_automation_runs set status = $2, error = $3, finished_at = now() where run_id = $1', [runId, 'failed', message]);
    await pool.query('update ai_automations set last_run_at = now(), next_run_at = now() + make_interval(secs => cadence_seconds), updated_at = now() where automation_id = $1', [automation.automation_id]);
    return { runId, status: 'failed' as const, error: message };
  }
}

let automationTickRunning = false;
async function processDueAutomations() {
  if (automationTickRunning || !ai) return;
  automationTickRunning = true;
  let client: PoolClient | null = null;
  let lockAcquired = false;
  try {
    client = await pool.connect();
    const lock = await client.query('select pg_try_advisory_lock($1) as locked', [741902]);
    lockAcquired = lock.rows[0]?.locked === true;
    if (!lockAcquired) return;
    const due = await client.query('select automation_id, agent, context from ai_automations where enabled = true and next_run_at <= now() order by next_run_at asc limit 10');
    for (const automation of due.rows) await runAutomation(automation);
  } catch (error) {
    console.error('AI automation tick failed', error);
  } finally {
    if (client && lockAcquired) {
      await client.query('select pg_advisory_unlock($1)', [741902]).catch((error) => {
        console.error('AI automation advisory lock release failed', error);
      });
    }
    client?.release();
    automationTickRunning = false;
  }
}

app.get('/api/auth/nonce', redisRateLimit, async (req, res) => {
  const parsed = walletAddressSchema.safeParse(req.query.address);
  if (!parsed.success) return res.status(400).json({ error: 'A valid wallet address is required.' });
  const address = getAddress(parsed.data);
  const nonce = randomBytes(24).toString('hex');
  const message = `${process.env.APP_DOMAIN || 'IT Coin'} wants you to sign in with your Ethereum account:\n${address}\n\nSign in to IT Coin.\n\nChain ID: ${chainId}\nNonce: ${nonce}\nIssued At: ${new Date().toISOString()}`;
  await pool.query('insert into auth_nonces (nonce, address, message, expires_at) values ($1, $2, $3, now() + interval \'10 minutes\')', [nonce, address.toLowerCase(), message]);
  return res.json({ address, nonce, message, expiresInSeconds: 600 });
});

app.post('/api/auth/verify', redisRateLimit, async (req, res) => {
  const parsed = authVerifySchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid wallet authentication payload.' });
  const address = getAddress(parsed.data.address);
  const nonceResult = await pool.query(
    'select message from auth_nonces where nonce = $1 and address = $2 and consumed_at is null and expires_at > now()',
    [parsed.data.nonce, address.toLowerCase()],
  );
  if (!nonceResult.rowCount) return res.status(401).json({ error: 'Nonce is invalid, expired, or already used.' });
  const valid = await verifyMessage({ address, message: nonceResult.rows[0].message, signature: parsed.data.signature as Hex });
  if (!valid) return res.status(401).json({ error: 'Wallet signature could not be verified.' });
  const consumed = await pool.query(
    'update auth_nonces set consumed_at = now() where nonce = $1 and address = $2 and consumed_at is null and expires_at > now() returning nonce',
    [parsed.data.nonce, address.toLowerCase()],
  );
  if (!consumed.rowCount) return res.status(401).json({ error: 'Nonce is invalid, expired, or already used.' });
  const expiresAt = Math.floor(Date.now() / 1000) + 7 * 24 * 60 * 60;
  const sessionId = randomUUID();
  const token = createWalletSessionToken(address, expiresAt, sessionId, process.env.AUTH_SESSION_SECRET || '');
  await pool.query('insert into auth_sessions (session_id, address, expires_at) values ($1, $2, to_timestamp($3))', [sessionId, address.toLowerCase(), expiresAt]);
  return res.json({ token, tokenType: 'Bearer', address, expiresAt: new Date(expiresAt * 1000).toISOString() });
});

app.get('/api/auth/me', async (req, res) => {
  const session = verifyWalletSessionToken(req.header('authorization'), process.env.AUTH_SESSION_SECRET);
  if (!session) return res.status(401).json({ error: 'Valid wallet session required.' });
  const address = session.sub;
  if (!address) return res.status(401).json({ error: 'Wallet session is malformed.' });
  const result = await pool.query('select address, expires_at from auth_sessions where session_id = $1 and address = $2 and revoked_at is null and expires_at > now()', [session.jti, address]);
  if (!result.rowCount) return res.status(401).json({ error: 'Wallet session is no longer active.' });
  return res.json({ address: getAddress(address), expiresAt: result.rows[0].expires_at });
});

app.post('/api/auth/logout', async (req, res) => {
  const session = verifyWalletSessionToken(req.header('authorization'), process.env.AUTH_SESSION_SECRET);
  if (!session) return res.status(401).json({ error: 'Valid wallet session required.' });
  const revoked = await revokeWalletSession((sql, values) => pool.query(sql, values), session);
  if (!revoked) return res.status(200).json({ ok: true, alreadyRevoked: true });
  return res.status(200).json({ ok: true, revoked: true });
});

app.get('/api/config/public', (_req, res) => res.json({ chainId, tokenAddress, spenderAddress, treasuryAddress, explorerUrl: process.env.IT_EXPLORER_URL || null, features: { market: true, dex: true, dexQuotes: Boolean(process.env.DEX_QUOTE_API_URL), auth: Boolean(process.env.AUTH_SESSION_SECRET), paypal: Boolean(process.env.PAYPAL_CLIENT_ID && process.env.PAYPAL_WEBHOOK_ID), treasury: Boolean(treasuryAddress), treasurySigning: false, ai: Boolean(ai), automations: Boolean(process.env.AUTOMATION_ADMIN_TOKEN), permits: true } }));

app.get('/api/dex/quote', async (req, res) => {
  const parsed = dexQuoteSchema.safeParse({
    sellToken: req.query.sellToken,
    buyToken: req.query.buyToken,
    sellAmountBaseUnits: req.query.sellAmountBaseUnits,
    takerAddress: req.query.takerAddress,
  });
  if (!parsed.success) return res.status(400).json({ error: 'Invalid DEX quote request.' });
  const providerUrl = process.env.DEX_QUOTE_API_URL;
  if (!providerUrl) return res.status(503).json({ error: 'DEX quote provider is not configured.' });
  try {
    const url = new URL(providerUrl);
    url.searchParams.set('chainId', String(chainId));
    url.searchParams.set('sellToken', getAddress(parsed.data.sellToken));
    url.searchParams.set('buyToken', getAddress(parsed.data.buyToken));
    url.searchParams.set('sellAmount', parsed.data.sellAmountBaseUnits);
    if (parsed.data.takerAddress) url.searchParams.set('taker', getAddress(parsed.data.takerAddress));
    const response = await fetch(url, { signal: AbortSignal.timeout(8000), headers: { accept: 'application/json', ...(process.env.DEX_QUOTE_API_KEY ? { authorization: `Bearer ${process.env.DEX_QUOTE_API_KEY}` } : {}) } });
    if (!response.ok) return res.status(502).json({ error: `DEX provider returned ${response.status}.` });
    return res.json({ provider: url.origin, chainId, updatedAt: Date.now(), quote: await response.json() });
  } catch (error) {
    return res.status(502).json({ error: error instanceof Error ? error.message : 'DEX quote provider unavailable.' });
  }
});

app.get('/api/chain/transfers', async (req, res) => {
  const parsed = z.object({
    wallet: walletAddressSchema,
    fromBlock: z.coerce.number().int().nonnegative().optional(),
  }).safeParse(req.query);
  if (!parsed.success) return res.status(400).json({ error: 'A valid wallet address is required.' });

  try {
    const latestBlock = await publicClient.getBlockNumber();
    const maxWindow = 2000n;
    const defaultFrom = latestBlock > maxWindow ? latestBlock - maxWindow : 0n;
    const requestedFrom = parsed.data.fromBlock === undefined ? defaultFrom : BigInt(parsed.data.fromBlock);
    const fromBlock = requestedFrom > latestBlock ? latestBlock : requestedFrom > defaultFrom ? requestedFrom : defaultFrom;
    const address = getAddress(parsed.data.wallet);
    const [sent, received] = await Promise.all([
      publicClient.getLogs({ address: tokenAddress, event: transferEvent, args: { from: address }, fromBlock, toBlock: latestBlock }),
      publicClient.getLogs({ address: tokenAddress, event: transferEvent, args: { to: address }, fromBlock, toBlock: latestBlock }),
    ]);
    const unique = new Map<string, (typeof sent)[number]>();
    for (const log of [...sent, ...received]) unique.set(`${log.transactionHash}:${log.logIndex}`, log);
    const transfers = [...unique.values()]
      .sort((a, b) => Number(b.blockNumber || 0n) - Number(a.blockNumber || 0n))
      .map((log) => ({
        transactionHash: log.transactionHash,
        blockNumber: log.blockNumber?.toString(),
        logIndex: log.logIndex,
        from: log.args.from,
        to: log.args.to,
        amount: formatUnits(log.args.value ?? 0n, 18),
        direction: log.args.to?.toLowerCase() === address.toLowerCase() ? 'received' : 'sent',
        explorerUrl: `${process.env.IT_EXPLORER_URL || 'https://sepolia.basescan.org'}/tx/${log.transactionHash}`,
      }));
    return res.json({ chainId, tokenAddress, wallet: address, fromBlock: fromBlock.toString(), toBlock: latestBlock.toString(), cappedWindowBlocks: Number(maxWindow), transfers, updatedAt: Date.now() });
  } catch (error) {
    return res.status(502).json({ error: error instanceof Error ? error.message : 'Unable to read token transfer history.' });
  }
});



app.get('/api/chain/indexed-transfers', async (req, res) => {
  const parsed = z.object({
    wallet: walletAddressSchema,
    limit: z.coerce.number().int().min(1).max(100).default(50),
  }).safeParse(req.query);
  if (!parsed.success) return res.status(400).json({ error: 'A valid wallet address is required.' });
  try {
    const address = getAddress(parsed.data.wallet).toLowerCase();
    const [events, state] = await Promise.all([
      pool.query(
        `select transaction_hash, log_index, block_number, block_hash, from_address, to_address,
                amount_base_units::text as amount_base_units, finalized, indexed_at
         from chain_transfer_events
         where chain_id = $1 and token_address = $2 and (from_address = $3 or to_address = $3)
         order by block_number desc, log_index desc limit $4`,
        [chainId, tokenAddress.toLowerCase(), address, parsed.data.limit],
      ),
      pool.query(
        'select last_scanned_block, last_error, updated_at from chain_indexer_state where chain_id = $1 and token_address = $2',
        [chainId, tokenAddress.toLowerCase()],
      ),
    ]);
    const transfers = events.rows.map((event) => ({
      transactionHash: event.transaction_hash,
      logIndex: event.log_index,
      blockNumber: String(event.block_number),
      blockHash: event.block_hash,
      from: event.from_address,
      to: event.to_address,
      amount: formatUnits(BigInt(event.amount_base_units), 18),
      finalized: event.finalized,
      direction: event.to_address === address ? 'received' : 'sent',
      indexedAt: event.indexed_at,
      explorerUrl: `${process.env.IT_EXPLORER_URL || 'https://sepolia.basescan.org'}/tx/${event.transaction_hash}`,
    }));
    return res.json({
      chainId,
      tokenAddress,
      wallet: address,
      source: 'postgres-indexed-base-sepolia-transfer-events',
      cursorBlock: state.rows[0] ? String(state.rows[0].last_scanned_block) : null,
      indexerError: state.rows[0]?.last_error || null,
      indexerUpdatedAt: state.rows[0]?.updated_at || null,
      transfers,
      updatedAt: Date.now(),
    });
  } catch (error) {
    return res.status(503).json({ error: error instanceof Error ? error.message : 'Indexed transfer history unavailable.' });
  }
});


function requireRevoltAdmin(req: Request, res: Response) {
  const token = process.env.REVOLT_NOTIFY_ADMIN_TOKEN;
  const supplied = req.header('authorization') || '';
  const expected = token ? Buffer.from(`Bearer ${token}`) : Buffer.alloc(0);
  const actual = Buffer.from(supplied);
  const authorized = expected.length > 0 && actual.length === expected.length && timingSafeEqual(actual, expected);
  if (!authorized) {
    res.status(401).json({ error: 'Revolt notification authorization required.' });
    return false;
  }
  return true;
}

function revoltApiBase() {
  const value = process.env.REVOLT_API_BASE || 'https://stoat.chat/api';
  const url = new URL(value);
  const allowedBase = (url.hostname === 'stoat.chat' && url.pathname === '/api')
    || (url.hostname === 'api.revolt.chat' && url.pathname === '/')
    || (url.hostname === 'app.revolt.chat' && url.pathname === '/api');
  if (url.protocol !== 'https:' || !allowedBase || url.username || url.password || url.port || url.search || url.hash) {
    throw new Error('Stoat API base must be an approved HTTPS Stoat/Revolt API endpoint.');
  }
  return `${url.origin}${url.pathname}`;
}



app.post('/api/stoat/wallet-link/submit', redisRateLimit, async (req, res) => {
  const parsed = stoatWalletLinkSignatureSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid wallet-link signature payload.' });
  try {
    const result = await submitRevoltWalletLinkSignature(pool, parsed.data.nonce, parsed.data.signature);
    if (!result.linked) return res.status(422).json({ linked: false, error: 'Challenge is invalid, expired, already used, or the wallet signature does not match.' });
    return res.status(200).json({
      linked: true,
      chainId: 84532,
      walletAddress: result.walletAddress,
      message: 'Wallet ownership verified and linked to the Stoat identity embedded in the issued challenge. No token transfer or role change was performed.',
    });
  } catch (error) {
    console.error('Stoat wallet-link submission failed', error);
    return res.status(503).json({ linked: false, error: 'Wallet-link verification is temporarily unavailable.' });
  }
});

app.get('/api/revolt/status', redisRateLimit, async (req, res) => {
  if (!requireRevoltAdmin(req, res)) return;
  const botToken = process.env.REVOLT_BOT_TOKEN;
  const channelId = process.env.REVOLT_ALERT_CHANNEL_ID;
  if (!botToken || !channelId) return res.status(503).json({ configured: false, message: 'Create the Revolt bot, invite it to your server, and configure its server-side token and alert channel ID.' });
  try {
    const response = await fetch(`${revoltApiBase()}/users/@me`, {
      headers: { 'X-Bot-Token': botToken, accept: 'application/json' },
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) return res.status(502).json({ configured: true, connected: false, providerStatus: response.status });
    const bot = await response.json() as { _id?: string; username?: string };
    return res.json({ configured: true, connected: true, botId: bot._id || null, botName: bot.username || null, channelConfigured: true, updatedAt: Date.now() });
  } catch (error) {
    return res.status(502).json({ configured: true, connected: false, error: error instanceof Error ? error.message : 'Revolt API unavailable.' });
  }
});

app.post('/api/revolt/notify', redisRateLimit, async (req, res) => {
  if (!requireRevoltAdmin(req, res)) return;
  const parsed = revoltNotifySchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid Revolt notification.' });
  const botToken = process.env.REVOLT_BOT_TOKEN;
  const channelId = process.env.REVOLT_ALERT_CHANNEL_ID;
  if (!botToken || !channelId) return res.status(503).json({ configured: false, error: 'Revolt bot token or alert channel is not configured.' });

  const inserted = await pool.query(
    `insert into revolt_notification_events (event_id, event_type, status)
     values ($1, $2, 'pending') on conflict (event_id) do nothing returning event_id`,
    [parsed.data.eventId, parsed.data.eventType],
  );
  if (!inserted.rowCount) {
    const existing = await pool.query('select status, provider_message_id from revolt_notification_events where event_id = $1', [parsed.data.eventId]);
    return res.status(existing.rows[0]?.status === 'sent' ? 200 : 409).json({
      duplicate: true,
      status: existing.rows[0]?.status || 'unknown',
      messageId: existing.rows[0]?.provider_message_id || null,
    });
  }

  try {
    const response = await fetch(`${revoltApiBase()}/channels/${encodeURIComponent(channelId)}/messages`, {
      method: 'POST',
      headers: {
        'X-Bot-Token': botToken,
        'Content-Type': 'application/json',
        'Idempotency-Key': parsed.data.eventId,
      },
      body: JSON.stringify({ content: parsed.data.message }),
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) throw new Error(`Revolt message request failed with status ${response.status}.`);
    const result = await response.json() as { _id?: string };
    await pool.query(
      `update revolt_notification_events set status = 'sent', provider_message_id = $2,
       error = null, updated_at = now() where event_id = $1`,
      [parsed.data.eventId, result._id || null],
    );
    return res.status(202).json({ eventId: parsed.data.eventId, status: 'sent', messageId: result._id || null });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Revolt notification failed.';
    await pool.query(
      `update revolt_notification_events set status = 'failed', error = $2, updated_at = now() where event_id = $1`,
      [parsed.data.eventId, message],
    );
    return res.status(502).json({ eventId: parsed.data.eventId, status: 'failed', error: message });
  }
});

app.get('/api/chain/indexer-status', async (_req, res) => {
  try {
    const state = await pool.query(
      'select last_scanned_block, last_scanned_hash, last_error, updated_at from chain_indexer_state where chain_id = $1 and token_address = $2',
      [chainId, tokenAddress.toLowerCase()],
    );
    return res.json({
      ...(chainIndexer?.status() || { enabled: false, reason: 'Indexer has not started.' }),
      cursor: state.rows[0] ? {
        blockNumber: String(state.rows[0].last_scanned_block),
        blockHash: state.rows[0].last_scanned_hash,
        lastError: state.rows[0].last_error,
        updatedAt: state.rows[0].updated_at,
      } : null,
      updatedAt: Date.now(),
    });
  } catch (error) {
    return res.status(503).json({ enabled: false, error: error instanceof Error ? error.message : 'Indexer status unavailable.' });
  }
});

app.get('/api/market/coins', async (_req, res) => {
  try {
    const data = await fetchProviderJson('https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&ids=bitcoin,ethereum,solana&price_change_percentage=24h&sparkline=true');
    return res.json({ provider: 'coingecko', updatedAt: Date.now(), data });
  } catch (error) {
    return res.status(502).json({ error: error instanceof Error ? error.message : 'Market provider unavailable.' });
  }
});

app.get('/api/market/it', async (_req, res) => {
  try {
    const body = await fetchProviderJson(`https://api.dexscreener.com/latest/dex/tokens/${tokenAddress}`) as { pairs?: Array<Record<string, any>> };
    const pair = (body.pairs || []).filter((item) => item.priceUsd).sort((a, b) => Number(b.liquidity?.usd || 0) - Number(a.liquidity?.usd || 0))[0];
    return res.json({ provider: 'dexscreener', updatedAt: Date.now(), data: pair || null });
  } catch (error) {
    return res.status(502).json({ error: error instanceof Error ? error.message : 'DEX provider unavailable.' });
  }
});

app.get('/api/status', async (_req, res) => {
  const [redisResult, databaseResult, rpcResult] = await Promise.allSettled([redis.ping(), pool.query('select 1'), publicClient.getBlockNumber()]);
  const services = { redis: redisResult.status === 'fulfilled', database: databaseResult.status === 'fulfilled', rpc: rpcResult.status === 'fulfilled', ai: Boolean(ai), automations: Boolean(ai && process.env.AUTOMATION_ADMIN_TOKEN), paypal: Boolean(process.env.PAYPAL_CLIENT_ID && process.env.PAYPAL_CLIENT_SECRET && process.env.PAYPAL_WEBHOOK_ID), treasury: Boolean(treasuryAddress), treasuryServerSigning: false };
  const ok = services.redis && services.database && services.rpc;
  return res.status(ok ? 200 : 503).json({ ok, chainId, updatedAt: Date.now(), services });
});

app.get('/api/treasury/status', async (req, res) => {
  const requestedAddress = typeof req.query.address === 'string' ? walletAddressSchema.safeParse(req.query.address) : null;
  if (requestedAddress && !requestedAddress.success) return res.status(400).json({ configured: false, error: 'Invalid Treasury wallet address.' });
  const address = requestedAddress?.success ? getAddress(requestedAddress.data) : treasuryAddress;
  if (!address) return res.status(503).json({ configured: false, custody: 'external-hardware-wallet', signingEnabled: false, error: 'Connect your hardware wallet or set the public IT_TREASURY_ADDRESS for read-only Treasury monitoring.' });
  try {
    const [tokenBalance, nativeBalance] = await Promise.all([
      publicClient.readContract({ address: tokenAddress, abi: balanceOfAbi, functionName: 'balanceOf', args: [address] }),
      publicClient.getBalance({ address }),
    ]);
    return res.json({ configured: true, custody: 'external-hardware-wallet', signingEnabled: false, address, chainId, tokenAddress, itBalance: formatUnits(tokenBalance, 18), nativeBalance: formatUnits(nativeBalance, 18), updatedAt: Date.now() });
  } catch (error) {
    return res.status(502).json({ configured: true, custody: 'external-hardware-wallet', signingEnabled: false, address, error: error instanceof Error ? error.message : 'Treasury status unavailable.' });
  }
});

app.get('/api/paypal/subscription/:subscriptionId', async (req, res) => {
  const sessionAddress = await requireWalletSession(req, res);
  if (!sessionAddress) return;
  const result = await pool.query('select subscription_id, plan_id, wallet_address, status, tx_hash, error, created_at, updated_at from paypal_subscriptions where subscription_id = $1', [req.params.subscriptionId]);
  if (!result.rowCount) return res.status(404).json({ error: 'Subscription not found.' });
  if (result.rows[0].wallet_address !== sessionAddress.toLowerCase()) return res.status(403).json({ error: 'Subscription does not belong to the authenticated wallet.' });
  return res.json(result.rows[0]);
});

app.post('/api/ai/agent', redisRateLimit, async (req, res) => {
  const parsed = agentSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid AI agent request.' });
  try {
    return res.json({ agent: parsed.data.agent, text: await runAgent(parsed.data.agent, parsed.data.context) });
  } catch (error) {
    console.error('AI agent request failed', error);
    return res.status(ai ? 502 : 503).json({ error: error instanceof Error ? error.message : 'AI agent temporarily unavailable.' });
  }
});

app.get('/api/ai/automations', async (req, res) => {
  if (!requireAutomationAdmin(req, res)) return;
  try {
    const result = await pool.query(`select automation_id, name, agent, cadence_seconds, enabled, next_run_at, last_run_at, created_at, updated_at from ai_automations order by created_at desc`);
    return res.json({ configured: Boolean(process.env.AUTOMATION_ADMIN_TOKEN), automations: result.rows });
  } catch (error) {
    return res.status(503).json({ error: error instanceof Error ? error.message : 'Automation store unavailable.' });
  }
});

app.post('/api/ai/automations', async (req, res) => {
  if (!requireAutomationAdmin(req, res)) return;
  const parsed = automationCreateSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid automation definition.', details: parsed.error.flatten() });
  const automationId = randomUUID();
  await pool.query('insert into ai_automations (automation_id, name, agent, cadence_seconds, context) values ($1, $2, $3, $4, $5)', [automationId, parsed.data.name, parsed.data.agent, parsed.data.cadenceSeconds, parsed.data.context]);
  return res.status(201).json({ automationId, status: 'created' });
});

app.patch('/api/ai/automations/:automationId', async (req, res) => {
  if (!requireAutomationAdmin(req, res)) return;
  const automationId = automationIdSchema.safeParse(req.params.automationId);
  const parsed = automationPatchSchema.safeParse(req.body);
  if (!automationId.success || !parsed.success) return res.status(400).json({ error: 'Invalid automation update.' });
  const result = await pool.query('update ai_automations set enabled = $2, updated_at = now() where automation_id = $1 returning automation_id, enabled', [automationId.data, parsed.data.enabled]);
  if (!result.rowCount) return res.status(404).json({ error: 'Automation not found.' });
  return res.json(result.rows[0]);
});

app.post('/api/ai/automations/:automationId/run', async (req, res) => {
  if (!requireAutomationAdmin(req, res)) return;
  const automationId = automationIdSchema.safeParse(req.params.automationId);
  if (!automationId.success) return res.status(400).json({ error: 'Invalid automation ID.' });
  const result = await pool.query('select automation_id, agent, context from ai_automations where automation_id = $1', [automationId.data]);
  if (!result.rowCount) return res.status(404).json({ error: 'Automation not found.' });
  return res.status(202).json(await runAutomation(result.rows[0]));
});

app.get('/api/ai/automations/:automationId/runs', async (req, res) => {
  if (!requireAutomationAdmin(req, res)) return;
  const automationId = automationIdSchema.safeParse(req.params.automationId);
  if (!automationId.success) return res.status(400).json({ error: 'Invalid automation ID.' });
  const result = await pool.query('select run_id, automation_id, status, agent, output_text, error, started_at, finished_at from ai_automation_runs where automation_id = $1 order by started_at desc limit 20', [automationId.data]);
  return res.json({ runs: result.rows });
});

app.post('/api/paypal/link', redisRateLimit, async (req, res) => {
  const sessionAddress = await requireWalletSession(req, res);
  if (!sessionAddress) return;
  const parsed = paypalLinkSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid PayPal subscription link.' });
  try {
    planBonus(parsed.data.planId);
    const wallet = getAddress(parsed.data.walletAddress).toLowerCase();
    if (wallet !== sessionAddress.toLowerCase()) return res.status(403).json({ error: 'Wallet does not match the authenticated session.' });
    await pool.query(`insert into paypal_subscriptions (subscription_id, plan_id, wallet_address) values ($1, $2, $3) on conflict (subscription_id) do update set plan_id = excluded.plan_id, wallet_address = excluded.wallet_address, updated_at = now()`, [parsed.data.subscriptionId, parsed.data.planId, wallet]);
    return res.status(202).json({ status: 'pending_webhook_verification', subscriptionId: parsed.data.subscriptionId });
  } catch (error) {
    return res.status(400).json({ error: error instanceof Error ? error.message : 'Unable to link PayPal subscription.' });
  }
});

app.post('/api/paypal/webhook', async (req, res) => {
  try {
    await verifyPaypalWebhook(req);
    const eventId = typeof req.body?.id === 'string' ? req.body.id : '';
    const eventType = typeof req.body?.event_type === 'string' ? req.body.event_type : '';
    const resource = req.body?.resource || {};
    const subscriptionId = resource.id || resource.billing_agreement_id || resource.billing_agreement || '';
    if (!eventId || !subscriptionId) return res.status(202).json({ received: true, ignored: true });
    const link = await pool.query('select subscription_id, plan_id, wallet_address, status from paypal_subscriptions where subscription_id = $1', [subscriptionId]);
    if (!link.rowCount) return res.status(202).json({ received: true, linked: false });
    // Do not mark successful payment events as processed until an owner-signed payout exists.
    if (['BILLING.SUBSCRIPTION.ACTIVATED', 'PAYMENT.SALE.COMPLETED'].includes(eventType)) {
      return res.status(503).json({ received: true, fulfillment: 'paused', reason: 'Treasury payouts require an explicit hardware-wallet signature.' });
    }
    const eventInsert = await pool.query('insert into paypal_webhook_events (event_id, subscription_id, event_type) values ($1, $2, $3) on conflict do nothing returning event_id', [eventId, subscriptionId, eventType]);
    if (!eventInsert.rowCount) return res.status(200).json({ received: true, duplicate: true });
    if (!['BILLING.SUBSCRIPTION.ACTIVATED', 'PAYMENT.SALE.COMPLETED'].includes(eventType)) return res.status(200).json({ received: true, ignored: true });
    return res.status(200).json({ received: true, fulfillment: 'not_applicable' });
  } catch (error) {
    console.error('PayPal webhook failed', error);
    return res.status(400).json({ error: 'PayPal webhook verification or fulfillment failed.' });
  }
});

app.post('/api/treasury/distribute', (_req, res) => {
  return res.status(423).json({
    error: 'Treasury server-side signing is disabled.',
    reason: 'Treasury transfers must be prepared for and signed by the connected owner-controlled hardware wallet.',
    status: 'hardware_wallet_signature_required',
  });
});

app.post('/api/permit/submit', redisRateLimit, async (req, res) => {
  const parsed = permitSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid permit payload.', details: parsed.error.flatten() });
  const input = parsed.data;
  res.setHeader('x-request-id', input.requestId);
  const owner = getAddress(input.owner);
  const now = BigInt(Math.floor(Date.now() / 1000));
  const deadline = BigInt(input.deadline);

  if (input.chainId !== chainId) return res.status(400).json({ error: 'Wrong chain.' });
  if (deadline <= now || deadline > now + 900n) return res.status(400).json({ error: 'Permit deadline must be between now and 15 minutes from now.' });

  const claim = await claimRequest(input);
  if (claim.kind === 'existing') return res.status(409).json({ error: 'Request or permit nonce already submitted.', request: claim.record });

  try {
    const currentNonce = await publicClient.readContract({ address: tokenAddress, abi: nonceAbi, functionName: 'nonces', args: [owner], authorizationList: undefined });
    if (currentNonce !== BigInt(input.nonce)) throw new Error('Permit nonce is stale or already used.');

    const domain = { name: process.env.IT_TOKEN_NAME || 'IT Coin', version: process.env.IT_TOKEN_VERSION || '1', chainId, verifyingContract: tokenAddress } as const;
    const valid = await verifyTypedData({ address: owner, domain, types: { Permit: [
      { name: 'owner', type: 'address' }, { name: 'spender', type: 'address' }, { name: 'value', type: 'uint256' }, { name: 'nonce', type: 'uint256' }, { name: 'deadline', type: 'uint256' },
    ] }, primaryType: 'Permit', message: { owner, spender: spenderAddress, value: BigInt(input.value), nonce: BigInt(input.nonce), deadline }, signature: signatureFromParts(input) });
    if (!valid) throw new Error('Invalid EIP-712 permit signature.');

    const args = [owner, spenderAddress, BigInt(input.value), deadline, input.v < 27 ? input.v + 27 : input.v, input.r as Hex, input.s as Hex] as const;
    const { request } = await publicClient.simulateContract({ address: tokenAddress, abi: permitAbi, functionName: 'permit', account: relayer, args });
    const hash = await walletClient.writeContract(request);
    await updateRequest(input.requestId, 'submitted', hash);
    void publicClient.waitForTransactionReceipt({ hash }).then((receipt) => updateRequest(input.requestId, receipt.status === 'success' ? 'confirmed' : 'failed', hash, receipt.status === 'success' ? undefined : 'Transaction reverted')).catch((error) => updateRequest(input.requestId, 'failed', hash, error instanceof Error ? error.message : 'Receipt polling failed'));
    return res.status(202).json({ requestId: input.requestId, status: 'submitted', hash });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Permit submission failed.';
    await updateRequest(input.requestId, 'failed', undefined, message);
    return res.status(422).json({ requestId: input.requestId, status: 'failed', error: message });
  }
});

app.get('/api/permit/:requestId', async (req: Request, res: Response) => {
  const result = await pool.query('select request_id, status, tx_hash, error, created_at, updated_at from relayer_requests where request_id = $1', [req.params.requestId]);
  if (!result.rowCount) return res.status(404).json({ error: 'Request not found.' });
  return res.json(result.rows[0]);
});

const port = Number(process.env.PORT || process.env.RELAYER_PORT || 8787);
ensureSchema().then(() => {
  chainIndexer = startChainIndexer();
  const stoatConfig = readStoatGatewayRuntimeConfig(process.env);
  if (stoatConfig) {
    stoatGateway = createStoatGatewayIntegration({
      gateway: stoatConfig.gateway,
      commands: {
        pool,
        chainClient: publicClient,
        configuredServerId: stoatConfig.gateway.serverId,
        walletLinkDomain: stoatConfig.walletLinkDomain,
        tokenAddress,
        minimumHolderBalanceBaseUnits: stoatConfig.minimumHolderBalanceBaseUnits,
      },
    });
    stoatGateway.start();
    console.log('Stoat gateway integration enabled.');
  }
  const server = app.listen(port, () => console.log(`IT Coin relayer listening on :${port}`));
  const automationInterval = setInterval(() => void processDueAutomations(), 60_000);
  void processDueAutomations();
  let shuttingDown = false;
  let cleanupPromise: Promise<PromiseSettledResult<unknown>[]> | null = null;
  const closeDependencies = () => {
    cleanupPromise ??= Promise.allSettled([redis.quit(), pool.end()]);
    return cleanupPromise;
  };
  const shutdown = (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`received ${signal}; shutting down relayer`);
    clearInterval(automationInterval);
    chainIndexer?.stop();
    stoatGateway?.stop();

    // Keep a hard deadline so an idle keep-alive or stuck dependency cannot
    // prevent the container from terminating during a deploy or restart.
    const forceShutdown = setTimeout(() => {
      console.error('graceful shutdown deadline exceeded; closing active connections');
      server.closeAllConnections();
      void closeDependencies().finally(() => process.exit(1));
    }, 10_000);
    forceShutdown.unref();

    server.close(() => {
      void closeDependencies().then((results) => {
        clearTimeout(forceShutdown);
        const failed = results.some((result) => result.status === 'rejected');
        if (failed) console.error('one or more relayer dependencies failed to close cleanly');
        process.exitCode = failed ? 1 : 0;
      });
    });
    server.closeIdleConnections();
  };
  process.once('SIGTERM', () => shutdown('SIGTERM'));
  process.once('SIGINT', () => shutdown('SIGINT'));
}).catch((error) => { console.error('relayer startup failed', error); process.exit(1); });
