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
  const [stoatChallenge, setStoatChallenge] = useState('');
  const [stoatStatus, setStoatStatus] = useState<'idle' | 'signing' | 'linked'>('idle');
  const [stoatError, setStoatError] = useState<string | null>(null);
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
      if (chainId.toLowerCase() !== '0x14a34') {
        setError('Wallet connected. Switch to Base Sepolia (chain ID 84532) before using IT-Coin testnet features. Mainnet transactions are disabled.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Wallet connection was rejected.');
    }
  };

  const submitStoatWalletLink = async () => {
    setStoatError(null);
    if (!window.ethereum || !address) {
      setStoatError('Connect your EVM wallet first.');
      return;
    }
    if (!API_URL) {
      setStoatError('Wallet-link service is not configured. Please try again when the testnet API is online.');
      return;
    }
    const nonceMatch = stoatChallenge.match(/^Nonce:\\s*([a-fA-F0-9]{64})\\s*$/m);
    const challengeWallet = stoatChallenge.match(/^Wallet:\\s*(0x[a-fA-F0-9]{40})\\s*$/m)?.[1];
    if (!nonceMatch || !challengeWallet) {
      setStoatError('Paste the complete wallet-link message from the Stoat bot, including its Wallet and Nonce lines.');
      return;
    }
    if (challengeWallet.toLowerCase() !== address.toLowerCase()) {
      setStoatError('The challenge wallet does not match the connected wallet. Request a new challenge for this address.');
      return;
    }
    try {
      setStoatStatus('signing');
      const chainId = await window.ethereum.request({ method: 'eth_chainId' }) as string;
      if (chainId.toLowerCase() !== '0x14a34') throw new Error('Switch your wallet to Base Sepolia before signing.');
      const signature = await window.ethereum.request({
        method: 'personal_sign',
        params: [stoatChallenge.trim(), address],
      }) as string;
      const response = await fetch(`${API_URL}/api/stoat/wallet-link/submit`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ nonce: nonceMatch[1], signature }),
      });
      const result = await response.json() as { linked?: boolean; error?: string; walletAddress?: string };
      if (!response.ok || !result.linked) throw new Error(result.error || 'Wallet-link verification failed.');
      if (!result.walletAddress || result.walletAddress.toLowerCase() !== address.toLowerCase()) throw new Error('The server linked a different wallet address than the connected wallet.');
      setStoatStatus('linked');
      setStoatChallenge('');
      setStoatError(null);
    } catch (err) {
      setStoatStatus('idle');
      setStoatError(err instanceof Error ? err.message : 'Wallet-link signing was rejected.');
    }
  };

  const shortAddress = address ? `${address.slice(0, 6)}…${address.slice(-4)}` : null;

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-3 sm:p-4 overflow-y-auto overscroll-contain">
      <div className="bg-[#10151b] border border-white/10 rounded-3xl p-4 sm:p-6 max-w-md w-full max-h-[calc(100dvh-1.5rem)] overflow-y-auto overscroll-contain shadow-2xl space-y-5 my-auto">
        <div className="flex items-center justify-between border-b border-white/10 pb-4">
          <div>
            <p className="eyebrow text-emerald-300">Wallet access</p>
            <h3 className="font-semibold text-white text-xl flex items-center gap-2 mt-1"><Wallet className="w-5 h-5 text-emerald-400" /> Connect a wallet</h3>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-white p-1 rounded-lg transition"><X className="w-5 h-5" /></button>
        </div>

        <p className="text-sm text-slate-400 leading-relaxed">Connect your own EVM wallet. A Ledger or Trezor can be used through a compatible wallet such as MetaMask. This app never takes custody of keys; every transaction must be reviewed and signed on your device.</p>

        <button onClick={connectInjectedWallet} className={`w-full p-4 rounded-2xl border transition flex items-center justify-between ${connectedWallet ? 'border-emerald-400/60 bg-emerald-400/10' : 'border-white/10 bg-[#090d11] hover:border-emerald-400/60'}`}>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-orange-400/15 text-orange-300 flex items-center justify-center text-xl">🦊</div>
            <div className="text-left"><span className="font-semibold text-white text-sm block">Browser EVM wallet</span><span className="text-xs text-slate-400 block">{shortAddress || (hasInjectedWallet ? 'MetaMask or compatible provider' : 'Provider not detected')}</span></div>
          </div>
          {connectedWallet ? <span className="text-xs font-semibold text-emerald-300 flex items-center gap-1"><Check className="w-4 h-4" /> Connected</span> : <span className="text-xs text-emerald-300">{hasInjectedWallet ? 'Connect' : 'Install'}</span>}
        </button>

        {error && <div className="rounded-xl border border-amber-400/30 bg-amber-400/10 p-3 text-xs text-amber-200">{error}</div>}

        <section className="rounded-2xl border border-sky-400/20 bg-sky-400/[0.05] p-4 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div><p className="eyebrow text-sky-300">Stoat account link</p><h4 className="text-sm font-semibold text-white mt-1">Verify wallet ownership</h4></div>
            <span className="text-[10px] uppercase tracking-wider text-slate-500">Base Sepolia</span>
          </div>
          <p className="text-xs leading-relaxed text-slate-400">Run <code>!itcoin link 0xYourWallet</code> in the official IT-Coin Stoat server. Paste the complete message returned by the bot, then sign it with your connected wallet. Signing proves ownership only; it cannot move tokens or change roles.</p>
          <textarea
            value={stoatChallenge}
            onChange={(event) => setStoatChallenge(event.target.value)}
            placeholder="Paste the complete wallet-link challenge message here…"
            rows={5}
            className="w-full rounded-xl border border-white/10 bg-[#090d11] p-3 text-xs text-slate-200 placeholder:text-slate-600 focus:border-sky-400/60 focus:outline-none"
            aria-label="Stoat wallet-link challenge message"
          />
          <button onClick={submitStoatWalletLink} disabled={!address || stoatStatus === 'signing' || stoatStatus === 'linked'} className="w-full rounded-xl border border-sky-400/30 bg-sky-400/10 px-4 py-3 text-xs font-bold text-sky-200 hover:bg-sky-400/15 disabled:opacity-50">
            {stoatStatus === 'signing' ? 'Waiting for wallet signature…' : stoatStatus === 'linked' ? 'Wallet successfully linked' : 'Sign challenge and link wallet'}
          </button>
          {stoatStatus === 'linked' && <p role="status" className="text-xs text-emerald-300">Wallet ownership verified and linked. No transaction or role change was made.</p>}
          {stoatError && <p role="alert" className="text-xs text-amber-200">{stoatError}</p>}
        </section>

        <div className="grid grid-cols-2 gap-3 text-xs">
          <div className="rounded-xl border border-white/10 bg-[#090d11] p-3"><ShieldCheck className="w-4 h-4 text-emerald-400 mb-2" /><span className="text-slate-300">{authStatus === 'verified' ? 'Verified session' : authStatus === 'signing' ? 'Sign to verify' : 'Self-custody'}</span><p className="text-slate-500 mt-1">{authStatus === 'verified' ? 'Wallet ownership verified by the server.' : 'Keys stay in your wallet.'}</p></div>
          <div className="rounded-xl border border-white/10 bg-[#090d11] p-3"><ExternalLink className="w-4 h-4 text-sky-400 mb-2" /><span className="text-slate-300">Network-aware</span><p className="text-slate-500 mt-1">Base Sepolia only.</p></div>
        </div>
      </div>
    </div>
  );
};
