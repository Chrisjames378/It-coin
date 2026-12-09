export interface EcosystemTreasury {
  deploymentFeeUSD: number;
  tradingFeePct: number;
  accumulatedFeesUSD: number;
  accumulatedFeesIT: number;
  totalCoinsCreated: number;
  autoCreationEnabled: boolean;
}

export interface Coin {
  symbol: string;
  name: string;
  price: number;
  change24h: number;
  high24h: number;
  low24h: number;
  mcap: number;
  holders: number;
  supply: number;
  history: number[];
  volume: number;
  lore: string;
  isUserDeployed?: boolean;
  coingeckoId?: string;
  isLive?: boolean;
  totalTradingFeesGenerated?: number;
}

export interface PortfolioHolding {
  amount: number;
}

export interface StakingPool {
  staked: number;
  reward: number;
}

export interface LendingState {
  depositedIT: number;
  borrowedUSD: number;
}

export interface NFTItem {
  id: number;
  name: string;
  subtitle: string;
  description: string;
  priceIT: number;
  iconName: string;
  colorTheme: 'red' | 'amber' | 'purple' | 'emerald';
  owned: boolean;
}

export interface SubscriptionPlan {
  id: string;
  name: string;
  tierKey: 'Seeker' | 'Master' | 'Syndicate';
  price: number;
  bonusIT: number;
  features: string[];
  popular?: boolean;
}

export interface ToastMessage {
  id: string;
  message: string;
  type: 'success' | 'error' | 'info';
}

export type TabType = 
  | 'exchange' 
  | 'generator' 
  | 'staking' 
  | 'lending' 
  | 'quest' 
  | 'bridge' 
  | 'nft' 
  | 'paypal' 
  | 'portfolio'
  | 'launch';

export type WalletProvider = 'MetaMask' | 'Phantom' | 'WalletConnect';
