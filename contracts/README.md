# IT Coin deployment

`ITCoin.sol` is a minimal fixed-supply ERC-20 token. The deployer receives the complete supply and there is no mint, blacklist, tax, or owner backdoor. That makes the contract easier to review, but it also means supply and distribution cannot be changed after deployment.

## Testnet first

Use Sepolia while testing. Compile with Solidity `0.8.20`, deploy with a whole-token supply such as `10000000`, verify the contract on the explorer, and test transfers from two wallets. Do not use the mainnet deployer key in a browser or commit it to the repository.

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

## App configuration

Copy the deployed address and network RPC details into the deployment environment:

```bash
VITE_IT_TOKEN_ADDRESS=0xYourVerifiedContract
VITE_IT_RPC_URL=https://sepolia.infura.io/v3/your-key
VITE_IT_CHAIN_ID=0xaa36a7
```

The app then reads `totalSupply`, `decimals`, and the connected wallet balance directly from the contract. It polls the most liquid DexScreener pair for price, 24-hour change, liquidity, and the market link.

Mainnet launch also needs an audited contract review, a treasury/distribution plan, public terms and risk disclosures, a verified DEX pair, and monitoring for RPC, price-feed, and wallet failures.
