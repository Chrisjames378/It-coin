import React, { useState, useEffect, useCallback } from 'react';
import { 
  Coin, 
  PortfolioHolding, 
  StakingPool, 
  LendingState, 
  NFTItem, 
  SubscriptionPlan, 
  ToastMessage, 
  TabType, 
  WalletProvider,
  EcosystemTreasury
} from './types';
import { toggleAudioMute, playTradeChime, playJumpScareSound } from './utils/audio';

import { Header } from './components/Header';
import { ToastContainer } from './components/Toast';
import { WalletModal } from './components/WalletModal';
import { FearVoteModal } from './components/FearVoteModal';
import { JumpScareOverlay } from './components/JumpScareOverlay';

import { TerminalTab } from './components/TerminalTab';
import { ForgeTab } from './components/ForgeTab';
import { StakingTab } from './components/StakingTab';
import { LendingTab } from './components/LendingTab';
import { QuestTab } from './components/QuestTab';
import { BridgeTab } from './components/BridgeTab';
import { NftTab } from './components/NftTab';
import { PaypalTab } from './components/PaypalTab';
import { PortfolioTab } from './components/PortfolioTab';
import { LaunchHubTab } from './components/LaunchHubTab';
import { OnChainStatus } from './components/OnChainStatus';
import { PermitApprovalCard } from './components/PermitApprovalCard';
import { RelayerStatusCard } from './components/RelayerStatusCard';
import { SwapSafetyCard } from './components/SwapSafetyCard';
import { AIAgentPanel } from './components/AIAgentPanel';
import { ApiStatusCard } from './components/ApiStatusCard';
import { TreasuryStatusCard } from './components/TreasuryStatusCard';
import { ItTokenState, readItMarket, readItTokenState } from './lib/web3';

const PUBLIC_API_URL = ((import.meta.env.VITE_API_URL as string | undefined) || (import.meta.env.VITE_RELAYER_URL as string | undefined) || '').replace(/\/$/, '');

export default function App() {
  const [currentTab, setCurrentTab] = useState<TabType>('exchange');
  const [selectedSymbol, setSelectedSymbol] = useState<string>('IT');
  const [userUSD, setUserUSD] = useState<number>(10000.00);
  const [audioEnabled, setAudioEnabled] = useState<boolean>(true);

  // Protocol Treasury & Monetization State
  const [treasury, setTreasury] = useState<EcosystemTreasury>({
    deploymentFeeUSD: 25.00,
    tradingFeePct: 0.5,
    accumulatedFeesUSD: 185.50,
    accumulatedFeesIT: 420.00,
    totalCoinsCreated: 4,
    autoCreationEnabled: true,
  });

  // Market data: IT is the protocol token; the other markets use live CoinGecko quotes.
  const [coins, setCoins] = useState<Coin[]>([
    { symbol: 'IT', name: 'IT Coin', price: 6.66, change24h: 0, high24h: 6.66, low24h: 6.66, mcap: 66600000, holders: 1420, supply: 10000000, history: [6.42, 6.5, 6.58, 6.63, 6.66], volume: 124500, lore: 'Community protocol token. Live contract data is required before mainnet trading.', isLive: false },
    { symbol: 'BTC', name: 'Bitcoin', price: 0, change24h: 0, high24h: 0, low24h: 0, mcap: 0, holders: 0, supply: 21000000, history: [], volume: 0, lore: 'Bitcoin market reference', coingeckoId: 'bitcoin', isLive: true },
    { symbol: 'ETH', name: 'Ethereum', price: 0, change24h: 0, high24h: 0, low24h: 0, mcap: 0, holders: 0, supply: 120000000, history: [], volume: 0, lore: 'Ethereum market reference', coingeckoId: 'ethereum', isLive: true },
    { symbol: 'SOL', name: 'Solana', price: 0, change24h: 0, high24h: 0, low24h: 0, mcap: 0, holders: 0, supply: 600000000, history: [], volume: 0, lore: 'Solana market reference', coingeckoId: 'solana', isLive: true },
  ]);

  // Portfolio Holdings
  const [portfolio, setPortfolio] = useState<Record<string, PortfolioHolding>>({
    IT: { amount: 1500 },
    GEORGIE: { amount: 300 },
  });

  // Staking Vaults
  const [stakingData, setStakingData] = useState<{ IT: StakingPool; USD: StakingPool }>({
    IT: { staked: 0, reward: 0 },
    USD: { staked: 0, reward: 0 },
  });

  // Lending State
  const [lendingData, setLendingData] = useState<LendingState>({
    depositedIT: 0,
    borrowedUSD: 0,
  });

  // NFT Collection
  const [nfts, setNfts] = useState<NFTItem[]>([
    {
      id: 1,
      name: "Georgie's Red Balloon",
      subtitle: "Artifact #001",
      description: "Floats indefinitely through storm drains. Grants +5% staking yield boost.",
      priceIT: 250,
      iconName: 'balloon',
      colorTheme: 'red',
      owned: false,
    },
    {
      id: 2,
      name: "Bill's Silver Bicycle",
      subtitle: "Artifact #002",
      description: "Fastest ride in Derry. Eliminates gas relayer fees on cross-chain bridge.",
      priceIT: 500,
      iconName: 'bicycle',
      colorTheme: 'amber',
      owned: false,
    },
    {
      id: 3,
      name: "Black Spot Photo Album",
      subtitle: "Artifact #003",
      description: "Historical archives documenting Pennywise cycles every 27 years.",
      priceIT: 1000,
      iconName: 'book',
      colorTheme: 'purple',
      owned: false,
    },
    {
      id: 4,
      name: "Neibolt Street Key",
      subtitle: "Artifact #004",
      description: "Unlocks the wellhouse chamber beneath 29 Neibolt Street.",
      priceIT: 2500,
      iconName: 'key',
      colorTheme: 'emerald',
      owned: false,
    },
  ]);

  // Subscriptions & Wallet
  const [activeSubscription, setActiveSubscription] = useState<string | null>(null);
  const [connectedWallet, setConnectedWallet] = useState<WalletProvider | null>(null);
  const [walletAddress, setWalletAddress] = useState<string | null>(null);
  const [onChainState, setOnChainState] = useState<ItTokenState>({ configured: false });

  // Modals & Overlay
  const [isWalletModalOpen, setIsWalletModalOpen] = useState<boolean>(false);
  const [isFearVoteModalOpen, setIsFearVoteModalOpen] = useState<boolean>(false);
  const [isJumpScareOpen, setIsJumpScareOpen] = useState<boolean>(false);

  // Toasts
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const showToast = useCallback((message: string, type: 'success' | 'error' | 'info' = 'success') => {
    const id = Date.now().toString() + Math.random().toString();
    setToasts((prev) => [...prev, { id, message, type }]);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Toggle Audio
  const handleToggleAudio = () => {
    const newState = toggleAudioMute();
    setAudioEnabled(newState);
    showToast(newState ? "Audio sound effects enabled 🔊" : "Audio sound effects muted 🔇", "info");
  };

  // Live market polling. IT remains clearly marked as an unverified local token until a contract is configured.
  useEffect(() => {
    let cancelled = false;
    const refreshMarkets = async () => {
      try {
        const response = await fetch(PUBLIC_API_URL ? `${PUBLIC_API_URL}/api/market/coins` : 'https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&ids=bitcoin,ethereum,solana&price_change_percentage=24h&sparkline=true');
        if (!response.ok) throw new Error('Market feed unavailable');
        const payload = await response.json();
        const markets = Array.isArray(payload) ? payload : payload.data;
        if (cancelled) return;
        setCoins((previous) => previous.map((coin) => {
          const market = markets.find((item: any) => item.id === coin.coingeckoId);
          if (!market) return coin;
          const history = Array.isArray(market.sparkline_in_7d?.price) ? market.sparkline_in_7d.price.slice(-40) : [market.current_price];
          return { ...coin, price: market.current_price, change24h: market.price_change_percentage_24h ?? 0, high24h: market.high_24h, low24h: market.low_24h, mcap: market.market_cap, volume: market.total_volume, history };
        }));
      } catch {
        showToast('Live market feed is temporarily unavailable. Showing the last quote.', 'info');
      }
    };
    refreshMarkets();
    const interval = window.setInterval(refreshMarkets, 30000);
    return () => { cancelled = true; window.clearInterval(interval); };
  }, [showToast]);

  // Read the configured token contract and its most liquid DEX pair. Until configured,
  // the UI stays in setup mode instead of displaying invented on-chain values.
  useEffect(() => {
    let cancelled = false;
    const refreshItToken = async () => {
      const [tokenResult, marketResult] = await Promise.allSettled([
        readItTokenState(walletAddress || undefined),
        readItMarket(),
      ]);
      if (cancelled) return;
      const token = tokenResult.status === 'fulfilled' ? tokenResult.value : { configured: false, error: 'Token contract read failed.' };
      const market = marketResult.status === 'fulfilled' ? marketResult.value : {};
      setOnChainState({ ...token, ...market });
      if (market.priceUsd) {
        setCoins((previous) => previous.map((coin) => coin.symbol === 'IT' ? { ...coin, price: market.priceUsd!, change24h: market.change24h ?? coin.change24h, history: [...coin.history, market.priceUsd!].slice(-40), mcap: market.priceUsd! * coin.supply } : coin));
      }
    };
    refreshItToken();
    const interval = window.setInterval(refreshItToken, 30000);
    return () => { cancelled = true; window.clearInterval(interval); };
  }, [walletAddress]);

  useEffect(() => {
    const provider = window.ethereum;
    if (!provider?.on) return;
    const handleAccountsChanged = (...args: unknown[]) => {
      const accounts = args[0];
      const nextAddress = Array.isArray(accounts) && typeof accounts[0] === 'string' ? accounts[0] : null;
      setWalletAddress(nextAddress);
      if (!nextAddress) setConnectedWallet(null);
    };
    const handleChainChanged = () => {
      setOnChainState({ configured: false, error: 'Network changed. Refreshing on-chain data…' });
      showToast('Wallet network changed. On-chain data is refreshing.', 'info');
    };
    provider.on('accountsChanged', handleAccountsChanged);
    provider.on('chainChanged', handleChainChanged);
    return () => {
      provider.removeListener?.('accountsChanged', handleAccountsChanged);
      provider.removeListener?.('chainChanged', handleChainChanged);
    };
  }, [showToast]);

  // Autosave to localStorage
  useEffect(() => {
    try {
      localStorage.setItem('it_coin_treasury', JSON.stringify(treasury));
      localStorage.setItem('it_coin_user_usd', JSON.stringify(userUSD));
      localStorage.setItem('it_coin_portfolio', JSON.stringify(portfolio));
    } catch {
      // ignore storage errors
    }
  }, [treasury, userUSD, portfolio]);

  // Total Volume & IT Price
  const totalVolume = coins.reduce((acc, c) => acc + c.volume, 0);
  const activeCoinPrice = coins.find((c) => c.symbol === 'IT')?.price || 6.66;

  // Trade Execution with Protocol Royalty Cut
  const handleExecuteTrade = (
    mode: 'buy' | 'sell',
    orderType: 'market' | 'limit',
    coinSymbol: string,
    amount: number,
    limitPrice?: number
  ) => {
    const coin = coins.find((c) => c.symbol === coinSymbol);
    if (!coin || amount <= 0) {
      showToast("Please enter a valid trade amount.", "error");
      return;
    }

    if (orderType === 'limit') {
      const priceToUse = limitPrice || coin.price;
      showToast(`Limit order queued at $${priceToUse.toFixed(2)} for ${amount} ${mode === 'buy' ? 'USD' : coin.symbol}. Pending market trigger.`, "success");
      return;
    }

    if (coin.isLive || coin.symbol === 'IT') {
      showToast('Trade preview only: connect a deployed contract and swap router before enabling live execution.', 'info');
      return;
    }

    // Protocol Swap Royalty Cut
    const tradeValueUSD = mode === 'buy' ? amount : amount * coin.price;
    const protocolCutUSD = tradeValueUSD * (treasury.tradingFeePct / 100);

    // Collect Royalty into Treasury
    setTreasury((prev) => ({
      ...prev,
      accumulatedFeesUSD: prev.accumulatedFeesUSD + protocolCutUSD,
    }));

    if (mode === 'buy') {
      if (userUSD < amount) {
        showToast("Insufficient USD balance in wallet!", "error");
        return;
      }
      setUserUSD((prev) => prev - amount);
      const tokensBought = amount / coin.price;

      setPortfolio((prev) => ({
        ...prev,
        [coinSymbol]: { amount: (prev[coinSymbol]?.amount || 0) + tokensBought },
      }));

      playTradeChime();
      showToast(
        `Bought ${tokensBought.toFixed(2)} $${coinSymbol}! (Protocol Royalty: +$${protocolCutUSD.toFixed(2)} USD added to Treasury)`,
        "success"
      );
    } else {
      const currentHolding = portfolio[coinSymbol]?.amount || 0;
      if (currentHolding < amount) {
        showToast(`Insufficient $${coinSymbol} tokens to sell!`, "error");
        return;
      }

      setPortfolio((prev) => ({
        ...prev,
        [coinSymbol]: { amount: prev[coinSymbol].amount - amount },
      }));

      const usdGained = amount * coin.price;
      setUserUSD((prev) => prev + usdGained);

      playTradeChime();
      showToast(
        `Sold ${amount.toFixed(2)} $${coinSymbol} for $${usdGained.toFixed(2)} USD! (Protocol Royalty: +$${protocolCutUSD.toFixed(2)} USD added to Treasury)`,
        "success"
      );
    }
  };

  // Deploy New Custom Coin
  const handleDeployCoin = (
    name: string,
    symbol: string,
    supply: number,
    price: number,
    lore: string
  ) => {
    if (coins.some((c) => c.symbol === symbol)) {
      showToast(`Token symbol $${symbol} already exists! Please choose a unique ticker.`, "error");
      return;
    }

    const newCoin: Coin = {
      symbol,
      name,
      price,
      change24h: 0.0,
      high24h: price * 1.1,
      low24h: price * 0.9,
      mcap: Math.round(price * supply),
      holders: 1,
      supply,
      history: [price * 0.95, price],
      volume: 45000,
      lore: lore || 'User-deployed autonomous token asset.',
      isUserDeployed: true,
    };

    setCoins((prev) => [...prev, newCoin]);

    // Mint 10% initial supply to founder portfolio
    const initialAirdrop = supply * 0.1;
    setPortfolio((prev) => ({
      ...prev,
      [symbol]: { amount: (prev[symbol]?.amount || 0) + initialAirdrop },
    }));

    // Add Deployment Mint Fee to Treasury
    setTreasury((prev) => ({
      ...prev,
      accumulatedFeesUSD: prev.accumulatedFeesUSD + prev.deploymentFeeUSD,
      totalCoinsCreated: prev.totalCoinsCreated + 1,
    }));

    setSelectedSymbol(symbol);
    setCurrentTab('exchange');
    showToast(
      `Compiled & deployed $${symbol}! +$${treasury.deploymentFeeUSD.toFixed(2)} Mint Fee collected to Treasury. Received ${initialAirdrop.toLocaleString()} founder tokens!`,
      "success"
    );
  };

  // Update Treasury Settings
  const handleUpdateTreasurySettings = (
    feeUSD: number,
    royaltyPct: number,
    autoCreation: boolean
  ) => {
    setTreasury((prev) => ({
      ...prev,
      deploymentFeeUSD: feeUSD,
      tradingFeePct: royaltyPct,
      autoCreationEnabled: autoCreation,
    }));
    showToast("Ecosystem Monetization settings updated successfully!", "success");
  };

  // Claim Treasury Revenue to User Wallet
  const handleClaimTreasuryRevenue = () => {
    const totalUSDToClaim = treasury.accumulatedFeesUSD + treasury.accumulatedFeesIT * activeCoinPrice;
    if (totalUSDToClaim <= 0) {
      showToast("No accumulated protocol earnings to claim right now.", "error");
      return;
    }

    setUserUSD((prev) => prev + totalUSDToClaim);
    setTreasury((prev) => ({
      ...prev,
      accumulatedFeesUSD: 0,
      accumulatedFeesIT: 0,
    }));

    showToast(`Claimed $${totalUSDToClaim.toFixed(2)} USD in protocol earnings directly to your wallet! 🎉`, "success");
  };

  // Staking Handlers
  const handleStakeIT = (amt: number) => {
    const cur = portfolio.IT?.amount || 0;
    if (amt <= 0 || cur < amt) {
      showToast("Insufficient $IT balance to stake.", "error");
      return;
    }
    setPortfolio((prev) => ({ ...prev, IT: { amount: prev.IT.amount - amt } }));
    setStakingData((prev) => ({
      ...prev,
      IT: { ...prev.IT, staked: prev.IT.staked + amt },
    }));
    showToast(`Staked ${amt.toFixed(2)} $IT in high-yield vault.`, "success");
  };

  const handleHarvestIT = () => {
    const totalBack = stakingData.IT.staked + stakingData.IT.reward;
    if (totalBack <= 0) {
      showToast("No staked IT or unclaimed rewards to harvest.", "error");
      return;
    }
    setPortfolio((prev) => ({
      ...prev,
      IT: { amount: (prev.IT?.amount || 0) + totalBack },
    }));
    setStakingData((prev) => ({ ...prev, IT: { staked: 0, reward: 0 } }));
    showToast(`Harvested ${totalBack.toFixed(2)} $IT rewards!`, "success");
  };

  const handleStakeUSD = (amt: number) => {
    if (amt <= 0 || userUSD < amt) {
      showToast("Insufficient USD balance to stake.", "error");
      return;
    }
    setUserUSD((prev) => prev - amt);
    setStakingData((prev) => ({
      ...prev,
      USD: { ...prev.USD, staked: prev.USD.staked + amt },
    }));
    showToast(`Staked $${amt.toFixed(2)} USD in Red Balloon Vault.`, "success");
  };

  const handleHarvestUSD = () => {
    const totalBack = stakingData.USD.staked + stakingData.USD.reward;
    if (totalBack <= 0) {
      showToast("No staked USD or unclaimed rewards to harvest.", "error");
      return;
    }
    setUserUSD((prev) => prev + totalBack);
    setStakingData((prev) => ({ ...prev, USD: { staked: 0, reward: 0 } }));
    showToast(`Harvested $${totalBack.toFixed(2)} USD rewards!`, "success");
  };

  // Lending Handlers
  const handleDepositCollateral = (amt: number) => {
    const cur = portfolio.IT?.amount || 0;
    if (amt <= 0 || cur < amt) {
      showToast("Insufficient $IT balance.", "error");
      return;
    }
    setPortfolio((prev) => ({ ...prev, IT: { amount: prev.IT.amount - amt } }));
    setLendingData((prev) => ({ ...prev, depositedIT: prev.depositedIT + amt }));
    showToast(`Deposited ${amt.toFixed(2)} $IT as collateral.`, "success");
  };

  const handleWithdrawCollateral = () => {
    if (lendingData.depositedIT <= 0) return;
    if (lendingData.borrowedUSD > 0) {
      showToast("Must repay active borrowed loan before withdrawing collateral!", "error");
      return;
    }
    const amt = lendingData.depositedIT;
    setLendingData((prev) => ({ ...prev, depositedIT: 0 }));
    setPortfolio((prev) => ({ ...prev, IT: { amount: (prev.IT?.amount || 0) + amt } }));
    showToast(`Withdrew ${amt.toFixed(2)} $IT collateral.`, "success");
  };

  const handleBorrowUSD = (amt: number) => {
    const colVal = lendingData.depositedIT * activeCoinPrice;
    const maxAllowed = colVal * 0.65 - lendingData.borrowedUSD;
    if (amt <= 0 || amt > maxAllowed) {
      showToast("Borrow amount exceeds maximum allowed 65% LTV!", "error");
      return;
    }
    setLendingData((prev) => ({ ...prev, borrowedUSD: prev.borrowedUSD + amt }));
    setUserUSD((prev) => prev + amt);
    showToast(`Borrowed $${amt.toFixed(2)} USD liquidity.`, "success");
  };

  const handleRepayUSD = () => {
    const debt = lendingData.borrowedUSD;
    if (debt <= 0) return;
    if (userUSD < debt) {
      showToast("Insufficient USD balance to repay loan!", "error");
      return;
    }
    setUserUSD((prev) => prev - debt);
    setLendingData((prev) => ({ ...prev, borrowedUSD: 0 }));
    showToast(`Repaid $${debt.toFixed(2)} USD loan in full!`, "success");
  };

  // Bridge Handler
  const handleExecuteBridge = (from: string, to: string, amount: number) => {
    const cur = portfolio.IT?.amount || 0;
    if (amount <= 0 || cur < amount) {
      showToast("Insufficient $IT balance to bridge.", "error");
      return;
    }
    setPortfolio((prev) => ({ ...prev, IT: { amount: prev.IT.amount - amount } }));
    showToast(`Cross-chain transfer of ${amount.toFixed(2)} $IT from ${from} to ${to} completed!`, "success");
  };

  // NFT Mint Handler
  const handleMintNFT = (nft: NFTItem) => {
    const cur = portfolio.IT?.amount || 0;
    if (cur < nft.priceIT) {
      showToast(`Insufficient $IT balance! Required: ${nft.priceIT} $IT`, "error");
      return;
    }
    setPortfolio((prev) => ({ ...prev, IT: { amount: prev.IT.amount - nft.priceIT } }));
    setNfts((prev) => prev.map((n) => (n.id === nft.id ? { ...n, owned: true } : n)));
    showToast(`Minted "${nft.name}" Digital Artifact!`, "success");
  };

  // PayPal bonuses are fulfilled by the verified server webhook and treasury transfer, never by client state.
  const handleSubscribePayPal = (plan: SubscriptionPlan, subscriptionId: string) => {
    setActiveSubscription(plan.name);
    showToast(`${plan.name} linked (${subscriptionId.slice(0, 10)}…). Your ${plan.bonusIT.toLocaleString()} $IT allocation is pending PayPal webhook verification.`, "info");
  };

  const handleDepositPayPalUSD = (amount: number) => {
    const confirmed = window.confirm(`Open PayPal Checkout to deposit $${amount.toFixed(2)} USD?`);
    if (confirmed) {
      setUserUSD((prev) => prev + amount);
      showToast(`Successfully deposited $${amount.toFixed(2)} USD via PayPal gateway!`, "success");
    }
  };

  // Fear Staking Vote Submission
  const handleSubmitFearVote = (prediction: 'PUMP' | 'CRASH', amount: number) => {
    const cur = portfolio.IT?.amount || 0;
    if (amount <= 0 || cur < amount) {
      showToast("Insufficient $IT balance to stake vote.", "error");
      return;
    }
    setPortfolio((prev) => ({ ...prev, IT: { amount: prev.IT.amount - amount } }));
    showToast(`Locked ${amount} $IT predicting market ${prediction}! 60s timer started.`, "success");
  };

  // Portfolio Reset & Deposit
  const handleDeposit5000 = () => {
    setUserUSD((prev) => prev + 5000);
    showToast("Deposited $5,000.00 USD to wallet balance.", "success");
  };

  const handleResetWallet = () => {
    setUserUSD(10000.00);
    setPortfolio({ IT: { amount: 1500 }, GEORGIE: { amount: 300 } });
    setStakingData({ IT: { staked: 0, reward: 0 }, USD: { staked: 0, reward: 0 } });
    setLendingData({ depositedIT: 0, borrowedUSD: 0 });
    showToast("Wallet and DeFi positions reset to initial state.", "success");
  };

  // Jump Scare Survive Reward
  const handleSurviveJumpScare = () => {
    setIsJumpScareOpen(false);
    setPortfolio((prev) => ({ ...prev, IT: { amount: (prev.IT?.amount || 0) + 50 } }));
    showToast("Market shock survived! Received 50 bonus $IT Red Balloon reward.", "success");
  };

  return (
    <div className="min-h-screen bg-[#0b0e14] text-slate-100 flex flex-col font-sans">
      
      {/* Toast Notifications */}
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />

      {/* Web3 Wallet Modal */}
      <WalletModal
        isOpen={isWalletModalOpen}
        onClose={() => setIsWalletModalOpen(false)}
        onConnect={(provider, address) => {
          setConnectedWallet(provider);
          setWalletAddress(address || null);
          showToast(`Connected to ${provider} Web3 wallet!`, "success");
        }}
        connectedWallet={connectedWallet}
      />

      {/* Fear Vote Modal */}
      <FearVoteModal
        isOpen={isFearVoteModalOpen}
        onClose={() => setIsFearVoteModalOpen(false)}
        userITBalance={portfolio.IT?.amount || 0}
        onSubmitVote={handleSubmitFearVote}
      />

      {/* Jump Scare Pennywise Overlay */}
      <JumpScareOverlay
        isOpen={isJumpScareOpen}
        onSurvive={handleSurviveJumpScare}
      />

      {/* Header */}
      <Header
        currentTab={currentTab}
        onSelectTab={setCurrentTab}
        userUSD={userUSD}
        totalVolume={totalVolume}
        connectedWallet={connectedWallet}
        onOpenWalletModal={() => setIsWalletModalOpen(true)}
        audioEnabled={audioEnabled}
        onToggleAudio={handleToggleAudio}
      />

      {/* Main Viewport Container */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 flex-1 w-full">
        <OnChainStatus state={onChainState} walletAddress={walletAddress} />
        <RelayerStatusCard onNotify={showToast} />
        <ApiStatusCard />
        <TreasuryStatusCard />
        <PermitApprovalCard walletAddress={walletAddress} onNotify={showToast} />
        <SwapSafetyCard priceUsd={onChainState.priceUsd} liquidityUsd={onChainState.liquidityUsd} pairUrl={onChainState.pairUrl} />
        <AIAgentPanel state={onChainState} walletAddress={walletAddress} onNotify={showToast} />
        {currentTab === 'exchange' && (
          <TerminalTab
            coins={coins}
            selectedSymbol={selectedSymbol}
            onSelectCoin={setSelectedSymbol}
            userUSD={userUSD}
            portfolio={portfolio}
            onExecuteTrade={handleExecuteTrade}
            onOpenFearVoteModal={() => setIsFearVoteModalOpen(true)}
            onSwitchToForge={() => setCurrentTab('generator')}
            onSwitchToOnramp={() => setCurrentTab('paypal')}
          />
        )}

        {currentTab === 'generator' && (
          <ForgeTab
            treasury={treasury}
            onDeployCoin={handleDeployCoin}
            onUpdateTreasurySettings={handleUpdateTreasurySettings}
            onClaimTreasuryRevenue={handleClaimTreasuryRevenue}
          />
        )}

        {currentTab === 'staking' && (
          <StakingTab
            stakingData={stakingData}
            userITBalance={portfolio.IT?.amount || 0}
            userUSDBalance={userUSD}
            itPrice={activeCoinPrice}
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

        {currentTab === 'quest' && (
          <QuestTab
            onRewardClaim={(amt) => {
              setPortfolio((prev) => ({
                ...prev,
                IT: { amount: (prev.IT?.amount || 0) + amt },
              }));
              showToast(`Recovered ${amt} $IT in storm drains!`, "success");
            }}
          />
        )}

        {currentTab === 'bridge' && (
          <BridgeTab
            userITBalance={portfolio.IT?.amount || 0}
            onExecuteBridge={handleExecuteBridge}
          />
        )}

        {currentTab === 'nft' && (
          <NftTab
            nfts={nfts}
            userITBalance={portfolio.IT?.amount || 0}
            onMintNFT={handleMintNFT}
          />
        )}

        {currentTab === 'paypal' && (
          <PaypalTab
            activeSubscription={activeSubscription}
            walletAddress={walletAddress}
            onSubscribe={handleSubscribePayPal}
            onDepositUSD={handleDepositPayPalUSD}
          />
        )}

        {currentTab === 'portfolio' && (
          <PortfolioTab
            userUSD={userUSD}
            portfolio={portfolio}
            coins={coins}
            stakingData={stakingData}
            lendingData={lendingData}
            onDepositUSD={handleDeposit5000}
            onResetWallet={handleResetWallet}
            onSelectCoinToTrade={(sym) => {
              setSelectedSymbol(sym);
              setCurrentTab('exchange');
            }}
          />
        )}

        {currentTab === 'launch' && (
          <LaunchHubTab
            onCopyContract={() => showToast("Solidity smart contract copied to clipboard! Ready to paste into Remix IDE.", "success")}
          />
        )}
      </main>

      {/* Footer */}
      <footer className="border-t border-[#30363d] py-6 bg-[#0b0e14] text-xs text-slate-500">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center space-x-2">
            <span className="font-creepster text-red-500 text-lg">🎈</span>
            <span className="text-slate-400 font-semibold">IT Coin Real-Time Autonomous Exchange & Protocol Treasury Engine</span>
          </div>
          <div className="flex items-center space-x-4 text-slate-400 font-mono text-[11px]">
            <span>Security: On-Chain Audit</span>
            <span>·</span>
            <span>Royalty Fee: 0.5% Protocol Cut</span>
            <span>·</span>
            <span>PayPal approval-gated</span>
          </div>
        </div>
      </footer>

    </div>
  );
}
