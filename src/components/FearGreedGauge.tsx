import React, { useEffect, useRef } from 'react';
import * as d3 from 'd3';
import { Coin, CrowdVotePool } from '../types';
import { Flame } from 'lucide-react';

interface FearGreedGaugeProps {
  coins: Coin[];
  totalVolume?: number;
  crowdVotes?: CrowdVotePool;
  onOpenFearVoteModal: () => void;
}

export const FearGreedGauge: React.FC<FearGreedGaugeProps> = ({
  coins,
  totalVolume: propTotalVolume,
  crowdVotes,
  onOpenFearVoteModal,
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const needleRef = useRef<d3.Selection<SVGPolygonElement, unknown, null, undefined> | null>(null);

  // 1. Compute real-time Market Sentiment (0-100) from overall trading volume & price volatility
  const totalVolume = propTotalVolume ?? coins.reduce((sum, c) => sum + c.volume, 0);
  const avgChange24h =
    coins.length > 0 ? coins.reduce((sum, c) => sum + c.change24h, 0) / coins.length : 0;

  // Combine 24h % swings and intra-history dispersion across all listed tokens
  const avgVolatility =
    coins.length > 0
      ? coins.reduce((sum, c) => {
          const absChange = Math.abs(c.change24h);
          const hist = c.history;
          if (hist.length < 2) return sum + absChange;
          const min = Math.min(...hist);
          const max = Math.max(...hist);
          const spreadPct = min > 0 ? ((max - min) / min) * 100 : 0;
          return sum + absChange * 0.6 + spreadPct * 0.4;
        }, 0) / coins.length
      : 0;

  // Volume momentum normalized relative to baseline per listed coin
  const baselineVolume = Math.max(100000, coins.length * 65000);
  const volumeRatio = totalVolume / baselineVolume;
  const volumeScore = Math.max(-18, Math.min(24, (volumeRatio - 1) * 28));

  // Volatility drag pulls score down when swings get chaotic, unless directional trend is strongly bullish
  const volatilityDrag = Math.min(22, avgVolatility * 1.45);
  const directionalPush = Math.max(-32, Math.min(32, avgChange24h * 3.1));

  let sentimentScore = Math.round(50 + directionalPush + volumeScore - volatilityDrag * 0.45);
  sentimentScore = Math.min(100, Math.max(0, sentimentScore));

  // Sentiment classification
  let sentimentLabel = 'Neutral';
  let textClass = 'text-amber-400';

  if (sentimentScore <= 20) {
    sentimentLabel = 'Extreme Fear';
    textClass = 'text-red-500';
  } else if (sentimentScore <= 40) {
    sentimentLabel = 'Fear';
    textClass = 'text-orange-400';
  } else if (sentimentScore <= 60) {
    sentimentLabel = 'Neutral';
    textClass = 'text-amber-400';
  } else if (sentimentScore <= 80) {
    sentimentLabel = 'Greed';
    textClass = 'text-emerald-400';
  } else {
    sentimentLabel = 'Extreme Greed';
    textClass = 'text-emerald-300';
  }

  // 2. Initialize static D3 radial arc scaffold once
  useEffect(() => {
    if (!svgRef.current) return;

    const svg = d3.select(svgRef.current);
    svg.selectAll('*').remove();

    const width = 320;
    const height = 180;
    const radius = Math.min(width, height * 2) / 2 - 14;
    const innerRadius = radius - 26;
    const minAngle = -Math.PI / 2;

    const g = svg
      .attr('viewBox', `0 0 ${width} ${height}`)
      .append('g')
      .attr('transform', `translate(${width / 2}, ${height - 16})`);

    const categories = [
      { label: 'Extreme Fear', color: '#dc2626', start: 0, end: 20 },
      { label: 'Fear', color: '#f97316', start: 20, end: 40 },
      { label: 'Neutral', color: '#f59e0b', start: 40, end: 60 },
      { label: 'Greed', color: '#34d399', start: 60, end: 80 },
      { label: 'Extreme Greed', color: '#10b981', start: 80, end: 100 },
    ];

    const arcGenerator = d3
      .arc<d3.DefaultArcObject>()
      .innerRadius(innerRadius)
      .outerRadius(radius)
      .cornerRadius(4)
      .padAngle(0.025);

    categories.forEach((cat) => {
      const startAngle = minAngle + (cat.start / 100) * Math.PI;
      const endAngle = minAngle + (cat.end / 100) * Math.PI;
      g.append('path')
        .attr(
          'd',
          arcGenerator({
            startAngle,
            endAngle,
            innerRadius,
            outerRadius: radius,
          }) ?? ''
        )
        .attr('fill', cat.color)
        .attr('opacity', 0.88);
    });

    // Numeric scale ticks
    [0, 25, 50, 75, 100].forEach((tick) => {
      const angle = minAngle + (tick / 100) * Math.PI;
      const tickRadius = radius + 11;
      const x = Math.cos(angle - Math.PI / 2) * tickRadius;
      const y = Math.sin(angle - Math.PI / 2) * tickRadius;

      g.append('text')
        .attr('x', x)
        .attr('y', y)
        .attr('text-anchor', 'middle')
        .attr('alignment-baseline', 'middle')
        .attr('fill', '#94a3b8')
        .attr('font-size', '10px')
        .attr('font-family', 'JetBrains Mono, monospace')
        .text(tick);
    });

    const needleGroup = g.append('g').attr('class', 'needle-group');

    const needlePoly = needleGroup
      .append('polygon')
      .attr('points', `-3.5,0 3.5,0 0,${-innerRadius + 8}`)
      .attr('fill', '#ffffff')
      .attr('transform', 'rotate(0)');

    needleGroup
      .append('circle')
      .attr('cx', 0)
      .attr('cy', 0)
      .attr('r', 8)
      .attr('fill', '#f8fafc')
      .attr('stroke', '#0f172a')
      .attr('stroke-width', 2.5);

    needleRef.current = needlePoly;
  }, []);

  // 3. Smoothly sweep needle via D3 whenever volume or volatility updates
  useEffect(() => {
    if (!needleRef.current) return;
    const targetDegree = -90 + (sentimentScore / 100) * 180;
    needleRef.current
      .transition()
      .duration(750)
      .ease(d3.easeCubicOut)
      .attr('transform', `rotate(${targetDegree})`);
  }, [sentimentScore]);

  return (
    <div className="bg-[#11151c] rounded-xl p-5 border border-[#242c38] space-y-4 h-full flex flex-col justify-between">
      <div className="flex items-center justify-between gap-2 border-b border-[#242c38] pb-3">
        <div className="min-w-0">
          <h3 className="font-semibold text-white text-sm truncate">Sentiment Index</h3>
          <p className="text-[11px] text-slate-500 truncate">Volume & volatility · {coins.length} pairs</p>
        </div>

        <button
          type="button"
          onClick={onOpenFearVoteModal}
          className="px-3 py-1.5 bg-red-600 hover:bg-red-700 text-white rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
        >
          <Flame className="w-3.5 h-3.5" /> Vote
        </button>
      </div>

      {/* Gauge Visual */}
      <div className="flex flex-col items-center justify-center pt-1">
        <svg ref={svgRef} className="w-full max-w-[260px] h-auto overflow-visible" />
        <div className="text-center -mt-3">
          <div className="text-3xl font-mono tabular-nums font-semibold text-white tracking-tight">
            {sentimentScore} <span className="text-xs font-normal text-slate-500">/ 100</span>
          </div>
          <div className={`text-xs font-medium mt-0.5 ${textClass}`}>
            {sentimentLabel}
          </div>
        </div>
      </div>

      {/* Driver Metrics */}
      <div className="bg-[#090b0f] p-3.5 rounded-lg border border-[#242c38]/80 space-y-1.5 text-xs font-mono tabular-nums">
        <div className="flex justify-between text-slate-400">
          <span className="font-sans">Avg Volatility</span>
          <span className="text-slate-100">{avgVolatility.toFixed(2)}%</span>
        </div>
        <div className="flex justify-between text-slate-400">
          <span className="font-sans">24h Total Volume</span>
          <span className="text-emerald-400">${Math.round(totalVolume).toLocaleString()}</span>
        </div>
        <div className="flex justify-between text-slate-400">
          <span className="font-sans">Avg Price Trend</span>
          <span className={avgChange24h >= 0 ? 'text-emerald-400' : 'text-red-400'}>
            {avgChange24h >= 0 ? '+' : ''}{avgChange24h.toFixed(2)}%
          </span>
        </div>
        <div className="flex justify-between text-slate-400">
          <span className="font-sans">Volume Momentum</span>
          <span className={volumeScore >= 0 ? 'text-emerald-400' : 'text-amber-400'}>
            {volumeScore >= 0 ? '+' : ''}{volumeScore.toFixed(1)} pts
          </span>
        </div>

        {crowdVotes && crowdVotes.pumpIT + crowdVotes.crashIT > 0 && (() => {
          const total = crowdVotes.pumpIT + crowdVotes.crashIT;
          const pumpPct = Math.round((crowdVotes.pumpIT / total) * 100);
          return (
            <div className="pt-2.5 mt-1 border-t border-[#242c38] space-y-1.5 font-sans">
              <div className="flex justify-between text-[11px] text-slate-400">
                <span>Live Crowd Pool · {crowdVotes.voters} votes</span>
                <span className="font-mono tabular-nums text-emerald-400">{pumpPct}% Pump</span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-red-600/60 overflow-hidden">
                <div
                  className="h-full bg-emerald-500 transition-all duration-500"
                  style={{ width: `${pumpPct}%` }}
                />
              </div>
            </div>
          );
        })()}
      </div>
    </div>
  );
};
