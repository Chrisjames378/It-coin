import React, { useEffect, useRef } from 'react';
import * as d3 from 'd3';
import { Coin } from '../types';
import { Flame, ShieldAlert, TrendingUp, Activity, Compass } from 'lucide-react';

interface FearGreedGaugeProps {
  coins: Coin[];
  totalVolume?: number;
  onOpenFearVoteModal: () => void;
}

export const FearGreedGauge: React.FC<FearGreedGaugeProps> = ({ coins, onOpenFearVoteModal }) => {
  const svgRef = useRef<SVGSVGElement | null>(null);

  // 1. Calculate Market Sentiment Index (0-100) based on volatility & volume
  const totalVolume = coins.reduce((sum, c) => sum + c.volume, 0);
  const avgChange24h = coins.length > 0 
    ? coins.reduce((sum, c) => sum + c.change24h, 0) / coins.length 
    : 0;

  const avgVolatility = coins.length > 0
    ? coins.reduce((sum, c) => sum + Math.abs(c.change24h), 0) / coins.length
    : 0;

  // Formula: Base 50 + directional price change (± 30) + volume momentum shift
  let sentimentScore = Math.round(50 + (avgChange24h * 2.8) + (avgVolatility * 0.8));
  sentimentScore = Math.min(100, Math.max(0, sentimentScore));

  // Determine sentiment classification label & color
  let sentimentLabel = 'Neutral';
  let sentimentColor = '#f59e0b'; // Amber
  let textClass = 'text-amber-400';

  if (sentimentScore <= 20) {
    sentimentLabel = 'Extreme Fear';
    sentimentColor = '#dc2626'; // Deep Red
    textClass = 'text-red-500';
  } else if (sentimentScore <= 40) {
    sentimentLabel = 'Fear';
    sentimentColor = '#f97316'; // Orange
    textClass = 'text-orange-400';
  } else if (sentimentScore <= 60) {
    sentimentLabel = 'Neutral';
    sentimentColor = '#f59e0b'; // Amber
    textClass = 'text-amber-400';
  } else if (sentimentScore <= 80) {
    sentimentLabel = 'Greed';
    sentimentColor = '#34d399'; // Emerald
    textClass = 'text-emerald-400';
  } else {
    sentimentLabel = 'Extreme Greed';
    sentimentColor = '#10b981'; // Vibrant Green
    textClass = 'text-emerald-400';
  }

  // 2. Render D3 Gauge Visualization
  useEffect(() => {
    if (!svgRef.current) return;

    const svg = d3.select(svgRef.current);
    svg.selectAll('*').remove(); // Clear previous renders

    const width = 320;
    const height = 180;
    const radius = Math.min(width, height * 2) / 2 - 10;
    const innerRadius = radius - 26;

    const g = svg
      .attr('viewBox', `0 0 ${width} ${height}`)
      .append('g')
      .attr('transform', `translate(${width / 2}, ${height - 15})`);

    // Angles: -90deg to +90deg (semi-circle)
    const minAngle = -Math.PI / 2;
    const maxAngle = Math.PI / 2;

    // Define 5 gauge slices
    const categories = [
      { label: 'Extreme Fear', color: '#dc2626', start: 0, end: 20 },
      { label: 'Fear', color: '#f97316', start: 20, end: 40 },
      { label: 'Neutral', color: '#f59e0b', start: 40, end: 60 },
      { label: 'Greed', color: '#34d399', start: 60, end: 80 },
      { label: 'Extreme Greed', color: '#10b981', start: 80, end: 100 },
    ];

    const arcGenerator = d3.arc()
      .innerRadius(innerRadius)
      .outerRadius(radius)
      .cornerRadius(4);

    // Draw background tracks & slices
    categories.forEach((cat) => {
      const startAngle = minAngle + (cat.start / 100) * Math.PI;
      const endAngle = minAngle + (cat.end / 100) * Math.PI;

      g.append('path')
        .attr('d', arcGenerator({
          startAngle,
          endAngle,
          innerRadius,
          outerRadius: radius,
        }) as string)
        .attr('fill', cat.color)
        .attr('opacity', 0.85)
        .attr('class', 'transition-all duration-300 hover:opacity-100');
    });

    // Draw scale ticks & numeric labels around the arc
    const tickValues = [0, 25, 50, 75, 100];
    tickValues.forEach((tick) => {
      const angle = minAngle + (tick / 100) * Math.PI;
      const tickRadius = radius + 6;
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

    // Compute target needle angle based on score
    const targetAngle = minAngle + (sentimentScore / 100) * Math.PI;

    // Draw needle shadow
    const needleGroup = g.append('g').attr('class', 'needle-group');

    // Pivot center circle
    needleGroup.append('circle')
      .attr('cx', 0)
      .attr('cy', 0)
      .attr('r', 8)
      .attr('fill', '#ffffff')
      .attr('stroke', '#1e293b')
      .attr('stroke-width', 2);

    // Initial needle position (pointing straight left)
    const needlePath = needleGroup.append('polygon')
      .attr('points', `-3,0 3,0 0,${-innerRadius + 6}`)
      .attr('fill', '#ffffff')
      .attr('transform', `rotate(${(minAngle * 180) / Math.PI + 90})`);

    // D3 transition for smooth needle sweep
    const targetDegree = (targetAngle * 180) / Math.PI + 90;
    needlePath.transition()
      .duration(1200)
      .ease(d3.easeCubicOut)
      .attr('transform', `rotate(${targetDegree})`);

  }, [sentimentScore]);

  return (
    <div className="bg-[#151b22] rounded-2xl p-5 border border-[#30363d] space-y-4 shadow-xl">
      
      {/* Title & Staking Trigger */}
      <div className="flex items-center justify-between border-b border-[#30363d] pb-3">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-red-600/20 border border-red-600/40 flex items-center justify-center text-red-500 font-bold">
            <Activity className="w-4 h-4 animate-pulse" />
          </div>
          <div>
            <h3 className="font-bold text-white text-sm">Real-Time D3 Fear & Greed Index</h3>
            <p className="text-[11px] text-slate-400">Fluctuates via live token volume & volatility</p>
          </div>
        </div>

        <button
          onClick={onOpenFearVoteModal}
          className="px-3 py-1.5 bg-red-600 hover:bg-red-700 text-white rounded-lg text-xs font-semibold shadow transition flex items-center gap-1.5"
        >
          <Flame className="w-3.5 h-3.5" /> Stake Fear Vote
        </button>
      </div>

      {/* Main D3 Gauge & Center Analytics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
        
        {/* SVG Container */}
        <div className="flex flex-col items-center justify-center relative pt-2">
          <svg ref={svgRef} className="w-full max-w-[280px] h-auto overflow-visible"></svg>
          
          <div className="text-center -mt-4">
            <div className="text-3xl font-mono font-bold text-white tracking-tight">
              {sentimentScore} <span className="text-xs font-normal text-slate-400">/ 100</span>
            </div>
            <div className={`text-xs font-bold uppercase tracking-wider mt-0.5 ${textClass}`}>
              {sentimentLabel}
            </div>
          </div>
        </div>

        {/* Analytics Breakdown */}
        <div className="bg-[#0b0e14] p-4 rounded-xl border border-[#30363d] space-y-2.5 text-xs font-mono">
          <div className="flex justify-between text-slate-400">
            <span>Market Volatility:</span>
            <span className="text-white font-bold">{avgVolatility.toFixed(2)}%</span>
          </div>

          <div className="flex justify-between text-slate-400">
            <span>24h Ecosystem Volume:</span>
            <span className="text-emerald-400 font-bold">${totalVolume.toLocaleString()}</span>
          </div>

          <div className="flex justify-between text-slate-400">
            <span>24h Price Direction:</span>
            <span className={avgChange24h >= 0 ? 'text-emerald-400 font-bold' : 'text-red-500 font-bold'}>
              {avgChange24h >= 0 ? '+' : ''}{avgChange24h.toFixed(2)}%
            </span>
          </div>

          <div className="pt-2 border-t border-[#30363d] flex items-center justify-between text-[11px] text-slate-400 font-sans">
            <span className="flex items-center gap-1 text-slate-300">
              <Compass className="w-3.5 h-3.5 text-amber-400" /> D3 Radial Arc Gauge
            </span>
            <span className="text-emerald-400 font-mono font-semibold">Live Updating</span>
          </div>
        </div>

      </div>

    </div>
  );
};
