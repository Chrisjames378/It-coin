# Base Sepolia RPC and indexer recovery

This runbook applies to the testnet-only IT-Coin relayer and transfer indexer.

## Retry behavior

RPC reads used by the indexer are wrapped in the shared `withRpcRetry` policy.

- Default attempts: 3 (hard-capped at 5).
- Default delay: 250 ms, exponential backoff, capped at 2 seconds by default.
- Retry delay and attempt values are bounded even if invalid numeric settings are supplied.
- Retryable failures include common transient transport errors, request timeouts, HTTP 408/429, HTTP 5xx, and known temporary gateway/network messages.
- Invalid parameters and other deterministic request errors fail immediately.
- Nested provider causes are inspected safely; cyclic cause references cannot recurse indefinitely.

The retry wrapper does not make a permanently unavailable provider healthy. The indexer records the latest cycle error and tries again on its next scheduled poll.

## Indexer recovery

1. Check `GET /health` for process liveness.
2. Check `GET /ready` for PostgreSQL, Redis, and Base Sepolia RPC dependency readiness.
3. Check `GET /api/chain/indexer-status` for the current scan cursor, persisted error, and last successful cycle time.
4. If the RPC provider is rate-limiting or unavailable, restore provider capacity or configure a healthy Base Sepolia RPC endpoint. Do not change the chain ID from `84532`.
5. Once the provider recovers, the indexer resumes from its persisted PostgreSQL cursor; it does not report unconfirmed blocks as finalized.
6. If the stored cursor block hash no longer matches the canonical chain, the indexer transactionally removes events after the configured indexing start cursor and replays the affected window.

## Safe operational boundaries

- Keep RPC credentials in the deployment secret store, never in source control or client bundles.
- Keep database and Redis private; do not expose their ingress publicly.
- Do not point this testnet service at Base mainnet.
- Do not reset the indexer database or delete indexed events manually as a first-line recovery action.
- Treasury monitoring is read-only. Treasury signing and payout routes remain disabled pending explicit owner approval.
- A successful CI run is not proof of a live RPC provider, a deployed backend, or a physical wallet transaction. Verify those separately in the approved test environment.
