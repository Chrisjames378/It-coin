# Production readiness runbook

This project now contains the web client, Expo client, relayer, AI automation worker, wallet authentication, quote adapter, PayPal fulfillment, treasury controls, PWA shell, Docker targets, and CI image publication. A production launch still requires the external controls below.

## Release gates

1. Deploy `ITCoin.sol` to Sepolia first. Verify the source and constructor supply on the explorer. Test transfers, balances, ERC-2612 permits, expired permits, wrong-chain signatures, nonce replay, and a second wallet.
2. Review `ITCoinPermitSwapSettlement.sol` against the exact router and token path. It is an unaudited reference. Do not fund or configure it as the permit spender until an independent review is complete.
3. Create a testnet pair and configure the quote provider. Confirm quote freshness, minimum output, price impact, gas estimate, recipient, deadline, and revert handling. The relayer only proxies quotes; wallet execution must remain user-signed.
4. Configure PayPal sandbox plans and webhook verification. Test duplicate webhook delivery, missing wallet links, failed treasury transfers, and reconciliation by transaction hash.
5. Set secrets in the deployment platform, not GitHub source: RPC URL, relayer key, treasury signer, database, Redis, Gemini, PayPal, DEX provider, `AUTH_SESSION_SECRET`, and automation admin token.
6. Deploy the web and relayer images from GHCR. Run `/health`, `/ready`, `/metrics`, `/api/status`, and one authenticated wallet session check from the deployed origin.
7. Run mobile builds with a real WalletConnect Project ID on physical iOS and Android devices. Test wallet pairing, chain switching, nonce signing, session expiry, and deep-link return.
8. Publish terms, privacy, token-risk disclosures, subscription terms, regional restrictions, refund rules, and support contact details after legal review.

## Monitoring alerts

Alert on readiness failures, RPC latency, 5xx rates, failed permit receipts, failed PayPal fulfillment, DEX quote errors, low treasury native balance, low treasury IT balance, expired automation runs, and repeated authentication failures. Scrape `/metrics` from a private monitoring network and keep wallet addresses, signatures, private keys, and provider secrets out of logs.

## Deployment commands

```bash
# Build and run the local production-like stack
cp .env.example .env
# Replace every placeholder with a real secret or verified address.
docker compose up -d --build
curl http://localhost:3000/health
curl http://localhost:3000/ready
curl http://localhost:3000/metrics
```

The GitHub Actions workflow validates web and mobile code and publishes `it-coin-web` and `it-coin-relayer` images to GitHub Container Registry on `main`. A cloud deployment target still needs its own provider credentials, environment variables, database migrations, domain, TLS, and rollback policy.
