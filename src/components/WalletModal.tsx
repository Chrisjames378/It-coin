import React, { useState } from 'react';
import { WalletProvider, WalletState } from '../types';
import {
  Wallet,
  X,
  Check,
  AlertTriangle,
  RefreshCw,
  ExternalLink,
  Plus,
} from 'lucide-react';
import {
  BASE_MAINNET_CHAIN_ID,
  ensureBaseMainnet,
  formatEip1193Error,
  getBaseScanAddressUrl,
  getInjectedProvider,
  readNativeBaseEthBalance,
  shortenAddress,
  watchItCoinInWallet,
} from '../web3/baseMainnet';
import { getTokenDeployment } from '../config/tokenDeployment';

interface WalletModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConnect: (state: WalletState) => void;
  onDisconnect: () => void;
  walletState: WalletState;
}

export const WalletModal: React.FC<WalletModalProps> = ({
  isOpen,
  onClose,
  onConnect,
  onDisconnect,
  walletState,
}) => {
  const [errorInfo, setErrorInfo] = useState<{
    code: number | null;
    title: string;
    message: string;
    action: string;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [ethBalance, setEthBalance] = useState<string | null>(null);

  if (!isOpen) return null;

  const deployedIt = getTokenDeployment(BASE_MAINNET_CHAIN_ID);

  const providers: { id: WalletProvider; name: string; subtitle: string; badge: string }[] = [
    { id: 'Coinbase Wallet', name: 'Coinbase Wallet', subtitle: 'Native Base Mainnet (8453)', badge: 'CB' },
    { id: 'MetaMask', name: 'MetaMask', subtitle: 'EIP-1193 browser wallet', badge: 'MM' },
    { id: 'Rainbow', name: 'Rainbow', subtitle: 'Mobile & extension EVM wallet', badge: 'RB' },
    { id: 'Trust Wallet', name: 'Trust Wallet', subtitle: 'Multi-chain EVM mobile wallet', badge: 'TW' },
    { id: 'WalletConnect', name: 'WalletConnect', subtitle: 'Session simulation fallback', badge: 'WC' },
  ];

  const handleSelectProvider = async (providerId: WalletProvider) => {
    setErrorInfo(null);
    setBusy(true);

    const injected = getInjectedProvider();

    if (injected && providerId !== 'WalletConnect') {
      try {
        const accounts = (await injected.request({
          method: 'eth_requestAccounts',
        })) as string[];
        const address = accounts?.[0];
        if (!address) throw new Error('No wallet account returned.');

        await ensureBaseMainnet(injected);
        const chainHex = (await injected.request({ method: 'eth_chainId' })) as string;
        const chainId = Number.parseInt(chainHex, 16);

        try {
          const bal = await readNativeBaseEthBalance(injected, address);
          setEthBalance(bal);
        } catch {
          setEthBalance(null);
        }

        onConnect({
          provider: providerId,
          address,
          chainId,
          isLiveInjected: true,
        });
        setBusy(false);
        return;
      } catch (err) {
        setErrorInfo(formatEip1193Error(err));
        setBusy(false);
        return;
      }
    }

    // Safe simulated fallback when no injected browser wallet extension is available
    const demoAddress = '0x71C9f82B3A91C0D4E55F8a112004229B92004e92';
    onConnect({
      provider: providerId,
      address: demoAddress,
      chainId: BASE_MAINNET_CHAIN_ID,
      isLiveInjected: false,
    });
    setEthBalance('0.0842');
    setBusy(false);
    onClose();
  };

  const handleSwitchBase = async () => {
    const injected = getInjectedProvider();
    if (!injected) return;
    setErrorInfo(null);
    setBusy(true);
    try {
      await ensureBaseMainnet(injected);
      onConnect({
        ...walletState,
        chainId: BASE_MAINNET_CHAIN_ID,
      });
    } catch (err) {
      setErrorInfo(formatEip1193Error(err));
    } finally {
      setBusy(false);
    }
  };

  const handleAddItToken = async () => {
    const injected = getInjectedProvider();
    if (!injected || !deployedIt) return;
    setErrorInfo(null);
    try {
      await watchItCoinInWallet(injected, deployedIt.address, deployedIt.symbol, 18);
    } catch (err) {
      setErrorInfo(formatEip1193Error(err));
    }
  };

  const isOnBase = walletState.chainId === BASE_MAINNET_CHAIN_ID;

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-[#11151c] border border-[#30363d] rounded-2xl p-6 max-w-md w-full shadow-2xl space-y-4">
        <div className="flex items-center justify-between border-b border-[#30363d] pb-3">
          <h3 className="font-bold text-white text-base flex items-center gap-2">
            <Wallet className="w-5 h-5 text-red-500" /> Connect Base Mainnet Wallet
          </h3>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1 rounded-lg transition"
            aria-label="Close wallet modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="text-xs text-slate-400 leading-relaxed">
          Connect via EIP-1193 on Base Mainnet (8453 / 0x2105). If no browser wallet extension is detected, a preview simulation session is used.
        </p>

        {errorInfo && (
          <div className="bg-red-950/40 border border-red-500/40 rounded-xl p-3 text-xs space-y-1">
            <div className="font-semibold text-red-400 flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              {errorInfo.title}
            </div>
            <p className="text-slate-300">{errorInfo.message}</p>
            <p className="text-slate-400">{errorInfo.action}</p>
          </div>
        )}

        {walletState.address && (
          <div className="bg-[#0b0e14] border border-[#30363d] rounded-xl p-3.5 text-xs space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-slate-400">Active Address</span>
              <a
                href={getBaseScanAddressUrl(walletState.address)}
                target="_blank"
                rel="noreferrer"
                className="font-mono text-emerald-400 hover:underline flex items-center gap-1"
              >
                {shortenAddress(walletState.address)}
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-400">Network</span>
              <span className={isOnBase ? 'font-mono text-emerald-400' : 'font-mono text-amber-400'}>
                {isOnBase ? 'Base Mainnet (8453)' : `Chain ${walletState.chainId ?? 'Unknown'}`}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-400">Mode</span>
              <span className="font-mono text-slate-300">
                {walletState.isLiveInjected ? 'Live EIP-1193' : 'Simulated Session'}
              </span>
            </div>
            {ethBalance && (
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Base ETH Gas</span>
                <span className="font-mono tabular-nums text-white">{ethBalance} ETH</span>
              </div>
            )}
            <div className="flex flex-wrap gap-2 pt-1">
              {walletState.isLiveInjected && !isOnBase && (
                <button
                  onClick={handleSwitchBase}
                  disabled={busy}
                  className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-semibold flex items-center gap-1.5"
                >
                  <RefreshCw className="w-3.5 h-3.5" /> Switch to Base
                </button>
              )}
              {walletState.isLiveInjected && deployedIt && (
                <button
                  onClick={handleAddItToken}
                  className="px-3 py-1.5 rounded-lg bg-[#11151c] hover:bg-[#30363d] text-slate-200 border border-[#30363d] text-xs font-semibold flex items-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" /> Add IT to Wallet
                </button>
              )}
              <button
                onClick={() => {
                  onDisconnect();
                  setEthBalance(null);
                  setErrorInfo(null);
                }}
                className="ml-auto px-3 py-1.5 rounded-lg bg-[#11151c] hover:bg-red-950/60 text-red-400 border border-[#30363d] text-xs font-semibold"
              >
                Disconnect
              </button>
            </div>
          </div>
        )}

        <div className="space-y-2">
          {providers.map((p) => {
            const isConnected = walletState.provider === p.id;
            return (
              <button
                key={p.id}
                disabled={busy}
                onClick={() => handleSelectProvider(p.id)}
                className={`w-full p-3 rounded-xl bg-[#0b0e14] border transition flex items-center justify-between ${
                  isConnected
                    ? 'border-emerald-500/60 bg-emerald-950/20'
                    : 'border-[#30363d] hover:border-red-600'
                }`}
              >
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-full bg-[#11151c] border border-[#30363d] flex items-center justify-center font-mono font-bold text-xs text-red-400">
                    {p.badge}
                  </div>
                  <div className="text-left">
                    <span className="font-semibold text-white text-sm block">{p.name}</span>
                    <span className="text-[11px] text-slate-400 block">{p.subtitle}</span>
                  </div>
                </div>
                {isConnected ? (
                  <span className="text-xs font-semibold text-emerald-400 flex items-center gap-1">
                    <Check className="w-3.5 h-3.5" /> Active
                  </span>
                ) : (
                  <span className="text-xs text-slate-400 font-medium">Connect</span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
