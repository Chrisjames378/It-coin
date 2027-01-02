import express from 'express';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import { WebSocketServer, WebSocket } from 'ws';
import 'dotenv/config';

type Timeframe = '1m' | '15m' | '1h' | '1d';

interface ServerCoin {
  symbol: string;
  name: string;
  price: number;
  change24h: number;
  high24h: number;
  low24h: number;
  mcap: number;
  holders: number;
  supply: number;
  volume: number;
  lore: string;
  isUserDeployed?: boolean;
  series: Record<Timeframe, number[]>;
}

interface LiveTrade {
  id: string;
  symbol: string;
  side: 'buy' | 'sell';
  price: number;
  size: number;
  totalUSD: number;
  timestamp: number;
  source: 'trader' | 'pool';
  handle?: string;
}

interface OrderBookLevel {
  price: number;
  size: number;
  totalUSD: number;
  depthPct: number;
  hasRestingOrder?: boolean;
}

interface OrderBookSnapshot {
  symbol: string;
  asks: OrderBookLevel[];
  bids: OrderBookLevel[];
  spreadBps: number;
  imbalancePct: number; // > 50 means bid-heavy
  updatedAt: number;
}

interface OrderFlowStats {
  symbol: string;
  buyVolUSD: number;
  sellVolUSD: number;
  netDeltaUSD: number;
  buyPct: number;
  tradeCount: number;
}

interface RestingOrder {
  orderId: string;
  symbol: string;
  side: 'buy' | 'sell';
  price: number;
  size: number;
  createdAt: number;
}

interface CrowdVotePool {
  pumpIT: number;
  crashIT: number;
  voters: number;
}

interface ClientMeta {
  id: string;
  handle: string;
  isAlive: boolean;
}

type StockSector = 'Technology' | 'Semiconductors' | 'Consumer' | 'Comm Services' | 'Crypto Eq' | 'Broad ETF';

interface ServerStock {
  symbol: string;
  name: string;
  exchange: 'NASDAQ' | 'NYSE';
  sector: StockSector;
  price: number;
  prevClose: number;
  changePct: number;
  changeAbs: number;
  bid: number;
  ask: number;
  dayHigh: number;
  dayLow: number;
  high52w: number;
  low52w: number;
  volume: number;
  mcapB: number;
  peRatio: number | null;
  dividendYield: number;
  series: Record<Timeframe, number[]>;
  sparkline: number[];
}

interface ServerIndex {
  symbol: string;
  name: string;
  value: number;
  prevClose: number;
  changePct: number;
  changeAbs: number;
  sparkline: number[];
}

interface SpotRefs {
  ETH: number | null;
  BTC: number | null;
  SOL: number | null;
}

const PORT = Number(process.env.PORT || 3000);
const isProd = process.env.NODE_ENV === 'production';
const SYMBOL_REGEX = /^[A-Z0-9]{2,10}$/;
const ORDER_ID_REGEX = /^[a-zA-Z0-9_\-]{3,80}$/;

function roundPrice(val: number): number {
  const safe = Math.max(0.0001, Number.isFinite(val) ? val : 1);
  return parseFloat(safe.toFixed(safe < 1 ? 4 : 2));
}

function hashSymbol(symbol: string): number {
  let h = 2166136261;
  for (let i = 0; i < symbol.length; i++) {
    h ^= symbol.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function buildInitialSeries(symbol: string, currentPrice: number, change24h: number): Record<Timeframe, number[]> {
  const configs: Array<{ tf: Timeframe; points: number; vol: number; drift: number }> = [
    { tf: '1m', points: 24, vol: 0.012, drift: 0.0 },
    { tf: '15m', points: 28, vol: 0.032, drift: 0.002 },
    { tf: '1h', points: 24, vol: 0.068, drift: -0.003 },
    { tf: '1d', points: 30, vol: 0.145, drift: 0.006 },
  ];

  const series = {} as Record<Timeframe, number[]>;
  const baseSeed = hashSymbol(symbol);

  configs.forEach((cfg, idx) => {
    const rand = seededRand(baseSeed + idx * 7919);
    const arr: number[] = [];
    let p = currentPrice;
    const trend = change24h / 100 / cfg.points;
    for (let i = 0; i < cfg.points; i++) {
      arr.push(roundPrice(p));
      const shock = (rand() - 0.5) * 2 * cfg.vol;
      const factor = 1 + shock - trend - cfg.drift * (rand() - 0.35);
      p = Math.max(0.0001, p / Math.max(0.5, factor));
    }
    series[cfg.tf] = arr.reverse();
  });

  return series;
}

function createInitialCoins(): ServerCoin[] {
  const seeds = [
    {
      symbol: 'IT',
      name: 'It Coin',
      price: 6.66,
      change24h: 1.4,
      supply: 10_000_000,
      holders: 1420,
      volume: 124500,
      lore: 'Official $IT token prepared for Base Mainnet (8453)',
    },
    {
      symbol: 'GEORGIE',
      name: 'Georgie Paper Boat',
      price: 2.15,
      change24h: 4.2,
      supply: 10_000_000,
      holders: 890,
      volume: 48200,
      lore: 'Community ecosystem token paired against IT liquidity pools.',
    },
    {
      symbol: 'BARRENS',
      name: 'Derry Barrens Token',
      price: 0.85,
      change24h: -1.8,
      supply: 10_000_000,
      holders: 430,
      volume: 19400,
      lore: 'Governance reserve token backing community initiatives.',
    },
  ];

  return seeds.map((s) => {
    const series = buildInitialSeries(s.symbol, s.price, s.change24h);
    return {
      symbol: s.symbol,
      name: s.name,
      price: s.price,
      change24h: s.change24h,
      high24h: Math.max(...series['1d']),
      low24h: Math.min(...series['1d']),
      mcap: Math.round(s.price * s.supply),
      holders: s.holders,
      supply: s.supply,
      volume: s.volume,
      lore: s.lore,
      series,
    };
  });
}

function createInitialStocks(): ServerStock[] {
  const seeds: Array<{
    symbol: string;
    name: string;
    exchange: 'NASDAQ' | 'NYSE';
    sector: StockSector;
    price: number;
    changePct: number;
    mcapB: number;
    peRatio: number | null;
    dividendYield: number;
    volume: number;
  }> = [
    { symbol: 'NVDA', name: 'NVIDIA Corp.', exchange: 'NASDAQ', sector: 'Semiconductors', price: 142.85, changePct: 2.34, mcapB: 3498, peRatio: 54.2, dividendYield: 0.03, volume: 48200000 },
    { symbol: 'AAPL', name: 'Apple Inc.', exchange: 'NASDAQ', sector: 'Technology', price: 238.42, changePct: 0.82, mcapB: 3610, peRatio: 36.1, dividendYield: 0.42, volume: 32400000 },
    { symbol: 'MSFT', name: 'Microsoft Corp.', exchange: 'NASDAQ', sector: 'Technology', price: 446.15, changePct: 1.15, mcapB: 3318, peRatio: 36.8, dividendYield: 0.74, volume: 19800000 },
    { symbol: 'TSLA', name: 'Tesla Inc.', exchange: 'NASDAQ', sector: 'Consumer', price: 394.60, changePct: -1.42, mcapB: 1265, peRatio: 108.5, dividendYield: 0, volume: 56400000 },
    { symbol: 'AMZN', name: 'Amazon.com Inc.', exchange: 'NASDAQ', sector: 'Consumer', price: 226.78, changePct: 1.68, mcapB: 2384, peRatio: 48.2, dividendYield: 0, volume: 27900000 },
    { symbol: 'META', name: 'Meta Platforms', exchange: 'NASDAQ', sector: 'Comm Services', price: 618.30, changePct: 0.94, mcapB: 1562, peRatio: 29.4, dividendYield: 0.32, volume: 14100000 },
    { symbol: 'GOOGL', name: 'Alphabet Inc.', exchange: 'NASDAQ', sector: 'Comm Services', price: 196.45, changePct: -0.38, mcapB: 2418, peRatio: 25.9, dividendYield: 0.41, volume: 21500000 },
    { symbol: 'COIN', name: 'Coinbase Global', exchange: 'NASDAQ', sector: 'Crypto Eq', price: 274.20, changePct: 4.12, mcapB: 68.4, peRatio: 41.7, dividendYield: 0, volume: 11200000 },
    { symbol: 'SPY', name: 'SPDR S&P 500 ETF', exchange: 'NYSE', sector: 'Broad ETF', price: 598.40, changePct: 0.64, mcapB: 612, peRatio: 27.1, dividendYield: 1.24, volume: 41600000 },
    { symbol: 'QQQ', name: 'Invesco QQQ Trust', exchange: 'NASDAQ', sector: 'Broad ETF', price: 521.75, changePct: 1.09, mcapB: 318, peRatio: 33.4, dividendYield: 0.56, volume: 29400000 },
  ];

  return seeds.map((s) => {
    const prevClose = roundPrice(s.price / (1 + s.changePct / 100));
    const changeAbs = parseFloat((s.price - prevClose).toFixed(2));
    const series = buildInitialSeries(s.symbol, s.price, s.changePct);
    const spread = Math.max(0.01, roundPrice(s.price * 0.0004));
    return {
      symbol: s.symbol,
      name: s.name,
      exchange: s.exchange,
      sector: s.sector,
      price: s.price,
      prevClose,
      changePct: s.changePct,
      changeAbs,
      bid: roundPrice(s.price - spread),
      ask: roundPrice(s.price + spread),
      dayHigh: Math.max(...series['1h'], s.price),
      dayLow: Math.min(...series['1h'], s.price),
      high52w: roundPrice(s.price * 1.18),
      low52w: roundPrice(s.price * 0.64),
      volume: s.volume,
      mcapB: s.mcapB,
      peRatio: s.peRatio,
      dividendYield: s.dividendYield,
      series,
      sparkline: [...series['1m']],
    };
  });
}

function createInitialIndices(): ServerIndex[] {
  const seeds = [
    { symbol: 'SPX', name: 'S&P 500', value: 5998.42, changePct: 0.62 },
    { symbol: 'NDX', name: 'NASDAQ 100', value: 21482.15, changePct: 1.08 },
    { symbol: 'DJI', name: 'Dow Jones', value: 43824.60, changePct: 0.31 },
    { symbol: 'VIX', name: 'Volatility Index', value: 14.82, changePct: -3.45 },
  ];
  return seeds.map((idx) => {
    const prevClose = parseFloat((idx.value / (1 + idx.changePct / 100)).toFixed(2));
    const changeAbs = parseFloat((idx.value - prevClose).toFixed(2));
    const series = buildInitialSeries(idx.symbol, idx.value, idx.changePct);
    return {
      symbol: idx.symbol,
      name: idx.name,
      value: idx.value,
      prevClose,
      changePct: idx.changePct,
      changeAbs,
      sparkline: series['1m'].slice(-20),
    };
  });
}

// Authoritative server state
const coins: ServerCoin[] = createInitialCoins();
const stocks: ServerStock[] = createInitialStocks();
const indices: ServerIndex[] = createInitialIndices();
const recentTrades: LiveTrade[] = [];
const recentStockTrades: LiveTrade[] = [];
const restingOrders = new Map<string, RestingOrder>();
const orderBookDrift = new Map<string, number>(); // slight imbalance drift per symbol
const crowdVotes: CrowdVotePool = { pumpIT: 1250, crashIT: 840, voters: 14 };
const clients = new Map<WebSocket, ClientMeta>();
const sseClients = new Set<express.Response>();

const spotRefs: SpotRefs = { ETH: null, BTC: null, SOL: null };
let ethSpotUSD: number | null = null;
let ethSpotUpdatedAt = 0;
let seqCounter = 1;
let streamSeq = 0;
let tickCounter = 0;

function nextId(prefix: string): string {
  seqCounter += 1;
  return `${prefix}_${Date.now()}_${seqCounter}`;
}

function buildOrderBookForCoin(coin: ServerCoin): OrderBookSnapshot {
  const seed = hashSymbol(coin.symbol) + tickCounter * 31;
  const rand = seededRand(seed);
  const drift = orderBookDrift.get(coin.symbol) || 0; // -0.35..0.35

  const askMap = new Map<number, { size: number; hasRestingOrder: boolean }>();
  const bidMap = new Map<number, { size: number; hasRestingOrder: boolean }>();

  // 8 base liquidity levels each side for rich depth curve
  for (let level = 1; level <= 8; level++) {
    const askP = roundPrice(coin.price * (1 + level * 0.0018));
    const askBase = (260 + level * 140) * (0.75 + rand() * 0.55) * (1 - drift * 0.6);
    askMap.set(askP, { size: Math.max(25, askBase), hasRestingOrder: false });

    const bidP = roundPrice(coin.price * (1 - level * 0.0018));
    const bidBase = (260 + level * 140) * (0.75 + rand() * 0.55) * (1 + drift * 0.6);
    bidMap.set(bidP, { size: Math.max(25, bidBase), hasRestingOrder: false });
  }

  // Merge REAL resting user limit orders into authoritative depth
  for (const ord of restingOrders.values()) {
    if (ord.symbol !== coin.symbol) continue;
    const targetMap = ord.side === 'buy' ? bidMap : askMap;
    const rounded = roundPrice(ord.price);
    const existing = targetMap.get(rounded);
    if (existing) {
      existing.size += ord.size;
      existing.hasRestingOrder = true;
    } else {
      targetMap.set(rounded, { size: ord.size, hasRestingOrder: true });
    }
  }

  const rawAsks = Array.from(askMap.entries())
    .sort((a, b) => a[0] - b[0])
    .slice(0, 8);
  const rawBids = Array.from(bidMap.entries())
    .sort((a, b) => b[0] - a[0])
    .slice(0, 8);

  const maxAskSize = Math.max(1, ...rawAsks.map(([, v]) => v.size));
  const maxBidSize = Math.max(1, ...rawBids.map(([, v]) => v.size));

  // Asks sorted descending for top-down terminal display
  const asks: OrderBookLevel[] = rawAsks
    .map(([price, v]) => ({
      price,
      size: parseFloat(v.size.toFixed(2)),
      totalUSD: parseFloat((price * v.size).toFixed(2)),
      depthPct: Math.min(100, Math.round((v.size / maxAskSize) * 100)),
      hasRestingOrder: v.hasRestingOrder,
    }))
    .reverse();

  const bids: OrderBookLevel[] = rawBids.map(([price, v]) => ({
    price,
    size: parseFloat(v.size.toFixed(2)),
    totalUSD: parseFloat((price * v.size).toFixed(2)),
    depthPct: Math.min(100, Math.round((v.size / maxBidSize) * 100)),
    hasRestingOrder: v.hasRestingOrder,
  }));

  const bestAsk = rawAsks[0]?.[0] ?? coin.price * 1.0018;
  const bestBid = rawBids[0]?.[0] ?? coin.price * 0.9982;
  const spreadBps = Math.max(1, Math.round(((bestAsk - bestBid) / coin.price) * 10_000));

  const bidSum = bids.reduce((s, l) => s + l.size, 0);
  const askSum = asks.reduce((s, l) => s + l.size, 0);
  const imbalancePct = bidSum + askSum > 0 ? Math.round((bidSum / (bidSum + askSum)) * 100) : 50;

  return {
    symbol: coin.symbol,
    asks,
    bids,
    spreadBps,
    imbalancePct,
    updatedAt: Date.now(),
  };
}

function buildAllOrderBooks(): Record<string, OrderBookSnapshot> {
  const out: Record<string, OrderBookSnapshot> = {};
  for (const c of coins) out[c.symbol] = buildOrderBookForCoin(c);
  return out;
}

function buildStockOrderBook(stock: ServerStock): OrderBookSnapshot {
  const seed = hashSymbol(stock.symbol) + tickCounter * 17;
  const rand = seededRand(seed);
  const drift = orderBookDrift.get(stock.symbol) || 0;

  const askMap = new Map<number, { size: number; hasRestingOrder: boolean }>();
  const bidMap = new Map<number, { size: number; hasRestingOrder: boolean }>();

  const stepPct = stock.sector === 'Broad ETF' ? 0.0003 : 0.0007;
  for (let level = 1; level <= 8; level++) {
    const askP = roundPrice(stock.price * (1 + level * stepPct));
    const askBase = (180 + level * 110) * (0.7 + rand() * 0.6) * (1 - drift * 0.5);
    askMap.set(askP, { size: Math.max(10, askBase), hasRestingOrder: false });

    const bidP = roundPrice(stock.price * (1 - level * stepPct));
    const bidBase = (180 + level * 110) * (0.7 + rand() * 0.6) * (1 + drift * 0.5);
    bidMap.set(bidP, { size: Math.max(10, bidBase), hasRestingOrder: false });
  }

  for (const ord of restingOrders.values()) {
    if (ord.symbol !== stock.symbol) continue;
    const targetMap = ord.side === 'buy' ? bidMap : askMap;
    const rounded = roundPrice(ord.price);
    const existing = targetMap.get(rounded);
    if (existing) {
      existing.size += ord.size;
      existing.hasRestingOrder = true;
    } else {
      targetMap.set(rounded, { size: ord.size, hasRestingOrder: true });
    }
  }

  const rawAsks = Array.from(askMap.entries()).sort((a, b) => a[0] - b[0]).slice(0, 8);
  const rawBids = Array.from(bidMap.entries()).sort((a, b) => b[0] - a[0]).slice(0, 8);
  const maxAskSize = Math.max(1, ...rawAsks.map(([, v]) => v.size));
  const maxBidSize = Math.max(1, ...rawBids.map(([, v]) => v.size));

  const asks: OrderBookLevel[] = rawAsks
    .map(([price, v]) => ({
      price,
      size: parseFloat(v.size.toFixed(0)),
      totalUSD: parseFloat((price * v.size).toFixed(2)),
      depthPct: Math.min(100, Math.round((v.size / maxAskSize) * 100)),
      hasRestingOrder: v.hasRestingOrder,
    }))
    .reverse();

  const bids: OrderBookLevel[] = rawBids.map(([price, v]) => ({
    price,
    size: parseFloat(v.size.toFixed(0)),
    totalUSD: parseFloat((price * v.size).toFixed(2)),
    depthPct: Math.min(100, Math.round((v.size / maxBidSize) * 100)),
    hasRestingOrder: v.hasRestingOrder,
  }));

  const bestAsk = rawAsks[0]?.[0] ?? stock.ask;
  const bestBid = rawBids[0]?.[0] ?? stock.bid;
  const spreadBps = Math.max(1, Math.round(((bestAsk - bestBid) / stock.price) * 10_000));
  const bidSum = bids.reduce((s, l) => s + l.size, 0);
  const askSum = asks.reduce((s, l) => s + l.size, 0);
  const imbalancePct = bidSum + askSum > 0 ? Math.round((bidSum / (bidSum + askSum)) * 100) : 50;

  return {
    symbol: stock.symbol,
    asks,
    bids,
    spreadBps,
    imbalancePct,
    updatedAt: Date.now(),
  };
}

function buildAllStockOrderBooks(): Record<string, OrderBookSnapshot> {
  const out: Record<string, OrderBookSnapshot> = {};
  for (const s of stocks) out[s.symbol] = buildStockOrderBook(s);
  return out;
}

function buildOrderFlowMap(): Record<string, OrderFlowStats> {
  const cutoff = Date.now() - 120_000;
  const map: Record<string, OrderFlowStats> = {};
  for (const c of coins) {
    map[c.symbol] = {
      symbol: c.symbol,
      buyVolUSD: 0,
      sellVolUSD: 0,
      netDeltaUSD: 0,
      buyPct: 50,
      tradeCount: 0,
    };
  }

  for (const t of recentTrades) {
    if (t.timestamp < cutoff) continue;
    const stats = map[t.symbol];
    if (!stats) continue;
    if (t.side === 'buy') stats.buyVolUSD += t.totalUSD;
    else stats.sellVolUSD += t.totalUSD;
    stats.tradeCount += 1;
  }

  for (const sym of Object.keys(map)) {
    const s = map[sym];
    const total = s.buyVolUSD + s.sellVolUSD;
    s.buyVolUSD = parseFloat(s.buyVolUSD.toFixed(2));
    s.sellVolUSD = parseFloat(s.sellVolUSD.toFixed(2));
    s.netDeltaUSD = parseFloat((s.buyVolUSD - s.sellVolUSD).toFixed(2));
    s.buyPct = total > 0 ? Math.round((s.buyVolUSD / total) * 100) : 50;
  }

  return map;
}

function recordTrade(
  symbol: string,
  side: 'buy' | 'sell',
  price: number,
  size: number,
  source: 'trader' | 'pool',
  handle?: string
): LiveTrade {
  const trade: LiveTrade = {
    id: nextId('trd'),
    symbol,
    side,
    price: roundPrice(price),
    size: parseFloat(Math.max(0.01, size).toFixed(2)),
    totalUSD: parseFloat((price * size).toFixed(2)),
    timestamp: Date.now(),
    source,
    ...(handle ? { handle } : {}),
  };
  recentTrades.unshift(trade);
  if (recentTrades.length > 60) recentTrades.pop();

  // Slightly nudge book imbalance toward recent order flow
  const prevDrift = orderBookDrift.get(symbol) || 0;
  const nudge = side === 'buy' ? 0.04 : -0.04;
  orderBookDrift.set(symbol, Math.max(-0.35, Math.min(0.35, prevDrift * 0.9 + nudge)));

  return trade;
}

function recordStockTrade(
  symbol: string,
  side: 'buy' | 'sell',
  price: number,
  size: number,
  source: 'trader' | 'pool',
  handle?: string
): LiveTrade {
  const trade: LiveTrade = {
    id: nextId('stk'),
    symbol,
    side,
    price: roundPrice(price),
    size: parseFloat(Math.max(0.01, size).toFixed(2)),
    totalUSD: parseFloat((price * size).toFixed(2)),
    timestamp: Date.now(),
    source,
    ...(handle ? { handle } : {}),
  };
  recentStockTrades.unshift(trade);
  if (recentStockTrades.length > 60) recentStockTrades.pop();

  const prevDrift = orderBookDrift.get(symbol) || 0;
  const nudge = side === 'buy' ? 0.035 : -0.035;
  orderBookDrift.set(symbol, Math.max(-0.35, Math.min(0.35, prevDrift * 0.9 + nudge)));

  return trade;
}

coins.forEach((c) => {
  recordTrade(c.symbol, 'buy', c.price * 0.998, 42.5, 'pool');
  recordTrade(c.symbol, 'sell', c.price * 1.001, 28.0, 'pool');
});

stocks.forEach((s) => {
  recordStockTrade(s.symbol, 'buy', s.bid, 25, 'pool');
  recordStockTrade(s.symbol, 'sell', s.ask, 18, 'pool');
});

function buildStockOrderFlowMap(): Record<string, OrderFlowStats> {
  const cutoff = Date.now() - 120_000;
  const map: Record<string, OrderFlowStats> = {};
  for (const s of stocks) {
    map[s.symbol] = {
      symbol: s.symbol,
      buyVolUSD: 0,
      sellVolUSD: 0,
      netDeltaUSD: 0,
      buyPct: 50,
      tradeCount: 0,
    };
  }
  for (const t of recentStockTrades) {
    if (t.timestamp < cutoff) continue;
    const stats = map[t.symbol];
    if (!stats) continue;
    if (t.side === 'buy') stats.buyVolUSD += t.totalUSD;
    else stats.sellVolUSD += t.totalUSD;
    stats.tradeCount += 1;
  }
  for (const sym of Object.keys(map)) {
    const st = map[sym];
    const total = st.buyVolUSD + st.sellVolUSD;
    st.buyVolUSD = parseFloat(st.buyVolUSD.toFixed(2));
    st.sellVolUSD = parseFloat(st.sellVolUSD.toFixed(2));
    st.netDeltaUSD = parseFloat((st.buyVolUSD - st.sellVolUSD).toFixed(2));
    st.buyPct = total > 0 ? Math.round((st.buyVolUSD / total) * 100) : 50;
  }
  return map;
}

async function fetchCoinbaseSpot(pair: 'ETH-USD' | 'BTC-USD' | 'SOL-USD'): Promise<number | null> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(`https://api.coinbase.com/v2/prices/${pair}/spot`, {
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    const json = (await res.json()) as { data?: { amount?: string } };
    const parsed = parseFloat(json?.data?.amount || '');
    return Number.isFinite(parsed) && parsed > 0 ? parseFloat(parsed.toFixed(2)) : null;
  } catch {
    return null;
  }
}

async function refreshSpotRefs(): Promise<void> {
  const [eth, btc, sol] = await Promise.all([
    fetchCoinbaseSpot('ETH-USD'),
    fetchCoinbaseSpot('BTC-USD'),
    fetchCoinbaseSpot('SOL-USD'),
  ]);
  if (eth !== null) {
    spotRefs.ETH = eth;
    ethSpotUSD = eth;
    ethSpotUpdatedAt = Date.now();
  }
  if (btc !== null) spotRefs.BTC = btc;
  if (sol !== null) spotRefs.SOL = sol;
}

void refreshSpotRefs();
setInterval(() => {
  void refreshSpotRefs();
}, 15_000);

function totalConnectedClients(): number {
  return clients.size + sseClients.size;
}

function getSnapshot() {
  return {
    type: 'market:init',
    seq: streamSeq,
    coins,
    stocks,
    indices,
    recentTrades: recentTrades.slice(0, 40),
    recentStockTrades: recentStockTrades.slice(0, 40),
    orderBooks: buildAllOrderBooks(),
    stockOrderBooks: buildAllStockOrderBooks(),
    orderFlow: buildOrderFlowMap(),
    stockOrderFlow: buildStockOrderFlowMap(),
    crowdVotes,
    activeTraders: Math.max(1, totalConnectedClients()),
    activeHandles: Array.from(clients.values()).map((c) => c.handle).slice(0, 12),
    ethSpotUSD,
    spotRefs,
    ethSpotUpdatedAt,
    serverTime: Date.now(),
  };
}

function broadcast(payload: Record<string, unknown>): void {
  const isSequenced =
    payload.type === 'market:tick' ||
    payload.type === 'trade:executed' ||
    payload.type === 'stock:trade_executed' ||
    payload.type === 'orderbook:update' ||
    payload.type === 'coin:listed' ||
    payload.type === 'fear:vote_update';

  const seq = isSequenced ? ++streamSeq : streamSeq;
  const enriched = isSequenced ? { ...payload, seq } : payload;
  const data = JSON.stringify(enriched);

  for (const ws of clients.keys()) {
    if (ws.readyState === WebSocket.OPEN) {
      try {
        ws.send(data);
      } catch {
        clients.delete(ws);
      }
    }
  }

  if (sseClients.size > 0) {
    const sseFrame = isSequenced ? `id: ${seq}\ndata: ${data}\n\n` : `data: ${data}\n\n`;
    for (const res of sseClients) {
      try {
        if (!res.writableEnded) {
          res.write(sseFrame);
        } else {
          sseClients.delete(res);
        }
      } catch {
        sseClients.delete(res);
      }
    }
  }
}

// Authoritative real-time tick + depth broadcast every 1.8s
setInterval(() => {
  if (totalConnectedClients() === 0) return;
  tickCounter += 1;

  const deltas = coins.map((coin) => {
    const driftBias = (orderBookDrift.get(coin.symbol) || 0) * 0.008;
    const drift = (Math.random() - 0.49) * 0.02 + driftBias;
    const newPrice = roundPrice(coin.price * (1 + drift));
    coin.price = newPrice;
    coin.high24h = Math.max(coin.high24h, newPrice);
    coin.low24h = Math.min(coin.low24h, newPrice);
    coin.change24h = parseFloat(
      Math.max(-45, Math.min(45, coin.change24h + drift * 26)).toFixed(2)
    );
    coin.volume += Math.round(Math.random() * 640 + 110);
    coin.mcap = Math.round(newPrice * coin.supply);

    coin.series['1m'] = [...coin.series['1m'].slice(-23), newPrice];
    if (tickCounter % 6 === 0) {
      coin.series['15m'] = [...coin.series['15m'].slice(-27), newPrice];
    } else {
      coin.series['15m'][coin.series['15m'].length - 1] = newPrice;
    }
    if (tickCounter % 18 === 0) {
      coin.series['1h'] = [...coin.series['1h'].slice(-23), newPrice];
    } else {
      coin.series['1h'][coin.series['1h'].length - 1] = newPrice;
    }
    coin.series['1d'][coin.series['1d'].length - 1] = newPrice;

    return {
      symbol: coin.symbol,
      price: coin.price,
      change24h: coin.change24h,
      high24h: coin.high24h,
      low24h: coin.low24h,
      mcap: coin.mcap,
      volume: coin.volume,
      roll15m: tickCounter % 6 === 0,
      roll1h: tickCounter % 18 === 0,
    };
  });

  // Wall St. real-time simulated equity & index ticks (tighter, realistic equity volatility)
  const stockDeltas = stocks.map((stock) => {
    const volScale = stock.sector === 'Broad ETF' ? 0.0018 : stock.sector === 'Crypto Eq' ? 0.0055 : 0.0032;
    const driftBias = (orderBookDrift.get(stock.symbol) || 0) * 0.0016;
    const move = (Math.random() - 0.495) * volScale + driftBias;
    const newPrice = roundPrice(stock.price * (1 + move));
    const halfSpread = Math.max(0.01, roundPrice(newPrice * (stock.sector === 'Broad ETF' ? 0.00025 : 0.00045)));
    stock.price = newPrice;
    stock.bid = roundPrice(newPrice - halfSpread);
    stock.ask = roundPrice(newPrice + halfSpread);
    stock.dayHigh = Math.max(stock.dayHigh, newPrice);
    stock.dayLow = Math.min(stock.dayLow, newPrice);
    stock.changeAbs = parseFloat((newPrice - stock.prevClose).toFixed(2));
    stock.changePct = parseFloat(((stock.changeAbs / Math.max(0.01, stock.prevClose)) * 100).toFixed(2));
    stock.volume += Math.round(Math.random() * 14000 + 2200);

    stock.series['1m'] = [...stock.series['1m'].slice(-23), newPrice];
    stock.sparkline = [...stock.sparkline.slice(-19), newPrice];
    if (tickCounter % 6 === 0) {
      stock.series['15m'] = [...stock.series['15m'].slice(-27), newPrice];
    } else {
      stock.series['15m'][stock.series['15m'].length - 1] = newPrice;
    }
    if (tickCounter % 18 === 0) {
      stock.series['1h'] = [...stock.series['1h'].slice(-23), newPrice];
    } else {
      stock.series['1h'][stock.series['1h'].length - 1] = newPrice;
    }
    stock.series['1d'][stock.series['1d'].length - 1] = newPrice;

    return {
      symbol: stock.symbol,
      price: stock.price,
      changePct: stock.changePct,
      changeAbs: stock.changeAbs,
      bid: stock.bid,
      ask: stock.ask,
      dayHigh: stock.dayHigh,
      dayLow: stock.dayLow,
      volume: stock.volume,
      roll15m: tickCounter % 6 === 0,
      roll1h: tickCounter % 18 === 0,
    };
  });

  // Update benchmark indices correlated with equities
  const spy = stocks.find((s) => s.symbol === 'SPY');
  const qqq = stocks.find((s) => s.symbol === 'QQQ');
  indices.forEach((idx) => {
    const jitter = (Math.random() - 0.5) * 0.0011;
    let deltaFactor = jitter;
    if (idx.symbol === 'SPX' && spy) deltaFactor = jitter * 0.6 + (spy.price / spy.prevClose - 1 - idx.changePct / 100) * 0.15;
    if (idx.symbol === 'NDX' && qqq) deltaFactor = jitter * 0.7 + (qqq.price / qqq.prevClose - 1 - idx.changePct / 100) * 0.18;
    if (idx.symbol === 'VIX') deltaFactor = (Math.random() - 0.51) * 0.01;
    const nextVal = Math.max(8, parseFloat((idx.value * (1 + deltaFactor)).toFixed(2)));
    idx.value = nextVal;
    idx.changeAbs = parseFloat((nextVal - idx.prevClose).toFixed(2));
    idx.changePct = parseFloat(((idx.changeAbs / idx.prevClose) * 100).toFixed(2));
    idx.sparkline = [...idx.sparkline.slice(-19), nextVal];
  });

  let poolTrade: LiveTrade | null = null;
  if (coins.length > 0) {
    const picked = coins[tickCounter % coins.length];
    const side: 'buy' | 'sell' = Math.random() >= 0.48 ? 'buy' : 'sell';
    const size = parseFloat((Math.random() * 82 + 6).toFixed(2));
    poolTrade = recordTrade(picked.symbol, side, picked.price, size, 'pool');
  }

  let stockPoolTrade: LiveTrade | null = null;
  if (stocks.length > 0) {
    const pickedStock = stocks[(tickCounter * 3) % stocks.length];
    const side: 'buy' | 'sell' = Math.random() >= 0.47 ? 'buy' : 'sell';
    const shares = parseFloat((Math.random() * 95 + 5).toFixed(0));
    stockPoolTrade = recordStockTrade(
      pickedStock.symbol,
      side,
      side === 'buy' ? pickedStock.ask : pickedStock.bid,
      shares,
      'pool'
    );
  }

  broadcast({
    type: 'market:tick',
    id: nextId('tick'),
    serverTime: Date.now(),
    deltas,
    stockDeltas,
    indices: indices.map((i) => ({
      symbol: i.symbol,
      name: i.name,
      value: i.value,
      changePct: i.changePct,
      changeAbs: i.changeAbs,
      sparkline: i.sparkline,
    })),
    orderBooks: buildAllOrderBooks(),
    stockOrderBooks: buildAllStockOrderBooks(),
    orderFlow: buildOrderFlowMap(),
    stockOrderFlow: buildStockOrderFlowMap(),
    ethSpotUSD,
    spotRefs,
    ethSpotUpdatedAt,
    poolTrade,
    stockPoolTrade,
  });
}, 1800);

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '256kb' }));

  const allowedOrigins = (process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  if (allowedOrigins.length > 0) {
    app.use('/api', (req, res, next) => {
      const origin = req.headers.origin;
      if (origin && (allowedOrigins.includes('*') || allowedOrigins.includes(origin))) {
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Vary', 'Origin');
        res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization');
      }
      if (req.method === 'OPTIONS') {
        res.sendStatus(204);
        return;
      }
      next();
    });
  }

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      activeTraders: totalConnectedClients(),
      wsClients: clients.size,
      sseClients: sseClients.size,
      seq: streamSeq,
      pairs: coins.length,
      stocks: stocks.length,
      restingOrders: restingOrders.size,
      ethSpotUSD,
      spotRefs,
      uptimeSec: Math.round(process.uptime()),
    });
  });

  // Real-time HTTP Server-Sent Events (SSE) fallback stream for proxies/Vercel-paired clients
  app.get('/api/stream', (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    sseClients.add(res);
    const snap = getSnapshot();
    res.write(`id: ${streamSeq}\ndata: ${JSON.stringify(snap)}\n\n`);

    const keepAlive = setInterval(() => {
      if (res.writableEnded) {
        clearInterval(keepAlive);
        sseClients.delete(res);
        return;
      }
      res.write(`: ping ${Date.now()}\n\n`);
    }, 15_000);

    req.on('close', () => {
      clearInterval(keepAlive);
      sseClients.delete(res);
      broadcast({
        type: 'presence:update',
        activeTraders: Math.max(1, totalConnectedClients()),
        activeHandles: Array.from(clients.values()).map((c) => c.handle).slice(0, 12),
      });
    });
  });

  app.get('/api/market/snapshot', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(getSnapshot());
  });

  app.get('/api/stocks/snapshot', (_req, res) => {
    res.json({
      stocks,
      indices,
      recentStockTrades: recentStockTrades.slice(0, 40),
      stockOrderBooks: buildAllStockOrderBooks(),
      stockOrderFlow: buildStockOrderFlowMap(),
      serverTime: Date.now(),
    });
  });

  app.get('/api/market/book/:symbol', (req, res) => {
    const sym = String(req.params.symbol || '').toUpperCase();
    const coin = coins.find((c) => c.symbol === sym);
    if (coin) {
      res.json(buildOrderBookForCoin(coin));
      return;
    }
    const stock = stocks.find((s) => s.symbol === sym);
    if (stock) {
      res.json(buildStockOrderBook(stock));
      return;
    }
    res.status(404).json({ error: 'Unknown symbol' });
  });

  app.get('/api/spot/eth', (_req, res) => {
    res.json({
      pair: 'ETH-USD',
      price: ethSpotUSD,
      spotRefs,
      updatedAt: ethSpotUpdatedAt,
    });
  });

  const httpServer = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true });

  httpServer.on('upgrade', (req, socket, head) => {
    let pathname = '';
    try {
      const reqUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
      pathname = reqUrl.pathname;
    } catch {
      socket.destroy();
      return;
    }

    if (pathname === '/ws') {
      const origin = req.headers.origin;
      if (
        origin &&
        allowedOrigins.length > 0 &&
        !allowedOrigins.includes('*') &&
        !allowedOrigins.includes(origin)
      ) {
        socket.write('HTTP/1.1 403 Forbidden\r\n\r\n');
        socket.destroy();
        return;
      }
      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit('connection', ws, req);
      });
    } else if (isProd) {
      socket.destroy();
    }
  });

  // Reap stale/half-open WebSocket connections every 25s
  const wsHeartbeat = setInterval(() => {
    let reaped = false;
    for (const [ws, meta] of clients.entries()) {
      if (!meta.isAlive) {
        clients.delete(ws);
        reaped = true;
        try {
          ws.terminate();
        } catch {
          // ignore
        }
        continue;
      }
      meta.isAlive = false;
      try {
        ws.ping();
      } catch {
        clients.delete(ws);
        reaped = true;
      }
    }
    if (reaped) {
      broadcast({
        type: 'presence:update',
        activeTraders: Math.max(1, totalConnectedClients()),
        activeHandles: Array.from(clients.values()).map((c) => c.handle).slice(0, 12),
      });
    }
  }, 25_000);

  wss.on('close', () => clearInterval(wsHeartbeat));

  wss.on('connection', (ws) => {
    const id = nextId('usr');
    const shortTag = id.slice(-4).toUpperCase();
    clients.set(ws, { id, handle: `Trader-${shortTag}`, isAlive: true });

    ws.on('pong', () => {
      const meta = clients.get(ws);
      if (meta) meta.isAlive = true;
    });

    ws.send(JSON.stringify(getSnapshot()));
    broadcast({
      type: 'presence:update',
      activeTraders: Math.max(1, totalConnectedClients()),
      activeHandles: Array.from(clients.values()).map((c) => c.handle).slice(0, 12),
    });

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(String(raw)) as Record<string, unknown>;
        const msgType = typeof msg.type === 'string' ? msg.type : '';
        const meta = clients.get(ws);
        if (meta) meta.isAlive = true;

        if (msgType === 'ping') {
          ws.send(JSON.stringify({ type: 'pong', ts: Number(msg.ts) || Date.now(), serverTime: Date.now(), seq: streamSeq }));
          return;
        }

        if (msgType === 'sync:request') {
          ws.send(JSON.stringify(getSnapshot()));
          return;
        }

        if (msgType === 'presence:identify' && meta) {
          const rawName = typeof msg.handle === 'string' ? msg.handle.trim() : '';
          const safe = rawName.replace(/[^a-zA-Z0-9 _\-]/g, '').slice(0, 20);
          if (safe.length >= 2) {
            meta.handle = safe;
            broadcast({
              type: 'presence:update',
              activeTraders: clients.size,
              activeHandles: Array.from(clients.values()).map((c) => c.handle).slice(0, 12),
            });
          }
          return;
        }

        if (msgType === 'trade:submit') {
          const symbol = typeof msg.symbol === 'string' ? msg.symbol.toUpperCase().trim() : '';
          const side = msg.side === 'sell' ? 'sell' : msg.side === 'buy' ? 'buy' : null;
          const usdValue = Number(msg.usdValue);
          if (!SYMBOL_REGEX.test(symbol) || !side || !Number.isFinite(usdValue) || usdValue <= 0) return;
          const coin = coins.find((c) => c.symbol === symbol);
          if (!coin) return;

          const clampedUsd = Math.min(250_000, usdValue);
          const impact = Math.min(0.035, (clampedUsd / Math.max(50_000, coin.mcap * 0.02)) * 0.5);
          coin.price = roundPrice(coin.price * (side === 'buy' ? 1 + impact : 1 - impact));
          coin.high24h = Math.max(coin.high24h, coin.price);
          coin.low24h = Math.min(coin.low24h, coin.price);
          coin.volume += Math.round(clampedUsd);
          coin.mcap = Math.round(coin.price * coin.supply);
          coin.series['1m'][coin.series['1m'].length - 1] = coin.price;

          const size = clampedUsd / coin.price;
          const trade = recordTrade(coin.symbol, side, coin.price, size, 'trader', meta?.handle);
          broadcast({
            type: 'trade:executed',
            trade,
            coinDelta: {
              symbol: coin.symbol,
              price: coin.price,
              change24h: coin.change24h,
              high24h: coin.high24h,
              low24h: coin.low24h,
              mcap: coin.mcap,
              volume: coin.volume,
            },
            orderBook: buildOrderBookForCoin(coin),
            orderFlow: buildOrderFlowMap(),
          });
          return;
        }

        if (msgType === 'stock:trade') {
          const symbol = typeof msg.symbol === 'string' ? msg.symbol.toUpperCase().trim() : '';
          const side = msg.side === 'sell' ? 'sell' : msg.side === 'buy' ? 'buy' : null;
          const usdValue = Number(msg.usdValue);
          if (!SYMBOL_REGEX.test(symbol) || !side || !Number.isFinite(usdValue) || usdValue <= 0) return;
          const stock = stocks.find((s) => s.symbol === symbol);
          if (!stock) return;

          const clampedUsd = Math.min(500_000, usdValue);
          const impact = Math.min(0.012, (clampedUsd / Math.max(500_000, stock.mcapB * 5_000_000)) * 0.45);
          const nextPrice = roundPrice(stock.price * (side === 'buy' ? 1 + impact : 1 - impact));
          const halfSpread = Math.max(0.01, roundPrice(nextPrice * 0.0004));
          stock.price = nextPrice;
          stock.bid = roundPrice(nextPrice - halfSpread);
          stock.ask = roundPrice(nextPrice + halfSpread);
          stock.dayHigh = Math.max(stock.dayHigh, nextPrice);
          stock.dayLow = Math.min(stock.dayLow, nextPrice);
          stock.changeAbs = parseFloat((nextPrice - stock.prevClose).toFixed(2));
          stock.changePct = parseFloat(((stock.changeAbs / stock.prevClose) * 100).toFixed(2));
          const shares = Math.max(0.01, clampedUsd / nextPrice);
          stock.volume += Math.max(1, Math.round(shares));
          stock.series['1m'][stock.series['1m'].length - 1] = nextPrice;
          stock.sparkline[stock.sparkline.length - 1] = nextPrice;

          const trade = recordStockTrade(stock.symbol, side, nextPrice, shares, 'trader', meta?.handle);
          broadcast({
            type: 'stock:trade_executed',
            trade,
            stockDelta: {
              symbol: stock.symbol,
              price: stock.price,
              changePct: stock.changePct,
              changeAbs: stock.changeAbs,
              bid: stock.bid,
              ask: stock.ask,
              dayHigh: stock.dayHigh,
              dayLow: stock.dayLow,
              volume: stock.volume,
            },
            orderBook: buildStockOrderBook(stock),
            stockOrderFlow: buildStockOrderFlowMap(),
          });
          return;
        }

        if (msgType === 'order:place') {
          const orderId = typeof msg.orderId === 'string' ? msg.orderId : '';
          const symbol = typeof msg.symbol === 'string' ? msg.symbol.toUpperCase().trim() : '';
          const side = msg.side === 'sell' ? 'sell' : msg.side === 'buy' ? 'buy' : null;
          const price = Number(msg.price);
          const size = Number(msg.size);
          if (!ORDER_ID_REGEX.test(orderId) || !SYMBOL_REGEX.test(symbol) || !side) return;
          if (!Number.isFinite(price) || price <= 0 || !Number.isFinite(size) || size <= 0) return;
          const coin = coins.find((c) => c.symbol === symbol);
          const stock = !coin ? stocks.find((s) => s.symbol === symbol) : undefined;
          if ((!coin && !stock) || restingOrders.size >= 200) return;

          restingOrders.set(orderId, {
            orderId,
            symbol,
            side,
            price: roundPrice(price),
            size: Math.min(1_000_000, size),
            createdAt: Date.now(),
          });

          broadcast({
            type: 'orderbook:update',
            symbol,
            assetType: stock ? 'stock' : 'coin',
            orderBook: coin ? buildOrderBookForCoin(coin) : buildStockOrderBook(stock!),
          });
          return;
        }

        if (msgType === 'order:cancel') {
          const orderId = typeof msg.orderId === 'string' ? msg.orderId : '';
          const existing = restingOrders.get(orderId);
          if (!existing) return;
          restingOrders.delete(orderId);
          const coin = coins.find((c) => c.symbol === existing.symbol);
          const stock = !coin ? stocks.find((s) => s.symbol === existing.symbol) : undefined;
          if (coin || stock) {
            broadcast({
              type: 'orderbook:update',
              symbol: existing.symbol,
              assetType: stock ? 'stock' : 'coin',
              orderBook: coin ? buildOrderBookForCoin(coin) : buildStockOrderBook(stock!),
            });
          }
          return;
        }

        if (msgType === 'coin:deploy') {
          const symbol = typeof msg.symbol === 'string' ? msg.symbol.toUpperCase().replace(/[^A-Z0-9]/g, '') : '';
          const name = typeof msg.name === 'string' ? msg.name.trim().slice(0, 64) : '';
          const price = Number(msg.price);
          const supply = Number(msg.supply);
          const lore = typeof msg.lore === 'string' ? msg.lore.trim().slice(0, 280) : '';
          if (!SYMBOL_REGEX.test(symbol) || name.length < 2) return;
          if (!Number.isFinite(price) || price <= 0 || price > 1_000_000) return;
          if (!Number.isFinite(supply) || supply < 1000 || supply > 1_000_000_000_000) return;
          if (coins.some((c) => c.symbol === symbol)) return;

          const series = buildInitialSeries(symbol, price, 0);
          const created: ServerCoin = {
            symbol,
            name,
            price: roundPrice(price),
            change24h: 0,
            high24h: Math.max(...series['1d']),
            low24h: Math.min(...series['1d']),
            mcap: Math.round(price * supply),
            holders: 1,
            supply,
            volume: 25000,
            lore: lore || 'Community token deployed via Forge.',
            isUserDeployed: true,
            series,
          };
          coins.push(created);
          broadcast({
            type: 'coin:listed',
            coin: created,
            orderBook: buildOrderBookForCoin(created),
          });
          return;
        }

        if (msgType === 'fear:vote') {
          const prediction = msg.prediction === 'CRASH' ? 'CRASH' : msg.prediction === 'PUMP' ? 'PUMP' : null;
          const amount = Number(msg.amount);
          if (!prediction || !Number.isFinite(amount) || amount <= 0) return;
          const clamped = Math.min(100_000, amount);
          if (prediction === 'PUMP') crowdVotes.pumpIT += clamped;
          else crowdVotes.crashIT += clamped;
          crowdVotes.voters += 1;
          broadcast({ type: 'fear:vote_update', crowdVotes });
        }
      } catch {
        // Ignore malformed client messages
      }
    });

    ws.on('close', () => {
      clients.delete(ws);
      broadcast({
        type: 'presence:update',
        activeTraders: Math.max(1, totalConnectedClients()),
        activeHandles: Array.from(clients.values()).map((c) => c.handle).slice(0, 12),
      });
    });

    ws.on('error', () => {
      clients.delete(ws);
    });
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.use((req, res) => {
        if (req.path.startsWith('/api/')) {
          res.status(404).json({ error: 'API route not found' });
          return;
        }
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`IT Coin Protocol real-time server listening on http://0.0.0.0:${PORT} (WS: /ws, SSE: /api/stream)`);
  });

  const shutdown = () => {
    clearInterval(wsHeartbeat);
    for (const ws of clients.keys()) {
      try {
        ws.close(1001, 'Server restarting');
      } catch {
        // ignore
      }
    }
    clients.clear();
    for (const res of sseClients) {
      try {
        res.end();
      } catch {
        // ignore
      }
    }
    sseClients.clear();
    httpServer.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 2500).unref();
  };

  process.once('SIGTERM', shutdown);
  process.once('SIGINT', shutdown);
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
