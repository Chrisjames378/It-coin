import React, { useEffect, useState } from 'react';
import { Activity, CircleAlert, CircleCheck, Loader2 } from 'lucide-react';

type ServiceMap = Record<string, boolean>;
export const ApiStatusCard: React.FC = () => {
  const apiUrl = ((import.meta.env.VITE_API_URL as string | undefined) || (import.meta.env.VITE_RELAYER_URL as string | undefined) || '').replace(/\/$/, '');
  const [services, setServices] = useState<ServiceMap | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!apiUrl) { setError('Unified API URL is not configured.'); return; }
    let cancelled = false;
    const check = async () => { try { const response = await fetch(`${apiUrl}/api/status`, { signal: AbortSignal.timeout(5000) }); const body = await response.json() as { services?: ServiceMap }; if (!cancelled) { setServices(body.services || {}); setError(response.ok ? null : 'Core service checks are degraded.'); } } catch { if (!cancelled) setError('Unified API is unavailable.'); } };
    check(); const timer = window.setInterval(check, 30000); return () => { cancelled = true; window.clearInterval(timer); };
  }, [apiUrl]);
  const entries = [['rpc', 'RPC'], ['database', 'Database'], ['redis', 'Rate limit'], ['ai', 'AI agents'], ['paypal', 'PayPal'], ['treasury', 'Treasury']];
  return <section className="mt-4 rounded-2xl border border-white/10 bg-[#10151b] p-4"><div className="flex items-center justify-between"><div className="flex items-center gap-2"><Activity className="h-4 w-4 text-sky-300" /><span className="text-sm font-semibold text-white">API service mesh</span></div>{services ? <span className="text-[11px] text-slate-500">Auto-checking every 30s</span> : <Loader2 className="h-4 w-4 animate-spin text-slate-500" />}</div><div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">{entries.map(([key, label]) => { const ready = services?.[key]; return <div key={key} className="flex items-center justify-between rounded-xl bg-[#090d11] px-3 py-2 text-xs"><span className="text-slate-400">{label}</span>{ready ? <CircleCheck className="h-4 w-4 text-emerald-300" /> : services ? <CircleAlert className="h-4 w-4 text-amber-300" /> : <span className="text-slate-600">—</span>}</div>; })}</div>{error && <p className="mt-3 text-xs text-amber-200">{error} Features remain available in setup mode where possible.</p>}</section>;
};
