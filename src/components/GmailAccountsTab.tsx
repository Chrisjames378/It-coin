import React, { useCallback, useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import {
  Coin,
  LimitOrder,
  PortfolioHolding,
  StakingPool,
  LendingState,
  StockAsset,
  WalletState,
} from '../types';
import {
  fetchGmailMessages,
  fetchGmailProfile,
  GmailAuthError,
  GmailMessageItem,
  GmailProfile,
  sendGmailMessage,
} from '../services/gmail';
import {
  buildSafeMailtoHref,
  DEFAULT_PROTONMAIL_ADDRESS,
  isValidEmail,
  PROTON_WEBMAIL_URL,
} from '../config/email';
import { shortenAddress } from '../web3/baseMainnet';
import {
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  FileText,
  Inbox,
  Lock,
  LogOut,
  Mail,
  Pencil,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  ShieldCheck,
  Wallet,
  X,
} from 'lucide-react';

interface GmailAccountsTabProps {
  authUser: User | null;
  gmailToken: string | null;
  isVerifiedAdmin: boolean;
  walletState: WalletState;
  userUSD: number;
  portfolio: Record<string, PortfolioHolding>;
  coins: Coin[];
  stocks: StockAsset[];
  stakingData: { IT: StakingPool; USD: StakingPool };
  lendingData: LendingState;
  limitOrders: LimitOrder[];
  protonEmail: string;
  onUpdateProtonEmail: (email: string) => void;
  autoDraftDigest?: boolean;
  onDigestConsumed?: () => void;
  onConnectGmail: () => Promise<void>;
  onDisconnectGmail: () => Promise<void>;
  onOpenWalletModal: () => void;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export const GmailAccountsTab: React.FC<GmailAccountsTabProps> = ({
  authUser,
  gmailToken,
  isVerifiedAdmin,
  walletState,
  userUSD,
  portfolio,
  coins,
  stocks,
  stakingData,
  lendingData,
  limitOrders,
  protonEmail,
  onUpdateProtonEmail,
  autoDraftDigest,
  onDigestConsumed,
  onConnectGmail,
  onDisconnectGmail,
  onOpenWalletModal,
  onNotify,
}) => {
  const [profile, setProfile] = useState<GmailProfile | null>(null);
  const [messages, setMessages] = useState<GmailMessageItem[]>([]);
  const [selectedMsg, setSelectedMsg] = useState<GmailMessageItem | null>(null);
  const [searchInput, setSearchInput] = useState<string>('');
  const [activeQuery, setActiveQuery] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isConnecting, setIsConnecting] = useState<boolean>(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [needsReauth, setNeedsReauth] = useState<boolean>(false);

  const [composeTo, setComposeTo] = useState<string>('');
  const [composeSubject, setComposeSubject] = useState<string>('');
  const [composeBody, setComposeBody] = useState<string>('');
  const [isConfirmOpen, setIsConfirmOpen] = useState<boolean>(false);
  const [isSending, setIsSending] = useState<boolean>(false);

  const [copiedProton, setCopiedProton] = useState<boolean>(false);
  const [editingProton, setEditingProton] = useState<boolean>(false);
  const [protonDraft, setProtonDraft] = useState<string>(protonEmail);

  useEffect(() => {
    setProtonDraft(protonEmail);
  }, [protonEmail]);

  const buildDigestPayload = useCallback(() => {
    const itPrice = coins.find((c) => c.symbol === 'IT')?.price || 1;
    let cryptoVal = 0;
    let stockVal = 0;
    const cryptoLines: string[] = [];
    const stockLines: string[] = [];

    for (const sym of Object.keys(portfolio)) {
      const amt = portfolio[sym]?.amount || 0;
      if (amt <= 0) continue;
      const coin = coins.find((c) => c.symbol === sym);
      if (coin) {
        const val = amt * coin.price;
        cryptoVal += val;
        cryptoLines.push(
          `- ${sym}: ${amt.toFixed(2)} ($${coin.price.toFixed(coin.price < 1 ? 4 : 2)}) = $${val.toFixed(2)}`
        );
        continue;
      }
      const stock = stocks.find((s) => s.symbol === sym);
      if (stock) {
        const val = amt * stock.price;
        stockVal += val;
        stockLines.push(`- ${sym}: ${amt.toFixed(4)} sh ($${stock.price.toFixed(2)}) = $${val.toFixed(2)}`);
      }
    }

    const stakedITVal = (stakingData.IT.staked + stakingData.IT.reward) * itPrice;
    const stakedUSDVal = stakingData.USD.staked + stakingData.USD.reward;
    const collateralVal = lendingData.depositedIT * itPrice;
    const openOrders = limitOrders.filter((o) => o.status === 'open');
    const netWorth =
      userUSD + cryptoVal + stockVal + stakedITVal + stakedUSDVal + collateralVal - lendingData.borrowedUSD;

    const subject = `IT Coin Snapshot — $${netWorth.toLocaleString('en-US', { maximumFractionDigits: 2 })} Net Worth`;
    const body = [
      'IT Coin Protocol & Wall St. Terminal — Account Snapshot',
      `Generated: ${new Date().toLocaleString()}`,
      `Account: ${profile?.emailAddress || authUser?.email || 'Local Terminal User'}`,
      `ProtonMail Contact: ${protonEmail}`,
      `Linked Wallet: ${walletState.address || 'Not linked'}`,
      '',
      `Total Estimated Net Worth: $${netWorth.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
      `Available USD Cash: $${userUSD.toFixed(2)}`,
      `Borrowed Debt: -$${lendingData.borrowedUSD.toFixed(2)}`,
      '',
      'Crypto Holdings:',
      ...(cryptoLines.length > 0 ? cryptoLines : ['- None']),
      '',
      'Wall St. Holdings:',
      ...(stockLines.length > 0 ? stockLines : ['- None']),
      '',
      `Open Limit Orders: ${openOrders.length}`,
      ...openOrders.slice(0, 8).map(
        (o) => `- ${o.mode.toUpperCase()} ${o.symbol} @ $${o.limitPrice.toFixed(o.limitPrice < 1 ? 4 : 2)}`
      ),
    ].join('\n');

    return { subject, body };
  }, [
    coins,
    stocks,
    portfolio,
    stakingData,
    lendingData,
    limitOrders,
    userUSD,
    profile?.emailAddress,
    authUser?.email,
    protonEmail,
    walletState.address,
  ]);

  const loadInbox = useCallback(
    async (queryText: string) => {
      if (!gmailToken) return;
      setIsLoading(true);
      setErrorText(null);
      setNeedsReauth(false);
      try {
        const [prof, msgs] = await Promise.all([
          fetchGmailProfile(gmailToken),
          fetchGmailMessages(gmailToken, { maxResults: 12, query: queryText }),
        ]);
        setProfile(prof);
        setMessages(msgs);
        setComposeTo((prev) => prev || prof.emailAddress || authUser?.email || protonEmail);
        if (msgs.length > 0) {
          setSelectedMsg((prev) => (prev && msgs.some((m) => m.id === prev.id) ? prev : msgs[0]));
        } else {
          setSelectedMsg(null);
        }
      } catch (err) {
        if (err instanceof GmailAuthError) {
          setNeedsReauth(true);
          setErrorText(err.message);
        } else {
          setErrorText(err instanceof Error ? err.message : 'Unable to load Gmail messages.');
        }
      } finally {
        setIsLoading(false);
      }
    },
    [gmailToken, authUser?.email, protonEmail]
  );

  useEffect(() => {
    if (gmailToken) {
      void loadInbox(activeQuery);
    } else {
      setProfile(null);
      setMessages([]);
      setSelectedMsg(null);
      setErrorText(null);
      setNeedsReauth(false);
    }
  }, [gmailToken, activeQuery, loadInbox]);

  const loadLiveDigestIntoComposer = useCallback(
    (targetRecipient?: string) => {
      const { subject, body } = buildDigestPayload();
      if (targetRecipient) {
        setComposeTo(targetRecipient);
      } else {
        setComposeTo((prev) => prev || profile?.emailAddress || authUser?.email || protonEmail);
      }
      setComposeSubject(subject);
      setComposeBody(body);
    },
    [buildDigestPayload, profile?.emailAddress, authUser?.email, protonEmail]
  );

  useEffect(() => {
    if (autoDraftDigest) {
      loadLiveDigestIntoComposer();
      onDigestConsumed?.();
    }
  }, [autoDraftDigest, loadLiveDigestIntoComposer, onDigestConsumed]);

  const handleConnectClick = async () => {
    setIsConnecting(true);
    setErrorText(null);
    try {
      await onConnectGmail();
      setNeedsReauth(false);
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : 'Sign-in was cancelled or blocked.');
    } finally {
      setIsConnecting(false);
    }
  };

  const handleCopyProton = async () => {
    try {
      await navigator.clipboard.writeText(protonEmail);
      setCopiedProton(true);
      onNotify(`Copied ${protonEmail}.`, 'success');
      window.setTimeout(() => setCopiedProton(false), 1800);
    } catch {
      onNotify('Copy failed — select the address manually.', 'error');
    }
  };

  const handleSaveProton = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = protonDraft.trim();
    if (!isValidEmail(clean)) {
      onNotify('Enter a valid ProtonMail or email address.', 'error');
      return;
    }
    onUpdateProtonEmail(clean);
    setEditingProton(false);
    onNotify(`ProtonMail address saved: ${clean}.`, 'success');
  };

  const handleRequestSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValidEmail(composeTo)) {
      onNotify('Enter a valid recipient email address.', 'error');
      return;
    }
    if (!composeSubject.trim()) {
      onNotify('Enter a subject line before sending.', 'error');
      return;
    }
    if (!composeBody.trim()) {
      onNotify('Write a message body or load the portfolio digest.', 'error');
      return;
    }
    setIsConfirmOpen(true);
  };

  const handleConfirmSend = async () => {
    if (!gmailToken) {
      setIsConfirmOpen(false);
      setNeedsReauth(true);
      return;
    }
    setIsSending(true);
    try {
      await sendGmailMessage(gmailToken, {
        to: composeTo.trim(),
        subject: composeSubject.trim(),
        body: composeBody,
      });
      setIsConfirmOpen(false);
      setComposeSubject('');
      setComposeBody('');
      onNotify(`Email sent to ${composeTo.trim()}.`, 'success');
      void loadInbox(activeQuery);
    } catch (err) {
      if (err instanceof GmailAuthError) {
        setNeedsReauth(true);
        setIsConfirmOpen(false);
      }
      onNotify(err instanceof Error ? err.message : 'Failed to send email.', 'error');
    } finally {
      setIsSending(false);
    }
  };

  const formatMsgDate = (raw: string) => {
    const parsed = new Date(raw);
    if (Number.isNaN(parsed.getTime())) return raw.slice(0, 16);
    return parsed.toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  };

  const digestPreview = buildDigestPayload();
  const protonMailtoHref = buildSafeMailtoHref(protonEmail, digestPreview.subject, digestPreview.body);
  const gmailConnected = Boolean(gmailToken && !needsReauth);

  return (
    <div className="space-y-6">
      {/* Mandatory Confirmation Dialog before sending any Gmail message */}
      {isConfirmOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#11151c] border border-[#3b4658] rounded-xl max-w-lg w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#242c38] pb-3">
              <h3 className="text-sm font-semibold text-white">Confirm Sending Email via Gmail</h3>
              <button
                type="button"
                onClick={() => setIsConfirmOpen(false)}
                className="text-slate-400 hover:text-white"
                aria-label="Close confirmation"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-2 text-xs">
              <div>
                <span className="text-slate-500">From:</span>{' '}
                <span className="font-mono text-slate-200">{profile?.emailAddress || authUser?.email}</span>
              </div>
              <div>
                <span className="text-slate-500">To:</span>{' '}
                <span className="font-mono text-white font-semibold">{composeTo}</span>
              </div>
              <div>
                <span className="text-slate-500">Subject:</span>{' '}
                <span className="text-white font-medium">{composeSubject}</span>
              </div>
              <pre className="mt-2 bg-[#090b0f] border border-[#242c38] rounded-lg p-3 text-[11px] font-mono text-slate-300 whitespace-pre-wrap max-h-48 overflow-y-auto">
                {composeBody}
              </pre>
            </div>
            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setIsConfirmOpen(false)}
                className="px-4 py-2 rounded-lg bg-[#090b0f] border border-[#242c38] text-xs text-slate-300 hover:text-white"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isSending}
                onClick={() => void handleConfirmSend()}
                className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-xs font-semibold text-white inline-flex items-center gap-1.5 disabled:opacity-60"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{isSending ? 'Sending...' : 'Confirm & Send'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ProtonMail Official Channel Card (Always accessible; zero fake inbox or password collection) */}
      <div className="bg-[#11151c] border border-[#242c38] rounded-xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-lg bg-violet-600/15 border border-violet-500/30 flex items-center justify-center text-violet-300 shrink-0">
              <Lock className="w-5 h-5" />
            </div>
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold text-white">Proton Mail Channel</span>
                <span className="text-[11px] text-violet-300 font-medium">Encrypted Contact</span>
              </div>

              {editingProton ? (
                <form onSubmit={handleSaveProton} className="flex flex-wrap items-center gap-2 pt-1">
                  <input
                    type="email"
                    value={protonDraft}
                    onChange={(e) => setProtonDraft(e.target.value)}
                    placeholder="name@protonmail.com"
                    className="bg-[#090b0f] border border-[#3b4658] rounded-lg px-3 py-1.5 text-xs font-mono text-white w-72 max-w-full focus:outline-none focus:border-violet-500"
                  />
                  <button
                    type="submit"
                    className="px-3 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-500 text-xs font-semibold text-white"
                  >
                    Save
                  </button>
                  {protonDraft !== DEFAULT_PROTONMAIL_ADDRESS && (
                    <button
                      type="button"
                      onClick={() => setProtonDraft(DEFAULT_PROTONMAIL_ADDRESS)}
                      className="px-2.5 py-1.5 rounded-lg bg-[#090b0f] border border-[#242c38] text-xs text-slate-300 hover:text-white inline-flex items-center gap-1"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Default</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setProtonDraft(protonEmail);
                      setEditingProton(false);
                    }}
                    className="px-2.5 py-1.5 rounded-lg text-xs text-slate-400 hover:text-white"
                  >
                    Cancel
                  </button>
                </form>
              ) : (
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="text-sm font-mono text-slate-100 break-all">{protonEmail}</span>
                  <button
                    type="button"
                    onClick={() => setEditingProton(true)}
                    className="text-slate-400 hover:text-white p-1 rounded transition-colors"
                    title="Edit ProtonMail address"
                    aria-label="Edit ProtonMail address"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              <p className="text-[11px] text-slate-400 max-w-2xl leading-relaxed">
                Proton Mail uses zero-knowledge encryption and does not expose a browser inbox API. Use this verified address for encrypted contact, mailto drafts, or forwarding live digests from Gmail.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void handleCopyProton()}
              className="px-3 py-1.5 rounded-lg bg-[#090b0f] hover:bg-[#1c2330] border border-[#242c38] text-xs text-slate-200 inline-flex items-center gap-1.5"
            >
              {copiedProton ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5 text-slate-400" />}
              <span>{copiedProton ? 'Copied' : 'Copy'}</span>
            </button>

            {protonMailtoHref && (
              <a
                href={protonMailtoHref}
                className="px-3 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-500 text-xs font-semibold text-white inline-flex items-center gap-1.5 transition-colors"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Send Snapshot</span>
              </a>
            )}

            {gmailConnected && (
              <button
                type="button"
                onClick={() => {
                  loadLiveDigestIntoComposer(protonEmail);
                  onNotify(`Loaded live snapshot addressed to ${protonEmail}.`, 'info');
                }}
                className="px-3 py-1.5 rounded-lg bg-[#090b0f] hover:bg-[#1c2330] border border-red-600/40 text-xs font-medium text-red-300 inline-flex items-center gap-1.5"
              >
                <Mail className="w-3.5 h-3.5" />
                <span>Draft via Gmail</span>
              </button>
            )}

            <a
              href={PROTON_WEBMAIL_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3 py-1.5 rounded-lg bg-[#090b0f] hover:bg-[#1c2330] border border-[#242c38] text-xs text-slate-300 hover:text-white inline-flex items-center gap-1.5"
            >
              <span>Open Proton</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>
      </div>

      {/* Gmail Section: Either Connect Prompt OR Live Inbox + Composer */}
      {!gmailConnected ? (
        <div className="bg-[#11151c] border border-[#242c38] rounded-xl p-8 sm:p-10 text-center space-y-5">
          <div className="w-11 h-11 rounded-xl bg-red-600/15 border border-red-600/30 flex items-center justify-center mx-auto">
            <Mail className="w-5 h-5 text-red-400" />
          </div>
          <div className="space-y-2">
            <h2 className="text-lg font-semibold text-white">
              {needsReauth ? 'Reconnect Your Gmail Account' : 'Connect Your Gmail Account'}
            </h2>
            <p className="text-xs sm:text-sm text-slate-400 max-w-md mx-auto leading-relaxed">
              {needsReauth
                ? 'Your Gmail session expired. Reconnect with Google to refresh your inbox and send account alerts.'
                : `Sign in with Google to view your live Gmail inbox, link your wallet, and send confirmed portfolio snapshots to ${protonEmail} or any recipient.`}
            </p>
          </div>

          {errorText && (
            <div className="text-xs text-red-400 bg-red-950/30 border border-red-600/30 rounded-lg px-4 py-2.5 max-w-md mx-auto">
              {errorText}
            </div>
          )}

          <div className="flex flex-col items-center gap-3 pt-1">
            <button
              type="button"
              disabled={isConnecting}
              onClick={handleConnectClick}
              className="inline-flex items-center gap-3 px-5 py-2.5 rounded-lg bg-white hover:bg-slate-100 text-[#1f1f1f] text-sm font-medium border border-slate-300 shadow-sm transition-colors disabled:opacity-60"
            >
              <svg viewBox="0 0 48 48" className="w-4 h-4 shrink-0" aria-hidden="true">
                <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
                <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
                <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
                <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
              </svg>
              <span>{isConnecting ? 'Connecting...' : 'Sign in with Google'}</span>
            </button>

            <div className="text-[11px] text-slate-500">
              Access tokens stay strictly in memory and clear automatically on sign-out.
            </div>
          </div>
        </div>
      ) : (
        <>
          {/* Connected Gmail Identity Card */}
          <div className="bg-[#11151c] border border-[#242c38] rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-11 h-11 rounded-lg bg-emerald-600/15 border border-emerald-600/30 flex items-center justify-center text-emerald-400 shrink-0">
                <Mail className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-sm font-semibold text-white truncate">
                    {profile?.emailAddress || authUser?.email || 'Connected Gmail'}
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11px] text-emerald-400 font-medium">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Connected
                  </span>
                  {isVerifiedAdmin && (
                    <span className="inline-flex items-center gap-1 text-[11px] text-amber-400 font-medium">
                      <ShieldCheck className="w-3.5 h-3.5" />
                      Admin
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-mono tabular-nums text-slate-400 mt-1">
                  <span>{profile ? `${profile.messagesTotal.toLocaleString()} messages` : 'Syncing profile...'}</span>
                  <span>{profile ? `${profile.threadsTotal.toLocaleString()} threads` : ''}</span>
                  <button
                    type="button"
                    onClick={onOpenWalletModal}
                    className="inline-flex items-center gap-1 text-slate-300 hover:text-white font-sans"
                  >
                    <Wallet className="w-3 h-3 text-slate-500" />
                    {walletState.address ? `Wallet ${shortenAddress(walletState.address)}` : 'Link Wallet'}
                  </button>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => void loadInbox(activeQuery)}
                className="px-3 py-1.5 rounded-lg bg-[#090b0f] hover:bg-[#1c2330] border border-[#242c38] text-xs text-slate-200 inline-flex items-center gap-1.5"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>
              <button
                type="button"
                onClick={() => void handleConnectClick()}
                className="px-3 py-1.5 rounded-lg bg-[#090b0f] hover:bg-[#1c2330] border border-[#242c38] text-xs text-slate-200"
              >
                Switch Account
              </button>
              <button
                type="button"
                onClick={() => void onDisconnectGmail()}
                className="px-3 py-1.5 rounded-lg bg-[#090b0f] hover:bg-red-950/40 border border-[#242c38] text-xs text-slate-300 hover:text-red-400 inline-flex items-center gap-1.5"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            </div>
          </div>

          {errorText && (
            <div className="bg-red-950/30 border border-red-600/30 rounded-xl px-4 py-3 flex items-center justify-between gap-3 text-xs text-red-300">
              <span>{errorText}</span>
              <button
                type="button"
                onClick={() => void loadInbox(activeQuery)}
                className="px-2.5 py-1 rounded bg-[#090b0f] border border-[#242c38] text-white"
              >
                Retry
              </button>
            </div>
          )}

          {/* Main Split: Inbox List + Reader (7) + Composer & Portfolio Digest (5) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <div className="lg:col-span-7 bg-[#11151c] border border-[#242c38] rounded-xl p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <h3 className="text-sm font-semibold text-white inline-flex items-center gap-2">
                  <Inbox className="w-4 h-4 text-slate-400" />
                  <span>Gmail Inbox</span>
                </h3>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    setActiveQuery(searchInput.trim());
                  }}
                  className="flex items-center gap-1.5 w-full sm:w-64"
                >
                  <div className="relative flex-1">
                    <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={searchInput}
                      onChange={(e) => setSearchInput(e.target.value)}
                      placeholder="Search Gmail..."
                      className="w-full bg-[#090b0f] border border-[#242c38] rounded-lg pl-8 pr-3 py-1.5 text-xs text-white focus:outline-none focus:border-red-500"
                    />
                  </div>
                  <button
                    type="submit"
                    className="px-2.5 py-1.5 rounded-lg bg-[#1c2330] hover:bg-[#273142] text-xs text-slate-200"
                  >
                    Go
                  </button>
                </form>
              </div>

              {isLoading ? (
                <div className="space-y-2.5">
                  {[1, 2, 3, 4].map((k) => (
                    <div key={k} className="h-14 rounded-lg bg-[#090b0f] border border-[#242c38]/50 animate-pulse" />
                  ))}
                </div>
              ) : messages.length === 0 ? (
                <div className="text-xs text-slate-500 py-10 text-center border border-dashed border-[#242c38] rounded-lg">
                  {activeQuery ? `No emails matched "${activeQuery}".` : 'Your Gmail inbox is empty.'}
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="max-h-64 overflow-y-auto divide-y divide-[#242c38]/60 border border-[#242c38] rounded-lg bg-[#090b0f]">
                    {messages.map((msg) => {
                      const isActive = selectedMsg?.id === msg.id;
                      return (
                        <button
                          key={msg.id}
                          type="button"
                          onClick={() => setSelectedMsg(msg)}
                          className={`w-full text-left px-3.5 py-2.5 transition-colors ${
                            isActive ? 'bg-[#1c2330]' : 'hover:bg-[#141922]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className={`truncate ${msg.unread ? 'text-white font-semibold' : 'text-slate-300'}`}>
                              {msg.subject}
                            </span>
                            <span className="text-[10px] font-mono text-slate-500 shrink-0">
                              {formatMsgDate(msg.date)}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-400 truncate mt-0.5">{msg.from}</div>
                        </button>
                      );
                    })}
                  </div>

                  {selectedMsg && (
                    <div className="bg-[#090b0f] border border-[#242c38] rounded-lg p-4 space-y-2.5">
                      <div className="space-y-1 border-b border-[#242c38] pb-2.5">
                        <div className="text-sm font-semibold text-white">{selectedMsg.subject}</div>
                        <div className="text-xs text-slate-400">From: {selectedMsg.from}</div>
                        <div className="text-[11px] font-mono text-slate-500">{selectedMsg.date}</div>
                      </div>
                      <pre className="text-xs text-slate-300 whitespace-pre-wrap font-sans leading-relaxed max-h-64 overflow-y-auto">
                        {selectedMsg.bodyText || selectedMsg.snippet || 'No text content.'}
                      </pre>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Compose & Portfolio Digest Sender */}
            <div className="lg:col-span-5 bg-[#11151c] border border-[#242c38] rounded-xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-white inline-flex items-center gap-2">
                  <Send className="w-4 h-4 text-slate-400" />
                  <span>Compose / Alerts</span>
                </h3>
                <button
                  type="button"
                  onClick={() => loadLiveDigestIntoComposer()}
                  className="px-2.5 py-1 rounded-lg bg-[#090b0f] hover:bg-[#1c2330] border border-[#242c38] text-[11px] text-amber-400 font-medium inline-flex items-center gap-1"
                >
                  <FileText className="w-3 h-3" />
                  <span>Load Snapshot</span>
                </button>
              </div>

              <form onSubmit={handleRequestSend} className="space-y-3 text-xs">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-slate-400">To</label>
                    <div className="flex items-center gap-2 text-[11px]">
                      <button
                        type="button"
                        onClick={() => setComposeTo(protonEmail)}
                        className="text-violet-300 hover:underline font-medium"
                      >
                        Use ProtonMail
                      </button>
                      {(profile?.emailAddress || authUser?.email) && (
                        <button
                          type="button"
                          onClick={() => setComposeTo(profile?.emailAddress || authUser?.email || '')}
                          className="text-slate-400 hover:text-white"
                        >
                          Use Self
                        </button>
                      )}
                    </div>
                  </div>
                  <input
                    type="email"
                    value={composeTo}
                    onChange={(e) => setComposeTo(e.target.value)}
                    placeholder="name@protonmail.com or name@gmail.com"
                    className="w-full bg-[#090b0f] border border-[#242c38] rounded-lg px-3 py-2 text-white focus:outline-none focus:border-red-500"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Subject</label>
                  <input
                    type="text"
                    value={composeSubject}
                    onChange={(e) => setComposeSubject(e.target.value)}
                    placeholder="Account update or trade note..."
                    className="w-full bg-[#090b0f] border border-[#242c38] rounded-lg px-3 py-2 text-white focus:outline-none focus:border-red-500"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Message</label>
                  <textarea
                    rows={8}
                    value={composeBody}
                    onChange={(e) => setComposeBody(e.target.value)}
                    placeholder="Write a message or click Load Snapshot to attach your live Crypto + Wall St. summary."
                    className="w-full bg-[#090b0f] border border-[#242c38] rounded-lg px-3 py-2 font-mono text-[11px] text-slate-200 focus:outline-none focus:border-red-500 resize-y"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full py-2.5 rounded-lg bg-red-600 hover:bg-red-700 text-white font-semibold inline-flex items-center justify-center gap-2 transition-colors"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Review & Send Email</span>
                </button>
                <div className="text-[11px] text-slate-500 text-center">
                  Always asks for explicit confirmation before sending via Gmail.
                </div>
              </form>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
