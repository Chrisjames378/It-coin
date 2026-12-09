import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, ExternalLink, FileKey2, Loader2, ShieldAlert, XCircle } from 'lucide-react';
import { getPermitStatus, requestGaslessApproval } from '../lib/permit';

interface PermitApprovalCardProps {
  walletAddress: string | null;
  onNotify: (message: string, type?: 'success' | 'error' | 'info') => void;
}

type PermitState = 'idle' | 'signing' | 'submitted' | 'confirmed' | 'failed';

const configured = Boolean(import.meta.env.VITE_RELAYER_URL && import.meta.env.VITE_IT_PERMIT_SPENDER && import.meta.env.VITE_IT_TOKEN_ADDRESS);
const expectedChainId = String(import.meta.env.VITE_IT_CHAIN_ID || '');

export const PermitApprovalCard: React.FC<PermitApprovalCardProps> = ({ walletAddress, onNotify }) => {
  const [amount, setAmount] = useState('100');
  const [state, setState] = useState<PermitState>('idle');
  const [requestId, setRequestId] = useState<string | null>(null);
  const [txHash, setTxHash] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const shortSpender = useMemo(() => {
    const spender = import.meta.env.VITE_IT_PERMIT_SPENDER as string | undefined;
    return spender ? `${spender.slice(0, 8)}…${spender.slice(-6)}` : 'Not configured';
  }, []);

  useEffect(() => {
    if (!requestId || state !== 'submitted') return;
    const timer = window.setInterval(async () => {
      try {
        const result = await getPermitStatus(requestId);
        if (result.status === 'confirmed') { setState('confirmed'); setTxHash(result.tx_hash || null); onNotify('Gasless IT Coin approval confirmed on-chain.', 'success'); }
        if (result.status === 'failed') { setState('failed'); setError(result.error || 'The relayer transaction failed.'); }
      } catch (pollError) { setError(pollError instanceof Error ? pollError.message : 'Status polling failed.'); }
    }, 2500);
    return () => window.clearInterval(timer);
  }, [onNotify, requestId, state]);

  const submit = async () => {
    setError(null);
    if (!configured) { setError('Gasless approval is not configured for this deployment.'); return; }
    if (!walletAddress) { setError('Connect an EVM wallet before signing.'); return; }
    if (!/^\d+(\.\d+)?$/.test(amount) || Number(amount) <= 0) { setError('Enter a positive token amount.'); return; }
    setState('signing');
    try {
      const result = await requestGaslessApproval(walletAddress, amount);
      setRequestId(result.requestId);
      setTxHash(result.hash || null);
      setState('submitted');
      onNotify('Permit signed and submitted to the relayer.', 'info');
    } catch (submitError) {
      setState('failed');
      setError(submitError instanceof Error ? submitError.message : 'Permit signing failed.');
    }
  };

  const statusLabel = state === 'signing' ? 'Awaiting wallet signature' : state === 'submitted' ? 'Relayer submitted' : state === 'confirmed' ? 'Confirmed on-chain' : state === 'failed' ? 'Failed' : 'Ready to sign';
  const StatusIcon = state === 'confirmed' ? CheckCircle2 : state === 'failed' ? XCircle : state === 'idle' ? FileKey2 : Loader2;

  return (
    <section className="mt-5 rounded-2xl border border-sky-400/20 bg-sky-400/[0.06] p-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="eyebrow text-sky-300">Gasless approval</p>
          <h2 className="mt-1 flex items-center gap-2 text-lg font-semibold text-white"><FileKey2 className="h-5 w-5 text-sky-300" /> ERC-2612 permit</h2>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-400">Sign an allowance for the configured settlement contract without paying a separate approval gas transaction. Your wallet still shows and controls the signature.</p>
        </div>
        <div className="flex items-center gap-2 text-xs text-slate-400"><StatusIcon className={`h-4 w-4 ${state === 'failed' ? 'text-rose-300' : state === 'confirmed' ? 'text-emerald-300' : 'text-sky-300'} ${state === 'signing' || state === 'submitted' ? 'animate-spin' : ''}`} />{statusLabel}</div>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
        <label className="text-xs text-slate-400">Allowance amount (IT)
          <input value={amount} onChange={(event) => setAmount(event.target.value)} inputMode="decimal" className="mt-2 w-full rounded-xl border border-white/10 bg-[#090d11] px-3 py-3 text-sm text-white outline-none focus:border-sky-400/70" disabled={state === 'signing' || state === 'submitted'} />
        </label>
        <button onClick={submit} disabled={state === 'signing' || state === 'submitted'} className="rounded-xl bg-sky-400 px-5 py-3 text-sm font-semibold text-slate-950 transition hover:bg-sky-300 disabled:cursor-not-allowed disabled:opacity-50">{state === 'signing' ? 'Sign in wallet…' : state === 'submitted' ? 'Waiting for chain…' : 'Sign permit'}</button>
      </div>

      <div className="mt-4 grid gap-3 text-xs text-slate-400 sm:grid-cols-3">
        <div className="rounded-xl border border-white/10 bg-[#090d11]/70 p-3"><span className="text-slate-500">Spender</span><p className="mt-1 font-mono text-slate-200">{shortSpender}</p></div>
        <div className="rounded-xl border border-white/10 bg-[#090d11]/70 p-3"><span className="text-slate-500">Network</span><p className="mt-1 text-slate-200">{expectedChainId || 'Wallet network'}</p></div>
        <div className="rounded-xl border border-white/10 bg-[#090d11]/70 p-3"><span className="text-slate-500">Relayer</span><p className="mt-1 text-slate-200">{configured ? 'Configured' : 'Not configured'}</p></div>
      </div>

      <div className="mt-4 flex gap-2 rounded-xl border border-amber-300/20 bg-amber-300/[0.06] p-3 text-xs leading-relaxed text-amber-100"><ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" /><span>This grants the configured spender permission to transfer up to the amount you sign. Verify the spender address and amount in your wallet. A permit is an allowance, not an on-chain purchase.</span></div>
      {error && <div className="mt-3 rounded-xl border border-rose-300/20 bg-rose-300/[0.06] p-3 text-xs text-rose-200">{error}</div>}
      {txHash && <a href="#" onClick={(event) => event.preventDefault()} className="mt-3 inline-flex items-center gap-1 text-xs text-sky-300">Transaction submitted: {txHash.slice(0, 10)}… <ExternalLink className="h-3 w-3" /></a>}
    </section>
  );
};
