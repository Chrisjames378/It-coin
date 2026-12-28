# IT-Coin testnet readiness and release runbook

## Current release posture

The supported development network is **Base Sepolia (chain ID 84532)**. The web client, mobile client, and relayer must remain on this network during the current rebuild.

This repository is **not approved for mainnet or production release**. CI success proves that configured automated checks pass; it does not prove that a contract is deployed, that an RPC provider is reliable, that wallet hardware has been tested, or that the product is legally ready.

Current safety controls:

- The relayer rejects chain IDs other than Base Sepolia.
- Treasury monitoring is read-only. The server must not hold or load a Treasury private key.
- The legacy server-side Treasury payout endpoint is locked (HTTP 423).
- PayPal-to-token fulfillment is paused and must remain unavailable until a separately reviewed owner-controlled settlement process is approved.
- Treasury transactions must be prepared for the owner to review and sign with their own connected hardware wallet. Never request or store a seed phrase or private key.
- No contract deployment, liquidity funding, Treasury payout, mainnet switch, production deployment, or merge to `main` is authorized by this runbook.

## Required testnet release gates

Complete and record each gate before asking for approval to deploy a testnet contract:

1. **Contract review**
   - Review `contracts/ITCoin.sol` and `contracts/ITCoinPermitSwapSettlement.sol` independently.
   - Confirm fixed supply, constructor recipient, token decimals, permit domain, nonce behavior, and the absence of hidden mint, blacklist, tax, or privileged transfer controls.
   - Treat the settlement reference as unaudited. Do not configure it as a spender or fund it before independent review.
2. **Reproducible build**
   - Pin compiler and dependency versions.
   - Record source commit, compiler settings, dependency lockfile, bytecode hash, and constructor arguments.
   - Verify deployed source and constructor values on BaseScan Sepolia after an explicitly approved deployment.
3. **Wallet and transaction tests**
   - Test Base Sepolia chain detection, wrong-chain rejection, connect/disconnect, account changes, nonce signing, expired signatures, replay attempts, and a second wallet.
   - Prepare a small test transfer and have the wallet owner inspect recipient, amount, network, gas, and calldata before signing.
   - Verify transaction receipt, token balance changes, and explorer links.
4. **Indexer resilience**
   - Exercise duplicate logs, overlapping polling, RPC timeouts, database reconnect, bounded backfill, cursor persistence, short-chain responses, and shallow/deep reorganisation recovery.
   - Verify idempotency by transaction hash plus log index and ensure orphaned events are removed during a reorg reset.
5. **Authentication and authorization**
   - Verify nonce challenge expiry, invalid-signature behavior, concurrent nonce consumption, session revocation, expiry, rate limits, and admin-only automation routes.
   - Confirm tokens and signatures are not written to logs.
6. **Stoat integration**
   - Create the Stoat server and bot outside this repository workflow.
   - Configure bot credentials only as deployment secrets.
   - Verify inbound identity linking with a wallet-signed challenge and bot-observed Stoat identity; never trust a client-supplied identity alone.
7. **Operations**
   - Configure TLS, exact CORS origins, database backups, migrations, alerting, log redaction, rate limits, and a documented rollback.
   - Test health/readiness endpoints and restart recovery without moving funds.

## Treasury and payments

Treasury status and indexed history are informational only. The application must never describe a read-only balance as a payment capability.

Any future distribution flow must:
- use an explicit, owner-approved allocation policy;
- show a complete transaction preview, including network, destination, token, amount, and fees;
- require the owner’s hardware wallet to sign each transaction;
- verify the resulting on-chain receipt before recording completion; and
- fail closed on missing configuration, wrong chain, stale quote, unexpected destination, or RPC disagreement.

PayPal token fulfillment remains disabled. Do not enable live subscriptions or automatically exchange payments for tokens until payment terms, refunds, wallet ownership checks, compliance review, and the owner-controlled settlement flow have been separately approved and tested.

## Monitoring

Monitor:
- RPC availability, latency, rate-limit responses, and chain ID;
- indexer lag, last successful scan, cursor/hash mismatches, and reorg resets;
- database connection failures and migration status;
- API 4xx/5xx rates and authentication throttling;
- session revocation and admin authorization failures;
- Stoat delivery failures and duplicate event handling; and
- web/mobile build and dependency audit results.

Keep seed phrases, private keys, bot tokens, session secrets, signatures, and payment credentials out of source control and logs. Use deployment-platform secret storage for server-only credentials.

## Local validation

```bash
npm ci
npm run lint
npm run test:indexer
npm run test:auth
# Run PostgreSQL integration tests when TEST_DATABASE_URL points to an isolated test database.
npm run test:indexer:db
npm run build
npm run typecheck --if-present
git diff --check
```

For container validation:

```bash
docker build --target web -t it-coin-web:test .
docker build --target relayer -t it-coin-relayer:test .
```

The CI workflow validates server lint, indexer helper tests, wallet-auth tests, and the web build; it runs PostgreSQL persistence integration tests against a disposable PostgreSQL 16 service; it separately checks mobile TypeScript, Expo Doctor, and dependency audits, and builds both container targets. A skipped publish job is not a deployment.

## Approval boundary

Before any testnet deployment, obtain explicit approval for the exact contract, network, deployer wallet, constructor arguments, and transaction. Before any mainnet, production, liquidity, payment-fulfillment, or Treasury action, obtain separate explicit approval. Keep the draft pull request open until independent review and all required checks are complete.
