export type Timeframe = '1m' | '15m' | '1h' | '1d';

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
  series: Record<Timeframe, number[]>;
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

export interface LimitOrder {
  id: string;
  symbol: string;
  mode: 'buy' | 'sell';
  amount: number; // USD for buy, tokens for sell
  limitPrice: number;
  reservedValue: number;
  status: 'open' | 'filled' | 'cancelled';
  createdAt: number;
  filledAt?: number;
  filledPrice?: number;
}

export interface ActiveFearVote {
  id: string;
  prediction: 'PUMP' | 'CRASH';
  amount: number;
  startPrice: number;
  endsAt: number;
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

export type PrimarySection = 'trade' | 'stocks' | 'defi' | 'forge' | 'rewards' | 'portfolio';

export type TabType =
  | 'exchange'
  | 'wallstreet'
  | 'generator'
  | 'staking'
  | 'lending'
  | 'quest'
  | 'bridge'
  | 'nft'
  | 'paypal'
  | 'portfolio'
  | 'gmail'
  | 'launch';

export type WalletProvider =
  | 'Coinbase Wallet'
  | 'MetaMask'
  | 'Rainbow'
  | 'Trust Wallet'
  | 'Phantom'
  | 'WalletConnect';

export interface WalletState {
  provider: WalletProvider | null;
  address: string | null;
  chainId: number | null;
  isLiveInjected: boolean;
}

export interface LiveTrade {
  id: string;
  symbol: string;
  side: 'buy' | 'sell';
  price: number;
  size: number;
  totalUSD: number;
  timestamp: number;
  source: 'trader' | 'pool';
  handle?: string;
}

export interface CrowdVotePool {
  pumpIT: number;
  crashIT: number;
  voters: number;
}

export type RealtimeStatus = 'connecting' | 'live' | 'reconnecting' | 'offline';

export interface CoinTickDelta {
  symbol: string;
  price: number;
  change24h: number;
  high24h: number;
  low24h: number;
  mcap: number;
  volume: number;
  roll15m?: boolean;
  roll1h?: boolean;
}

export interface OrderBookLevel {
  price: number;
  size: number;
  totalUSD: number;
  depthPct: number;
  hasRestingOrder?: boolean;
}

export interface OrderBookSnapshot {
  symbol: string;
  asks: OrderBookLevel[];
  bids: OrderBookLevel[];
  spreadBps: number;
  imbalancePct: number;
  updatedAt: number;
}

export interface OrderFlowStats {
  symbol: string;
  buyVolUSD: number;
  sellVolUSD: number;
  netDeltaUSD: number;
  buyPct: number;
  tradeCount: number;
}

export interface PriceAlert {
  id: string;
  symbol: string;
  direction: 'above' | 'below';
  targetPrice: number;
  status: 'active' | 'triggered';
  createdAt: number;
  triggeredAt?: number;
}

export type StockSector = 'Technology' | 'Semiconductors' | 'Consumer' | 'Comm Services' | 'Crypto Eq' | 'Broad ETF';

export interface StockAsset {
  symbol: string;
  name: string;
  exchange: 'NASDAQ' | 'NYSE';
  sector: StockSector;
  price: number;
  prevClose: number;
  changePct: number;
  changeAbs: number;
  bid: number;
  ask: number;
  dayHigh: number;
  dayLow: number;
  high52w: number;
  low52w: number;
  volume: number;
  mcapB: number; // Billions USD
  peRatio: number | null;
  dividendYield: number;
  series: Record<Timeframe, number[]>;
  sparkline: number[];
}

export interface StockTickDelta {
  symbol: string;
  price: number;
  changePct: number;
  changeAbs: number;
  bid: number;
  ask: number;
  dayHigh: number;
  dayLow: number;
  volume: number;
  roll15m?: boolean;
  roll1h?: boolean;
}

export interface MarketIndex {
  symbol: string;
  name: string;
  value: number;
  changePct: number;
  changeAbs: number;
  sparkline: number[];
}

export interface SpotRefs {
  ETH: number | null;
  BTC: number | null;
  SOL: number | null;
}
