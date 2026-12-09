# IT Coin mobile client

This is the native Expo/React Native companion for the IT Coin PWA. It reuses the relayer API for health, market data, wallet authentication, PayPal subscription status, permits, and AI automation observability.

## Configure

Create a mobile `.env` with:

```env
EXPO_PUBLIC_API_URL=https://api.example.com
EXPO_PUBLIC_WEB_APP_URL=https://app.example.com
EXPO_PUBLIC_WALLETCONNECT_PROJECT_ID=your-walletconnect-project-id
```

Run `npm install` and `npm run start` from this directory. Use EAS Build or native Expo builds for App Store and Play Store packaging.

The production wallet adapter must use WalletConnect or a platform wallet provider to sign the nonce returned by `GET /api/auth/nonce`. Send the signature to `POST /api/auth/verify`. The mobile app must never handle or persist private keys. The current shell deliberately shows configuration and API readiness without pretending that a wallet is connected.
