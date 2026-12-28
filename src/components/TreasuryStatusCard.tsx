import React, { useEffect, useState } from 'react';
import { Coins, ExternalLink, Loader2 } from 'lucide-react';

type TreasuryStatus = {
  address?: string;
  itBalance?: string;
  nativeBalance?: string;
  custody?: string;
  signingEnabled?: boolean;
  error?: string;
};

type Transfer = {
  transactionHash?: string;
  blockNumber?: string;
  logIndex?: number;
  amount?: string;
  direction?: 'sent' | 'received';
  explorerUrl?: string;
  finalized?: boolean;
};

export const TreasuryStatusCard: React.FC<{ walletAddress?: string | null }> = ({ walletAddress }) => {
  const apiUrl = ((import.meta.env.VITE_API_URL as string | undefined) || (import.meta.env.VITE_RELAYER_URL as string | undefined) || '').replace(/\/$/, '');
  const [data, setData] = useState<TreasuryStatus | null>(null);
  const [transfers, setTransfers] = useState<Transfer[]>([]);
  const [indexerCursor, setIndexerCursor] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(apiUrl ? null : 'Relayer API is not configured.');
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [loading, setLoading] = useState(Boolean(apiUrl));

  useEffect(() => {
    if (!apiUrl) return;
    let cancelled = false;

    const poll = async () => {
      try {
        const statusUrl = new URL(`${apiUrl}/api/treasury/status`);
        if (walletAddress) statusUrl.searchParams.set('address', walletAddress);
        const response = await fetch(statusUrl.toString(), { signal: AbortSignal.timeout(8000) });
        const body = await response.json() as TreasuryStatus;
        if (!response.ok) throw new Error(body.error || 'Treasury status unavailable.');
        if (cancelled) return;
        setData(body);
        setError(null);
        setLoading(false);

        if (body.address) {
          try {
            const historyResponse = await fetch(`${apiUrl}/api/chain/indexed-transfers?wallet=${encodeURIComponent(body.address)}&limit=25`, { signal: AbortSignal.timeout(10000) });
            const historyBody = await historyResponse.json() as { transfers?: Transfer[]; cursorBlock?: string | null; indexerError?: string | null; error?: string };
            if (!historyResponse.ok) throw new Error(historyBody.error || 'Transfer history unavailable.');
            if (!cancelled) {
              setTransfers(historyBody.transfers || []);
              setIndexerCursor(historyBody.cursorBlock || null);
              setHistoryError(historyBody.indexerError || null);
            }
          } catch (historyFailure) {
            if (!cancelled) setHistoryError(historyFailure instanceof Error ? historyFailure.message : 'Transfer history unavailable.');
          }
        }
      } catch (failure) {
        if (!cancelled) {
          setError(failure instanceof Error ? failure.message : 'Treasury API unavailable.');
          setLoading(false);
        }
      }
    };

    void poll();
    const timer = window.setInterval(() => void poll(), 30000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [apiUrl, walletAddress]);

  return (
    <section className="mt-4 rounded-2xl border border-amber-300/20 bg-amber-300/[0.05] p-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Coins className="h-4 w-4 text-amber-300" />
          <span className="text-sm font-semibold text-white">Treasury wallet · read-only</span>
        </div>
        {loading && <Loader2 className="h-4 w-4 animate-spin text-slate-500" />}
        <span className="rounded-full border border-amber-300/20 px-2 py-1 text-[10px] text-amber-200">Hardware wallet custody</span>
      </div>

      {data ? (
        <>
          <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
            <div className="rounded-xl bg-[#090d11] p-3">
              <span className="text-slate-500">On-chain IT balance</span>
              <p className="mt-1 font-mono text-amber-200">{Number(data.itBalance || 0).toLocaleString()} IT</p>
            </div>
            <div className="rounded-xl bg-[#090d11] p-3">
              <span className="text-slate-500">Native gas balance</span>
              <p className="mt-1 font-mono text-white">{Number(data.nativeBalance || 0).toFixed(5)} ETH</p>
            </div>
            <p className="col-span-2 break-all font-mono text-[11px] text-slate-500">Treasury wallet: {data.address || '—'}</p>
            <p className="col-span-2 text-[11px] text-amber-100">Read-only monitoring of the connected address. This application cannot sign or send Treasury transactions.</p>
          </div>

          <div className="mt-4 border-t border-amber-300/10 pt-3">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-semibold text-white">Finalized indexed transfers</span>
              <span className="text-[10px] text-slate-500">Indexing progress: block {indexerCursor || 'starting'}</span>
            </div>
            {historyError ? (
              <p className="text-xs text-amber-100">{historyError}</p>
            ) : transfers.length ? (
              <div className="space-y-2">
                {transfers.slice(0, 5).map((transfer) => (
                  <div key={`${transfer.transactionHash}-${transfer.logIndex}`} className="flex items-center justify-between gap-3 rounded-lg bg-[#090d11] px-3 py-2">
                    <div className="min-w-0">
                      <p className="text-xs text-white">{transfer.direction === 'received' ? 'Received' : 'Sent'} · {Number(transfer.amount || 0).toLocaleString()} IT</p>
                      <p className="text-[10px] text-slate-500">Block {transfer.blockNumber || '—'} · {transfer.transactionHash?.slice(0, 10)}…</p>
                    </div>
                    {transfer.explorerUrl && (
                      <a href={transfer.explorerUrl} target="_blank" rel="noreferrer" className="shrink-0 text-amber-200 hover:text-white" aria-label="Open transaction in block explorer">
                        <ExternalLink className="h-4 w-4" />
                      </a>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-400">No matching finalized transfers have been indexed for this wallet yet.</p>
            )}
          </div>
        </>
      ) : (
        <p className="mt-2 text-xs text-amber-100">{error || 'Waiting for Treasury configuration…'}</p>
      )}
    </section>
  );
};
