# Stoat wallet-link verification

## Implemented foundation

The server-side `revolt-wallet-link` module creates a canonical signed-message payload and verifies an EVM wallet signature for a specific Stoat user ID. The signed payload binds:

- The configured application domain.
- The exact Stoat user ID.
- The wallet address.
- Base Sepolia chain ID `84532`.
- A 256-bit nonce.
- Issued-at and expiry timestamps.

The verifier rejects malformed signatures, invalid domains, unsupported chain IDs, altered identities/nonces, and challenges outside their time window. The signed message explicitly states that signing does not authorize token transfers or Treasury actions.

## Required before enabling inbound linking

This module is a cryptographic verification primitive, not a complete account-linking endpoint. Do not expose wallet linking as active until the following server workflow is implemented and tested:

1. Authenticate the Stoat account through a trusted Stoat bot/API interaction; never accept a user ID supplied only by an unauthenticated browser.
2. Generate the nonce with a cryptographically secure random source on the server.
3. Persist a hash of the challenge nonce with the Stoat user ID, wallet address, expiry, and unused status.
4. Return the challenge message to the authenticated Stoat user.
5. Verify the wallet signature against the persisted challenge.
6. Atomically consume the nonce exactly once and create the unique wallet-to-Stoat link in one database transaction. Concurrent submissions must not create duplicate links.
7. Require a fresh challenge to change or unlink an identity, and record an auditable event.
8. Never grant privileged roles, Treasury permissions, token balances, or payout rights merely because a wallet was linked.

The existing bot token must remain server-side. Do not place bot tokens, private keys, seed phrases, or signing credentials in the frontend, repository, logs, or chat.

## Test status

The unit tests sign messages with a disposable local test key and verify identity, nonce, chain, and expiry binding. They do not contact Stoat, Base Sepolia, a live wallet, or production infrastructure. Database-backed one-time challenge consumption and live Stoat identity authentication remain outstanding.


## PostgreSQL challenge storage foundation

The server now has PostgreSQL tables for pending challenges and completed wallet links. Pending records store only a SHA-256 hash of the random nonce, along with the bound Stoat user ID, wallet, domain, and issue/expiry times. The challenge lifetime is limited to 60–600 seconds. The completed-link table enforces one Stoat identity per wallet and one wallet per Stoat identity, and restricts links to Base Sepolia.

The database helper requires a caller-owned transaction. It verifies the wallet signature, conditionally consumes the still-unused and unexpired challenge, then inserts the unique link. Callers must commit only after the helper returns true; otherwise they should roll back. Concurrent replay attempts cannot both consume the same challenge.

CI includes PostgreSQL-backed tests for hashed nonce storage, successful one-time consumption, replay rejection, duplicate-wallet rejection, and challenge lifetime bounds. These tests run only when `TEST_DATABASE_URL` is configured; the CI PostgreSQL job supplies it.


## Transaction ownership and retention

Production callers should use `linkRevoltWalletForAuthenticatedStoatUser`, which owns the PostgreSQL transaction, checks that the challenge identity matches the authenticated Stoat identity supplied by the trusted provider adapter, and rolls back challenge consumption if the unique wallet-link insert fails. Do not pass an identity taken directly from an untrusted request body.

The lower-level consume helper remains available for integration tests and carefully controlled transactional composition. It must only be used inside a transaction that commits when the link succeeds and rolls back otherwise.

Expired challenges and consumed challenges are eligible for deletion after a 24-hour retention window. `pruneRevoltWalletLinkChallenges` deletes at most 1,000 rows per call and uses `FOR UPDATE SKIP LOCKED` so multiple maintenance workers can safely run concurrently. It is a maintenance helper only; no scheduler has been enabled yet.


Challenge issuance is also rate-limited in PostgreSQL: at most five unconsumed, unexpired challenges per Stoat identity or wallet during a rolling 15-minute window. Transaction-scoped advisory locks serialize issuance for the same identity and wallet, preventing concurrent requests from bypassing the limit. Challenge creation therefore requires a caller-owned transaction, just like the consume helper.


## Read-only token-holder verification foundation

The `server/stoat-holder-verification.ts` module now looks up an existing verified Stoat wallet link and reads that wallet's ERC-20 `balanceOf` on Base Sepolia only. It returns the linked wallet, chain ID, and raw integer balance. It does not submit transactions or contact Stoat to assign roles.

`evaluateStoatHolderEligibility` compares the returned balance against a configured minimum expressed in raw ERC-20 base units. Integer arithmetic is used (no floating-point conversion), and an unlinked wallet, malformed threshold, or balance below threshold cannot qualify. The threshold decision is only an eligibility result: a trusted Stoat identity adapter, role configuration, permission review, and role reconciliation worker are still required before any server can add or remove a Stoat role.

Run the focused checks with:

```bash
npm run test:stoat-holder
npm run lint
```

CI runs the focused holder tests alongside the wallet-link tests. Current tests use mocked database and RPC clients; they do not prove a live token contract, deployed Base Sepolia token, or live Stoat server integration.

## Token contract configuration boundary

The holder snapshot function accepts a `configuredTokenAddress` supplied by trusted server configuration. Any future HTTP or Stoat command handler must load this value from the server-side `IT_TOKEN_ADDRESS` environment setting (validated at startup) and must never forward a token address supplied by a browser, chat command, or webhook payload. The current helper remains read-only and is not itself an authenticated endpoint. Configure the address only after confirming the official IT-Coin Base Sepolia test token deployment; do not substitute a guessed contract address.


## Authenticated Stoat request boundary

The new `server/stoat-authenticated-identity.ts` middleware is a fail-closed boundary for future Stoat commands and callbacks. It accepts a provider verifier supplied by the application, requires a verified actor and server ID, and rejects identities outside the server ID configured by the operator. The verified principal is written to Express response locals; request-body, query-string, and unsigned-header identity values are not used.

**Important limitation:** this is not a Stoat cryptographic verifier or a live Stoat integration. The provider adapter still must verify the actual Stoat-authenticated request using the currently supported Stoat API/bot authentication mechanism and return the verified actor and server. Do not wire an adapter that simply copies IDs from the incoming payload. Until that adapter is implemented and tested against the live provider, wallet-link commands and role changes must remain disabled.

Focused tests cover missing identity, verifier exceptions, malformed IDs, and server mismatch:

```bash
npm run test:stoat-auth
npm run lint
```

The tests use a mocked provider verifier and do not establish live Stoat authentication.


## Stoat gateway identity extraction

The gateway identity parser now models the documented Stoat event flow: a bot authenticates to the Events WebSocket, receives `Authenticated`, then receives `Ready` and subsequent `Message` events. A trusted channel-to-server index is built only from the authenticated session's `Ready` payload. Message actors are accepted only for server channels mapped by that payload; bot-authored messages, group/DM channels, malformed IDs, non-message events, and unauthenticated sessions are rejected. Stoat `Bulk` event wrappers are safely flattened.

This is a tested event-parsing foundation, not yet a running WebSocket client. The persistent gateway worker now implements the connection lifecycle (WSS, server-side token authentication, Authenticated/Ready state machine, periodic Ping, reconnect/backoff, Logout and shutdown) and passes only events from that authenticated socket into the parser. It is not wired into relayer startup and has not been verified against a live Stoat provider. Do not accept client-posted gateway events as proof of identity.

Focused checks:

```bash
npm run test:stoat-gateway
npm run test:stoat-auth
npm run lint
```

The parser tests use synthetic event objects and do not authenticate to Stoat or prove live server membership. The persistent worker lifecycle is implemented and fake-socket tested separately, but no live provider connection has been verified.


## Persistent gateway worker foundation

The `server/stoat-gateway-worker.ts` module now implements a persistent Events WebSocket lifecycle around the identity parser. It requires a WSS endpoint, server-side bot token, configured bot user ID, and configured Stoat server ID. It sends the documented `Authenticate` event after socket open (the token is not placed in the URL), waits for `Authenticated` and then `Ready`, builds the channel/server index from that session's Ready payload, and only then forwards non-bot messages from the configured server to the application callback.

The worker sends Ping frames every 20 seconds after Ready, rejects a Ready payload that does not include the configured server, closes on provider Error/Logout, enforces an authentication timeout, reconnects with bounded exponential backoff, and supports explicit shutdown. Callback errors are contained and do not change gateway authentication state. The configured URL is now restricted to `wss://stoat.chat/events` (query parameters such as `version=1&format=json` are allowed); alternate hosts, ports, credentials, paths, and unsupported query parameters (including `token=`) are rejected before the bot token can be sent. Only the documented `version=1` and `format=json` query parameters are accepted. This prevents an accidental or malicious environment-variable override from exfiltrating the gateway credential.

Relayer startup now supports an explicit opt-in through `STOAT_GATEWAY_ENABLED=true`. With the flag absent or set to any other value, the gateway is not constructed and no Stoat connection is opened. When enabled, startup requires `STOAT_GATEWAY_URL`, `STOAT_BOT_TOKEN`, `STOAT_BOT_USER_ID`, `STOAT_SERVER_ID`, `STOAT_WALLET_LINK_DOMAIN`, and `STOAT_MINIMUM_HOLDER_BALANCE_BASE_UNITS`. The URL is still checked against the strict endpoint allowlist by the worker; the wallet-link domain must be a hostname and the holder threshold a positive integer. Store the bot token only in deployment secret storage. The relayer starts the composed gateway after database schema initialization and stops it during graceful shutdown. The worker does not itself grant roles or authorize token actions.

Focused tests use a fake socket and cover authentication sequencing, message gating, server allow-listing, secure URL validation, and shutdown. They do not prove connectivity to a live Stoat server.


## Stoat command parsing boundary

The `server/stoat-wallet-commands.ts` module recognizes only three exact command forms: wallet-link challenge request, read-only holder status, and help. Wallet addresses are checksummed and the zero address is rejected. Unknown, malformed, oversized, or extra-argument messages are ignored.

The parser is intentionally side-effect free. The gateway application handler must first obtain the actor/server principal from the authenticated gateway worker, confirm the configured server, and apply per-user rate limits. A future command handler may then create a challenge bound to that authenticated Stoat user. It must never accept a Stoat user ID from command text and must never request private keys or seed phrases. Holder status remains read-only; this command parser does not grant or revoke roles.


## Authenticated Stoat command application bridge

The `server/stoat-wallet-command-handler.ts` module connects the gateway worker's trusted `{userId, serverId, channelId}` principal to the strict command parser. It rejects messages outside the configured server and ignores non-message/unknown commands.

- `!itcoin help` returns the safety instructions.
- `!itcoin link <address>` creates a short-lived challenge inside a PostgreSQL transaction, bound to the gateway-authenticated Stoat user ID. Existing per-user/per-wallet challenge issuance limits remain active. The reply includes a message to sign and directs the user to submit the signature through the secure wallet-link page.
- `!itcoin holder` performs a Base Sepolia-only, read-only balance check and reports the result. It does not grant or revoke roles.

The authenticated gateway principal now includes the channel ID derived from the same verified Message event. `server/stoat-rest-reply.ts` provides a channel-scoped REST transport that posts replies to `POST /api/channels/{channel_id}/messages` using the server-side `X-Bot-Token` header and a fixed official API origin. It validates all target IDs and limits messages to 2,000 characters; tests cover destination selection, credential header handling, invalid inputs, and provider HTTP errors. `server/stoat-gateway-integration.ts` now composes the worker, command handler, and reply transport into one explicitly startable/stoppable integration. It does not open a connection on import and is covered by a fake-socket integration test that verifies a trusted `!itcoin help` command is replied to in its originating channel. The relayer can now start the integration only when `STOAT_GATEWAY_ENABLED=true`; it remains disabled by default. Before enabling this flag in a deployed environment, configure all required values above in secret storage, verify the wallet-link page's authenticated signature submission endpoint in the deployed Base Sepolia test environment, and complete live-provider identity verification. See the [Stoat API authentication](https://developers.stoat.chat/developers/api/authentication/) and [rate-limit documentation](https://developers.stoat.chat/developers/api/ratelimits/) for provider requirements. Durable per-user/per-command rate limiting is implemented with an atomic PostgreSQL UPSERT and covered by focused tests. The handler never accepts a Stoat identity from message text and never requests a private key or seed phrase.

## Browser wallet-signing flow

1. Connect the user's EVM wallet in the IT-Coin app and switch it to Base Sepolia (84532).
2. In the configured Stoat server, run `!itcoin link 0xYourWalletAddress`. The command handler derives the Stoat user ID from the authenticated gateway event and creates a short-lived challenge in PostgreSQL.
3. Copy the complete challenge message returned by the bot into the Stoat account link section of the wallet modal.
4. The browser extracts only the nonce for submission, asks the wallet to sign the exact pasted message with `personal_sign`, then posts the nonce and signature to `POST /api/stoat/wallet-link/submit`.
5. The API loads the challenge by SHA-256 nonce hash, locks the pending row, reconstructs the canonical message from stored values, verifies the signature, and atomically consumes the challenge and writes the wallet link.

Never paste a private key or seed phrase. This is a message signature, not a transaction. A successful link does not grant holder roles, transfer tokens, authorize a Treasury operation, or prove that the live Stoat gateway/provider has been configured. The browser UI requires the relayer URL to be configured; without it, the feature reports that the service is unavailable rather than simulating success.



## Latest deployment and mobile hardening

- The relayer `/ready` response reports whether the Stoat gateway is explicitly enabled or disabled; it does not expose credentials or identity secrets.
- Runtime configuration now validates the canonical Stoat Events WSS destination before constructing the gateway worker, including rejecting lookalike hosts, custom ports, embedded credentials, token query parameters, and unsupported protocol versions.
- Holder eligibility tests now cover malformed balances and malformed/non-integer thresholds to ensure they never qualify.
- The wallet modal now uses a bounded dynamic-viewport height and internal scrolling on small screens, so the wallet-link controls remain reachable on narrow mobile displays.
- These changes are covered by the focused CI test commands for Stoat runtime configuration and holder verification, plus the standard mobile build.
