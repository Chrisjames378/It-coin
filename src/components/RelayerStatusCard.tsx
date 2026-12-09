import React, { useEffect, useState } from 'react';
import { Activity, CircleAlert, Loader2 } from 'lucide-react';

interface RelayerStatusCardProps {
  onNotify: (message: string, type?: 'success' | 'error' | 'info') => void;
}

type RelayerState = 'checking' | 'online' | 'offline' | 'not-configured';

export const RelayerStatusCard: React.FC<RelayerStatusCardProps> = ({ onNotify }) => {
  const url = ((import.meta.env.VITE_RELAYER_URL as string | undefined) || '').replace(/\/$/, '');
  const [state, setState] = useState<RelayerState>(url ? 'checking' : 'not-configured');
  const [chainId, setChainId] = useState<number | null>(null);
  const [relayerAddress, setRelayerAddress] = useState<string | null>(null);

  useEffect(() => {
    if (!url) return;
    let cancelled = false;
    const check = async () => {
      try {
        const response = await fetch(`${url}/health`, { signal: AbortSignal.timeout(5000) });
        const body = await response.json() as { ok?: boolean; chainId?: number; relayer?: string };
        if (cancelled) return;
        setState(response.ok && body.ok ? 'online' : 'offline');
        setChainId(body.chainId ?? null);
        setRelayerAddress(body.relayer ?? null);
      } catch {
        if (!cancelled) setState('offline');
      }
    };
    check();
    const timer = window.setInterval(check, 30000);
    return () => { cancelled = true; window.clearInterval(timer); };
  }, [url]);

  const label = state === 'online' ? 'Relayer online' : state === 'checking' ? 'Checking relayer' : state === 'not-configured' ? 'Relayer not configured' : 'Relayer unavailable';
  const color = state === 'online' ? 'text-emerald-300' : state === 'not-configured' ? 'text-slate-400' : 'text-amber-300';

  return (
    <section className="mt-4 rounded-2xl border border-white/10 bg-[#10151b] p-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2"><Activity className={`h-4 w-4 ${color}`} /><span className={`text-sm font-semibold ${color}`}>{label}</span></div>
        {state === 'checking' && <Loader2 className="h-4 w-4 animate-spin text-slate-500" />}
        {state === 'offline' && <CircleAlert className="h-4 w-4 text-amber-300" />}
      </div>
      <p className="mt-2 text-xs leading-relaxed text-slate-500">Gasless permits require the relayer, PostgreSQL, Redis, token contract, and relayer wallet to be available. This service never receives private keys from the browser.</p>
      {state === 'online' && <p className="mt-2 font-mono text-[11px] text-slate-400">Chain {chainId ?? '—'} · Relayer {relayerAddress ? `${relayerAddress.slice(0, 8)}…${relayerAddress.slice(-6)}` : '—'}</p>}
      {state === 'offline' && <button onClick={() => onNotify('The relayer is currently unavailable. Try again after its health check recovers.', 'info')} className="mt-2 text-xs text-sky-300 hover:text-sky-200">Why can’t I sign?</button>}
    </section>
  );
};
