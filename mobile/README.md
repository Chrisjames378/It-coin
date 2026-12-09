# IT Coin mobile client

This is the native Expo/React Native companion for the IT Coin PWA. It reuses the relayer API for health, market data, wallet authentication, PayPal subscription status, permits, and AI automation observability.

## Configure

Create a mobile `.env` with:

```env
EXPO_PUBLIC_API_URL=https://api.example.com
EXPO_PUBLIC_WEB_APP_URL=https://app.example.com
EXPO_PUBLIC_WALLETCONNECT_PROJECT_ID=your-reown-project-id
EXPO_PUBLIC_ENABLED_NETWORKS=sepolia
EXPO_PUBLIC_IT_CHAIN_ID=11155111
```

`EXPO_PUBLIC_WALLETCONNECT_PROJECT_ID` is a public Reown AppKit project identifier, not a secret. Keep relayer keys, database credentials, PayPal secrets, treasury keys, and session secrets on the backend only. Sepolia is the default network; set `EXPO_PUBLIC_ENABLED_NETWORKS=sepolia,polygon` or `sepolia,ethereum` only after the corresponding contracts, RPC policy, and compliance review are complete.

Run `npm install` and `npm run start` from this directory. Use EAS Build or native Expo builds for App Store and Play Store packaging. The Reown AppKit adapter signs the exact message returned by `GET /api/auth/nonce`; the app sends `{ address, nonce, signature }` to `POST /api/auth/verify` and stores only the returned bearer token in Expo SecureStore. The app never handles or persists private keys or seed phrases.

Validation commands are `npm run typecheck`, `npm run doctor`, `npm run audit:critical`, and `npm run audit:report`. The current high-severity report is limited to upstream Expo/React Native build-tool dependencies whose automatic fixes require a breaking SDK upgrade; do not run `npm audit fix --force` without a coordinated Expo upgrade. Native pairing still requires a real Reown project ID plus physical or simulator testing on iOS and Android; CI cannot prove wallet-provider behavior.
