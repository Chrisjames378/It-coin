export const BASE_MAINNET_CHAIN_ID = 8453;
export const BASE_MAINNET_HEX_CHAIN_ID = '0x2105';
export const BASE_MAINNET_RPC = 'https://mainnet.base.org';
export const BASESCAN_URL = 'https://basescan.org';

export interface Eip1193Provider {
  request: (args: { method: string; params?: unknown[] | Record<string, unknown> }) => Promise<unknown>;
  isMetaMask?: boolean;
  isCoinbaseWallet?: boolean;
  isRainbow?: boolean;
  isTrust?: boolean;
}

export const BASE_MAINNET_PARAMS = {
  chainId: BASE_MAINNET_HEX_CHAIN_ID,
  chainName: 'Base',
  nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 },
  rpcUrls: [BASE_MAINNET_RPC],
  blockExplorerUrls: [BASESCAN_URL],
};

export const EIP1193_ERROR_MAP: Record<number, { title: string; message: string; action: string }> = {
  4001: {
    title: 'Request Rejected (4001)',
    message: 'You cancelled or rejected the request in your wallet.',
    action: 'Re-open your wallet prompt and approve the action when ready.',
  },
  4902: {
    title: 'Base Network Missing (4902)',
    message: 'Base Mainnet (chainId 8453 / 0x2105) is not added to this wallet yet.',
    action: 'Approve the automatic wallet_addEthereumChain prompt to add Base Mainnet.',
  },
  [-32002]: {
    title: 'Request Already Pending (-32002)',
    message: 'A wallet connection or switch prompt is already waiting for your approval.',
    action: 'Open your wallet extension or app and finish the pending request.',
  },
};

export function getInjectedProvider(): Eip1193Provider | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as { ethereum?: Eip1193Provider };
  return win.ethereum ?? null;
}

export function getRpcErrorCode(err: unknown): number | undefined {
  if (!err || typeof err !== 'object') return undefined;
  const e = err as { code?: unknown; data?: { originalError?: { code?: unknown } } };
  if (typeof e.code === 'number') return e.code;
  if (typeof e.data?.originalError?.code === 'number') return e.data.originalError.code;
  return undefined;
}

export function formatEip1193Error(err: unknown): { code: number | null; title: string; message: string; action: string } {
  const code = getRpcErrorCode(err);
  if (code !== undefined && EIP1193_ERROR_MAP[code]) {
    return { code, ...EIP1193_ERROR_MAP[code] };
  }
  const fallback = err instanceof Error ? err.message : 'Unexpected wallet RPC error.';
  return {
    code: code ?? null,
    title: code !== undefined ? `Wallet Error (${code})` : 'Wallet Error',
    message: fallback,
    action: 'Verify your wallet is unlocked and connected to Base Mainnet (8453).',
  };
}

export async function ensureBaseMainnet(provider: Eip1193Provider): Promise<{ switched: boolean; added: boolean }> {
  const currentHex = (await provider.request({ method: 'eth_chainId' })) as string;
  if (Number.parseInt(currentHex, 16) === BASE_MAINNET_CHAIN_ID) {
    return { switched: false, added: false };
  }

  let added = false;
  try {
    await provider.request({
      method: 'wallet_switchEthereumChain',
      params: [{ chainId: BASE_MAINNET_HEX_CHAIN_ID }],
    });
  } catch (err) {
    if (getRpcErrorCode(err) === 4902) {
      await provider.request({
        method: 'wallet_addEthereumChain',
        params: [BASE_MAINNET_PARAMS],
      });
      added = true;
      await provider.request({
        method: 'wallet_switchEthereumChain',
        params: [{ chainId: BASE_MAINNET_HEX_CHAIN_ID }],
      });
    } else {
      throw err;
    }
  }

  const verifiedHex = (await provider.request({ method: 'eth_chainId' })) as string;
  if (Number.parseInt(verifiedHex, 16) !== BASE_MAINNET_CHAIN_ID) {
    throw new Error('Wallet did not switch to Base Mainnet (chainId 8453).');
  }
  return { switched: true, added };
}

export async function readNativeBaseEthBalance(provider: Eip1193Provider, address: string): Promise<string> {
  const hexWei = (await provider.request({
    method: 'eth_getBalance',
    params: [address, 'latest'],
  })) as string;
  const wei = BigInt(hexWei);
  const whole = wei / 10n ** 18n;
  const frac = ((wei % 10n ** 18n) * 10000n) / 10n ** 18n;
  return `${whole}.${frac.toString().padStart(4, '0')}`;
}

export async function readErc20Balance(
  provider: Eip1193Provider,
  tokenAddress: string,
  walletAddress: string,
  decimals = 18
): Promise<string> {
  // ERC-20 balanceOf(address) selector: 0x70a08231
  const cleanAddr = walletAddress.toLowerCase().replace(/^0x/, '').padStart(64, '0');
  const data = `0x70a08231${cleanAddr}`;
  const hexBal = (await provider.request({
    method: 'eth_call',
    params: [{ to: tokenAddress, data }, 'latest'],
  })) as string;
  const raw = BigInt(hexBal === '0x' ? '0x0' : hexBal);
  const divisor = 10n ** BigInt(decimals);
  const whole = raw / divisor;
  const frac = ((raw % divisor) * 100n) / divisor;
  return `${whole}.${frac.toString().padStart(2, '0')}`;
}

export async function watchItCoinInWallet(
  provider: Eip1193Provider,
  tokenAddress: string,
  symbol = 'IT',
  decimals = 18
): Promise<boolean> {
  const ok = await provider.request({
    method: 'wallet_watchAsset',
    params: {
      type: 'ERC20',
      options: {
        address: tokenAddress,
        symbol,
        decimals,
      },
    },
  });
  return Boolean(ok);
}

export function getBaseScanAddressUrl(address: string): string {
  return `${BASESCAN_URL}/address/${encodeURIComponent(address)}`;
}

export function getBaseScanTokenUrl(tokenAddress: string): string {
  return `${BASESCAN_URL}/token/${encodeURIComponent(tokenAddress)}`;
}

export function getConfiguredAdminAddress(): string | null {
  const envVal = (import.meta.env.VITE_TOKEN_ADMIN_ADDRESS ?? '').trim();
  if (/^0x[a-fA-F0-9]{40}$/.test(envVal) && envVal.toLowerCase() !== '0x0000000000000000000000000000000000000000') {
    return envVal.toLowerCase();
  }
  return null;
}

export function shortenAddress(address: string): string {
  if (address.length < 10) return address;
  return `${address.slice(0, 6)}...${address.slice(-4)}`;
}
