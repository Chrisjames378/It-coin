import baseDeployment from "../../deploy/deployments.8453.json";

export interface TokenDeploymentConfig {
  contract: string;
  chainId: number;
  address: `0x${string}`;
  symbol: string;
  name: string;
  cap: bigint;
  admin: `0x${string}`;
}

const REGISTRY: Record<number, typeof baseDeployment> = {
  8453: baseDeployment,
};

export function getTokenDeployment(chainId: number): TokenDeploymentConfig | null {
  const entry = REGISTRY[chainId];
  if (!entry || !entry.address || entry.address === "0x0000000000000000000000000000000000000000") {
    return null;
  }

  return {
    contract: entry.contract,
    chainId: entry.chainId,
    address: entry.address as `0x${string}`,
    symbol: entry.constructorArgs.symbol,
    name: entry.constructorArgs.name,
    cap: BigInt(entry.constructorArgs.cap),
    admin: entry.constructorArgs.admin as `0x${string}`,
  };
}

export function getRawDeploymentReceipt(chainId = 8453) {
  return REGISTRY[chainId] ?? null;
}
