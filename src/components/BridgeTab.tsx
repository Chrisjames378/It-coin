import React, { useState } from 'react';
import { GitCompare, ShieldCheck, CheckCircle2, ArrowRight } from 'lucide-react';

interface BridgeTabProps {
  userITBalance: number;
  onExecuteBridge: (from: string, to: string, amount: number) => void;
}

export const BridgeTab: React.FC<BridgeTabProps> = ({ userITBalance, onExecuteBridge }) => {
  const [fromChain, setFromChain] = useState<string>('Ethereum Mainnet');
  const [toChain, setToChain] = useState<string>('Arbitrum L2');
  const [amountInput, setAmountInput] = useState<string>('100');
  const [isBridging, setIsBridging] = useState<boolean>(false);

  const chains = ['Ethereum Mainnet', 'Arbitrum L2', 'Solana Network', 'Polygon PoS'];

  const handleBridgeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const val = parseFloat(amountInput) || 0;
    if (val <= 0 || val > userITBalance) return;

    setIsBridging(true);
    setTimeout(() => {
      onExecuteBridge(fromChain, toChain, val);
      setIsBridging(false);
      setAmountInput('');
    }, 2500);
  };

  return (
    <div className="space-y-6">
      <div className="bg-gradient-to-r from-[#151b22] via-[#151a22] to-[#151b22] rounded-2xl p-6 md:p-8 border border-blue-900/40 shadow-2xl">
        <span className="bg-blue-500/20 text-blue-400 text-xs px-2.5 py-1 rounded-full border border-blue-500/30 uppercase tracking-wider font-semibold">
          Cross-Chain Protocol
        </span>
        <h2 className="text-3xl font-bold text-white mt-3 tracking-wide">Multi-Chain Token Bridge</h2>
        <p className="text-slate-400 text-sm mt-1 max-w-2xl leading-relaxed">
          Instantly bridge your $IT tokens across simulated multi-chain networks with decentralized validator signature verifications.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 max-w-4xl mx-auto">
        
        {/* Bridge Form */}
        <div className="bg-[#151b22] rounded-2xl p-6 border border-[#30363d] space-y-4">
          <h3 className="font-semibold text-white text-base border-b border-[#30363d] pb-3">
            Bridge Parameters
          </h3>

          <form onSubmit={handleBridgeSubmit} className="space-y-4">
            <div>
              <label className="block text-xs text-slate-400 mb-1 font-medium">From Chain</label>
              <select
                value={fromChain}
                onChange={(e) => setFromChain(e.target.value)}
                className="w-full bg-[#0b0e14] border border-[#30363d] rounded-xl p-3 text-xs text-white focus:outline-none focus:border-blue-500 font-semibold"
              >
                {chains.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>

            <div className="flex justify-center">
              <div className="w-8 h-8 rounded-full bg-[#0b0e14] border border-[#30363d] flex items-center justify-center text-slate-400">
                <ArrowRight className="w-4 h-4 rotate-90" />
              </div>
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1 font-medium">To Chain</label>
              <select
                value={toChain}
                onChange={(e) => setToChain(e.target.value)}
                className="w-full bg-[#0b0e14] border border-[#30363d] rounded-xl p-3 text-xs text-white focus:outline-none focus:border-blue-500 font-semibold"
              >
                {chains.filter((c) => c !== fromChain).map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>

            <div>
              <div className="flex justify-between text-xs text-slate-400 mb-1">
                <span>Amount of $IT to Bridge</span>
                <span className="font-mono">Available: {userITBalance.toFixed(2)} IT</span>
              </div>
              <input
                type="number"
                step="any"
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                placeholder="100"
                className="w-full bg-[#0b0e14] border border-[#30363d] rounded-xl p-3 text-xs font-mono text-white focus:outline-none focus:border-blue-500"
              />
            </div>

            <button
              type="submit"
              disabled={isBridging || parseFloat(amountInput) <= 0 || parseFloat(amountInput) > userITBalance}
              className="w-full py-3 bg-blue-600 hover:bg-blue-500 disabled:bg-[#30363d] text-white font-bold rounded-xl shadow-lg transition text-xs sm:text-sm flex items-center justify-center gap-2"
            >
              {isBridging ? (
                <span>Verifying Validator Signatures (3/3)...</span>
              ) : (
                <span>Execute Cross-Chain Bridge</span>
              )}
            </button>
          </form>
        </div>

        {/* Security & Status */}
        <div className="bg-[#151b22] rounded-2xl p-6 border border-[#30363d] flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <h3 className="font-semibold text-white text-base border-b border-[#30363d] pb-3">
              Relayer & Oracle Security
            </h3>
            <p className="text-xs text-slate-300 leading-relaxed">
              Cross-chain message passing verified via decentralized simulated oracle validators.
            </p>

            <div className="bg-[#0b0e14] p-4 rounded-xl border border-[#30363d] text-xs space-y-2.5 font-mono">
              <div className="flex justify-between text-slate-400">
                <span>Relayer Consensus:</span>
                <span className="text-emerald-400 font-bold flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5" /> Online (3/3 Signers)
                </span>
              </div>
              <div className="flex justify-between text-slate-400">
                <span>Estimated Finality:</span>
                <span className="text-white font-bold">~15 Seconds</span>
              </div>
              <div className="flex justify-between text-slate-400">
                <span>Bridge Fee:</span>
                <span className="text-slate-300">0.1% Relayer Gas</span>
              </div>
            </div>
          </div>

          <div className="bg-blue-500/10 border border-blue-500/30 rounded-xl p-3.5 text-xs text-blue-300 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-blue-400 shrink-0" />
            <span>Bridge contracts fully audited by Derry Security Labs.</span>
          </div>
        </div>

      </div>
    </div>
  );
};
