import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Coin, StockAsset, TabType } from '../types';
import { ArrowUpRight, Lock, Mail, Search, TrendingUp, X } from 'lucide-react';
import { DEFAULT_PROTONMAIL_ADDRESS } from '../config/email';

interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
  coins: Coin[];
  stocks: StockAsset[];
  protonEmail?: string;
  onSelectCoin: (symbol: string) => void;
  onSelectStock: (symbol: string) => void;
  onNavigateTab: (tab: TabType) => void;
}

interface PaletteItem {
  id: string;
  title: string;
  subtitle: string;
  badge: string;
  price?: string;
  action: () => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  isOpen,
  onClose,
  coins,
  stocks,
  protonEmail = DEFAULT_PROTONMAIL_ADDRESS,
  onSelectCoin,
  onSelectStock,
  onNavigateTab,
}) => {
  const [query, setQuery] = useState<string>('');
  const [activeIndex, setActiveIndex] = useState<number>(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);

  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setActiveIndex(0);
      window.setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [isOpen]);

  const staticRoutes = useMemo<
    Array<{ tab: TabType; title: string; subtitle: string; badge: string }>
  >(
    () => [
      { tab: 'exchange', title: 'Crypto Terminal', subtitle: 'Live order book, candles, depth & trade tape', badge: 'VIEW' },
      { tab: 'wallstreet', title: 'Wall St. Stock Market', subtitle: 'Indices, equities, Level-2 book & screener', badge: 'VIEW' },
      { tab: 'portfolio', title: 'Portfolio Overview', subtitle: 'Unified Net Worth across Cash, Crypto, Wall St. & DeFi', badge: 'VIEW' },
      { tab: 'gmail', title: 'ProtonMail Channel', subtitle: protonEmail, badge: 'PROTON' },
      { tab: 'gmail', title: 'Accounts & Gmail', subtitle: 'Connected Google email, inbox & trade digest sender', badge: 'GMAIL' },
      { tab: 'staking', title: 'Staking Vaults', subtitle: 'IT & USD yield pools with NFT APY boosts', badge: 'DEFI' },
      { tab: 'lending', title: 'Lending Vault', subtitle: 'Borrow USD against IT collateral (65% LTV)', badge: 'DEFI' },
      { tab: 'bridge', title: 'Cross-Chain Bridge', subtitle: 'Transfer IT across networks', badge: 'DEFI' },
      { tab: 'generator', title: 'Token Forge', subtitle: 'Deploy new ERC-20 style tokens & admin treasury', badge: 'FORGE' },
      { tab: 'launch', title: 'Base Launch Hub', subtitle: 'Verified OpenZeppelin contract & deploy checklist', badge: 'FORGE' },
      { tab: 'nft', title: 'Artifacts & NFTs', subtitle: 'Boost staking APY and waive bridge fees', badge: 'REWARDS' },
      { tab: 'quest', title: 'Quests', subtitle: 'Complete missions to earn bonus IT', badge: 'REWARDS' },
      { tab: 'paypal', title: 'VIP Plans', subtitle: 'Sandbox membership & USD top-up plans', badge: 'REWARDS' },
    ],
    [protonEmail]
  );

  const items = useMemo<PaletteItem[]>(() => {
    const q = query.trim().toLowerCase();
    const list: PaletteItem[] = [];

    coins.forEach((c) => {
      list.push({
        id: `coin-${c.symbol}`,
        title: `${c.symbol} / USD`,
        subtitle: c.name,
        badge: 'CRYPTO',
        price: `$${c.price.toFixed(c.price < 1 ? 4 : 2)}`,
        action: () => {
          onSelectCoin(c.symbol);
          onClose();
        },
      });
    });

    stocks.forEach((s) => {
      list.push({
        id: `stk-${s.symbol}`,
        title: s.symbol,
        subtitle: `${s.name} · ${s.exchange}`,
        badge: 'STOCK',
        price: `$${s.price.toFixed(2)}`,
        action: () => {
          onSelectStock(s.symbol);
          onClose();
        },
      });
    });

    staticRoutes.forEach((r) => {
      list.push({
        id: `nav-${r.badge}-${r.tab}`,
        title: r.title,
        subtitle: r.subtitle,
        badge: r.badge,
        action: () => {
          onNavigateTab(r.tab);
          onClose();
        },
      });
    });

    if (!q) return list.slice(0, 14);
    return list
      .filter(
        (item) =>
          item.title.toLowerCase().includes(q) ||
          item.subtitle.toLowerCase().includes(q) ||
          item.badge.toLowerCase().includes(q)
      )
      .slice(0, 14);
  }, [query, coins, stocks, staticRoutes, onSelectCoin, onSelectStock, onNavigateTab, onClose]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    if (!isOpen) return;
    itemRefs.current[activeIndex]?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex, isOpen]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (items.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % items.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => (prev - 1 + items.length) % items.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      items[activeIndex]?.action();
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-start justify-center pt-[12vh] p-4"
      onClick={onClose}
    >
      <div
        className="bg-[#11151c] border border-[#3b4658] rounded-xl w-full max-w-lg shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Quick jump search"
      >
        <div className="flex items-center gap-3 px-4 py-3 border-b border-[#242c38]">
          <Search className="w-4 h-4 text-slate-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Jump to ticker, stock, ProtonMail, Gmail, or vault..."
            className="flex-1 bg-transparent text-sm text-white placeholder-slate-500 focus:outline-none"
          />
          <button type="button" onClick={onClose} className="text-slate-500 hover:text-white" aria-label="Close search">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-80 overflow-y-auto divide-y divide-[#242c38]/50">
          {items.length === 0 ? (
            <div className="px-4 py-8 text-center text-xs text-slate-500">
              No matching tickers or sections.
            </div>
          ) : (
            items.map((item, idx) => {
              const isHighlighted = idx === activeIndex;
              return (
                <button
                  key={item.id}
                  ref={(el) => {
                    itemRefs.current[idx] = el;
                  }}
                  type="button"
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={item.action}
                  className={`w-full px-4 py-2.5 flex items-center justify-between gap-3 text-left transition-colors ${
                    isHighlighted ? 'bg-[#1c2330]' : 'hover:bg-[#161b24]'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {item.badge === 'PROTON' ? (
                      <Lock className="w-4 h-4 text-violet-400 shrink-0" />
                    ) : item.badge === 'GMAIL' ? (
                      <Mail className="w-4 h-4 text-red-400 shrink-0" />
                    ) : item.badge === 'STOCK' ? (
                      <TrendingUp className="w-4 h-4 text-sky-400 shrink-0" />
                    ) : (
                      <ArrowUpRight className="w-4 h-4 text-slate-400 shrink-0" />
                    )}
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-white truncate">{item.title}</div>
                      <div className="text-[11px] text-slate-400 truncate">{item.subtitle}</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2.5 shrink-0 font-mono tabular-nums text-xs">
                    {item.price && <span className="text-slate-200">{item.price}</span>}
                    <span className={`text-[10px] ${item.badge === 'PROTON' ? 'text-violet-400' : 'text-slate-500'}`}>
                      {item.badge}
                    </span>
                  </div>
                </button>
              );
            })
          )}
        </div>

        <div className="px-4 py-2 border-t border-[#242c38] bg-[#090b0f] flex items-center justify-between text-[10px] font-mono text-slate-500">
          <span>↑↓ Navigate · Enter Open</span>
          <span>Esc Close</span>
        </div>
      </div>
    </div>
  );
};
