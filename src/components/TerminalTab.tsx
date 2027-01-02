import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Coin,
  PortfolioHolding,
  LimitOrder,
  Timeframe,
  ActiveFearVote,
  LiveTrade,
  CrowdVotePool,
  RealtimeStatus,
  OrderBookSnapshot,
  OrderFlowStats,
  PriceAlert,
} from '../types';
import { FearGreedGauge } from './FearGreedGauge';
import { DepthChartCanvas } from './DepthChartCanvas';
import { getChartCandles, buildDeterministicOrderBook, CandlePoint } from '../utils/marketData';
import {
  Zap,
  Clock,
  ArrowRightLeft,
  Plus,
  LineChart,
  CandlestickChart,
  Layers,
  X,
  Timer,
  Users,
  RefreshCw,
  Bell,
  Trash2,
} from 'lucide-react';

interface TerminalTabProps {
  coins: Coin[];
  priceFlashes: Record<string, 'up' | 'down' | undefined>;
  selectedSymbol: string;
  onSelectCoin: (symbol: string) => void;
  userUSD: number;
  portfolio: Record<string, PortfolioHolding>;
  limitOrders: LimitOrder[];
  priceAlerts: PriceAlert[];
  recentTrades: LiveTrade[];
  orderBook?: OrderBookSnapshot;
  orderFlow?: OrderFlowStats;
  crowdVotes: CrowdVotePool;
  realtimeStatus: RealtimeStatus;
  realtimeTransport?: 'ws' | 'sse';
  realtimeSeq?: number;
  resyncCount?: number;
  activeTraders: number;
  activeHandles: string[];
  latencyMs: number | null;
  queuedCount: number;
  ethSpotUSD: number | null;
  activeFearVote: ActiveFearVote | null;
  tradingFeePct: number;
  onExecuteTrade: (
    mode: 'buy' | 'sell',
    orderType: 'market' | 'limit',
    coinSymbol: string,
    amount: number,
    limitPrice?: number
  ) => void;
  onCancelLimitOrder: (orderId: string) => void;
  onAddPriceAlert: (symbol: string, direction: 'above' | 'below', targetPrice: number) => void;
  onDeletePriceAlert: (id: string) => void;
  onReconnect: () => void;
  onForceSync?: () => void;
  onOpenFearVoteModal: () => void;
  onSwitchToForge: () => void;
}

export const TerminalTab: React.FC<TerminalTabProps> = ({
  coins,
  priceFlashes,
  selectedSymbol,
  onSelectCoin,
  userUSD,
  portfolio,
  limitOrders,
  priceAlerts,
  recentTrades,
  orderBook,
  orderFlow,
  crowdVotes,
  realtimeStatus,
  realtimeTransport = 'ws',
  realtimeSeq = 0,
  resyncCount = 0,
  activeTraders,
  activeHandles,
  latencyMs,
  queuedCount,
  ethSpotUSD,
  activeFearVote,
  tradingFeePct,
  onExecuteTrade,
  onCancelLimitOrder,
  onAddPriceAlert,
  onDeletePriceAlert,
  onReconnect,
  onForceSync,
  onOpenFearVoteModal,
  onSwitchToForge,
}) => {
  const [tradeMode, setTradeMode] = useState<'buy' | 'sell'>('buy');
  const [orderType, setOrderType] = useState<'market' | 'limit'>('market');
  const [amountInput, setAmountInput] = useState<string>('');
  const [limitPriceInput, setLimitPriceInput] = useState<string>('');
  const [chartType, setChartType] = useState<'line' | 'candlestick' | 'depth'>('candlestick');
  const [chartInterval, setChartInterval] = useState<Timeframe>('15m');
  const [showMA, setShowMA] = useState<boolean>(true);
  const [tapeScope, setTapeScope] = useState<'pair' | 'all'>('pair');
  const [bottomTab, setBottomTab] = useState<'orders' | 'alerts'>('orders');
  const [alertDirection, setAlertDirection] = useState<'above' | 'below'>('above');
  const [alertPriceInput, setAlertPriceInput] = useState<string>('');
  const [notifPerm, setNotifPerm] = useState<string>(() =>
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'denied'
  );
  const [hoverCandle, setHoverCandle] = useState<{ candle: CandlePoint; x: number; y: number } | null>(null);
  const [nowTs, setNowTs] = useState<number>(Date.now());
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
    if (!activeFearVote) return;
    const t = setInterval(() => setNowTs(Date.now()), 500);
    return () => clearInterval(t);
  }, [activeFearVote]);

  const activeCoin = coins.find((c) => c.symbol === selectedSymbol) || coins[0];
  const userHolding = portfolio[activeCoin.symbol]?.amount || 0;
  const activeFlash = priceFlashes[activeCoin.symbol];

  const candles = useMemo(
    () => getChartCandles(activeCoin, chartInterval),
    [activeCoin, chartInterval]
  );

  const effectiveOrderBook = useMemo<OrderBookSnapshot>(() => {
    if (orderBook && orderBook.symbol === activeCoin.symbol && orderBook.bids.length > 0 && orderBook.asks.length > 0) {
      return orderBook;
    }
    const fallback = buildDeterministicOrderBook(activeCoin.symbol, activeCoin.price);
    const asks = fallback.asks.map((a) => ({
      price: a.price,
      size: a.amount,
      totalUSD: a.price * a.amount,
      depthPct: a.depthPct,
      hasRestingOrder: false,
    }));
    const bids = fallback.bids.map((b) => ({
      price: b.price,
      size: b.amount,
      totalUSD: b.price * b.amount,
      depthPct: b.depthPct,
      hasRestingOrder: false,
    }));
    const bestAsk = asks[asks.length - 1]?.price ?? activeCoin.price;
    const bestBid = bids[0]?.price ?? activeCoin.price;
    const spreadBps = activeCoin.price > 0 ? ((bestAsk - bestBid) / activeCoin.price) * 10000 : 0;
    const totalAsk = asks.reduce((s, a) => s + a.size, 0);
    const totalBid = bids.reduce((s, b) => s + b.size, 0);
    const imbalancePct = totalAsk + totalBid > 0 ? Math.round((totalBid / (totalAsk + totalBid)) * 100) : 50;
    return {
      symbol: activeCoin.symbol,
      asks,
      bids,
      spreadBps,
      imbalancePct,
      updatedAt: Date.now(),
    };
  }, [orderBook, activeCoin.symbol, activeCoin.price]);

  const asks = effectiveOrderBook.asks;
  const bids = effectiveOrderBook.bids;

  const coinSymbolSet = useMemo(() => new Set(coins.map((c) => c.symbol)), [coins]);

  const cryptoAlerts = useMemo(
    () => priceAlerts.filter((a) => coinSymbolSet.has(a.symbol)),
    [priceAlerts, coinSymbolSet]
  );

  const activeAlertsCount = useMemo(
    () => cryptoAlerts.filter((a) => a.status === 'active').length,
    [cryptoAlerts]
  );

  const totalVolume = useMemo(
    () => coins.reduce((acc, c) => acc + c.volume, 0),
    [coins]
  );

  const openOrders = useMemo(
    () => limitOrders.filter((o) => o.status === 'open' && coinSymbolSet.has(o.symbol)),
    [limitOrders, coinSymbolSet]
  );
  const recentOrders = useMemo(
    () => limitOrders.filter((o) => o.status !== 'open' && coinSymbolSet.has(o.symbol)).slice(0, 6),
    [limitOrders, coinSymbolSet]
  );

  const visibleTrades = useMemo(() => {
    const filtered =
      tapeScope === 'pair'
        ? recentTrades.filter((t) => t.symbol === activeCoin.symbol)
        : recentTrades;
    return filtered.slice(0, 12);
  }, [recentTrades, tapeScope, activeCoin.symbol]);

  const numAmount = parseFloat(amountInput) || 0;
  const effectivePrice =
    orderType === 'limit' && parseFloat(limitPriceInput) > 0
      ? parseFloat(limitPriceInput)
      : activeCoin.price;

  const estimatedOutput =
    tradeMode === 'buy'
      ? `${(numAmount / effectivePrice).toFixed(4)} ${activeCoin.symbol}`
      : `$${(numAmount * effectivePrice).toFixed(2)} USD`;

  const estFeeUSD =
    tradeMode === 'buy'
      ? numAmount * (tradingFeePct / 100)
      : numAmount * effectivePrice * (tradingFeePct / 100);

  const tfHigh = Math.max(...candles.map((c) => c.high));
  const tfLow = Math.min(...candles.map((c) => c.low));
  const ma5 =
    candles.length >= 5
      ? candles.slice(-5).reduce((sum, c) => sum + c.close, 0) / 5
      : activeCoin.price;

  const fmtPrice = (val: number) => val.toFixed(val < 1 ? 4 : 2);
  const fmtTime = (ts: number) =>
    new Date(ts).toLocaleTimeString([], { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' });

  useEffect(() => {
    if (chartType === 'depth') return;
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
    const padTop = 14;
    const padBottom = 24;
    const plotW = w - padRight;
    const plotH = h - padTop - padBottom;

    ctx.clearRect(0, 0, w, h);

    const rawMin = Math.min(...candles.map((c) => c.low));
    const rawMax = Math.max(...candles.map((c) => c.high));
    const margin = (rawMax - rawMin || rawMax * 0.02 || 1) * 0.1;
    const minVal = Math.max(0.0001, rawMin - margin);
    const maxVal = rawMax + margin;
    const range = maxVal - minVal || 1;

    const yFor = (val: number) => padTop + plotH - ((val - minVal) / range) * plotH;
    const xFor = (idx: number) =>
      candles.length === 1 ? plotW / 2 : 12 + (idx / (candles.length - 1)) * (plotW - 24);

    ctx.font = '10px "JetBrains Mono", monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const steps = 4;
    for (let i = 0; i <= steps; i++) {
      const val = minVal + (range / steps) * i;
      const y = yFor(val);
      ctx.strokeStyle = 'rgba(36, 44, 56, 0.75)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(plotW, y);
      ctx.stroke();

      ctx.fillStyle = '#7c8ba1';
      ctx.fillText(`$${fmtPrice(val)}`, plotW + 8, y);
    }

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
      const isUp = candles[candles.length - 1].close >= candles[0].open;
      const strokeColor = isUp ? '#10b981' : '#ef4444';

      const grad = ctx.createLinearGradient(0, padTop, 0, padTop + plotH);
      grad.addColorStop(0, isUp ? 'rgba(16, 185, 129, 0.22)' : 'rgba(239, 68, 68, 0.22)');
      grad.addColorStop(1, 'rgba(9, 11, 15, 0)');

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
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = 2;
      ctx.stroke();

      const lastX = xFor(candles.length - 1);
      const lastY = yFor(candles[candles.length - 1].close);
      ctx.beginPath();
      ctx.arc(lastX, lastY, 4, 0, Math.PI * 2);
      ctx.fillStyle = strokeColor;
      ctx.fill();
    } else {
      const barWidth = Math.max(4, Math.min(14, (plotW / candles.length) * 0.56));
      candles.forEach((c, idx) => {
        const cx = xFor(idx);
        const isUp = c.close >= c.open;
        const color = isUp ? '#10b981' : '#ef4444';
        const openY = yFor(c.open);
        const closeY = yFor(c.close);
        const highY = yFor(c.high);
        const lowY = yFor(c.low);

        ctx.strokeStyle = color;
        ctx.fillStyle = color;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(cx, highY);
        ctx.lineTo(cx, lowY);
        ctx.stroke();

        const topY = Math.min(openY, closeY);
        const bodyH = Math.max(2, Math.abs(closeY - openY));
        ctx.fillRect(cx - barWidth / 2, topY, barWidth, bodyH);
      });
    }

    // Live spot price horizontal line + tag
    const liveY = yFor(activeCoin.price);
    ctx.beginPath();
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
    ctx.setLineDash([2, 3]);
    ctx.lineWidth = 1;
    ctx.moveTo(0, liveY);
    ctx.lineTo(plotW, liveY);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = activeFlash === 'down' ? '#dc2626' : '#059669';
    ctx.fillRect(plotW + 2, liveY - 9, padRight - 4, 18);
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(`$${fmtPrice(activeCoin.price)}`, plotW + 6, liveY);

    if (showMA && candles.length >= 5) {
      ctx.beginPath();
      ctx.strokeStyle = 'rgba(245, 158, 11, 0.85)';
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

    openOrders
      .filter((o) => o.symbol === activeCoin.symbol)
      .forEach((order) => {
        if (order.limitPrice < minVal || order.limitPrice > maxVal) return;
        const ly = yFor(order.limitPrice);
        ctx.beginPath();
        ctx.strokeStyle = order.mode === 'buy' ? 'rgba(16,185,129,0.85)' : 'rgba(239,68,68,0.85)';
        ctx.setLineDash([3, 3]);
        ctx.lineWidth = 1;
        ctx.moveTo(0, ly);
        ctx.lineTo(plotW, ly);
        ctx.stroke();
        ctx.setLineDash([]);
      });
    // Active price alert horizontal lines
    cryptoAlerts
      .filter((a) => a.status === 'active' && a.symbol === activeCoin.symbol)
      .forEach((alert) => {
        if (alert.targetPrice < minVal || alert.targetPrice > maxVal) return;
        const ay = yFor(alert.targetPrice);
        ctx.beginPath();
        ctx.strokeStyle = 'rgba(245, 158, 11, 0.75)';
        ctx.setLineDash([5, 4]);
        ctx.lineWidth = 1;
        ctx.moveTo(0, ay);
        ctx.lineTo(plotW, ay);
        ctx.stroke();
        ctx.setLineDash([]);
      });
  }, [candles, chartType, showMA, openOrders, cryptoAlerts, activeCoin.symbol, activeCoin.price, activeFlash, resizeTick]);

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

  const handleTradeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = parseFloat(amountInput) || 0;
    const lPrice = parseFloat(limitPriceInput) || undefined;
    onExecuteTrade(tradeMode, orderType, activeCoin.symbol, amt, lPrice);
    setAmountInput('');
  };

  const setPercentAmount = (pct: number) => {
    if (tradeMode === 'buy') {
      setAmountInput((userUSD * pct).toFixed(2));
    } else {
      setAmountInput((userHolding * pct).toFixed(4));
    }
  };

  const fearCountdown = activeFearVote
    ? Math.max(0, Math.ceil((activeFearVote.endsAt - nowTs) / 1000))
    : 0;

  const statusDotColor =
    realtimeStatus === 'live'
      ? 'bg-emerald-500'
      : realtimeStatus === 'reconnecting' || realtimeStatus === 'connecting'
      ? 'bg-amber-400'
      : 'bg-red-500';

  const statusLabel =
    realtimeStatus === 'live'
      ? 'Live Feed'
      : realtimeStatus === 'reconnecting'
      ? 'Reconnecting'
      : realtimeStatus === 'connecting'
      ? 'Connecting'
      : 'Offline';

  return (
    <div className="space-y-5">
      {/* Compact Market Pair Ticker Strip with Real-Time WebSocket Telemetry */}
      <div className="bg-[#11151c] border border-[#242c38] rounded-xl px-5 py-4 flex flex-col gap-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-10 h-10 rounded-lg bg-red-600/15 border border-red-600/30 flex items-center justify-center text-red-400 font-semibold font-mono text-sm shrink-0">
              {activeCoin.symbol.slice(0, 2)}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-sm sm:text-base font-semibold text-white">
                <span className="truncate">{activeCoin.symbol} / USD</span>
                <span className="text-xs font-normal text-slate-400 hidden sm:inline">· {activeCoin.name}</span>
              </div>
              <div className="text-xs text-slate-400 truncate max-w-xl">{activeCoin.lore}</div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs font-mono tabular-nums">
            <div>
              <div className="text-[11px] font-sans text-slate-500">Price</div>
              <div
                className={`text-lg font-semibold transition-colors duration-300 ${
                  activeFlash === 'up'
                    ? 'text-emerald-400'
                    : activeFlash === 'down'
                    ? 'text-red-400'
                    : 'text-white'
                }`}
              >
                ${fmtPrice(activeCoin.price)}
              </div>
            </div>
            <div>
              <div className="text-[11px] font-sans text-slate-500">24h Change</div>
              <div className={`text-sm font-semibold ${activeCoin.change24h >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                {activeCoin.change24h >= 0 ? '+' : ''}
                {activeCoin.change24h.toFixed(2)}%
              </div>
            </div>
            <div>
              <div className="text-[11px] font-sans text-slate-500">{chartInterval.toUpperCase()} High / Low</div>
              <div className="text-sm text-slate-200">
                ${fmtPrice(tfHigh)} / ${fmtPrice(tfLow)}
              </div>
            </div>
            <div>
              <div className="text-[11px] font-sans text-slate-500">MA-5</div>
              <div className="text-sm text-amber-400">${fmtPrice(ma5)}</div>
            </div>
            <div>
              <div className="text-[11px] font-sans text-slate-500">24h Vol</div>
              <div className="text-sm text-slate-200">${activeCoin.volume.toLocaleString()}</div>
            </div>
          </div>
        </div>

        {/* Real Live WebSocket Connection Strip */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2.5 border-t border-[#242c38]/70 text-[11px] font-mono tabular-nums text-slate-400">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span className="inline-flex items-center gap-1.5 font-sans text-slate-200">
              <span className={`w-2 h-2 rounded-full ${statusDotColor}`} />
              {statusLabel}
            </span>
            <span className="text-slate-300 uppercase">
              {realtimeTransport}
              {realtimeSeq > 0 ? ` #${realtimeSeq}` : ''}
            </span>
            {latencyMs !== null && realtimeStatus === 'live' && (
              <span>{latencyMs} ms</span>
            )}
            {resyncCount > 0 && (
              <span className="text-amber-400" title="Automatic sequence gap recoveries">
                {resyncCount} resync{resyncCount === 1 ? '' : 's'}
              </span>
            )}
            <span
              className="inline-flex items-center gap-1 cursor-default"
              title={activeHandles.length > 0 ? `Connected: ${activeHandles.join(', ')}` : undefined}
            >
              <Users className="w-3 h-3 text-slate-500" />
              {activeTraders} {activeTraders === 1 ? 'trader' : 'traders'} connected
            </span>
            {queuedCount > 0 && (
              <span className="text-amber-400">
                {queuedCount} queued
              </span>
            )}
            {realtimeStatus === 'live' && onForceSync && (
              <button
                type="button"
                onClick={onForceSync}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#090b0f] hover:bg-[#1c2330] border border-[#242c38] text-slate-300 font-sans transition-colors"
                title="Request fresh full market snapshot"
              >
                <RefreshCw className="w-3 h-3" />
                <span>Sync</span>
              </button>
            )}
            {realtimeStatus !== 'live' && (
              <button
                type="button"
                onClick={onReconnect}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#090b0f] hover:bg-[#1c2330] border border-[#242c38] text-slate-200 font-sans transition-colors"
              >
                <RefreshCw className="w-3 h-3" />
                <span>Reconnect</span>
              </button>
            )}
          </div>
          {ethSpotUSD !== null && (
            <div>
              ETH-USD Spot Ref: <span className="text-slate-200 font-medium">${ethSpotUSD.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
            </div>
          )}
        </div>
      </div>

      {/* Active Fear Vote Countdown Bar */}
      {activeFearVote && (
        <div className="bg-[#11151c] border border-amber-500/30 rounded-xl px-5 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 text-amber-300 font-medium">
            <Timer className="w-4 h-4 shrink-0" />
            <span>
              Active Prediction: <strong className="text-white">{activeFearVote.prediction}</strong> ·{' '}
              <span className="font-mono tabular-nums">{activeFearVote.amount.toFixed(2)} IT</span> locked at{' '}
              <span className="font-mono tabular-nums">${fmtPrice(activeFearVote.startPrice)}</span>
            </span>
          </div>
          <div className="font-mono tabular-nums text-white font-semibold">
            Resolves in {fearCountdown}s
          </div>
        </div>
      )}

      {/* Main Trading Workspace: Chart (8) + Order Form (4) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Price Chart Panel */}
        <div className="lg:col-span-8 bg-[#11151c] border border-[#242c38] rounded-xl p-5 flex flex-col justify-between gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            {chartType === 'depth' ? (
              <div className="text-xs font-mono tabular-nums text-slate-300">
                Order Book Depth · Spread{' '}
                <span className="text-white font-semibold">{effectiveOrderBook.spreadBps.toFixed(1)} bps</span>
                {' · '}Bids{' '}
                <span className="text-emerald-400 font-semibold">{effectiveOrderBook.imbalancePct}%</span>
              </div>
            ) : (
              <div className="flex items-center gap-1 p-1 bg-[#090b0f] border border-[#242c38] rounded-lg font-mono text-xs">
                {(['1m', '15m', '1h', '1d'] as Timeframe[]).map((iv) => (
                  <button
                    key={iv}
                    type="button"
                    onClick={() => setChartInterval(iv)}
                    className={`px-2.5 py-1 rounded-md transition-colors uppercase ${
                      chartInterval === iv
                        ? 'bg-[#1c2330] text-white font-semibold'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {iv}
                  </button>
                ))}
              </div>
            )}

            <div className="flex items-center gap-2 text-xs">
              {chartType !== 'depth' && (
                <button
                  type="button"
                  onClick={() => setShowMA((v) => !v)}
                  className={`px-2.5 py-1.5 rounded-lg border transition-colors font-mono ${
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
                  className={`px-2.5 py-1 rounded-md flex items-center gap-1 transition-colors ${
                    chartType === 'candlestick'
                      ? 'bg-[#1c2330] text-white font-medium'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <CandlestickChart className="w-3.5 h-3.5" />
                  <span>Candles</span>
                </button>
                <button
                  type="button"
                  onClick={() => setChartType('line')}
                  className={`px-2.5 py-1 rounded-md flex items-center gap-1 transition-colors ${
                    chartType === 'line'
                      ? 'bg-[#1c2330] text-white font-medium'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <LineChart className="w-3.5 h-3.5" />
                  <span>Line</span>
                </button>
                <button
                  type="button"
                  onClick={() => setChartType('depth')}
                  className={`px-2.5 py-1 rounded-md flex items-center gap-1 transition-colors ${
                    chartType === 'depth'
                      ? 'bg-[#1c2330] text-white font-medium'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>Depth</span>
                </button>
              </div>
            </div>
          </div>

          <div className="relative w-full h-[330px] bg-[#090b0f] rounded-lg border border-[#242c38]/70 overflow-hidden">
            {chartType === 'depth' ? (
              <DepthChartCanvas
                orderBook={effectiveOrderBook}
                midPrice={activeCoin.price}
                symbol={activeCoin.symbol}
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
                    <div>O: ${fmtPrice(hoverCandle.candle.open)} · C: ${fmtPrice(hoverCandle.candle.close)}</div>
                    <div>H: ${fmtPrice(hoverCandle.candle.high)} · L: ${fmtPrice(hoverCandle.candle.low)}</div>
                  </div>
                )}
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-3 border-t border-[#242c38] text-xs text-slate-400 font-mono tabular-nums">
            <span>Market Cap: <strong className="text-slate-200">${activeCoin.mcap.toLocaleString()}</strong></span>
            <span>Holders: <strong className="text-slate-200">{activeCoin.holders.toLocaleString()}</strong></span>
            <span>Protocol Fee: <strong className="text-slate-200">{tradingFeePct}%</strong></span>
            <span>Open Limit Orders: <strong className="text-white">{openOrders.length}</strong></span>
          </div>
        </div>

        {/* Order Entry Panel */}
        <div className="lg:col-span-4 bg-[#11151c] border border-[#242c38] rounded-xl p-5 flex flex-col justify-between gap-4">
          <form onSubmit={handleTradeSubmit} className="space-y-4">
            <div className="flex items-center justify-between border-b border-[#242c38] pb-3">
              <div className="flex items-center gap-4 text-xs font-medium">
                <button
                  type="button"
                  onClick={() => setOrderType('market')}
                  className={`flex items-center gap-1.5 pb-1 transition-colors border-b-2 ${
                    orderType === 'market'
                      ? 'text-white border-red-500'
                      : 'text-slate-400 border-transparent hover:text-slate-200'
                  }`}
                >
                  <Zap className="w-3.5 h-3.5" />
                  <span>Market</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOrderType('limit');
                    if (!limitPriceInput) setLimitPriceInput(fmtPrice(activeCoin.price));
                  }}
                  className={`flex items-center gap-1.5 pb-1 transition-colors border-b-2 ${
                    orderType === 'limit'
                      ? 'text-white border-red-500'
                      : 'text-slate-400 border-transparent hover:text-slate-200'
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
                  tradeMode === 'buy'
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Buy {activeCoin.symbol}
              </button>
              <button
                type="button"
                onClick={() => setTradeMode('sell')}
                className={`py-2 rounded-md text-xs font-semibold transition-colors ${
                  tradeMode === 'sell'
                    ? 'bg-red-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Sell {activeCoin.symbol}
              </button>
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1.5">Asset</label>
              <select
                value={selectedSymbol}
                onChange={(e) => {
                  onSelectCoin(e.target.value);
                  setLimitPriceInput('');
                }}
                className="w-full bg-[#090b0f] border border-[#242c38] rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-red-500 font-medium"
              >
                {coins.map((c) => (
                  <option key={c.symbol} value={c.symbol}>
                    {c.symbol} — {c.name} (${fmtPrice(c.price)})
                  </option>
                ))}
              </select>
            </div>

            {orderType === 'limit' && (
              <div>
                <div className="flex justify-between text-xs text-slate-400 mb-1.5">
                  <label>Target Price (USD)</label>
                  <button
                    type="button"
                    onClick={() =>
                      setLimitPriceInput(
                        fmtPrice(activeCoin.price * (tradeMode === 'buy' ? 0.97 : 1.03))
                      )
                    }
                    className="font-mono text-red-400 hover:underline"
                  >
                    {tradeMode === 'buy' ? '-3% below' : '+3% above'}
                  </button>
                </div>
                <input
                  type="number"
                  step="any"
                  value={limitPriceInput}
                  onChange={(e) => setLimitPriceInput(e.target.value)}
                  placeholder={fmtPrice(activeCoin.price)}
                  className="w-full bg-[#090b0f] border border-[#242c38] rounded-lg px-3 py-2 text-xs font-mono tabular-nums text-white focus:outline-none focus:border-red-500"
                />
              </div>
            )}

            <div>
              <div className="flex justify-between text-xs text-slate-400 mb-1.5">
                <label>{tradeMode === 'buy' ? 'Spend Amount (USD)' : `Sell Amount (${activeCoin.symbol})`}</label>
                <span className="font-mono tabular-nums text-slate-300">
                  Avail:{' '}
                  {tradeMode === 'buy'
                    ? `$${userUSD.toFixed(2)}`
                    : `${userHolding.toFixed(2)} ${activeCoin.symbol}`}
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
                    onClick={() => setPercentAmount(pct)}
                    className="py-1 rounded bg-[#090b0f] hover:bg-[#1c2330] border border-[#242c38] text-[11px] font-mono text-slate-300 transition-colors"
                  >
                    {pct === 1 ? 'MAX' : `${pct * 100}%`}
                  </button>
                ))}
              </div>
            </div>

            <div className="bg-[#090b0f] rounded-lg p-3 border border-[#242c38]/80 space-y-1.5 text-xs font-mono tabular-nums">
              <div className="flex justify-between text-slate-400">
                <span>Est. Output</span>
                <span className="text-white font-medium">{estimatedOutput}</span>
              </div>
              <div className="flex justify-between text-slate-400">
                <span>Protocol Royalty ({tradingFeePct}%)</span>
                <span className="text-slate-300">${estFeeUSD.toFixed(2)}</span>
              </div>
              {orderType === 'limit' && (
                <div className="text-[11px] text-amber-400/90 pt-1 border-t border-[#242c38] font-sans">
                  Funds are reserved until price reaches target or order is cancelled.
                </div>
              )}
            </div>

            <button
              type="submit"
              className={`w-full py-2.5 rounded-lg font-semibold transition-colors flex items-center justify-center gap-2 text-xs ${
                tradeMode === 'buy'
                  ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                  : 'bg-red-600 hover:bg-red-700 text-white'
              }`}
            >
              <ArrowRightLeft className="w-3.5 h-3.5" />
              <span>
                {orderType === 'limit' ? 'Place Limit ' : ''}
                {tradeMode === 'buy' ? `Buy ${activeCoin.symbol}` : `Sell ${activeCoin.symbol}`}
              </span>
            </button>
          </form>
        </div>
      </div>

      {/* Middle Row: Order Book (3) + Live Trade Tape (4) + Sentiment Gauge (5) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Live Order Book */}
        <div className="lg:col-span-3 bg-[#11151c] border border-[#242c38] rounded-xl p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-sm font-semibold text-white">Order Book</h3>
              <span className="text-[11px] font-mono tabular-nums text-slate-400">
                {effectiveOrderBook.spreadBps.toFixed(1)} bps
              </span>
            </div>

            {/* Bid / Ask Depth Imbalance Bar */}
            <div className="mb-3">
              <div className="flex justify-between text-[10px] font-mono tabular-nums mb-1">
                <span className="text-emerald-400">Bids {effectiveOrderBook.imbalancePct}%</span>
                <span className="text-red-400">Asks {100 - effectiveOrderBook.imbalancePct}%</span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-red-600/40 overflow-hidden">
                <div
                  className="h-full bg-emerald-500 transition-all duration-300"
                  style={{ width: `${effectiveOrderBook.imbalancePct}%` }}
                />
              </div>
            </div>

            <div className="space-y-1 text-xs font-mono tabular-nums">
              <div className="flex justify-between text-[11px] text-slate-500 font-sans pb-1.5 border-b border-[#242c38]">
                <span>Price</span>
                <span>Size</span>
              </div>

              <div className="space-y-0.5 pt-1">
                {asks.slice(-6).map((ask, i) => (
                  <button
                    key={`a-${i}`}
                    type="button"
                    title={ask.hasRestingOrder ? 'Includes resting limit order' : 'Click to populate limit price'}
                    onClick={() => {
                      setOrderType('limit');
                      setLimitPriceInput(fmtPrice(ask.price));
                    }}
                    className="w-full flex justify-between items-center px-1.5 py-1 rounded relative overflow-hidden hover:bg-[#1c2330] transition-colors"
                  >
                    <span
                      className="absolute inset-y-0 right-0 bg-red-600/12 pointer-events-none"
                      style={{ width: `${ask.depthPct}%` }}
                    />
                    <span className="text-red-400 relative z-10 inline-flex items-center gap-1.5">
                      {ask.hasRestingOrder && <span className="w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0" />}
                      ${fmtPrice(ask.price)}
                    </span>
                    <span className="text-slate-300 relative z-10">{ask.size.toFixed(0)}</span>
                  </button>
                ))}
              </div>

              <div
                className={`py-2 my-1 border-y border-[#242c38] text-center font-semibold transition-colors ${
                  activeFlash === 'up'
                    ? 'text-emerald-400'
                    : activeFlash === 'down'
                    ? 'text-red-400'
                    : 'text-white'
                }`}
              >
                ${fmtPrice(activeCoin.price)}
              </div>

              <div className="space-y-0.5">
                {bids.slice(0, 6).map((bid, i) => (
                  <button
                    key={`b-${i}`}
                    type="button"
                    title={bid.hasRestingOrder ? 'Includes resting limit order' : 'Click to populate limit price'}
                    onClick={() => {
                      setOrderType('limit');
                      setLimitPriceInput(fmtPrice(bid.price));
                    }}
                    className="w-full flex justify-between items-center px-1.5 py-1 rounded relative overflow-hidden hover:bg-[#1c2330] transition-colors"
                  >
                    <span
                      className="absolute inset-y-0 right-0 bg-emerald-600/12 pointer-events-none"
                      style={{ width: `${bid.depthPct}%` }}
                    />
                    <span className="text-emerald-400 relative z-10 inline-flex items-center gap-1.5">
                      {bid.hasRestingOrder && <span className="w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0" />}
                      ${fmtPrice(bid.price)}
                    </span>
                    <span className="text-slate-300 relative z-10">{bid.size.toFixed(0)}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Live Trade Tape (real-time WebSocket stream) */}
        <div className="lg:col-span-5 bg-[#11151c] border border-[#242c38] rounded-xl p-5 flex flex-col">
          <div className="flex items-center justify-between mb-3 gap-2">
            <h3 className="text-sm font-semibold text-white">Live Trade Tape</h3>
            <div className="flex items-center gap-1 p-0.5 bg-[#090b0f] border border-[#242c38] rounded-md text-[11px]">
              <button
                type="button"
                onClick={() => setTapeScope('pair')}
                className={`px-2 py-0.5 rounded transition-colors ${
                  tapeScope === 'pair' ? 'bg-[#1c2330] text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                {activeCoin.symbol}
              </button>
              <button
                type="button"
                onClick={() => setTapeScope('all')}
                className={`px-2 py-0.5 rounded transition-colors ${
                  tapeScope === 'all' ? 'bg-[#1c2330] text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                All Pairs
              </button>
            </div>
          </div>

          {/* Rolling 2-min Order-Flow Delta Strip */}
          {orderFlow && (
            <div className="mb-3 bg-[#090b0f] border border-[#242c38]/80 rounded-lg px-3 py-2 text-[11px] font-mono tabular-nums">
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <span className="text-slate-400 font-sans">2m Order-Flow ({orderFlow.tradeCount} trades)</span>
                <span className={orderFlow.netDeltaUSD >= 0 ? 'text-emerald-400 font-semibold' : 'text-red-400 font-semibold'}>
                  Δ {orderFlow.netDeltaUSD >= 0 ? '+' : '-'}${Math.abs(orderFlow.netDeltaUSD).toLocaleString('en-US', { maximumFractionDigits: 0 })}
                </span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-red-600/45 overflow-hidden">
                <div
                  className="h-full bg-emerald-500 transition-all duration-300"
                  style={{ width: `${orderFlow.buyPct}%` }}
                />
              </div>
              <div className="flex justify-between mt-1 text-[10px]">
                <span className="text-emerald-400">Buy {orderFlow.buyPct}% (${orderFlow.buyVolUSD.toLocaleString('en-US', { maximumFractionDigits: 0 })})</span>
                <span className="text-red-400">Sell {100 - orderFlow.buyPct}% (${orderFlow.sellVolUSD.toLocaleString('en-US', { maximumFractionDigits: 0 })})</span>
              </div>
            </div>
          )}

          <div className="overflow-x-auto flex-1">
            {visibleTrades.length === 0 ? (
              <div className="text-xs text-slate-500 py-10 text-center">
                Waiting for live trades on {activeCoin.symbol}...
              </div>
            ) : (
              <table className="w-full text-left text-xs font-mono tabular-nums">
                <thead>
                  <tr className="border-b border-[#242c38] text-[11px] text-slate-500 font-sans">
                    <th className="pb-1.5 font-medium">Time</th>
                    {tapeScope === 'all' && <th className="pb-1.5 font-medium">Pair</th>}
                    <th className="pb-1.5 font-medium text-right">Price</th>
                    <th className="pb-1.5 font-medium text-right">Size</th>
                    <th className="pb-1.5 font-medium text-right">Origin</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#242c38]/40">
                  {visibleTrades.map((t) => (
                    <tr key={t.id} className="hover:bg-[#161b24]">
                      <td className="py-1.5 text-slate-400">{fmtTime(t.timestamp)}</td>
                      {tapeScope === 'all' && <td className="py-1.5 text-slate-200">{t.symbol}</td>}
                      <td className={`py-1.5 text-right font-medium ${t.side === 'buy' ? 'text-emerald-400' : 'text-red-400'}`}>
                        ${fmtPrice(t.price)}
                      </td>
                      <td className="py-1.5 text-right text-slate-200">{t.size.toFixed(2)}</td>
                      <td className="py-1.5 text-right font-sans text-[11px] text-slate-400 max-w-[90px] truncate">
                        {t.source === 'trader' ? (t.handle || 'Trader') : 'Pool'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>

        {/* Single D3 Sentiment Index Gauge with Live Crowd Pool */}
        <div className="lg:col-span-4">
          <FearGreedGauge
            coins={coins}
            totalVolume={totalVolume}
            crowdVotes={crowdVotes}
            onOpenFearVoteModal={onOpenFearVoteModal}
          />
        </div>
      </div>

      {/* Bottom Row: Open Limit Orders (7) + Markets Directory (5) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 bg-[#11151c] border border-[#242c38] rounded-xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-1 p-1 bg-[#090b0f] border border-[#242c38] rounded-lg text-xs">
              <button
                type="button"
                onClick={() => setBottomTab('orders')}
                className={`px-3 py-1 rounded-md transition-colors ${
                  bottomTab === 'orders'
                    ? 'bg-[#1c2330] text-white font-medium'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Limit Orders ({openOrders.length})
              </button>
              <button
                type="button"
                onClick={() => setBottomTab('alerts')}
                className={`px-3 py-1 rounded-md inline-flex items-center gap-1.5 transition-colors ${
                  bottomTab === 'alerts'
                    ? 'bg-[#1c2330] text-white font-medium'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Bell className="w-3 h-3" />
                <span>Price Alerts ({activeAlertsCount})</span>
              </button>
            </div>
            {bottomTab === 'orders' && recentOrders.length > 0 && (
              <span className="text-xs text-slate-500">Showing {recentOrders.length} recent</span>
            )}
            {bottomTab === 'alerts' && notifPerm === 'default' && (
              <button
                type="button"
                onClick={() => {
                  if ('Notification' in window) {
                    void Notification.requestPermission().then((perm) => setNotifPerm(perm));
                  }
                }}
                className="text-[11px] text-amber-400 hover:text-amber-300 font-medium"
              >
                Enable Desktop Notifications
              </button>
            )}
          </div>

          {bottomTab === 'orders' ? (
            openOrders.length === 0 && recentOrders.length === 0 ? (
              <div className="text-xs text-slate-500 py-6 text-center border border-dashed border-[#242c38] rounded-lg">
                No limit orders yet. Switch the order form to Limit to queue automatic target fills.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs font-mono tabular-nums">
                  <thead>
                    <tr className="border-b border-[#242c38] text-slate-500 font-sans">
                      <th className="pb-2 font-medium">Pair</th>
                      <th className="pb-2 font-medium">Side</th>
                      <th className="pb-2 font-medium">Amount</th>
                      <th className="pb-2 font-medium">Target</th>
                      <th className="pb-2 font-medium">Status</th>
                      <th className="pb-2 font-medium text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#242c38]/60">
                    {[...openOrders, ...recentOrders].map((order) => (
                      <tr key={order.id} className="hover:bg-[#161b24]">
                        <td className="py-2 text-white font-semibold">{order.symbol}/USD</td>
                        <td className={`py-2 uppercase ${order.mode === 'buy' ? 'text-emerald-400' : 'text-red-400'}`}>
                          {order.mode}
                        </td>
                        <td className="py-2 text-slate-200">
                          {order.mode === 'buy'
                            ? `$${order.amount.toFixed(2)}`
                            : `${order.amount.toFixed(2)} ${order.symbol}`}
                        </td>
                        <td className="py-2 text-white">${fmtPrice(order.limitPrice)}</td>
                        <td className="py-2 font-sans">
                          <span
                            className={
                              order.status === 'open'
                                ? 'text-amber-400'
                                : order.status === 'filled'
                                ? 'text-emerald-400'
                                : 'text-slate-500'
                            }
                          >
                            {order.status.charAt(0).toUpperCase() + order.status.slice(1)}
                          </span>
                        </td>
                        <td className="py-2 text-right font-sans">
                          {order.status === 'open' ? (
                            <button
                              type="button"
                              onClick={() => onCancelLimitOrder(order.id)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#090b0f] hover:bg-red-950/50 border border-[#242c38] text-slate-300 hover:text-red-400 transition-colors"
                            >
                              <X className="w-3 h-3" />
                              <span>Cancel</span>
                            </button>
                          ) : (
                            <span className="text-slate-500 text-[11px]">
                              {order.filledPrice ? `@ $${fmtPrice(order.filledPrice)}` : '—'}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          ) : (
            <div className="space-y-3">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const target = parseFloat(alertPriceInput);
                  if (!Number.isFinite(target) || target <= 0) return;
                  onAddPriceAlert(activeCoin.symbol, alertDirection, target);
                  setAlertPriceInput('');
                }}
                className="flex flex-wrap items-center gap-2"
              >
                <span className="text-xs font-semibold text-white font-mono px-2">{activeCoin.symbol}</span>
                <select
                  value={alertDirection}
                  onChange={(e) => setAlertDirection(e.target.value === 'below' ? 'below' : 'above')}
                  className="bg-[#090b0f] border border-[#242c38] rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-red-500"
                >
                  <option value="above">Crosses Above</option>
                  <option value="below">Crosses Below</option>
                </select>
                <input
                  type="number"
                  step="any"
                  value={alertPriceInput}
                  onChange={(e) => setAlertPriceInput(e.target.value)}
                  placeholder={fmtPrice(activeCoin.price * (alertDirection === 'above' ? 1.03 : 0.97))}
                  className="flex-1 min-w-[120px] bg-[#090b0f] border border-[#242c38] rounded-lg px-3 py-1.5 text-xs font-mono tabular-nums text-white focus:outline-none focus:border-red-500"
                />
                <button
                  type="submit"
                  className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold transition-colors"
                >
                  Set Alert
                </button>
              </form>

              {cryptoAlerts.length === 0 ? (
                <div className="text-xs text-slate-500 py-5 text-center border border-dashed border-[#242c38] rounded-lg">
                  No crypto price alerts set. Alerts trigger on every live tick with sound and toast notifications.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs font-mono tabular-nums">
                    <thead>
                      <tr className="border-b border-[#242c38] text-slate-500 font-sans">
                        <th className="pb-1.5 font-medium">Pair</th>
                        <th className="pb-1.5 font-medium">Condition</th>
                        <th className="pb-1.5 font-medium">Target</th>
                        <th className="pb-1.5 font-medium">Status</th>
                        <th className="pb-1.5 font-medium text-right">Remove</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#242c38]/60">
                      {cryptoAlerts.map((alert) => (
                        <tr key={alert.id} className="hover:bg-[#161b24]">
                          <td className="py-2 text-white font-semibold">{alert.symbol}/USD</td>
                          <td className={`py-2 font-sans ${alert.direction === 'above' ? 'text-emerald-400' : 'text-red-400'}`}>
                            {alert.direction === 'above' ? 'Above' : 'Below'}
                          </td>
                          <td className="py-2 text-white">${fmtPrice(alert.targetPrice)}</td>
                          <td className="py-2 font-sans">
                            <span className={alert.status === 'active' ? 'text-amber-400' : 'text-slate-400'}>
                              {alert.status === 'active' ? 'Active' : 'Triggered'}
                            </span>
                          </td>
                          <td className="py-2 text-right">
                            <button
                              type="button"
                              onClick={() => onDeletePriceAlert(alert.id)}
                              className="inline-flex items-center p-1 rounded hover:bg-red-950/50 text-slate-400 hover:text-red-400 transition-colors"
                              aria-label="Delete alert"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 bg-[#11151c] border border-[#242c38] rounded-xl p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-white">Markets</h3>
            <button
              type="button"
              onClick={onSwitchToForge}
              className="text-xs text-red-400 hover:text-red-300 inline-flex items-center gap-1 font-medium"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Deploy Token</span>
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs font-mono tabular-nums">
              <thead>
                <tr className="border-b border-[#242c38] text-slate-500 font-sans">
                  <th className="pb-2 font-medium">Token</th>
                  <th className="pb-2 font-medium text-right">Price</th>
                  <th className="pb-2 font-medium text-right">24h</th>
                  <th className="pb-2 font-medium text-right">MCap</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#242c38]/50">
                {coins.map((coin) => {
                  const isSelected = coin.symbol === selectedSymbol;
                  const flash = priceFlashes[coin.symbol];
                  return (
                    <tr
                      key={coin.symbol}
                      onClick={() => onSelectCoin(coin.symbol)}
                      className={`cursor-pointer transition-colors ${
                        isSelected ? 'bg-[#1c2330]/80' : 'hover:bg-[#161b24]'
                      }`}
                    >
                      <td className="py-2">
                        <div className="font-semibold text-white font-sans">{coin.symbol}</div>
                        <div className="text-[11px] text-slate-500 font-sans truncate max-w-[130px]">
                          {coin.name}
                        </div>
                      </td>
                      <td
                        className={`py-2 text-right transition-colors ${
                          flash === 'up'
                            ? 'text-emerald-400'
                            : flash === 'down'
                            ? 'text-red-400'
                            : 'text-slate-100'
                        }`}
                      >
                        ${fmtPrice(coin.price)}
                      </td>
                      <td
                        className={`py-2 text-right ${
                          coin.change24h >= 0 ? 'text-emerald-400' : 'text-red-400'
                        }`}
                      >
                        {coin.change24h >= 0 ? '+' : ''}
                        {coin.change24h.toFixed(2)}%
                      </td>
                      <td className="py-2 text-right text-slate-400">
                        ${(coin.mcap / 1_000_000).toFixed(1)}M
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
