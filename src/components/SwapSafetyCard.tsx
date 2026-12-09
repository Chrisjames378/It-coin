import React, { useMemo, useState } from 'react';
import { Calculator, ShieldAlert } from 'lucide-react';

interface SwapSafetyCardProps { priceUsd?: number; liquidityUsd?: number; pairUrl?: string; }

export const SwapSafetyCard: React.FC<SwapSafetyCardProps> = ({ priceUsd, liquidityUsd, pairUrl }) => {
  const [usdAmount, setUsdAmount] = useState('100');
  const [slippage, setSlippage] = useState('0.5');
  const parsedAmount = Number(usdAmount) || 0;
  const parsedSlippage = Math.min(50, Math.max(0, Number(slippage) || 0));
  const indicativeImpact = useMemo(() => {
    if (!liquidityUsd || liquidityUsd <= 0 || parsedAmount <= 0) return 0;
    return Math.min(50, (parsedAmount / liquidityUsd) * 50);
  }, [liquidityUsd, parsedAmount]);
  const estimatedOutput = priceUsd && parsedAmount > 0 ? parsedAmount / priceUsd : 0;
  const minimumOutput = estimatedOutput * (1 - (parsedSlippage + indicativeImpact) / 100);

  return <section className="mt-4 rounded-2xl border border-white/10 bg-[#10151b] p-4">
    <div className="flex items-start gap-3"><div className="rounded-xl bg-emerald-400/10 p-2 text-emerald-300"><Calculator className="h-4 w-4" /></div><div><p className="text-sm font-semibold text-white">Purchase protection</p><p className="mt-1 text-xs leading-relaxed text-slate-500">Set a slippage ceiling before using a DEX. These values are indicative until a configured router quote supplies exact calldata.</p></div></div>
    <div className="mt-4 grid gap-3 sm:grid-cols-2">
      <label className="text-xs text-slate-400">Spend (USD)<input value={usdAmount} onChange={(event) => setUsdAmount(event.target.value)} inputMode="decimal" className="mt-1 w-full rounded-xl border border-white/10 bg-[#090d11] px-3 py-2 text-sm text-white" /></label>
      <label className="text-xs text-slate-400">Max slippage (%)<input value={slippage} onChange={(event) => setSlippage(event.target.value)} inputMode="decimal" className="mt-1 w-full rounded-xl border border-white/10 bg-[#090d11] px-3 py-2 text-sm text-white" /></label>
    </div>
    <div className="mt-3 grid grid-cols-2 gap-2 text-xs"><div className="rounded-xl bg-[#090d11] p-3"><span className="text-slate-500">Indicative output</span><p className="mt-1 font-mono text-white">{estimatedOutput ? `${estimatedOutput.toFixed(4)} IT` : '—'}</p></div><div className="rounded-xl bg-[#090d11] p-3"><span className="text-slate-500">Indicative minimum</span><p className="mt-1 font-mono text-white">{minimumOutput ? `${minimumOutput.toFixed(4)} IT` : '—'}</p></div></div>
    <div className="mt-3 flex gap-2 rounded-xl border border-amber-300/20 bg-amber-300/[0.06] p-3 text-[11px] leading-relaxed text-amber-100"><ShieldAlert className="h-4 w-4 shrink-0 text-amber-300" /><span>Approximate price impact: {indicativeImpact.toFixed(2)}%. Never sign a swap without checking the router’s exact quote, minimum output, gas estimate, recipient, and deadline.</span></div>
    {!pairUrl && <p className="mt-3 text-xs text-slate-500">No verified liquid pair is configured yet.</p>}
  </section>;
};
