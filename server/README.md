# IT Coin permit relayer

This service accepts a browser-signed ERC-2612 permit and submits `permit()` using a server-side relayer account. It includes Redis-backed per-IP/per-owner rate limiting, PostgreSQL request tracking, a unique `(chain, token, owner, nonce)` constraint, EIP-712 signature verification, on-chain nonce checks, contract simulation, transaction receipt tracking, CORS origin protection, request correlation headers, readiness checks, and graceful shutdown handling.

## Required environment

```env
DATABASE_URL=postgres://user:password@host:5432/itcoin
DATABASE_SSL=true
REDIS_URL=redis://:password@host:6379
RELAYER_PORT=8787
RELAYER_RATE_LIMIT=10
RELAYER_ALLOWED_ORIGINS=https://app.example.com
APP_ORIGIN=https://app.example.com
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
RELAYER_PRIVATE_KEY=0x...
```

Never place `RELAYER_PRIVATE_KEY` in frontend variables or commit it. Use a KMS, HSM, or managed relayer for production. The relayer wallet must have enough native gas currency to submit permit transactions. Keep `RELAYER_ALLOWED_ORIGINS` limited to exact trusted frontend origins; do not use `*`.

## Run and monitor

```bash
npm run relayer:dev
curl http://localhost:8787/health
curl http://localhost:8787/ready
```

`/health` verifies Redis and PostgreSQL and returns the configured chain and relayer address. `/ready` also verifies the RPC by reading the latest block and is suitable for a load balancer or container readiness probe. The process closes its HTTP server, Redis connection, and PostgreSQL pool on SIGTERM/SIGINT.

The frontend sends a UUID `requestId` with the signed permit payload to `POST /api/permit/submit`. On retry, reuse the same UUID and read `GET /api/permit/:requestId`; do not create a new request ID for the same user action. Responses include `x-request-id` and `x-relayer-chain-id` headers for support and log correlation.

When `GEMINI_API_KEY` is configured, `POST /api/ai/agent` provides three constrained assistants: `market` for neutral market context, `risk` for transaction and allowance warnings, and `launch` for configuration and support checklists. Requests are limited to a small public context payload and share the Redis rate limit. The key remains server-side; agents cannot sign transactions, move funds, or access wallet keys. If the key is absent, the endpoint returns a clear 503 and the frontend stays usable.

This endpoint submits only `permit()`. A fully gasless swap should use an audited settlement contract that atomically calls `permit()` and the DEX swap, so a permit cannot succeed while the intended swap fails.
