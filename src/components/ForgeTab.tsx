import React, { useState, useEffect } from 'react';
import { EcosystemTreasury } from '../types';
import { User } from 'firebase/auth';
import {
  Rocket,
  Lock,
  ShieldCheck,
  ArrowDownToLine,
  LogIn,
  Wallet,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { shortenAddress } from '../web3/baseMainnet';

interface ForgeTabProps {
  treasury: EcosystemTreasury;
  authUser: User | null;
  isVerifiedAdmin: boolean;
  configuredAdmin: string | null;
  connectedAddress: string | null;
  onSignIn: () => void;
  onOpenWalletModal: () => void;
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
  authUser,
  isVerifiedAdmin,
  configuredAdmin,
  connectedAddress,
  onSignIn,
  onOpenWalletModal,
  onDeployCoin,
  onUpdateTreasurySettings,
  onClaimTreasuryRevenue,
}) => {
  const [name, setName] = useState<string>('Losers Club Token');
  const [symbol, setSymbol] = useState<string>('LOSER');
  const [supply, setSupply] = useState<number>(5000000);
  const [price, setPrice] = useState<number>(1.5);
  const [lore, setLore] = useState<string>(
    'Community governance token launched on the IT Coin Protocol ecosystem.'
  );

  const [feeUSD, setFeeUSD] = useState<number>(treasury.deploymentFeeUSD);
  const [royaltyPct, setRoyaltyPct] = useState<number>(treasury.tradingFeePct);
  const [autoCreation, setAutoCreation] = useState<boolean>(treasury.autoCreationEnabled);

  useEffect(() => {
    setFeeUSD(treasury.deploymentFeeUSD);
    setRoyaltyPct(treasury.tradingFeePct);
    setAutoCreation(treasury.autoCreationEnabled);
  }, [treasury.deploymentFeeUSD, treasury.tradingFeePct, treasury.autoCreationEnabled]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !symbol.trim()) return;
    onDeployCoin(name.trim(), symbol.trim().toUpperCase(), supply, price, lore.trim());
  };

  const handleUpdateSettings = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateTreasurySettings(feeUSD, royaltyPct, autoCreation);
  };

  const walletMatchesAdmin = configuredAdmin
    ? connectedAddress !== null &&
      connectedAddress.toLowerCase() === configuredAdmin.toLowerCase()
    : connectedAddress !== null;

  const canAccessTreasury = isVerifiedAdmin && walletMatchesAdmin;

  const previewSymbol = symbol.trim().toUpperCase() || 'TKN';
  const previewName = name.trim() || 'Custom Token';

  return (
    <div className="space-y-6">
      {/* Header Summary */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#242c38] pb-4">
        <div>
          <h1 className="text-xl font-semibold text-white">Token Forge</h1>
          <p className="text-xs text-slate-400 mt-1">
            Launch community tokens on the exchange · {treasury.totalCoinsCreated} tokens created · Mint fee ${treasury.deploymentFeeUSD.toFixed(2)}
          </p>
        </div>
        <div className="text-xs font-mono tabular-nums text-slate-400">
          Swap royalty {treasury.tradingFeePct}%
        </div>
      </div>

      {/* Wallet-Matched Admin Treasury Section */}
      {!canAccessTreasury ? (
        <div className="bg-[#11151c] border border-[#242c38] rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-2 max-w-2xl">
            <div className="flex items-center gap-2 text-white text-sm font-semibold">
              <Lock className="w-4 h-4 text-red-400" />
              <span>Owner Treasury Protected</span>
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">
              Protocol revenue balances, fee configuration, and treasury claims require both a verified admin account and a matching connected wallet
              {configuredAdmin ? ` (${shortenAddress(configuredAdmin)})` : ''}.
            </p>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs pt-1">
              <span className={`inline-flex items-center gap-1.5 ${isVerifiedAdmin ? 'text-emerald-400' : 'text-slate-400'}`}>
                {isVerifiedAdmin ? <CheckCircle2 className="w-3.5 h-3.5" /> : <AlertCircle className="w-3.5 h-3.5" />}
                {isVerifiedAdmin
                  ? 'Admin account verified'
                  : authUser
                  ? 'Signed-in account lacks admin access'
                  : 'Sign in with admin Google account'}
              </span>
              <span className={`inline-flex items-center gap-1.5 ${walletMatchesAdmin ? 'text-emerald-400' : 'text-slate-400'}`}>
                {walletMatchesAdmin ? <CheckCircle2 className="w-3.5 h-3.5" /> : <AlertCircle className="w-3.5 h-3.5" />}
                {walletMatchesAdmin
                  ? `Wallet matched (${shortenAddress(connectedAddress!)})`
                  : configuredAdmin
                  ? `Connect ${shortenAddress(configuredAdmin)}`
                  : 'Connect admin wallet'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {!authUser && (
              <button
                type="button"
                onClick={onSignIn}
                className="px-3.5 py-2 rounded-lg bg-[#161b24] hover:bg-[#1c2330] border border-[#242c38] text-xs font-medium text-white transition-colors inline-flex items-center gap-1.5"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Sign In</span>
              </button>
            )}
            <button
              type="button"
              onClick={onOpenWalletModal}
              className="px-3.5 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-xs font-semibold text-white transition-colors inline-flex items-center gap-1.5"
            >
              <Wallet className="w-3.5 h-3.5" />
              <span>{connectedAddress ? 'Switch Wallet' : 'Connect Wallet'}</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="bg-[#11151c] border border-emerald-600/30 rounded-xl p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#242c38] pb-4">
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0" />
              <div>
                <h2 className="text-sm font-semibold text-white">Owner Treasury & Protocol Revenue</h2>
                <p className="text-xs text-slate-400">
                  Verified admin {authUser?.email} · Wallet {shortenAddress(connectedAddress!)}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClaimTreasuryRevenue}
              disabled={treasury.accumulatedFeesUSD <= 0 && treasury.accumulatedFeesIT <= 0}
              className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-semibold transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <ArrowDownToLine className="w-3.5 h-3.5" />
              <span>Claim Revenue</span>
            </button>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 font-mono tabular-nums">
            <div className="bg-[#090b0f] border border-[#242c38] rounded-lg p-3.5">
              <div className="text-[11px] font-sans text-slate-500">Accumulated USD</div>
              <div className="text-xl font-semibold text-emerald-400 mt-1">
                ${treasury.accumulatedFeesUSD.toFixed(2)}
              </div>
            </div>
            <div className="bg-[#090b0f] border border-[#242c38] rounded-lg p-3.5">
              <div className="text-[11px] font-sans text-slate-500">Accumulated IT</div>
              <div className="text-xl font-semibold text-amber-400 mt-1">
                {treasury.accumulatedFeesIT.toFixed(2)}
              </div>
            </div>
            <div className="bg-[#090b0f] border border-[#242c38] rounded-lg p-3.5">
              <div className="text-[11px] font-sans text-slate-500">Total Launches</div>
              <div className="text-xl font-semibold text-white mt-1">{treasury.totalCoinsCreated}</div>
            </div>
            <div className="bg-[#090b0f] border border-[#242c38] rounded-lg p-3.5">
              <div className="text-[11px] font-sans text-slate-500">Auto-Spawner</div>
              <div className="text-xl font-semibold text-white mt-1">
                {treasury.autoCreationEnabled ? 'Enabled' : 'Paused'}
              </div>
            </div>
          </div>

          <form onSubmit={handleUpdateSettings} className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end pt-2">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Mint Fee (USD)</label>
              <input
                type="number"
                min={0}
                step="0.5"
                value={feeUSD}
                onChange={(e) => setFeeUSD(Math.max(0, parseFloat(e.target.value) || 0))}
                className="w-full bg-[#090b0f] border border-[#242c38] rounded-lg px-3 py-2 text-xs font-mono tabular-nums text-white focus:outline-none focus:border-red-500"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Trading Royalty (%)</label>
              <input
                type="number"
                min={0}
                max={5}
                step="0.1"
                value={royaltyPct}
                onChange={(e) => setRoyaltyPct(Math.min(5, Math.max(0, parseFloat(e.target.value) || 0)))}
                className="w-full bg-[#090b0f] border border-[#242c38] rounded-lg px-3 py-2 text-xs font-mono tabular-nums text-white focus:outline-none focus:border-red-500"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Auto-Spawner</label>
              <button
                type="button"
                onClick={() => setAutoCreation((v) => !v)}
                className={`w-full py-2 px-3 rounded-lg border text-xs font-medium transition-colors ${
                  autoCreation
                    ? 'bg-emerald-600/15 border-emerald-600/40 text-emerald-400'
                    : 'bg-[#090b0f] border-[#242c38] text-slate-400'
                }`}
              >
                {autoCreation ? 'Enabled' : 'Disabled'}
              </button>
            </div>
            <button
              type="submit"
              className="w-full py-2 px-4 rounded-lg bg-red-600 hover:bg-red-700 text-xs font-semibold text-white transition-colors"
            >
              Save Settings
            </button>
          </form>
        </div>
      )}

      {/* Token Deployer Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-8 bg-[#11151c] border border-[#242c38] rounded-xl p-6 space-y-4"
        >
          <h2 className="text-sm font-semibold text-white border-b border-[#242c38] pb-3">
            Deploy New Token
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-slate-400 mb-1.5">Token Name</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={64}
                required
                className="w-full bg-[#090b0f] border border-[#242c38] rounded-lg px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-red-500"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1.5">Ticker Symbol</label>
              <input
                type="text"
                value={symbol}
                onChange={(e) => setSymbol(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                maxLength={10}
                required
                className="w-full bg-[#090b0f] border border-[#242c38] rounded-lg px-3.5 py-2.5 text-sm font-mono uppercase text-white focus:outline-none focus:border-red-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-slate-400 mb-1.5">Total Supply</label>
              <input
                type="number"
                min={1000}
                value={supply}
                onChange={(e) => setSupply(Math.max(1000, parseFloat(e.target.value) || 1000))}
                required
                className="w-full bg-[#090b0f] border border-[#242c38] rounded-lg px-3.5 py-2.5 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-red-500"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1.5">Initial Price (USD)</label>
              <input
                type="number"
                min={0.0001}
                step="any"
                value={price}
                onChange={(e) => setPrice(Math.max(0.0001, parseFloat(e.target.value) || 0.01))}
                required
                className="w-full bg-[#090b0f] border border-[#242c38] rounded-lg px-3.5 py-2.5 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-red-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs text-slate-400 mb-1.5">Description</label>
            <textarea
              rows={3}
              maxLength={280}
              value={lore}
              onChange={(e) => setLore(e.target.value)}
              className="w-full bg-[#090b0f] border border-[#242c38] rounded-lg px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-red-500"
            />
          </div>

          <button
            type="submit"
            className="w-full py-2.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-sm font-semibold transition-colors inline-flex items-center justify-center gap-2"
          >
            <Rocket className="w-4 h-4" />
            <span>Deploy {previewSymbol} (${treasury.deploymentFeeUSD.toFixed(2)} Fee)</span>
          </button>
        </form>

        {/* Token Preview */}
        <div className="lg:col-span-4 bg-[#11151c] border border-[#242c38] rounded-xl p-6 flex flex-col justify-between gap-4">
          <div className="space-y-4">
            <h2 className="text-sm font-semibold text-white border-b border-[#242c38] pb-3">
              Listing Preview
            </h2>
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-xl bg-red-600/15 border border-red-600/30 flex items-center justify-center text-red-400 font-mono font-semibold">
                {previewSymbol.slice(0, 2)}
              </div>
              <div className="min-w-0">
                <div className="text-base font-semibold text-white truncate">{previewName}</div>
                <div className="text-xs font-mono text-slate-400">{previewSymbol} / USD</div>
              </div>
            </div>

            <div className="text-3xl font-mono tabular-nums font-semibold text-white">
              ${price.toFixed(price < 1 ? 4 : 2)}
            </div>
            <p className="text-xs text-slate-400 leading-relaxed line-clamp-3">
              {lore || 'No description provided.'}
            </p>
          </div>

          <div className="border-t border-[#242c38] pt-3 space-y-1.5 text-xs font-mono tabular-nums text-slate-400">
            <div className="flex justify-between">
              <span className="font-sans">Initial Supply</span>
              <span className="text-white">{supply.toLocaleString()}</span>
            </div>
            <div className="flex justify-between">
              <span className="font-sans">Founder Allocation (10%)</span>
              <span className="text-emerald-400">{(supply * 0.1).toLocaleString()}</span>
            </div>
            <div className="flex justify-between">
              <span className="font-sans">Initial Market Cap</span>
              <span className="text-white">${Math.round(supply * price).toLocaleString()}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
