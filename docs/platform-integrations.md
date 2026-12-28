# IT-Coin platform integration plan

## Operating boundary

The rebuild branch is `rebuild/base-sepolia-web3-foundation`. It is the only branch connected to the current public testnet preview. Mainnet contracts, real funds, Treasury payouts, PayPal fulfilment, production activation, and merging to `main` remain approval-gated.

## Service responsibilities

| Service | Intended responsibility | Current status |
| --- | --- | --- |
| GitHub | Source control, pull-request review, CI and audit trail | Connected; CI is running on the rebuild branch |
| Render | Public static testnet preview and free `onrender.com` hostname | Testnet site created; first build is in progress |
| Cloudflare | DNS, edge protection, WAF and optional Pages hosting | Account connected; Pages Git integration returned error 8000011 and needs its GitHub installation repaired |
| Supabase | Dedicated managed Postgres/auth/observability only if a dedicated IT-Coin project is provisioned | Not connected to IT-Coin; the currently visible Supabase project belongs to another project and must not be repurposed |
| Railway | Optional relayer/worker hosting and private service networking | Account connected; existing project contains unrelated services, so do not attach IT-Coin to it |
| Netlify | Optional alternate static preview/edge hosting | No IT-Coin Netlify project found; Render is the current preview host |
| Canva | Brand kit, logo, app icon, launch artwork and social graphics | Design assets remain to be created/exported and reviewed before being added to the repository |
| TinyFish | External ecosystem research and browser-based website QA | Available for bounded research/QA; not a runtime dependency for wallet or transaction flows |

## Integration order

1. Finish the visual refresh and verify mobile, desktop, accessibility and reduced-motion behaviour.
2. Verify the Render testnet preview, including direct route loads and static asset caching.
3. Establish a dedicated IT-Coin Supabase project or retain the existing PostgreSQL service; do not mix project databases.
4. Decide whether Railway should host the relayer/worker. Require health checks, bounded RPC retries, secrets in provider-managed environment variables, and no server-held Treasury private key.
5. Repair the Cloudflare GitHub Pages installation before connecting the repository. Keep preview branch deployments separate from main.
6. Create Canva brand assets and add only approved exports to the app.
7. Use TinyFish for public website QA and ecosystem research, with findings reviewed before code changes.

## Required environment configuration

Only non-secret public configuration may be shipped to the browser. Server credentials must stay in provider-managed secret stores. Never commit RPC credentials, database passwords, wallet private keys, seed phrases, Stoat bot tokens, PayPal secrets, or admin bearer tokens.

## Release gates

- CI green for the exact commit.
- Render deploy ready and smoke-tested.
- No unresolved critical dependency/security audit findings.
- Wallet network is Base Sepolia (84532) only.
- Treasury status remains read-only until an owner-controlled hardware-wallet signing flow is verified.
- No mainnet deployment, real-money operation, production cutover, or PR merge without explicit owner approval.
