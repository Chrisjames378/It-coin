# Deploying IT Coin Protocol from GitHub (Replit & Vercel)

## 1. Push to GitHub
Use the **GitHub** button in AI Studio to push this repository to your GitHub account. Make sure `.env` is never committed (`.env.example` is safe).

## 2. Run & Host Full-Stack on Replit (Recommended for Live WebSockets)
1. In Replit, select **Create Repl → Import from GitHub** and choose your repository.
2. Replit automatically reads `.replit` (`nodejs-22`, port `3000 → 80`, `npm run build`, and `NODE_ENV=production node server.ts`).
3. Add your secrets in **Replit Secrets** if needed (never commit private keys).
4. Click **Run** (dev) or **Deploy** (production). Both the UI and real-time `/ws` + `/api/stream` (SSE) server run on the same URL.

## 3. Host Frontend on Vercel
Vercel serverless functions cannot keep stateful WebSockets open permanently, so pair Vercel with your live Replit/Cloud Run backend:
1. Import the same GitHub repository into **Vercel** (`vercel.json` is pre-configured for Vite + SPA rewrites).
2. In **Vercel → Project Settings → Environment Variables**, set:
   - `VITE_WS_URL=wss://<your-replit-or-cloud-run-host>/ws`
   - `VITE_API_BASE_URL=https://<your-replit-or-cloud-run-host>`
   - `VITE_TOKEN_ADMIN_ADDRESS=0xYourMultisigAdminAddressHere`
3. On your Replit/Cloud Run backend, set `ALLOWED_ORIGINS=https://<your-vercel-app>.vercel.app`.
4. Deploy. The client automatically connects over WebSocket and falls back to HTTP SSE (`/api/stream`) if a proxy blocks WebSockets.
