import 'dotenv/config';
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
  getAddress,
  type Address,
  type Hex,
} from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { pool, ensureSchema } from './db.js';

const required = (name: string) => {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is required`);
  return value;
};

const chainId = Number(required('IT_CHAIN_ID'));
const tokenAddress = getAddress(required('IT_TOKEN_ADDRESS'));
const spenderAddress = getAddress(required('IT_PERMIT_SPENDER'));
const relayerKey = required('RELAYER_PRIVATE_KEY') as Hex;
const relayer = privateKeyToAccount(relayerKey);
const chain = defineChain({ id: chainId, name: process.env.IT_CHAIN_NAME || `IT Coin Chain ${chainId}`, nativeCurrency: { name: process.env.IT_NATIVE_NAME || 'Native', symbol: process.env.IT_NATIVE_SYMBOL || 'NATIVE', decimals: 18 }, rpcUrls: { default: { http: [required('IT_RPC_URL')] } }, blockExplorers: { default: { name: 'Explorer', url: process.env.IT_EXPLORER_URL || '' } } });
const publicClient = createPublicClient({ chain, transport: http(required('IT_RPC_URL')) });
const walletClient = createWalletClient({ account: relayer, chain, transport: http(required('IT_RPC_URL')) });
const redis = new Redis(required('REDIS_URL'), { maxRetriesPerRequest: 2 });
const ai = process.env.GEMINI_API_KEY ? new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY }) : null;
const app = express();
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

type PermitInput = z.infer<typeof permitSchema>;

const permitAbi = [{ type: 'function', name: 'permit', stateMutability: 'nonpayable', inputs: [
  { name: 'owner', type: 'address' }, { name: 'spender', type: 'address' }, { name: 'value', type: 'uint256' },
  { name: 'deadline', type: 'uint256' }, { name: 'v', type: 'uint8' }, { name: 'r', type: 'bytes32' }, { name: 's', type: 'bytes32' },
], outputs: [] }] as const;
const nonceAbi = [{ type: 'function', name: 'nonces', stateMutability: 'view', inputs: [{ name: 'owner', type: 'address' }], outputs: [{ type: 'uint256' }] }] as const;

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

app.get('/health', async (_req, res) => {
  try { await redis.ping(); await pool.query('select 1'); res.json({ ok: true, chainId, relayer: relayer.address }); }
  catch { res.status(503).json({ ok: false }); }
});

app.get('/ready', async (_req, res) => {
  try {
    await redis.ping();
    await pool.query('select 1');
    const blockNumber = await publicClient.getBlockNumber();
    return res.json({ ok: true, chainId, relayer: relayer.address, blockNumber: blockNumber.toString() });
  } catch (error) {
    return res.status(503).json({ ok: false, error: error instanceof Error ? error.message : 'Dependencies unavailable.' });
  }
});

app.post('/api/ai/agent', redisRateLimit, async (req, res) => {
  const parsed = agentSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid AI agent request.' });
  if (!ai) return res.status(503).json({ error: 'AI agents are not configured on this deployment.' });
  const instructions = {
    market: 'Act as a neutral crypto market analyst. Summarize observed market data, uncertainty, liquidity concerns, and scenarios. Never give a buy, sell, or price guarantee.',
    risk: 'Act as a Web3 security and transaction-risk sentinel. Identify contract, network, allowance, slippage, liquidity, phishing, and operational risks. Give a short checklist of mitigations. Never approve a transaction.',
    launch: 'Act as a crypto product launch and support advisor. Explain configuration, compliance, documentation, monitoring, and user-support next steps. Do not provide legal or financial advice.',
  } as const;
  try {
    const response = await ai.models.generateContent({
      model: process.env.GEMINI_MODEL || 'gemini-2.5-flash',
      contents: `${instructions[parsed.data.agent]}\n\nUser-visible context:\n${parsed.data.context}\n\nKeep the answer under 180 words. Use plain text with short paragraphs. State when data is missing.`,
      config: { temperature: 0.2, maxOutputTokens: 400 },
    });
    return res.json({ agent: parsed.data.agent, text: response.text || 'The agent returned no analysis.' });
  } catch (error) {
    console.error('AI agent request failed', error);
    return res.status(502).json({ error: 'AI agent temporarily unavailable.' });
  }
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
    const currentNonce = await publicClient.readContract({ address: tokenAddress, abi: nonceAbi, functionName: 'nonces', args: [owner] });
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

const port = Number(process.env.RELAYER_PORT || 8787);
ensureSchema().then(() => {
  const server = app.listen(port, () => console.log(`IT Coin relayer listening on :${port}`));
  const shutdown = async (signal: string) => {
    console.log(`received ${signal}; shutting down relayer`);
    server.close(async () => { await redis.quit(); await pool.end(); process.exit(0); });
  };
  process.once('SIGTERM', () => void shutdown('SIGTERM'));
  process.once('SIGINT', () => void shutdown('SIGINT'));
}).catch((error) => { console.error('relayer startup failed', error); process.exit(1); });
