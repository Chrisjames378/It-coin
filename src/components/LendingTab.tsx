import React, { useState } from 'react';
import { LendingState } from '../types';
import { HandCoins, ShieldCheck, AlertTriangle, ArrowUpRight, ArrowDownLeft } from 'lucide-react';

interface LendingTabProps {
  lendingData: LendingState;
  userITBalance: number;
  userUSDBalance: number;
  itPrice: number;
  onDepositCollateral: (amount: number) => void;
  onWithdrawCollateral: () => void;
  onBorrowUSD: (amount: number) => void;
  onRepayUSD: () => void;
}

export const LendingTab: React.FC<LendingTabProps> = ({
  lendingData,
  userITBalance,
  userUSDBalance,
  itPrice,
  onDepositCollateral,
  onWithdrawCollateral,
  onBorrowUSD,
  onRepayUSD,
}) => {
  const [depositInput, setDepositInput] = useState<string>('');
  const [borrowInput, setBorrowInput] = useState<string>('');

  const collateralValueUSD = lendingData.depositedIT * itPrice;
  const maxBorrowUSD = collateralValueUSD * 0.65;
  const availableToBorrow = Math.max(0, maxBorrowUSD - lendingData.borrowedUSD);

  // Health factor calculation
  let healthFactor = '∞ Safe';
  let healthColor = 'text-emerald-400';
  if (lendingData.borrowedUSD > 0) {
    const hf = (collateralValueUSD * 0.8) / lendingData.borrowedUSD;
    healthFactor = hf.toFixed(2);
    if (hf < 1.1) healthColor = 'text-red-500';
    else if (hf < 1.5) healthColor = 'text-amber-400';
    else healthColor = 'text-emerald-400';
  }

  const handleDeposit = (e: React.FormEvent) => {
    e.preventDefault();
    const val = parseFloat(depositInput) || 0;
    if (val > 0) {
      onDepositCollateral(val);
      setDepositInput('');
    }
  };

  const handleBorrow = (e: React.FormEvent) => {
    e.preventDefault();
    const val = parseFloat(borrowInput) || 0;
    if (val > 0) {
      onBorrowUSD(val);
      setBorrowInput('');
    }
  };

  return (
    <div className="space-y-6">
      
      {/* Banner */}
      <div className="bg-gradient-to-r from-[#151b22] via-[#151f19] to-[#151b22] rounded-2xl p-6 md:p-8 border border-emerald-900/40 shadow-2xl flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div>
          <span className="bg-emerald-500/20 text-emerald-400 text-xs px-2.5 py-1 rounded-full border border-emerald-500/30 uppercase tracking-wider font-semibold">
            Decentralized Money Market
          </span>
          <h2 className="text-3xl font-bold text-white mt-3 tracking-wide">Crypto Lending & Borrowing</h2>
          <p className="text-slate-400 text-sm mt-1 max-w-xl">
            Deposit your IT Coin as collateral to borrow stable USD liquidity without liquidating your crypto position. Maximum 65% LTV allowance.
          </p>
        </div>

        <div className="bg-[#0b0e14] p-5 rounded-2xl border border-[#30363d] text-center min-w-[200px]">
          <div className="text-xs text-slate-400 uppercase font-semibold">Health Factor</div>
          <div className={`text-2xl font-mono font-bold mt-1 ${healthColor}`}>
            {healthFactor}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        
        {/* Deposit Collateral Card */}
        <div className="bg-[#151b22] rounded-2xl p-6 border border-[#30363d] space-y-5">
          <div className="border-b border-[#30363d] pb-3 flex items-center justify-between">
            <h3 className="font-bold text-white text-base flex items-center gap-2">
              <ArrowUpRight className="w-5 h-5 text-emerald-400" /> Collateral Vault ($IT)
            </h3>
            <span className="text-xs font-mono text-slate-400">
              Wallet: {userITBalance.toFixed(2)} IT
            </span>
          </div>

          <div className="bg-[#0b0e14] p-4 rounded-xl border border-[#30363d] space-y-2 text-xs font-mono">
            <div className="flex justify-between text-slate-400">
              <span>Deposited Collateral:</span>
              <span className="text-white font-bold">{lendingData.depositedIT.toFixed(2)} IT</span>
            </div>
            <div className="flex justify-between text-slate-400">
              <span>Collateral Value (USD):</span>
              <span className="text-emerald-400 font-bold">${collateralValueUSD.toFixed(2)}</span>
            </div>
          </div>

          <form onSubmit={handleDeposit} className="space-y-3">
            <div>
              <div className="flex justify-between text-xs text-slate-400 mb-1">
                <span>Amount to Deposit ($IT)</span>
                <button
                  type="button"
                  onClick={() => setDepositInput(userITBalance.toString())}
                  className="text-emerald-400 hover:underline font-mono"
                >
                  MAX
                </button>
              </div>
              <input
                type="number"
                step="any"
                value={depositInput}
                onChange={(e) => setDepositInput(e.target.value)}
                placeholder="0.00 IT"
                className="w-full bg-[#0b0e14] border border-[#30363d] rounded-xl p-3 text-xs font-mono text-white focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="submit"
                className="py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs transition shadow-md shadow-emerald-900/30"
              >
                Deposit Collateral
              </button>
              <button
                type="button"
                onClick={onWithdrawCollateral}
                className="py-3 rounded-xl bg-[#0b0e14] hover:bg-[#30363d] text-slate-300 font-bold text-xs transition border border-[#30363d]"
              >
                Withdraw Collateral
              </button>
            </div>
          </form>
        </div>

        {/* Borrow USD Card */}
        <div className="bg-[#151b22] rounded-2xl p-6 border border-[#30363d] space-y-5">
          <div className="border-b border-[#30363d] pb-3 flex items-center justify-between">
            <h3 className="font-bold text-white text-base flex items-center gap-2">
              <ArrowDownLeft className="w-5 h-5 text-amber-400" /> Borrow USD Liquidity
            </h3>
            <span className="text-xs font-mono text-amber-400">
              Max Borrow: ${availableToBorrow.toFixed(2)}
            </span>
          </div>

          <div className="bg-[#0b0e14] p-4 rounded-xl border border-[#30363d] space-y-2 text-xs font-mono">
            <div className="flex justify-between text-slate-400">
              <span>Active Borrowed Loan:</span>
              <span className="text-amber-400 font-bold">${lendingData.borrowedUSD.toFixed(2)} USD</span>
            </div>
            <div className="flex justify-between text-slate-400"><span>Borrow Interest Rate:</span> <span className="text-slate-300">3.5% APR</span></div>
          </div>

          <form onSubmit={handleBorrow} className="space-y-3">
            <div>
              <div className="flex justify-between text-xs text-slate-400 mb-1">
                <span>Amount to Borrow (USD)</span>
                <button
                  type="button"
                  onClick={() => setBorrowInput(availableToBorrow.toFixed(2))}
                  className="text-amber-400 hover:underline font-mono"
                >
                  MAX (${availableToBorrow.toFixed(2)})
                </button>
              </div>
              <input
                type="number"
                step="any"
                value={borrowInput}
                onChange={(e) => setBorrowInput(e.target.value)}
                placeholder="0.00 USD"
                className="w-full bg-[#0b0e14] border border-[#30363d] rounded-xl p-3 text-xs font-mono text-white focus:outline-none focus:border-amber-500"
              />
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="submit"
                className="py-3 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-bold text-xs transition shadow-md shadow-amber-900/30"
              >
                Borrow USD
              </button>
              <button
                type="button"
                onClick={onRepayUSD}
                className="py-3 rounded-xl bg-[#0b0e14] hover:bg-[#30363d] text-slate-300 font-bold text-xs transition border border-[#30363d]"
              >
                Repay Loan
              </button>
            </div>
          </form>
        </div>

      </div>
    </div>
  );
};
