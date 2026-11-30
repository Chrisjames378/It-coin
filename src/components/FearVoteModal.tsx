import React, { useState } from 'react';
import { Skull, X, Rocket, Flame } from 'lucide-react';

interface FearVoteModalProps {
  isOpen: boolean;
  onClose: () => void;
  userITBalance: number;
  onSubmitVote: (prediction: 'PUMP' | 'CRASH', amount: number) => void;
}

export const FearVoteModal: React.FC<FearVoteModalProps> = ({
  isOpen,
  onClose,
  userITBalance,
  onSubmitVote,
}) => {
  const [prediction, setPrediction] = useState<'PUMP' | 'CRASH'>('PUMP');
  const [stakeAmount, setStakeAmount] = useState<number>(100);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmitVote(prediction, stakeAmount);
    onClose();
  };

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-[#151b22] border border-[#30363d] rounded-2xl p-6 max-w-md w-full shadow-2xl space-y-4 animate-in fade-in zoom-in-95">
        <div className="flex items-center justify-between border-b border-[#30363d] pb-3">
          <h3 className="font-bold text-white text-base flex items-center gap-2">
            <Skull className="w-5 h-5 text-red-500" /> Global Fear Index Staking
          </h3>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1 rounded-lg transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="text-xs text-slate-400 leading-relaxed">
          Stake $IT tokens to predict whether the Derry Fear Index will spike or crash in the next 60 seconds. Accurate predictions double your staked yield reward!
        </p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs text-slate-400 mb-1.5 font-medium">Prediction Target</label>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setPrediction('PUMP')}
                className={`py-2.5 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 border ${
                  prediction === 'PUMP'
                    ? 'bg-emerald-600 border-emerald-500 text-white shadow-lg shadow-emerald-900/30'
                    : 'bg-[#0b0e14] border-[#30363d] text-slate-400 hover:text-white'
                }`}
              >
                <Rocket className="w-4 h-4" /> PUMP 🚀
              </button>

              <button
                type="button"
                onClick={() => setPrediction('CRASH')}
                className={`py-2.5 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 border ${
                  prediction === 'CRASH'
                    ? 'bg-red-600 border-red-500 text-white shadow-lg shadow-red-900/30'
                    : 'bg-[#0b0e14] border-[#30363d] text-slate-400 hover:text-white'
                }`}
              >
                <Flame className="w-4 h-4" /> CRASH 🩸
              </button>
            </div>
          </div>

          <div>
            <div className="flex justify-between items-center text-xs text-slate-400 mb-1.5">
              <span>Stake Amount ($IT)</span>
              <span className="font-mono">Available: {userITBalance.toFixed(2)} IT</span>
            </div>
            <div className="relative">
              <input
                type="number"
                value={stakeAmount}
                onChange={(e) => setStakeAmount(Math.max(1, parseFloat(e.target.value) || 0))}
                className="w-full bg-[#0b0e14] border border-[#30363d] rounded-xl px-3.5 py-2.5 text-sm font-mono text-white focus:outline-none focus:border-red-600"
              />
              <button
                type="button"
                onClick={() => setStakeAmount(userITBalance)}
                className="absolute right-3 top-2.5 text-xs text-red-400 hover:underline font-mono"
              >
                MAX
              </button>
            </div>
          </div>

          <button
            type="submit"
            className="w-full py-3 bg-red-600 hover:bg-red-700 text-white font-bold rounded-xl shadow-lg shadow-red-900/30 transition text-sm flex items-center justify-center gap-2"
          >
            <Skull className="w-4 h-4" /> Lock Fear Stake & Start 60s Countdown
          </button>
        </form>
      </div>
    </div>
  );
};
