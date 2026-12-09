import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, BarChart3, Bot, CheckCircle2, Copy, ExternalLink, ShieldCheck, Wallet } from 'lucide-react';

const API_URL = ((import.meta.env.VITE_API_URL as string | undefined) || (import.meta.env.VITE_RELAYER_URL as string | undefined) || '').replace(/\/$/, '');
const TOKEN_ADDRESS = (import.meta.env.VITE_IT_TOKEN_ADDRESS as string | undefined)?.trim();
const ONRAMP_URL = (import.meta.env.VITE_ONRAMP_URL as string | undefined)?.trim() || 'https://www.coinbase.com/buy';

type Market = { priceUsd?: number; change24h?: number; liquidityUsd?: number; pairUrl?: string; source?: string; updatedAt?: number };

export const AdvertisingLanding: React.FC = () => {
  const [market, setMarket] = useState<Market>({});
  const [updatedAt, setUpdatedAt] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);
  const shareUrl = typeof window === 'undefined' ? '/advertise' : window.location.href;
  const contractLabel = TOKEN_ADDRESS && /^0x[a-f-f0-9]{40}$/i.test(TOKEN_ADDRESS) ? `${TOKEN_ADDRESS.slice(0, 6)}…${TOKEN_ADDRESS.slice(-4)}` : 'Contract pending verification';

  useEffect(() => {
    document.title = 'IT Coin | Live Web3 utility platform';
    const description = 'Explore IT Coin with live market data, self-custody wallet access, gasless permit support, subscriptions, and AI-assisted Web3 operations.';
    let tag = document.querySelector('meta[name="description"]');
    if (!tag) { tag = document.createElement('meta'); tag.setAttribute('name', 'description'); document.head.appendChild(tag); }
    tag.setAttribute('content', description);
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const campaign = Object.fromEntries(['utm_source', 'utm_medium', 'utm_campaign', 'ref'].map((key) => [key, params.get(key)]).filter((entry): entry is [string, string] => Boolean(entry[1])));
    if (Object.keys(campaign).length) sessionStorage.setItem('it_coin_campaign', JSON.stringify(campaign));
    let cancelled = false;
    const refresh = async () => {
      try {
        const response = await fetch(API_URL ? `${API_URL}/api/market/it` : `https://api.dexscreener.com/latest/dex/tokens/${TOKEN_ADDRESS || ''}`);
        if (!response.ok) throw new Error('Market feed unavailable');
        const payload = await response.json();
        const data = payload.data || (payload.pairs || []).sort((a: { liquidity?: { usd?: number } }, b: { liquidity?: { usd?: number } }) => Number(b.liquidity?.usd || 0) - Number(a.liquidity?.usd || 0))[0];
        if (cancelled || !data) return;
        const quote = payload.data ? data : { priceUsd: data.priceUsd, priceChange: data.priceChange, liquidity: data.liquidity, url: data.url, dexId: data.dexId };
        setMarket({ priceUsd: Number(quote.priceUsd), change24h: Number(quote.change24h ?? quote.priceChange?.h24 ?? 0), liquidityUsd: Number(quote.liquidityUsd ?? quote.liquidity?.usd ?? 0), pairUrl: quote.pairUrl || quote.url, source: quote.source || `DexScreener · ${quote.dexId || 'market pair'}`, updatedAt: Date.now() });
        setUpdatedAt(Date.now());
      } catch { if (!cancelled) setUpdatedAt(null); }
    };
    refresh();
    const interval = window.setInterval(refresh, 30000);
    return () => { cancelled = true; window.clearInterval(interval); };
  }, []);

  const purchaseUrl = useMemo(() => {
    try {
      const url = new URL(ONRAMP_URL);
      url.searchParams.set('utm_source', 'itcoin_advertise');
      url.searchParams.set('utm_medium', 'web3_landing');
      return url.toString();
    } catch { return ONRAMP_URL; }
  }, []);

  const copyShareLink = async () => {
    await navigator.clipboard?.writeText(shareUrl);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const goToApp = () => { window.location.href = '/'; };

  return <main className="min-h-screen overflow-hidden bg-[#070a0e] text-white">
    <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_15%_10%,rgba(167,139,250,0.18),transparent_32%),radial-gradient(circle_at_90%_20%,rgba(52,211,153,0.12),transparent_28%)]" />
    <nav className="relative mx-auto flex max-w-7xl items-center justify-between px-5 py-5 sm:px-8"><a href="/advertise" className="font-mono text-sm font-bold tracking-[0.22em] text-violet-200">IT / COIN</a><div className="flex items-center gap-3"><button onClick={copyShareLink} className="hidden items-center gap-2 rounded-xl border border-white/10 px-3 py-2 text-xs text-slate-300 transition hover:border-violet-300/50 sm:flex">{copied ? <CheckCircle2 className="h-4 w-4 text-emerald-300" /> : <Copy className="h-4 w-4" />}{copied ? 'Link copied' : 'Share campaign'}</button><button onClick={goToApp} className="rounded-xl bg-white px-4 py-2 text-xs font-bold text-slate-950 transition hover:bg-violet-200">Open platform</button></div></nav>
    <section className="relative mx-auto grid max-w-7xl gap-12 px-5 pb-16 pt-12 sm:px-8 lg:grid-cols-[1.1fr_0.9fr] lg:items-center lg:pt-24">
      <div><p className="mb-5 inline-flex items-center gap-2 rounded-full border border-emerald-300/20 bg-emerald-300/10 px-3 py-1.5 text-xs font-semibold text-emerald-200"><span className="h-2 w-2 animate-pulse rounded-full bg-emerald-300" /> Live Web3 platform</p><h1 className="max-w-3xl text-5xl font-bold leading-[1.02] tracking-tight sm:text-7xl">Move from crypto interest to <span className="text-violet-300">verified utility.</span></h1><p className="mt-6 max-w-2xl text-lg leading-8 text-slate-300">IT Coin brings live market context, self-custody wallet access, gasless permit support, PayPal subscriptions, and AI-assisted operations into one Web3 workspace.</p><div className="mt-8 flex flex-wrap gap-3"><button onClick={goToApp} className="inline-flex items-center gap-2 rounded-2xl bg-violet-300 px-5 py-3.5 text-sm font-bold text-slate-950 transition hover:bg-violet-200">Connect a wallet <ArrowRight className="h-4 w-4" /></button><a href={purchaseUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-2xl border border-white/15 px-5 py-3.5 text-sm font-semibold text-white transition hover:border-emerald-300/50">Explore on-ramp <ExternalLink className="h-4 w-4" /></a></div><p className="mt-4 text-xs text-slate-500">Self-custody only. Review every quote, network, fee, and transaction in your wallet.</p></div>
      <div className="rounded-3xl border border-white/10 bg-white/[0.05] p-4 shadow-2xl shadow-violet-950/20 backdrop-blur"><div className="rounded-2xl border border-white/10 bg-[#0b1016] p-5"><div className="flex items-center justify-between"><span className="text-xs uppercase tracking-[0.18em] text-slate-500">IT market pulse</span><BarChart3 className="h-5 w-5 text-violet-300" /></div><div className="mt-8 flex items-end justify-between gap-4"><div><p className="text-4xl font-bold">{market.priceUsd ? `$${market.priceUsd.toLocaleString(undefined, { maximumFractionDigits: 6 })}` : 'Awaiting quote'}</p><p className={`mt-2 text-sm ${market.change24h && market.change24h >= 0 ? 'text-emerald-300' : 'text-amber-300'}`}>{market.change24h !== undefined ? `${market.change24h >= 0 ? '+' : ''}${market.change24h.toFixed(2)}% · 24h` : 'Live feed connecting'}</p></div><span className="rounded-lg bg-emerald-300/10 px-2 py-1 text-[11px] text-emerald-200">30s refresh</span></div><div className="mt-8 grid grid-cols-2 gap-3 text-xs"><div className="rounded-xl bg-white/[0.04] p-3"><span className="text-slate-500">Liquidity</span><p className="mt-1 font-mono text-white">{market.liquidityUsd ? `$${market.liquidityUsd.toLocaleString()}` : '—'}</p></div><div className="rounded-xl bg-white/[0.04] p-3"><span className="text-slate-500">Source</span><p className="mt-1 truncate text-white">{market.source || 'DexScreener'}</p></div></div><div className="mt-5 flex items-center justify-between text-[11px] text-slate-500"><span>{updatedAt ? `Updated ${new Date(updatedAt).toLocaleTimeString()}` : 'Waiting for live data'}</span>{market.pairUrl && <a href={market.pairUrl} target="_blank" rel="noreferrer" className="text-violet-300 hover:text-violet-200">View pair</a>}</div></div></div>
    </section>
    <section className="relative mx-auto grid max-w-7xl gap-3 px-5 pb-16 sm:grid-cols-2 sm:px-8 lg:grid-cols-4"><Feature icon={<Wallet />} title="Self-custody wallet" copy="Connect an EVM wallet and verify ownership with a signed challenge." /><Feature icon={<ShieldCheck />} title="Transaction safety" copy="Review slippage, liquidity, gas, recipient, and deadlines before signing." /><Feature icon={<Bot />} title="AI operations" copy="Use market, risk, launch, and scheduled analysis agents without key access." /><Feature icon={<BarChart3 />} title="Live visibility" copy="Track market feeds, API health, treasury readiness, and fulfillment status." /></section>
    <section className="relative border-y border-white/10 bg-white/[0.03]"><div className="mx-auto max-w-7xl px-5 py-12 sm:px-8"><div className="grid gap-8 lg:grid-cols-[1fr_0.8fr] lg:items-center"><div><p className="text-xs font-semibold uppercase tracking-[0.2em] text-violet-300">Ready when you are</p><h2 className="mt-3 text-3xl font-bold">Bring your wallet. Keep control.</h2><p className="mt-3 max-w-xl leading-7 text-slate-400">Use the platform to inspect live conditions, connect a wallet, explore subscription options, and review supported purchase routes. The public campaign page never asks for a seed phrase or private key.</p></div><div className="rounded-2xl border border-white/10 bg-[#0b1016] p-5"><p className="text-xs text-slate-500">Configured contract</p><p className="mt-2 font-mono text-sm text-white">{contractLabel}</p><div className="mt-4 flex flex-wrap gap-3"><button onClick={goToApp} className="rounded-xl bg-emerald-300 px-4 py-2.5 text-sm font-bold text-slate-950">Launch app</button>{TOKEN_ADDRESS && <button onClick={copyShareLink} className="rounded-xl border border-white/10 px-4 py-2.5 text-sm text-slate-300">{copied ? 'Copied' : 'Copy campaign link'}</button>}</div></div></div></div></section>
    <footer className="relative mx-auto flex max-w-7xl flex-col gap-3 px-5 py-8 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between sm:px-8"><span>IT Coin · Public product information</span><span>Not financial, legal, tax, or investment advice. Digital assets can lose value.</span></footer>
  </main>;
};

const Feature: React.FC<{ icon: React.ReactElement<{ className?: string }>; title: string; copy: string }> = ({ icon, title, copy }) => <article className="rounded-2xl border border-white/10 bg-white/[0.03] p-4"><div className="mb-4 flex h-9 w-9 items-center justify-center rounded-xl bg-violet-300/10 text-violet-200">{React.cloneElement(icon, { className: 'h-4 w-4' })}</div><h3 className="font-semibold text-white">{title}</h3><p className="mt-2 text-sm leading-6 text-slate-400">{copy}</p></article>;
