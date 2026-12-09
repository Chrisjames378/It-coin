import React from 'react';
import { ExternalLink, Link2, Radio, ShieldCheck, Wallet } from 'lucide-react';
import { ItTokenState } from '../lib/web3';

interface OnChainStatusProps { state: ItTokenState; walletAddress?: string | null; }

const short = (value?: string) => value ? `${value.slice(0, 6)}…${value.slice(-4)}` : 'Not connected';
const money = (value?: number) => value == null || !Number.isFinite(value) ? '—' : `$${value.toLocaleString('en-US', { maximumFractionDigits: value < 1 ? 6 : 2 })}`;

export const OnChainStatus: React.FC<OnChainStatusProps> = ({ state, walletAddress }) => {
  const live = state.configured && !state.error && state.updatedAt;
  return <section className="surface-card p-4 md:p-5 mb-6">
    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
      <div className="flex items-start gap-3"><div className={`icon-tile ${live ? 'bg-emerald-400/10 text-emerald-300' : 'bg-amber-400/10 text-amber-200'}`}><Radio className="w-5 h-5" /></div><div><div className="flex flex-wrap items-center gap-2"><p className="section-title">$IT on-chain status</p><span className={`text-[10px] uppercase tracking-wider rounded-full px-2 py-1 border ${live ? 'text-emerald-300 bg-emerald-400/10 border-emerald-400/20' : 'text-amber-200 bg-amber-400/10 border-amber-400/20'}`}>{live ? 'Live contract reads' : 'Setup required'}</span></div><p className="text-xs text-slate-500 mt-1">{state.error || (state.configured ? 'Contract metadata is being read from the configured RPC.' : 'Add a contract address and RPC URL to turn the protocol token on.')}</p></div></div>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs min-w-0 lg:min-w-[520px]"><div><span className="text-slate-500 block">Wallet balance</span><span className="font-mono text-white">{state.walletBalance == null ? 'Connect wallet' : `${state.walletBalance.toLocaleString(undefined, { maximumFractionDigits: 4 })} IT`}</span></div><div><span className="text-slate-500 block">Live price</span><span className="font-mono text-white">{money(state.priceUsd)}</span></div><div><span className="text-slate-500 block">Liquidity</span><span className="font-mono text-white">{money(state.liquidityUsd)}</span></div><div><span className="text-slate-500 block">Network</span><span className="font-mono text-emerald-300">{state.chainId || '—'}</span></div></div>
    </div>
    <div className="mt-4 pt-3 border-t border-white/10 flex flex-wrap items-center gap-x-5 gap-y-2 text-[11px] text-slate-500"><span className="flex items-center gap-1.5"><Wallet className="w-3.5 h-3.5" /> {short(walletAddress || undefined)}</span>{state.address && <span className="flex items-center gap-1.5"><Link2 className="w-3.5 h-3.5" /> Contract {short(state.address)}</span>}{state.source && <span className="flex items-center gap-1.5"><ShieldCheck className="w-3.5 h-3.5 text-emerald-400" /> {state.source}</span>}{state.pairUrl && <><a href={state.pairUrl} target="_blank" rel="noreferrer" className="ml-auto text-emerald-300 hover:text-emerald-200 flex items-center gap-1">View market <ExternalLink className="w-3 h-3" /></a><a href={state.pairUrl} target="_blank" rel="noreferrer" className="text-sky-300 hover:text-sky-200 flex items-center gap-1">Buy on DEX <ExternalLink className="w-3 h-3" /></a></>}</div>
  </section>;
};
