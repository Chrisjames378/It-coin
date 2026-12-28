# IT-Coin Web3 Rebuild Plan

**Status:** approved architecture / testnet-first implementation plan  
**Target chain:** Base Sepolia (chain ID 84532)  
**Production chain candidate:** Base Mainnet (chain ID 8453), gated by explicit owner approval  
**Treasury custody:** owner-controlled personal hardware wallet  
**Community:** new Revolt server and server-side bot integration

## Non-negotiable safety boundary

- Testnet only until the repository owner explicitly approves a mainnet launch.
- Never deploy a production contract, fund a liquidity pool, move real assets, enable live payments, or initiate a real-value transaction without a separate explicit approval.
- Never request, store, log, or transmit a hardware-wallet seed phrase or private key.
- The application must not custody the Treasurer's funds. Transactions are prepared by the app and signed on the hardware wallet.
- Keep production RPC credentials, Revolt bot credentials, and other secrets server-side. Never commit secrets or expose them through `VITE_*` variables.
- Do not represent simulated balances, sample market values, test tokens, or testnet transactions as real money or mainnet assets.

## Why Base

Base is EVM-compatible, so the existing Solidity ERC-20 contract and viem-based integration can be retained with a chain configuration change and careful validation. Base Sepolia provides a public test network (chain ID `84532`, RPC `https://sepolia.base.org`, explorer `https://sepolia.basescan.org`). Base Mainnet is chain ID `8453`.

Public Base RPC endpoints are rate-limited and best-effort; they are suitable for development smoke tests, not a production real-time service. Production must use a managed RPC/indexing provider with authenticated HTTP and WebSocket or equivalent event-stream support, plus reconnect and polling fallback.

## Existing foundation to preserve

- Existing React/Vite/TypeScript web client and PWA.
- Existing Solidity IT-Coin ERC-20 and permit functionality.
- Existing viem/web3 integration and wallet UI.
- Existing server/relayer, database schema, API documentation, and operational health checks.
- Existing portfolio, staking, swap, bridge, NFT, quest, AI-agent, market, and treasury interface modules, subject to feature-by-feature verification.
- Existing mobile/Reown AppKit migration work.

The current demo includes local/sample portfolio and Treasury values and a sample IT-Coin price. These must be clearly labelled as demo data and replaced by chain-derived balances and independently sourced market data before any live release. A displayed market feed is not proof that IT-Coin has a market price or liquidity.

## Target architecture

### 1. Chain and token

- Add an explicit chain registry with Base Sepolia enabled by default and Base Mainnet disabled behind a release gate.
- Configure chain ID, RPC, explorer, native gas token, and IT-Coin contract address per environment.
- Keep contract addresses unset until a verified deployment exists. Never silently fall back to a sample or placeholder address.
- Preserve the fixed-supply ERC-20 unless a separately reviewed tokenomics change is approved.
- Add deployment scripts that refuse to run unless the selected network is Base Sepolia and the deployer confirms the testnet chain ID.
- Verify deployed bytecode/source and record deployment transaction, chain ID, compiler version, constructor arguments, and resulting address.
- Do not deploy the existing permit/swap settlement reference contract until an independent security review has approved it.

### 2. Hardware-wallet Treasury

- Use a hardware-wallet-compatible EVM connection (for example, a supported WalletConnect/Reown flow) and require explicit on-device signing.
- Read Treasury address, IT-Coin balance, native ETH balance, and transfer history from Base Sepolia.
- Show pending, confirmed, failed, and replaced transactions with explorer links.
- Prepare unsigned transaction details in the UI; the hardware wallet remains the signer and custodian.
- Use a published, owner-approved Treasury compensation/allocation policy. No undisclosed fee, automatic sweep, or arbitrary transfer is permitted.
- For higher-value production operations, evaluate a multisignature Safe with separate signers and clear approval thresholds.
- Never place private keys, seed phrases, or signing secrets in the browser, backend, database, logs, or Revolt.

### 3. Real-time chain data

- Subscribe to verified token Transfer events using a production-grade WebSocket/indexing provider.
- Persist event identity using chain ID + transaction hash + log index to prevent duplicate credits.
- Confirm events at an appropriate finality threshold and handle reorgs, reconnects, backfills, and missed events.
- Provide a polling fallback and a visible data freshness / connection status indicator.
- Derive user and Treasury token balances from chain state; reconcile indexed values against direct contract reads.
- Keep external BTC/ETH/SOL market prices separate from IT-Coin price discovery.
- Only show an IT-Coin market price after a real, verifiable liquidity pool or exchange market exists; display source, pair, liquidity, and last-updated time.

### 4. Revolt community integration

- Create a new Revolt server manually under the owner's account; the app cannot create or own a community account on the user's behalf without the relevant platform permissions and user action.
- Register a dedicated Revolt bot and store its token only in server-side secret storage.
- Provide transaction notification, Treasury alerts, service health alerts, and wallet-verification flows.
- Verify wallet ownership using a one-time nonce signed by the connected wallet; bind the verified address to the Revolt user only after signature verification.
- Assign holder/community roles from verified on-chain balances, with rate limits and periodic role reconciliation.
- Enforce least-privilege bot permissions and audit every administrative action.
- Never publish wallet secrets, API tokens, private financial data, or raw authentication tokens in chat.

### 5. API, database, and security

- Store chain events, notification delivery state, wallet-to-Revolt verification records, and auditable Treasury activity.
- Enforce idempotency, authentication, authorization, rate limits, input validation, and structured audit logs.
- Separate read-only chain operations from transaction preparation and signing.
- Add monitoring for RPC failure, event lag, stale balances, bot outages, suspicious activity, and failed notification delivery.
- Keep environment examples placeholder-only and add startup validation for required configuration.
- Add dependency, secret, contract static-analysis, and authorization checks to CI.

## Delivery phases and acceptance gates

### Phase 0 — baseline and safety
- Confirm current main branch and CI status.
- Map all existing routes, features, contract interfaces, environment variables, and demo-data sources.
- Add testnet-only configuration and explicit production guards.
- Acceptance: CI passes; no mainnet deployment or real-value transaction path can be triggered by default.

### Phase 1 — Base Sepolia contract and wallet
- Configure Base Sepolia chain metadata and contract read/write interfaces.
- Connect hardware-wallet-compatible wallet flow.
- Read chain ID, native balance, IT-Coin balance, and transaction history.
- Acceptance: wrong-chain and missing-contract states fail safely; test transfers require wallet signing and appear in the explorer.

### Phase 2 — real-time indexer and Treasury
- Add event listener, persistence, deduplication, confirmation/reorg handling, and polling recovery.
- Replace seeded Treasury figures with on-chain reads; label any remaining demo data.
- Acceptance: test transfers reconcile with contract balances and are never double-counted.

### Phase 3 — Revolt integration
- Create bot integration, signed-nonce wallet verification, alerts, and token-holder role sync.
- Acceptance: bot token remains server-side; invalid/replayed signatures fail; notifications are idempotent.

### Phase 4 — feature integration and resilience
- Reconnect existing portfolio, staking, swap, bridge, NFT, quest, AI, and mobile features to verified chain/provider states.
- Mark unsupported or not-yet-deployed features unavailable rather than simulating success.
- Acceptance: each feature has explicit live/test/demo status and automated happy-path and failure-path tests.

### Phase 5 — independent review and release readiness
- Run contract static analysis, unit/integration tests, dependency and secret scans, authorization tests, load/reconnect tests, and mobile browser tests.
- Obtain independent smart-contract review, particularly before any settlement/permit-swap contract is deployed.
- Complete legal, tax, consumer, and AML/CFT review for the intended New Zealand and other target markets before public token sales, exchange-like services, or fees.
- Acceptance: signed-off audit findings, reproducible deployment artifacts, operational runbooks, monitoring, and an explicit owner release decision.

## Required test matrix

- Chain ID mismatch; unavailable RPC; malformed contract address; absent deployment.
- Wallet connect/disconnect; hardware-wallet rejection; wrong account; rejected signature.
- ERC-20 transfer success, revert, insufficient gas, pending, replacement, confirmation, and reorg.
- Duplicate and out-of-order Transfer events; listener outage; reconnect and backfill.
- Treasury read-only access versus signed transfer; unauthorized withdrawal attempts.
- Revolt bot unavailable; revoked/invalid token; rate limiting; duplicate alert; invalid/replayed wallet proof.
- No sample balance, sample IT-Coin price, or preview trade may be presented as confirmed on-chain data.
- Mainnet and real-fund actions remain disabled throughout testnet acceptance.

## Implemented safety foundation on the rebuild branch

- Base Sepolia (84532) is the default web and mobile development network.
- The relayer now hard-fails startup on any chain ID other than Base Sepolia.
- Web token and market reads are disabled when configured for a non-Base-Sepolia chain.
- The backend no longer creates a Treasury signer from a server private key.
- Treasury status reads only a public `IT_TREASURY_ADDRESS`; signing is explicitly disabled.
- The legacy server-side Treasury distribution endpoint is locked (HTTP 423).
- A read-only `GET /api/chain/transfers?wallet=0x...` endpoint reads verified ERC-20 Transfer logs from Base Sepolia, capped to a recent 2,000-block window.
- The Treasury dashboard monitors the connected wallet address (or a configured public Treasury address) and displays read-only on-chain balances and recent explorer-linked transfers.
- The browser wallet flow now requires Base Sepolia; hardware wallets can be connected through a compatible EVM wallet such as MetaMask.
- The local USD figure is labelled as preview-only.
- Demo wallet cash, seeded token balances, simulated Treasury earnings, local token deployment, fake PayPal cash credits, and quest token rewards are no longer presented as completed real transactions.
- PayPal activation/payment webhooks pause token fulfillment with HTTP 503 until an owner-signed payout workflow is implemented; payment events are not marked processed before fulfillment can occur.

## Current release status

This document records the approved direction and the first safety implementation; it does not claim that Base Sepolia contracts have been deployed, that a Revolt server or bot has been created, or that the application is already operating with real assets. Those require subsequent implementation, owner-side account setup where necessary, test evidence, and explicit production approval.


## Durable event indexer implementation update

- PostgreSQL now stores Base Sepolia Transfer events with a unique key on chain ID, token address, transaction hash, and log index.
- The relayer starts a bounded polling indexer after database schema initialization. It indexes only through a configurable confirmation depth (12 by default), processes bounded block chunks, and serializes multiple relayer instances with a PostgreSQL advisory lock.
- The indexer records a block cursor and canonical block hash. If the cursor hash changes, it rewinds a short reorg window, removes orphaned event rows beyond the rewind point, and resumes from the canonical chain.
- `GET /api/chain/indexed-transfers?wallet=0x...&limit=25` returns persisted finalized transfer events for a wallet, with BaseScan links and indexing cursor/error metadata.
- `GET /api/chain/indexer-status` exposes poller configuration and persisted cursor health.
- Treasury wallet UI now reads the persisted indexed event feed rather than querying the RPC provider for every wallet-history refresh.

This is a durable polling indexer with confirmation and cursor-based reorg recovery. It is not yet a WebSocket subscription or an independent third-party indexing service. Production readiness still requires RPC outage/reconnect, duplicate-event, reorg, and database integration tests against a deployed Base Sepolia token.


## Revolt notification integration update

- Added server-side bot status verification using Revolt's bot-token authentication.
- Added an authenticated notification endpoint for chain, Treasury, and service alerts.
- Added a PostgreSQL event ledger to prevent duplicate notification delivery attempts.
- Bot tokens, alert channel IDs, and the separate notification-admin secret are environment-only; notification message bodies are not persisted.
- Owner setup remains required: create the Revolt server, register/invite the bot with least-privilege channel permissions, and configure its token and channel ID in server-side secrets.
- Not yet implemented: inbound bot commands, signed wallet-to-Revolt identity verification, holder-role reconciliation, and automatic subscriptions to chain events.


## Indexer test and hardening update

- Extracted deterministic safe-tip, initial-cursor, bounded-range, reorg-rewind, and canonical-hash helpers.
- Added seven unit tests covering confirmation boundaries, backfill cursor offsets, contiguous bounded chunks, reorg rewind, case-insensitive hash comparison, and invalid configuration.
- Added `npm run test:indexer` and made it part of the required validation CI job.
- Wrapped reorg cleanup and cursor update in a database transaction with rollback on failure.
- Hardened Revolt admin bearer-token comparison with a constant-time comparison.


## Deep-reorganisation recovery correction

The indexer now persists its configured starting block in `chain_indexer_state.index_start_block`. On a block-hash mismatch, it removes all indexed events after the block immediately before that start point and replays the entire configured indexing window. This avoids leaving orphaned transfer rows behind when a reorganisation is deeper than the previous fixed rewind distance. The schema includes an idempotent `ALTER TABLE ... ADD COLUMN IF NOT EXISTS` migration for existing databases.


## Stoat platform compatibility update

Revolt has been rebranded as Stoat. The outbound bot integration now defaults to the current API root `https://stoat.chat/api`, retains only explicit legacy Revolt API hosts for compatibility, and rejects arbitrary API hosts to prevent bot-token exfiltration. The status endpoint is rate-limited, and the admin bearer secret is compared in constant time. API authentication uses the documented `X-Bot-Token` header.


The reorganisation reset cursor is clamped to the current safe tip, so a shorter replacement chain does not leave the indexer repeatedly requesting a block height that no longer exists.
