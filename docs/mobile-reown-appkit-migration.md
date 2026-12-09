# Migrate the IT Coin mobile client to Reown AppKit

This runbook migrates the mobile package from the deprecated `@walletconnect/modal-react-native` package to Reown AppKit. The current repository is in a favorable starting state: `mobile/package.json` declares WalletConnect Modal, but `mobile/App.tsx` does not import or invoke it. The app currently displays configuration status and deliberately does not claim that a wallet is connected.

Reown’s documentation identifies AppKit for React Native as the replacement for WalletConnect Modal. The Expo installation includes a core AppKit package, React Native compatibility and storage packages, and an EVM chain adapter. Reown also requires a project ID from the Reown Dashboard. See the [WalletConnect Modal repository](https://github.com/WalletConnect/modal-react-native) and the [Reown React Native installation guide](https://docs.reown.com/appkit/react-native/core/installation).

## 1. Create a migration branch and capture the baseline

Run these commands from the repository root:

```bash
git checkout -b chore/mobile-reown-appkit
cd mobile
npm ci
npm audit --json > /tmp/mobile-audit-before.json || true
npm exec tsc -- --noEmit
npx expo-doctor
```

Record the current Expo, React Native, Android, and iOS toolchain versions. Do not use `npm audit fix --force` as the migration mechanism. It proposes incompatible Expo and React Native major changes and can produce a lockfile that no longer matches Expo’s supported version matrix.

## 2. Create and configure the Reown project

1. Open the [Reown Dashboard](https://dashboard.reown.com/) and create a project for IT Coin.
2. Register the production web origin and the mobile redirect scheme where the dashboard requests them.
3. Keep development and production project IDs separate if the dashboard supports separate environments.
4. Treat the project ID as public application configuration, not as a private key. Do not place RPC private keys, relayer keys, treasury keys, or session secrets in Expo variables.
5. Use the existing scheme `itcoin` for the native callback unless the dashboard or AppKit configuration requires a different scheme.

For local development, keep the value in an ignored `.env` file:

```env
EXPO_PUBLIC_API_URL=https://api.example.com
EXPO_PUBLIC_WEB_APP_URL=https://app.example.com
EXPO_PUBLIC_WALLETCONNECT_PROJECT_ID=your-reown-project-id
```

The variable name can remain `EXPO_PUBLIC_WALLETCONNECT_PROJECT_ID` during the migration to avoid changing deployment configuration. Rename it to `EXPO_PUBLIC_REOWN_PROJECT_ID` only if all EAS, CI, documentation, and runtime references are updated together.

## 3. Remove the deprecated package and install AppKit dependencies

The repository currently uses the simple shell and already has `viem`. Use the Ethers adapter when you want the smallest AppKit integration without adding Wagmi state management. Run:

```bash
npm uninstall @walletconnect/modal-react-native
npx expo install \
  @reown/appkit-react-native \
  @reown/appkit-ethers-react-native \
  @react-native-async-storage/async-storage \
  react-native-get-random-values \
  react-native-svg \
  @react-native-community/netinfo \
  @walletconnect/react-native-compat \
  react-native-safe-area-context \
  expo-application
```

The compatibility package is still named `@walletconnect/react-native-compat` because it supplies React Native polyfills for the WalletConnect protocol used inside AppKit. It is not the deprecated UI package and should not be removed.

If the product later standardizes on Wagmi, use Reown’s Wagmi adapter instead. That route adds `@reown/appkit-wagmi-react-native`, `wagmi@2.x`, and `@tanstack/react-query`. Do not mix the Ethers and Wagmi adapters casually. Pick one adapter and keep one source of truth for account and chain state.

## 4. Add Expo’s Babel configuration

Reown’s Expo instructions require `unstable_transformImportMeta` for Valtio on Expo SDK 53 and later. Create `mobile/babel.config.js`:

```js
module.exports = function (api) {
  api.cache(true);
  return {
    presets: [["babel-preset-expo", { unstable_transformImportMeta: true }]],
  };
};
```

Restart Metro with a clean cache after adding this file:

```bash
npx expo start --clear
```

Do not add a second Babel preset or manually patch Metro before testing the documented configuration.

## 5. Create a single AppKit configuration module

Create `mobile/AppKitConfig.ts`. Keep initialization in one module so the project ID, supported networks, metadata, adapter, and storage cannot diverge between screens.

The stable structure is:

```ts
import '@walletconnect/react-native-compat';

import { createAppKit } from '@reown/appkit-react-native';
import { EthersAdapter } from '@reown/appkit-ethers-react-native';
import { mainnet, polygon, sepolia } from 'viem/chains';

const projectId = process.env.EXPO_PUBLIC_WALLETCONNECT_PROJECT_ID;
if (!projectId) throw new Error('EXPO_PUBLIC_WALLETCONNECT_PROJECT_ID is required.');

const ethersAdapter = new EthersAdapter();

export const appKit = createAppKit({
  projectId,
  networks: [sepolia, polygon, mainnet],
  defaultNetwork: sepolia,
  adapters: [ethersAdapter],
  metadata: {
    name: 'IT Coin',
    description: 'IT Coin self-custody Web3 mobile client',
    url: process.env.EXPO_PUBLIC_WEB_APP_URL || 'https://app.example.com',
    icons: ['https://app.example.com/icons/icon-192.svg'],
    redirect: {
      native: 'itcoin://',
    },
  },
});
```

Use the exact `networks` and adapter types required by the installed AppKit version. The first import must remain the React Native compatibility import. Start on Sepolia, not mainnet. Add Polygon and Ethereum mainnet only after chain IDs, token addresses, RPC URLs, explorer links, and transaction policy have been verified.

AppKit enables wallet, swap, and on-ramp features by default in its current documentation. Disable features that IT Coin has not reviewed, priced, or legally approved. Do not expose a buy or on-ramp action until the provider, fees, regional restrictions, quote expiry, slippage policy, and transaction signing behavior are tested.

## 6. Mount AppKit in the app shell

Import `AppKitConfig.ts` once from the app entrypoint before rendering wallet controls. Follow the installed AppKit version’s current provider and modal mounting API. The screen should expose an AppKit connect control, account state, chain state, and disconnect action rather than manually recreating the old WalletConnect modal.

The intended screen behavior is:

1. The user taps Connect wallet.
2. AppKit displays supported wallet choices and handles the deep link.
3. The app reads the connected EVM address and chain.
4. The app rejects unsupported chains before authentication or transaction preparation.
5. The app offers Disconnect and can recover from a cancelled or expired deep link.

Do not represent a wallet as connected merely because a project ID exists. The current `App.tsx` status copy should change only after AppKit reports a live account and chain.

## 7. Connect wallet state to the IT Coin authentication API

The backend already exposes a one-time challenge flow:

- `GET /api/auth/nonce?address=0x...` returns `address`, `nonce`, `message`, and `expiresInSeconds`.
- The wallet signs the returned `message`.
- `POST /api/auth/verify` accepts `{ address, nonce, signature }` and returns a seven-day bearer session.
- `GET /api/auth/me` validates the session.

The mobile flow should be:

```ts
const nonceResponse = await fetch(
  `${API_URL}/api/auth/nonce?address=${encodeURIComponent(address)}`,
);
const challenge = await nonceResponse.json() as {
  address: string;
  nonce: string;
  message: string;
};

const signature = await walletProvider.request({
  method: 'personal_sign',
  params: [challenge.message, address],
});

const verifyResponse = await fetch(`${API_URL}/api/auth/verify`, {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({
    address: challenge.address,
    nonce: challenge.nonce,
    signature,
  }),
});
```

Use the provider returned by AppKit’s EVM provider hook or adapter. Do not obtain private keys, seed phrases, or signing material from the provider. Store the returned bearer session only in secure device storage, such as the platform-backed storage recommended by the Expo ecosystem. Do not put the session token in source code, logs, analytics events, or an unencrypted global variable.

The signed message is an authentication challenge, not an ERC-2612 permit. Keep the nonce login flow separate from permit signing. The backend’s exact-message verification and one-time nonce consumption must remain the authority for login.

## 8. Configure deep links and native builds

The existing Expo config already declares `scheme: 'itcoin'`. Confirm that the AppKit metadata redirect uses the same scheme and that the Reown dashboard has the correct redirect configuration.

Build a development client. Expo Go is not a sufficient production pairing test for native wallet links:

```bash
npx expo prebuild --clean
npx expo run:android
npx expo run:ios
```

If the project uses EAS, configure development and production profiles and build with the same bundle identifiers from `app.config.ts`. After any native dependency or Expo SDK change, regenerate native projects and rebuild. Test both cold-start and warm-start deep links.

## 9. Verify the migration in layers

Run static and dependency checks first:

```bash
npm ci
npm exec tsc -- --noEmit
npx expo-doctor
npm audit --audit-level=high
npm ls @walletconnect/modal-react-native
```

The final command should report that the deprecated package is absent. Then test the runtime on physical devices:

- Connect with at least two different EVM wallets.
- Cancel a connection and retry it.
- Return from a wallet while the app is cold-started.
- Switch from Sepolia to an unsupported chain and verify the app blocks login.
- Sign the nonce and confirm `/api/auth/me` returns the same checksum address.
- Reuse the same nonce and confirm the server rejects it.
- Let the session expire or revoke it and confirm protected PayPal requests fail closed.
- Disconnect, reconnect, and verify no stale address is displayed.
- Test Android and iOS release builds, not only development mode.

For every transaction UI, display the active chain, token contract, recipient, amount, deadline, estimated gas, slippage or minimum output, and the wallet’s final confirmation screen. AppKit connection success must never be treated as transaction authorization.

## 10. Remove compatibility code and update release controls

After the new flow passes device tests:

1. Remove the old WalletConnect status-only wording from `App.tsx`.
2. Update `mobile/README.md` to refer to Reown AppKit and the new project ID name if one was chosen.
3. Add the AppKit configuration and Babel file to source control, but keep `.env` files ignored.
4. Update CI to run `npm ci`, TypeScript, `npx expo-doctor`, `npm audit --audit-level=high`, and a lockfile-diff check.
5. Keep a release gate requiring successful Android and iOS development-client tests before native production builds.
6. Save the audit report from before and after migration as CI artifacts when the pipeline supports artifacts.
7. Re-run the root web checks because the mobile lockfile and shared documentation are part of the same repository release.

## 11. Rollback plan

Do not roll back by reintroducing WalletConnect Modal into the production branch after it has been removed. If AppKit integration fails, keep the mobile release disabled, revert the migration branch, and ship the existing configuration-only shell while the issue is diagnosed. The existing web wallet flow and backend wallet authentication remain independent of the mobile UI migration.

A migration is complete when the deprecated package is gone, high-severity audit findings are cleared or have an approved exception, both mobile platforms can connect and return through deep links, the server verifies the wallet nonce, and the app never exposes or stores private keys.

## References

- [1]: https://github.com/WalletConnect/modal-react-native "WalletConnect Modal React Native repository and deprecation notice"
- [2]: https://docs.reown.com/appkit/react-native/core/installation "Reown AppKit React Native installation"
- [3]: https://docs.expo.dev/workflow/upgrading-expo-sdk-walkthrough/ "Expo SDK upgrade walkthrough"
- [4]: https://docs.expo.dev/versions/latest/ "Expo SDK and React Native version reference"
