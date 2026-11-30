import React from 'react';
import { WalletProvider } from '../types';
import { Wallet, X, Check } from 'lucide-react';

interface WalletModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConnect: (provider: WalletProvider) => void;
  connectedWallet: WalletProvider | null;
}

export const WalletModal: React.FC<WalletModalProps> = ({
  isOpen,
  onClose,
  onConnect,
  connectedWallet,
}) => {
  if (!isOpen) return null;

  const providers: { id: WalletProvider; name: string; icon: string; bg: string }[] = [
    { id: 'MetaMask', name: 'MetaMask Web3', icon: '🦊', bg: 'bg-amber-500/20 text-amber-500' },
    { id: 'Phantom', name: 'Phantom Solana', icon: '👻', bg: 'bg-purple-500/20 text-purple-400' },
    { id: 'WalletConnect', name: 'WalletConnect QR', icon: '🔗', bg: 'bg-blue-500/20 text-blue-400' },
  ];

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-[#151b22] border border-[#30363d] rounded-2xl p-6 max-w-md w-full shadow-2xl space-y-4 animate-in fade-in zoom-in-95">
        <div className="flex items-center justify-between border-b border-[#30363d] pb-3">
          <h3 className="font-bold text-white text-base flex items-center gap-2">
            <Wallet className="w-5 h-5 text-red-500" /> Connect Web3 Provider
          </h3>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1 rounded-lg transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="text-xs text-slate-400 leading-relaxed">
          Select a Web3 provider to simulate cryptographic address verification, secure on-chain trade signing, and gas estimations.
        </p>

        <div className="space-y-2.5 pt-1">
          {providers.map((p) => {
            const isConnected = connectedWallet === p.id;
            return (
              <button
                key={p.id}
                onClick={() => {
                  onConnect(p.id);
                  onClose();
                }}
                className={`w-full p-3.5 rounded-xl bg-[#0b0e14] border transition flex items-center justify-between group ${
                  isConnected
                    ? 'border-emerald-500/60 bg-emerald-950/20'
                    : 'border-[#30363d] hover:border-red-600'
                }`}
              >
                <div className="flex items-center gap-3">
                  <div className={`w-9 h-9 rounded-full ${p.bg} flex items-center justify-center font-bold text-lg`}>
                    {p.icon}
                  </div>
                  <div className="text-left">
                    <span className="font-semibold text-white text-sm block">{p.name}</span>
                    <span className="text-[11px] text-slate-400 block font-mono">
                      {isConnected ? '0x71C...4e92 (Connected)' : 'Click to authorize'}
                    </span>
                  </div>
                </div>

                {isConnected ? (
                  <span className="text-xs font-semibold text-emerald-400 flex items-center gap-1 bg-emerald-500/10 px-2.5 py-1 rounded-lg border border-emerald-500/30">
                    <Check className="w-3.5 h-3.5" /> Connected
                  </span>
                ) : (
                  <span className="text-xs text-slate-400 group-hover:text-red-400 font-medium transition">
                    Connect
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="bg-[#0b0e14] border border-[#30363d] rounded-xl p-3 text-[11px] text-slate-400 flex items-center justify-between font-mono">
          <span>Network Status:</span>
          <span className="text-emerald-400 font-semibold flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span> Mainnet Operational
          </span>
        </div>
      </div>
    </div>
  );
};
