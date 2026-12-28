import React from 'react';
import { TabType, WalletProvider } from '../types';
import { TrendingUp, Wand2, Vault, HandCoins, Skull, GitCompare, Drama, CreditCard, Wallet, Volume2, VolumeX, Rocket, Radio } from 'lucide-react';

interface HeaderProps { currentTab: TabType; onSelectTab: (tab: TabType) => void; userUSD: number; totalVolume: number; connectedWallet: WalletProvider | null; onOpenWalletModal: () => void; audioEnabled: boolean; onToggleAudio: () => void; }

export const Header: React.FC<HeaderProps> = ({ currentTab, onSelectTab, userUSD, totalVolume, connectedWallet, onOpenWalletModal, audioEnabled, onToggleAudio }) => {
  const tabs: { id: TabType; label: string; icon: React.ReactNode }[] = [
    { id: 'exchange', label: 'Markets', icon: <TrendingUp className="w-4 h-4" /> },
    { id: 'portfolio', label: 'Portfolio', icon: <Wallet className="w-4 h-4" /> },
    { id: 'paypal', label: 'Buy crypto', icon: <CreditCard className="w-4 h-4" /> },
    { id: 'staking', label: 'Earn', icon: <Vault className="w-4 h-4" /> },
    { id: 'lending', label: 'Borrow', icon: <HandCoins className="w-4 h-4" /> },
    { id: 'bridge', label: 'Bridge', icon: <GitCompare className="w-4 h-4" /> },
    { id: 'nft', label: 'Collect', icon: <Drama className="w-4 h-4" /> },
    { id: 'quest', label: 'Quests', icon: <Skull className="w-4 h-4" /> },
    { id: 'generator', label: 'Forge', icon: <Wand2 className="w-4 h-4" /> },
    { id: 'launch', label: 'Launch', icon: <Rocket className="w-4 h-4 text-amber-300" /> },
  ];
  return <header className="sticky top-0 z-40 border-b border-white/10 bg-[#0b0f13]/90 backdrop-blur-xl">
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
      <div className="h-[72px] flex items-center justify-between gap-3">
        <div className="flex items-center space-x-3 shrink-0 min-w-0">
          <button type="button" onClick={() => onSelectTab('exchange')} aria-label="IT Coin home" className="w-10 h-10 rounded-2xl bg-gradient-to-br from-emerald-300 to-sky-500 flex items-center justify-center shadow-lg shadow-emerald-950/40 pulse-glow text-[#06120e] font-bold text-lg shrink-0">IT</button>
          <div className="min-w-0">
            <button type="button" onClick={() => onSelectTab('exchange')} className="font-bold text-lg tracking-tight text-white flex items-center gap-2 hover:text-emerald-300 transition">IT COIN <span className="text-[9px] px-2 py-0.5 rounded-full bg-emerald-400/10 text-emerald-300 border border-emerald-400/20 font-mono">SELF-CUSTODY</span></button>
            <p className="text-[11px] text-slate-500 hidden sm:block">A clearer way to track, connect, and move on-chain assets</p>
          </div>
        </div>
        <div className="flex items-center space-x-2 text-xs shrink-0">
          <div className="hidden xl:flex items-center gap-2 rounded-xl border border-white/10 bg-white/[.03] px-3 py-2"><Radio className="w-3.5 h-3.5 text-emerald-400" /><span className="text-slate-400">Market volume</span><span className="text-emerald-300 font-mono">${totalVolume.toLocaleString()}</span></div>
          <div className="hidden lg:flex items-center gap-2 rounded-xl border border-white/10 bg-white/[.03] px-3 py-2 font-mono text-slate-300"><span className="text-[9px] uppercase tracking-wider text-slate-500">Preview USD</span>${userUSD.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
          <button type="button" onClick={onToggleAudio} aria-label={audioEnabled ? 'Mute sound effects' : 'Enable sound effects'} aria-pressed={audioEnabled} className="p-2.5 rounded-xl border border-white/10 text-slate-400 hover:text-white hover:bg-white/[.05] transition">{audioEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}</button>
          <button type="button" onClick={onOpenWalletModal} className={`px-3.5 py-2.5 rounded-xl text-xs font-semibold transition flex items-center gap-2 ${connectedWallet ? 'bg-emerald-400 text-[#04130e]' : 'bg-white text-[#07100c] hover:bg-emerald-300'}`}><Wallet className="w-3.5 h-3.5" /><span>{connectedWallet ? 'Wallet connected' : 'Connect wallet'}</span></button>
        </div>
      </div>
      <nav aria-label="Main navigation" className="flex items-center gap-1.5 overflow-x-auto py-2 border-t border-white/[.06] scrollbar-none">
        {tabs.map((tab) => <button type="button" key={tab.id} onClick={() => onSelectTab(tab.id)} aria-current={currentTab === tab.id ? 'page' : undefined} className={`px-3 py-2.5 rounded-xl text-xs font-semibold transition whitespace-nowrap flex items-center gap-1.5 shrink-0 border ${currentTab === tab.id ? 'bg-emerald-400/12 text-emerald-200 border-emerald-400/25 shadow-[inset_0_0_18px_rgba(16,185,129,.06)]' : 'border-transparent text-slate-400 hover:bg-white/[.05] hover:text-white'}`}>{tab.icon}<span>{tab.label}</span></button>)}
      </nav>
    </div>
  </header>;
};
