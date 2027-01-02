import { Coin, Timeframe } from '../types';

export interface CandlePoint {
  timeLabel: string;
  open: number;
  high: number;
  low: number;
  close: number;
}

function seededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function hashSymbol(symbol: string): number {
  let h = 2166136261;
  for (let i = 0; i < symbol.length; i++) {
    h ^= symbol.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const TIMEFRAME_CONFIG: Record<
  Timeframe,
  { points: number; volatility: number; driftBias: number; stepLabel: (idx: number, total: number) => string }
> = {
  '1m': {
    points: 24,
    volatility: 0.012,
    driftBias: 0.0,
    stepLabel: (idx, total) => `${Math.max(0, total - 1 - idx)}m ago`,
  },
  '15m': {
    points: 28,
    volatility: 0.032,
    driftBias: 0.002,
    stepLabel: (idx, total) => `${(total - 1 - idx) * 15}m`,
  },
  '1h': {
    points: 24,
    volatility: 0.068,
    driftBias: -0.003,
    stepLabel: (idx, total) => `${total - 1 - idx}h`,
  },
  '1d': {
    points: 30,
    volatility: 0.145,
    driftBias: 0.006,
    stepLabel: (idx, total) => `${total - 1 - idx}d`,
  },
};

export function roundPrice(val: number): number {
  const safe = Math.max(0.0001, val);
  return parseFloat(safe.toFixed(safe < 1 ? 4 : 2));
}

export function generateInitialSeries(symbol: string, currentPrice: number, change24h: number): Record<Timeframe, number[]> {
  const baseSeed = hashSymbol(symbol);
  const series = {} as Record<Timeframe, number[]>;

  (['1m', '15m', '1h', '1d'] as Timeframe[]).forEach((tf, tfIdx) => {
    const cfg = TIMEFRAME_CONFIG[tf];
    const rand = seededRandom(baseSeed + tfIdx * 7919);
    const vals: number[] = [];

    // Walk backward from currentPrice so the final point ALWAYS equals live price
    let p = currentPrice;
    const trendPerStep = (change24h / 100) / cfg.points;
    for (let i = 0; i < cfg.points; i++) {
      vals.push(roundPrice(p));
      const shock = (rand() - 0.5) * 2 * cfg.volatility;
      const stepFactor = 1 + shock - trendPerStep - cfg.driftBias * (rand() - 0.35);
      p = Math.max(0.0001, p / Math.max(0.5, stepFactor));
    }

    series[tf] = vals.reverse();
  });

  return series;
}

export function getChartCandles(coin: Coin, timeframe: Timeframe): CandlePoint[] {
  const rawSeries =
    coin.series?.[timeframe] && coin.series[timeframe].length >= 2
      ? coin.series[timeframe]
      : coin.history;

  const cfg = TIMEFRAME_CONFIG[timeframe];
  const seed = hashSymbol(coin.symbol) + timeframe.charCodeAt(0) * 97;
  const rand = seededRandom(seed);

  return rawSeries.map((close, idx) => {
    const open = idx > 0 ? rawSeries[idx - 1] : roundPrice(close * (1 + (rand() - 0.5) * cfg.volatility * 0.4));
    const wickSpread = Math.abs(close - open) * 0.65 + close * cfg.volatility * (0.25 + rand() * 0.35);
    const high = roundPrice(Math.max(open, close) + wickSpread * (0.5 + rand() * 0.5));
    const low = roundPrice(Math.max(0.0001, Math.min(open, close) - wickSpread * (0.5 + rand() * 0.5)));
    return {
      timeLabel: idx === rawSeries.length - 1 ? 'Now' : cfg.stepLabel(idx, rawSeries.length),
      open,
      high,
      low,
      close,
    };
  });
}

export function buildDeterministicOrderBook(symbol: string, midPrice: number) {
  const seed = hashSymbol(symbol);
  const rand = seededRandom(seed + Math.round(midPrice * 100));

  const asks = [5, 4, 3, 2, 1].map((level) => {
    const price = roundPrice(midPrice * (1 + level * 0.0018));
    const amount = parseFloat((rand() * 1400 + 220 * (6 - level) * 0.4).toFixed(2));
    const total = parseFloat((price * amount).toFixed(2));
    return { price, amount, total, depthPct: Math.min(100, Math.round((amount / 2000) * 100)) };
  });

  const bids = [1, 2, 3, 4, 5].map((level) => {
    const price = roundPrice(midPrice * (1 - level * 0.0018));
    const amount = parseFloat((rand() * 1400 + 220 * (6 - level) * 0.4).toFixed(2));
    const total = parseFloat((price * amount).toFixed(2));
    return { price, amount, total, depthPct: Math.min(100, Math.round((amount / 2000) * 100)) };
  });

  return { asks, bids };
}
