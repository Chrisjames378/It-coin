import rawReceipt from "../../../deploy/deployments.8453.json";

export const EXPECTED_MOBILE_CHAIN_ID = 8453;
const ZERO_ADDRESS = "0x0000000000000000000000000000000000000000";

export interface GuardedMobileDeployment {
  ok: boolean;
  reason?: string;
  chainId: number;
  address: `0x${string}` | null;
  symbol: string;
}

export function getMobileTokenDeployment(activeWalletChainId?: number): GuardedMobileDeployment {
  if (rawReceipt.chainId !== EXPECTED_MOBILE_CHAIN_ID) {
    return {
      ok: false,
      reason: `ChainId mismatch: ${rawReceipt.chainId}`,
      chainId: rawReceipt.chainId,
      address: null,
      symbol: rawReceipt.constructorArgs.symbol,
    };
  }
  if (!rawReceipt.address || rawReceipt.address.toLowerCase() === ZERO_ADDRESS) {
    return {
      ok: false,
      reason: "Token contract is not deployed yet (zero address)",
      chainId: rawReceipt.chainId,
      address: null,
      symbol: rawReceipt.constructorArgs.symbol,
    };
  }
  if (activeWalletChainId !== undefined && activeWalletChainId !== EXPECTED_MOBILE_CHAIN_ID) {
    return {
      ok: false,
      reason: `Switch wallet to Base Mainnet (8453); currently on ${activeWalletChainId}`,
      chainId: rawReceipt.chainId,
      address: rawReceipt.address as `0x${string}`,
      symbol: rawReceipt.constructorArgs.symbol,
    };
  }
  return {
    ok: true,
    chainId: rawReceipt.chainId,
    address: rawReceipt.address as `0x${string}`,
    symbol: rawReceipt.constructorArgs.symbol,
  };
}
