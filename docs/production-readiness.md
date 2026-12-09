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

## Vercel frontend deployment

`vercel.json` configures Vercel to run `npm ci`, build the Vite app, serve `dist`, rewrite `/advertise` to the SPA shell, and keep the service worker from being served stale. Import `Chrisjames378/It-coin` into Vercel with the repository root as the project root and `main` as the production branch. Vercel will create a deployment for pushes after the project is linked; adding this file alone does not create or link a Vercel project.

Set these public build variables in the Vercel project settings. Use the deployed relayer URL, not localhost:

```env
VITE_API_URL=https://api.example.com
VITE_RELAYER_URL=https://api.example.com
VITE_AI_API_URL=https://api.example.com
VITE_PAYPAL_API_URL=https://api.example.com
VITE_IT_CHAIN_ID=0xaa36a7
VITE_IT_RPC_URL=https://sepolia.example-rpc
VITE_IT_TOKEN_ADDRESS=0xVerifiedTestnetToken
VITE_IT_PERMIT_SPENDER=0xVerifiedPermitSpender
VITE_TREASURY_WALLET=0xTreasurySafeOrHardwareWallet
VITE_PAYPAL_CLIENT_ID=client-id-for-the-selected-paypal-environment
VITE_PAYPAL_PLAN_SEEKER=P-test-seeker
VITE_PAYPAL_PLAN_MASTER=P-test-master
VITE_PAYPAL_PLAN_SYNDICATE=P-test-syndicate
```

Only `VITE_*` values intended for the browser belong in Vercel. Never add `RELAYER_PRIVATE_KEY`, `TREASURY_PRIVATE_KEY`, `DATABASE_URL`, `REDIS_URL`, PayPal client secrets, provider API keys, or session secrets to the web project. Keep the relayer on its container or server deployment, set its `RELAYER_ALLOWED_ORIGINS` to the exact Vercel origin, and configure PayPal’s webhook URL against the relayer origin.

After the first Vercel deployment, verify `/`, `/advertise`, `/manifest.webmanifest`, `/service-worker.js`, and the browser network calls to `/api/status` and market endpoints. Verify that the Vercel deployment does not serve the SPA shell for the relayer’s `/api` routes; those routes must resolve at the separately hosted API origin.
