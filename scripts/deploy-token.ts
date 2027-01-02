import fs from "node:fs";
import path from "node:path";
import { ethers, network } from "hardhat";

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

async function main() {
  const name = (process.env.TOKEN_NAME ?? "It Coin").trim();
  const symbol = (process.env.TOKEN_SYMBOL ?? "IT").trim();
  const rawCap = process.env.TOKEN_CAP;
  const rawAdmin = process.env.TOKEN_ADMIN_ADDRESS;

  if (!rawCap) throw new Error("Missing TOKEN_CAP in environment");
  const cap = BigInt(rawCap);
  if (cap <= 0n) throw new Error("TOKEN_CAP must be greater than 0");

  if (!rawAdmin || !ethers.isAddress(rawAdmin)) {
    throw new Error("Missing or invalid TOKEN_ADMIN_ADDRESS");
  }
  const admin = ethers.getAddress(rawAdmin);

  const [deployer] = await ethers.getSigners();
  const Factory = await ethers.getContractFactory("ItCoin");
  const token = await Factory.deploy(name, symbol, cap, admin);

  const deployTx = token.deploymentTransaction();
  await token.waitForDeployment();

  const address = await token.getAddress();
  const net = await ethers.provider.getNetwork();
  const chainId = Number(net.chainId);

  const receipt: DeploymentReceipt = {
    contract: "ItCoin",
    network: network.name,
    chainId,
    address,
    txHash: deployTx?.hash ?? null,
    deployer: deployer.address,
    constructorArgs: { name, symbol, cap: cap.toString(), admin },
    deployedAt: new Date().toISOString(),
  };

  const outDir = path.resolve("deploy");
  fs.mkdirSync(outDir, { recursive: true });
  const outPath = path.join(outDir, `deployments.${chainId}.json`);
  fs.writeFileSync(outPath, JSON.stringify(receipt, null, 2) + "\n");

  console.log(`Deployed ItCoin to ${address} on chain ${chainId}`);
  console.log(`Receipt saved: ${outPath}`);
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
