import { useState, useEffect, useCallback, useRef } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  Coin,
  CoinTickDelta,
  CrowdVotePool,
  LiveTrade,
  PortfolioHolding,
  StakingPool,
  LendingState,
  NFTItem,
  SubscriptionPlan,
  ToastMessage,
  TabType,
  PrimarySection,
  EcosystemTreasury,
  WalletState,
  LimitOrder,
  ActiveFearVote,
  Timeframe,
  OrderBookSnapshot,
  OrderFlowStats,
  PriceAlert,
  StockAsset,
  StockTickDelta,
  MarketIndex,
  SpotRefs,
} from './types';
import {
  auth,
  db,
  clearGmailAccessToken,
  connectGmailAccount,
  getGmailAccessToken,
  handleFirestoreError,
  isGoogleSignInInProgress,
  isVerifiedAdminAccount,
  OperationType,
  signInWithGoogle,
  signOutAccount,
  testFirestoreConnection,
} from './firebase';
import { useRealtimeMarket } from './hooks/useRealtimeMarket';
import { toggleAudioMute, playTradeChime } from './utils/audio';
import { generateInitialSeries, roundPrice } from './utils/marketData';
import { getConfiguredAdminAddress } from './web3/baseMainnet';
import { loadSavedProtonMail, saveProtonMail } from './config/email';

import { Header } from './components/Header';
import { TickerTape } from './components/TickerTape';
import { SubNav, SubNavItem } from './components/SubNav';
import { ToastContainer } from './components/Toast';
import { WalletModal } from './components/WalletModal';
import { FearVoteModal } from './components/FearVoteModal';
import { CommandPalette } from './components/CommandPalette';

import { TerminalTab } from './components/TerminalTab';
import { WallStreetTab } from './components/WallStreetTab';
import { ForgeTab } from './components/ForgeTab';
import { StakingTab } from './components/StakingTab';
import { LendingTab } from './components/LendingTab';
import { QuestTab } from './components/QuestTab';
import { BridgeTab } from './components/BridgeTab';
import { NftTab } from './components/NftTab';
import { PaypalTab } from './components/PaypalTab';
import { PortfolioTab } from './components/PortfolioTab';
import { GmailAccountsTab } from './components/GmailAccountsTab';
import { LaunchHubTab } from './components/LaunchHubTab';

const DEFAULT_TREASURY: EcosystemTreasury = {
  deploymentFeeUSD: 25.0,
  tradingFeePct: 0.5,
  accumulatedFeesUSD: 185.5,
  accumulatedFeesIT: 420.0,
  totalCoinsCreated: 3,
  autoCreationEnabled: true,
};

const DEFAULT_PORTFOLIO: Record<string, PortfolioHolding> = {
  IT: { amount: 1500 },
  GEORGIE: { amount: 300 },
};

const DEFAULT_STAKING: { IT: StakingPool; USD: StakingPool } = {
  IT: { staked: 0, reward: 0 },
  USD: { staked: 0, reward: 0 },
};

const DEFAULT_LENDING: LendingState = {
  depositedIT: 0,
  borrowedUSD: 0,
};

const DEFAULT_NFTS: NFTItem[] = [
  {
    id: 1,
    name: "Georgie's Red Balloon",
    subtitle: 'Artifact #001',
    description: 'Grants a real +5% staking yield boost across both IT and USD vaults.',
    priceIT: 250,
    iconName: 'balloon',
    colorTheme: 'red',
    owned: false,
  },
  {
    id: 2,
    name: "Bill's Silver Bicycle",
    subtitle: 'Artifact #002',
    description: 'Waives the 0.1% relayer gas fee on cross-chain bridge transfers.',
    priceIT: 500,
    iconName: 'bicycle',
    colorTheme: 'amber',
    owned: false,
  },
  {
    id: 3,
    name: 'Black Spot Photo Album',
    subtitle: 'Artifact #003',
    description: 'Historical ecosystem archive documenting 27-year liquidity cycles.',
    priceIT: 1000,
    iconName: 'book',
    colorTheme: 'purple',
    owned: false,
  },
  {
    id: 4,
    name: 'Neibolt Street Key',
    subtitle: 'Artifact #004',
    description: 'Completes the collection to unlock a +25% staking vault yield multiplier.',
    priceIT: 2500,
    iconName: 'key',
    colorTheme: 'emerald',
    owned: false,
  },
];

function createDefaultCoins(): Coin[] {
  const specs = [
    {
      symbol: 'IT',
      name: 'It Coin',
      price: 6.66,
      change24h: 1.4,
      supply: 10_000_000,
      holders: 1420,
      volume: 124500,
      lore: 'Official $IT token prepared for Base Mainnet (8453)',
    },
    {
      symbol: 'GEORGIE',
      name: 'Georgie Paper Boat',
      price: 2.15,
      change24h: 4.2,
      supply: 10_000_000,
      holders: 890,
      volume: 48200,
      lore: 'Community ecosystem token paired against IT liquidity pools.',
    },
    {
      symbol: 'BARRENS',
      name: 'Derry Barrens Token',
      price: 0.85,
      change24h: -1.8,
      supply: 10_000_000,
      holders: 430,
      volume: 19400,
      lore: 'Governance reserve token backing community initiatives.',
    },
  ];

  return specs.map((s) => {
    const series = generateInitialSeries(s.symbol, s.price, s.change24h);
    return {
      symbol: s.symbol,
      name: s.name,
      price: s.price,
      change24h: s.change24h,
      high24h: Math.max(...series['1d']),
      low24h: Math.min(...series['1d']),
      mcap: Math.round(s.price * s.supply),
      holders: s.holders,
      supply: s.supply,
      history: series['1m'],
      series,
      volume: s.volume,
      lore: s.lore,
    };
  });
}

const DEFI_SUBNAV: SubNavItem[] = [
  { id: 'staking', label: 'Staking' },
  { id: 'lending', label: 'Lending' },
  { id: 'bridge', label: 'Bridge' },
];

const FORGE_SUBNAV: SubNavItem[] = [
  { id: 'generator', label: 'Token Forge' },
  { id: 'launch', label: 'Launch Hub' },
];

const REWARDS_SUBNAV: SubNavItem[] = [
  { id: 'nft', label: 'NFTs' },
  { id: 'quest', label: 'Quests' },
  { id: 'paypal', label: 'VIP Plans' },
];

const PORTFOLIO_SUBNAV: SubNavItem[] = [
  { id: 'portfolio', label: 'Overview' },
  { id: 'gmail', label: 'Email & Accounts' },
];

function sectionForTab(tab: TabType): PrimarySection {
  if (tab === 'exchange') return 'trade';
  if (tab === 'wallstreet') return 'stocks';
  if (tab === 'staking' || tab === 'lending' || tab === 'bridge') return 'defi';
  if (tab === 'generator' || tab === 'launch') return 'forge';
  if (tab === 'nft' || tab === 'quest' || tab === 'paypal') return 'rewards';
  return 'portfolio';
}

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function ensureCoinSeries(coin: Coin): Coin {
  if (coin.series && coin.series['1m'] && coin.series['15m'] && coin.series['1h'] && coin.series['1d']) {
    return coin;
  }
  const series = generateInitialSeries(coin.symbol, coin.price, coin.change24h);
  return { ...coin, series, history: series['1m'] };
}

export default function App() {
  const [currentTab, setCurrentTab] = useState<TabType>('exchange');
  const [selectedSymbol, setSelectedSymbol] = useState<string>('IT');
  const [selectedStockSymbol, setSelectedStockSymbol] = useState<string>('NVDA');
  const [audioEnabled, setAudioEnabled] = useState<boolean>(true);

  // Firebase Auth & in-memory Gmail token state (token NEVER stored in localStorage)
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [hasAdminDoc, setHasAdminDoc] = useState<boolean>(false);
  const [gmailToken, setGmailToken] = useState<string | null>(() => getGmailAccessToken());
  const [protonEmail, setProtonEmail] = useState<string>(() => loadSavedProtonMail());
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState<boolean>(false);
  const [autoDraftDigest, setAutoDraftDigest] = useState<boolean>(false);

  const configuredAdmin = getConfiguredAdminAddress();
  const isVerifiedAdmin = isVerifiedAdminAccount(authUser, hasAdminDoc);

  // Real-time WebSocket stream state (Crypto + Wall St. Equities)
  const [recentTrades, setRecentTrades] = useState<LiveTrade[]>([]);
  const [recentStockTrades, setRecentStockTrades] = useState<LiveTrade[]>([]);
  const [stocks, setStocks] = useState<StockAsset[]>([]);
  const [indices, setIndices] = useState<MarketIndex[]>([]);
  const [orderBooks, setOrderBooks] = useState<Record<string, OrderBookSnapshot>>({});
  const [stockOrderBooks, setStockOrderBooks] = useState<Record<string, OrderBookSnapshot>>({});
  const [orderFlow, setOrderFlow] = useState<Record<string, OrderFlowStats>>({});
  const [stockOrderFlow, setStockOrderFlow] = useState<Record<string, OrderFlowStats>>({});
  const [crowdVotes, setCrowdVotes] = useState<CrowdVotePool>({ pumpIT: 1250, crashIT: 840, voters: 14 });
  const [ethSpotUSD, setEthSpotUSD] = useState<number | null>(null);
  const [spotRefs, setSpotRefs] = useState<SpotRefs>({ ETH: null, BTC: null, SOL: null });
  const [priceFlashes, setPriceFlashes] = useState<Record<string, 'up' | 'down' | undefined>>({});
  const [watchlist, setWatchlist] = useState<string[]>(() =>
    loadJson<string[]>('it_coin_watchlist', ['NVDA', 'AAPL', 'COIN', 'SPY'])
  );

  // Full persisted client state
  const [userUSD, setUserUSD] = useState<number>(() => loadJson<number>('it_coin_user_usd', 10000.0));
  const [treasury, setTreasury] = useState<EcosystemTreasury>(() =>
    loadJson<EcosystemTreasury>('it_coin_treasury', DEFAULT_TREASURY)
  );
  const [coins, setCoins] = useState<Coin[]>(() => {
    const saved = loadJson<Coin[] | null>('it_coin_market_coins', null);
    if (Array.isArray(saved) && saved.length > 0) return saved.map(ensureCoinSeries);
    return createDefaultCoins();
  });
  const [portfolio, setPortfolio] = useState<Record<string, PortfolioHolding>>(() =>
    loadJson<Record<string, PortfolioHolding>>('it_coin_portfolio', DEFAULT_PORTFOLIO)
  );
  const [stakingData, setStakingData] = useState<{ IT: StakingPool; USD: StakingPool }>(() =>
    loadJson('it_coin_staking', DEFAULT_STAKING)
  );
  const [lendingData, setLendingData] = useState<LendingState>(() =>
    loadJson('it_coin_lending', DEFAULT_LENDING)
  );
  const [nfts, setNfts] = useState<NFTItem[]>(() => {
    const ownedIds = loadJson<number[]>('it_coin_owned_nfts', []);
    return DEFAULT_NFTS.map((n) => ({ ...n, owned: ownedIds.includes(n.id) }));
  });
  const [activeSubscription, setActiveSubscription] = useState<string | null>(() =>
    loadJson<string | null>('it_coin_subscription', null)
  );
  const [limitOrders, setLimitOrders] = useState<LimitOrder[]>(() =>
    loadJson<LimitOrder[]>('it_coin_limit_orders', [])
  );
  const [priceAlerts, setPriceAlerts] = useState<PriceAlert[]>(() =>
    loadJson<PriceAlert[]>('it_coin_price_alerts', [])
  );
  const [activeFearVote, setActiveFearVote] = useState<ActiveFearVote | null>(() =>
    loadJson<ActiveFearVote | null>('it_coin_fear_vote', null)
  );

  const [walletState, setWalletState] = useState<WalletState>({
    provider: null,
    address: null,
    chainId: null,
    isLiveInjected: false,
  });

  const [isWalletModalOpen, setIsWalletModalOpen] = useState<boolean>(false);
  const [isFearVoteModalOpen, setIsFearVoteModalOpen] = useState<boolean>(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  // Refs for real-time callbacks (prevent stale closures & echo loops)
  const limitOrdersRef = useRef(limitOrders);
  limitOrdersRef.current = limitOrders;
  const priceAlertsRef = useRef(priceAlerts);
  priceAlertsRef.current = priceAlerts;
  const activeFearVoteRef = useRef(activeFearVote);
  activeFearVoteRef.current = activeFearVote;
  const nftsRef = useRef(nfts);
  nftsRef.current = nfts;
  const authUserRef = useRef(authUser);
  authUserRef.current = authUser;
  const treasuryFeePctRef = useRef(treasury.tradingFeePct);
  treasuryFeePctRef.current = treasury.tradingFeePct;
  const sendEventRef = useRef<(payload: Record<string, unknown>) => boolean>(() => false);
  const cloudHydratedRef = useRef(false);
  const isRemoteTreasuryRef = useRef(false);
  const flashTimerRef = useRef<number | null>(null);
  const saveTimerRef = useRef<number | null>(null);

  const showToast = useCallback((message: string, type: 'success' | 'error' | 'info' = 'success') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-4), { id, message, type }]);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const triggerFlashes = useCallback((flashes: Record<string, 'up' | 'down' | undefined>) => {
    if (Object.keys(flashes).length === 0) return;
    setPriceFlashes(flashes);
    if (flashTimerRef.current) window.clearTimeout(flashTimerRef.current);
    flashTimerRef.current = window.setTimeout(() => setPriceFlashes({}), 700);
  }, []);

  // Process open Limit Orders & active Fear Vote resolution against latest authoritative market prices
  const evaluateTriggers = useCallback(
    (updatedCoins: Coin[]) => {
      const currentOrders = limitOrdersRef.current;
      const triggered = currentOrders.filter((order) => {
        if (order.status !== 'open') return false;
        const c = updatedCoins.find((item) => item.symbol === order.symbol);
        if (!c) return false;
        return order.mode === 'buy'
          ? c.price <= order.limitPrice
          : c.price >= order.limitPrice;
      });

      if (triggered.length > 0) {
        const filledMap = new Map<string, number>();
        let totalAddedUSD = 0;
        let totalFeeUSD = 0;
        const tokenAdditions: Record<string, number> = {};
        const feePct = treasuryFeePctRef.current;

        triggered.forEach((order) => {
          const c = updatedCoins.find((item) => item.symbol === order.symbol)!;
          filledMap.set(order.id, c.price);
          if (order.mode === 'buy') {
            const tokensBought = order.reservedValue / c.price;
            tokenAdditions[order.symbol] = (tokenAdditions[order.symbol] || 0) + tokensBought;
            totalFeeUSD += order.reservedValue * (feePct / 100);
            showToast(
              `Limit Buy filled: ${tokensBought.toFixed(2)} ${order.symbol} @ $${c.price.toFixed(c.price < 1 ? 4 : 2)}.`,
              'success'
            );
          } else {
            const proceeds = order.reservedValue * c.price;
            totalAddedUSD += proceeds;
            totalFeeUSD += proceeds * (feePct / 100);
            showToast(
              `Limit Sell filled: ${order.reservedValue.toFixed(2)} ${order.symbol} for $${proceeds.toFixed(2)}.`,
              'success'
            );
          }
        });

        if (Object.keys(tokenAdditions).length > 0) {
          setPortfolio((prev) => {
            const next = { ...prev };
            for (const sym of Object.keys(tokenAdditions)) {
              next[sym] = { amount: (next[sym]?.amount || 0) + tokenAdditions[sym] };
            }
            return next;
          });
        }
        if (totalAddedUSD > 0) setUserUSD((prev) => prev + totalAddedUSD);
        if (totalFeeUSD > 0) {
          setTreasury((prev) => ({ ...prev, accumulatedFeesUSD: prev.accumulatedFeesUSD + totalFeeUSD }));
        }
        setLimitOrders((prev) =>
          prev.map((o) =>
            filledMap.has(o.id)
              ? { ...o, status: 'filled', filledAt: Date.now(), filledPrice: filledMap.get(o.id) }
              : o
          )
        );

        const u = authUserRef.current;
        triggered.forEach((order) => {
          sendEventRef.current({ type: 'order:cancel', orderId: order.id });
          if (u && u.emailVerified) {
            updateDoc(doc(db, 'users', u.uid, 'limitOrders', order.id), {
              status: 'filled',
              updatedAt: serverTimestamp(),
            }).catch(() => {});
          }
        });
        playTradeChime();
      }

      // Evaluate real-time price alerts on every authoritative price update
      const currentAlerts = priceAlertsRef.current;
      const triggeredAlerts = currentAlerts.filter((alert) => {
        if (alert.status !== 'active') return false;
        const c = updatedCoins.find((item) => item.symbol === alert.symbol);
        if (!c) return false;
        return alert.direction === 'above'
          ? c.price >= alert.targetPrice
          : c.price <= alert.targetPrice;
      });

      if (triggeredAlerts.length > 0) {
        const triggeredIds = new Set(triggeredAlerts.map((a) => a.id));
        const now = Date.now();
        setPriceAlerts((prev) =>
          prev.map((a) =>
            triggeredIds.has(a.id) ? { ...a, status: 'triggered', triggeredAt: now } : a
          )
        );
        triggeredAlerts.forEach((alert) => {
          const c = updatedCoins.find((item) => item.symbol === alert.symbol)!;
          const dirLabel = alert.direction === 'above' ? 'above' : 'below';
          const msg = `Alert: ${alert.symbol} crossed ${dirLabel} $${alert.targetPrice.toFixed(alert.targetPrice < 1 ? 4 : 2)} (now $${c.price.toFixed(c.price < 1 ? 4 : 2)}).`;
          showToast(msg, 'info');
          if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
            try {
              new Notification(`IT Coin Price Alert · ${alert.symbol}`, { body: msg });
            } catch {
              // ignore notification error in sandboxed iframes
            }
          }
        });
        playTradeChime();
      }

      const vote = activeFearVoteRef.current;
      if (vote && Date.now() >= vote.endsAt) {
        const itCoin = updatedCoins.find((c) => c.symbol === 'IT');
        const endPrice = itCoin?.price ?? vote.startPrice;
        const won =
          (vote.prediction === 'PUMP' && endPrice >= vote.startPrice) ||
          (vote.prediction === 'CRASH' && endPrice < vote.startPrice);
        setActiveFearVote(null);
        if (won) {
          const payout = vote.amount * 2;
          setPortfolio((prev) => ({
            ...prev,
            IT: { amount: (prev.IT?.amount || 0) + payout },
          }));
          playTradeChime();
          showToast(`Prediction ${vote.prediction} won! +${payout.toFixed(2)} IT credited.`, 'success');
        } else {
          showToast(
            `Prediction ${vote.prediction} missed ($${vote.startPrice.toFixed(2)} -> $${endPrice.toFixed(2)}).`,
            'info'
          );
        }
      }
    },
    [showToast]
  );

  // Merge minimal delta updates from WebSocket server cleanly
  const applyCoinDeltas = useCallback(
    (deltas: CoinTickDelta[]) => {
      if (deltas.length === 0) return;
      const flashMap: Record<string, 'up' | 'down' | undefined> = {};

      setCoins((prev) => {
        const next = prev.map((coin) => {
          const delta = deltas.find((d) => d.symbol === coin.symbol);
          if (!delta) return coin;
          if (delta.price > coin.price) flashMap[coin.symbol] = 'up';
          else if (delta.price < coin.price) flashMap[coin.symbol] = 'down';

          const ensured = ensureCoinSeries(coin);
          const next1m = [...ensured.series['1m'].slice(-23), delta.price];
          const nextSeries: Record<Timeframe, number[]> = {
            '1m': next1m,
            '15m': delta.roll15m
              ? [...ensured.series['15m'].slice(-27), delta.price]
              : [...ensured.series['15m'].slice(0, -1), delta.price],
            '1h': delta.roll1h
              ? [...ensured.series['1h'].slice(-23), delta.price]
              : [...ensured.series['1h'].slice(0, -1), delta.price],
            '1d': [...ensured.series['1d'].slice(0, -1), delta.price],
          };

          return {
            ...ensured,
            price: delta.price,
            change24h: delta.change24h,
            high24h: delta.high24h,
            low24h: delta.low24h,
            mcap: delta.mcap,
            volume: delta.volume,
            history: next1m,
            series: nextSeries,
          };
        });

        // Schedule trigger evaluation outside pure state updater
        queueMicrotask(() => evaluateTriggers(next));
        return next;
      });

      triggerFlashes(flashMap);
    },
    [evaluateTriggers, triggerFlashes]
  );

  // Evaluate Wall St. equity limit orders & price alerts on every live stock tick
  const evaluateStockTriggers = useCallback(
    (updatedStocks: StockAsset[]) => {
      const currentOrders = limitOrdersRef.current;
      const triggered = currentOrders.filter((order) => {
        if (order.status !== 'open') return false;
        const st = updatedStocks.find((item) => item.symbol === order.symbol);
        if (!st) return false;
        return order.mode === 'buy'
          ? st.ask <= order.limitPrice
          : st.bid >= order.limitPrice;
      });

      if (triggered.length > 0) {
        const filledMap = new Map<string, number>();
        let totalAddedUSD = 0;
        const shareAdditions: Record<string, number> = {};

        triggered.forEach((order) => {
          const st = updatedStocks.find((item) => item.symbol === order.symbol)!;
          const fillPrice = order.mode === 'buy' ? st.ask : st.bid;
          filledMap.set(order.id, fillPrice);
          if (order.mode === 'buy') {
            const sharesBought = order.reservedValue / fillPrice;
            shareAdditions[order.symbol] = (shareAdditions[order.symbol] || 0) + sharesBought;
            showToast(
              `Wall St. Limit Buy filled: ${sharesBought.toFixed(4)} ${order.symbol} @ $${fillPrice.toFixed(2)}.`,
              'success'
            );
          } else {
            const proceeds = order.reservedValue * fillPrice;
            totalAddedUSD += proceeds;
            showToast(
              `Wall St. Limit Sell filled: ${order.reservedValue.toFixed(4)} ${order.symbol} for $${proceeds.toFixed(2)}.`,
              'success'
            );
          }
        });

        if (Object.keys(shareAdditions).length > 0) {
          setPortfolio((prev) => {
            const next = { ...prev };
            for (const sym of Object.keys(shareAdditions)) {
              next[sym] = { amount: (next[sym]?.amount || 0) + shareAdditions[sym] };
            }
            return next;
          });
        }
        if (totalAddedUSD > 0) setUserUSD((prev) => prev + totalAddedUSD);
        setLimitOrders((prev) =>
          prev.map((o) =>
            filledMap.has(o.id)
              ? { ...o, status: 'filled', filledAt: Date.now(), filledPrice: filledMap.get(o.id) }
              : o
          )
        );
        const u = authUserRef.current;
        triggered.forEach((order) => {
          sendEventRef.current({ type: 'order:cancel', orderId: order.id });
          if (u && u.emailVerified) {
            updateDoc(doc(db, 'users', u.uid, 'limitOrders', order.id), {
              status: 'filled',
              updatedAt: serverTimestamp(),
            }).catch(() => {});
          }
        });
        playTradeChime();
      }

      const currentAlerts = priceAlertsRef.current;
      const triggeredAlerts = currentAlerts.filter((alert) => {
        if (alert.status !== 'active') return false;
        const st = updatedStocks.find((item) => item.symbol === alert.symbol);
        if (!st) return false;
        return alert.direction === 'above'
          ? st.price >= alert.targetPrice
          : st.price <= alert.targetPrice;
      });

      if (triggeredAlerts.length > 0) {
        const ids = new Set(triggeredAlerts.map((a) => a.id));
        const now = Date.now();
        setPriceAlerts((prev) =>
          prev.map((a) => (ids.has(a.id) ? { ...a, status: 'triggered', triggeredAt: now } : a))
        );
        triggeredAlerts.forEach((alert) => {
          const st = updatedStocks.find((item) => item.symbol === alert.symbol)!;
          const msg = `Wall St. Alert: ${alert.symbol} crossed ${alert.direction} $${alert.targetPrice.toFixed(2)} (now $${st.price.toFixed(2)}).`;
          showToast(msg, 'info');
          if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
            try {
              new Notification(`Wall St. Alert · ${alert.symbol}`, { body: msg });
            } catch {
              // ignore notification error in sandboxed iframes
            }
          }
        });
        playTradeChime();
      }
    },
    [showToast]
  );

  const applyStockDeltas = useCallback(
    (deltas: StockTickDelta[]) => {
      if (deltas.length === 0) return;
      const flashMap: Record<string, 'up' | 'down' | undefined> = {};

      setStocks((prev) => {
        if (prev.length === 0) return prev;
        const next = prev.map((stock) => {
          const d = deltas.find((item) => item.symbol === stock.symbol);
          if (!d) return stock;
          if (d.price > stock.price) flashMap[stock.symbol] = 'up';
          else if (d.price < stock.price) flashMap[stock.symbol] = 'down';

          const next1m = [...stock.series['1m'].slice(-23), d.price];
          const nextSeries: Record<Timeframe, number[]> = {
            '1m': next1m,
            '15m': d.roll15m ? [...stock.series['15m'].slice(-27), d.price] : [...stock.series['15m'].slice(0, -1), d.price],
            '1h': d.roll1h ? [...stock.series['1h'].slice(-23), d.price] : [...stock.series['1h'].slice(0, -1), d.price],
            '1d': [...stock.series['1d'].slice(0, -1), d.price],
          };

          return {
            ...stock,
            price: d.price,
            changePct: d.changePct,
            changeAbs: d.changeAbs,
            bid: d.bid,
            ask: d.ask,
            dayHigh: d.dayHigh,
            dayLow: d.dayLow,
            volume: d.volume,
            series: nextSeries,
            sparkline: [...stock.sparkline.slice(-19), d.price],
          };
        });
        queueMicrotask(() => evaluateStockTriggers(next));
        return next;
      });

      triggerFlashes(flashMap);
    },
    [evaluateStockTriggers, triggerFlashes]
  );

  // Real-Time WebSocket Client Connection (Crypto + Wall St. Equities + Indices + Order Books)
  const {
    status: realtimeStatus,
    transport: realtimeTransport,
    activeTraders,
    activeHandles,
    latencyMs,
    queuedCount,
    seq: realtimeSeq,
    resyncCount,
    sendEvent,
    reconnect,
    forceSync,
  } = useRealtimeMarket({
    onInit: ({
      coins: serverCoins,
      stocks: serverStocks,
      indices: serverIndices,
      recentTrades: initTrades,
      recentStockTrades: initStockTrades,
      orderBooks: initBooks,
      stockOrderBooks: initStockBooks,
      orderFlow: initFlow,
      stockOrderFlow: initStockFlow,
      crowdVotes: initPool,
      ethSpotUSD: eth,
      spotRefs: refs,
    }) => {
      if (serverCoins.length > 0) {
        setCoins((prev) => {
          const bySym = new Map<string, Coin>();
          serverCoins.forEach((c) => bySym.set(c.symbol, ensureCoinSeries(c)));
          prev.forEach((local) => {
            if (!bySym.has(local.symbol) && local.isUserDeployed) bySym.set(local.symbol, local);
          });
          return Array.from(bySym.values());
        });
      }
      if (serverStocks.length > 0) setStocks(serverStocks);
      if (serverIndices.length > 0) setIndices(serverIndices);
      if (initTrades.length > 0) setRecentTrades(initTrades);
      if (initStockTrades.length > 0) setRecentStockTrades(initStockTrades);
      if (initBooks && Object.keys(initBooks).length > 0) setOrderBooks(initBooks);
      if (initStockBooks && Object.keys(initStockBooks).length > 0) setStockOrderBooks(initStockBooks);
      if (initFlow && Object.keys(initFlow).length > 0) setOrderFlow(initFlow);
      if (initStockFlow && Object.keys(initStockFlow).length > 0) setStockOrderFlow(initStockFlow);
      if (initPool) setCrowdVotes(initPool);
      if (eth !== null) setEthSpotUSD(eth);
      if (refs) setSpotRefs((prev) => ({ ETH: refs.ETH ?? prev.ETH, BTC: refs.BTC ?? prev.BTC, SOL: refs.SOL ?? prev.SOL }));
    },
    onTick: ({
      deltas,
      stockDeltas,
      indices: nextIndices,
      orderBooks: nextBooks,
      stockOrderBooks: nextStockBooks,
      orderFlow: nextFlow,
      stockOrderFlow: nextStockFlow,
      ethSpotUSD: eth,
      spotRefs: refs,
      poolTrade,
      stockPoolTrade,
    }) => {
      applyCoinDeltas(deltas);
      applyStockDeltas(stockDeltas);
      if (nextIndices && nextIndices.length > 0) setIndices(nextIndices);
      if (nextBooks && Object.keys(nextBooks).length > 0) {
        setOrderBooks((prev) => ({ ...prev, ...nextBooks }));
      }
      if (nextStockBooks && Object.keys(nextStockBooks).length > 0) {
        setStockOrderBooks((prev) => ({ ...prev, ...nextStockBooks }));
      }
      if (nextFlow && Object.keys(nextFlow).length > 0) {
        setOrderFlow((prev) => ({ ...prev, ...nextFlow }));
      }
      if (nextStockFlow && Object.keys(nextStockFlow).length > 0) {
        setStockOrderFlow((prev) => ({ ...prev, ...nextStockFlow }));
      }
      if (eth !== null) setEthSpotUSD(eth);
      if (refs) setSpotRefs((prev) => ({ ETH: refs.ETH ?? prev.ETH, BTC: refs.BTC ?? prev.BTC, SOL: refs.SOL ?? prev.SOL }));
      if (poolTrade) {
        setRecentTrades((prev) => {
          if (prev.some((t) => t.id === poolTrade.id)) return prev;
          return [poolTrade, ...prev].slice(0, 40);
        });
      }
      if (stockPoolTrade) {
        setRecentStockTrades((prev) => {
          if (prev.some((t) => t.id === stockPoolTrade.id)) return prev;
          return [stockPoolTrade, ...prev].slice(0, 40);
        });
      }
    },
    onTradeExecuted: ({ trade, coinDelta, orderBook: nextBook, orderFlow: nextFlow }) => {
      setRecentTrades((prev) => {
        if (prev.some((t) => t.id === trade.id)) return prev;
        return [trade, ...prev].slice(0, 40);
      });
      if (nextBook) {
        setOrderBooks((prev) => ({ ...prev, [nextBook.symbol]: nextBook }));
      }
      if (nextFlow && Object.keys(nextFlow).length > 0) {
        setOrderFlow((prev) => ({ ...prev, ...nextFlow }));
      }
      if (coinDelta) applyCoinDeltas([coinDelta]);
    },
    onStockTradeExecuted: ({ trade, stockDelta, orderBook: nextBook, stockOrderFlow: nextFlow }) => {
      setRecentStockTrades((prev) => {
        if (prev.some((t) => t.id === trade.id)) return prev;
        return [trade, ...prev].slice(0, 40);
      });
      if (nextBook) {
        setStockOrderBooks((prev) => ({ ...prev, [nextBook.symbol]: nextBook }));
      }
      if (nextFlow && Object.keys(nextFlow).length > 0) {
        setStockOrderFlow((prev) => ({ ...prev, ...nextFlow }));
      }
      if (stockDelta) applyStockDeltas([stockDelta]);
    },
    onOrderBookUpdate: (symbol, nextBook, assetType) => {
      if (assetType === 'stock') {
        setStockOrderBooks((prev) => ({ ...prev, [symbol]: nextBook }));
      } else {
        setOrderBooks((prev) => ({ ...prev, [symbol]: nextBook }));
      }
    },
    onCoinListed: (newCoin, initialBook) => {
      setCoins((prev) => {
        if (prev.some((c) => c.symbol === newCoin.symbol)) return prev;
        showToast(`Live listing: ${newCoin.symbol} (${newCoin.name}) just launched.`, 'info');
        return [...prev, ensureCoinSeries(newCoin)];
      });
      if (initialBook) {
        setOrderBooks((prev) => ({ ...prev, [initialBook.symbol]: initialBook }));
      }
    },
    onCrowdVotes: (pool) => {
      setCrowdVotes(pool);
    },
  });
  sendEventRef.current = sendEvent;

  // Broadcast authenticated trader handle to live presence & trade tape
  useEffect(() => {
    if (realtimeStatus !== 'live' || !authUser) return;
    const raw = (authUser.displayName?.split(' ')[0] || authUser.email?.split('@')[0] || '')
      .replace(/[^a-zA-Z0-9_\-]/g, '')
      .slice(0, 20);
    if (raw.length >= 2) {
      sendEvent({ type: 'presence:identify', handle: raw });
    }
  }, [realtimeStatus, authUser, sendEvent]);

  // Light local staking reward accrual (synced to cloud via debounced save)
  useEffect(() => {
    const t = window.setInterval(() => {
      const owned = nftsRef.current.filter((n) => n.owned).map((n) => n.id);
      const boostPct = owned.length === DEFAULT_NFTS.length ? 25 : owned.includes(1) ? 5 : 0;
      const mult = 1 + boostPct / 100;
      setStakingData((prev) => {
        if (prev.IT.staked <= 0 && prev.USD.staked <= 0) return prev;
        return {
          IT: {
            ...prev.IT,
            reward: prev.IT.staked > 0 ? prev.IT.reward + prev.IT.staked * 0.0018 * mult : prev.IT.reward,
          },
          USD: {
            ...prev.USD,
            reward: prev.USD.staked > 0 ? prev.USD.reward + prev.USD.staked * 0.0009 * mult : prev.USD.reward,
          },
        };
      });
    }, 3000);
    return () => window.clearInterval(t);
  }, []);

  // Compute active NFT boosts
  const ownedNftIds = nfts.filter((n) => n.owned).map((n) => n.id);
  const hasFullNftSet = ownedNftIds.length === DEFAULT_NFTS.length;
  const nftBoostPct = hasFullNftSet ? 25 : ownedNftIds.includes(1) ? 5 : 0;
  const hasZeroBridgeFee = ownedNftIds.includes(2);

  // Startup Firestore connectivity check + Auth state listener
  useEffect(() => {
    void testFirestoreConnection();

    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setAuthUser(user);
      setHasAdminDoc(false);
      cloudHydratedRef.current = false;

      if (!user) {
        if (!isGoogleSignInInProgress()) {
          clearGmailAccessToken();
          setGmailToken(null);
        }
        setAuthReady(true);
        return;
      }

      try {
        let adminDocExists = false;
        if (user.emailVerified) {
          const adminSnap = await getDoc(doc(db, 'admins', user.uid));
          adminDocExists = adminSnap.exists();
          setHasAdminDoc(adminDocExists);
        }

        if (user.emailVerified && user.email) {
          const userRef = doc(db, 'users', user.uid);
          const profileSnap = await getDoc(userRef);
          if (!profileSnap.exists()) {
            await setDoc(userRef, {
              uid: user.uid,
              displayName: (user.displayName || user.email.split('@')[0]).slice(0, 80),
              email: user.email,
              updatedAt: serverTimestamp(),
            });
          }

          const stateRef = doc(db, 'users', user.uid, 'state', 'account');
          const stateSnap = await getDoc(stateRef);
          if (stateSnap.exists()) {
            const d = stateSnap.data();
            if (typeof d.userUSD === 'number') setUserUSD(d.userUSD);
            if (d.portfolio && typeof d.portfolio === 'object') {
              setPortfolio(d.portfolio as Record<string, PortfolioHolding>);
            }
            setStakingData({
              IT: {
                staked: Number(d.stakingITStaked || 0),
                reward: Number(d.stakingITReward || 0),
              },
              USD: {
                staked: Number(d.stakingUSDStaked || 0),
                reward: Number(d.stakingUSDReward || 0),
              },
            });
            setLendingData({
              depositedIT: Number(d.lendingDepositedIT || 0),
              borrowedUSD: Number(d.lendingBorrowedUSD || 0),
            });
            if (Array.isArray(d.ownedNftIds)) {
              const ids = d.ownedNftIds as number[];
              setNfts(DEFAULT_NFTS.map((n) => ({ ...n, owned: ids.includes(n.id) })));
            }
            if (typeof d.activeSubscription === 'string' || d.activeSubscription === null) {
              setActiveSubscription(d.activeSubscription);
            }
          }
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.GET, 'users/state');
      } finally {
        cloudHydratedRef.current = true;
        setAuthReady(true);
      }
    });

    return unsubscribe;
  }, []);

  // Global Cmd+K / Ctrl+K quick jump palette shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsCommandPaletteOpen((prev) => !prev);
      } else if (e.key === 'Escape') {
        setIsCommandPaletteOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // LIVE Firestore onSnapshot: shared token listings (public read)
  useEffect(() => {
    const coinsQuery = query(collection(db, 'coins'), limit(50));
    const unsubscribe = onSnapshot(
      coinsQuery,
      (snap) => {
        if (snap.empty) return;
        setCoins((prev) => {
          const merged = [...prev];
          snap.docs.forEach((ds) => {
            const c = ds.data();
            const sym = String(c.symbol);
            if (!merged.some((m) => m.symbol === sym)) {
              const price = Number(c.initialPrice || 1);
              const series = generateInitialSeries(sym, price, 0);
              merged.push({
                symbol: sym,
                name: String(c.name || sym),
                price,
                change24h: 0,
                high24h: Math.max(...series['1d']),
                low24h: Math.min(...series['1d']),
                mcap: Math.round(price * Number(c.supply || 1_000_000)),
                holders: 1,
                supply: Number(c.supply || 1_000_000),
                history: series['1m'],
                series,
                volume: 25000,
                lore: String(c.lore || ''),
                isUserDeployed: Boolean(c.isUserDeployed),
              });
            }
          });
          return merged;
        });
      },
      (err) => {
        console.warn('Coins snapshot warning:', err.message);
      }
    );
    return unsubscribe;
  }, []);

  // LIVE Firestore onSnapshot: signed-in user's limit orders (cross-device live sync)
  const authUid = authUser?.uid;
  useEffect(() => {
    if (!authReady || !authUid || !authUser?.emailVerified) return;
    const ordersPath = `users/${authUid}/limitOrders`;
    const q = query(collection(db, ordersPath), where('ownerId', '==', authUid), limit(50));
    const unsubscribe = onSnapshot(
      q,
      (snap) => {
        if (snap.empty) return;
        const cloudOrders: LimitOrder[] = snap.docs.map((docSnap) => {
          const o = docSnap.data();
          return {
            id: String(o.orderId),
            symbol: String(o.symbol),
            mode: o.mode === 'sell' ? 'sell' : 'buy',
            amount: Number(o.amount),
            limitPrice: Number(o.limitPrice),
            reservedValue: Number(o.reservedValue),
            status: o.status === 'filled' ? 'filled' : o.status === 'cancelled' ? 'cancelled' : 'open',
            createdAt: o.createdAt?.toMillis?.() || Date.now(),
          };
        });
        setLimitOrders(cloudOrders.sort((a, b) => b.createdAt - a.createdAt));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, ordersPath)
    );
    return unsubscribe;
  }, [authReady, authUid, authUser?.emailVerified]);

  // LIVE Firestore onSnapshot: admin-only protocol treasury doc
  useEffect(() => {
    if (!authReady || !isVerifiedAdmin) return;
    const unsubscribe = onSnapshot(
      doc(db, 'treasury', 'protocol'),
      (snap) => {
        if (!snap.exists()) return;
        const t = snap.data();
        isRemoteTreasuryRef.current = true;
        setTreasury({
          deploymentFeeUSD: Number(t.deploymentFeeUSD ?? 25),
          tradingFeePct: Number(t.tradingFeePct ?? 0.5),
          accumulatedFeesUSD: Number(t.accumulatedFeesUSD ?? 0),
          accumulatedFeesIT: Number(t.accumulatedFeesIT ?? 0),
          totalCoinsCreated: Number(t.totalCoinsCreated ?? 3),
          autoCreationEnabled: Boolean(t.autoCreationEnabled ?? true),
        });
        isRemoteTreasuryRef.current = false;
      },
      (err) => handleFirestoreError(err, OperationType.GET, 'treasury/protocol')
    );
    return unsubscribe;
  }, [authReady, isVerifiedAdmin]);

  // Persist FULL client state to localStorage
  useEffect(() => {
    try {
      localStorage.setItem('it_coin_treasury', JSON.stringify(treasury));
      localStorage.setItem('it_coin_user_usd', JSON.stringify(userUSD));
      localStorage.setItem('it_coin_portfolio', JSON.stringify(portfolio));
      localStorage.setItem('it_coin_market_coins', JSON.stringify(coins));
      localStorage.setItem('it_coin_staking', JSON.stringify(stakingData));
      localStorage.setItem('it_coin_lending', JSON.stringify(lendingData));
      localStorage.setItem('it_coin_owned_nfts', JSON.stringify(ownedNftIds));
      localStorage.setItem('it_coin_subscription', JSON.stringify(activeSubscription));
      localStorage.setItem('it_coin_limit_orders', JSON.stringify(limitOrders.slice(0, 50)));
      localStorage.setItem('it_coin_price_alerts', JSON.stringify(priceAlerts.slice(0, 40)));
      localStorage.setItem('it_coin_watchlist', JSON.stringify(watchlist.slice(0, 30)));
      localStorage.setItem('it_coin_fear_vote', JSON.stringify(activeFearVote));
    } catch {
      // ignore storage quota errors
    }
  }, [
    treasury,
    userUSD,
    portfolio,
    coins,
    stakingData,
    lendingData,
    ownedNftIds,
    activeSubscription,
    limitOrders,
    priceAlerts,
    watchlist,
    activeFearVote,
  ]);

  // Debounced Firestore sync of authenticated user's account state (quota-safe >= 2s)
  useEffect(() => {
    if (!authReady || !authUser || !authUser.emailVerified || !cloudHydratedRef.current) return;

    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(() => {
      setDoc(doc(db, 'users', authUser.uid, 'state', 'account'), {
        ownerId: authUser.uid,
        userUSD: Number(userUSD.toFixed(4)),
        portfolio,
        stakingITStaked: Number(stakingData.IT.staked.toFixed(4)),
        stakingITReward: Number(stakingData.IT.reward.toFixed(4)),
        stakingUSDStaked: Number(stakingData.USD.staked.toFixed(4)),
        stakingUSDReward: Number(stakingData.USD.reward.toFixed(4)),
        lendingDepositedIT: Number(lendingData.depositedIT.toFixed(4)),
        lendingBorrowedUSD: Number(lendingData.borrowedUSD.toFixed(4)),
        ownedNftIds: ownedNftIds.slice(0, 20),
        activeSubscription: activeSubscription ?? null,
        updatedAt: serverTimestamp(),
      }).catch((err) => {
        console.warn('Cloud sync warning:', err);
      });
    }, 2000);

    return () => {
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    };
  }, [authReady, authUser, userUSD, portfolio, stakingData, lendingData, ownedNftIds, activeSubscription]);

  // Persist linked wallet address to user profile when signed in
  useEffect(() => {
    if (!authReady || !authUser || !authUser.emailVerified || !walletState.address) return;
    updateDoc(doc(db, 'users', authUser.uid), {
      linkedWallet: walletState.address,
      updatedAt: serverTimestamp(),
    }).catch(() => {});
  }, [authReady, authUser, walletState.address]);

  const persistTreasuryToCloud = useCallback(
    async (next: EcosystemTreasury) => {
      if (!authUser || !isVerifiedAdmin || isRemoteTreasuryRef.current) return;
      try {
        await setDoc(doc(db, 'treasury', 'protocol'), {
          deploymentFeeUSD: next.deploymentFeeUSD,
          tradingFeePct: next.tradingFeePct,
          accumulatedFeesUSD: Number(next.accumulatedFeesUSD.toFixed(4)),
          accumulatedFeesIT: Number(next.accumulatedFeesIT.toFixed(4)),
          totalCoinsCreated: next.totalCoinsCreated,
          autoCreationEnabled: next.autoCreationEnabled,
          adminWalletAddress: configuredAdmin || walletState.address || '',
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, 'treasury/protocol');
      }
    },
    [authUser, isVerifiedAdmin, configuredAdmin, walletState.address]
  );

  const activeCoinPrice = coins.find((c) => c.symbol === 'IT')?.price || 6.66;

  const handleSelectSection = (section: PrimarySection) => {
    if (section === 'trade') setCurrentTab('exchange');
    else if (section === 'stocks') setCurrentTab('wallstreet');
    else if (section === 'defi') setCurrentTab('staking');
    else if (section === 'forge') setCurrentTab('generator');
    else if (section === 'rewards') setCurrentTab('nft');
    else setCurrentTab('portfolio');
  };

  const handleToggleWatchlist = (symbol: string) => {
    setWatchlist((prev) =>
      prev.includes(symbol) ? prev.filter((s) => s !== symbol) : [...prev, symbol]
    );
  };

  const handleExecuteStockTrade = (
    mode: 'buy' | 'sell',
    orderType: 'market' | 'limit',
    symbol: string,
    usdOrShares: number,
    unit: 'usd' | 'shares',
    limitPrice?: number
  ) => {
    const stock = stocks.find((s) => s.symbol === symbol);
    if (!stock || usdOrShares <= 0) {
      showToast('Enter a valid order amount.', 'error');
      return;
    }

    const refPrice =
      orderType === 'limit' && limitPrice && limitPrice > 0
        ? roundPrice(limitPrice)
        : mode === 'buy'
        ? stock.ask
        : stock.bid;

    const totalUSD = unit === 'usd' ? usdOrShares : usdOrShares * refPrice;
    const shares = unit === 'usd' ? usdOrShares / refPrice : usdOrShares;

    if (orderType === 'limit') {
      if (mode === 'buy' && userUSD < totalUSD) {
        showToast('Insufficient USD to reserve Wall St. limit buy.', 'error');
        return;
      }
      if (mode === 'sell' && (portfolio[symbol]?.amount || 0) < shares) {
        showToast(`Insufficient ${symbol} shares to reserve limit sell.`, 'error');
        return;
      }
      if (mode === 'buy') setUserUSD((prev) => prev - totalUSD);
      else {
        setPortfolio((prev) => ({
          ...prev,
          [symbol]: { amount: (prev[symbol]?.amount || 0) - shares },
        }));
      }

      const orderId = `ord_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const newOrder: LimitOrder = {
        id: orderId,
        symbol,
        mode,
        amount: mode === 'buy' ? totalUSD : shares,
        limitPrice: refPrice,
        reservedValue: mode === 'buy' ? totalUSD : shares,
        status: 'open',
        createdAt: Date.now(),
      };
      setLimitOrders((prev) => [newOrder, ...prev]);

      if (authUser && authUser.emailVerified) {
        setDoc(doc(db, 'users', authUser.uid, 'limitOrders', orderId), {
          orderId,
          ownerId: authUser.uid,
          symbol,
          mode,
          amount: mode === 'buy' ? totalUSD : shares,
          limitPrice: refPrice,
          reservedValue: mode === 'buy' ? totalUSD : shares,
          status: 'open',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }).catch(() => {});
      }

      sendEvent({
        type: 'order:place',
        orderId,
        symbol,
        side: mode,
        price: refPrice,
        size: parseFloat(shares.toFixed(4)),
      });

      showToast(`Wall St. Limit ${mode.toUpperCase()} placed for ${symbol} @ $${refPrice.toFixed(2)}.`, 'info');
      return;
    }

    if (mode === 'buy') {
      if (userUSD < totalUSD) {
        showToast('Insufficient USD cash balance.', 'error');
        return;
      }
      setUserUSD((prev) => prev - totalUSD);
      setPortfolio((prev) => ({
        ...prev,
        [symbol]: { amount: (prev[symbol]?.amount || 0) + shares },
      }));
      playTradeChime();
      showToast(`Bought ${shares.toFixed(4)} ${symbol} @ $${refPrice.toFixed(2)} ($${totalUSD.toFixed(2)}).`, 'success');
    } else {
      const owned = portfolio[symbol]?.amount || 0;
      if (owned < shares) {
        showToast(`Insufficient ${symbol} shares.`, 'error');
        return;
      }
      setPortfolio((prev) => ({
        ...prev,
        [symbol]: { amount: prev[symbol].amount - shares },
      }));
      setUserUSD((prev) => prev + totalUSD);
      playTradeChime();
      showToast(`Sold ${shares.toFixed(4)} ${symbol} @ $${refPrice.toFixed(2)} ($${totalUSD.toFixed(2)}).`, 'success');
    }

    sendEvent({
      type: 'stock:trade',
      symbol,
      side: mode,
      usdValue: totalUSD,
    });
  };

  const handleSignIn = async () => {
    try {
      const user = await signInWithGoogle();
      setGmailToken(getGmailAccessToken());
      showToast(`Signed in as ${user.email || user.displayName}.`, 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in cancelled.';
      showToast(msg, 'error');
    }
  };

  const handleConnectGmail = async () => {
    const { user, accessToken } = await connectGmailAccount();
    setAuthUser(user);
    setGmailToken(accessToken);
    showToast(`Connected Gmail: ${user.email || user.displayName}.`, 'success');
  };

  const handleSignOut = async () => {
    await signOutAccount();
    clearGmailAccessToken();
    setGmailToken(null);
    showToast('Signed out.', 'info');
  };

  const handleToggleAudio = () => {
    const newState = toggleAudioMute();
    setAudioEnabled(newState);
    showToast(newState ? 'Sound effects enabled.' : 'Sound effects muted.', 'info');
  };

  // Trade Execution (Market + Real Reserved Limit Orders + WebSocket Broadcast)
  const handleExecuteTrade = (
    mode: 'buy' | 'sell',
    orderType: 'market' | 'limit',
    coinSymbol: string,
    amount: number,
    limitPrice?: number
  ) => {
    const coin = coins.find((c) => c.symbol === coinSymbol);
    if (!coin || amount <= 0) {
      showToast('Enter a valid trade amount.', 'error');
      return;
    }

    if (orderType === 'limit') {
      const target = limitPrice && limitPrice > 0 ? roundPrice(limitPrice) : coin.price;
      if (mode === 'buy' && userUSD < amount) {
        showToast('Insufficient available USD to reserve limit buy.', 'error');
        return;
      }
      if (mode === 'sell' && (portfolio[coinSymbol]?.amount || 0) < amount) {
        showToast(`Insufficient ${coinSymbol} balance to reserve limit sell.`, 'error');
        return;
      }

      if (mode === 'buy') setUserUSD((prev) => prev - amount);
      else {
        setPortfolio((prev) => ({
          ...prev,
          [coinSymbol]: { amount: (prev[coinSymbol]?.amount || 0) - amount },
        }));
      }

      const orderId = `ord_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const newOrder: LimitOrder = {
        id: orderId,
        symbol: coinSymbol,
        mode,
        amount,
        limitPrice: target,
        reservedValue: amount,
        status: 'open',
        createdAt: Date.now(),
      };
      setLimitOrders((prev) => [newOrder, ...prev]);

      if (authUser && authUser.emailVerified) {
        setDoc(doc(db, 'users', authUser.uid, 'limitOrders', orderId), {
          orderId,
          ownerId: authUser.uid,
          symbol: coinSymbol,
          mode,
          amount,
          limitPrice: target,
          reservedValue: amount,
          status: 'open',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }).catch(() => {});
      }

      // Mirror resting limit order into the live server-side order book
      const orderSize = mode === 'buy' ? amount / target : amount;
      sendEvent({
        type: 'order:place',
        orderId,
        symbol: coinSymbol,
        side: mode,
        price: target,
        size: parseFloat(orderSize.toFixed(4)),
      });

      showToast(
        `Limit ${mode.toUpperCase()} placed for ${coinSymbol} at $${target.toFixed(target < 1 ? 4 : 2)}. Funds reserved.`,
        'info'
      );
      return;
    }

    const tradeValueUSD = mode === 'buy' ? amount : amount * coin.price;
    const protocolCutUSD = tradeValueUSD * (treasury.tradingFeePct / 100);

    if (mode === 'buy') {
      if (userUSD < amount) {
        showToast('Insufficient USD balance.', 'error');
        return;
      }
      const tokensBought = amount / coin.price;
      setUserUSD((prev) => prev - amount);
      setPortfolio((prev) => ({
        ...prev,
        [coinSymbol]: { amount: (prev[coinSymbol]?.amount || 0) + tokensBought },
      }));
      setTreasury((prev) => ({ ...prev, accumulatedFeesUSD: prev.accumulatedFeesUSD + protocolCutUSD }));
      playTradeChime();
      showToast(`Bought ${tokensBought.toFixed(2)} ${coinSymbol} for $${amount.toFixed(2)}.`, 'success');
    } else {
      const currentHolding = portfolio[coinSymbol]?.amount || 0;
      if (currentHolding < amount) {
        showToast(`Insufficient ${coinSymbol} balance.`, 'error');
        return;
      }
      setPortfolio((prev) => ({
        ...prev,
        [coinSymbol]: { amount: prev[coinSymbol].amount - amount },
      }));
      setUserUSD((prev) => prev + tradeValueUSD);
      setTreasury((prev) => ({ ...prev, accumulatedFeesUSD: prev.accumulatedFeesUSD + protocolCutUSD }));
      playTradeChime();
      showToast(`Sold ${amount.toFixed(2)} ${coinSymbol} for $${tradeValueUSD.toFixed(2)}.`, 'success');
    }

    // Broadcast live trade event to server so ALL connected clients see it in the Trade Tape & price impact
    sendEvent({
      type: 'trade:submit',
      symbol: coinSymbol,
      side: mode,
      usdValue: tradeValueUSD,
    });
  };

  const handleCancelLimitOrder = (orderId: string) => {
    const target = limitOrders.find((o) => o.id === orderId && o.status === 'open');
    if (!target) return;

    if (target.mode === 'buy') {
      setUserUSD((prev) => prev + target.reservedValue);
    } else {
      setPortfolio((prev) => ({
        ...prev,
        [target.symbol]: { amount: (prev[target.symbol]?.amount || 0) + target.reservedValue },
      }));
    }

    setLimitOrders((prev) =>
      prev.map((o) => (o.id === orderId ? { ...o, status: 'cancelled' } : o))
    );

    sendEvent({ type: 'order:cancel', orderId });

    if (authUser && authUser.emailVerified) {
      updateDoc(doc(db, 'users', authUser.uid, 'limitOrders', orderId), {
        status: 'cancelled',
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    }

    showToast(`Cancelled ${target.symbol} limit order and refunded reserved funds.`, 'info');
  };

  const handleAddPriceAlert = (symbol: string, direction: 'above' | 'below', targetPrice: number) => {
    const cleanTarget = roundPrice(targetPrice);
    if (cleanTarget <= 0) {
      showToast('Enter a valid target price.', 'error');
      return;
    }
    const newAlert: PriceAlert = {
      id: `alt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      symbol,
      direction,
      targetPrice: cleanTarget,
      status: 'active',
      createdAt: Date.now(),
    };
    setPriceAlerts((prev) => [newAlert, ...prev].slice(0, 40));
    showToast(`Alert set: ${symbol} ${direction} $${cleanTarget.toFixed(cleanTarget < 1 ? 4 : 2)}.`, 'info');
  };

  const handleDeletePriceAlert = (id: string) => {
    setPriceAlerts((prev) => prev.filter((a) => a.id !== id));
  };

  const handleDeployCoin = (name: string, symbol: string, supply: number, price: number, lore: string) => {
    const cleanSymbol = symbol.toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (cleanSymbol.length < 2) {
      showToast('Ticker symbol must be 2-10 alphanumeric characters.', 'error');
      return;
    }
    if (coins.some((c) => c.symbol === cleanSymbol)) {
      showToast(`Ticker ${cleanSymbol} already exists.`, 'error');
      return;
    }

    const series = generateInitialSeries(cleanSymbol, price, 0);
    const newCoin: Coin = {
      symbol: cleanSymbol,
      name: name.slice(0, 64),
      price,
      change24h: 0,
      high24h: Math.max(...series['1d']),
      low24h: Math.min(...series['1d']),
      mcap: Math.round(price * supply),
      holders: 1,
      supply,
      history: series['1m'],
      series,
      volume: 25000,
      lore: (lore || 'User-deployed ecosystem token.').slice(0, 280),
      isUserDeployed: true,
    };

    setCoins((prev) => [...prev, newCoin]);
    const initialAirdrop = supply * 0.1;
    setPortfolio((prev) => ({
      ...prev,
      [cleanSymbol]: { amount: (prev[cleanSymbol]?.amount || 0) + initialAirdrop },
    }));
    const nextTreasury = {
      ...treasury,
      accumulatedFeesUSD: treasury.accumulatedFeesUSD + treasury.deploymentFeeUSD,
      totalCoinsCreated: treasury.totalCoinsCreated + 1,
    };
    setTreasury(nextTreasury);

    // Broadcast live to all connected WebSocket clients
    sendEvent({
      type: 'coin:deploy',
      symbol: cleanSymbol,
      name: newCoin.name,
      price,
      supply,
      lore: newCoin.lore,
    });

    if (authUser && authUser.emailVerified) {
      setDoc(doc(db, 'coins', cleanSymbol), {
        symbol: cleanSymbol,
        name: newCoin.name,
        initialPrice: price,
        supply,
        lore: newCoin.lore,
        creatorId: authUser.uid,
        isUserDeployed: true,
        createdAt: serverTimestamp(),
      }).catch(() => {});
    }

    setSelectedSymbol(cleanSymbol);
    setCurrentTab('exchange');
    showToast(`Deployed ${cleanSymbol}. Founder allocation: ${initialAirdrop.toLocaleString()} ${cleanSymbol}.`, 'success');
  };

  const handleUpdateTreasurySettings = (feeUSD: number, royaltyPct: number, autoCreation: boolean) => {
    const next: EcosystemTreasury = {
      ...treasury,
      deploymentFeeUSD: feeUSD,
      tradingFeePct: royaltyPct,
      autoCreationEnabled: autoCreation,
    };
    setTreasury(next);
    void persistTreasuryToCloud(next);
    showToast('Treasury settings saved.', 'success');
  };

  const handleClaimTreasuryRevenue = () => {
    const totalUSDToClaim = treasury.accumulatedFeesUSD + treasury.accumulatedFeesIT * activeCoinPrice;
    if (totalUSDToClaim <= 0) {
      showToast('No accumulated earnings to claim.', 'error');
      return;
    }
    setUserUSD((prev) => prev + totalUSDToClaim);
    const next: EcosystemTreasury = {
      ...treasury,
      accumulatedFeesUSD: 0,
      accumulatedFeesIT: 0,
    };
    setTreasury(next);
    void persistTreasuryToCloud(next);
    showToast(`Claimed $${totalUSDToClaim.toFixed(2)} USD from treasury.`, 'success');
  };

  const handleStakeIT = (amt: number) => {
    if (amt <= 0 || (portfolio.IT?.amount || 0) < amt) {
      showToast('Insufficient IT balance.', 'error');
      return;
    }
    setPortfolio((prev) => ({ ...prev, IT: { amount: prev.IT.amount - amt } }));
    setStakingData((prev) => ({ ...prev, IT: { ...prev.IT, staked: prev.IT.staked + amt } }));
    showToast(`Staked ${amt.toFixed(2)} IT.`, 'success');
  };

  const handleHarvestIT = () => {
    const totalBack = stakingData.IT.staked + stakingData.IT.reward;
    if (totalBack <= 0) {
      showToast('No IT staked or rewards available.', 'error');
      return;
    }
    setPortfolio((prev) => ({ ...prev, IT: { amount: (prev.IT?.amount || 0) + totalBack } }));
    setStakingData((prev) => ({ ...prev, IT: { staked: 0, reward: 0 } }));
    showToast(`Harvested ${totalBack.toFixed(2)} IT.`, 'success');
  };

  const handleStakeUSD = (amt: number) => {
    if (amt <= 0 || userUSD < amt) {
      showToast('Insufficient USD balance.', 'error');
      return;
    }
    setUserUSD((prev) => prev - amt);
    setStakingData((prev) => ({ ...prev, USD: { ...prev.USD, staked: prev.USD.staked + amt } }));
    showToast(`Staked $${amt.toFixed(2)} USD.`, 'success');
  };

  const handleHarvestUSD = () => {
    const totalBack = stakingData.USD.staked + stakingData.USD.reward;
    if (totalBack <= 0) {
      showToast('No USD staked or rewards available.', 'error');
      return;
    }
    setUserUSD((prev) => prev + totalBack);
    setStakingData((prev) => ({ ...prev, USD: { staked: 0, reward: 0 } }));
    showToast(`Harvested $${totalBack.toFixed(2)} USD.`, 'success');
  };

  const handleDepositCollateral = (amt: number) => {
    if (amt <= 0 || (portfolio.IT?.amount || 0) < amt) {
      showToast('Insufficient IT balance.', 'error');
      return;
    }
    setPortfolio((prev) => ({ ...prev, IT: { amount: prev.IT.amount - amt } }));
    setLendingData((prev) => ({ ...prev, depositedIT: prev.depositedIT + amt }));
    showToast(`Deposited ${amt.toFixed(2)} IT as collateral.`, 'success');
  };

  const handleWithdrawCollateral = () => {
    if (lendingData.depositedIT <= 0) return;
    if (lendingData.borrowedUSD > 0) {
      showToast('Repay your active loan before withdrawing collateral.', 'error');
      return;
    }
    const amt = lendingData.depositedIT;
    setLendingData((prev) => ({ ...prev, depositedIT: 0 }));
    setPortfolio((prev) => ({ ...prev, IT: { amount: (prev.IT?.amount || 0) + amt } }));
    showToast(`Withdrew ${amt.toFixed(2)} IT collateral.`, 'success');
  };

  const handleBorrowUSD = (amt: number) => {
    const maxAllowed = lendingData.depositedIT * activeCoinPrice * 0.65 - lendingData.borrowedUSD;
    if (amt <= 0 || amt > maxAllowed) {
      showToast('Borrow amount exceeds 65% LTV limit.', 'error');
      return;
    }
    setLendingData((prev) => ({ ...prev, borrowedUSD: prev.borrowedUSD + amt }));
    setUserUSD((prev) => prev + amt);
    showToast(`Borrowed $${amt.toFixed(2)} USD.`, 'success');
  };

  const handleRepayUSD = () => {
    const debt = lendingData.borrowedUSD;
    if (debt <= 0) return;
    if (userUSD < debt) {
      showToast('Insufficient USD to repay loan.', 'error');
      return;
    }
    setUserUSD((prev) => prev - debt);
    setLendingData((prev) => ({ ...prev, borrowedUSD: 0 }));
    showToast(`Repaid $${debt.toFixed(2)} USD loan.`, 'success');
  };

  const handleExecuteBridge = (from: string, to: string, amount: number, feeIT: number) => {
    const cur = portfolio.IT?.amount || 0;
    if (amount <= 0 || cur < amount) {
      showToast('Insufficient IT balance.', 'error');
      return;
    }
    setPortfolio((prev) => ({ ...prev, IT: { amount: prev.IT.amount - amount } }));
    showToast(
      `Bridged ${(amount - feeIT).toFixed(2)} IT (${from} -> ${to})${feeIT === 0 ? ' with 0% fee waiver' : ''}.`,
      'success'
    );
  };

  const handleMintNFT = (nft: NFTItem) => {
    const cur = portfolio.IT?.amount || 0;
    if (cur < nft.priceIT) {
      showToast(`Required: ${nft.priceIT} IT.`, 'error');
      return;
    }
    setPortfolio((prev) => ({ ...prev, IT: { amount: prev.IT.amount - nft.priceIT } }));
    setNfts((prev) => prev.map((n) => (n.id === nft.id ? { ...n, owned: true } : n)));
    showToast(`Minted ${nft.name}.`, 'success');
  };

  const handleSubscribePayPal = (plan: SubscriptionPlan) => {
    setActiveSubscription(plan.name);
    setPortfolio((prev) => ({ ...prev, IT: { amount: (prev.IT?.amount || 0) + plan.bonusIT } }));
    showToast(`Sandbox: Activated ${plan.name} (+${plan.bonusIT.toLocaleString()} IT).`, 'success');
  };

  const handleDepositPayPalUSD = (amount: number) => {
    setUserUSD((prev) => prev + amount);
    showToast(`Sandbox: Deposited $${amount.toFixed(2)} USD.`, 'success');
  };

  const handleSubmitFearVote = (prediction: 'PUMP' | 'CRASH', amount: number) => {
    if (activeFearVote) {
      showToast('A prediction round is already active. Wait for it to resolve.', 'info');
      return;
    }
    if (amount <= 0 || (portfolio.IT?.amount || 0) < amount) {
      showToast('Insufficient IT balance.', 'error');
      return;
    }
    setPortfolio((prev) => ({ ...prev, IT: { amount: prev.IT.amount - amount } }));
    setActiveFearVote({
      id: `fv_${Date.now()}`,
      prediction,
      amount,
      startPrice: activeCoinPrice,
      endsAt: Date.now() + 60_000,
    });
    sendEvent({ type: 'fear:vote', prediction, amount });
    showToast(`Locked ${amount.toFixed(2)} IT predicting ${prediction} (60s round).`, 'info');
  };

  const handleDeposit5000 = () => {
    setUserUSD((prev) => prev + 5000);
    showToast('Added $5,000.00 sandbox USD.', 'success');
  };

  const handleResetWallet = () => {
    setUserUSD(10000.0);
    setPortfolio(DEFAULT_PORTFOLIO);
    setStakingData(DEFAULT_STAKING);
    setLendingData(DEFAULT_LENDING);
    setLimitOrders([]);
    setActiveFearVote(null);
    showToast('Account positions reset to defaults.', 'success');
  };

  const activeSection = sectionForTab(currentTab);

  return (
    <div className="min-h-screen bg-[#090b0f] text-slate-100 flex flex-col font-sans">
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />

      <WalletModal
        isOpen={isWalletModalOpen}
        onClose={() => setIsWalletModalOpen(false)}
        onConnect={(state) => {
          setWalletState(state);
          showToast(
            `Connected ${state.provider}${state.isLiveInjected ? ' (live EIP-1193)' : ' (simulated)'}.`,
            'success'
          );
        }}
        onDisconnect={() => {
          setWalletState({ provider: null, address: null, chainId: null, isLiveInjected: false });
          showToast('Wallet disconnected.', 'info');
        }}
        walletState={walletState}
      />

      <FearVoteModal
        isOpen={isFearVoteModalOpen}
        onClose={() => setIsFearVoteModalOpen(false)}
        userITBalance={portfolio.IT?.amount || 0}
        onSubmitVote={handleSubmitFearVote}
      />

      <CommandPalette
        isOpen={isCommandPaletteOpen}
        onClose={() => setIsCommandPaletteOpen(false)}
        coins={coins}
        stocks={stocks}
        protonEmail={protonEmail}
        onSelectCoin={(sym) => {
          setSelectedSymbol(sym);
          setCurrentTab('exchange');
        }}
        onSelectStock={(sym) => {
          setSelectedStockSymbol(sym);
          setCurrentTab('wallstreet');
        }}
        onNavigateTab={(tab) => setCurrentTab(tab)}
      />

      <Header
        activeSection={activeSection}
        onSelectSection={handleSelectSection}
        walletState={walletState}
        onOpenWalletModal={() => setIsWalletModalOpen(true)}
        authUser={authUser}
        authLoading={!authReady}
        onSignIn={handleSignIn}
        onSignOut={handleSignOut}
        audioEnabled={audioEnabled}
        onToggleAudio={handleToggleAudio}
        onOpenCommandPalette={() => setIsCommandPaletteOpen(true)}
        onOpenGmail={() => setCurrentTab('gmail')}
        gmailConnected={Boolean(gmailToken)}
      />

      <TickerTape
        coins={coins}
        stocks={stocks}
        indices={indices}
        spotRefs={spotRefs}
        priceFlashes={priceFlashes}
        realtimeStatus={realtimeStatus}
        onSelectCoin={(sym) => {
          setSelectedSymbol(sym);
          setCurrentTab('exchange');
        }}
        onSelectStock={(sym) => {
          setSelectedStockSymbol(sym);
          setCurrentTab('wallstreet');
        }}
      />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 flex-1 w-full">
        {activeSection === 'defi' && (
          <SubNav items={DEFI_SUBNAV} activeTab={currentTab} onSelect={setCurrentTab} />
        )}
        {activeSection === 'forge' && (
          <SubNav items={FORGE_SUBNAV} activeTab={currentTab} onSelect={setCurrentTab} />
        )}
        {activeSection === 'rewards' && (
          <SubNav items={REWARDS_SUBNAV} activeTab={currentTab} onSelect={setCurrentTab} />
        )}
        {activeSection === 'portfolio' && (
          <SubNav items={PORTFOLIO_SUBNAV} activeTab={currentTab} onSelect={setCurrentTab} />
        )}

        {currentTab === 'exchange' && (
          <TerminalTab
            coins={coins}
            priceFlashes={priceFlashes}
            selectedSymbol={selectedSymbol}
            onSelectCoin={setSelectedSymbol}
            userUSD={userUSD}
            portfolio={portfolio}
            limitOrders={limitOrders}
            priceAlerts={priceAlerts}
            recentTrades={recentTrades}
            orderBook={orderBooks[selectedSymbol]}
            orderFlow={orderFlow[selectedSymbol]}
            crowdVotes={crowdVotes}
            realtimeStatus={realtimeStatus}
            realtimeTransport={realtimeTransport}
            realtimeSeq={realtimeSeq}
            resyncCount={resyncCount}
            activeTraders={activeTraders}
            activeHandles={activeHandles}
            latencyMs={latencyMs}
            queuedCount={queuedCount}
            ethSpotUSD={ethSpotUSD}
            activeFearVote={activeFearVote}
            tradingFeePct={treasury.tradingFeePct}
            onExecuteTrade={handleExecuteTrade}
            onCancelLimitOrder={handleCancelLimitOrder}
            onAddPriceAlert={handleAddPriceAlert}
            onDeletePriceAlert={handleDeletePriceAlert}
            onReconnect={reconnect}
            onForceSync={forceSync}
            onOpenFearVoteModal={() => setIsFearVoteModalOpen(true)}
            onSwitchToForge={() => setCurrentTab('generator')}
          />
        )}

        {currentTab === 'wallstreet' && (
          <WallStreetTab
            stocks={stocks}
            indices={indices}
            priceFlashes={priceFlashes}
            selectedSymbol={selectedStockSymbol}
            onSelectStock={setSelectedStockSymbol}
            userUSD={userUSD}
            portfolio={portfolio}
            limitOrders={limitOrders}
            priceAlerts={priceAlerts}
            recentStockTrades={recentStockTrades}
            orderBook={stockOrderBooks[selectedStockSymbol]}
            orderFlow={stockOrderFlow[selectedStockSymbol]}
            watchlist={watchlist}
            onToggleWatchlist={handleToggleWatchlist}
            realtimeStatus={realtimeStatus}
            realtimeTransport={realtimeTransport}
            realtimeSeq={realtimeSeq}
            resyncCount={resyncCount}
            latencyMs={latencyMs}
            onReconnect={reconnect}
            onForceSync={forceSync}
            onExecuteStockTrade={handleExecuteStockTrade}
            onCancelLimitOrder={handleCancelLimitOrder}
            onAddPriceAlert={handleAddPriceAlert}
            onDeletePriceAlert={handleDeletePriceAlert}
          />
        )}

        {currentTab === 'generator' && (
          <ForgeTab
            treasury={treasury}
            authUser={authUser}
            isVerifiedAdmin={isVerifiedAdmin}
            configuredAdmin={configuredAdmin}
            connectedAddress={walletState.address}
            onSignIn={handleSignIn}
            onOpenWalletModal={() => setIsWalletModalOpen(true)}
            onDeployCoin={handleDeployCoin}
            onUpdateTreasurySettings={handleUpdateTreasurySettings}
            onClaimTreasuryRevenue={handleClaimTreasuryRevenue}
          />
        )}

        {currentTab === 'launch' && (
          <LaunchHubTab
            walletState={walletState}
            onOpenWalletModal={() => setIsWalletModalOpen(true)}
            onCopyContract={() => showToast('Copied contracts/Token.sol.', 'success')}
            onNotify={showToast}
          />
        )}

        {currentTab === 'staking' && (
          <StakingTab
            stakingData={stakingData}
            userITBalance={portfolio.IT?.amount || 0}
            userUSDBalance={userUSD}
            itPrice={activeCoinPrice}
            nftBoostPct={nftBoostPct}
            onStakeIT={handleStakeIT}
            onHarvestIT={handleHarvestIT}
            onStakeUSD={handleStakeUSD}
            onHarvestUSD={handleHarvestUSD}
          />
        )}

        {currentTab === 'lending' && (
          <LendingTab
            lendingData={lendingData}
            userITBalance={portfolio.IT?.amount || 0}
            userUSDBalance={userUSD}
            itPrice={activeCoinPrice}
            onDepositCollateral={handleDepositCollateral}
            onWithdrawCollateral={handleWithdrawCollateral}
            onBorrowUSD={handleBorrowUSD}
            onRepayUSD={handleRepayUSD}
          />
        )}

        {currentTab === 'bridge' && (
          <BridgeTab
            userITBalance={portfolio.IT?.amount || 0}
            hasZeroBridgeFee={hasZeroBridgeFee}
            onExecuteBridge={handleExecuteBridge}
          />
        )}

        {currentTab === 'nft' && (
          <NftTab nfts={nfts} userITBalance={portfolio.IT?.amount || 0} onMintNFT={handleMintNFT} />
        )}

        {currentTab === 'quest' && (
          <QuestTab
            onRewardClaim={(amt) => {
              setPortfolio((prev) => ({
                ...prev,
                IT: { amount: (prev.IT?.amount || 0) + amt },
              }));
              showToast(`Recovered ${amt} IT.`, 'success');
            }}
          />
        )}

        {currentTab === 'paypal' && (
          <PaypalTab
            activeSubscription={activeSubscription}
            onSubscribe={handleSubscribePayPal}
            onDepositUSD={handleDepositPayPalUSD}
          />
        )}

        {currentTab === 'portfolio' && (
          <PortfolioTab
            userUSD={userUSD}
            portfolio={portfolio}
            coins={coins}
            stocks={stocks}
            stakingData={stakingData}
            lendingData={lendingData}
            limitOrders={limitOrders}
            activeSubscription={activeSubscription}
            onDepositUSD={handleDeposit5000}
            onResetWallet={handleResetWallet}
            onSelectCoinToTrade={(sym) => {
              setSelectedSymbol(sym);
              setCurrentTab('exchange');
            }}
            onSelectStockToTrade={(sym) => {
              setSelectedStockSymbol(sym);
              setCurrentTab('wallstreet');
            }}
            onCancelLimitOrder={handleCancelLimitOrder}
            onEmailDigest={() => {
              setAutoDraftDigest(true);
              setCurrentTab('gmail');
            }}
          />
        )}

        {currentTab === 'gmail' && (
          <GmailAccountsTab
            authUser={authUser}
            gmailToken={gmailToken}
            isVerifiedAdmin={isVerifiedAdmin}
            walletState={walletState}
            userUSD={userUSD}
            portfolio={portfolio}
            coins={coins}
            stocks={stocks}
            stakingData={stakingData}
            lendingData={lendingData}
            limitOrders={limitOrders}
            protonEmail={protonEmail}
            onUpdateProtonEmail={(next) => {
              setProtonEmail(next);
              saveProtonMail(next);
            }}
            autoDraftDigest={autoDraftDigest}
            onDigestConsumed={() => setAutoDraftDigest(false)}
            onConnectGmail={handleConnectGmail}
            onDisconnectGmail={handleSignOut}
            onOpenWalletModal={() => setIsWalletModalOpen(true)}
            onNotify={showToast}
          />
        )}
      </main>

      <footer className="border-t border-[#242c38] py-5 bg-[#090b0f] text-xs text-slate-500">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-x-3 gap-y-1">
            <span className="text-slate-400 font-medium">IT Coin Protocol</span>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => setCurrentTab('gmail')}
              className="font-mono text-[11px] text-violet-300/90 hover:text-violet-200 hover:underline transition-colors"
              title="Open ProtonMail & Gmail hub"
            >
              {protonEmail}
            </button>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 font-mono text-[11px] tabular-nums">
            <span>Base Mainnet (8453)</span>
            <span aria-hidden="true">·</span>
            <span>Royalty {treasury.tradingFeePct}%</span>
            <span aria-hidden="true">·</span>
            <span>
              {realtimeStatus === 'live'
                ? `${realtimeTransport.toUpperCase()} Live`
                : 'Reconnecting'}
            </span>
            <span aria-hidden="true">·</span>
            <span>{authUser ? 'Cloud Sync On' : 'Local Mode'}</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
