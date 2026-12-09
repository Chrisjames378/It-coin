# IT Coin deployment

`ITCoin.sol` is a fixed-supply ERC-20 with OpenZeppelin `ERC20Permit` support for ERC-2612 gasless approvals. The deployer receives the complete supply. There is no mint, blacklist, tax, or owner backdoor, so supply and distribution cannot be changed after deployment.

## Testnet first

Use Sepolia while testing. Compile with Solidity `0.8.20`, deploy with a whole-token supply such as `10000000`, verify the contract on the explorer, and test transfers and permits from two wallets. Do not use the mainnet deployer key in a browser or commit it to the repository.

With Foundry:

```bash
forge create contracts/ITCoin.sol:ITCoin \
  --rpc-url "$SEPOLIA_RPC_URL" \
  --private-key "$DEPLOYER_PRIVATE_KEY" \
  --constructor-args 10000000 \
  --verify \
  --etherscan-api-key "$ETHERSCAN_API_KEY"
```

After deployment, create a liquid pair on the chosen DEX and seed it with tokens and the quote asset. Price data will appear in the app through DexScreener after the pair is indexed.

## ERC-2612 domain

The permit signature uses the EIP-712 domain `{ name: "IT Coin", version: "1", chainId, verifyingContract: deployedAddress }`. The token name and version must match the deployed contract and relayer configuration exactly. Redeploying the contract or changing chain changes the verifying contract or domain and invalidates old signatures. The frontend uses `VITE_IT_TOKEN_NAME`, `VITE_IT_TOKEN_VERSION`, `VITE_IT_PERMIT_SPENDER`, and `VITE_RELAYER_URL`; the server uses the matching `IT_TOKEN_NAME`, `IT_TOKEN_VERSION`, `IT_PERMIT_SPENDER`, `IT_CHAIN_ID`, `IT_TOKEN_ADDRESS`, and `IT_RPC_URL` values.

A permit only creates an allowance for the configured spender. It does not buy tokens or perform a swap. Use an audited settlement or swap contract as the spender if you need atomic permit-plus-swap behavior, and never use an arbitrary address.

This repository includes `ITCoinPermitSwapSettlement.sol` as a deliberately narrow V2-style reference implementation. It calls `permit()`, pulls IT, approves the configured router, and calls `swapExactTokensForTokens` in one transaction with a caller-supplied minimum output and deadline. A revert rolls the complete operation back. It is not audited and must not be deployed or funded with real assets until it has been reviewed, tested against the exact router, and configured with the intended token path and recipient policy.

Before enabling it in the frontend, deploy it with the IT token address and the exact trusted router address, verify both contracts, set `VITE_IT_PERMIT_SPENDER` and server `IT_PERMIT_SPENDER` to the settlement address, and use router quotes to calculate `amountOutMin`. Never use the current indicative UI calculator as a substitute for router calldata or an audit.

## App configuration

Copy the deployed address and network RPC details into the deployment environment:

```bash
VITE_IT_TOKEN_ADDRESS=0xYourVerifiedContract
VITE_IT_RPC_URL=https://sepolia.infura.io/v3/your-key
VITE_IT_CHAIN_ID=0xaa36a7
VITE_IT_TOKEN_NAME="IT Coin"
VITE_IT_TOKEN_VERSION="1"
VITE_RELAYER_URL=https://relayer.example.com
VITE_IT_PERMIT_SPENDER=0xAuditedSettlementContract
```

The app reads `totalSupply`, `decimals`, and the connected wallet balance directly from the contract. It polls the most liquid DexScreener pair for price, 24-hour change, liquidity, and the market link. Configure the relayer with `RELAYER_ALLOWED_ORIGINS` containing the exact deployed frontend origin.

Mainnet launch also needs an audited contract review, a treasury/distribution plan, public terms and risk disclosures, a verified DEX pair, and monitoring for RPC, price-feed, relayer, and wallet failures.
