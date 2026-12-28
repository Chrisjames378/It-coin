import AsyncStorage from '@react-native-async-storage/async-storage';
import { EthersAdapter } from '@reown/appkit-ethers-react-native';
import { createAppKit, type AppKitConfig } from '@reown/appkit-react-native';
import type { Network, Storage } from '@reown/appkit-common-react-native';
import * as Application from 'expo-application';

const projectId = process.env.EXPO_PUBLIC_WALLETCONNECT_PROJECT_ID?.trim() || '';

const baseSepolia: Network = {
  id: 84532,
  name: 'Base Sepolia',
  nativeCurrency: { name: 'Sepolia Ether', symbol: 'ETH', decimals: 18 },
  rpcUrls: { default: { http: ['https://sepolia.base.org'] } },
  blockExplorers: { default: { name: 'BaseScan', url: 'https://sepolia.basescan.org' } },
  chainNamespace: 'eip155',
  caipNetworkId: 'eip155:84532',
  testnet: true,
};

const sepolia: Network = {
  id: 11155111,
  name: 'Sepolia',
  nativeCurrency: { name: 'Sepolia Ether', symbol: 'ETH', decimals: 18 },
  rpcUrls: { default: { http: ['https://ethereum-sepolia.publicnode.com'] } },
  blockExplorers: { default: { name: 'Etherscan', url: 'https://sepolia.etherscan.io' } },
  chainNamespace: 'eip155',
  caipNetworkId: 'eip155:11155111',
  testnet: true,
};

const polygon: Network = {
  id: 137,
  name: 'Polygon',
  nativeCurrency: { name: 'Polygon', symbol: 'POL', decimals: 18 },
  rpcUrls: { default: { http: ['https://polygon-rpc.com'] } },
  blockExplorers: { default: { name: 'Polygonscan', url: 'https://polygonscan.com' } },
  chainNamespace: 'eip155',
  caipNetworkId: 'eip155:137',
};

const ethereum: Network = {
  id: 1,
  name: 'Ethereum',
  nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 },
  rpcUrls: { default: { http: ['https://ethereum-rpc.publicnode.com'] } },
  blockExplorers: { default: { name: 'Etherscan', url: 'https://etherscan.io' } },
  chainNamespace: 'eip155',
  caipNetworkId: 'eip155:1',
};

const availableNetworks = { 'base-sepolia': baseSepolia, sepolia, polygon, ethereum };
const configuredNetworkNames = (process.env.EXPO_PUBLIC_ENABLED_NETWORKS || 'base-sepolia')
  .split(',')
  .map((value) => value.trim().toLowerCase())
  .filter((value): value is keyof typeof availableNetworks => value in availableNetworks);
const networks = (configuredNetworkNames.length ? configuredNetworkNames : ['base-sepolia'])
  .map((name) => availableNetworks[name as keyof typeof availableNetworks]);

const storage: Storage = {
  async getKeys() {
    return [...await AsyncStorage.getAllKeys()];
  },
  async getEntries<T = unknown>() {
    const keys = await AsyncStorage.getAllKeys();
    const entries = await AsyncStorage.multiGet(keys);
    return entries.map(([key, value]) => [key, value as T]);
  },
  async getItem<T = unknown>(key: string) {
    const value = await AsyncStorage.getItem(key);
    if (value === null) return undefined;
    try {
      return JSON.parse(value) as T;
    } catch {
      return value as T;
    }
  },
  async setItem<T = unknown>(key: string, value: T) {
    await AsyncStorage.setItem(key, typeof value === 'string' ? value : JSON.stringify(value));
  },
  async removeItem(key: string) {
    await AsyncStorage.removeItem(key);
  },
};

export const appKitConfig: AppKitConfig | null = projectId
  ? {
      projectId,
      metadata: {
        name: 'IT Coin',
        description: 'Wallet-first access to the IT Coin platform.',
        url: process.env.EXPO_PUBLIC_WEB_APP_URL || 'https://it-coin.example.com',
        icons: ['https://it-coin.example.com/icon-192.png'],
        redirect: { native: 'itcoin://' },
      },
      adapters: [new EthersAdapter()],
      networks,
      defaultNetwork: baseSepolia,
      storage,
      enableAnalytics: false,
      themeMode: 'dark',
      features: { onramp: false, swaps: false },
      debug: __DEV__,
      logger: __DEV__ ? 'warn' : 'silent',
    }
  : null;

export const appKit = appKitConfig ? createAppKit(appKitConfig) : null;
export const appVersion = Application.nativeApplicationVersion || 'development';
export const enabledNetworks = networks;
export const walletProjectIdConfigured = Boolean(projectId);
