import type { ExpoConfig } from 'expo/config';

const config: ExpoConfig = {
  name: 'IT Coin',
  slug: 'it-coin',
  version: '1.0.0',
  orientation: 'portrait',
  scheme: 'itcoin',
  userInterfaceStyle: 'dark',
  ios: { supportsTablet: true, bundleIdentifier: 'com.itcoin.app' },
  android: { package: 'com.itcoin.app' },
  extra: {
    apiUrl: process.env.EXPO_PUBLIC_API_URL,
    webAppUrl: process.env.EXPO_PUBLIC_WEB_APP_URL,
    walletConnectProjectId: process.env.EXPO_PUBLIC_WALLETCONNECT_PROJECT_ID,
  },
};

export default config;
