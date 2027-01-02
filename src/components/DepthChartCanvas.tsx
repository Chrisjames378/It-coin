import React, { useEffect, useMemo, useRef, useState } from 'react';
import { OrderBookSnapshot } from '../types';

interface DepthPoint {
  side: 'bid' | 'ask';
  price: number;
  cumSize: number;
  cumUSD: number;
  hasRestingOrder?: boolean;
}

interface DepthChartCanvasProps {
  orderBook: OrderBookSnapshot;
  midPrice: number;
  symbol: string;
}

export const DepthChartCanvas: React.FC<DepthChartCanvasProps> = ({
  orderBook,
  midPrice,
  symbol,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [hoverPoint, setHoverPoint] = useState<{ point: DepthPoint; x: number; y: number } | null>(null);
  const [resizeTick, setResizeTick] = useState<number>(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => setResizeTick((t) => t + 1));
    ro.observe(canvas);
    return () => ro.disconnect();
  }, []);

  const fmtPrice = (val: number) => val.toFixed(val < 1 ? 4 : 2);

  const { bidPoints, askPoints, maxCumSize, minPrice, maxPrice } = useMemo(() => {
    // Bids come descending from server (best bid first). Accumulate from best bid outward, then reverse left->right.
    const sortedBids = [...orderBook.bids].sort((a, b) => b.price - a.price);
    let bidSum = 0;
    let bidUsdSum = 0;
    const bidsAccum: DepthPoint[] = sortedBids.map((b) => {
      bidSum += b.size;
      bidUsdSum += b.totalUSD;
      return {
        side: 'bid',
        price: b.price,
        cumSize: bidSum,
        cumUSD: bidUsdSum,
        hasRestingOrder: b.hasRestingOrder,
      };
    });
    const bidPts = bidsAccum.reverse();

    // Asks come descending from server; sort ascending (best ask first) and accumulate outward right.
    const sortedAsks = [...orderBook.asks].sort((a, b) => a.price - b.price);
    let askSum = 0;
    let askUsdSum = 0;
    const askPts: DepthPoint[] = sortedAsks.map((a) => {
      askSum += a.size;
      askUsdSum += a.totalUSD;
      return {
        side: 'ask',
        price: a.price,
        cumSize: askSum,
        cumUSD: askUsdSum,
        hasRestingOrder: a.hasRestingOrder,
      };
    });

    const allPrices = [...bidPts.map((p) => p.price), ...askPts.map((p) => p.price), midPrice];
    const minP = Math.min(...allPrices);
    const maxP = Math.max(...allPrices);
    const maxC = Math.max(1, bidSum, askSum);

    return {
      bidPoints: bidPts,
      askPoints: askPts,
      maxCumSize: maxC * 1.12,
      minPrice: minP,
      maxPrice: maxP === minP ? minP * 1.02 : maxP,
    };
  }, [orderBook.bids, orderBook.asks, midPrice]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || (bidPoints.length === 0 && askPoints.length === 0)) return;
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
    const padLeft = 14;
    const padRight = 64;
    const padTop = 26;
    const padBottom = 26;
    const plotW = w - padLeft - padRight;
    const plotH = h - padTop - padBottom;

    ctx.clearRect(0, 0, w, h);

    const priceRange = Math.max(0.0001, maxPrice - minPrice);
    const xFor = (price: number) => padLeft + ((price - minPrice) / priceRange) * plotW;
    const yFor = (size: number) => padTop + plotH - (size / maxCumSize) * plotH;

    // Horizontal grid lines + right axis size labels
    ctx.font = '10px "JetBrains Mono", monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const steps = 4;
    for (let i = 0; i <= steps; i++) {
      const val = (maxCumSize / steps) * i;
      const y = yFor(val);
      ctx.strokeStyle = 'rgba(36, 44, 56, 0.7)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(padLeft, y);
      ctx.lineTo(padLeft + plotW, y);
      ctx.stroke();

      ctx.fillStyle = '#7c8ba1';
      ctx.fillText(val >= 1000 ? `${(val / 1000).toFixed(1)}k` : val.toFixed(0), padLeft + plotW + 8, y);
    }

    // Bid cumulative wall (emerald step area)
    if (bidPoints.length > 0) {
      const bidGrad = ctx.createLinearGradient(0, padTop, 0, padTop + plotH);
      bidGrad.addColorStop(0, 'rgba(16, 185, 129, 0.34)');
      bidGrad.addColorStop(1, 'rgba(16, 185, 129, 0.04)');

      ctx.beginPath();
      ctx.moveTo(xFor(bidPoints[0].price), padTop + plotH);
      bidPoints.forEach((p, idx) => {
        const x = xFor(p.price);
        const y = yFor(p.cumSize);
        if (idx === 0) {
          ctx.lineTo(x, y);
        } else {
          ctx.lineTo(x, yFor(bidPoints[idx - 1].cumSize));
          ctx.lineTo(x, y);
        }
      });
      const lastBidX = xFor(bidPoints[bidPoints.length - 1].price);
      ctx.lineTo(lastBidX, padTop + plotH);
      ctx.closePath();
      ctx.fillStyle = bidGrad;
      ctx.fill();

      ctx.beginPath();
      bidPoints.forEach((p, idx) => {
        const x = xFor(p.price);
        const y = yFor(p.cumSize);
        if (idx === 0) ctx.moveTo(x, y);
        else {
          ctx.lineTo(x, yFor(bidPoints[idx - 1].cumSize));
          ctx.lineTo(x, y);
        }
      });
      ctx.strokeStyle = '#10b981';
      ctx.lineWidth = 2;
      ctx.stroke();

      bidPoints.forEach((p) => {
        if (!p.hasRestingOrder) return;
        ctx.beginPath();
        ctx.arc(xFor(p.price), yFor(p.cumSize), 3.5, 0, Math.PI * 2);
        ctx.fillStyle = '#fbbf24';
        ctx.fill();
      });
    }

    // Ask cumulative wall (crimson step area)
    if (askPoints.length > 0) {
      const askGrad = ctx.createLinearGradient(0, padTop, 0, padTop + plotH);
      askGrad.addColorStop(0, 'rgba(220, 38, 38, 0.34)');
      askGrad.addColorStop(1, 'rgba(220, 38, 38, 0.04)');

      ctx.beginPath();
      const firstAskX = xFor(askPoints[0].price);
      ctx.moveTo(firstAskX, padTop + plotH);
      askPoints.forEach((p, idx) => {
        const x = xFor(p.price);
        const y = yFor(p.cumSize);
        if (idx === 0) {
          ctx.lineTo(x, y);
        } else {
          ctx.lineTo(x, yFor(askPoints[idx - 1].cumSize));
          ctx.lineTo(x, y);
        }
      });
      ctx.lineTo(xFor(askPoints[askPoints.length - 1].price), padTop + plotH);
      ctx.closePath();
      ctx.fillStyle = askGrad;
      ctx.fill();

      ctx.beginPath();
      askPoints.forEach((p, idx) => {
        const x = xFor(p.price);
        const y = yFor(p.cumSize);
        if (idx === 0) ctx.moveTo(x, y);
        else {
          ctx.lineTo(x, yFor(askPoints[idx - 1].cumSize));
          ctx.lineTo(x, y);
        }
      });
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 2;
      ctx.stroke();

      askPoints.forEach((p) => {
        if (!p.hasRestingOrder) return;
        ctx.beginPath();
        ctx.arc(xFor(p.price), yFor(p.cumSize), 3.5, 0, Math.PI * 2);
        ctx.fillStyle = '#fbbf24';
        ctx.fill();
      });
    }

    // Mid-price vertical marker
    const midX = xFor(midPrice);
    ctx.beginPath();
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
    ctx.setLineDash([3, 3]);
    ctx.lineWidth = 1;
    ctx.moveTo(midX, padTop);
    ctx.lineTo(midX, padTop + plotH);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = '#e2e8f0';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText(`Mid $${fmtPrice(midPrice)} · ${orderBook.spreadBps.toFixed(1)} bps`, midX, padTop - 7);

    // Sparse price ticks along bottom
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#64748b';
    const xTicks = 5;
    for (let i = 0; i <= xTicks; i++) {
      const p = minPrice + (priceRange / xTicks) * i;
      ctx.textAlign = i === 0 ? 'left' : i === xTicks ? 'right' : 'center';
      ctx.fillText(`$${fmtPrice(p)}`, xFor(p), padTop + plotH + 8);
    }

    // Hover crosshair marker
    if (hoverPoint) {
      const hx = xFor(hoverPoint.point.price);
      const hy = yFor(hoverPoint.point.cumSize);
      ctx.beginPath();
      ctx.strokeStyle = 'rgba(226, 232, 240, 0.35)';
      ctx.lineWidth = 1;
      ctx.moveTo(hx, padTop);
      ctx.lineTo(hx, padTop + plotH);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(hx, hy, 4, 0, Math.PI * 2);
      ctx.fillStyle = hoverPoint.point.side === 'bid' ? '#10b981' : '#ef4444';
      ctx.fill();
      ctx.strokeStyle = '#090b0f';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }, [bidPoints, askPoints, maxCumSize, minPrice, maxPrice, midPrice, orderBook.spreadBps, hoverPoint, resizeTick]);

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    const allPts = [...bidPoints, ...askPoints];
    if (!canvas || allPts.length === 0) return;

    const rect = canvas.getBoundingClientRect();
    const padLeft = 14;
    const padRight = 64;
    const plotW = rect.width - padLeft - padRight;
    const relX = e.clientX - rect.left;

    if (relX < padLeft || relX > padLeft + plotW) {
      setHoverPoint(null);
      return;
    }

    const priceRange = Math.max(0.0001, maxPrice - minPrice);
    const cursorPrice = minPrice + ((relX - padLeft) / plotW) * priceRange;

    let nearest = allPts[0];
    let bestDist = Math.abs(nearest.price - cursorPrice);
    for (const pt of allPts) {
      const d = Math.abs(pt.price - cursorPrice);
      if (d < bestDist) {
        bestDist = d;
        nearest = pt;
      }
    }

    setHoverPoint({
      point: nearest,
      x: Math.min(rect.width - 190, Math.max(8, relX + 10)),
      y: Math.max(10, e.clientY - rect.top - 58),
    });
  };

  return (
    <div className="relative w-full h-full">
      <canvas
        ref={canvasRef}
        onMouseMove={handleMouseMove}
        onMouseLeave={() => setHoverPoint(null)}
        className="w-full h-full block cursor-crosshair"
      />
      {hoverPoint && (
        <div
          className="pointer-events-none absolute bg-[#11151c]/95 border border-[#3b4658] rounded-lg px-2.5 py-2 text-[11px] font-mono tabular-nums text-slate-200 shadow-lg"
          style={{ left: hoverPoint.x, top: hoverPoint.y }}
        >
          <div className={hoverPoint.point.side === 'bid' ? 'text-emerald-400 font-semibold' : 'text-red-400 font-semibold'}>
            {hoverPoint.point.side === 'bid' ? 'Bid Wall' : 'Ask Wall'} · ${fmtPrice(hoverPoint.point.price)}
          </div>
          <div>
            Cum: {hoverPoint.point.cumSize.toLocaleString('en-US', { maximumFractionDigits: 1 })} {symbol}
          </div>
          <div>
            USD: ${hoverPoint.point.cumUSD.toLocaleString('en-US', { maximumFractionDigits: 0 })}
          </div>
        </div>
      )}
    </div>
  );
};
