import React, { useState } from 'react';
import { WalletProvider } from '../types';
import { Wallet, X, Check, ExternalLink, ShieldCheck } from 'lucide-react';

const API_URL = ((import.meta.env.VITE_API_URL as string | undefined) || (import.meta.env.VITE_RELAYER_URL as string | undefined) || '').replace(/\/$/, '');

interface WalletModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConnect: (provider: WalletProvider, address?: string) => void;
  connectedWallet: WalletProvider | null;
}

export const WalletModal: React.FC<WalletModalProps> = ({ isOpen, onClose, onConnect, connectedWallet }) => {
  const [address, setAddress] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [authStatus, setAuthStatus] = useState<'idle' | 'signing' | 'verified'>('idle');
  const hasInjectedWallet = typeof window !== 'undefined' && Boolean(window.ethereum);

  if (!isOpen) return null;

  const connectInjectedWallet = async () => {
    setError(null);
    if (!window.ethereum) {
      setError('No browser wallet detected. Install MetaMask or another EVM wallet, then try again.');
      return;
    }
    try {
      const accounts = await window.ethereum.request({ method: 'eth_requestAccounts' }) as string[];
      const chainId = await window.ethereum.request({ method: 'eth_chainId' }) as string;
      const account = accounts?.[0];
      if (!account) throw new Error('The wallet did not return an account.');
      setAddress(account);
      onConnect('MetaMask', account);
      if (API_URL) {
        setAuthStatus('signing');
        const nonceResponse = await fetch(`${API_URL}/api/auth/nonce?address=${encodeURIComponent(account)}`);
        const challenge = await nonceResponse.json() as { message?: string; nonce?: string; error?: string };
        if (!nonceResponse.ok || !challenge.message) throw new Error(challenge.error || 'Unable to create wallet sign-in challenge.');
        const signature = await window.ethereum.request({ method: 'personal_sign', params: [challenge.message, account] }) as string;
        const verifyResponse = await fetch(`${API_URL}/api/auth/verify`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ address: account, nonce: challenge.nonce, signature }) });
        const verified = await verifyResponse.json() as { token?: string; error?: string };
        if (!verifyResponse.ok || !verified.token) throw new Error(verified.error || 'Wallet authentication failed.');
        sessionStorage.setItem('it_coin_session', verified.token);
        setAuthStatus('verified');
      }
      if (chainId !== '0x1' && chainId !== '0xaa36a7') {
        setError('Wallet connected. Switch to Ethereum Mainnet or Sepolia before signing a transaction.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Wallet connection was rejected.');
    }
  };

  const shortAddress = address ? `${address.slice(0, 6)}…${address.slice(-4)}` : null;

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-[#10151b] border border-white/10 rounded-3xl p-6 max-w-md w-full shadow-2xl space-y-5">
        <div className="flex items-center justify-between border-b border-white/10 pb-4">
          <div>
            <p className="eyebrow text-emerald-300">Wallet access</p>
            <h3 className="font-semibold text-white text-xl flex items-center gap-2 mt-1"><Wallet className="w-5 h-5 text-emerald-400" /> Connect a wallet</h3>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-white p-1 rounded-lg transition"><X className="w-5 h-5" /></button>
        </div>

        <p className="text-sm text-slate-400 leading-relaxed">Connect your own browser wallet. This app never takes custody of keys; every transaction must be reviewed and signed in your wallet.</p>

        <button onClick={connectInjectedWallet} className={`w-full p-4 rounded-2xl border transition flex items-center justify-between ${connectedWallet ? 'border-emerald-400/60 bg-emerald-400/10' : 'border-white/10 bg-[#090d11] hover:border-emerald-400/60'}`}>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-orange-400/15 text-orange-300 flex items-center justify-center text-xl">🦊</div>
            <div className="text-left"><span className="font-semibold text-white text-sm block">Browser EVM wallet</span><span className="text-xs text-slate-400 block">{shortAddress || (hasInjectedWallet ? 'MetaMask or compatible provider' : 'Provider not detected')}</span></div>
          </div>
          {connectedWallet ? <span className="text-xs font-semibold text-emerald-300 flex items-center gap-1"><Check className="w-4 h-4" /> Connected</span> : <span className="text-xs text-emerald-300">{hasInjectedWallet ? 'Connect' : 'Install'}</span>}
        </button>

        {error && <div className="rounded-xl border border-amber-400/30 bg-amber-400/10 p-3 text-xs text-amber-200">{error}</div>}

        <div className="grid grid-cols-2 gap-3 text-xs">
          <div className="rounded-xl border border-white/10 bg-[#090d11] p-3"><ShieldCheck className="w-4 h-4 text-emerald-400 mb-2" /><span className="text-slate-300">{authStatus === 'verified' ? 'Verified session' : authStatus === 'signing' ? 'Sign to verify' : 'Self-custody'}</span><p className="text-slate-500 mt-1">{authStatus === 'verified' ? 'Wallet ownership verified by the server.' : 'Keys stay in your wallet.'}</p></div>
          <div className="rounded-xl border border-white/10 bg-[#090d11] p-3"><ExternalLink className="w-4 h-4 text-sky-400 mb-2" /><span className="text-slate-300">Network-aware</span><p className="text-slate-500 mt-1">Mainnet + Sepolia checks.</p></div>
        </div>
      </div>
    </div>
  );
};
