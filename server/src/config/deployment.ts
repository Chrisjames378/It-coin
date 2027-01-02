import fs from "node:fs";
import path from "node:path";

export interface DeploymentReceipt {
  contract: string;
  network: string;
  chainId: number;
  address: string;
  txHash: string | null;
  deployer: string;
  constructorArgs: {
    name: string;
    symbol: string;
    cap: string;
    admin: string;
  };
  deployedAt: string;
}

const ZERO_ADDRESS = "0x0000000000000000000000000000000000000000";
const HEX_ADDRESS_RE = /^0x[a-fA-F0-9]{40}$/;

export function loadDeploymentReceipt(
  expectedChainId = 8453,
  repoRoot = path.resolve(process.cwd(), "..")
): DeploymentReceipt {
  const receiptPath = path.join(repoRoot, "deploy", `deployments.${expectedChainId}.json`);
  if (!fs.existsSync(receiptPath)) {
    throw new Error(`Missing deployment receipt at ${receiptPath}`);
  }

  const raw = JSON.parse(fs.readFileSync(receiptPath, "utf8")) as Partial<DeploymentReceipt>;
  if (typeof raw.chainId !== "number" || raw.chainId !== expectedChainId) {
    throw new Error(`Chain-ID mismatch: expected ${expectedChainId}, got ${String(raw.chainId)}`);
  }
  if (!raw.address || !HEX_ADDRESS_RE.test(raw.address) || raw.address.toLowerCase() === ZERO_ADDRESS) {
    throw new Error(`Invalid or zero contract address in ${receiptPath}`);
  }
  if (!raw.constructorArgs?.cap || BigInt(raw.constructorArgs.cap) <= 0n) {
    throw new Error(`Invalid token cap in ${receiptPath}`);
  }

  return raw as DeploymentReceipt;
}
