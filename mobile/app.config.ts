import type { ExpoConfig } from 'expo/config';

const config: ExpoConfig = {
  name: 'IT Coin',
  slug: 'it-coin',
  version: '1.0.0',
  orientation: 'portrait',
  scheme: 'itcoin',
  userInterfaceStyle: 'dark',
  splash: { backgroundColor: '#090d11' },
  ios: { supportsTablet: true, bundleIdentifier: 'com.itcoin.app' },
  android: { package: 'com.itcoin.app' },
  plugins: ['expo-secure-store'],
  extra: {
    apiUrl: process.env.EXPO_PUBLIC_API_URL,
    webAppUrl: process.env.EXPO_PUBLIC_WEB_APP_URL,
    walletConnectProjectId: process.env.EXPO_PUBLIC_WALLETCONNECT_PROJECT_ID,
    enabledNetworks: process.env.EXPO_PUBLIC_ENABLED_NETWORKS || 'sepolia',
  },
};

export default config;
