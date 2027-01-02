import React, { useState, useEffect } from 'react';
import {
  CheckCircle2,
  Circle,
  Copy,
  Check,
  Code,
  ShieldCheck,
  FileText,
  Key,
  ExternalLink,
  Wallet,
  AlertTriangle,
  RefreshCw,
  CreditCard,
  Plus,
  Terminal,
  Lock,
} from 'lucide-react';
import { WalletState } from '../types';
import {
  BASE_MAINNET_CHAIN_ID,
  EIP1193_ERROR_MAP,
  ensureBaseMainnet,
  formatEip1193Error,
  getBaseScanAddressUrl,
  getBaseScanTokenUrl,
  getInjectedProvider,
  readErc20Balance,
  readNativeBaseEthBalance,
  shortenAddress,
  watchItCoinInWallet,
} from '../web3/baseMainnet';
import { getRawDeploymentReceipt, getTokenDeployment } from '../config/tokenDeployment';

interface LaunchHubTabProps {
  walletState: WalletState;
  onOpenWalletModal: () => void;
  onCopyContract: () => void;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

const PRE_PAYOUT_ITEMS = [
  { id: 'multisig', label: 'Admin/Treasury wallet is a multisig or hardware wallet (never a browser hot wallet).' },
  { id: 'verified', label: 'ItCoin contract deployed to Base Mainnet (8453) and verified on BaseScan.' },
  { id: 'receipt', label: 'Real contract address saved to deploy/deployments.8453.json (no zero address).' },
  { id: 'gas', label: 'Wallet holds enough native Base ETH for deployment/payout gas.' },
  { id: 'offramp', label: 'NZ cash-out rail tested with a small amount first (e.g., Wise / card / exchange).' },
  { id: 'records', label: 'IRD crypto transaction log exported (cost basis, swap receipts, payout dates).' },
  { id: 'secrets', label: 'No .env or private key committed to GitHub (.github/workflows/contracts-ci.yml passes).' },
  { id: 'legal', label: 'Terms of Service and risk disclaimers published before paid ads.' },
];

const CHECKLIST_KEY = 'itcoin_preflight_checklist_v1';
const LOG_KEY = 'itcoin_preflight_log_v1';

const ITCOIN_SOLIDITY = `// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {ERC20Burnable} from "@openzeppelin/contracts/token/ERC20/extensions/ERC20Burnable.sol";
import {ERC20Capped} from "@openzeppelin/contracts/token/ERC20/extensions/ERC20Capped.sol";
import {ERC20Pausable} from "@openzeppelin/contracts/token/ERC20/extensions/ERC20Pausable.sol";
import {ERC20Permit} from "@openzeppelin/contracts/token/ERC20/extensions/ERC20Permit.sol";
import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";

contract ItCoin is
    ERC20,
    ERC20Burnable,
    ERC20Capped,
    ERC20Pausable,
    ERC20Permit,
    AccessControl
{
    bytes32 public constant MINTER_ROLE = keccak256("MINTER_ROLE");
    bytes32 public constant PAUSER_ROLE = keccak256("PAUSER_ROLE");

    error ZeroAddress();

    constructor(
        string memory name_,
        string memory symbol_,
        uint256 cap_,
        address admin_
    )
        ERC20(name_, symbol_)
        ERC20Capped(cap_)
        ERC20Permit(name_)
    {
        if (admin_ == address(0)) revert ZeroAddress();

        _grantRole(DEFAULT_ADMIN_ROLE, admin_);
        _grantRole(MINTER_ROLE, admin_);
        _grantRole(PAUSER_ROLE, admin_);
    }

    function mint(address to, uint256 amount) external onlyRole(MINTER_ROLE) {
        if (to == address(0)) revert ZeroAddress();
        _mint(to, amount);
    }

    function pause() external onlyRole(PAUSER_ROLE) {
        _pause();
    }

    function unpause() external onlyRole(PAUSER_ROLE) {
        _unpause();
    }

    function _update(address from, address to, uint256 value)
        internal
        override(ERC20, ERC20Capped, ERC20Pausable)
    {
        super._update(from, to, value);
    }
}`;

export const LaunchHubTab: React.FC<LaunchHubTabProps> = ({
  walletState,
  onOpenWalletModal,
  onCopyContract,
  onNotify,
}) => {
  const [activeSubTab, setActiveSubTab] = useState<
    'basehub' | 'deploy' | 'privacy' | 'cashout' | 'contract' | 'env'
  >('basehub');
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedVercelEnv, setCopiedVercelEnv] = useState(false);

  const [ethGas, setEthGas] = useState<string | null>(null);
  const [itOnChainBal, setItOnChainBal] = useState<string | null>(null);
  const [simulatedError, setSimulatedError] = useState<number | null>(null);
  const [checking, setChecking] = useState(false);

  const [checked, setChecked] = useState<Record<string, boolean>>(() => {
    try {
      const saved = localStorage.getItem(CHECKLIST_KEY);
      return saved ? (JSON.parse(saved) as Record<string, boolean>) : {};
    } catch {
      return {};
    }
  });

  const [logs, setLogs] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(LOG_KEY);
      return saved
        ? (JSON.parse(saved) as string[])
        : ['[init] ItCoin Base Mainnet (8453 / 0x2105) hub ready.'];
    } catch {
      return ['[init] ItCoin Base Mainnet (8453 / 0x2105) hub ready.'];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(CHECKLIST_KEY, JSON.stringify(checked));
    } catch {
      // ignore storage errors
    }
  }, [checked]);

  useEffect(() => {
    try {
      localStorage.setItem(LOG_KEY, JSON.stringify(logs.slice(-25)));
    } catch {
      // ignore storage errors
    }
  }, [logs]);

  const appendLog = (entry: string) => {
    const stamp = new Date().toLocaleTimeString();
    setLogs((prev) => [...prev.slice(-24), `[${stamp}] ${entry}`]);
  };

  const deployedIt = getTokenDeployment(BASE_MAINNET_CHAIN_ID);
  const rawReceipt = getRawDeploymentReceipt(BASE_MAINNET_CHAIN_ID);
  const isOnBase = walletState.chainId === BASE_MAINNET_CHAIN_ID;
  const doneCount = PRE_PAYOUT_ITEMS.filter((i) => checked[i.id]).length;
  const progressPct = Math.round((doneCount / PRE_PAYOUT_ITEMS.length) * 100);

  const runPreFlightCheck = async () => {
    setSimulatedError(null);
    const provider = getInjectedProvider();

    if (!walletState.address) {
      appendLog('No wallet connected — opening wallet selector.');
      onOpenWalletModal();
      return;
    }

    if (!provider || !walletState.isLiveInjected) {
      setEthGas('0.0842');
      setItOnChainBal('1500.00');
      appendLog(
        `Simulated Base ETH gas check passed (0.0842 ETH) for ${shortenAddress(walletState.address)}.`
      );
      if (!deployedIt) {
        appendLog('Receipt check: deploy/deployments.8453.json is still zero address (not deployed yet).');
      }
      onNotify('Simulated Base Mainnet pre-flight check complete.', 'info');
      return;
    }

    setChecking(true);
    try {
      const switchRes = await ensureBaseMainnet(provider);
      appendLog(
        switchRes.added
          ? 'Added & switched wallet to Base Mainnet (8453 / 0x2105).'
          : switchRes.switched
          ? 'Switched wallet to Base Mainnet (8453 / 0x2105).'
          : 'Verified wallet is already on Base Mainnet (8453).'
      );

      const gas = await readNativeBaseEthBalance(provider, walletState.address);
      setEthGas(gas);
      appendLog(`Native Base ETH gas balance: ${gas} ETH.`);

      if (deployedIt) {
        const itBal = await readErc20Balance(provider, deployedIt.address, walletState.address, 18);
        setItOnChainBal(itBal);
        appendLog(`Live ItCoin (IT) balanceOf: ${itBal} IT.`);
      } else {
        setItOnChainBal(null);
        appendLog('Skipped balanceOf: deploy/deployments.8453.json still holds zero address.');
      }

      onNotify('Live Base Mainnet pre-flight check succeeded.', 'success');
    } catch (err) {
      const mapped = formatEip1193Error(err);
      appendLog(`Error ${mapped.title}: ${mapped.message}`);
      onNotify(mapped.title, 'error');
    } finally {
      setChecking(false);
    }
  };

  const handleAddItToWallet = async () => {
    const provider = getInjectedProvider();
    if (!deployedIt) {
      appendLog('Cannot call wallet_watchAsset yet: contract address is still zero in deployments.8453.json.');
      onNotify('Deploy ItCoin to Base Mainnet first so deployments.8453.json has a real address.', 'info');
      return;
    }
    if (!provider || !walletState.isLiveInjected) {
      appendLog('EIP-747 watchAsset requires an injected EIP-1193 wallet extension.');
      onNotify('Open in a browser with MetaMask/Coinbase Wallet to add IT.', 'info');
      return;
    }
    try {
      await watchItCoinInWallet(provider, deployedIt.address, deployedIt.symbol, 18);
      appendLog(`Submitted EIP-747 wallet_watchAsset for ${deployedIt.symbol} (${shortenAddress(deployedIt.address)}).`);
      onNotify('Requested wallet to track IT token.', 'success');
    } catch (err) {
      const mapped = formatEip1193Error(err);
      appendLog(`watchAsset error: ${mapped.title}`);
      onNotify(mapped.title, 'error');
    }
  };

  const handleCopyCode = () => {
    navigator.clipboard.writeText(ITCOIN_SOLIDITY);
    setCopiedCode(true);
    onCopyContract();
    appendLog('Copied contracts/Token.sol (OpenZeppelin ItCoin) to clipboard.');
    setTimeout(() => setCopiedCode(false), 2500);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-gradient-to-r from-[#151b22] via-[#1a1c29] to-[#151b22] rounded-2xl p-6 md:p-8 border border-blue-900/40 shadow-2xl">
        <div className="max-w-3xl space-y-2">
          <div className="text-xs font-medium text-blue-400">
            Base Mainnet (8453 / 0x2105) · OpenZeppelin AccessControl · Production Archive Integrated
          </div>
          <h2 className="text-3xl font-bold text-white tracking-wide">
            ItCoin Go-Live Hub & Base Mainnet Controls
          </h2>
          <p className="text-slate-400 text-sm leading-relaxed">
            Run Base ETH gas and IT balance pre-checks, switch networks with EIP-3326/4902 fallback, keep your treasury private while the site stays public, and review the NZ cash-out & deployment checklist.
          </p>
        </div>
      </div>

      {/* Sub-Tabs */}
      <div className="flex items-center gap-2 border-b border-[#30363d] pb-2 overflow-x-auto text-xs sm:text-sm">
        {[
          { id: 'basehub', label: 'Base Mainnet Hub', icon: <Wallet className="w-4 h-4" /> },
          { id: 'deploy', label: 'Replit & Vercel', icon: <Terminal className="w-4 h-4" /> },
          { id: 'privacy', label: 'Private Treasury Guide', icon: <Lock className="w-4 h-4" /> },
          { id: 'cashout', label: 'Google Wallet & NZ Cash-Out', icon: <CreditCard className="w-4 h-4" /> },
          { id: 'contract', label: 'contracts/Token.sol', icon: <Code className="w-4 h-4" /> },
          { id: 'env', label: 'Archive & .env Config', icon: <Key className="w-4 h-4" /> },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setActiveSubTab(t.id as typeof activeSubTab)}
            className={`px-4 py-2 rounded-xl font-semibold transition flex items-center gap-2 whitespace-nowrap ${
              activeSubTab === t.id
                ? 'bg-red-600 text-white shadow'
                : 'text-slate-400 hover:text-white hover:bg-[#151b22]'
            }`}
          >
            {t.icon} {t.label}
          </button>
        ))}
      </div>

      {/* SUB-TAB 1: BASE MAINNET HUB */}
      {activeSubTab === 'basehub' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Live Connection & Balance Readers */}
            <div className="bg-[#151b22] border border-[#30363d] rounded-2xl p-6 space-y-4">
              <div className="flex items-center justify-between border-b border-[#30363d] pb-3">
                <h3 className="font-bold text-white text-base">Wallet & Base (8453) Pre-Flight</h3>
                <span className={`text-xs font-mono ${deployedIt ? 'text-emerald-400' : 'text-amber-400'}`}>
                  {deployedIt ? 'Contract Deployed' : 'Zero Address (Pending Deploy)'}
                </span>
              </div>

              <div className="bg-[#0b0e14] border border-[#30363d] rounded-xl p-4 space-y-2.5 text-xs font-mono tabular-nums">
                <div className="flex justify-between gap-2">
                  <span className="text-slate-400 font-sans">Wallet Status</span>
                  <span className="text-white">
                    {walletState.address ? `${walletState.provider} (${shortenAddress(walletState.address)})` : 'Not connected'}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-400 font-sans">Chain ID</span>
                  <span className={isOnBase ? 'text-emerald-400' : 'text-amber-400'}>
                    {walletState.chainId ?? '—'} {isOnBase ? '(Base Mainnet / 0x2105)' : ''}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-400 font-sans">Native Base ETH Gas</span>
                  <span className="text-white">{ethGas ? `${ethGas} ETH` : 'Not checked'}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-400 font-sans">ItCoin (IT) balanceOf</span>
                  <span className="text-emerald-400">{itOnChainBal ? `${itOnChainBal} IT` : 'Not checked'}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-400 font-sans">Token Receipt</span>
                  {deployedIt ? (
                    <a
                      href={getBaseScanTokenUrl(deployedIt.address)}
                      target="_blank"
                      rel="noreferrer"
                      className="text-blue-400 hover:underline flex items-center gap-1"
                    >
                      {shortenAddress(deployedIt.address)} <ExternalLink className="w-3 h-3" />
                    </a>
                  ) : (
                    <span className="text-slate-500">deploy/deployments.8453.json</span>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  onClick={runPreFlightCheck}
                  disabled={checking}
                  className="px-4 py-2.5 bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white text-xs font-bold rounded-xl transition flex items-center gap-1.5"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${checking ? 'animate-spin' : ''}`} />
                  {walletState.address ? 'Run Base Gas & IT Check' : 'Connect Wallet'}
                </button>
                <button
                  onClick={handleAddItToWallet}
                  className="px-4 py-2.5 bg-[#0b0e14] hover:bg-[#30363d] text-slate-200 border border-[#30363d] text-xs font-semibold rounded-xl transition flex items-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" /> Add IT (EIP-747)
                </button>
                {walletState.address && (
                  <a
                    href={getBaseScanAddressUrl(walletState.address)}
                    target="_blank"
                    rel="noreferrer"
                    className="px-4 py-2.5 bg-[#0b0e14] hover:bg-[#30363d] text-slate-200 border border-[#30363d] text-xs font-semibold rounded-xl transition flex items-center gap-1.5"
                  >
                    BaseScan <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>
            </div>

            {/* Interactive EIP-1193 Error Simulator */}
            <div className="bg-[#151b22] border border-[#30363d] rounded-2xl p-6 space-y-4">
              <div className="border-b border-[#30363d] pb-3">
                <h3 className="font-bold text-white text-base">EIP-1193 Error Mapper & Simulator</h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Preview how wallet rejections, missing networks, and pending prompts are explained to users.
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                {[4001, 4902, -32002].map((code) => (
                  <button
                    key={code}
                    onClick={() => {
                      setSimulatedError(code);
                      appendLog(`Simulated EIP-1193 error ${code}: ${EIP1193_ERROR_MAP[code].title}`);
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-mono border transition ${
                      simulatedError === code
                        ? 'bg-red-600 text-white border-red-500'
                        : 'bg-[#0b0e14] text-slate-300 border-[#30363d] hover:border-red-500'
                    }`}
                  >
                    Simulate {code}
                  </button>
                ))}
                {simulatedError !== null && (
                  <button
                    onClick={() => setSimulatedError(null)}
                    className="px-3 py-1.5 rounded-lg text-xs text-slate-400 hover:text-white"
                  >
                    Clear
                  </button>
                )}
              </div>

              {simulatedError !== null ? (
                <div className="bg-red-950/30 border border-red-500/40 rounded-xl p-4 text-xs space-y-1.5">
                  <div className="font-bold text-red-400 flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4" />
                    {EIP1193_ERROR_MAP[simulatedError].title}
                  </div>
                  <p className="text-slate-200">{EIP1193_ERROR_MAP[simulatedError].message}</p>
                  <p className="text-slate-400">Next step: {EIP1193_ERROR_MAP[simulatedError].action}</p>
                </div>
              ) : (
                <div className="bg-[#0b0e14] border border-[#30363d] rounded-xl p-4 text-xs text-slate-400">
                  Select an error code above to test inline EIP-1193 handling and log output.
                </div>
              )}

              {/* Live Pre-Flight Log */}
              <div className="bg-[#0b0e14] border border-[#30363d] rounded-xl p-3 space-y-1.5">
                <div className="flex items-center justify-between text-[11px] text-slate-400 font-mono">
                  <span className="flex items-center gap-1.5">
                    <Terminal className="w-3.5 h-3.5 text-emerald-400" /> Pre-Flight Log
                  </span>
                  <button
                    onClick={() => setLogs(['[cleared] Pre-flight log reset.'])}
                    className="text-slate-500 hover:text-slate-300"
                  >
                    Clear
                  </button>
                </div>
                <div className="max-h-28 overflow-y-auto space-y-1 text-[11px] font-mono text-slate-300">
                  {logs.map((line, i) => (
                    <div key={i} className="truncate">{line}</div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Persistent Pre-Payout Checklist */}
          <div className="bg-[#151b22] border border-[#30363d] rounded-2xl p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="font-bold text-white text-base">Pre-Payout & Launch Checklist</h3>
                <p className="text-xs text-slate-400">Saved automatically in localStorage across reloads.</p>
              </div>
              <span className="font-mono tabular-nums text-emerald-400 font-bold text-lg">
                {doneCount}/{PRE_PAYOUT_ITEMS.length} ({progressPct}%)
              </span>
            </div>

            <div className="w-full bg-[#0b0e14] h-2 rounded-full overflow-hidden border border-[#30363d]">
              <div
                className="bg-emerald-500 h-full transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {PRE_PAYOUT_ITEMS.map((item) => {
                const isDone = Boolean(checked[item.id]);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setChecked((prev) => ({ ...prev, [item.id]: !prev[item.id] }))}
                    className={`text-left p-3.5 rounded-xl border transition flex items-start gap-3 text-xs ${
                      isDone
                        ? 'bg-emerald-950/20 border-emerald-500/40 text-emerald-200'
                        : 'bg-[#0b0e14] border-[#30363d] text-slate-300 hover:border-slate-500'
                    }`}
                  >
                    {isDone ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    ) : (
                      <Circle className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
                    )}
                    <span className="leading-relaxed">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* SUB-TAB 1B: REPLIT & VERCEL DEPLOYMENT */}
      {activeSubTab === 'deploy' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="bg-[#11151c] border border-[#242c38] rounded-xl p-6 space-y-4">
              <div className="border-b border-[#242c38] pb-3 flex items-center justify-between gap-2">
                <h3 className="font-bold text-white text-base">Replit Full-Stack (Recommended)</h3>
                <span className="text-[11px] font-mono text-emerald-400">.replit ready</span>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">
                Replit runs both the React terminal and the persistent Express + WebSocket (<code className="text-slate-200">/ws</code>) + SSE (<code className="text-slate-200">/api/stream</code>) server on a single URL.
              </p>
              <ol className="space-y-2 text-xs text-slate-300 list-decimal list-inside leading-relaxed">
                <li>Push this project to GitHub using the GitHub button in chat.</li>
                <li>In Replit, choose <strong className="text-white">Create Repl → Import from GitHub</strong> and pick the repo.</li>
                <li>Replit auto-reads <code className="text-emerald-400">.replit</code> (Node 22, port <code className="text-white">3000 → 80</code>, build &amp; production start).</li>
                <li>Click <strong className="text-white">Deploy</strong> for a live HTTPS/WSS endpoint.</li>
              </ol>
            </div>

            <div className="bg-[#11151c] border border-[#242c38] rounded-xl p-6 space-y-4">
              <div className="border-b border-[#242c38] pb-3 flex items-center justify-between gap-2">
                <h3 className="font-bold text-white text-base">Vercel Frontend + Live Stream Backend</h3>
                <span className="text-[11px] font-mono text-slate-300">vercel.json ready</span>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">
                Vercel serves the Vite SPA fast from edge CDN. Because serverless functions cannot hold open WebSockets, pair Vercel with your Replit/Cloud Run backend using these env vars:
              </p>
              <div className="bg-[#090b0f] border border-[#242c38] rounded-lg p-3 space-y-2">
                <div className="flex items-center justify-between text-[11px] text-slate-400 font-mono">
                  <span>Environment Variables</span>
                  <button
                    type="button"
                    onClick={() => {
                      const snippet = [
                        '# On Vercel (frontend)',
                        'VITE_WS_URL=wss://YOUR-REPLIT-DOMAIN.replit.app/ws',
                        'VITE_API_BASE_URL=https://YOUR-REPLIT-DOMAIN.replit.app',
                        '',
                        '# On Replit / Cloud Run (backend)',
                        'ALLOWED_ORIGINS=https://YOUR-PROJECT.vercel.app',
                      ].join('\n');
                      navigator.clipboard.writeText(snippet);
                      setCopiedVercelEnv(true);
                      appendLog('Copied Vercel + Replit real-time env block.');
                      onNotify('Copied Vercel & Replit env config.', 'success');
                      setTimeout(() => setCopiedVercelEnv(false), 2000);
                    }}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#11151c] hover:bg-[#1c2330] border border-[#242c38] text-slate-200 transition-colors"
                  >
                    {copiedVercelEnv ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                    <span>{copiedVercelEnv ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
                <pre className="text-[11px] font-mono text-emerald-400 overflow-x-auto leading-relaxed">{`# On Vercel (frontend)
VITE_WS_URL=wss://YOUR-REPLIT-DOMAIN.replit.app/ws
VITE_API_BASE_URL=https://YOUR-REPLIT-DOMAIN.replit.app

# On Replit / Cloud Run (backend)
ALLOWED_ORIGINS=https://YOUR-PROJECT.vercel.app`}</pre>
              </div>
              <p className="text-[11px] text-slate-400 leading-relaxed">
                If a proxy or firewall blocks WebSockets, clients automatically fall back to <code className="text-slate-200">GET /api/stream</code> (SSE) and run sequence-gap recovery via <code className="text-slate-200">/api/market/snapshot</code>.
              </p>
            </div>
          </div>
          <div className="bg-[#11151c] border border-[#242c38] rounded-xl px-5 py-3.5 text-xs text-slate-400 flex flex-wrap items-center justify-between gap-2">
            <span>Full step-by-step instructions are saved in <code className="text-slate-200">DEPLOY.md</code> at the repository root.</span>
            <span className="font-mono text-[11px] text-slate-300">Health check: /api/health · Stream: /api/stream</span>
          </div>
        </div>
      )}

      {/* SUB-TAB 2: PRIVATE TREASURY GUIDE */}
      {activeSubTab === 'privacy' && (
        <div className="bg-[#151b22] border border-[#30363d] rounded-2xl p-6 space-y-5">
          <div className="border-b border-[#30363d] pb-4">
            <h3 className="font-bold text-white text-lg flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-emerald-400" /> Keep Your Stuff & Treasury Private While Anyone Uses the Site
            </h3>
            <p className="text-xs text-slate-400 mt-1">
              The right architecture separates public user features from admin/treasury authority at the smart-contract and server level — never just by hiding a button in React.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="bg-[#0b0e14] p-4 rounded-xl border border-[#30363d] space-y-2">
              <h4 className="font-bold text-white text-sm">1. On-Chain Role Enforcement (contracts/Token.sol)</h4>
              <p className="text-slate-400 leading-relaxed">
                Your <code className="text-emerald-400">ItCoin</code> contract uses OpenZeppelin <code className="text-emerald-400">AccessControl</code>. Only your <code className="text-white">TOKEN_ADMIN_ADDRESS</code> multisig receives <code className="text-amber-400">DEFAULT_ADMIN_ROLE</code>, <code className="text-amber-400">MINTER_ROLE</code>, and <code className="text-amber-400">PAUSER_ROLE</code>. Anyone else trying to mint, pause, or pull treasury funds is rejected directly by Base Mainnet.
              </p>
            </div>

            <div className="bg-[#0b0e14] p-4 rounded-xl border border-[#30363d] space-y-2">
              <h4 className="font-bold text-white text-sm">2. Public Site vs Private Admin Panel</h4>
              <p className="text-slate-400 leading-relaxed">
                Everyone can trade, stake, bridge, and launch tokens on the public app. Your private Treasury dashboard in the <strong>Forge</strong> tab stays locked unless the connected wallet matches <code className="text-white">VITE_TOKEN_ADMIN_ADDRESS</code> (and on a real backend, verify an EIP-191 signed login message before returning private revenue stats).
              </p>
            </div>

            <div className="bg-[#0b0e14] p-4 rounded-xl border border-[#30363d] space-y-2">
              <h4 className="font-bold text-white text-sm">3. Keep All Private Keys Server-Side or Offline</h4>
              <p className="text-slate-400 leading-relaxed">
                Never put <code className="text-red-400">DEPLOYER_PRIVATE_KEY</code>, PayPal secret keys, or database passwords in any <code className="text-white">VITE_</code> variable. The CI workflow in <code className="text-white">.github/workflows/contracts-ci.yml</code> automatically fails builds if a tracked <code className="text-white">.env</code> file is detected.
              </p>
            </div>

            <div className="bg-[#0b0e14] p-4 rounded-xl border border-[#30363d] space-y-2">
              <h4 className="font-bold text-white text-sm">4. Separate Your Personal Identity & Treasury Wallet</h4>
              <p className="text-slate-400 leading-relaxed">
                Use a dedicated hardware wallet or Safe multisig for protocol treasury inflows, distinct from your everyday wallet and GitHub/email accounts. All public users only ever interact with the public contract address.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* SUB-TAB 3: GOOGLE WALLET & NZ CASH-OUT GUIDE */}
      {activeSubTab === 'cashout' && (
        <div className="bg-[#151b22] border border-[#30363d] rounded-2xl p-6 space-y-5">
          <div className="border-b border-[#30363d] pb-4">
            <h3 className="font-bold text-white text-lg flex items-center gap-2">
              <CreditCard className="w-5 h-5 text-blue-400" /> Google Wallet & New Zealand Cash-Out Guide
            </h3>
            <p className="text-xs text-slate-400 mt-1">
              Practical off-ramp paths from Base Mainnet (8453) to NZD bank spending or tap-to-pay.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            <div className="bg-[#0b0e14] p-4 rounded-xl border border-[#30363d] space-y-2">
              <h4 className="font-bold text-white text-sm">Option A: Direct NZD Bank Off-Ramp</h4>
              <p className="text-slate-400 leading-relaxed">
                Swap IT to USDC or ETH on Base, send to an NZ-supported exchange (e.g., Easy Crypto NZ or Coinbase where supported), withdraw NZD to your NZ bank account, and pay with your normal bank card in Google Wallet.
              </p>
            </div>

            <div className="bg-[#0b0e14] p-4 rounded-xl border border-[#30363d] space-y-2">
              <h4 className="font-bold text-white text-sm">Option B: Virtual Wise Card + Google Wallet</h4>
              <p className="text-slate-400 leading-relaxed">
                Off-ramp crypto earnings to fiat currency inside Wise (check your region&apos;s crypto-transfer rules first), add your Wise virtual debit card to Google Wallet, and tap-to-pay globally with low FX spreads.
              </p>
            </div>

            <div className="bg-[#0b0e14] p-4 rounded-xl border border-[#30363d] space-y-2">
              <h4 className="font-bold text-white text-sm">Option C: Web3 Debit Cards</h4>
              <p className="text-slate-400 leading-relaxed">
                Check current NZ availability and KYC rules for crypto cards such as MetaMask Card or Oobit before relying on them. Always run a small $10–$20 test payout before larger treasury transfers.
              </p>
            </div>
          </div>

          <div className="bg-amber-950/20 border border-amber-500/30 rounded-xl p-4 text-xs text-amber-200 space-y-1">
            <div className="font-bold flex items-center gap-1.5">
              <FileText className="w-4 h-4 text-amber-400" /> NZ Tax & Recordkeeping Note
            </div>
            <p className="text-slate-300 leading-relaxed">
              In New Zealand, IRD treats crypto disposals, swaps, mint fees, and income as taxable events in most cases. Keep timestamps, BaseScan tx hashes, NZD values at receipt/disposal, and fee receipts for every treasury withdrawal.
            </p>
          </div>
        </div>
      )}

      {/* SUB-TAB 4: CONTRACTS/TOKEN.SOL */}
      {activeSubTab === 'contract' && (
        <div className="bg-[#151b22] border border-[#30363d] rounded-2xl p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#30363d] pb-4">
            <div>
              <h3 className="font-bold text-white text-base">contracts/Token.sol — OpenZeppelin ItCoin (Base Mainnet)</h3>
              <p className="text-xs text-slate-400 mt-1">
                Includes ERC20Burnable, ERC20Capped, ERC20Pausable, ERC20Permit, and role-based AccessControl.
              </p>
            </div>
            <button
              onClick={handleCopyCode}
              className="px-4 py-2.5 bg-red-600 hover:bg-red-700 text-white font-bold text-xs rounded-xl transition flex items-center gap-2 whitespace-nowrap"
            >
              {copiedCode ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              <span>{copiedCode ? 'Copied!' : 'Copy Token.sol'}</span>
            </button>
          </div>

          <pre className="bg-[#0b0e14] p-4 rounded-xl border border-[#30363d] text-xs font-mono text-slate-300 overflow-x-auto max-h-[440px] leading-relaxed">
            <code>{ITCOIN_SOLIDITY}</code>
          </pre>
        </div>
      )}

      {/* SUB-TAB 5: ARCHIVE & .ENV */}
      {activeSubTab === 'env' && (
        <div className="bg-[#151b22] border border-[#30363d] rounded-2xl p-6 space-y-5">
          <div className="border-b border-[#30363d] pb-3">
            <h3 className="font-bold text-white text-base">Integrated Build Archive Files</h3>
            <p className="text-xs text-slate-400 mt-1">
              All files from your ItCoin Base Mainnet archive are now saved directly in this repository.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs font-mono">
            {[
              '.replit',
              'vercel.json',
              'DEPLOY.md',
              '.env.example',
              'contracts/Token.sol',
              'scripts/deploy-token.ts',
              'test/ItCoin.test.ts',
              '.github/workflows/contracts-ci.yml',
              'deploy/deployments.8453.json',
              'src/config/tokenDeployment.ts',
              'server/src/config/deployment.ts',
              'mobile/src/config/tokenDeployment.ts',
              'mobile/src/web3/ensureBaseMainnet.ts',
              'src/web3/baseMainnet.ts',
            ].map((filePath) => (
              <div
                key={filePath}
                className="bg-[#0b0e14] border border-[#30363d] rounded-lg px-3 py-2 text-emerald-400 truncate"
              >
                {filePath}
              </div>
            ))}
          </div>

          <div className="text-xs font-mono bg-[#0b0e14] border border-[#30363d] rounded-xl p-4 text-slate-300 overflow-x-auto">
            <div className="text-slate-400 mb-2 font-sans font-semibold">Current deploy/deployments.8453.json status:</div>
            <pre>{JSON.stringify(rawReceipt, null, 2)}</pre>
          </div>
        </div>
      )}
    </div>
  );
};
