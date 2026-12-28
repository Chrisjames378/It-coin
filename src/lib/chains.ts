/**
 * Supported IT-Coin EVM networks.
 * Base Sepolia is the only enabled development target by default.
 * Base Mainnet must remain release-gated until the owner explicitly approves launch.
 */
export const IT_CHAINS = {
  baseSepolia: {
    id: 84532,
    hexId: '0x14a34',
    name: 'Base Sepolia',
    nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 },
    rpcUrl: 'https://sepolia.base.org',
    explorerUrl: 'https://sepolia.basescan.org',
    testnet: true,
  },
  base: {
    id: 8453,
    hexId: '0x2105',
    name: 'Base',
    nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 },
    rpcUrl: 'https://mainnet.base.org',
    explorerUrl: 'https://basescan.org',
    testnet: false,
  },
} as const;

export const DEFAULT_IT_CHAIN = IT_CHAINS.baseSepolia;
