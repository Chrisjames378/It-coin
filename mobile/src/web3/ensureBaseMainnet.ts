export const BASE_MAINNET_CHAIN_ID = 8453;
export const BASE_MAINNET_HEX_CHAIN_ID = "0x2105";

export interface Eip1193Provider {
  request: (args: { method: string; params?: unknown[] | Record<string, unknown> }) => Promise<unknown>;
}

const BASE_MAINNET_PARAMS = {
  chainId: BASE_MAINNET_HEX_CHAIN_ID,
  chainName: "Base",
  nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
  rpcUrls: ["https://mainnet.base.org"],
  blockExplorerUrls: ["https://basescan.org"],
};

function getRpcErrorCode(err: unknown): number | undefined {
  if (!err || typeof err !== "object") return undefined;
  const e = err as { code?: unknown; data?: { originalError?: { code?: unknown } } };
  if (typeof e.code === "number") return e.code;
  if (typeof e.data?.originalError?.code === "number") return e.data.originalError.code;
  return undefined;
}

export async function ensureBaseMainnet(provider: Eip1193Provider): Promise<void> {
  const currentHex = (await provider.request({ method: "eth_chainId" })) as string;
  if (Number.parseInt(currentHex, 16) === BASE_MAINNET_CHAIN_ID) return;

  try {
    await provider.request({
      method: "wallet_switchEthereumChain",
      params: [{ chainId: BASE_MAINNET_HEX_CHAIN_ID }],
    });
  } catch (err) {
    if (getRpcErrorCode(err) === 4902) {
      await provider.request({
        method: "wallet_addEthereumChain",
        params: [BASE_MAINNET_PARAMS],
      });
      await provider.request({
        method: "wallet_switchEthereumChain",
        params: [{ chainId: BASE_MAINNET_HEX_CHAIN_ID }],
      });
    } else {
      throw err;
    }
  }

  const verifiedHex = (await provider.request({ method: "eth_chainId" })) as string;
  if (Number.parseInt(verifiedHex, 16) !== BASE_MAINNET_CHAIN_ID) {
    throw new Error("Wallet did not switch to Base Mainnet (chainId 8453).");
  }
}
