import React from 'react';
import { Coin, PortfolioHolding, StakingPool, LendingState, LimitOrder, StockAsset } from '../types';
import { RefreshCw, PlusCircle, X, Mail } from 'lucide-react';

interface PortfolioTabProps {
  userUSD: number;
  portfolio: Record<string, PortfolioHolding>;
  coins: Coin[];
  stocks: StockAsset[];
  stakingData: { IT: StakingPool; USD: StakingPool };
  lendingData: LendingState;
  limitOrders: LimitOrder[];
  activeSubscription: string | null;
  onDepositUSD: () => void;
  onResetWallet: () => void;
  onSelectCoinToTrade: (symbol: string) => void;
  onSelectStockToTrade: (symbol: string) => void;
  onCancelLimitOrder: (orderId: string) => void;
  onEmailDigest?: () => void;
}

export const PortfolioTab: React.FC<PortfolioTabProps> = ({
  userUSD,
  portfolio,
  coins,
  stocks,
  stakingData,
  lendingData,
  limitOrders,
  activeSubscription,
  onDepositUSD,
  onResetWallet,
  onSelectCoinToTrade,
  onSelectStockToTrade,
  onCancelLimitOrder,
  onEmailDigest,
}) => {
  const itPrice = coins.find((c) => c.symbol === 'IT')?.price || 1;
  const openOrders = limitOrders.filter((o) => o.status === 'open');

  // Calculate values across ALL positions (Crypto + Wall St. Equities + DeFi)
  let tokenValuation = 0;
  let equityValuation = 0;
  for (const sym in portfolio) {
    const coin = coins.find((c) => c.symbol === sym);
    if (coin) {
      tokenValuation += portfolio[sym].amount * coin.price;
      continue;
    }
    const stock = stocks.find((s) => s.symbol === sym);
    if (stock) {
      equityValuation += portfolio[sym].amount * stock.price;
    }
  }

  let reservedBuyUSD = 0;
  let reservedSellVal = 0;
  openOrders.forEach((order) => {
    if (order.mode === 'buy') {
      reservedBuyUSD += order.reservedValue;
    } else {
      const c = coins.find((k) => k.symbol === order.symbol);
      const s = stocks.find((k) => k.symbol === order.symbol);
      reservedSellVal += order.reservedValue * (c?.price ?? s?.price ?? order.limitPrice);
    }
  });

  const stakedITVal = (stakingData.IT.staked + stakingData.IT.reward) * itPrice;
  const stakedUSDVal = stakingData.USD.staked + stakingData.USD.reward;
  const collateralITVal = lendingData.depositedIT * itPrice;
  const defiVal = stakedITVal + stakedUSDVal + collateralITVal;

  const netWorth =
    userUSD +
    reservedBuyUSD +
    tokenValuation +
    equityValuation +
    reservedSellVal +
    defiVal -
    lendingData.borrowedUSD;

  const grossAssets = Math.max(1, userUSD + reservedBuyUSD + tokenValuation + equityValuation + defiVal);
  const cashPct = Math.round(((userUSD + reservedBuyUSD) / grossAssets) * 100);
  const cryptoPct = Math.round((tokenValuation / grossAssets) * 100);
  const equityPct = Math.round((equityValuation / grossAssets) * 100);
  const defiPct = Math.max(0, 100 - cashPct - cryptoPct - equityPct);

  return (
    <div className="space-y-6">
      {/* Net Worth Summary Header + Multi-Asset Allocation Bar */}
      <div className="bg-[#11151c] border border-[#242c38] rounded-xl p-6 space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-1">
            <div className="text-xs text-slate-400">
              Total Net Worth (USD){activeSubscription ? ` · ${activeSubscription}` : ''}
            </div>
            <div className="text-3xl sm:text-4xl font-mono tabular-nums font-semibold text-white">
              ${netWorth.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
            <div className="text-xs font-mono tabular-nums text-slate-500 pt-1">
              Cash ${userUSD.toFixed(2)} · Crypto ${tokenValuation.toFixed(2)} · Wall St. ${equityValuation.toFixed(2)} · Debt -${lendingData.borrowedUSD.toFixed(2)}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {onEmailDigest && (
              <button
                type="button"
                onClick={onEmailDigest}
                className="px-4 py-2 rounded-lg bg-[#090b0f] hover:bg-[#1c2330] border border-[#242c38] text-slate-200 text-xs font-medium transition-colors inline-flex items-center gap-1.5"
              >
                <Mail className="w-3.5 h-3.5 text-red-400" />
                <span>Email Snapshot</span>
              </button>
            )}
            <button
              type="button"
              onClick={onDepositUSD}
              className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition-colors inline-flex items-center gap-1.5"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              <span>Add $5,000 Sandbox</span>
            </button>
            <button
              type="button"
              onClick={onResetWallet}
              className="px-4 py-2 rounded-lg bg-[#090b0f] hover:bg-[#1c2330] border border-[#242c38] text-slate-300 text-xs font-medium transition-colors inline-flex items-center gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
          </div>
        </div>

        <div className="space-y-2 pt-4 border-t border-[#242c38]">
          <div className="h-2 w-full rounded-full overflow-hidden flex bg-[#090b0f]">
            <div className="bg-emerald-500 transition-all duration-300" style={{ width: `${cashPct}%` }} />
            <div className="bg-red-500 transition-all duration-300" style={{ width: `${cryptoPct}%` }} />
            <div className="bg-sky-500 transition-all duration-300" style={{ width: `${equityPct}%` }} />
            <div className="bg-amber-500 transition-all duration-300" style={{ width: `${defiPct}%` }} />
          </div>
          <div className="flex flex-wrap gap-x-5 gap-y-1 text-[11px] font-mono tabular-nums text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              Cash {cashPct}%
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-red-500" />
              Crypto {cryptoPct}%
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-sky-500" />
              Wall St. {equityPct}%
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-amber-500" />
              DeFi {defiPct}%
            </span>
          </div>
        </div>
      </div>

      {/* Holdings & DeFi Positions Table */}
      <div className="bg-[#11151c] border border-[#242c38] rounded-xl p-6 space-y-4">
        <h2 className="text-sm font-semibold text-white border-b border-[#242c38] pb-3">
          Balances & Positions
        </h2>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs font-mono tabular-nums">
            <thead>
              <tr className="border-b border-[#242c38] text-slate-500 font-sans">
                <th className="pb-2.5 font-medium">Position</th>
                <th className="pb-2.5 font-medium">Type</th>
                <th className="pb-2.5 font-medium text-right">Amount</th>
                <th className="pb-2.5 font-medium text-right">Price</th>
                <th className="pb-2.5 font-medium text-right">Value (USD)</th>
                <th className="pb-2.5 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#242c38]/60">
              {/* Cash */}
              <tr className="hover:bg-[#161b24]">
                <td className="py-3 text-white font-sans font-semibold">USD Cash</td>
                <td className="py-3 text-slate-400 font-sans">Available</td>
                <td className="py-3 text-right text-slate-200">${userUSD.toFixed(2)}</td>
                <td className="py-3 text-right text-slate-400">$1.00</td>
                <td className="py-3 text-right text-emerald-400 font-semibold">${userUSD.toFixed(2)}</td>
                <td className="py-3 text-right font-sans">
                  <button
                    type="button"
                    onClick={onDepositUSD}
                    className="text-xs text-emerald-400 hover:underline"
                  >
                    Deposit
                  </button>
                </td>
              </tr>

              {/* Reserved Buy USD */}
              {reservedBuyUSD > 0 && (
                <tr className="hover:bg-[#161b24]">
                  <td className="py-3 text-white font-sans font-semibold">USD (Reserved)</td>
                  <td className="py-3 text-amber-400 font-sans">Open Limit Orders</td>
                  <td className="py-3 text-right text-slate-200">${reservedBuyUSD.toFixed(2)}</td>
                  <td className="py-3 text-right text-slate-400">$1.00</td>
                  <td className="py-3 text-right text-amber-400 font-semibold">${reservedBuyUSD.toFixed(2)}</td>
                  <td className="py-3 text-right font-sans text-slate-500">Locked</td>
                </tr>
              )}

              {/* Spot Token & Wall St. Equity Holdings */}
              {Object.keys(portfolio).map((sym) => {
                const amt = portfolio[sym]?.amount || 0;
                if (amt <= 0) return null;
                const coin = coins.find((c) => c.symbol === sym);
                if (coin) {
                  const val = amt * coin.price;
                  return (
                    <tr key={sym} className="hover:bg-[#161b24]">
                      <td className="py-3 text-white font-sans font-semibold">{coin.name}</td>
                      <td className="py-3 text-slate-400 font-sans">Crypto ({sym})</td>
                      <td className="py-3 text-right text-slate-200">{amt.toFixed(2)} {sym}</td>
                      <td className="py-3 text-right text-slate-400">${coin.price.toFixed(coin.price < 1 ? 4 : 2)}</td>
                      <td className="py-3 text-right text-white font-semibold">${val.toFixed(2)}</td>
                      <td className="py-3 text-right font-sans">
                        <button
                          type="button"
                          onClick={() => onSelectCoinToTrade(sym)}
                          className="text-xs text-red-400 hover:underline"
                        >
                          Trade
                        </button>
                      </td>
                    </tr>
                  );
                }
                const stock = stocks.find((s) => s.symbol === sym);
                if (stock) {
                  const val = amt * stock.price;
                  return (
                    <tr key={sym} className="hover:bg-[#161b24]">
                      <td className="py-3 text-white font-sans font-semibold">{stock.name}</td>
                      <td className="py-3 text-sky-400 font-sans">{stock.exchange} ({sym})</td>
                      <td className="py-3 text-right text-slate-200">{amt.toFixed(4)} sh</td>
                      <td className="py-3 text-right text-slate-400">${stock.price.toFixed(2)}</td>
                      <td className="py-3 text-right text-white font-semibold">${val.toFixed(2)}</td>
                      <td className="py-3 text-right font-sans">
                        <button
                          type="button"
                          onClick={() => onSelectStockToTrade(sym)}
                          className="text-xs text-sky-400 hover:underline"
                        >
                          Wall St.
                        </button>
                      </td>
                    </tr>
                  );
                }
                return null;
              })}

              {/* Staked IT Vault */}
              {(stakingData.IT.staked > 0 || stakingData.IT.reward > 0) && (
                <tr className="hover:bg-[#161b24]">
                  <td className="py-3 text-white font-sans font-semibold">IT Yield Vault</td>
                  <td className="py-3 text-amber-400 font-sans">Staked + Rewards</td>
                  <td className="py-3 text-right text-slate-200">
                    {(stakingData.IT.staked + stakingData.IT.reward).toFixed(4)} IT
                  </td>
                  <td className="py-3 text-right text-slate-400">${itPrice.toFixed(2)}</td>
                  <td className="py-3 text-right text-emerald-400 font-semibold">${stakedITVal.toFixed(2)}</td>
                  <td className="py-3 text-right font-sans text-slate-500">Earning</td>
                </tr>
              )}

              {/* Staked USD Vault */}
              {(stakingData.USD.staked > 0 || stakingData.USD.reward > 0) && (
                <tr className="hover:bg-[#161b24]">
                  <td className="py-3 text-white font-sans font-semibold">USD Yield Vault</td>
                  <td className="py-3 text-amber-400 font-sans">Staked + Rewards</td>
                  <td className="py-3 text-right text-slate-200">${stakedUSDVal.toFixed(2)}</td>
                  <td className="py-3 text-right text-slate-400">$1.00</td>
                  <td className="py-3 text-right text-emerald-400 font-semibold">${stakedUSDVal.toFixed(2)}</td>
                  <td className="py-3 text-right font-sans text-slate-500">Earning</td>
                </tr>
              )}

              {/* Deposited Lending Collateral */}
              {lendingData.depositedIT > 0 && (
                <tr className="hover:bg-[#161b24]">
                  <td className="py-3 text-white font-sans font-semibold">IT Collateral</td>
                  <td className="py-3 text-slate-400 font-sans">Lending Vault</td>
                  <td className="py-3 text-right text-slate-200">{lendingData.depositedIT.toFixed(2)} IT</td>
                  <td className="py-3 text-right text-slate-400">${itPrice.toFixed(2)}</td>
                  <td className="py-3 text-right text-white font-semibold">${collateralITVal.toFixed(2)}</td>
                  <td className="py-3 text-right font-sans text-slate-500">Collateral</td>
                </tr>
              )}

              {/* Borrowed Debt */}
              {lendingData.borrowedUSD > 0 && (
                <tr className="hover:bg-red-950/20">
                  <td className="py-3 text-red-400 font-sans font-semibold">Borrowed USD</td>
                  <td className="py-3 text-red-400 font-sans">Loan Liability</td>
                  <td className="py-3 text-right text-red-400">-${lendingData.borrowedUSD.toFixed(2)}</td>
                  <td className="py-3 text-right text-slate-400">$1.00</td>
                  <td className="py-3 text-right text-red-400 font-semibold">-${lendingData.borrowedUSD.toFixed(2)}</td>
                  <td className="py-3 text-right font-sans text-red-400">3.5% APR</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Open Limit Orders */}
      {openOrders.length > 0 && (
        <div className="bg-[#11151c] border border-[#242c38] rounded-xl p-6 space-y-3">
          <h2 className="text-sm font-semibold text-white">Open Limit Orders ({openOrders.length})</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs font-mono tabular-nums">
              <thead>
                <tr className="border-b border-[#242c38] text-slate-500 font-sans">
                  <th className="pb-2 font-medium">Pair</th>
                  <th className="pb-2 font-medium">Side</th>
                  <th className="pb-2 font-medium text-right">Reserved</th>
                  <th className="pb-2 font-medium text-right">Target</th>
                  <th className="pb-2 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#242c38]/50">
                {openOrders.map((order) => (
                  <tr key={order.id} className="hover:bg-[#161b24]">
                    <td className="py-2.5 text-white font-semibold">{order.symbol}/USD</td>
                    <td className={`py-2.5 uppercase ${order.mode === 'buy' ? 'text-emerald-400' : 'text-red-400'}`}>
                      {order.mode}
                    </td>
                    <td className="py-2.5 text-right text-slate-200">
                      {order.mode === 'buy'
                        ? `$${order.reservedValue.toFixed(2)}`
                        : `${order.reservedValue.toFixed(2)} ${order.symbol}`}
                    </td>
                    <td className="py-2.5 text-right text-white">
                      ${order.limitPrice.toFixed(order.limitPrice < 1 ? 4 : 2)}
                    </td>
                    <td className="py-2.5 text-right font-sans">
                      <button
                        type="button"
                        onClick={() => onCancelLimitOrder(order.id)}
                        className="inline-flex items-center gap-1 text-slate-300 hover:text-red-400"
                      >
                        <X className="w-3.5 h-3.5" />
                        <span>Cancel</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
