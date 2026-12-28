import { DEFAULT_IT_CHAIN } from './chains';

export type ItTokenState = {
  configured: boolean;
  address?: string;
  chainId?: string;
  walletBalance?: number;
  totalSupply?: number;
  decimals?: number;
  priceUsd?: number;
  change24h?: number;
  liquidityUsd?: number;
  pairUrl?: string;
  source?: string;
  updatedAt?: number;
  error?: string;
};

const TOKEN_ADDRESS = (import.meta.env.VITE_IT_TOKEN_ADDRESS as string | undefined)?.trim();
const RPC_URL = ((import.meta.env.VITE_IT_RPC_URL as string | undefined)?.trim() || DEFAULT_IT_CHAIN.rpcUrl);
const EXPECTED_CHAIN_ID = (import.meta.env.VITE_IT_CHAIN_ID as string | undefined)?.trim() || DEFAULT_IT_CHAIN.hexId;
const PUBLIC_API_URL = ((import.meta.env.VITE_API_URL as string | undefined) || (import.meta.env.VITE_RELAYER_URL as string | undefined) || '').replace(/\/$/, '');

const isAddress = (value: string | undefined): value is string => Boolean(value && /^0x[a-fA-F0-9]{40}$/.test(value));
const padAddress = (address: string) => address.slice(2).toLowerCase().padStart(64, '0');
const toNumber = (hex: string, decimals: number) => Number(BigInt(hex || '0x0')) / 10 ** decimals;

async function rpc(method: string, params: unknown[]) {
  if (!RPC_URL) throw new Error('VITE_IT_RPC_URL is not configured.');
  const response = await fetch(RPC_URL, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: Date.now(), method, params }) });
  if (!response.ok) throw new Error(`RPC request failed with ${response.status}.`);
  const body = await response.json();
  if (body.error) throw new Error(body.error.message || 'RPC request failed.');
  return body.result as string;
}

async function call(to: string, data: string) { return rpc('eth_call', [{ to, data }, 'latest']); }

export async function readItTokenState(walletAddress?: string): Promise<ItTokenState> {
  if (!isAddress(TOKEN_ADDRESS) || !RPC_URL) return { configured: false, address: TOKEN_ADDRESS };
  if (EXPECTED_CHAIN_ID.toLowerCase() !== DEFAULT_IT_CHAIN.hexId.toLowerCase()) return { configured: true, address: TOKEN_ADDRESS, chainId: EXPECTED_CHAIN_ID, error: 'This build is restricted to Base Sepolia testnet. Mainnet reads are disabled pending explicit owner approval.' };
  if (walletAddress && !isAddress(walletAddress)) return { configured: true, address: TOKEN_ADDRESS, chainId: EXPECTED_CHAIN_ID, error: 'Wallet address is invalid.' };
  try {
    const chainId = await rpc('eth_chainId', []);
    if (chainId.toLowerCase() !== EXPECTED_CHAIN_ID.toLowerCase()) return { configured: true, address: TOKEN_ADDRESS, chainId, error: `Wrong network. Expected ${EXPECTED_CHAIN_ID}.` };
    const decimalsHex = await call(TOKEN_ADDRESS, '0x313ce567');
    const decimals = Number(BigInt(decimalsHex));
    const supplyHex = await call(TOKEN_ADDRESS, '0x18160ddd');
    const balanceHex = walletAddress ? await call(TOKEN_ADDRESS, `0x70a08231${padAddress(walletAddress)}`) : undefined;
    return { configured: true, address: TOKEN_ADDRESS, chainId, decimals, totalSupply: toNumber(supplyHex, decimals), walletBalance: balanceHex ? toNumber(balanceHex, decimals) : undefined, updatedAt: Date.now() };
  } catch (error) {
    return { configured: true, address: TOKEN_ADDRESS, chainId: EXPECTED_CHAIN_ID, error: error instanceof Error ? error.message : 'Unable to read the token contract.' };
  }
}

export async function readItMarket(): Promise<Pick<ItTokenState, 'priceUsd' | 'change24h' | 'liquidityUsd' | 'pairUrl' | 'source'>> {
  if (!isAddress(TOKEN_ADDRESS)) return {};
  if (EXPECTED_CHAIN_ID.toLowerCase() !== DEFAULT_IT_CHAIN.hexId.toLowerCase()) return { source: 'IT-Coin market feed disabled outside Base Sepolia testnet.' };
  const response = await fetch(PUBLIC_API_URL ? `${PUBLIC_API_URL}/api/market/it` : `https://api.dexscreener.com/latest/dex/tokens/${TOKEN_ADDRESS}`);
  if (!response.ok) throw new Error('DEX market feed unavailable.');
  const payload = await response.json();
  const body = payload.data ? { pairs: payload.data ? [payload.data] : [] } : payload;
  const pair = (body.pairs || []).filter((item: any) => item.priceUsd).sort((a: any, b: any) => Number(b.liquidity?.usd || 0) - Number(a.liquidity?.usd || 0))[0];
  if (!pair) return { source: 'DEX Screener · no liquid pair found' };
  return { priceUsd: Number(pair.priceUsd), change24h: Number(pair.priceChange?.h24 || 0), liquidityUsd: Number(pair.liquidity?.usd || 0), pairUrl: pair.url, source: `DEX Screener · ${pair.dexId}` };
}
