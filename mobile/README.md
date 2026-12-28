# IT Coin mobile client

This is the native Expo/React Native companion for the IT Coin PWA. It connects to the shared testnet API for health and wallet authentication.

## Configure

Create a mobile `.env` with:

```env
EXPO_PUBLIC_API_URL=https://api.example.com
EXPO_PUBLIC_WEB_APP_URL=https://app.example.com
EXPO_PUBLIC_WALLETCONNECT_PROJECT_ID=your-reown-project-id
EXPO_PUBLIC_ENABLED_NETWORKS=base-sepolia
EXPO_PUBLIC_IT_CHAIN_ID=84532
```

**Base Sepolia (chain ID 84532) is the only enabled wallet network.** The app deliberately does not accept a build-time list that could enable mainnet or another chain. The backend independently enforces its own chain policy; the mobile setting is not a substitute for server-side checks.

`EXPO_PUBLIC_WALLETCONNECT_PROJECT_ID` is a public Reown AppKit project identifier, not a secret. Keep relayer keys, database credentials, PayPal secrets, Treasury keys, and session secrets on the backend only.

Run `npm install` and `npm run start` from this directory. Use EAS Build or native Expo builds for App Store and Play Store packaging. The Reown AppKit adapter signs the exact message returned by `GET /api/auth/nonce`; the app sends `{ address, nonce, signature }` to `POST /api/auth/verify` and stores only the returned bearer token in Expo SecureStore. On startup, the app validates any saved bearer token with `GET /api/auth/me`; an expired or revoked session is removed from SecureStore. The **Sign out and revoke session** action calls `POST /api/auth/logout` before clearing the local token. If the API is unavailable, local sign-out still clears the device token and reports that server revocation could not be confirmed. The app never handles or persists private keys or seed phrases.

Validation commands are `npm run typecheck`, `npm run doctor`, `npm run audit:critical`, and `npm run audit:report`. Native pairing still requires a real Reown project ID plus physical or simulator testing on iOS and Android; CI cannot prove wallet-provider behavior.
