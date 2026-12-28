import React, { useState } from 'react';
import { EcosystemTreasury } from '../types';
import { 
  Wand2, 
  Rocket, 
  Eye, 
  Code, 
  CheckCircle2, 
  Coins, 
  DollarSign, 
  TrendingUp, 
  Bot, 
  ArrowDownToLine, 
  Flame,
  Zap,
  HelpCircle,
  ShieldCheck,
  CreditCard
} from 'lucide-react';

interface ForgeTabProps {
  treasury: EcosystemTreasury;
  onDeployCoin: (
    name: string,
    symbol: string,
    supply: number,
    price: number,
    lore: string
  ) => void;
  onUpdateTreasurySettings: (
    feeUSD: number,
    royaltyPct: number,
    autoCreation: boolean
  ) => void;
  onClaimTreasuryRevenue: () => void;
}

export const ForgeTab: React.FC<ForgeTabProps> = ({
  treasury,
  onDeployCoin,
  onUpdateTreasurySettings,
  onClaimTreasuryRevenue,
}) => {
  const [name, setName] = useState<string>('Losers Club Token');
  const [symbol, setSymbol] = useState<string>('LOSER');
  const [supply, setSupply] = useState<number>(5000000);
  const [price, setPrice] = useState<number>(1.5);
  const [lore, setLore] = useState<string>(
    'United together by decentralized consensus and resilient community support in the storm drains of Derry.'
  );

  // Settings state
  const [feeUSD, setFeeUSD] = useState<number>(treasury.deploymentFeeUSD);
  const [royaltyPct, setRoyaltyPct] = useState<number>(treasury.tradingFeePct);
  const [autoCreation, setAutoCreation] = useState<boolean>(treasury.autoCreationEnabled);
  const [showRevenueGuide, setShowRevenueGuide] = useState<boolean>(true);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !symbol.trim()) return;
    onDeployCoin(name.trim(), symbol.trim().toUpperCase(), supply, price, lore.trim());
  };

  const handleUpdateSettings = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateTreasurySettings(feeUSD, royaltyPct, autoCreation);
  };

  const previewSymbol = symbol.trim().toUpperCase() || 'LO';
  const previewName = name.trim() || 'Custom Token';

  return (
    <div className="space-y-6">
      
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-[#151b22] via-[#211519] to-[#151b22] rounded-2xl p-6 md:p-8 border border-red-900/40 shadow-2xl">
        <div className="max-w-3xl space-y-2">
          <span className="bg-red-500/20 text-red-400 text-xs px-2.5 py-1 rounded-full border border-red-500/30 uppercase tracking-wider font-semibold">
            Token Design Studio · Testnet Preview
          </span>
          <h2 className="text-3xl font-bold text-white tracking-wide">Ecosystem Launchpad & Monetization Suite</h2>
          <p className="text-slate-400 text-sm leading-relaxed">
            Configure token ideas and proposed fee settings. On-chain deployment, automated token creation and fee collection are not enabled yet.
          </p>
        </div>
      </div>

      {/* Ecosystem Revenue & Treasury Dashboard */}
      <div className="bg-[#151b22] rounded-2xl p-6 border border-[#30363d] space-y-6 shadow-2xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#30363d] pb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-400 font-bold text-lg">
              💰
            </div>
            <div>
              <h3 className="font-bold text-white text-lg">Treasury Configuration · Preview Only</h3>
              <p className="text-xs text-slate-400">Proposed fee settings only. Actual Treasury balances are read from the connected on-chain wallet.</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowRevenueGuide(!showRevenueGuide)}
              className="px-3 py-2 bg-[#0b0e14] hover:bg-[#30363d] text-slate-300 rounded-xl text-xs font-semibold border border-[#30363d] transition flex items-center gap-1.5"
            >
              <HelpCircle className="w-4 h-4 text-amber-400" /> Revenue Guide
            </button>

            <button
              disabled
              title="Hardware-wallet payout signing is not implemented yet."
              className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 disabled:opacity-50 text-white font-bold text-xs sm:text-sm shadow-lg shadow-emerald-900/30 transition flex items-center gap-2"
            >
              <ArrowDownToLine className="w-4 h-4" /> Hardware-wallet payouts not enabled
            </button>
          </div>
        </div>

        {/* How You Make Money Breakdown Box */}
        {showRevenueGuide && (
          <div className="bg-[#0b0e14] border border-amber-500/30 rounded-xl p-4 text-xs space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-bold text-amber-400 text-sm flex items-center gap-2">
                <DollarSign className="w-4 h-4" /> Proposed Revenue Model — Not Yet Active
              </span>
              <button
                onClick={() => setShowRevenueGuide(false)}
                className="text-slate-400 hover:text-white"
              >
                ✕
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-slate-300">
              <div className="bg-[#151b22] p-3 rounded-lg border border-[#30363d]">
                <div className="font-bold text-white mb-1 flex items-center gap-1">
                  1. Token Deployment Mint Fee
                </div>
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  A deployment fee may be proposed, but token deployment and collection are currently disabled. (${treasury.deploymentFeeUSD.toFixed(2)} USD).
                </p>
              </div>

              <div className="bg-[#151b22] p-3 rounded-lg border border-[#30363d]">
                <div className="font-bold text-white mb-1 flex items-center gap-1">
                  2. Perpetual 0.5% Trading Royalty
                </div>
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  A {treasury.tradingFeePct}% fee is a proposal only. No live swap router or fee contract currently enforces it.
                </p>
              </div>

              <div className="bg-[#151b22] p-3 rounded-lg border border-[#30363d]">
                <div className="font-bold text-white mb-1 flex items-center gap-1">
                  3. Automated Spawner Bot
                </div>
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  Automated token creation is disabled. No background token spawner is running.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Stats Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs font-mono">
          <div className="bg-[#0b0e14] p-4 rounded-xl border border-[#30363d]">
            <div className="text-slate-400 text-[11px] uppercase font-semibold">Demo Revenue (USD)</div>
            <div className="text-2xl font-bold text-emerald-400 mt-1">
              ${treasury.accumulatedFeesUSD.toFixed(2)}
            </div>
            <div className="text-[10px] text-slate-500 mt-1">No verified on-chain revenue recorded</div>
          </div>

          <div className="bg-[#0b0e14] p-4 rounded-xl border border-[#30363d]">
            <div className="text-slate-400 text-[11px] uppercase font-semibold">Demo Royalties (IT)</div>
            <div className="text-2xl font-bold text-amber-400 mt-1">
              {treasury.accumulatedFeesIT.toFixed(2)} IT
            </div>
            <div className="text-[10px] text-slate-500 mt-1">No verified on-chain fee collection</div>
          </div>

          <div className="bg-[#0b0e14] p-4 rounded-xl border border-[#30363d]">
            <div className="text-slate-400 text-[11px] uppercase font-semibold">Verified Tokens Deployed</div>
            <div className="text-2xl font-bold text-white mt-1">
              {treasury.totalCoinsCreated} Coins
            </div>
            <div className="text-[10px] text-slate-500 mt-1">Counts only after verified deployment is integrated</div>
          </div>

          <div className="bg-[#0b0e14] p-4 rounded-xl border border-[#30363d]">
            <div className="text-slate-400 text-[11px] uppercase font-semibold">Token Automation</div>
            <div className={`text-lg font-bold mt-1 flex items-center gap-1.5 ${treasury.autoCreationEnabled ? 'text-emerald-400' : 'text-slate-400'}`}>
              <Bot className="w-4 h-4" />
              <span>{treasury.autoCreationEnabled ? 'Active (Auto-Generating)' : 'Paused'}</span>
            </div>
            <div className="text-[10px] text-slate-500 mt-1">Not enabled in this build</div>
          </div>
        </div>

        {/* Monetization Settings Form */}
        <form onSubmit={handleUpdateSettings} className="bg-[#0b0e14] p-4 rounded-xl border border-[#30363d] space-y-4">
          <h4 className="font-semibold text-white text-xs uppercase tracking-wider text-slate-300">
            Proposed Fee Settings · Not Enforced On-Chain
          </h4>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
            <div>
              <label className="block text-slate-400 mb-1 font-medium">Minting Deployment Fee (USD)</label>
              <input
                type="number"
                min={0}
                value={feeUSD}
                onChange={(e) => setFeeUSD(parseFloat(e.target.value) || 0)}
                className="w-full bg-[#151b22] border border-[#30363d] rounded-lg px-3 py-2 text-white font-mono focus:outline-none focus:border-red-600"
              />
            </div>

            <div>
              <label className="block text-slate-400 mb-1 font-medium">Trading Royalty Cut (%)</label>
              <input
                type="number"
                step="0.1"
                min={0.1}
                max={5.0}
                value={royaltyPct}
                onChange={(e) => setRoyaltyPct(parseFloat(e.target.value) || 0.1)}
                className="w-full bg-[#151b22] border border-[#30363d] rounded-lg px-3 py-2 text-white font-mono focus:outline-none focus:border-red-600"
              />
            </div>

            <div>
              <label className="block text-slate-400 mb-1 font-medium">Auto-Token Spawner Engine</label>
              <button
                type="button"
                onClick={() => setAutoCreation(!autoCreation)}
                className={`w-full py-2 px-3 rounded-lg font-bold text-xs transition flex items-center justify-center gap-1.5 border ${
                  autoCreation
                    ? 'bg-emerald-600/20 text-emerald-400 border-emerald-500/40'
                    : 'bg-[#151b22] text-slate-400 border-[#30363d]'
                }`}
              >
                <Bot className="w-3.5 h-3.5" />
                <span>{autoCreation ? 'Enabled (Auto Spawning)' : 'Disabled'}</span>
              </button>
            </div>
          </div>

          <div className="flex justify-end pt-1">
            <button
              type="submit"
              className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white font-bold rounded-lg text-xs transition shadow"
            >
              Save Monetization Parameters
            </button>
          </div>
        </form>
      </div>

      {/* Main Token Deployer Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Form Container */}
        <div className="lg:col-span-2 bg-[#151b22] rounded-2xl p-6 border border-[#30363d] space-y-5">
          <h3 className="font-semibold text-white text-base border-b border-[#30363d] pb-3 flex items-center gap-2">
            <Code className="w-5 h-5 text-red-500" /> Token Parameters & Minting Engine
          </h3>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs text-slate-400 mb-1.5 font-medium">Token Name</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Losers Club Token"
                  className="w-full bg-[#0b0e14] border border-[#30363d] rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-red-600"
                  required
                />
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1.5 font-medium">Ticker Symbol (3-6 Chars)</label>
                <input
                  type="text"
                  maxLength={6}
                  value={symbol}
                  onChange={(e) => setSymbol(e.target.value.toUpperCase())}
                  placeholder="LOSER"
                  className="w-full bg-[#0b0e14] border border-[#30363d] rounded-xl px-3.5 py-2.5 text-sm font-mono text-white focus:outline-none focus:border-red-600 uppercase"
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs text-slate-400 mb-1.5 font-medium">Total Supply</label>
                <input
                  type="number"
                  min={1000}
                  value={supply}
                  onChange={(e) => setSupply(parseFloat(e.target.value) || 1000)}
                  className="w-full bg-[#0b0e14] border border-[#30363d] rounded-xl px-3.5 py-2.5 text-sm font-mono text-white focus:outline-none focus:border-red-600"
                  required
                />
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1.5 font-medium">Initial Price (USD)</label>
                <input
                  type="number"
                  step="0.01"
                  min={0.0001}
                  value={price}
                  onChange={(e) => setPrice(parseFloat(e.target.value) || 0.01)}
                  className="w-full bg-[#0b0e14] border border-[#30363d] rounded-xl px-3.5 py-2.5 text-sm font-mono text-white focus:outline-none focus:border-red-600"
                  required
                />
              </div>
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1.5 font-medium">Lore / Description</label>
              <textarea
                rows={3}
                value={lore}
                onChange={(e) => setLore(e.target.value)}
                placeholder="Describe the backstory or utility of your coin..."
                className="w-full bg-[#0b0e14] border border-[#30363d] rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-red-600"
              />
            </div>

            <div className="pt-2">
              <button
                type="submit"
                className="w-full py-3.5 rounded-xl bg-gradient-to-r from-red-600 to-amber-600 hover:from-red-500 hover:to-amber-500 text-white font-bold transition shadow-xl shadow-red-900/40 flex items-center justify-center gap-2 text-sm"
              >
                <Rocket className="w-4 h-4" /> Preview Token Configuration · Deployment Disabled
              </button>
            </div>
          </form>
        </div>

        {/* Live Token Preview */}
        <div className="bg-[#151b22] rounded-2xl p-6 border border-[#30363d] flex flex-col justify-between">
          <div>
            <h3 className="font-semibold text-white text-sm border-b border-[#30363d] pb-3 mb-5 flex items-center gap-2">
              <Eye className="w-4 h-4 text-slate-400" /> Token Configuration Preview
            </h3>

            <div className="bg-[#0b0e14] rounded-2xl p-6 border border-[#30363d] text-center space-y-4">
              <div className="w-16 h-16 mx-auto rounded-full bg-red-600/20 border-2 border-red-600 flex items-center justify-center text-red-500 shadow-lg font-creepster text-2xl">
                {previewSymbol.slice(0, 2)}
              </div>

              <div>
                <h4 className="font-bold text-lg text-white">{previewName}</h4>
                <span className="text-xs font-mono bg-red-500/20 text-red-400 px-2.5 py-0.5 rounded border border-red-500/30">
                  ${previewSymbol}
                </span>
              </div>

              <div className="text-3xl font-mono font-bold text-emerald-400">
                ${price.toFixed(price < 1 ? 4 : 2)}
              </div>

              <p className="text-xs text-slate-400 font-sans italic max-w-xs mx-auto line-clamp-3">
                "{lore || 'No description provided.'}"
              </p>

              <div className="pt-2 border-t border-[#30363d] text-[11px] text-slate-400 font-mono space-y-1 text-left">
                <div className="flex justify-between">
                  <span>Initial Supply:</span>
                  <span className="text-white">{supply.toLocaleString()}</span>
                </div>
                <div className="flex justify-between">
                  <span>Protocol Mint Fee:</span>
                  <span className="text-emerald-400 font-bold">${treasury.deploymentFeeUSD.toFixed(2)} USD</span>
                </div>
                <div className="flex justify-between">
                  <span>Perpetual Swap Royalty:</span>
                  <span className="text-amber-400 font-bold">{treasury.tradingFeePct}% per trade</span>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-4 bg-red-600/10 border border-red-600/30 rounded-xl p-3 text-xs text-red-300 flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
            <span>No revenue is collected by this preview. Treasury payouts and fee collection require verified contracts and hardware-wallet approval.</span>
          </div>
        </div>

      </div>
    </div>
  );
};
