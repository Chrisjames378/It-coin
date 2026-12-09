# IT Coin permit, AI, PayPal, and treasury service

This service accepts browser-signed ERC-2612 permits, provides constrained AI agents, links PayPal subscriptions to a connected wallet, verifies PayPal webhooks, and transfers IT Coin from a server-controlled treasury wallet after verified payment events. It includes Redis-backed rate limiting, PostgreSQL idempotency records, EIP-712 verification, on-chain nonce checks, simulation, receipt tracking, CORS protection, readiness checks, request correlation headers, and graceful shutdown.

## Required environment

```env
DATABASE_URL=postgres://user:password@host:5432/itcoin
DATABASE_SSL=true
REDIS_URL=redis://:password@host:6379
RELAYER_PORT=8787
RELAYER_RATE_LIMIT=10
RELAYER_ALLOWED_ORIGINS=https://app.example.com
APP_ORIGIN=https://app.example.com
APP_DOMAIN=app.example.com
AUTH_SESSION_SECRET=separate-long-random-session-secret
GEMINI_API_KEY=server-only-key
GEMINI_MODEL=gemini-2.5-flash
IT_RPC_URL=https://mainnet-rpc.example
IT_CHAIN_ID=1
IT_CHAIN_NAME=Ethereum Mainnet
IT_NATIVE_NAME=Ether
IT_NATIVE_SYMBOL=ETH
IT_EXPLORER_URL=https://etherscan.io
IT_TOKEN_ADDRESS=0xVerifiedITCoin
IT_TOKEN_NAME=IT Coin
IT_TOKEN_VERSION=1
IT_PERMIT_SPENDER=0xTrustedSettlementOrSwapContract
DEX_QUOTE_API_URL=https://api.0x.org/swap/allowance-holder/quote
DEX_QUOTE_API_KEY=server-side-dex-provider-key
RELAYER_PRIVATE_KEY=0x...
TREASURY_PRIVATE_KEY=0x...
TREASURY_ADMIN_TOKEN=long-random-secret
AUTOMATION_ADMIN_TOKEN=separate-long-random-secret
PAYPAL_CLIENT_ID=server-side-client-id
PAYPAL_CLIENT_SECRET=server-side-client-secret
PAYPAL_WEBHOOK_ID=verified-webhook-id
PAYPAL_API_BASE=https://api-m.paypal.com
PAYPAL_PLAN_SEEKER=P-live-seeker
PAYPAL_PLAN_MASTER=P-live-master
PAYPAL_PLAN_SYNDICATE=P-live-syndicate
PAYPAL_BONUS_SEEKER=500
PAYPAL_BONUS_MASTER=2500
PAYPAL_BONUS_SYNDICATE=10000
```

Never put `RELAYER_PRIVATE_KEY`, `TREASURY_PRIVATE_KEY`, `TREASURY_ADMIN_TOKEN`, `AUTH_SESSION_SECRET`, `DEX_QUOTE_API_KEY`, or PayPal secrets in `VITE_*` variables or commit them. Use a KMS/HSM, multisig or hardware-backed signer, secret rotation, and a treasury wallet with a deliberately limited hot-wallet balance. The treasury signer must hold IT Coin and native gas currency. Set the PayPal webhook URL to `https://your-service.example.com/api/paypal/webhook` and subscribe to `BILLING.SUBSCRIPTION.ACTIVATED` and `PAYMENT.SALE.COMPLETED`.

## PayPal-to-wallet flow

The browser loads PayPal subscription buttons and, after approval, sends the PayPal subscription ID, selected plan ID, and connected wallet address to `POST /api/paypal/link`. This only creates a pending entitlement. PayPal then calls the verified webhook. The server verifies the PayPal signature with PayPal’s API, checks the subscription link, records the webhook event idempotently, and submits an ERC-20 transfer from `TREASURY_PRIVATE_KEY` to the linked wallet. The browser never credits IT Coin locally. A successful transfer returns a transaction hash through the webhook record and can be reconciled from PostgreSQL and the block explorer.

The protected `POST /api/treasury/distribute` endpoint supports deliberate manual treasury distributions. It requires `Authorization: Bearer $TREASURY_ADMIN_TOKEN` and accepts `{ "recipient": "0x...", "amountBaseUnits": "1000000000000000000" }`. Keep this endpoint behind network controls and approval workflows; do not expose the admin token in the frontend.

## Wallet authentication and DEX quotes

Wallet authentication uses a one-time server-issued challenge. Call `GET /api/auth/nonce?address=0x...`, have the wallet sign the returned message, then send it to `POST /api/auth/verify`. The server verifies the signature, consumes the nonce, and returns a seven-day HMAC-signed bearer session. No private key is accepted by the server. `GET /api/auth/me` validates the session against the database.

`GET /api/dex/quote` forwards validated quote parameters to the configured `DEX_QUOTE_API_URL`. It returns quote data only. It never submits a swap or holds user funds. The frontend must show the provider quote, minimum output, gas estimate, recipient, deadline, and slippage before a wallet signs. Configure an audited router and provider before enabling live execution.

## Run and monitor

```bash
npm run relayer:dev
curl http://localhost:8787/health
curl http://localhost:8787/ready
```

`/health` verifies Redis and PostgreSQL. `/ready` also verifies the RPC by reading the latest block and is suitable for a container readiness probe. `/metrics` exposes low-cardinality request counts, 5xx counts, and average latency for a Prometheus-compatible scraper. The process closes its HTTP server, Redis connection, and PostgreSQL pool on SIGTERM/SIGINT.

`POST /api/ai/agent` provides the market, risk, and launch assistants when `GEMINI_API_KEY` is configured. They receive only public market and wallet-state context and cannot sign transactions or access keys. `POST /api/permit/submit` remains approval-only; a fully gasless swap requires the separately documented audited settlement contract.

## Automated agent worker

The relayer checks due automation rows every minute. It uses a PostgreSQL advisory lock so only one instance processes a schedule, collects fresh public market and service context, runs the selected agent, and stores the result in `ai_automation_runs`. Supported cadences are 15 minutes, 1 hour, 6 hours, and 24 hours.

Set `AUTOMATION_ADMIN_TOKEN` to enable management. Protect `POST /api/ai/automations`, `PATCH /api/ai/automations/:automationId`, and `POST /api/ai/automations/:automationId/run` with `Authorization: Bearer <AUTOMATION_ADMIN_TOKEN>`. The scheduler is analysis-only. It cannot sign permits, move treasury funds, change allowances, or execute swaps.

## Unified API surface

The same service exposes `GET /api/config/public` for non-secret chain and feature configuration, `GET /api/status` for RPC/Redis/PostgreSQL and optional-service readiness, `GET /api/market/coins`, and `GET /api/market/it`. PayPal uses `POST /api/paypal/link`, `POST /api/paypal/webhook`, and `GET /api/paypal/subscription/:subscriptionId`; the frontend polls the status route until the treasury transaction is fulfilled. Treasury operators use `GET /api/treasury/status` and the protected `POST /api/treasury/distribute`. Permit, AI, and automation routes are documented in `server/openapi.yaml`. The frontend can point `VITE_API_URL`, `VITE_RELAYER_URL`, `VITE_AI_API_URL`, and `VITE_PAYPAL_API_URL` at this service.

## Deployment

`Dockerfile` provides `web` and `relayer` targets and uses the tracked npm lockfile with `npm ci`. `docker-compose.yml` runs the web container, relayer, PostgreSQL, and Redis with persistent volumes. Set a real `.env` file before running `docker compose up -d`. The GitHub Actions workflow validates the web and mobile packages, builds both container targets, and publishes tagged images to GitHub Container Registry on `main`; it does not deploy them to a cloud account without a provider-specific deployment job and credentials. `vercel.json` can deploy the Vite web/PWA frontend to Vercel, but the relayer, PostgreSQL, Redis, webhooks, and treasury worker remain separately hosted. Set the relayer CORS origin to the exact Vercel production URL. The Expo client lives in `mobile/`; see `mobile/README.md` for native build configuration.
