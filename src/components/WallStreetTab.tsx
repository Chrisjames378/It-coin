import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  LimitOrder,
  LiveTrade,
  MarketIndex,
  OrderBookSnapshot,
  OrderFlowStats,
  PortfolioHolding,
  PriceAlert,
  RealtimeStatus,
  StockAsset,
  StockSector,
  Timeframe,
} from '../types';
import { DepthChartCanvas } from './DepthChartCanvas';
import { MiniSparkline } from './MiniSparkline';
import { CandlePoint } from '../utils/marketData';
import {
  ArrowRightLeft,
  Bell,
  CandlestickChart,
  Clock,
  Layers,
  LineChart,
  RefreshCw,
  Search,
  Star,
  Trash2,
  X,
  Zap,
} from 'lucide-react';

interface WallStreetTabProps {
  stocks: StockAsset[];
  indices: MarketIndex[];
  priceFlashes: Record<string, 'up' | 'down' | undefined>;
  selectedSymbol: string;
  onSelectStock: (symbol: string) => void;
  userUSD: number;
  portfolio: Record<string, PortfolioHolding>;
  limitOrders: LimitOrder[];
  priceAlerts: PriceAlert[];
  recentStockTrades: LiveTrade[];
  orderBook?: OrderBookSnapshot;
  orderFlow?: OrderFlowStats;
  watchlist: string[];
  onToggleWatchlist: (symbol: string) => void;
  realtimeStatus: RealtimeStatus;
  realtimeTransport?: 'ws' | 'sse';
  realtimeSeq?: number;
  resyncCount?: number;
  latencyMs: number | null;
  onReconnect: () => void;
  onForceSync?: () => void;
  onExecuteStockTrade: (
    mode: 'buy' | 'sell',
    orderType: 'market' | 'limit',
    symbol: string,
    usdOrShares: number,
    unit: 'usd' | 'shares',
    limitPrice?: number
  ) => void;
  onCancelLimitOrder: (orderId: string) => void;
  onAddPriceAlert: (symbol: string, direction: 'above' | 'below', targetPrice: number) => void;
  onDeletePriceAlert: (id: string) => void;
}

function getStockCandles(stock: StockAsset, tf: Timeframe): CandlePoint[] {
  const vals = stock.series?.[tf] || stock.sparkline || [stock.price];
  return vals.map((close, idx) => {
    const prev = idx > 0 ? vals[idx - 1] : close * 0.999;
    const open = prev;
    const wick = Math.max(Math.abs(close - open) * 0.35, close * 0.0009);
    const high = Math.max(open, close) + wick;
    const low = Math.max(0.01, Math.min(open, close) - wick);
    const timeLabel =
      tf === '1m'
        ? `-${vals.length - 1 - idx}m`
        : tf === '15m'
        ? `${idx + 1}×15m`
        : tf === '1h'
        ? `${idx + 1}h`
        : `D${idx + 1}`;
    return { open, high, low, close, timeLabel };
  });
}

function getNyseSession(now: Date): { label: string; tone: 'open' | 'ext' | 'closed'; etTime: string } {
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York',
    hour12: false,
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  const parts = fmt.formatToParts(now);
  const weekday = parts.find((p) => p.type === 'weekday')?.value || 'Mon';
  const rawHour = Number(parts.find((p) => p.type === 'hour')?.value || 12);
  const hour = rawHour === 24 ? 0 : rawHour;
  const minute = Number(parts.find((p) => p.type === 'minute')?.value || 0);
  const second = Number(parts.find((p) => p.type === 'second')?.value || 0);
  const mins = hour * 60 + minute;
  const etTime = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:${String(second).padStart(2, '0')} ET`;

  if (weekday === 'Sat' || weekday === 'Sun') {
    return { label: 'Weekend · Sim Stream', tone: 'closed', etTime };
  }
  if (mins >= 570 && mins < 960) {
    return { label: 'NYSE Regular Session', tone: 'open', etTime };
  }
  if (mins >= 240 && mins < 570) {
    return { label: 'Pre-Market Session', tone: 'ext', etTime };
  }
  if (mins >= 960 && mins < 1200) {
    return { label: 'After-Hours Session', tone: 'ext', etTime };
  }
  return { label: 'Closed · Extended Sim', tone: 'closed', etTime };
}

function fmtCap(mcapB: number): string {
  if (mcapB >= 1000) return `$${(mcapB / 1000).toFixed(2)}T`;
  return `$${mcapB.toFixed(1)}B`;
}

function fmtVol(vol: number): string {
  if (vol >= 1_000_000) return `${(vol / 1_000_000).toFixed(2)}M`;
  if (vol >= 1000) return `${(vol / 1000).toFixed(1)}K`;
  return String(vol);
}

const SECTOR_LIST: StockSector[] = [
  'Technology',
  'Semiconductors',
  'Consumer',
  'Comm Services',
  'Crypto Eq',
  'Broad ETF',
];

export const WallStreetTab: React.FC<WallStreetTabProps> = ({
  stocks,
  indices,
  priceFlashes,
  selectedSymbol,
  onSelectStock,
  userUSD,
  portfolio,
  limitOrders,
  priceAlerts,
  recentStockTrades,
  orderBook,
  orderFlow,
  watchlist,
  onToggleWatchlist,
  realtimeStatus,
  realtimeTransport = 'ws',
  realtimeSeq = 0,
  resyncCount = 0,
  latencyMs,
  onReconnect,
  onForceSync,
  onExecuteStockTrade,
  onCancelLimitOrder,
  onAddPriceAlert,
  onDeletePriceAlert,
}) => {
  const [tradeMode, setTradeMode] = useState<'buy' | 'sell'>('buy');
  const [orderType, setOrderType] = useState<'market' | 'limit'>('market');
  const [unit, setUnit] = useState<'usd' | 'shares'>('usd');
  const [amountInput, setAmountInput] = useState<string>('');
  const [limitPriceInput, setLimitPriceInput] = useState<string>('');
  const [chartType, setChartType] = useState<'candlestick' | 'line' | 'depth'>('candlestick');
  const [timeframe, setTimeframe] = useState<Timeframe>('15m');
  const [showMA, setShowMA] = useState<boolean>(true);
  const [tapeScope, setTapeScope] = useState<'pair' | 'all'>('pair');
  const [screenerFilter, setScreenerFilter] = useState<'all' | 'watchlist' | StockSector>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [bottomTab, setBottomTab] = useState<'orders' | 'alerts'>('orders');
  const [alertDirection, setAlertDirection] = useState<'above' | 'below'>('above');
  const [alertPriceInput, setAlertPriceInput] = useState<string>('');
  const [hoverCandle, setHoverCandle] = useState<{ candle: CandlePoint; x: number; y: number } | null>(null);
  const [clockNow, setClockNow] = useState<Date>(() => new Date());
  const [resizeTick, setResizeTick] = useState<number>(0);

  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => setResizeTick((t) => t + 1));
    ro.observe(canvas);
    return () => ro.disconnect();
  }, [chartType]);

  useEffect(() => {
    const t = window.setInterval(() => setClockNow(new Date()), 1000);
    return () => window.clearInterval(t);
  }, []);

  const session = useMemo(() => getNyseSession(clockNow), [clockNow]);
  const activeStock = stocks.find((s) => s.symbol === selectedSymbol) || stocks[0];

  const userShares = activeStock ? portfolio[activeStock.symbol]?.amount || 0 : 0;
  const activeFlash = activeStock ? priceFlashes[activeStock.symbol] : undefined;
  const isWatched = activeStock ? watchlist.includes(activeStock.symbol) : false;

  const candles = useMemo(
    () => (activeStock ? getStockCandles(activeStock, timeframe) : []),
    [activeStock, timeframe]
  );

  const stockOrderSymbols = useMemo(() => new Set(stocks.map((s) => s.symbol)), [stocks]);
  const equityOrders = useMemo(
    () => limitOrders.filter((o) => stockOrderSymbols.has(o.symbol)),
    [limitOrders, stockOrderSymbols]
  );
  const openEquityOrders = useMemo(
    () => equityOrders.filter((o) => o.status === 'open'),
    [equityOrders]
  );
  const equityAlerts = useMemo(
    () => priceAlerts.filter((a) => stockOrderSymbols.has(a.symbol)),
    [priceAlerts, stockOrderSymbols]
  );

  const effectiveOrderBook = useMemo<OrderBookSnapshot | null>(() => {
    if (!activeStock) return null;
    if (orderBook && orderBook.symbol === activeStock.symbol && orderBook.bids.length > 0 && orderBook.asks.length > 0) {
      return orderBook;
    }
    const asks = Array.from({ length: 6 }, (_, i) => {
      const p = parseFloat((activeStock.ask + i * 0.05).toFixed(2));
      const sz = 120 + i * 85;
      return { price: p, size: sz, totalUSD: p * sz, depthPct: Math.round(((i + 1) / 6) * 100), hasRestingOrder: false };
    }).reverse();
    const bids = Array.from({ length: 6 }, (_, i) => {
      const p = parseFloat(Math.max(0.01, activeStock.bid - i * 0.05).toFixed(2));
      const sz = 120 + i * 85;
      return { price: p, size: sz, totalUSD: p * sz, depthPct: Math.round(((i + 1) / 6) * 100), hasRestingOrder: false };
    });
    const spreadBps = Math.max(1, Math.round(((activeStock.ask - activeStock.bid) / activeStock.price) * 10_000));
    return {
      symbol: activeStock.symbol,
      asks,
      bids,
      spreadBps,
      imbalancePct: 50,
      updatedAt: Date.now(),
    };
  }, [activeStock, orderBook]);

  const sectorPerf = useMemo(() => {
    return SECTOR_LIST.map((sector) => {
      const list = stocks.filter((s) => s.sector === sector);
      const avg = list.length > 0 ? list.reduce((sum, s) => sum + s.changePct, 0) / list.length : 0;
      return { sector, avg, count: list.length };
    });
  }, [stocks]);

  const filteredStocks = useMemo(() => {
    const q = searchQuery.trim().toUpperCase();
    return stocks.filter((s) => {
      if (screenerFilter === 'watchlist' && !watchlist.includes(s.symbol)) return false;
      if (screenerFilter !== 'all' && screenerFilter !== 'watchlist' && s.sector !== screenerFilter) return false;
      if (q && !s.symbol.includes(q) && !s.name.toUpperCase().includes(q)) return false;
      return true;
    });
  }, [stocks, screenerFilter, watchlist, searchQuery]);

  const visibleTrades = useMemo(() => {
    if (!activeStock) return [];
    const list =
      tapeScope === 'pair'
        ? recentStockTrades.filter((t) => t.symbol === activeStock.symbol)
        : recentStockTrades;
    return list.slice(0, 10);
  }, [recentStockTrades, tapeScope, activeStock]);

  const fmtTime = (ts: number) =>
    new Date(ts).toLocaleTimeString([], { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' });

  // Draw Candlestick / Line canvas for active stock
  useEffect(() => {
    if (chartType === 'depth' || !activeStock) return;
    const canvas = canvasRef.current;
    if (!canvas || candles.length < 2) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    const dpr = window.devicePixelRatio || 1;
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const w = rect.width;
    const h = rect.height;
    const padRight = 68;
    const padTop = 16;
    const padBottom = 24;
    const plotW = w - padRight;
    const plotH = h - padTop - padBottom;

    ctx.clearRect(0, 0, w, h);

    const rawMin = Math.min(...candles.map((c) => c.low), activeStock.prevClose);
    const rawMax = Math.max(...candles.map((c) => c.high), activeStock.prevClose);
    const margin = (rawMax - rawMin || rawMax * 0.015 || 1) * 0.1;
    const minVal = Math.max(0.01, rawMin - margin);
    const maxVal = rawMax + margin;
    const range = maxVal - minVal || 1;

    const yFor = (val: number) => padTop + plotH - ((val - minVal) / range) * plotH;
    const xFor = (idx: number) =>
      candles.length === 1 ? plotW / 2 : 12 + (idx / (candles.length - 1)) * (plotW - 24);

    ctx.font = '10px "JetBrains Mono", monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    for (let i = 0; i <= 4; i++) {
      const val = minVal + (range / 4) * i;
      const y = yFor(val);
      ctx.strokeStyle = 'rgba(36, 44, 56, 0.7)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(plotW, y);
      ctx.stroke();

      ctx.fillStyle = '#7c8ba1';
      ctx.fillText(`$${val.toFixed(2)}`, plotW + 8, y);
    }

    // Prev Close reference dashed line
    const prevY = yFor(activeStock.prevClose);
    ctx.beginPath();
    ctx.strokeStyle = 'rgba(100, 116, 139, 0.45)';
    ctx.setLineDash([4, 4]);
    ctx.lineWidth = 1;
    ctx.moveTo(0, prevY);
    ctx.lineTo(plotW, prevY);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    const labelStep = Math.max(1, Math.floor(candles.length / 5));
    candles.forEach((c, idx) => {
      if (idx % labelStep === 0 || idx === candles.length - 1) {
        ctx.fillStyle = '#64748b';
        ctx.fillText(c.timeLabel, xFor(idx), padTop + plotH + 8);
      }
    });

    if (chartType === 'line') {
      const isUp = activeStock.changePct >= 0;
      const stroke = isUp ? '#10b981' : '#ef4444';
      const grad = ctx.createLinearGradient(0, padTop, 0, padTop + plotH);
      grad.addColorStop(0, isUp ? 'rgba(16,185,129,0.25)' : 'rgba(239,68,68,0.25)');
      grad.addColorStop(1, 'rgba(9,11,15,0)');

      ctx.beginPath();
      ctx.moveTo(xFor(0), padTop + plotH);
      candles.forEach((c, idx) => ctx.lineTo(xFor(idx), yFor(c.close)));
      ctx.lineTo(xFor(candles.length - 1), padTop + plotH);
      ctx.closePath();
      ctx.fillStyle = grad;
      ctx.fill();

      ctx.beginPath();
      candles.forEach((c, idx) => {
        if (idx === 0) ctx.moveTo(xFor(idx), yFor(c.close));
        else ctx.lineTo(xFor(idx), yFor(c.close));
      });
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 2;
      ctx.stroke();
    } else {
      const barWidth = Math.max(4, Math.min(13, (plotW / candles.length) * 0.56));
      candles.forEach((c, idx) => {
        const cx = xFor(idx);
        const isUp = c.close >= c.open;
        const color = isUp ? '#10b981' : '#ef4444';
        ctx.strokeStyle = color;
        ctx.fillStyle = color;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(cx, yFor(c.high));
        ctx.lineTo(cx, yFor(c.low));
        ctx.stroke();
        const topY = Math.min(yFor(c.open), yFor(c.close));
        const bodyH = Math.max(2, Math.abs(yFor(c.close) - yFor(c.open)));
        ctx.fillRect(cx - barWidth / 2, topY, barWidth, bodyH);
      });
    }

    if (showMA && candles.length >= 5) {
      ctx.beginPath();
      ctx.strokeStyle = 'rgba(245,158,11,0.85)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 3]);
      let started = false;
      for (let i = 4; i < candles.length; i++) {
        const avg = candles.slice(i - 4, i + 1).reduce((s, k) => s + k.close, 0) / 5;
        const x = xFor(i);
        const y = yFor(avg);
        if (!started) {
          ctx.moveTo(x, y);
          started = true;
        } else {
          ctx.lineTo(x, y);
        }
      }
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Live price tag
    const liveY = yFor(activeStock.price);
    ctx.beginPath();
    ctx.strokeStyle = 'rgba(148,163,184,0.35)';
    ctx.setLineDash([2, 3]);
    ctx.moveTo(0, liveY);
    ctx.lineTo(plotW, liveY);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = activeFlash === 'down' ? '#dc2626' : '#059669';
    ctx.fillRect(plotW + 2, liveY - 9, padRight - 4, 18);
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(`$${activeStock.price.toFixed(2)}`, plotW + 6, liveY);
  }, [candles, chartType, showMA, activeStock, activeFlash, resizeTick]);

  if (!activeStock) {
    return (
      <div className="bg-[#11151c] border border-[#242c38] rounded-xl p-10 text-center text-sm text-slate-400">
        Connecting to Wall St. live feed...
      </div>
    );
  }

  const numAmount = parseFloat(amountInput) || 0;
  const effPrice =
    orderType === 'limit' && parseFloat(limitPriceInput) > 0
      ? parseFloat(limitPriceInput)
      : tradeMode === 'buy'
      ? activeStock.ask
      : activeStock.bid;

  const estShares = unit === 'usd' ? numAmount / Math.max(0.01, effPrice) : numAmount;
  const estTotalUSD = unit === 'usd' ? numAmount : numAmount * effPrice;

  const daySpan = Math.max(0.01, activeStock.dayHigh - activeStock.dayLow);
  const dayPosPct = Math.max(0, Math.min(100, ((activeStock.price - activeStock.dayLow) / daySpan) * 100));
  const w52Span = Math.max(0.01, activeStock.high52w - activeStock.low52w);
  const w52PosPct = Math.max(0, Math.min(100, ((activeStock.price - activeStock.low52w) / w52Span) * 100));

  const handlePercent = (pct: number) => {
    if (tradeMode === 'buy') {
      if (unit === 'usd') setAmountInput((userUSD * pct).toFixed(2));
      else setAmountInput(((userUSD * pct) / Math.max(0.01, effPrice)).toFixed(4));
    } else {
      if (unit === 'shares') setAmountInput((userShares * pct).toFixed(4));
      else setAmountInput((userShares * effPrice * pct).toFixed(2));
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const val = parseFloat(amountInput) || 0;
    const lim = parseFloat(limitPriceInput) || undefined;
    onExecuteStockTrade(tradeMode, orderType, activeStock.symbol, val, unit, lim);
    setAmountInput('');
  };

  const handleCanvasMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas || candles.length < 2) return;
    const rect = canvas.getBoundingClientRect();
    const plotW = rect.width - 68;
    const relX = e.clientX - rect.left;
    if (relX < 0 || relX > plotW) {
      setHoverCandle(null);
      return;
    }
    const idx = Math.max(
      0,
      Math.min(candles.length - 1, Math.round(((relX - 12) / Math.max(1, plotW - 24)) * (candles.length - 1)))
    );
    setHoverCandle({
      candle: candles[idx],
      x: Math.min(rect.width - 175, Math.max(8, relX + 10)),
      y: Math.max(8, e.clientY - rect.top - 52),
    });
  };

  return (
    <div className="space-y-5">
      {/* Live Market Clock & Benchmark Indices Row */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono tabular-nums px-1">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1.5 font-sans text-slate-200 font-medium">
              <span
                className={`w-2 h-2 rounded-full ${
                  session.tone === 'open'
                    ? 'bg-emerald-500 animate-pulse'
                    : session.tone === 'ext'
                    ? 'bg-amber-400'
                    : 'bg-slate-500'
                }`}
              />
              {session.label}
            </span>
            <span className="text-slate-400">{session.etTime}</span>
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-400">
            <span>
              {realtimeStatus === 'live'
                ? `${realtimeTransport.toUpperCase()}${realtimeSeq > 0 ? ` #${realtimeSeq}` : ''} · ${latencyMs ?? '—'} ms`
                : realtimeStatus === 'offline'
                ? 'Offline'
                : 'Reconnecting'}
            </span>
            {resyncCount > 0 && (
              <span className="text-amber-400" title="Automatic sequence gap recoveries">
                {resyncCount} resync{resyncCount === 1 ? '' : 's'}
              </span>
            )}
            {realtimeStatus === 'live' && onForceSync && (
              <button
                type="button"
                onClick={onForceSync}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#11151c] border border-[#242c38] text-slate-300 hover:bg-[#1c2330] font-sans transition-colors"
                title="Request fresh market snapshot"
              >
                <RefreshCw className="w-3 h-3" />
                <span>Sync</span>
              </button>
            )}
            {realtimeStatus !== 'live' && (
              <button
                type="button"
                onClick={onReconnect}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#11151c] border border-[#242c38] text-slate-200 hover:bg-[#1c2330] font-sans"
              >
                <RefreshCw className="w-3 h-3" />
                <span>Reconnect</span>
              </button>
            )}
            <span className="text-slate-500 font-sans hidden sm:inline">Simulated NYSE/NASDAQ Live Feed</span>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {indices.map((idx) => {
            const positive = idx.symbol === 'VIX' ? idx.changePct <= 0 : idx.changePct >= 0;
            const targetEtf = idx.symbol === 'NDX' ? 'QQQ' : 'SPY';
            return (
              <button
                key={idx.symbol}
                type="button"
                onClick={() => onSelectStock(targetEtf)}
                className="bg-[#11151c] hover:bg-[#161b24] border border-[#242c38] rounded-xl px-4 py-3 text-left transition-colors flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-xs">
                    <span className="font-semibold text-white">{idx.symbol}</span>
                    <span className="text-slate-500 truncate hidden sm:inline">{idx.name}</span>
                  </div>
                  <div className="text-base font-mono tabular-nums font-semibold text-slate-100 mt-0.5">
                    {idx.value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </div>
                  <div className={`text-[11px] font-mono tabular-nums ${positive ? 'text-emerald-400' : 'text-red-400'}`}>
                    {idx.changeAbs >= 0 ? '+' : ''}
                    {idx.changeAbs.toFixed(2)} ({idx.changePct >= 0 ? '+' : ''}
                    {idx.changePct.toFixed(2)}%)
                  </div>
                </div>
                <MiniSparkline data={idx.sparkline} positive={positive} width={68} height={28} />
              </button>
            );
          })}
        </div>
      </div>

      {/* Selected Stock Header Strip */}
      <div className="bg-[#11151c] border border-[#242c38] rounded-xl px-5 py-4 flex flex-col gap-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-10 h-10 rounded-lg bg-[#1c2330] border border-[#3b4658] flex items-center justify-center text-white font-mono font-bold text-xs shrink-0">
              {activeStock.symbol.slice(0, 4)}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-base font-semibold text-white">{activeStock.symbol}</span>
                <span className="text-sm text-slate-300 truncate">{activeStock.name}</span>
                <button
                  type="button"
                  onClick={() => onToggleWatchlist(activeStock.symbol)}
                  className={`p-1 rounded transition-colors ${
                    isWatched ? 'text-amber-400 hover:text-amber-300' : 'text-slate-500 hover:text-slate-200'
                  }`}
                  aria-label="Toggle watchlist"
                >
                  <Star className="w-3.5 h-3.5" fill={isWatched ? 'currentColor' : 'none'} />
                </button>
              </div>
              <div className="text-xs text-slate-400">
                {activeStock.exchange} · {activeStock.sector} · Prev Close{' '}
                <span className="font-mono tabular-nums text-slate-300">${activeStock.prevClose.toFixed(2)}</span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs font-mono tabular-nums">
            <div>
              <div className="text-[11px] font-sans text-slate-500">Last Price</div>
              <div
                className={`text-xl font-semibold transition-colors duration-300 ${
                  activeFlash === 'up'
                    ? 'text-emerald-400'
                    : activeFlash === 'down'
                    ? 'text-red-400'
                    : 'text-white'
                }`}
              >
                ${activeStock.price.toFixed(2)}
              </div>
            </div>
            <div>
              <div className="text-[11px] font-sans text-slate-500">Day Change</div>
              <div className={`text-sm font-semibold ${activeStock.changePct >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                {activeStock.changeAbs >= 0 ? '+' : ''}
                {activeStock.changeAbs.toFixed(2)} ({activeStock.changePct >= 0 ? '+' : ''}
                {activeStock.changePct.toFixed(2)}%)
              </div>
            </div>
            <div>
              <div className="text-[11px] font-sans text-slate-500">NBBO Bid / Ask</div>
              <div className="text-sm">
                <span className="text-emerald-400">${activeStock.bid.toFixed(2)}</span>
                <span className="text-slate-500"> / </span>
                <span className="text-red-400">${activeStock.ask.toFixed(2)}</span>
              </div>
            </div>
            <div>
              <div className="text-[11px] font-sans text-slate-500">Volume</div>
              <div className="text-sm text-slate-200">{fmtVol(activeStock.volume)}</div>
            </div>
          </div>
        </div>

        {/* Day & 52-Week Range Meters */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2.5 border-t border-[#242c38]/70 text-[11px] font-mono tabular-nums text-slate-400">
          <div>
            <div className="flex justify-between mb-1">
              <span>Day Low ${activeStock.dayLow.toFixed(2)}</span>
              <span className="font-sans text-slate-500">Day Range</span>
              <span>High ${activeStock.dayHigh.toFixed(2)}</span>
            </div>
            <div className="h-1 bg-[#242c38] rounded-full relative">
              <div className="absolute top-1/2 -translate-y-1/2 w-2 h-2 rounded-full bg-white" style={{ left: `calc(${dayPosPct}% - 4px)` }} />
            </div>
          </div>
          <div>
            <div className="flex justify-between mb-1">
              <span>52W Low ${activeStock.low52w.toFixed(2)}</span>
              <span className="font-sans text-slate-500">52W Range</span>
              <span>High ${activeStock.high52w.toFixed(2)}</span>
            </div>
            <div className="h-1 bg-[#242c38] rounded-full relative">
              <div className="absolute top-1/2 -translate-y-1/2 w-2 h-2 rounded-full bg-red-400" style={{ left: `calc(${w52PosPct}% - 4px)` }} />
            </div>
          </div>
        </div>
      </div>

      {/* Main Workspace: Chart (8) + Equity Order Ticket (4) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-8 bg-[#11151c] border border-[#242c38] rounded-xl p-5 flex flex-col justify-between gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            {chartType === 'depth' && effectiveOrderBook ? (
              <div className="text-xs font-mono tabular-nums text-slate-300">
                Level-2 Depth · Spread <span className="text-white font-semibold">{effectiveOrderBook.spreadBps} bps</span>
                {' · '}Bids <span className="text-emerald-400 font-semibold">{effectiveOrderBook.imbalancePct}%</span>
              </div>
            ) : (
              <div className="flex items-center gap-1 p-1 bg-[#090b0f] border border-[#242c38] rounded-lg font-mono text-xs">
                {(['1m', '15m', '1h', '1d'] as Timeframe[]).map((tf) => (
                  <button
                    key={tf}
                    type="button"
                    onClick={() => setTimeframe(tf)}
                    className={`px-2.5 py-1 rounded-md uppercase transition-colors ${
                      timeframe === tf ? 'bg-[#1c2330] text-white font-semibold' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {tf}
                  </button>
                ))}
              </div>
            )}

            <div className="flex items-center gap-2 text-xs">
              {chartType !== 'depth' && (
                <button
                  type="button"
                  onClick={() => setShowMA((v) => !v)}
                  className={`px-2.5 py-1.5 rounded-lg border font-mono transition-colors ${
                    showMA
                      ? 'bg-amber-500/10 border-amber-500/40 text-amber-400'
                      : 'bg-[#090b0f] border-[#242c38] text-slate-400 hover:text-white'
                  }`}
                >
                  MA-5
                </button>
              )}
              <div className="flex items-center gap-1 p-1 bg-[#090b0f] border border-[#242c38] rounded-lg">
                <button
                  type="button"
                  onClick={() => setChartType('candlestick')}
                  className={`px-2.5 py-1 rounded-md flex items-center gap-1 ${
                    chartType === 'candlestick' ? 'bg-[#1c2330] text-white font-medium' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <CandlestickChart className="w-3.5 h-3.5" />
                  <span>Candles</span>
                </button>
                <button
                  type="button"
                  onClick={() => setChartType('line')}
                  className={`px-2.5 py-1 rounded-md flex items-center gap-1 ${
                    chartType === 'line' ? 'bg-[#1c2330] text-white font-medium' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <LineChart className="w-3.5 h-3.5" />
                  <span>Line</span>
                </button>
                <button
                  type="button"
                  onClick={() => setChartType('depth')}
                  className={`px-2.5 py-1 rounded-md flex items-center gap-1 ${
                    chartType === 'depth' ? 'bg-[#1c2330] text-white font-medium' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>Depth</span>
                </button>
              </div>
            </div>
          </div>

          <div className="relative w-full h-[330px] bg-[#090b0f] rounded-lg border border-[#242c38]/70 overflow-hidden">
            {chartType === 'depth' && effectiveOrderBook ? (
              <DepthChartCanvas
                orderBook={effectiveOrderBook}
                midPrice={activeStock.price}
                symbol={activeStock.symbol}
              />
            ) : (
              <>
                <canvas
                  ref={canvasRef}
                  onMouseMove={handleCanvasMove}
                  onMouseLeave={() => setHoverCandle(null)}
                  className="w-full h-full block cursor-crosshair"
                />
                {hoverCandle && (
                  <div
                    className="pointer-events-none absolute bg-[#11151c]/95 border border-[#3b4658] rounded-lg px-2.5 py-2 text-[11px] font-mono tabular-nums text-slate-200 shadow-lg"
                    style={{ left: hoverCandle.x, top: hoverCandle.y }}
                  >
                    <div className="text-slate-400 mb-0.5">{hoverCandle.candle.timeLabel}</div>
                    <div>O: ${hoverCandle.candle.open.toFixed(2)} · C: ${hoverCandle.candle.close.toFixed(2)}</div>
                    <div>H: ${hoverCandle.candle.high.toFixed(2)} · L: ${hoverCandle.candle.low.toFixed(2)}</div>
                  </div>
                )}
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-3 border-t border-[#242c38] text-xs font-mono tabular-nums text-slate-400">
            <span>MCap: <strong className="text-slate-200">{fmtCap(activeStock.mcapB)}</strong></span>
            <span>P/E Ratio: <strong className="text-slate-200">{activeStock.peRatio ?? 'N/A'}</strong></span>
            <span>Div Yield: <strong className="text-slate-200">{activeStock.dividendYield.toFixed(2)}%</strong></span>
            <span>Commission: <strong className="text-emerald-400">$0.00</strong></span>
          </div>
        </div>

        {/* Order Ticket */}
        <div className="lg:col-span-4 bg-[#11151c] border border-[#242c38] rounded-xl p-5 flex flex-col justify-between">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="flex items-center justify-between border-b border-[#242c38] pb-3">
              <div className="flex items-center gap-4 text-xs font-medium">
                <button
                  type="button"
                  onClick={() => setOrderType('market')}
                  className={`flex items-center gap-1.5 pb-1 border-b-2 transition-colors ${
                    orderType === 'market' ? 'text-white border-red-500' : 'text-slate-400 border-transparent hover:text-white'
                  }`}
                >
                  <Zap className="w-3.5 h-3.5" />
                  <span>Market</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOrderType('limit');
                    if (!limitPriceInput) setLimitPriceInput(activeStock.price.toFixed(2));
                  }}
                  className={`flex items-center gap-1.5 pb-1 border-b-2 transition-colors ${
                    orderType === 'limit' ? 'text-white border-red-500' : 'text-slate-400 border-transparent hover:text-white'
                  }`}
                >
                  <Clock className="w-3.5 h-3.5" />
                  <span>Limit</span>
                </button>
              </div>
              <span className="text-[11px] font-mono tabular-nums text-slate-400">
                ${userUSD.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-1 p-1 bg-[#090b0f] border border-[#242c38] rounded-lg">
              <button
                type="button"
                onClick={() => setTradeMode('buy')}
                className={`py-2 rounded-md text-xs font-semibold transition-colors ${
                  tradeMode === 'buy' ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                Buy {activeStock.symbol}
              </button>
              <button
                type="button"
                onClick={() => setTradeMode('sell')}
                className={`py-2 rounded-md text-xs font-semibold transition-colors ${
                  tradeMode === 'sell' ? 'bg-red-600 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                Sell {activeStock.symbol}
              </button>
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1.5">Ticker</label>
              <select
                value={activeStock.symbol}
                onChange={(e) => {
                  onSelectStock(e.target.value);
                  setLimitPriceInput('');
                }}
                className="w-full bg-[#090b0f] border border-[#242c38] rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-red-500 font-medium"
              >
                {stocks.map((s) => (
                  <option key={s.symbol} value={s.symbol}>
                    {s.symbol} — {s.name} (${s.price.toFixed(2)})
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-400">Order Unit</span>
              <div className="flex items-center gap-1 p-0.5 bg-[#090b0f] border border-[#242c38] rounded-md">
                <button
                  type="button"
                  onClick={() => setUnit('usd')}
                  className={`px-2.5 py-1 rounded text-[11px] font-medium ${
                    unit === 'usd' ? 'bg-[#1c2330] text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Dollars
                </button>
                <button
                  type="button"
                  onClick={() => setUnit('shares')}
                  className={`px-2.5 py-1 rounded text-[11px] font-medium ${
                    unit === 'shares' ? 'bg-[#1c2330] text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Shares
                </button>
              </div>
            </div>

            {orderType === 'limit' && (
              <div>
                <div className="flex justify-between text-xs text-slate-400 mb-1.5">
                  <label>Limit Price (USD)</label>
                  <button
                    type="button"
                    onClick={() =>
                      setLimitPriceInput((activeStock.price * (tradeMode === 'buy' ? 0.985 : 1.015)).toFixed(2))
                    }
                    className="font-mono text-red-400 hover:underline"
                  >
                    {tradeMode === 'buy' ? '-1.5%' : '+1.5%'}
                  </button>
                </div>
                <input
                  type="number"
                  step="any"
                  value={limitPriceInput}
                  onChange={(e) => setLimitPriceInput(e.target.value)}
                  className="w-full bg-[#090b0f] border border-[#242c38] rounded-lg px-3 py-2 text-xs font-mono tabular-nums text-white focus:outline-none focus:border-red-500"
                />
              </div>
            )}

            <div>
              <div className="flex justify-between text-xs text-slate-400 mb-1.5">
                <label>{unit === 'usd' ? 'Order Value (USD)' : 'Share Quantity'}</label>
                <span className="font-mono tabular-nums text-slate-300">
                  {tradeMode === 'buy'
                    ? `Cash $${userUSD.toFixed(2)}`
                    : `Own ${userShares.toFixed(4)} sh`}
                </span>
              </div>
              <input
                type="number"
                step="any"
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                placeholder="0.00"
                className="w-full bg-[#090b0f] border border-[#242c38] rounded-lg px-3 py-2.5 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-red-500"
              />
              <div className="grid grid-cols-4 gap-1.5 mt-2">
                {[0.25, 0.5, 0.75, 1].map((pct) => (
                  <button
                    key={pct}
                    type="button"
                    onClick={() => handlePercent(pct)}
                    className="py-1 rounded bg-[#090b0f] hover:bg-[#1c2330] border border-[#242c38] text-[11px] font-mono text-slate-300"
                  >
                    {pct === 1 ? 'MAX' : `${pct * 100}%`}
                  </button>
                ))}
              </div>
            </div>

            <div className="bg-[#090b0f] rounded-lg p-3 border border-[#242c38]/80 space-y-1.5 text-xs font-mono tabular-nums">
              <div className="flex justify-between text-slate-400">
                <span>Est. Shares</span>
                <span className="text-white">{estShares.toFixed(4)} sh</span>
              </div>
              <div className="flex justify-between text-slate-400">
                <span>Est. {tradeMode === 'buy' ? 'Cost' : 'Proceeds'}</span>
                <span className="text-white">${estTotalUSD.toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-slate-400">
                <span>Ref Price ({tradeMode === 'buy' ? 'Ask' : 'Bid'})</span>
                <span className="text-slate-300">${effPrice.toFixed(2)}</span>
              </div>
            </div>

            <button
              type="submit"
              className={`w-full py-2.5 rounded-lg font-semibold text-xs flex items-center justify-center gap-2 transition-colors ${
                tradeMode === 'buy'
                  ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                  : 'bg-red-600 hover:bg-red-700 text-white'
              }`}
            >
              <ArrowRightLeft className="w-3.5 h-3.5" />
              <span>
                {orderType === 'limit' ? 'Place Limit ' : ''}
                {tradeMode === 'buy' ? `Buy ${activeStock.symbol}` : `Sell ${activeStock.symbol}`}
              </span>
            </button>
          </form>
        </div>
      </div>

      {/* Middle Row: Level-2 Book (4) + Time & Sales Tape (4) + Sector Matrix (4) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Level-2 Order Book */}
        <div className="lg:col-span-4 bg-[#11151c] border border-[#242c38] rounded-xl p-5">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-sm font-semibold text-white">Level-2 Book</h3>
            <span className="text-[11px] font-mono tabular-nums text-slate-400">
              {effectiveOrderBook?.spreadBps ?? 1} bps
            </span>
          </div>
          {effectiveOrderBook && (
            <>
              <div className="mb-3">
                <div className="flex justify-between text-[10px] font-mono tabular-nums mb-1">
                  <span className="text-emerald-400">Bids {effectiveOrderBook.imbalancePct}%</span>
                  <span className="text-red-400">Asks {100 - effectiveOrderBook.imbalancePct}%</span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-red-600/40 overflow-hidden">
                  <div className="h-full bg-emerald-500 transition-all duration-300" style={{ width: `${effectiveOrderBook.imbalancePct}%` }} />
                </div>
              </div>
              <div className="space-y-0.5 text-xs font-mono tabular-nums">
                {effectiveOrderBook.asks.slice(-5).map((ask, i) => (
                  <button
                    key={`sa-${i}`}
                    type="button"
                    onClick={() => {
                      setOrderType('limit');
                      setLimitPriceInput(ask.price.toFixed(2));
                    }}
                    className="w-full flex justify-between px-1.5 py-1 rounded relative overflow-hidden hover:bg-[#1c2330]"
                  >
                    <span className="absolute inset-y-0 right-0 bg-red-600/12" style={{ width: `${ask.depthPct}%` }} />
                    <span className="text-red-400 relative z-10 inline-flex items-center gap-1.5">
                      {ask.hasRestingOrder && <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />}
                      ${ask.price.toFixed(2)}
                    </span>
                    <span className="text-slate-300 relative z-10">{ask.size.toFixed(0)} sh</span>
                  </button>
                ))}
                <div className="py-1.5 my-1 border-y border-[#242c38] text-center font-semibold text-white">
                  ${activeStock.price.toFixed(2)}
                </div>
                {effectiveOrderBook.bids.slice(0, 5).map((bid, i) => (
                  <button
                    key={`sb-${i}`}
                    type="button"
                    onClick={() => {
                      setOrderType('limit');
                      setLimitPriceInput(bid.price.toFixed(2));
                    }}
                    className="w-full flex justify-between px-1.5 py-1 rounded relative overflow-hidden hover:bg-[#1c2330]"
                  >
                    <span className="absolute inset-y-0 right-0 bg-emerald-600/12" style={{ width: `${bid.depthPct}%` }} />
                    <span className="text-emerald-400 relative z-10 inline-flex items-center gap-1.5">
                      {bid.hasRestingOrder && <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />}
                      ${bid.price.toFixed(2)}
                    </span>
                    <span className="text-slate-300 relative z-10">{bid.size.toFixed(0)} sh</span>
                  </button>
                ))}
              </div>
            </>
          )}
        </div>

        {/* Time & Sales Tape */}
        <div className="lg:col-span-4 bg-[#11151c] border border-[#242c38] rounded-xl p-5 flex flex-col">
          <div className="flex items-center justify-between mb-3 gap-2">
            <h3 className="text-sm font-semibold text-white">Time & Sales</h3>
            <div className="flex items-center gap-1 p-0.5 bg-[#090b0f] border border-[#242c38] rounded-md text-[11px]">
              <button
                type="button"
                onClick={() => setTapeScope('pair')}
                className={`px-2 py-0.5 rounded ${tapeScope === 'pair' ? 'bg-[#1c2330] text-white' : 'text-slate-400 hover:text-white'}`}
              >
                {activeStock.symbol}
              </button>
              <button
                type="button"
                onClick={() => setTapeScope('all')}
                className={`px-2 py-0.5 rounded ${tapeScope === 'all' ? 'bg-[#1c2330] text-white' : 'text-slate-400 hover:text-white'}`}
              >
                All
              </button>
            </div>
          </div>

          {orderFlow && (
            <div className="mb-3 bg-[#090b0f] border border-[#242c38]/80 rounded-lg px-3 py-2 text-[11px] font-mono tabular-nums">
              <div className="flex justify-between mb-1">
                <span className="text-slate-400 font-sans">2m Flow ({orderFlow.tradeCount})</span>
                <span className={orderFlow.netDeltaUSD >= 0 ? 'text-emerald-400 font-semibold' : 'text-red-400 font-semibold'}>
                  Δ {orderFlow.netDeltaUSD >= 0 ? '+' : '-'}${Math.abs(orderFlow.netDeltaUSD).toLocaleString('en-US', { maximumFractionDigits: 0 })}
                </span>
              </div>
              <div className="h-1.5 rounded-full bg-red-600/40 overflow-hidden">
                <div className="h-full bg-emerald-500 transition-all duration-300" style={{ width: `${orderFlow.buyPct}%` }} />
              </div>
            </div>
          )}

          <div className="overflow-x-auto flex-1">
            <table className="w-full text-left text-xs font-mono tabular-nums">
              <thead>
                <tr className="border-b border-[#242c38] text-[11px] text-slate-500 font-sans">
                  <th className="pb-1 font-medium">Time</th>
                  {tapeScope === 'all' && <th className="pb-1 font-medium">Sym</th>}
                  <th className="pb-1 font-medium text-right">Price</th>
                  <th className="pb-1 font-medium text-right">Shares</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#242c38]/40">
                {visibleTrades.map((t) => (
                  <tr key={t.id} className="hover:bg-[#161b24]">
                    <td className="py-1.5 text-slate-400">{fmtTime(t.timestamp)}</td>
                    {tapeScope === 'all' && <td className="py-1.5 text-white font-semibold">{t.symbol}</td>}
                    <td className={`py-1.5 text-right ${t.side === 'buy' ? 'text-emerald-400' : 'text-red-400'}`}>
                      ${t.price.toFixed(2)}
                    </td>
                    <td className="py-1.5 text-right text-slate-200">{t.size.toFixed(0)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Sector Performance Heatmap */}
        <div className="lg:col-span-4 bg-[#11151c] border border-[#242c38] rounded-xl p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold text-white">Sector Performance</h3>
              {screenerFilter !== 'all' && (
                <button
                  type="button"
                  onClick={() => setScreenerFilter('all')}
                  className="text-[11px] text-red-400 hover:underline"
                >
                  Clear filter
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              {sectorPerf.map(({ sector, avg, count }) => {
                const pos = avg >= 0;
                const active = screenerFilter === sector;
                return (
                  <button
                    key={sector}
                    type="button"
                    onClick={() => setScreenerFilter(active ? 'all' : sector)}
                    className={`rounded-lg p-3 border text-left transition-colors ${
                      active
                        ? 'border-red-500 bg-red-600/10'
                        : pos
                        ? 'border-emerald-500/25 bg-emerald-500/8 hover:bg-emerald-500/15'
                        : 'border-red-500/25 bg-red-500/8 hover:bg-red-500/15'
                    }`}
                  >
                    <div className="text-xs font-medium text-white truncate">{sector}</div>
                    <div className={`text-base font-mono tabular-nums font-semibold mt-1 ${pos ? 'text-emerald-400' : 'text-red-400'}`}>
                      {pos ? '+' : ''}
                      {avg.toFixed(2)}%
                    </div>
                    <div className="text-[10px] text-slate-400 font-sans mt-0.5">
                      {count} {count === 1 ? 'listing' : 'listings'}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
          <div className="text-[11px] text-slate-500 pt-3 border-t border-[#242c38] mt-3">
            Click any sector tile to filter the Wall St. screener below.
          </div>
        </div>
      </div>

      {/* Bottom Row: Wall St. Screener Table (8) + Equity Orders/Alerts (4) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 bg-[#11151c] border border-[#242c38] rounded-xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-1 overflow-x-auto scrollbar-none p-1 bg-[#090b0f] border border-[#242c38] rounded-lg text-xs">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'watchlist', label: `Watchlist (${watchlist.length})` },
                  { id: 'Technology', label: 'Tech' },
                  { id: 'Semiconductors', label: 'Semis' },
                  { id: 'Crypto Eq', label: 'Crypto Eq' },
                  { id: 'Broad ETF', label: 'ETFs' },
                ] as Array<{ id: 'all' | 'watchlist' | StockSector; label: string }>
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setScreenerFilter(f.id)}
                  className={`px-2.5 py-1 rounded-md whitespace-nowrap transition-colors ${
                    screenerFilter === f.id ? 'bg-[#1c2330] text-white font-medium' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-48">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search ticker..."
                className="w-full bg-[#090b0f] border border-[#242c38] rounded-lg pl-8 pr-3 py-1.5 text-xs text-white focus:outline-none focus:border-red-500"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs font-mono tabular-nums">
              <thead>
                <tr className="border-b border-[#242c38] text-slate-500 font-sans">
                  <th className="pb-2 font-medium w-6" />
                  <th className="pb-2 font-medium">Ticker</th>
                  <th className="pb-2 font-medium hidden sm:table-cell">Trend</th>
                  <th className="pb-2 font-medium text-right">Price</th>
                  <th className="pb-2 font-medium text-right">Change</th>
                  <th className="pb-2 font-medium text-right hidden md:table-cell">Volume</th>
                  <th className="pb-2 font-medium text-right hidden md:table-cell">MCap</th>
                  <th className="pb-2 font-medium text-right">Shares</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#242c38]/50">
                {filteredStocks.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-8 text-center font-sans text-xs text-slate-500">
                      {screenerFilter === 'watchlist'
                        ? 'Your watchlist is empty. Click the star next to any ticker to pin it here.'
                        : `No tickers matched "${searchQuery || screenerFilter}".`}
                    </td>
                  </tr>
                ) : (
                  filteredStocks.map((stock) => {
                  const isSelected = stock.symbol === activeStock.symbol;
                  const flash = priceFlashes[stock.symbol];
                  const watched = watchlist.includes(stock.symbol);
                  const owned = portfolio[stock.symbol]?.amount || 0;
                  return (
                    <tr
                      key={stock.symbol}
                      onClick={() => onSelectStock(stock.symbol)}
                      className={`cursor-pointer transition-colors ${isSelected ? 'bg-[#1c2330]/80' : 'hover:bg-[#161b24]'}`}
                    >
                      <td className="py-2.5">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleWatchlist(stock.symbol);
                          }}
                          className={watched ? 'text-amber-400' : 'text-slate-600 hover:text-slate-300'}
                          aria-label={`Watch ${stock.symbol}`}
                        >
                          <Star className="w-3.5 h-3.5" fill={watched ? 'currentColor' : 'none'} />
                        </button>
                      </td>
                      <td className="py-2.5">
                        <div className="font-semibold text-white font-sans">{stock.symbol}</div>
                        <div className="text-[11px] text-slate-500 font-sans truncate max-w-[140px]">
                          {stock.name}
                        </div>
                      </td>
                      <td className="py-2.5 hidden sm:table-cell">
                        <MiniSparkline data={stock.sparkline} positive={stock.changePct >= 0} width={68} height={22} />
                      </td>
                      <td
                        className={`py-2.5 text-right font-semibold transition-colors ${
                          flash === 'up' ? 'text-emerald-400' : flash === 'down' ? 'text-red-400' : 'text-slate-100'
                        }`}
                      >
                        ${stock.price.toFixed(2)}
                      </td>
                      <td className={`py-2.5 text-right ${stock.changePct >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                        {stock.changePct >= 0 ? '+' : ''}
                        {stock.changePct.toFixed(2)}%
                      </td>
                      <td className="py-2.5 text-right text-slate-400 hidden md:table-cell">{fmtVol(stock.volume)}</td>
                      <td className="py-2.5 text-right text-slate-400 hidden md:table-cell">{fmtCap(stock.mcapB)}</td>
                      <td className="py-2.5 text-right text-slate-200">{owned > 0 ? owned.toFixed(2) : '—'}</td>
                    </tr>
                  );
                })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Equity Limit Orders & Alerts */}
        <div className="lg:col-span-4 bg-[#11151c] border border-[#242c38] rounded-xl p-5 space-y-3">
          <div className="flex items-center gap-1 p-1 bg-[#090b0f] border border-[#242c38] rounded-lg text-xs">
            <button
              type="button"
              onClick={() => setBottomTab('orders')}
              className={`flex-1 py-1 rounded-md transition-colors ${
                bottomTab === 'orders' ? 'bg-[#1c2330] text-white font-medium' : 'text-slate-400 hover:text-white'
              }`}
            >
              Orders ({openEquityOrders.length})
            </button>
            <button
              type="button"
              onClick={() => setBottomTab('alerts')}
              className={`flex-1 py-1 rounded-md inline-flex items-center justify-center gap-1.5 transition-colors ${
                bottomTab === 'alerts' ? 'bg-[#1c2330] text-white font-medium' : 'text-slate-400 hover:text-white'
              }`}
            >
              <Bell className="w-3 h-3" />
              <span>Alerts ({equityAlerts.filter((a) => a.status === 'active').length})</span>
            </button>
          </div>

          {bottomTab === 'orders' ? (
            equityOrders.length === 0 ? (
              <div className="text-xs text-slate-500 py-8 text-center border border-dashed border-[#242c38] rounded-lg">
                No equity limit orders yet.
              </div>
            ) : (
              <div className="space-y-2 text-xs font-mono tabular-nums">
                {equityOrders.slice(0, 8).map((ord) => (
                  <div key={ord.id} className="bg-[#090b0f] border border-[#242c38]/80 rounded-lg px-3 py-2 flex items-center justify-between gap-2">
                    <div>
                      <div className="text-white font-semibold">
                        <span className={ord.mode === 'buy' ? 'text-emerald-400' : 'text-red-400'}>
                          {ord.mode.toUpperCase()}
                        </span>{' '}
                        {ord.symbol} @ ${ord.limitPrice.toFixed(2)}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {ord.mode === 'buy' ? `$${ord.amount.toFixed(2)}` : `${ord.amount.toFixed(3)} sh`} · {ord.status}
                      </div>
                    </div>
                    {ord.status === 'open' && (
                      <button
                        type="button"
                        onClick={() => onCancelLimitOrder(ord.id)}
                        className="p-1 text-slate-400 hover:text-red-400"
                        aria-label="Cancel order"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )
          ) : (
            <div className="space-y-3">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const target = parseFloat(alertPriceInput);
                  if (!Number.isFinite(target) || target <= 0) return;
                  onAddPriceAlert(activeStock.symbol, alertDirection, target);
                  setAlertPriceInput('');
                }}
                className="space-y-2"
              >
                <div className="flex gap-2">
                  <select
                    value={alertDirection}
                    onChange={(e) => setAlertDirection(e.target.value === 'below' ? 'below' : 'above')}
                    className="bg-[#090b0f] border border-[#242c38] rounded-lg px-2 py-1.5 text-xs text-white focus:outline-none focus:border-red-500"
                  >
                    <option value="above">Above</option>
                    <option value="below">Below</option>
                  </select>
                  <input
                    type="number"
                    step="any"
                    value={alertPriceInput}
                    onChange={(e) => setAlertPriceInput(e.target.value)}
                    placeholder={(activeStock.price * (alertDirection === 'above' ? 1.02 : 0.98)).toFixed(2)}
                    className="flex-1 min-w-0 bg-[#090b0f] border border-[#242c38] rounded-lg px-2.5 py-1.5 text-xs font-mono tabular-nums text-white focus:outline-none focus:border-red-500"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold"
                >
                  Alert on {activeStock.symbol}
                </button>
              </form>

              {equityAlerts.map((a) => (
                <div key={a.id} className="bg-[#090b0f] border border-[#242c38]/80 rounded-lg px-3 py-2 flex items-center justify-between text-xs font-mono tabular-nums">
                  <span>
                    <strong className="text-white">{a.symbol}</strong>{' '}
                    <span className={a.direction === 'above' ? 'text-emerald-400' : 'text-red-400'}>{a.direction}</span>{' '}
                    ${a.targetPrice.toFixed(2)}
                    {a.status === 'triggered' && <span className="text-slate-500 ml-1.5">(hit)</span>}
                  </span>
                  <button
                    type="button"
                    onClick={() => onDeletePriceAlert(a.id)}
                    className="text-slate-500 hover:text-red-400"
                    aria-label="Delete alert"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
