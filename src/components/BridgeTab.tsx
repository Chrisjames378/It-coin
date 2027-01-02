import React, { useState } from 'react';
import { ShieldCheck, ArrowRight } from 'lucide-react';

interface BridgeTabProps {
  userITBalance: number;
  hasZeroBridgeFee: boolean;
  onExecuteBridge: (from: string, to: string, amount: number, feeIT: number) => void;
}

export const BridgeTab: React.FC<BridgeTabProps> = ({
  userITBalance,
  hasZeroBridgeFee,
  onExecuteBridge,
}) => {
  const [fromChain, setFromChain] = useState<string>('Base Mainnet');
  const [toChain, setToChain] = useState<string>('Ethereum Mainnet');
  const [amountInput, setAmountInput] = useState<string>('100');
  const [isBridging, setIsBridging] = useState<boolean>(false);

  const chains = ['Base Mainnet', 'Ethereum Mainnet', 'Arbitrum L2', 'Polygon PoS'];
  const parsedAmt = parseFloat(amountInput) || 0;
  const relayerFeeIT = hasZeroBridgeFee ? 0 : parsedAmt * 0.001;

  const handleBridgeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (parsedAmt <= 0 || parsedAmt > userITBalance) return;

    setIsBridging(true);
    setTimeout(() => {
      onExecuteBridge(fromChain, toChain, parsedAmt, relayerFeeIT);
      setIsBridging(false);
      setAmountInput('');
    }, 1500);
  };

  return (
    <div className="space-y-6">
      <div className="bg-[#11151c] border border-[#242c38] rounded-xl p-6">
        <h1 className="text-xl font-semibold text-white">Cross-Chain Bridge</h1>
        <p className="text-xs text-slate-400 mt-1">
          Simulated $IT transfer across networks · {hasZeroBridgeFee ? '0% fee waiver active (Artifact #002 owned)' : '0.1% relayer fee'}
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <form
          onSubmit={handleBridgeSubmit}
          className="bg-[#11151c] border border-[#242c38] rounded-xl p-6 space-y-4"
        >
          <h2 className="text-sm font-semibold text-white border-b border-[#242c38] pb-3">
            Transfer Details
          </h2>

          <div>
            <label className="block text-xs text-slate-400 mb-1.5">Source Network</label>
            <select
              value={fromChain}
              onChange={(e) => {
                const next = e.target.value;
                setFromChain(next);
                if (next === toChain) {
                  setToChain(chains.find((c) => c !== next) || 'Ethereum Mainnet');
                }
              }}
              className="w-full bg-[#090b0f] border border-[#242c38] rounded-lg px-3 py-2.5 text-xs text-white focus:outline-none focus:border-red-500"
            >
              {chains.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>

          <div className="flex justify-center">
            <div className="w-8 h-8 rounded-full bg-[#090b0f] border border-[#242c38] flex items-center justify-center text-slate-400">
              <ArrowRight className="w-4 h-4 rotate-90" />
            </div>
          </div>

          <div>
            <label className="block text-xs text-slate-400 mb-1.5">Destination Network</label>
            <select
              value={toChain}
              onChange={(e) => setToChain(e.target.value)}
              className="w-full bg-[#090b0f] border border-[#242c38] rounded-lg px-3 py-2.5 text-xs text-white focus:outline-none focus:border-red-500"
            >
              {chains.filter((c) => c !== fromChain).map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>

          <div>
            <div className="flex justify-between text-xs text-slate-400 mb-1.5">
              <label>Amount ($IT)</label>
              <span className="font-mono tabular-nums">Avail: {userITBalance.toFixed(2)} IT</span>
            </div>
            <input
              type="number"
              step="any"
              value={amountInput}
              onChange={(e) => setAmountInput(e.target.value)}
              placeholder="100"
              className="w-full bg-[#090b0f] border border-[#242c38] rounded-lg px-3 py-2.5 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-red-500"
            />
          </div>

          <button
            type="submit"
            disabled={isBridging || parsedAmt <= 0 || parsedAmt > userITBalance}
            className="w-full py-2.5 bg-red-600 hover:bg-red-700 disabled:bg-[#242c38] disabled:text-slate-500 text-white text-xs font-semibold rounded-lg transition-colors"
          >
            {isBridging ? 'Relaying transfer...' : `Bridge ${parsedAmt > 0 ? parsedAmt.toFixed(2) : '0'} IT`}
          </button>
        </form>

        <div className="bg-[#11151c] border border-[#242c38] rounded-xl p-6 flex flex-col justify-between gap-4">
          <div className="space-y-4">
            <h2 className="text-sm font-semibold text-white border-b border-[#242c38] pb-3">
              Relay Summary
            </h2>
            <div className="bg-[#090b0f] border border-[#242c38]/80 rounded-lg p-4 space-y-2 text-xs font-mono tabular-nums">
              <div className="flex justify-between text-slate-400">
                <span className="font-sans">Mode</span>
                <span className="text-slate-200 font-sans">Sandbox Simulation</span>
              </div>
              <div className="flex justify-between text-slate-400">
                <span className="font-sans">Relayer Fee</span>
                <span className={hasZeroBridgeFee ? 'text-emerald-400 font-semibold' : 'text-slate-200'}>
                  {hasZeroBridgeFee ? '0.00 IT (Waived)' : `${relayerFeeIT.toFixed(4)} IT (0.1%)`}
                </span>
              </div>
              <div className="flex justify-between text-slate-400">
                <span className="font-sans">Estimated Net Received</span>
                <span className="text-white font-semibold">
                  {Math.max(0, parsedAmt - relayerFeeIT).toFixed(4)} IT
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-start gap-2 text-xs text-slate-400 bg-[#090b0f] border border-[#242c38] rounded-lg p-3.5">
            <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            <span>
              Real production bridging should integrate an audited bridge protocol (e.g. Base native bridge or CCIP) after contract verification.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
