# IT-Coin service (Base Sepolia testnet)

The relayer service is restricted at startup to Base Sepolia (chain ID 84532). It provides wallet-authenticated APIs, constrained AI helpers, read-only Treasury monitoring, signed ERC-2612 permit submission, and a PostgreSQL-backed Transfer-event indexer.

**This is a testnet integration, not a live-money service.** Do not deploy this service against mainnet. No Base Sepolia token deployment is claimed by this document. Treasury payouts and PayPal-to-token fulfillment are disabled.

## Required environment

Use the repository root `.env.example` as the source of truth. Server-only values include:

- `DATABASE_URL`, `DATABASE_SSL`, and `REDIS_URL`
- `IT_CHAIN_ID=84532`, `IT_RPC_URL`, and a verified testnet `IT_TOKEN_ADDRESS`
- `IT_PERMIT_SPENDER` and `RELAYER_PRIVATE_KEY` for the constrained ERC-2612 permit relayer only
- `AUTH_SESSION_SECRET` and `RELAYER_ALLOWED_ORIGINS`
- Optional `GEMINI_API_KEY` and `AUTOMATION_ADMIN_TOKEN`
- Optional public `IT_TREASURY_ADDRESS` for read-only monitoring

The relayer key is not the Treasury key. Use a dedicated, low-balance testnet relayer account and never reuse a personal hardware-wallet key. Never commit keys, seed phrases, or API secrets. Never configure a Treasury private key. Treasury status is read-only and the legacy distribution endpoint returns HTTP 423.

## Base Sepolia chain indexer

The indexer starts after PostgreSQL schema initialization. It:

- Polls the configured token's ERC-20 `Transfer` logs in bounded chunks.
- Indexes only through a confirmation depth (12 blocks by default).
- Stores events idempotently using chain ID, token address, transaction hash, and log index.
- Persists a block cursor and block hash, serializes multiple instances with a PostgreSQL advisory lock, and rewinds a short window when the cursor block hash changes.
- Exposes persisted wallet history and health metadata.

Optional settings:

```env
IT_INDEXER_CONFIRMATIONS=12
IT_INDEXER_CHUNK_SIZE=500
IT_INDEXER_POLL_MS=10000
IT_INDEXER_START_BLOCK=0
```

Leave the start block at zero to backfill the most recent 2,000 safe blocks on first run. Configure a known deployment block to index from token creation instead.

### Indexer endpoints

- `GET /api/chain/indexer-status` — poller configuration, cursor, and last error.
- `GET /api/chain/indexed-transfers?wallet=0x...&limit=25` — persisted finalized transfers for a wallet (limit 1–100).
- `GET /api/chain/transfers?wallet=0x...` — bounded direct RPC history for diagnostics.
- `GET /api/treasury/status?address=0x...` — read-only IT and native-token balances.

The indexer uses polling and cursor-based reorg recovery. It is not a WebSocket stream or an independent third-party indexer. A live token contract, database, RPC endpoint, and integration tests are required to validate actual event processing.

## Wallet and Treasury security

- Browser wallet signatures prove wallet ownership; the server does not receive private keys.
- Wallet sessions are HMAC-signed, expire after seven days, and carry a unique session ID tied to the PostgreSQL `auth_sessions` row. Protected wallet routes check that exact row is active, so revoking a session takes effect immediately.
- Wallet nonce and signature-verification endpoints are rate-limited. A nonce is consumed only after its signature verifies, and a conditional database update prevents concurrent replay.
- Session-token parsing rejects malformed claims, expired tokens, invalid wallet addresses, invalid session IDs, extra token segments, and signature tampering. Unit tests run in CI via `npm run test:auth`.
- The Treasury is an external owner-controlled hardware wallet. The app only reads its public address and balances.
- `POST /api/treasury/distribute` is locked (HTTP 423). No server-side Treasury signing or automatic sweep is permitted.
- Treasury payouts require a published allocation policy and a future owner-signed transaction workflow.
- Consider a multisignature Safe for production Treasury operations.
- Never paste a seed phrase or private key into ChatGPT, Revolt, a browser form, or source control.

## PayPal status

PayPal subscription linking and webhook verification code remain in the service, but token fulfillment is deliberately paused. Verified activation/payment events return HTTP 503 until an explicit owner-controlled payout flow and its tests exist. Do not advertise paid token rewards as operational.

## Health and local development

```bash
npm ci
npm run relayer:dev
curl http://localhost:8787/health
curl http://localhost:8787/ready
curl http://localhost:8787/api/chain/indexer-status
```

The service requires PostgreSQL, Redis, Base Sepolia RPC access, and the required testnet configuration. Readiness checks dependencies and the configured chain RPC.

## Release gates

Before any public launch: deploy and verify the ERC-20 on Base Sepolia with explicit owner approval; test transfers and event reconciliation; add automated indexer/reorg/outage tests; review the permit relayer and settlement contract independently; complete wallet and Revolt authorization tests; and obtain legal, tax, and compliance review for intended jurisdictions. Mainnet, real funds, token sales, Treasury payouts, and contract deployment require separate explicit approval.


## Stoat (formerly Revolt) bot notifications (prepared integration)

Stoat is the current name for the Revolt platform. The service targets the current API base `https://stoat.chat/api` (legacy Revolt API hosts are allowlisted for compatibility). It can verify a configured bot using `GET /api/revolt/status` and send an authenticated, idempotent alert using `POST /api/revolt/notify`. Both routes require `Authorization: Bearer $REVOLT_NOTIFY_ADMIN_TOKEN`. Notification requests use a unique UUID `eventId`, an allowed `eventType` (`chain.transfer`, `treasury.alert`, or `service.alert`), and a short `message`. Event IDs are recorded in PostgreSQL to prevent duplicate delivery attempts; message bodies and bot tokens are not stored.

Configure `REVOLT_BOT_TOKEN`, `REVOLT_ALERT_CHANNEL_ID`, `REVOLT_API_BASE`, and a separate `REVOLT_NOTIFY_ADMIN_TOKEN` only in server-side secret storage. The integration uses the Revolt bot-token header and the channel message endpoint. The implementation follows Stoat's current [API authentication documentation](https://developers.stoat.chat/developers/api/authentication/) for the `X-Bot-Token` header and the [Stoat migration guide](https://developers.stoat.chat/developers/stoat-migration-guide/) for the current API base URL. The API supports `GET /users/@me` and `POST /channels/:id/messages`.

The owner must manually create the Revolt server, register the bot, invite it with only the required message permissions, and supply the channel ID. No Revolt account, server, bot, or token has been created by this code. Inbound bot commands, wallet-to-Revolt signed identity verification, holder-role reconciliation, and automated event subscriptions are still outstanding.


### Stoat inbound command throttling

Inbound `!itcoin help`, `!itcoin holder`, and `!itcoin link` commands are gated by a PostgreSQL-backed per-user, per-command sliding window (default: 10 requests per 60 seconds). A conditional UPSERT enforces the limit atomically across multiple gateway workers; throttled commands are silently dropped. The database schema must be applied before enabling the command handler. The limit is an abuse-control baseline, not a substitute for authenticated Stoat gateway identity or provider-side permissions.


### Stoat wallet-link signature submission

The secure endpoint `POST /api/stoat/wallet-link/submit` accepts only the 32-byte challenge nonce and a 65-byte EIP-191 signature. It never accepts a Stoat user ID from the browser: the server hashes the nonce, locks the matching pending challenge row, reconstructs the signed message from stored challenge data, verifies the wallet signature, and atomically consumes the challenge plus creates the wallet link. Replays, expired challenges, and invalid signatures are rejected. A successful link proves wallet ownership only; it does not transfer tokens or change Stoat roles. The browser must submit over HTTPS and must never collect private keys or seed phrases.
