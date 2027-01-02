import React from 'react';
import { PrimarySection, WalletState } from '../types';
import { Wallet, LogIn, LogOut, Volume2, VolumeX, Search, Mail } from 'lucide-react';
import { User } from 'firebase/auth';
import { shortenAddress } from '../web3/baseMainnet';

interface HeaderProps {
  activeSection: PrimarySection;
  onSelectSection: (section: PrimarySection) => void;
  walletState: WalletState;
  onOpenWalletModal: () => void;
  authUser: User | null;
  authLoading: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
  audioEnabled: boolean;
  onToggleAudio: () => void;
  onOpenCommandPalette?: () => void;
  onOpenGmail?: () => void;
  gmailConnected?: boolean;
}

const NAV_ITEMS: { id: PrimarySection; label: string }[] = [
  { id: 'trade', label: 'Trade' },
  { id: 'stocks', label: 'Wall St.' },
  { id: 'defi', label: 'DeFi' },
  { id: 'forge', label: 'Forge' },
  { id: 'rewards', label: 'Rewards' },
  { id: 'portfolio', label: 'Portfolio' },
];

export const Header: React.FC<HeaderProps> = ({
  activeSection,
  onSelectSection,
  walletState,
  onOpenWalletModal,
  authUser,
  authLoading,
  onSignIn,
  onSignOut,
  audioEnabled,
  onToggleAudio,
  onOpenCommandPalette,
  onOpenGmail,
  gmailConnected = false,
}) => {
  return (
    <header className="border-b border-[#242c38] bg-[#090b0f]/95 backdrop-blur sticky top-0 z-40">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-6">
        {/* Zone 1: Single-line Brand Wordmark */}
        <button
          type="button"
          onClick={() => onSelectSection('trade')}
          className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 group focus:outline-none focus-visible:ring-2 focus-visible:ring-red-500 rounded-md"
        >
          <span
            className="w-6 h-6 rounded-md bg-red-600 flex items-center justify-center text-white text-[11px] font-bold tracking-tight shrink-0"
            aria-hidden="true"
          >
            IT
          </span>
          <span className="text-[15px] font-semibold tracking-tight text-white group-hover:text-red-400 transition-colors">
            IT Coin Protocol
          </span>
        </button>

        {/* Zone 2: 5 concise single-line nav links */}
        <nav className="hidden md:flex items-center gap-6" aria-label="Primary navigation">
          {NAV_ITEMS.map((item) => {
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectSection(item.id)}
                className={`relative py-5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 focus:outline-none focus-visible:text-white ${
                  isActive ? 'text-white' : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                {item.label}
                {isActive && (
                  <span className="absolute inset-x-0 bottom-0 h-[2px] bg-red-500 rounded-full" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Quick Jump + Gmail + Audio + Account + Wallet */}
        <div className="flex items-center gap-2 shrink-0">
          {onOpenCommandPalette && (
            <button
              type="button"
              onClick={onOpenCommandPalette}
              className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#11151c] border border-[#242c38] hover:border-[#3b4658] text-xs text-slate-400 hover:text-white transition-colors shrink-0"
              title="Quick jump (Ctrl+K / ⌘K)"
              aria-label="Open quick jump search"
            >
              <Search className="w-3.5 h-3.5" />
              <span className="hidden lg:inline font-mono text-[10px] text-slate-500">⌘K</span>
            </button>
          )}

          {onOpenGmail && (
            <button
              type="button"
              onClick={onOpenGmail}
              className="relative p-2 rounded-lg text-slate-400 hover:text-white hover:bg-[#161b24] transition-colors shrink-0"
              title={gmailConnected ? 'Email & Accounts (Gmail connected · ProtonMail ready)' : 'Email & Accounts (ProtonMail & Gmail)'}
              aria-label="Open Email & Accounts"
            >
              <Mail className="w-4 h-4" />
              {gmailConnected && (
                <span
                  className="w-1.5 h-1.5 rounded-full bg-emerald-400 absolute top-1.5 right-1.5"
                  aria-hidden="true"
                />
              )}
            </button>
          )}

          <button
            type="button"
            onClick={onToggleAudio}
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-[#161b24] transition-colors shrink-0"
            title={audioEnabled ? 'Mute sound effects' : 'Enable sound effects'}
            aria-label={audioEnabled ? 'Mute sound effects' : 'Enable sound effects'}
          >
            {audioEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>

          {!authLoading &&
            (authUser ? (
              <button
                type="button"
                onClick={onSignOut}
                title={`Signed in as ${authUser.email || 'user'} — click to sign out`}
                className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#11151c] border border-[#242c38] hover:border-[#3b4658] text-xs font-medium text-slate-200 transition-colors whitespace-nowrap shrink-0"
              >
                <span className="max-w-[110px] truncate">
                  {authUser.displayName?.split(' ')[0] || authUser.email?.split('@')[0] || 'Account'}
                </span>
                <LogOut className="w-3.5 h-3.5 text-slate-400" />
              </button>
            ) : (
              <button
                type="button"
                onClick={onSignIn}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#11151c] border border-[#242c38] hover:border-[#3b4658] text-xs font-medium text-slate-200 transition-colors whitespace-nowrap shrink-0"
              >
                <LogIn className="w-3.5 h-3.5 text-slate-400" />
                <span>Sign In</span>
              </button>
            ))}

          <button
            type="button"
            onClick={onOpenWalletModal}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
              walletState.address
                ? 'bg-[#161b24] border border-emerald-600/40 text-emerald-400 hover:bg-[#1c2330]'
                : 'bg-red-600 hover:bg-red-700 text-white'
            }`}
          >
            <Wallet className="w-3.5 h-3.5 shrink-0" />
            <span>
              {walletState.address ? shortenAddress(walletState.address) : 'Connect'}
            </span>
          </button>
        </div>
      </div>

      {/* Compact mobile primary row */}
      <nav
        className="flex md:hidden items-center gap-1 overflow-x-auto px-4 pb-2 scrollbar-none border-t border-[#242c38]/60 pt-2"
        aria-label="Mobile navigation"
      >
        {NAV_ITEMS.map((item) => {
          const isActive = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectSection(item.id)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                isActive
                  ? 'bg-red-600/15 text-red-400'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </nav>
    </header>
  );
};
