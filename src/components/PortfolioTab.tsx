import React from 'react';
import { Coin, PortfolioHolding, StakingPool, LendingState } from '../types';
import { Wallet, RefreshCw, PlusCircle, TrendingUp, ArrowRight } from 'lucide-react';

interface PortfolioTabProps {
  userUSD: number;
  portfolio: Record<string, PortfolioHolding>;
  coins: Coin[];
  stakingData: { IT: StakingPool; USD: StakingPool };
  lendingData: LendingState;
  onDepositUSD: () => void;
  onResetWallet: () => void;
  onSelectCoinToTrade: (symbol: string) => void;
}

export const PortfolioTab: React.FC<PortfolioTabProps> = ({
  userUSD,
  portfolio,
  coins,
  stakingData,
  lendingData,
  onDepositUSD,
  onResetWallet,
  onSelectCoinToTrade,
}) => {
  // Calculate total portfolio valuation
  let tokenValuation = 0;
  for (const sym in portfolio) {
    const coin = coins.find((c) => c.symbol === sym);
    if (coin) {
      tokenValuation += portfolio[sym].amount * coin.price;
    }
  }

  const itPrice = coins.find((c) => c.symbol === 'IT')?.price || 1;
  const stakedITVal = (stakingData.IT.staked + stakingData.IT.reward) * itPrice;
  const stakedUSDVal = stakingData.USD.staked + stakingData.USD.reward;
  const collateralITVal = lendingData.depositedIT * itPrice;

  const totalPortfolioVal = 
    userUSD + tokenValuation + stakedITVal + stakedUSDVal + collateralITVal - lendingData.borrowedUSD;

  return (
    <div className="space-y-6">
      
      {/* Portfolio Header Bar */}
      <div className="bg-[#151b22] rounded-2xl p-6 border border-[#30363d] flex flex-col md:flex-row items-start md:items-center justify-between gap-6 shadow-xl">
        <div className="space-y-1">
          <span className="text-xs text-slate-400 uppercase tracking-wider font-semibold">
            Total Net Worth (USD)
          </span>
          <div className="text-3xl md:text-4xl font-mono font-bold text-white">
            ${totalPortfolioVal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
        </div>

        <div className="flex items-center space-x-3">
          <button
            onClick={onDepositUSD}
            className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs sm:text-sm transition shadow flex items-center gap-2"
          >
            <PlusCircle className="w-4 h-4" /> Deposit $5,000 USD
          </button>
          <button
            onClick={onResetWallet}
            className="px-4 py-2.5 rounded-xl bg-[#0b0e14] hover:bg-[#30363d] text-slate-300 font-bold text-xs sm:text-sm transition border border-[#30363d] flex items-center gap-2"
          >
            <RefreshCw className="w-4 h-4" /> Reset Wallet
          </button>
        </div>
      </div>

      {/* Asset Breakdown Table */}
      <div className="bg-[#151b22] rounded-2xl p-6 border border-[#30363d] space-y-4 shadow-xl">
        <h3 className="font-semibold text-white text-base border-b border-[#30363d] pb-3 flex items-center gap-2">
          <Wallet className="w-5 h-5 text-red-500" /> Your Asset Holdings & DeFi Positions
        </h3>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs font-mono">
            <thead>
              <tr className="border-b border-[#30363d] text-slate-400">
                <th className="pb-3 font-medium">Asset</th>
                <th className="pb-3 font-medium">Holdings</th>
                <th className="pb-3 font-medium">Current Price</th>
                <th className="pb-3 font-medium">Total Valuation</th>
                <th className="pb-3 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#30363d]/40">
              
              {/* USD Cash Row */}
              <tr className="hover:bg-[#30363d]/20 transition">
                <td className="py-3.5 flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-full bg-emerald-600/20 border border-emerald-600/50 flex items-center justify-center text-emerald-400 font-bold text-sm">
                    $
                  </div>
                  <div>
                    <div className="font-bold text-white font-sans">US Dollar Cash</div>
                    <div className="text-[10px] text-slate-400">Fiat Cash</div>
                  </div>
                </td>
                <td className="py-3.5 text-white">${userUSD.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                <td className="py-3.5 text-slate-300">$1.00</td>
                <td className="py-3.5 text-emerald-400 font-bold">${userUSD.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                <td className="py-3.5 text-right">
                  <button
                    onClick={onDepositUSD}
                    className="px-3 py-1 bg-emerald-600/20 hover:bg-emerald-600 text-emerald-400 hover:text-white rounded-lg text-xs transition border border-emerald-600/30"
                  >
                    Deposit
                  </button>
                </td>
              </tr>

              {/* Token Holdings Rows */}
              {Object.keys(portfolio).map((sym) => {
                const holding = portfolio[sym];
                const coin = coins.find((c) => c.symbol === sym);
                if (!coin || holding.amount <= 0) return null;
                const val = holding.amount * coin.price;

                return (
                  <tr key={sym} className="hover:bg-[#30363d]/20 transition">
                    <td className="py-3.5 flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-full bg-red-600/20 border border-red-600/50 flex items-center justify-center text-red-400 font-bold font-creepster text-sm">
                        {sym.slice(0, 2)}
                      </div>
                      <div>
                        <div className="font-bold text-white font-sans">{coin.name}</div>
                        <div className="text-[10px] text-slate-400">${sym}</div>
                      </div>
                    </td>
                    <td className="py-3.5 text-white">{holding.amount.toLocaleString()} ${sym}</td>
                    <td className="py-3.5 text-slate-300">${coin.price.toFixed(coin.price < 1 ? 4 : 2)}</td>
                    <td className="py-3.5 text-emerald-400 font-bold">${val.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                    <td className="py-3.5 text-right">
                      <button
                        onClick={() => onSelectCoinToTrade(sym)}
                        className="px-3 py-1 bg-red-600/20 hover:bg-red-600 text-red-400 hover:text-white rounded-lg text-xs transition border border-red-600/30"
                      >
                        Trade
                      </button>
                    </td>
                  </tr>
                );
              })}

              {/* Staked Positions Row */}
              {stakingData.IT.staked > 0 && (
                <tr className="hover:bg-[#30363d]/20 transition">
                  <td className="py-3.5 flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-full bg-amber-600/20 border border-amber-600/50 flex items-center justify-center text-amber-400 font-bold text-xs">
                      VAULT
                    </div>
                    <div>
                      <div className="font-bold text-white font-sans">Staked IT Vault</div>
                      <div className="text-[10px] text-amber-400">142.5% APY Vault</div>
                    </div>
                  </td>
                  <td className="py-3.5 text-white">{(stakingData.IT.staked + stakingData.IT.reward).toFixed(2)} IT</td>
                  <td className="py-3.5 text-slate-300">${itPrice.toFixed(2)}</td>
                  <td className="py-3.5 text-emerald-400 font-bold">${stakedITVal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                  <td className="py-3.5 text-right text-slate-400 text-[11px]">Vault Position</td>
                </tr>
              )}

              {/* Borrowed Debt Row */}
              {lendingData.borrowedUSD > 0 && (
                <tr className="hover:bg-red-950/20 transition">
                  <td className="py-3.5 flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-full bg-red-600/20 border border-red-600/50 flex items-center justify-center text-red-500 font-bold text-xs">
                      DEBT
                    </div>
                    <div>
                      <div className="font-bold text-red-400 font-sans">Borrowed USD Debt</div>
                      <div className="text-[10px] text-red-400">3.5% APR Money Market</div>
                    </div>
                  </td>
                  <td className="py-3.5 text-red-400">-${lendingData.borrowedUSD.toFixed(2)} USD</td>
                  <td className="py-3.5 text-slate-300">$1.00</td>
                  <td className="py-3.5 text-red-500 font-bold">-${lendingData.borrowedUSD.toFixed(2)}</td>
                  <td className="py-3.5 text-right text-red-400 text-[11px]">Active Loan</td>
                </tr>
              )}

            </tbody>
          </table>
        </div>
      </div>

    </div>
  );
};
