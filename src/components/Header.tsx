import React from 'react';
import { TabType, WalletProvider } from '../types';
import { 
  TrendingUp, 
  Wand2, 
  Vault, 
  HandCoins, 
  Skull, 
  GitCompare, 
  Drama, 
  CreditCard, 
  Wallet,
  Volume2,
  VolumeX,
  Rocket
} from 'lucide-react';

interface HeaderProps {
  currentTab: TabType;
  onSelectTab: (tab: TabType) => void;
  userUSD: number;
  totalVolume: number;
  connectedWallet: WalletProvider | null;
  onOpenWalletModal: () => void;
  audioEnabled: boolean;
  onToggleAudio: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  currentTab,
  onSelectTab,
  userUSD,
  totalVolume,
  connectedWallet,
  onOpenWalletModal,
  audioEnabled,
  onToggleAudio,
}) => {
  const tabs: { id: TabType; label: string; icon: React.ReactNode }[] = [
    { id: 'exchange', label: 'Terminal', icon: <TrendingUp className="w-4 h-4" /> },
    { id: 'generator', label: 'Forge', icon: <Wand2 className="w-4 h-4" /> },
    { id: 'staking', label: 'Staking', icon: <Vault className="w-4 h-4" /> },
    { id: 'lending', label: 'Lending', icon: <HandCoins className="w-4 h-4" /> },
    { id: 'quest', label: 'Quests', icon: <Skull className="w-4 h-4" /> },
    { id: 'bridge', label: 'Bridge', icon: <GitCompare className="w-4 h-4" /> },
    { id: 'nft', label: 'NFTs', icon: <Drama className="w-4 h-4" /> },
    { id: 'paypal', label: 'PayPal Sub', icon: <CreditCard className="w-4 h-4" /> },
    { id: 'portfolio', label: 'Portfolio', icon: <Wallet className="w-4 h-4" /> },
    { id: 'launch', label: 'Go Live Hub', icon: <Rocket className="w-4 h-4 text-amber-400" /> },
  ];

  return (
    <header className="border-b border-[#30363d] bg-[#151b22]/90 backdrop-blur sticky top-0 z-40">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="h-16 flex items-center justify-between gap-4">
          
          {/* Brand Zone */}
          <div className="flex items-center space-x-3 shrink-0">
            <div className="w-10 h-10 rounded-full bg-gradient-to-br from-red-600 to-amber-600 flex items-center justify-center shadow-lg shadow-red-900/50 pulse-glow text-white font-creepster text-2xl">
              🎈
            </div>
            <div>
              <a href="#" onClick={(e) => { e.preventDefault(); onSelectTab('exchange'); }} className="font-bold text-lg tracking-wider text-white flex items-center gap-2 hover:text-red-400 transition">
                IT COIN PROTOCOL <span className="text-[10px] px-2 py-0.5 rounded bg-red-600/20 text-red-400 border border-red-600/30 font-mono">LAUNCHPAD v4.2</span>
              </a>
              <p className="text-[11px] text-slate-400 hidden sm:block">Official $IT DeFi Exchange & Autonomous Token Launchpad</p>
            </div>
          </div>

          {/* Stats & Actions Zone */}
          <div className="flex items-center space-x-3 text-xs">
            <div className="hidden lg:flex items-center gap-3">
              <div className="bg-[#0b0e14]/70 px-3 py-1.5 rounded-lg border border-[#30363d] flex items-center gap-2">
                <span className="text-slate-400 text-[11px]">24h Vol:</span>
                <span className="font-mono text-emerald-400 font-semibold">${totalVolume.toLocaleString()}</span>
              </div>
              <div className="bg-[#0b0e14]/70 px-3 py-1.5 rounded-lg border border-[#30363d] flex items-center gap-2">
                <span className="text-slate-400 text-[11px]">Wallet:</span>
                <span className="font-mono text-white font-semibold">${userUSD.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
              </div>
            </div>

            <button
              onClick={onToggleAudio}
              className={`p-2 rounded-lg border transition flex items-center justify-center ${
                audioEnabled 
                  ? 'bg-red-600/20 border-red-600/40 text-red-400 hover:bg-red-600/30' 
                  : 'bg-[#0b0e14] border-[#30363d] text-slate-400 hover:text-white'
              }`}
              title={audioEnabled ? "Audio Effects Active" : "Audio Muted"}
            >
              {audioEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            </button>

            <button
              onClick={onOpenWalletModal}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition shadow flex items-center gap-2 ${
                connectedWallet
                  ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                  : 'bg-red-600 hover:bg-red-700 text-white shadow-red-900/30'
              }`}
            >
              <Wallet className="w-3.5 h-3.5" />
              <span>{connectedWallet ? `${connectedWallet} ✓` : 'Connect Wallet'}</span>
            </button>
          </div>
        </div>

        {/* Navigation Bar / Tabs */}
        <div className="flex items-center space-x-1.5 overflow-x-auto py-2 scrollbar-none border-t border-[#30363d]/50">
          {tabs.map((tab) => {
            const isActive = currentTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => onSelectTab(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs sm:text-sm font-medium transition-all whitespace-nowrap flex items-center gap-1.5 shrink-0 ${
                  isActive
                    ? 'bg-red-600 text-white shadow-md shadow-red-900/30 font-semibold'
                    : 'text-slate-300 hover:bg-[#30363d]/50 hover:text-white'
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

      </div>
    </header>
  );
};
