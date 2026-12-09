import React, { useState, useEffect, useRef } from 'react';
import { Coin, PortfolioHolding } from '../types';
import { FearGreedGauge } from './FearGreedGauge';
import { 
  Zap, 
  Clock, 
  ArrowRightLeft, 
  BookOpen, 
  Plus, 
  LineChart, 
  CandlestickChart, 
  Flame,
  Activity,
  CheckCircle2
} from 'lucide-react';

interface TerminalTabProps {
  coins: Coin[];
  selectedSymbol: string;
  onSelectCoin: (symbol: string) => void;
  userUSD: number;
  portfolio: Record<string, PortfolioHolding>;
  onExecuteTrade: (
    mode: 'buy' | 'sell', 
    orderType: 'market' | 'limit', 
    coinSymbol: string, 
    amount: number, 
    limitPrice?: number
  ) => void;
  onOpenFearVoteModal: () => void;
  onSwitchToForge: () => void;
  onSwitchToOnramp: () => void;
}

export const TerminalTab: React.FC<TerminalTabProps> = ({
  coins,
  selectedSymbol,
  onSelectCoin,
  userUSD,
  portfolio,
  onExecuteTrade,
  onOpenFearVoteModal,
  onSwitchToForge,
  onSwitchToOnramp,
}) => {
  const [tradeMode, setTradeMode] = useState<'buy' | 'sell'>('buy');
  const [orderType, setOrderType] = useState<'market' | 'limit'>('market');
  const [amountInput, setAmountInput] = useState<string>('');
  const [limitPriceInput, setLimitPriceInput] = useState<string>('');
  const [chartType, setChartType] = useState<'line' | 'candlestick'>('line');
  const [chartInterval, setChartInterval] = useState<'1m' | '15m' | '1h' | '1d'>('1m');

  const canvasRef = useRef<HTMLCanvasElement>(null);

  const activeCoin = coins.find((c) => c.symbol === selectedSymbol) || coins[0];
  const userHolding = portfolio[activeCoin.symbol]?.amount || 0;

  // Calculate swap output
  const numAmount = parseFloat(amountInput) || 0;
  const estimatedOutput = tradeMode === 'buy'
    ? (numAmount / activeCoin.price).toFixed(4) + ` ${activeCoin.symbol}`
    : `$${(numAmount * activeCoin.price).toFixed(2)} USD`;

  // Draw chart on canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Handle canvas resolution
    const rect = canvas.getBoundingClientRect();
    canvas.width = rect.width * window.devicePixelRatio;
    canvas.height = rect.height * window.devicePixelRatio;
    ctx.scale(window.devicePixelRatio, window.devicePixelRatio);

    const w = rect.width;
    const h = rect.height;

    ctx.clearRect(0, 0, w, h);

    const data = activeCoin.history;
    if (!data || data.length < 2) return;

    const minVal = Math.min(...data) * 0.995;
    const maxVal = Math.max(...data) * 1.005;
    const range = maxVal - minVal || 1;

    // Draw horizontal grid lines
    ctx.strokeStyle = 'rgba(48, 54, 61, 0.4)';
    ctx.lineWidth = 1;
    for (let i = 1; i <= 4; i++) {
      const y = (h / 5) * i;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    if (chartType === 'line') {
      // Draw smooth line
      const points = data.map((val, idx) => ({
        x: (idx / (data.length - 1)) * w,
        y: h - ((val - minVal) / range) * h,
      }));

      // Gradient background
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, activeCoin.change24h >= 0 ? 'rgba(16, 185, 129, 0.25)' : 'rgba(220, 38, 38, 0.25)');
      grad.addColorStop(1, 'rgba(11, 14, 20, 0)');

      ctx.beginPath();
      ctx.moveTo(points[0].x, h);
      points.forEach((p) => ctx.lineTo(p.x, p.y));
      ctx.lineTo(points[points.length - 1].x, h);
      ctx.fillStyle = grad;
      ctx.fill();

      // Line stroke
      ctx.beginPath();
      points.forEach((p, i) => {
        if (i === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      });
      ctx.strokeStyle = activeCoin.change24h >= 0 ? '#10b981' : '#dc2626';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      // Draw active point
      const last = points[points.length - 1];
      ctx.beginPath();
      ctx.arc(last.x, last.y, 5, 0, Math.PI * 2);
      ctx.fillStyle = activeCoin.change24h >= 0 ? '#10b981' : '#dc2626';
      ctx.fill();
    } else {
      // Candlestick rendering simulation
      const barWidth = (w / data.length) * 0.6;
      data.forEach((val, idx) => {
        const cx = (idx / (data.length - 1)) * w;
        const prevVal = idx > 0 ? data[idx - 1] : val;
        const isUp = val >= prevVal;

        const openY = h - ((prevVal - minVal) / range) * h;
        const closeY = h - ((val - minVal) / range) * h;
        const highY = Math.min(openY, closeY) - 6;
        const lowY = Math.max(openY, closeY) + 6;

        ctx.strokeStyle = isUp ? '#10b981' : '#dc2626';
        ctx.fillStyle = isUp ? '#10b981' : '#dc2626';

        // Wick
        ctx.beginPath();
        ctx.moveTo(cx, highY);
        ctx.lineTo(cx, lowY);
        ctx.lineWidth = 1;
        ctx.stroke();

        // Body
        const topY = Math.min(openY, closeY);
        const bodyHeight = Math.max(2, Math.abs(closeY - openY));
        ctx.fillRect(cx - barWidth / 2, topY, barWidth, bodyHeight);
      });
    }
  }, [activeCoin, chartType, chartInterval]);

  const handleTradeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = parseFloat(amountInput) || 0;
    const lPrice = parseFloat(limitPriceInput) || undefined;
    onExecuteTrade(tradeMode, orderType, activeCoin.symbol, amt, lPrice);
    setAmountInput('');
  };

  const setMaxAmount = () => {
    if (tradeMode === 'buy') {
      setAmountInput(userUSD.toFixed(2));
    } else {
      setAmountInput(userHolding.toFixed(4));
    }
  };

  // Generate synthetic order book entries
  const asks = [3, 2, 1].map((i) => {
    const p = (activeCoin.price * (1 + i * 0.0012)).toFixed(activeCoin.price < 1 ? 4 : 2);
    const amt = (Math.random() * 2500 + 100).toFixed(2);
    return { price: p, amount: amt, total: (parseFloat(p) * parseFloat(amt)).toFixed(2) };
  });

  const bids = [1, 2, 3].map((i) => {
    const p = (activeCoin.price * (1 - i * 0.0012)).toFixed(activeCoin.price < 1 ? 4 : 2);
    const amt = (Math.random() * 2500 + 100).toFixed(2);
    return { price: p, amount: amt, total: (parseFloat(p) * parseFloat(amt)).toFixed(2) };
  });

  const fearScore = Math.min(99, Math.max(10, Math.round(50 + activeCoin.change24h * 2.5)));
  const rsiVal = (45 + activeCoin.change24h * 1.8).toFixed(1);

  return (
    <div className="space-y-6">
      
      {/* Hero Header Banner */}
      <div className="bg-gradient-to-r from-[#151b22] via-[#211618] to-[#151b22] rounded-2xl p-6 border border-red-900/40 relative overflow-hidden shadow-2xl">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 relative z-10">
          <div className="flex items-center space-x-4">
            <div className="w-16 h-16 rounded-2xl bg-red-600/20 border-2 border-red-600 flex items-center justify-center text-red-500 shadow-xl animate-float font-creepster text-3xl">
              {activeCoin.symbol.slice(0, 2)}
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <h2 className="text-2xl font-bold text-white tracking-wide flex items-center gap-2">
                  {activeCoin.name} <span className="text-sm font-normal text-slate-400">(${activeCoin.symbol})</span>
                </h2>
                <span className="bg-red-500/20 text-red-400 text-[10px] px-2 py-0.5 rounded-full border border-red-500/30 uppercase tracking-wider font-semibold">
                  {activeCoin.isUserDeployed ? 'User Token' : 'Autonomous Token'}
                </span>
              </div>
              <p className="text-slate-400 text-xs sm:text-sm mt-1">{activeCoin.lore}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 bg-[#0b0e14]/80 px-6 py-3.5 rounded-xl border border-[#30363d]">
            <div>
              <div className="text-[10px] text-slate-400 uppercase tracking-wider font-semibold">Live Price</div>
              <div className="text-2xl font-mono font-bold text-emerald-400">
                ${activeCoin.price.toFixed(activeCoin.price < 1 ? 4 : 2)}
              </div>
            </div>
            <div className="h-9 w-px bg-[#30363d] hidden sm:block"></div>
            <div>
              <div className="text-[10px] text-slate-400 uppercase tracking-wider font-semibold">24h Change</div>
              <div className={`text-lg font-mono font-bold ${activeCoin.change24h >= 0 ? 'text-emerald-400' : 'text-red-500'}`}>
                {activeCoin.change24h >= 0 ? '+' : ''}{activeCoin.change24h}%
              </div>
            </div>
            <div className="h-9 w-px bg-[#30363d] hidden sm:block"></div>
            <div>
              <div className="text-[10px] text-slate-400 uppercase tracking-wider font-semibold">Derry Fear Index</div>
              <div className="text-lg font-mono font-bold text-amber-400">
                {fearScore}/100 ({fearScore > 65 ? 'Extreme Volatility' : 'Balanced'})
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Real-Time D3 Fear & Greed Visualization */}
      <FearGreedGauge coins={coins} onOpenFearVoteModal={onOpenFearVoteModal} />

      {/* Indicator Bar & Order Mode Status */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#151b22] rounded-xl p-4 border border-[#30363d] flex items-center justify-between">
          <div>
            <div className="text-xs text-slate-400">Active Order Mode</div>
            <div className="text-sm font-bold text-emerald-400 mt-0.5 capitalize">
              {orderType === 'market' ? 'Instant Market Swap' : 'Limit / Stop Order'}
            </div>
          </div>
          <button
            onClick={() => setOrderType(orderType === 'market' ? 'limit' : 'market')}
            className="px-2.5 py-1 bg-[#0b0e14] border border-[#30363d] rounded text-xs text-slate-300 hover:text-white transition"
          >
            Toggle
          </button>
        </div>

        <div className="bg-[#151b22] rounded-xl p-4 border border-[#30363d] flex items-center justify-between">
          <div>
            <div className="text-xs text-slate-400">Relative Strength (RSI)</div>
            <div className="text-sm font-mono font-bold text-amber-400 mt-0.5">
              RSI: {rsiVal} ({parseFloat(rsiVal) > 60 ? 'Overbought' : 'Neutral'})
            </div>
          </div>
          <Activity className="w-5 h-5 text-amber-400 animate-pulse" />
        </div>

        <div className="bg-[#151b22] rounded-xl p-4 border border-[#30363d] flex items-center justify-between">
          <div>
            <div className="text-xs text-slate-400">Moving Average (MA-5)</div>
            <div className="text-sm font-mono font-bold text-emerald-400 mt-0.5">
              ${(activeCoin.price * 0.996).toFixed(activeCoin.price < 1 ? 4 : 2)}
            </div>
          </div>
          <LineChart className="w-5 h-5 text-emerald-400" />
        </div>

        <div className="bg-[#151b22] rounded-xl p-4 border border-[#30363d] flex items-center justify-between">
          <div>
            <div className="text-xs text-slate-400">Fear Index Vote</div>
            <div className="text-xs font-bold text-red-400 mt-0.5">2x Staking Yield</div>
          </div>
          <button
            onClick={onOpenFearVoteModal}
            className="px-3 py-1.5 bg-red-600 hover:bg-red-700 text-white rounded-lg text-xs font-semibold shadow transition"
          >
            Stake Vote
          </button>
        </div>
      </div>

      {/* Chart & Order Box Main Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Chart Container */}
        <div className="lg:col-span-2 bg-[#151b22] rounded-2xl p-5 border border-[#30363d] flex flex-col justify-between">
          <div className="flex flex-wrap items-center justify-between mb-4 gap-2">
            <div className="flex items-center space-x-2">
              <span className="font-bold text-white text-base sm:text-lg">${activeCoin.symbol} / USD</span>
              <span className="text-xs bg-[#0b0e14] px-2.5 py-1 rounded-lg text-slate-400 border border-[#30363d] font-mono">
                Interactive Canvas
              </span>
            </div>

            <div className="flex items-center space-x-2 text-xs">
              <div className="bg-[#0b0e14] p-1 rounded-lg border border-[#30363d] flex gap-1">
                <button
                  onClick={() => setChartType('line')}
                  className={`px-2.5 py-1 rounded transition ${
                    chartType === 'line' ? 'bg-red-600 text-white font-semibold' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <LineChart className="w-3.5 h-3.5 inline mr-1" /> Line
                </button>
                <button
                  onClick={() => setChartType('candlestick')}
                  className={`px-2.5 py-1 rounded transition ${
                    chartType === 'candlestick' ? 'bg-red-600 text-white font-semibold' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <CandlestickChart className="w-3.5 h-3.5 inline mr-1" /> Candles
                </button>
              </div>

              <div className="bg-[#0b0e14] p-1 rounded-lg border border-[#30363d] flex gap-1 font-mono">
                {(['1m', '15m', '1h', '1d'] as const).map((iv) => (
                  <button
                    key={iv}
                    onClick={() => setChartInterval(iv)}
                    className={`px-2 py-1 rounded transition uppercase ${
                      chartInterval === iv ? 'bg-[#30363d] text-white font-bold' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {iv}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="relative w-full h-[300px] bg-[#0b0e14]/50 rounded-xl p-2 border border-[#30363d]/50">
            <canvas ref={canvasRef} className="w-full h-full block" />
          </div>

          <div className="mt-4 pt-4 border-t border-[#30363d] grid grid-cols-2 sm:grid-cols-4 gap-2 text-center text-xs font-mono">
            <div className="bg-[#0b0e14] p-2.5 rounded-lg border border-[#30363d]/60">
              <div className="text-slate-400 text-[10px] uppercase">24h High</div>
              <div className="font-bold text-slate-200 mt-0.5">${activeCoin.high24h.toFixed(activeCoin.high24h < 1 ? 4 : 2)}</div>
            </div>
            <div className="bg-[#0b0e14] p-2.5 rounded-lg border border-[#30363d]/60">
              <div className="text-slate-400 text-[10px] uppercase">24h Low</div>
              <div className="font-bold text-slate-200 mt-0.5">${activeCoin.low24h.toFixed(activeCoin.low24h < 1 ? 4 : 2)}</div>
            </div>
            <div className="bg-[#0b0e14] p-2.5 rounded-lg border border-[#30363d]/60">
              <div className="text-slate-400 text-[10px] uppercase">Market Cap</div>
              <div className="font-bold text-slate-200 mt-0.5">${activeCoin.mcap.toLocaleString()}</div>
            </div>
            <div className="bg-[#0b0e14] p-2.5 rounded-lg border border-[#30363d]/60">
              <div className="text-slate-400 text-[10px] uppercase">Holders</div>
              <div className="font-bold text-slate-200 mt-0.5">{activeCoin.holders.toLocaleString()}</div>
            </div>
          </div>
        </div>

        {/* Trade Box Form */}
        <div className="bg-[#151b22] rounded-2xl p-5 border border-[#30363d] flex flex-col justify-between space-y-4">
          <div>
            <div className="flex items-center justify-between border-b border-[#30363d] pb-3 mb-4">
              <h3 className="font-semibold text-white flex items-center gap-2 text-sm">
                {orderType === 'market' ? (
                  <Zap className="w-4 h-4 text-amber-400" />
                ) : (
                  <Clock className="w-4 h-4 text-amber-400" />
                )}
                <span>{orderType === 'market' ? 'Instant Market Swap' : 'Limit / Stop Order'}</span>
              </h3>
              <div className="text-xs text-slate-400 font-mono">
                USD: <span className="text-emerald-400 font-semibold">${userUSD.toFixed(2)}</span>
              </div>
            </div>

            <form onSubmit={handleTradeSubmit} className="space-y-4">
              
              {/* Buy vs Sell selector */}
              <div className="grid grid-cols-2 gap-2 p-1 bg-[#0b0e14] rounded-xl border border-[#30363d]">
                <button
                  type="button"
                  onClick={() => setTradeMode('buy')}
                  className={`py-2 rounded-lg text-xs font-bold transition ${
                    tradeMode === 'buy' ? 'bg-emerald-600 text-white shadow' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Buy / Long
                </button>
                <button
                  type="button"
                  onClick={() => setTradeMode('sell')}
                  className={`py-2 rounded-lg text-xs font-bold transition ${
                    tradeMode === 'sell' ? 'bg-red-600 text-white shadow' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Sell / Short
                </button>
              </div>

              {/* Select Asset */}
              <div>
                <label className="block text-xs text-slate-400 mb-1 font-medium">Select Asset</label>
                <select
                  value={selectedSymbol}
                  onChange={(e) => onSelectCoin(e.target.value)}
                  className="w-full bg-[#0b0e14] border border-[#30363d] rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none focus:border-red-600 font-semibold"
                >
                  {coins.map((c) => (
                    <option key={c.symbol} value={c.symbol}>
                      {c.name} (${c.symbol}) - ${c.price.toFixed(c.price < 1 ? 4 : 2)}
                    </option>
                  ))}
                </select>
              </div>

              {/* Limit Price Input if orderType === 'limit' */}
              {orderType === 'limit' && (
                <div>
                  <label className="block text-xs text-slate-400 mb-1 font-medium">Target Limit Price (USD)</label>
                  <input
                    type="number"
                    step="0.0001"
                    value={limitPriceInput}
                    onChange={(e) => setLimitPriceInput(e.target.value)}
                    placeholder={activeCoin.price.toString()}
                    className="w-full bg-[#0b0e14] border border-[#30363d] rounded-xl px-3 py-2 text-xs font-mono text-white focus:outline-none focus:border-red-600"
                  />
                </div>
              )}

              {/* Amount Input */}
              <div>
                <div className="flex justify-between text-xs text-slate-400 mb-1">
                  <span>{tradeMode === 'buy' ? 'Amount to Spend (USD)' : `Amount to Sell (${activeCoin.symbol})`}</span>
                  <button type="button" onClick={setMaxAmount} className="text-red-400 hover:underline font-mono">
                    MAX ({tradeMode === 'buy' ? `$${userUSD.toFixed(2)}` : `${userHolding.toFixed(2)} ${activeCoin.symbol}`})
                  </button>
                </div>
                <div className="relative">
                  <input
                    type="number"
                    step="any"
                    value={amountInput}
                    onChange={(e) => setAmountInput(e.target.value)}
                    placeholder="0.00"
                    className="w-full bg-[#0b0e14] border border-[#30363d] rounded-xl pl-8 pr-16 py-2.5 text-xs font-mono text-white focus:outline-none focus:border-red-600"
                  />
                  <span className="absolute left-3 top-2.5 text-slate-400 text-xs">$</span>
                  <span className="absolute right-3 top-2.5 text-xs text-slate-400 font-mono">
                    {tradeMode === 'buy' ? 'USD' : activeCoin.symbol}
                  </span>
                </div>
              </div>

              {/* Estimates summary */}
              <div className="bg-[#0b0e14]/60 rounded-xl p-3 border border-[#30363d]/50 space-y-1.5 text-xs font-mono">
                <div className="flex justify-between text-slate-400">
                  <span>Estimated Output:</span>
                  <span className="text-white font-bold">{estimatedOutput}</span>
                </div>
                <div className="flex justify-between text-slate-400">
                  <span>Network Gas Fee:</span>
                  <span className="text-slate-400">Quote only · gas appears at signing</span>
                </div>
              </div>

              <button
                type="submit"
                className="w-full py-3 rounded-xl font-bold transition shadow-lg flex items-center justify-center gap-2 text-sm bg-white/10 hover:bg-white/15 text-white border border-white/10"
              >
                <ArrowRightLeft className="w-4 h-4" />
                <span>Preview {tradeMode === 'buy' ? 'buy' : 'sell'} order</span>
              </button>
              {tradeMode === 'buy' && (
                <button type="button" onClick={onSwitchToOnramp} className="w-full py-2.5 rounded-xl font-semibold text-xs text-emerald-300 border border-emerald-400/25 hover:bg-emerald-400/10 transition">
                  Need crypto? Open the on-ramp →
                </button>
              )}
            </form>
          </div>
        </div>

      </div>

      {/* Order Book & Tokens Directory */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Left Column: D3 Fear & Greed Gauge + Live Order Book */}
        <div className="space-y-6">
          <FearGreedGauge 
            coins={coins} 
            totalVolume={coins.reduce((acc, c) => acc + c.volume, 0)} 
            onOpenFearVoteModal={onOpenFearVoteModal} 
          />

          <div className="bg-[#151b22] rounded-2xl p-5 border border-[#30363d]">
            <h3 className="font-semibold text-white mb-3 flex items-center gap-2 text-sm">
              <BookOpen className="w-4 h-4 text-amber-400" /> Live Order Book (Autonomous Pool)
            </h3>
            
            <div className="space-y-1 text-xs font-mono">
              <div className="flex justify-between text-slate-500 border-b border-[#30363d] pb-1 mb-1">
                <span>Price (USD)</span>
                <span>Amount</span>
                <span>Total</span>
              </div>

              {/* Asks (Sell) */}
              <div className="space-y-1">
                {asks.map((ask, idx) => (
                  <div key={idx} className="flex justify-between text-red-400">
                    <span>${ask.price}</span>
                    <span>{ask.amount}</span>
                    <span>${ask.total}</span>
                  </div>
                ))}
              </div>

              {/* Mid Price Spread */}
              <div className="py-2 my-1.5 border-y border-[#30363d] font-bold text-xs text-white bg-[#0b0e14] flex justify-between px-2 rounded">
                <span className="text-slate-400">Spread: Auto</span>
                <span className="text-emerald-400">${activeCoin.price.toFixed(activeCoin.price < 1 ? 4 : 2)}</span>
              </div>

              {/* Bids (Buy) */}
              <div className="space-y-1">
                {bids.map((bid, idx) => (
                  <div key={idx} className="flex justify-between text-emerald-400">
                    <span>${bid.price}</span>
                    <span>{bid.amount}</span>
                    <span>${bid.total}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Tokens Table */}
        <div className="lg:col-span-2 bg-[#151b22] rounded-2xl p-5 border border-[#30363d] flex flex-col justify-between">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-semibold text-white flex items-center gap-2 text-sm">
              <Flame className="w-4 h-4 text-red-500" /> Autonomous & Community Tokens
            </h3>
            <button
              onClick={onSwitchToForge}
              className="text-xs text-red-400 hover:underline flex items-center gap-1 font-semibold"
            >
              <Plus className="w-3.5 h-3.5" /> Mint New Coin
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs font-mono">
              <thead>
                <tr className="border-b border-[#30363d] text-slate-400">
                  <th className="pb-3 font-medium">Token</th>
                  <th className="pb-3 font-medium">Price</th>
                  <th className="pb-3 font-medium">24h Change</th>
                  <th className="pb-3 font-medium">Market Cap</th>
                  <th className="pb-3 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#30363d]/40">
                {coins.map((coin) => (
                  <tr
                    key={coin.symbol}
                    onClick={() => onSelectCoin(coin.symbol)}
                    className="hover:bg-[#30363d]/30 transition cursor-pointer"
                  >
                    <td className="py-3 flex items-center gap-2.5">
                      <div className="w-7 h-7 rounded-full bg-red-600/20 border border-red-600/50 flex items-center justify-center text-red-400 font-bold font-creepster text-sm shrink-0">
                        {coin.symbol.slice(0, 2)}
                      </div>
                      <div>
                        <div className="font-bold text-white font-sans text-xs">{coin.name}</div>
                        <div className="text-[10px] text-slate-400">${coin.symbol}</div>
                      </div>
                    </td>
                    <td className="py-3 text-white">${coin.price.toFixed(coin.price < 1 ? 4 : 2)}</td>
                    <td className={`py-3 ${coin.change24h >= 0 ? 'text-emerald-400' : 'text-red-500'}`}>
                      {coin.change24h >= 0 ? '+' : ''}{coin.change24h}%
                    </td>
                    <td className="py-3 text-slate-300">${coin.mcap.toLocaleString()}</td>
                    <td className="py-3 text-right">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectCoin(coin.symbol);
                        }}
                        className="px-2.5 py-1 bg-red-600/20 hover:bg-red-600 text-red-400 hover:text-white rounded text-[11px] transition border border-red-600/30"
                      >
                        Trade
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

      </div>

    </div>
  );
};
