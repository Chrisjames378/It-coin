import React, { useEffect, useMemo, useState } from 'react';
import { Bot, Loader2, ShieldAlert, Sparkles, TrendingUp } from 'lucide-react';
import { ItTokenState } from '../lib/web3';

type Agent = 'market' | 'risk' | 'launch';
interface AIAgentPanelProps { state: ItTokenState; walletAddress: string | null; onNotify: (message: string, type?: 'success' | 'error' | 'info') => void; }

const labels: Record<Agent, { name: string; description: string; icon: React.ReactNode }> = {
  market: { name: 'Market analyst', description: 'Neutral market context and uncertainty review.', icon: <TrendingUp className="h-4 w-4" /> },
  risk: { name: 'Risk sentinel', description: 'Transaction, allowance, network, and liquidity checks.', icon: <ShieldAlert className="h-4 w-4" /> },
  launch: { name: 'Launch advisor', description: 'Configuration, monitoring, and support checklist.', icon: <Sparkles className="h-4 w-4" /> },
};

export const AIAgentPanel: React.FC<AIAgentPanelProps> = ({ state, walletAddress, onNotify }) => {
  const [agent, setAgent] = useState<Agent>('market');
  const [answer, setAnswer] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [automationStatus, setAutomationStatus] = useState<{ configured: boolean; enabled: number } | null>(null);
  const apiUrl = ((import.meta.env.VITE_AI_API_URL as string | undefined) || (import.meta.env.VITE_RELAYER_URL as string | undefined) || '').replace(/\/$/, '');
  const context = useMemo(() => JSON.stringify({ token: state.address || 'not configured', priceUsd: state.priceUsd ?? null, change24h: state.change24h ?? null, liquidityUsd: state.liquidityUsd ?? null, chainId: state.chainId ?? null, walletConnected: Boolean(walletAddress) }), [state, walletAddress]);

  useEffect(() => {
    if (!apiUrl) return;
    let cancelled = false;
    fetch(`${apiUrl}/api/ai/automations`)
      .then(async (response) => response.ok ? response.json() as Promise<{ configured?: boolean; automations?: Array<{ enabled?: boolean }> }> : null)
      .then((body) => {
        if (cancelled || !body) return;
        setAutomationStatus({ configured: Boolean(body.configured), enabled: (body.automations || []).filter((item) => item.enabled).length });
      })
      .catch(() => undefined);
    return () => { cancelled = true; };
  }, [apiUrl]);

  const runAgent = async () => {
    setError(null);
    if (!apiUrl) { setError('AI service is not configured for this deployment.'); return; }
    setLoading(true);
    try {
      const response = await fetch(`${apiUrl}/api/ai/agent`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ agent, context }) });
      const body = await response.json() as { text?: string; error?: string };
      if (!response.ok) throw new Error(body.error || 'AI agent unavailable.');
      setAnswer(body.text || 'No analysis returned.');
      onNotify(`${labels[agent].name} completed a review.`, 'success');
    } catch (agentError) {
      setError(agentError instanceof Error ? agentError.message : 'AI agent unavailable.');
    } finally { setLoading(false); }
  };

  return <section className="mt-5 rounded-2xl border border-violet-400/20 bg-violet-400/[0.05] p-5">
    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between"><div><p className="eyebrow text-violet-300">Agent console</p><h2 className="mt-1 flex items-center gap-2 text-lg font-semibold text-white"><Bot className="h-5 w-5 text-violet-300" /> AI protocol assistants</h2><p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-400">Use focused agents to interpret the current visible data. They cannot sign, trade, change allowances, or access wallet keys.</p></div><span className="text-[11px] text-slate-500">Optional server AI</span></div>
    <div className="mt-4 grid gap-2 md:grid-cols-3">{(Object.keys(labels) as Agent[]).map((key) => <button key={key} onClick={() => setAgent(key)} className={`rounded-xl border p-3 text-left transition ${agent === key ? 'border-violet-300/60 bg-violet-300/10' : 'border-white/10 bg-[#090d11] hover:border-violet-300/30'}`}><span className="flex items-center gap-2 text-sm font-semibold text-white">{labels[key].icon}{labels[key].name}</span><span className="mt-1 block text-xs text-slate-500">{labels[key].description}</span></button>)}</div>
    <div className="mt-4 flex flex-wrap items-center gap-3"><button onClick={runAgent} disabled={loading} className="rounded-xl bg-violet-400 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-violet-300 disabled:opacity-50">{loading ? <span className="flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" /> Reviewing…</span> : 'Run selected agent'}</button><span className="text-xs text-slate-500">Context is limited to public market and connection state.</span></div>
    {automationStatus && <div className="mt-3 rounded-xl border border-white/10 bg-[#090d11] px-3 py-2 text-xs text-slate-400">{automationStatus.configured ? `${automationStatus.enabled} automated agent${automationStatus.enabled === 1 ? '' : 's'} enabled on the server.` : 'Server automation is not enabled for this deployment.'} Automated agents only produce analysis and cannot move funds or sign transactions.</div>}
    {error && <div className="mt-3 rounded-xl border border-amber-300/20 bg-amber-300/[0.06] p-3 text-xs text-amber-100">{error}</div>}
    {answer && <div className="mt-4 whitespace-pre-wrap rounded-xl border border-white/10 bg-[#090d11] p-4 text-sm leading-relaxed text-slate-200">{answer}<p className="mt-3 border-t border-white/10 pt-3 text-[11px] text-slate-500">AI output is informational only, may be wrong, and is not financial, legal, tax, or security advice. Verify every transaction independently.</p></div>}
  </section>;
};
