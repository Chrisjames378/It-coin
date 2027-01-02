import { useEffect, useRef, useState, useCallback } from 'react';
import {
  Coin,
  CoinTickDelta,
  CrowdVotePool,
  LiveTrade,
  MarketIndex,
  OrderBookSnapshot,
  OrderFlowStats,
  RealtimeStatus,
  SpotRefs,
  StockAsset,
  StockTickDelta,
} from '../types';

interface UseRealtimeMarketHandlers {
  onInit: (payload: {
    coins: Coin[];
    stocks: StockAsset[];
    indices: MarketIndex[];
    recentTrades: LiveTrade[];
    recentStockTrades: LiveTrade[];
    orderBooks: Record<string, OrderBookSnapshot>;
    stockOrderBooks: Record<string, OrderBookSnapshot>;
    orderFlow: Record<string, OrderFlowStats>;
    stockOrderFlow: Record<string, OrderFlowStats>;
    crowdVotes: CrowdVotePool;
    activeTraders: number;
    activeHandles: string[];
    ethSpotUSD: number | null;
    spotRefs: SpotRefs;
  }) => void;
  onTick: (payload: {
    deltas: CoinTickDelta[];
    stockDeltas: StockTickDelta[];
    indices: MarketIndex[];
    orderBooks: Record<string, OrderBookSnapshot>;
    stockOrderBooks: Record<string, OrderBookSnapshot>;
    orderFlow: Record<string, OrderFlowStats>;
    stockOrderFlow: Record<string, OrderFlowStats>;
    ethSpotUSD: number | null;
    spotRefs: SpotRefs;
    poolTrade: LiveTrade | null;
    stockPoolTrade: LiveTrade | null;
  }) => void;
  onTradeExecuted: (payload: {
    trade: LiveTrade;
    coinDelta?: CoinTickDelta;
    orderBook?: OrderBookSnapshot;
    orderFlow?: Record<string, OrderFlowStats>;
  }) => void;
  onStockTradeExecuted: (payload: {
    trade: LiveTrade;
    stockDelta?: StockTickDelta;
    orderBook?: OrderBookSnapshot;
    stockOrderFlow?: Record<string, OrderFlowStats>;
  }) => void;
  onOrderBookUpdate: (symbol: string, orderBook: OrderBookSnapshot, assetType?: 'coin' | 'stock') => void;
  onCoinListed: (coin: Coin, orderBook?: OrderBookSnapshot) => void;
  onCrowdVotes: (pool: CrowdVotePool) => void;
}

const MAX_QUEUE_SIZE = 50;
const SSE_FALLBACK_AFTER_FAILS = 3;
const SEQUENCED_TYPES = new Set([
  'market:tick',
  'trade:executed',
  'stock:trade_executed',
  'orderbook:update',
  'coin:listed',
  'fear:vote_update',
]);

function getRealtimeEndpoints(): { wsUrl: string; sseUrl: string; snapshotUrl: string } {
  const customWsUrl = (import.meta.env.VITE_WS_URL as string | undefined)?.trim();
  const customApiBase = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim().replace(/\/$/, '');
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  const wsUrl = customWsUrl || `${protocol}//${window.location.host}/ws`;
  const sseUrl = `${customApiBase || ''}/api/stream`;
  const snapshotUrl = `${customApiBase || ''}/api/market/snapshot`;
  return { wsUrl, sseUrl, snapshotUrl };
}

export type RealtimeTransport = 'ws' | 'sse';

export function useRealtimeMarket(handlers: UseRealtimeMarketHandlers) {
  const [status, setStatus] = useState<RealtimeStatus>('connecting');
  const [transport, setTransport] = useState<RealtimeTransport>('ws');
  const [activeTraders, setActiveTraders] = useState<number>(1);
  const [activeHandles, setActiveHandles] = useState<string[]>([]);
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const [lastTickAt, setLastTickAt] = useState<number | null>(null);
  const [queuedCount, setQueuedCount] = useState<number>(0);
  const [seq, setSeq] = useState<number>(0);
  const [resyncCount, setResyncCount] = useState<number>(0);
  const [clockOffsetMs, setClockOffsetMs] = useState<number>(0);

  const wsRef = useRef<WebSocket | null>(null);
  const sseRef = useRef<EventSource | null>(null);
  const handlersRef = useRef(handlers);
  handlersRef.current = handlers;
  const seenEventsRef = useRef<Set<string>>(new Set());
  const queueRef = useRef<Array<Record<string, unknown>>>([]);
  const retryDelayRef = useRef<number>(1000);
  const wsFailCountRef = useRef<number>(0);
  const lastSeqRef = useRef<number>(0);
  const lastTickAtRef = useRef<number>(0);
  const lastSyncReqAtRef = useRef<number>(0);
  const resyncInFlightRef = useRef<boolean>(false);
  const reconnectTimerRef = useRef<number | null>(null);
  const pingTimerRef = useRef<number | null>(null);
  const unmountedRef = useRef<boolean>(false);
  const connectWsFnRef = useRef<(() => void) | null>(null);

  const rememberEventId = useCallback((id: string) => {
    if (!id) return;
    seenEventsRef.current.add(id);
    if (seenEventsRef.current.size > 500) {
      const first = seenEventsRef.current.values().next().value;
      if (first) seenEventsRef.current.delete(first);
    }
  }, []);

  const closeSse = useCallback(() => {
    if (sseRef.current) {
      try {
        sseRef.current.close();
      } catch {
        // Ignore close errors
      }
      sseRef.current = null;
    }
  }, []);

  const markTickNow = useCallback(() => {
    const now = Date.now();
    lastTickAtRef.current = now;
    setLastTickAt(now);
  }, []);

  const sendEvent = useCallback((payload: Record<string, unknown>) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
      return true;
    }

    if (payload.type !== 'ping' && payload.type !== 'sync:request') {
      if (queueRef.current.length >= MAX_QUEUE_SIZE) {
        queueRef.current.shift();
      }
      queueRef.current.push(payload);
      setQueuedCount(queueRef.current.length);
    }
    return false;
  }, []);

  const processFrameRef = useRef<(data: Record<string, unknown>) => void>(() => {});

  const fetchSnapshotFallback = useCallback(async () => {
    if (resyncInFlightRef.current || unmountedRef.current) return;
    resyncInFlightRef.current = true;
    try {
      const { snapshotUrl } = getRealtimeEndpoints();
      const t0 = Date.now();
      const res = await fetch(snapshotUrl, { cache: 'no-store' });
      if (!res.ok) return;
      const snap = (await res.json()) as Record<string, unknown>;
      setLatencyMs(Math.max(1, Date.now() - t0));
      processFrameRef.current(snap);
    } catch {
      // Ignore transient snapshot fetch errors
    } finally {
      resyncInFlightRef.current = false;
    }
  }, []);

  const forceSync = useCallback(() => {
    if (unmountedRef.current) return;
    lastSyncReqAtRef.current = Date.now();
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'sync:request', ts: Date.now() }));
      return;
    }
    void fetchSnapshotFallback();
  }, [fetchSnapshotFallback]);

  const requestGapResync = useCallback(() => {
    if (Date.now() - lastSyncReqAtRef.current < 1500) return;
    setResyncCount((c) => c + 1);
    forceSync();
  }, [forceSync]);

  const reconnect = useCallback(() => {
    if (unmountedRef.current) return;
    if (reconnectTimerRef.current) {
      window.clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
    if (pingTimerRef.current) {
      window.clearInterval(pingTimerRef.current);
      pingTimerRef.current = null;
    }
    closeSse();
    retryDelayRef.current = 1000;
    wsFailCountRef.current = 0;
    setStatus('connecting');
    setTransport('ws');
    try {
      const existing = wsRef.current;
      if (existing && (existing.readyState === WebSocket.OPEN || existing.readyState === WebSocket.CONNECTING)) {
        existing.onclose = null;
        existing.close();
      }
    } catch {
      // Ignore close error during manual reconnect
    }
    connectWsFnRef.current?.();
  }, [closeSse]);

  useEffect(() => {
    unmountedRef.current = false;

    const processFrame = (data: Record<string, unknown>) => {
      const type = String(data.type || '');

      if (type === 'pong') {
        const sentAt = Number(data.ts);
        if (Number.isFinite(sentAt)) {
          const rtt = Math.max(1, Date.now() - sentAt);
          setLatencyMs(rtt);
          const serverTime = Number(data.serverTime);
          if (Number.isFinite(serverTime)) {
            setClockOffsetMs(Math.round(serverTime - (sentAt + rtt / 2)));
          }
        }
        const pongSeq = Number(data.seq);
        if (Number.isFinite(pongSeq) && pongSeq > lastSeqRef.current) {
          if (lastSeqRef.current > 0 && pongSeq > lastSeqRef.current + 1) {
            requestGapResync();
          }
          lastSeqRef.current = pongSeq;
          setSeq(pongSeq);
        }
        return;
      }

      if (type === 'presence:update') {
        setActiveTraders(Math.max(1, Number(data.activeTraders) || 1));
        if (Array.isArray(data.activeHandles)) {
          setActiveHandles(data.activeHandles.map((h) => String(h)));
        }
        return;
      }

      if (type === 'market:init') {
        const initSeq = Number(data.seq);
        if (Number.isFinite(initSeq) && initSeq >= 0) {
          lastSeqRef.current = initSeq;
          setSeq(initSeq);
        }
        const serverCoins = Array.isArray(data.coins)
          ? (data.coins as Array<Coin & { history?: number[] }>).map((c) => ({
              ...c,
              history: c.series?.['1m'] || c.history || [c.price],
            }))
          : [];
        const serverStocks = Array.isArray(data.stocks) ? (data.stocks as StockAsset[]) : [];
        const serverIndices = Array.isArray(data.indices) ? (data.indices as MarketIndex[]) : [];
        const trades = Array.isArray(data.recentTrades) ? (data.recentTrades as LiveTrade[]) : [];
        const stockTrades = Array.isArray(data.recentStockTrades) ? (data.recentStockTrades as LiveTrade[]) : [];
        trades.forEach((t) => rememberEventId(t.id));
        stockTrades.forEach((t) => rememberEventId(t.id));
        const traders = Math.max(1, Number(data.activeTraders) || 1);
        const handles = Array.isArray(data.activeHandles)
          ? data.activeHandles.map((h) => String(h))
          : [];
        const spotRefsRaw = (data.spotRefs as SpotRefs | undefined) || { ETH: null, BTC: null, SOL: null };
        setActiveTraders(traders);
        setActiveHandles(handles);
        markTickNow();
        handlersRef.current.onInit({
          coins: serverCoins,
          stocks: serverStocks,
          indices: serverIndices,
          recentTrades: trades,
          recentStockTrades: stockTrades,
          orderBooks: (data.orderBooks as Record<string, OrderBookSnapshot>) || {},
          stockOrderBooks: (data.stockOrderBooks as Record<string, OrderBookSnapshot>) || {},
          orderFlow: (data.orderFlow as Record<string, OrderFlowStats>) || {},
          stockOrderFlow: (data.stockOrderFlow as Record<string, OrderFlowStats>) || {},
          crowdVotes: (data.crowdVotes as CrowdVotePool) || { pumpIT: 0, crashIT: 0, voters: 0 },
          activeTraders: traders,
          activeHandles: handles,
          ethSpotUSD: typeof data.ethSpotUSD === 'number' ? data.ethSpotUSD : null,
          spotRefs: spotRefsRaw,
        });
        return;
      }

      if (SEQUENCED_TYPES.has(type)) {
        const frameSeq = Number(data.seq);
        if (Number.isFinite(frameSeq) && frameSeq > 0) {
          if (lastSeqRef.current > 0 && frameSeq > lastSeqRef.current + 1) {
            lastSeqRef.current = frameSeq;
            setSeq(frameSeq);
            requestGapResync();
          } else if (frameSeq > lastSeqRef.current) {
            lastSeqRef.current = frameSeq;
            setSeq(frameSeq);
          }
        }
      }

      if (type === 'market:tick') {
        const tickId = typeof data.id === 'string' ? data.id : '';
        if (tickId && seenEventsRef.current.has(tickId)) return;
        if (tickId) rememberEventId(tickId);

        const deltas = Array.isArray(data.deltas) ? (data.deltas as CoinTickDelta[]) : [];
        const stockDeltas = Array.isArray(data.stockDeltas) ? (data.stockDeltas as StockTickDelta[]) : [];
        const nextIndices = Array.isArray(data.indices) ? (data.indices as MarketIndex[]) : [];
        const rawPoolTrade = data.poolTrade ? (data.poolTrade as LiveTrade) : null;
        let poolTrade: LiveTrade | null = null;
        if (rawPoolTrade && !seenEventsRef.current.has(rawPoolTrade.id)) {
          rememberEventId(rawPoolTrade.id);
          poolTrade = rawPoolTrade;
        }
        const rawStockPoolTrade = data.stockPoolTrade ? (data.stockPoolTrade as LiveTrade) : null;
        let stockPoolTrade: LiveTrade | null = null;
        if (rawStockPoolTrade && !seenEventsRef.current.has(rawStockPoolTrade.id)) {
          rememberEventId(rawStockPoolTrade.id);
          stockPoolTrade = rawStockPoolTrade;
        }
        const spotRefsRaw = (data.spotRefs as SpotRefs | undefined) || { ETH: null, BTC: null, SOL: null };

        handlersRef.current.onTick({
          deltas,
          stockDeltas,
          indices: nextIndices,
          orderBooks: (data.orderBooks as Record<string, OrderBookSnapshot>) || {},
          stockOrderBooks: (data.stockOrderBooks as Record<string, OrderBookSnapshot>) || {},
          orderFlow: (data.orderFlow as Record<string, OrderFlowStats>) || {},
          stockOrderFlow: (data.stockOrderFlow as Record<string, OrderFlowStats>) || {},
          ethSpotUSD: typeof data.ethSpotUSD === 'number' ? data.ethSpotUSD : null,
          spotRefs: spotRefsRaw,
          poolTrade,
          stockPoolTrade,
        });
        markTickNow();
        return;
      }

      if (type === 'trade:executed') {
        const trade = data.trade as LiveTrade | undefined;
        if (!trade || seenEventsRef.current.has(trade.id)) return;
        rememberEventId(trade.id);
        handlersRef.current.onTradeExecuted({
          trade,
          coinDelta: data.coinDelta ? (data.coinDelta as CoinTickDelta) : undefined,
          orderBook: data.orderBook ? (data.orderBook as OrderBookSnapshot) : undefined,
          orderFlow: data.orderFlow ? (data.orderFlow as Record<string, OrderFlowStats>) : undefined,
        });
        markTickNow();
        return;
      }

      if (type === 'stock:trade_executed') {
        const trade = data.trade as LiveTrade | undefined;
        if (!trade || seenEventsRef.current.has(trade.id)) return;
        rememberEventId(trade.id);
        handlersRef.current.onStockTradeExecuted({
          trade,
          stockDelta: data.stockDelta ? (data.stockDelta as StockTickDelta) : undefined,
          orderBook: data.orderBook ? (data.orderBook as OrderBookSnapshot) : undefined,
          stockOrderFlow: data.stockOrderFlow ? (data.stockOrderFlow as Record<string, OrderFlowStats>) : undefined,
        });
        markTickNow();
        return;
      }

      if (type === 'orderbook:update') {
        const symbol = typeof data.symbol === 'string' ? data.symbol : '';
        const orderBook = data.orderBook as OrderBookSnapshot | undefined;
        const assetType = data.assetType === 'stock' ? 'stock' : 'coin';
        if (symbol && orderBook) {
          handlersRef.current.onOrderBookUpdate(symbol, orderBook, assetType);
          markTickNow();
        }
        return;
      }

      if (type === 'coin:listed') {
        const coin = data.coin as (Coin & { history?: number[] }) | undefined;
        if (!coin) return;
        handlersRef.current.onCoinListed(
          {
            ...coin,
            history: coin.series?.['1m'] || coin.history || [coin.price],
          },
          data.orderBook ? (data.orderBook as OrderBookSnapshot) : undefined
        );
        return;
      }

      if (type === 'fear:vote_update') {
        if (data.crowdVotes) {
          handlersRef.current.onCrowdVotes(data.crowdVotes as CrowdVotePool);
        }
      }
    };

    processFrameRef.current = processFrame;

    const startSseFallback = () => {
      if (unmountedRef.current || sseRef.current) return;
      if (typeof EventSource === 'undefined') return;
      const { sseUrl } = getRealtimeEndpoints();
      try {
        const es = new EventSource(sseUrl);
        sseRef.current = es;

        es.onopen = () => {
          if (unmountedRef.current) {
            es.close();
            return;
          }
          setTransport('sse');
          setStatus('live');
        };

        es.onmessage = (event) => {
          try {
            const data = JSON.parse(String(event.data)) as Record<string, unknown>;
            processFrame(data);
          } catch {
            // Ignore malformed SSE frames
          }
        };

        es.onerror = () => {
          if (unmountedRef.current) return;
          if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
            setStatus('reconnecting');
          }
        };
      } catch {
        // Ignore EventSource construction errors
      }
    };

    const connectWs = () => {
      if (unmountedRef.current) return;
      const { wsUrl } = getRealtimeEndpoints();

      try {
        const ws = new WebSocket(wsUrl);
        wsRef.current = ws;

        ws.onopen = () => {
          retryDelayRef.current = 1000;
          wsFailCountRef.current = 0;
          closeSse();
          setTransport('ws');
          setStatus('live');
          ws.send(JSON.stringify({ type: 'ping', ts: Date.now() }));

          if (queueRef.current.length > 0) {
            const pending = queueRef.current.splice(0, queueRef.current.length);
            setQueuedCount(0);
            pending.forEach((evt) => {
              try {
                ws.send(JSON.stringify(evt));
              } catch {
                if (queueRef.current.length < MAX_QUEUE_SIZE) {
                  queueRef.current.push(evt);
                  setQueuedCount(queueRef.current.length);
                }
              }
            });
          }

          if (pingTimerRef.current) window.clearInterval(pingTimerRef.current);
          pingTimerRef.current = window.setInterval(() => {
            if (ws.readyState === WebSocket.OPEN) {
              ws.send(JSON.stringify({ type: 'ping', ts: Date.now() }));
            }
          }, 10_000);
        };

        ws.onmessage = (event) => {
          try {
            const data = JSON.parse(String(event.data)) as Record<string, unknown>;
            processFrame(data);
          } catch {
            // Ignore malformed socket frames
          }
        };

        ws.onclose = () => {
          if (pingTimerRef.current) window.clearInterval(pingTimerRef.current);
          if (unmountedRef.current) return;
          wsFailCountRef.current += 1;

          if (wsFailCountRef.current >= SSE_FALLBACK_AFTER_FAILS) {
            startSseFallback();
          } else {
            setStatus('reconnecting');
          }

          const delay = retryDelayRef.current;
          retryDelayRef.current = Math.min(15_000, Math.round(delay * 1.8));
          reconnectTimerRef.current = window.setTimeout(connectWs, delay);
        };

        ws.onerror = () => {
          ws.close();
        };
      } catch {
        wsFailCountRef.current += 1;
        startSseFallback();
        if (!sseRef.current) {
          setStatus('offline');
        }
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState !== 'visible' || unmountedRef.current) return;
      const stale = Date.now() - lastTickAtRef.current > 6_000;
      const ws = wsRef.current;
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'ping', ts: Date.now() }));
        if (stale) {
          ws.send(JSON.stringify({ type: 'sync:request', ts: Date.now() }));
        }
      } else if (stale) {
        void fetchSnapshotFallback();
      }
    };

    const handleOnline = () => {
      if (unmountedRef.current) return;
      const ws = wsRef.current;
      if (!ws || ws.readyState !== WebSocket.OPEN) {
        reconnect();
      } else {
        forceSync();
      }
    };

    const handleOffline = () => {
      if (unmountedRef.current) return;
      setStatus('offline');
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    connectWsFnRef.current = connectWs;
    connectWs();

    return () => {
      unmountedRef.current = true;
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      if (pingTimerRef.current) window.clearInterval(pingTimerRef.current);
      if (reconnectTimerRef.current) window.clearTimeout(reconnectTimerRef.current);
      closeSse();
      wsRef.current?.close();
    };
  }, [closeSse, fetchSnapshotFallback, forceSync, markTickNow, reconnect, rememberEventId, requestGapResync]);

  return {
    status,
    transport,
    activeTraders,
    activeHandles,
    latencyMs,
    lastTickAt,
    queuedCount,
    seq,
    resyncCount,
    clockOffsetMs,
    sendEvent,
    reconnect,
    forceSync,
  };
}
