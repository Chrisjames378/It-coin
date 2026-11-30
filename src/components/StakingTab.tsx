import React, { useState } from 'react';
import { StakingPool } from '../types';
import { Vault, Coins, DollarSign, Award, ArrowDownToLine, Flame } from 'lucide-react';

interface StakingTabProps {
  stakingData: { IT: StakingPool; USD: StakingPool };
  userITBalance: number;
  userUSDBalance: number;
  itPrice: number;
  onStakeIT: (amount: number) => void;
  onHarvestIT: () => void;
  onStakeUSD: (amount: number) => void;
  onHarvestUSD: () => void;
}

export const StakingTab: React.FC<StakingTabProps> = ({
  stakingData,
  userITBalance,
  userUSDBalance,
  itPrice,
  onStakeIT,
  onHarvestIT,
  onStakeUSD,
  onHarvestUSD,
}) => {
  const [stakeITAmt, setStakeITAmt] = useState<string>('');
  const [stakeUSDAmt, setStakeUSDAmt] = useState<string>('');

  const tvlITUSD = stakingData.IT.staked * itPrice;
  const tvlTotal = tvlITUSD + stakingData.USD.staked;

  const handleITStake = (e: React.FormEvent) => {
    e.preventDefault();
    const val = parseFloat(stakeITAmt) || 0;
    if (val > 0) {
      onStakeIT(val);
      setStakeITAmt('');
    }
  };

  const handleUSDStake = (e: React.FormEvent) => {
    e.preventDefault();
    const val = parseFloat(stakeUSDAmt) || 0;
    if (val > 0) {
      onStakeUSD(val);
      setStakeUSDAmt('');
    }
  };

  return (
    <div className="space-y-6">
      
      {/* Banner */}
      <div className="bg-gradient-to-r from-[#151b22] via-[#1a1622] to-[#151b22] rounded-2xl p-6 md:p-8 border border-amber-900/40 shadow-2xl flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div>
          <span className="bg-amber-500/20 text-amber-400 text-xs px-2.5 py-1 rounded-full border border-amber-500/30 uppercase tracking-wider font-semibold">
            High Yield Vaults
          </span>
          <h2 className="text-3xl font-bold text-white mt-3 tracking-wide">Liquidity Staking Pools</h2>
          <p className="text-slate-400 text-sm mt-1 max-w-xl">
            Deposit IT Coins or USD stablecoin assets into autonomous vaults to earn passive real-time yield compounding automatically!
          </p>
        </div>

        <div className="bg-[#0b0e14] p-5 rounded-2xl border border-[#30363d] text-center min-w-[220px]">
          <div className="text-xs text-slate-400 uppercase font-semibold">Total Value Locked (TVL)</div>
          <div className="text-3xl font-mono font-bold text-amber-400 mt-1">
            ${tvlTotal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
        </div>
      </div>

      {/* Vault Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 max-w-4xl mx-auto">
        
        {/* IT Coin Vault */}
        <div className="bg-[#151b22] rounded-2xl p-6 border border-[#30363d] flex flex-col justify-between space-y-5 relative overflow-hidden shadow-xl">
          <div>
            <div className="flex items-center justify-between mb-4 border-b border-[#30363d] pb-3">
              <div className="flex items-center gap-2">
                <div className="w-9 h-9 rounded-full bg-red-600/20 border border-red-600/50 flex items-center justify-center font-creepster text-red-500 text-lg">
                  IT
                </div>
                <div>
                  <h3 className="font-bold text-white text-base">IT Coin Yield Vault</h3>
                  <p className="text-[11px] text-slate-400">Autonomous Liquidity Staking</p>
                </div>
              </div>
              <span className="bg-emerald-500/20 text-emerald-400 text-xs px-2.5 py-1 rounded-full font-mono font-bold border border-emerald-500/30">
                142.5% APY
              </span>
            </div>

            <div className="space-y-2.5 text-xs font-mono bg-[#0b0e14] p-4 rounded-xl border border-[#30363d]">
              <div className="flex justify-between text-slate-400">
                <span>Staked Balance:</span>
                <span className="text-white font-bold">{stakingData.IT.staked.toFixed(2)} IT</span>
              </div>
              <div className="flex justify-between text-slate-400">
                <span>USD Value:</span>
                <span className="text-slate-300">${(stakingData.IT.staked * itPrice).toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-slate-400 pt-2 border-t border-[#30363d]">
                <span>Unclaimed Rewards:</span>
                <span className="text-amber-400 font-bold">{stakingData.IT.reward.toFixed(4)} IT</span>
              </div>
            </div>
          </div>

          <div className="space-y-3">
            <form onSubmit={handleITStake} className="space-y-2">
              <div className="flex justify-between text-[11px] text-slate-400">
                <span>Stake IT Tokens</span>
                <button
                  type="button"
                  onClick={() => setStakeITAmt(userITBalance.toString())}
                  className="text-red-400 hover:underline font-mono"
                >
                  Max ({userITBalance.toFixed(2)})
                </button>
              </div>
              <input
                type="number"
                step="any"
                value={stakeITAmt}
                onChange={(e) => setStakeITAmt(e.target.value)}
                placeholder="Amount of IT to stake"
                className="w-full bg-[#0b0e14] border border-[#30363d] rounded-xl px-3.5 py-2.5 text-xs font-mono text-white focus:outline-none focus:border-red-600"
              />
              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="submit"
                  className="py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-xs transition shadow-md shadow-red-900/30 flex items-center justify-center gap-1.5"
                >
                  <Coins className="w-3.5 h-3.5" /> Stake IT
                </button>
                <button
                  type="button"
                  onClick={onHarvestIT}
                  className="py-2.5 rounded-xl bg-[#0b0e14] hover:bg-[#30363d] text-slate-300 font-bold text-xs transition border border-[#30363d] flex items-center justify-center gap-1.5"
                >
                  <ArrowDownToLine className="w-3.5 h-3.5" /> Harvest
                </button>
              </div>
            </form>
          </div>
        </div>

        {/* Red Balloon USD Vault */}
        <div className="bg-[#151b22] rounded-2xl p-6 border border-[#30363d] flex flex-col justify-between space-y-5 relative overflow-hidden shadow-xl">
          <div>
            <div className="flex items-center justify-between mb-4 border-b border-[#30363d] pb-3">
              <div className="flex items-center gap-2">
                <div className="w-9 h-9 rounded-full bg-amber-600/20 border border-amber-600/50 flex items-center justify-center text-amber-500 font-bold text-lg">
                  🎈
                </div>
                <div>
                  <h3 className="font-bold text-white text-base">Red Balloon USD Vault</h3>
                  <p className="text-[11px] text-slate-400">Fiat Yield Pool</p>
                </div>
              </div>
              <span className="bg-emerald-500/20 text-emerald-400 text-xs px-2.5 py-1 rounded-full font-mono font-bold border border-emerald-500/30">
                88.2% APY
              </span>
            </div>

            <div className="space-y-2.5 text-xs font-mono bg-[#0b0e14] p-4 rounded-xl border border-[#30363d]">
              <div className="flex justify-between text-slate-400">
                <span>Staked USD Balance:</span>
                <span className="text-white font-bold">${stakingData.USD.staked.toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-slate-400 pt-2 border-t border-[#30363d]">
                <span>Unclaimed Rewards:</span>
                <span className="text-emerald-400 font-bold">${stakingData.USD.reward.toFixed(2)} USD</span>
              </div>
            </div>
          </div>

          <div className="space-y-3">
            <form onSubmit={handleUSDStake} className="space-y-2">
              <div className="flex justify-between text-[11px] text-slate-400">
                <span>Stake USD</span>
                <button
                  type="button"
                  onClick={() => setStakeUSDAmt(userUSDBalance.toString())}
                  className="text-amber-400 hover:underline font-mono"
                >
                  Max (${userUSDBalance.toFixed(2)})
                </button>
              </div>
              <input
                type="number"
                step="any"
                value={stakeUSDAmt}
                onChange={(e) => setStakeUSDAmt(e.target.value)}
                placeholder="USD amount to stake"
                className="w-full bg-[#0b0e14] border border-[#30363d] rounded-xl px-3.5 py-2.5 text-xs font-mono text-white focus:outline-none focus:border-red-600"
              />
              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="submit"
                  className="py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs transition shadow-md shadow-emerald-900/30 flex items-center justify-center gap-1.5"
                >
                  <DollarSign className="w-3.5 h-3.5" /> Stake USD
                </button>
                <button
                  type="button"
                  onClick={onHarvestUSD}
                  className="py-2.5 rounded-xl bg-[#0b0e14] hover:bg-[#30363d] text-slate-300 font-bold text-xs transition border border-[#30363d] flex items-center justify-center gap-1.5"
                >
                  <Award className="w-3.5 h-3.5" /> Harvest
                </button>
              </div>
            </form>
          </div>
        </div>

      </div>
    </div>
  );
};
