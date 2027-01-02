import React, { useMemo } from 'react';
import { Coin, MarketIndex, RealtimeStatus, SpotRefs, StockAsset } from '../types';

interface TickerTapeProps {
  coins: Coin[];
  stocks: StockAsset[];
  indices: MarketIndex[];
  spotRefs: SpotRefs;
  priceFlashes: Record<string, 'up' | 'down' | undefined>;
  realtimeStatus: RealtimeStatus;
  onSelectCoin: (symbol: string) => void;
  onSelectStock: (symbol: string) => void;
}

interface TickerItem {
  key: string;
  label: string;
  price: string;
  changePct?: number;
  flash?: 'up' | 'down';
  tag: 'IDX' | 'CRYPTO' | 'STK' | 'SPOT';
  onClick?: () => void;
}

export const TickerTape: React.FC<TickerTapeProps> = ({
  coins,
  stocks,
  indices,
  spotRefs,
  priceFlashes,
  realtimeStatus,
  onSelectCoin,
  onSelectStock,
}) => {
  const items = useMemo<TickerItem[]>(() => {
    const list: TickerItem[] = [];

    indices.forEach((idx) => {
      list.push({
        key: `idx-${idx.symbol}`,
        label: idx.symbol,
        price: idx.value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
        changePct: idx.changePct,
        tag: 'IDX',
        onClick: () => onSelectStock(idx.symbol === 'NDX' ? 'QQQ' : 'SPY'),
      });
    });

    if (spotRefs.BTC !== null) {
      list.push({
        key: 'spot-BTC',
        label: 'BTC',
        price: `$${spotRefs.BTC.toLocaleString('en-US', { maximumFractionDigits: 0 })}`,
        tag: 'SPOT',
      });
    }
    if (spotRefs.ETH !== null) {
      list.push({
        key: 'spot-ETH',
        label: 'ETH',
        price: `$${spotRefs.ETH.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
        tag: 'SPOT',
      });
    }
    if (spotRefs.SOL !== null) {
      list.push({
        key: 'spot-SOL',
        label: 'SOL',
        price: `$${spotRefs.SOL.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
        tag: 'SPOT',
      });
    }

    coins.slice(0, 4).forEach((c) => {
      list.push({
        key: `coin-${c.symbol}`,
        label: c.symbol,
        price: `$${c.price.toFixed(c.price < 1 ? 4 : 2)}`,
        changePct: c.change24h,
        flash: priceFlashes[c.symbol],
        tag: 'CRYPTO',
        onClick: () => onSelectCoin(c.symbol),
      });
    });

    stocks.slice(0, 7).forEach((s) => {
      list.push({
        key: `stk-${s.symbol}`,
        label: s.symbol,
        price: `$${s.price.toFixed(2)}`,
        changePct: s.changePct,
        flash: priceFlashes[s.symbol],
        tag: 'STK',
        onClick: () => onSelectStock(s.symbol),
      });
    });

    return list;
  }, [coins, stocks, indices, spotRefs, priceFlashes, onSelectCoin, onSelectStock]);

  if (items.length === 0) return null;

  const doubled = [...items, ...items];

  return (
    <div className="bg-[#0b0e14] border-b border-[#242c38]/80 h-8 overflow-hidden flex items-center relative select-none">
      <div className="shrink-0 h-full px-3 bg-[#090b0f] border-r border-[#242c38] flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-wider text-slate-400 z-10">
        <span
          className={`w-1.5 h-1.5 rounded-full ${
            realtimeStatus === 'live'
              ? 'bg-emerald-500 animate-pulse'
              : realtimeStatus === 'reconnecting' || realtimeStatus === 'connecting'
              ? 'bg-amber-400'
              : 'bg-red-500'
          }`}
        />
        <span>{realtimeStatus === 'live' ? 'LIVE' : 'SYNC'}</span>
      </div>

      <div className="flex-1 overflow-hidden group">
        <div className="ticker-track flex items-center whitespace-nowrap">
          {doubled.map((item, idx) => {
            const isPositive = (item.changePct ?? 0) >= 0;
            const clickable = Boolean(item.onClick);
            return (
              <button
                key={`${item.key}-${idx}`}
                type="button"
                disabled={!clickable}
                onClick={item.onClick}
                className={`inline-flex items-center gap-1.5 px-3.5 h-8 text-[11px] font-mono tabular-nums border-r border-[#242c38]/40 transition-colors ${
                  clickable ? 'hover:bg-[#161b24] cursor-pointer' : 'cursor-default'
                }`}
              >
                <span className="font-semibold text-slate-200">{item.label}</span>
                <span
                  className={`transition-colors duration-300 ${
                    item.flash === 'up'
                      ? 'text-emerald-400'
                      : item.flash === 'down'
                      ? 'text-red-400'
                      : 'text-slate-300'
                  }`}
                >
                  {item.price}
                </span>
                {typeof item.changePct === 'number' && (
                  <span className={isPositive ? 'text-emerald-400' : 'text-red-400'}>
                    {isPositive ? '+' : ''}
                    {item.changePct.toFixed(2)}%
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
