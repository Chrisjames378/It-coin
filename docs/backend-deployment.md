# IT-Coin testnet backend deployment gate

The Render Blueprint in `render.yaml` describes an isolated Base Sepolia backend. It is intentionally configured with `autoDeploy: false` and must not be applied until the owner reviews the Render plan and approves the resource creation.

## Resources in the proposed plan

- One Docker web service for the relayer API.
- One PostgreSQL database for wallet sessions, idempotency records, automations and indexed transfer history.
- One Redis Key Value instance for rate-limit and ephemeral coordination state.
- All three resources are in the Singapore region and use the free testnet plan in this proposal.
- PostgreSQL and Redis both have empty public IP allow lists; the intended connections are private service-to-service networking only.
- The existing static website is not adopted or modified by this Blueprint.

Free-tier services are suitable only for early testnet evaluation. They can sleep, have limited resources and may have persistence/availability constraints. Do not use this configuration for production or custody.

## Required owner-supplied values

Render marks these variables as manual and will not invent them:

- `IT_TOKEN_ADDRESS`: verified IT-Coin ERC-20 contract on Base Sepolia.
- `IT_PERMIT_SPENDER`: verified, trusted settlement/spender contract on Base Sepolia.
- `RELAYER_PRIVATE_KEY`: a dedicated, low-balance Base Sepolia relayer key used only for the permit-relay operation.

The relayer key is not the Treasury wallet. Never enter a Treasury hardware-wallet seed phrase or private key. Never send secrets in ChatGPT or commit them to Git. Enter the relayer key directly in the protected Render Environment page after the Blueprint is approved.

The token and spender addresses must be verified against the intended Base Sepolia deployments before they are supplied. The repository's example placeholders are not valid deployment values.

## Generated server secrets

Render generates `AUTH_SESSION_SECRET`, `AUTOMATION_ADMIN_TOKEN` and `REVOLT_NOTIFY_ADMIN_TOKEN`. PayPal and Stoat/Revolt bot credentials are intentionally not configured in this first backend deployment.

## Release and verification sequence

1. Review the proposed Render Blueprint plan and confirm its resource pricing/limits.
2. Approve the Blueprint only after the required manual values are available.
3. Enter the dedicated relayer key and verified contract addresses directly in Render.
4. Confirm `/health` reports liveness and `/ready` reports PostgreSQL, Redis and Base Sepolia RPC readiness.
5. Set the frontend's public API URL to the newly created relayer service URL and verify CORS.
6. Run wallet-signature, nonce-replay, permit, idempotency, indexer/reorg and mobile integration tests on Base Sepolia.
7. Keep all Treasury actions read-only and hardware-wallet controlled. Mainnet, real funds, PayPal fulfilment and production release remain separate approval gates.
