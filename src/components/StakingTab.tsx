import React, { useState } from 'react';
import { StakingPool } from '../types';
import { Coins, DollarSign, ArrowDownToLine } from 'lucide-react';

interface StakingTabProps {
  stakingData: { IT: StakingPool; USD: StakingPool };
  userITBalance: number;
  userUSDBalance: number;
  itPrice: number;
  nftBoostPct: number;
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
  nftBoostPct,
  onStakeIT,
  onHarvestIT,
  onStakeUSD,
  onHarvestUSD,
}) => {
  const [stakeITAmt, setStakeITAmt] = useState<string>('');
  const [stakeUSDAmt, setStakeUSDAmt] = useState<string>('');

  const tvlTotal = stakingData.IT.staked * itPrice + stakingData.USD.staked;
  const effectiveItApy = 142.5 * (1 + nftBoostPct / 100);
  const effectiveUsdApy = 88.2 * (1 + nftBoostPct / 100);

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
      <div className="bg-[#11151c] border border-[#242c38] rounded-xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div>
          <h1 className="text-xl font-semibold text-white">Staking Vaults</h1>
          <p className="text-xs text-slate-400 mt-1">
            Stake $IT or USD to earn live compounding rewards
            {nftBoostPct > 0 ? ` · +${nftBoostPct}% artifact yield boost active` : ' · Collect artifacts in Rewards to boost APY'}
          </p>
        </div>

        <div className="text-left md:text-right">
          <div className="text-[11px] text-slate-500">Total Value Locked</div>
          <div className="text-2xl font-mono tabular-nums font-semibold text-white">
            ${tvlTotal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* IT Vault */}
        <div className="bg-[#11151c] border border-[#242c38] rounded-xl p-6 space-y-5 flex flex-col justify-between">
          <div className="space-y-4">
            <div className="flex items-center justify-between border-b border-[#242c38] pb-3">
              <div>
                <h2 className="text-sm font-semibold text-white">IT Yield Vault</h2>
                <p className="text-xs text-slate-500">Liquid staking pool</p>
              </div>
              <span className="font-mono tabular-nums text-xs font-semibold text-emerald-400">
                {effectiveItApy.toFixed(1)}% APY
              </span>
            </div>

            <div className="bg-[#090b0f] border border-[#242c38]/80 rounded-lg p-4 space-y-2 text-xs font-mono tabular-nums">
              <div className="flex justify-between text-slate-400">
                <span className="font-sans">Staked Balance</span>
                <span className="text-white">{stakingData.IT.staked.toFixed(2)} IT</span>
              </div>
              <div className="flex justify-between text-slate-400">
                <span className="font-sans">USD Value</span>
                <span className="text-slate-300">${(stakingData.IT.staked * itPrice).toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-slate-400 pt-2 border-t border-[#242c38]">
                <span className="font-sans">Unclaimed Rewards</span>
                <span className="text-amber-400 font-semibold">{stakingData.IT.reward.toFixed(4)} IT</span>
              </div>
            </div>
          </div>

          <form onSubmit={handleITStake} className="space-y-3">
            <div className="flex justify-between text-xs text-slate-400">
              <label>Amount (IT)</label>
              <button
                type="button"
                onClick={() => setStakeITAmt(userITBalance.toFixed(4))}
                className="font-mono text-red-400 hover:underline"
              >
                MAX ({userITBalance.toFixed(2)})
              </button>
            </div>
            <input
              type="number"
              step="any"
              value={stakeITAmt}
              onChange={(e) => setStakeITAmt(e.target.value)}
              placeholder="0.00"
              className="w-full bg-[#090b0f] border border-[#242c38] rounded-lg px-3.5 py-2.5 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-red-500"
            />
            <div className="grid grid-cols-2 gap-2">
              <button
                type="submit"
                className="py-2.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold transition-colors inline-flex items-center justify-center gap-1.5"
              >
                <Coins className="w-3.5 h-3.5" /> Stake IT
              </button>
              <button
                type="button"
                onClick={onHarvestIT}
                className="py-2.5 rounded-lg bg-[#090b0f] hover:bg-[#1c2330] border border-[#242c38] text-slate-200 text-xs font-medium transition-colors inline-flex items-center justify-center gap-1.5"
              >
                <ArrowDownToLine className="w-3.5 h-3.5" /> Harvest
              </button>
            </div>
          </form>
        </div>

        {/* USD Vault */}
        <div className="bg-[#11151c] border border-[#242c38] rounded-xl p-6 space-y-5 flex flex-col justify-between">
          <div className="space-y-4">
            <div className="flex items-center justify-between border-b border-[#242c38] pb-3">
              <div>
                <h2 className="text-sm font-semibold text-white">USD Yield Vault</h2>
                <p className="text-xs text-slate-500">Stablecoin reserve pool</p>
              </div>
              <span className="font-mono tabular-nums text-xs font-semibold text-emerald-400">
                {effectiveUsdApy.toFixed(1)}% APY
              </span>
            </div>

            <div className="bg-[#090b0f] border border-[#242c38]/80 rounded-lg p-4 space-y-2 text-xs font-mono tabular-nums">
              <div className="flex justify-between text-slate-400">
                <span className="font-sans">Staked Balance</span>
                <span className="text-white">${stakingData.USD.staked.toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-slate-400 pt-2 border-t border-[#242c38]">
                <span className="font-sans">Unclaimed Rewards</span>
                <span className="text-emerald-400 font-semibold">${stakingData.USD.reward.toFixed(2)}</span>
              </div>
            </div>
          </div>

          <form onSubmit={handleUSDStake} className="space-y-3">
            <div className="flex justify-between text-xs text-slate-400">
              <label>Amount (USD)</label>
              <button
                type="button"
                onClick={() => setStakeUSDAmt(userUSDBalance.toFixed(2))}
                className="font-mono text-emerald-400 hover:underline"
              >
                MAX (${userUSDBalance.toFixed(2)})
              </button>
            </div>
            <input
              type="number"
              step="any"
              value={stakeUSDAmt}
              onChange={(e) => setStakeUSDAmt(e.target.value)}
              placeholder="0.00"
              className="w-full bg-[#090b0f] border border-[#242c38] rounded-lg px-3.5 py-2.5 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-red-500"
            />
            <div className="grid grid-cols-2 gap-2">
              <button
                type="submit"
                className="py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition-colors inline-flex items-center justify-center gap-1.5"
              >
                <DollarSign className="w-3.5 h-3.5" /> Stake USD
              </button>
              <button
                type="button"
                onClick={onHarvestUSD}
                className="py-2.5 rounded-lg bg-[#090b0f] hover:bg-[#1c2330] border border-[#242c38] text-slate-200 text-xs font-medium transition-colors inline-flex items-center justify-center gap-1.5"
              >
                <ArrowDownToLine className="w-3.5 h-3.5" /> Harvest
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
