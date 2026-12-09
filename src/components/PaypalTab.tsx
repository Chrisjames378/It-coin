import React, { useEffect, useRef, useState } from 'react';
import { SubscriptionPlan } from '../types';
import { Check, CircleAlert, CreditCard, ShieldCheck } from 'lucide-react';

interface PaypalTabProps {
  activeSubscription: string | null;
  walletAddress: string | null;
  onSubscribe: (plan: SubscriptionPlan, subscriptionId: string) => void;
  onDepositUSD: (amount: number) => void;
}

declare global { interface Window { paypal?: any; } }

const plans: SubscriptionPlan[] = [
  { id: 'seeker', name: 'Scare Seeker VIP', tierKey: 'Seeker', price: 9.99, bonusIT: 500, features: ['500 $IT monthly airdrop', 'Advanced market indicators', 'Priority support'] },
  { id: 'master', name: 'Nightmare Master VIP', tierKey: 'Master', price: 29.99, bonusIT: 2500, popular: true, features: ['2,500 $IT monthly airdrop', 'DCA strategy tools', 'Reduced protocol fees'] },
  { id: 'syndicate', name: 'Pennywise Syndicate VIP', tierKey: 'Syndicate', price: 99.99, bonusIT: 10000, features: ['10,000 $IT monthly airdrop', 'Private governance access', 'Early launch access'] },
];

const planIds: Record<string, string | undefined> = {
  seeker: import.meta.env.VITE_PAYPAL_PLAN_SEEKER as string | undefined,
  master: import.meta.env.VITE_PAYPAL_PLAN_MASTER as string | undefined,
  syndicate: import.meta.env.VITE_PAYPAL_PLAN_SYNDICATE as string | undefined,
};

export const PaypalTab: React.FC<PaypalTabProps> = ({ activeSubscription, walletAddress, onSubscribe }) => {
  const paypalClientId = import.meta.env.VITE_PAYPAL_CLIENT_ID as string | undefined;
  const [sdkReady, setSdkReady] = useState(Boolean(window.paypal));
  const [sdkError, setSdkError] = useState<string | null>(null);
  const [linkedSubscriptionId, setLinkedSubscriptionId] = useState<string | null>(null);
  const [fulfillmentStatus, setFulfillmentStatus] = useState<'pending' | 'fulfilled' | 'failed' | null>(null);
  const [fulfillmentTx, setFulfillmentTx] = useState<string | null>(null);
  const renderedButtons = useRef<Set<string>>(new Set());
  const apiUrl = ((import.meta.env.VITE_PAYPAL_API_URL as string | undefined) || (import.meta.env.VITE_RELAYER_URL as string | undefined) || '').replace(/\/$/, '');
  const sessionHeaders = (): Record<string, string> => {
    const token = sessionStorage.getItem('it_coin_session');
    return token ? { authorization: `Bearer ${token}` } : {};
  };

  useEffect(() => {
    if (!paypalClientId || window.paypal) { setSdkReady(Boolean(window.paypal)); return; }
    const script = document.createElement('script');
    script.src = `https://www.paypal.com/sdk/js?client-id=${encodeURIComponent(paypalClientId)}&vault=true&intent=subscription`;
    script.async = true;
    script.onload = () => setSdkReady(true);
    script.onerror = () => setSdkError('PayPal could not be loaded. Check the client ID and allowed domains.');
    document.body.appendChild(script);
    return () => { script.remove(); };
  }, [paypalClientId]);

  useEffect(() => {
    if (!sdkReady || !window.paypal) return;
    plans.forEach((plan) => {
      const planId = planIds[plan.id];
      const container = document.getElementById(`paypal-button-${plan.id}`);
      if (!container || !planId || renderedButtons.current.has(plan.id)) return;
      renderedButtons.current.add(plan.id);
      window.paypal.Buttons({
        style: { layout: 'vertical', shape: 'rect', label: 'subscribe', color: plan.popular ? 'gold' : 'black', height: 38 },
        createSubscription: (_data: unknown, actions: any) => actions.subscription.create({ plan_id: planId }),
        onApprove: async (data: { subscriptionID: string }) => {
          if (!walletAddress) { setSdkError('Connect the wallet that should receive IT Coin before approving PayPal.'); return; }
          if (!apiUrl) { setSdkError('PayPal fulfillment service is not configured.'); return; }
          try {
            const response = await fetch(`${apiUrl}/api/paypal/link`, { method: 'POST', headers: { 'content-type': 'application/json', ...sessionHeaders() }, body: JSON.stringify({ subscriptionId: data.subscriptionID, planId, walletAddress }) });
            const body = await response.json() as { error?: string };
            if (!response.ok) throw new Error(body.error || 'PayPal subscription could not be linked.');
            setLinkedSubscriptionId(data.subscriptionID);
            setFulfillmentStatus('pending');
            setFulfillmentTx(null);
            onSubscribe(plan, data.subscriptionID);
            window.dispatchEvent(new CustomEvent('itcoin:subscription-linked', { detail: { plan: plan.id, subscriptionID: data.subscriptionID, walletAddress } }));
          } catch (error) { setSdkError(error instanceof Error ? error.message : 'PayPal fulfillment service unavailable.'); }
        },
        onError: () => setSdkError('PayPal could not complete this subscription. No plan was activated.'),
      }).render(container);
    });
  }, [apiUrl, sdkReady, onSubscribe, walletAddress]);

  useEffect(() => {
    if (!linkedSubscriptionId || !apiUrl || fulfillmentStatus === 'fulfilled' || fulfillmentStatus === 'failed') return;
    let cancelled = false;
    const poll = async () => {
      try {
        const response = await fetch(`${apiUrl}/api/paypal/subscription/${encodeURIComponent(linkedSubscriptionId)}`, { headers: sessionHeaders() });
        if (!response.ok) return;
        const body = await response.json() as { status?: 'pending' | 'fulfilled' | 'failed'; tx_hash?: string };
        if (!cancelled && body.status) { setFulfillmentStatus(body.status); setFulfillmentTx(body.tx_hash || null); }
      } catch { /* next poll retries */ }
    };
    poll(); const timer = window.setInterval(poll, 5000);
    return () => { cancelled = true; window.clearInterval(timer); };
  }, [apiUrl, fulfillmentStatus, linkedSubscriptionId]);

  return <div className="space-y-6">
    <section className="hero-panel p-7 md:p-10"><p className="eyebrow text-sky-300">Live billing</p><h2 className="display-title text-4xl md:text-5xl mt-3">Support the protocol. Keep the checkout real.</h2><p className="text-slate-400 mt-4 max-w-2xl">Subscriptions are processed by PayPal. After approval, a verified PayPal webhook triggers a server-side treasury transfer to the connected wallet; this app never collects card details.</p></section>
    {!paypalClientId && <div className="rounded-2xl border border-amber-400/25 bg-amber-400/10 p-4 flex gap-3 text-sm text-amber-100"><CircleAlert className="w-5 h-5 shrink-0" /><span>PayPal is not configured for this deployment. Add <code>VITE_PAYPAL_CLIENT_ID</code> and the three <code>VITE_PAYPAL_PLAN_*</code> IDs to enable live buttons.</span></div>}
    {sdkError && <div className="rounded-2xl border border-red-400/25 bg-red-400/10 p-4 text-sm text-red-100">{sdkError}</div>}
    <div className="grid grid-cols-1 md:grid-cols-3 gap-5">{plans.map((plan) => { const current = activeSubscription === plan.name; const configured = Boolean(paypalClientId && planIds[plan.id]); return <article key={plan.id} className={`surface-card p-6 flex flex-col ${plan.popular ? 'ring-1 ring-amber-300/50' : ''}`}><div className="flex-1"><div className="flex items-center justify-between gap-2"><h3 className="font-bold text-white">{plan.name}</h3>{plan.popular && <span className="text-[9px] uppercase tracking-wider text-amber-200 bg-amber-300/10 px-2 py-1 rounded-full">Popular</span>}</div><div className="mt-4 text-3xl font-mono font-bold text-sky-300">${plan.price.toFixed(2)}<span className="text-xs font-normal text-slate-500"> / month</span></div><p className="text-xs text-slate-400 mt-2">Includes {plan.bonusIT.toLocaleString()} $IT bonus after approval.</p><ul className="space-y-2 text-xs text-slate-300 mt-5 pt-5 border-t border-white/10">{plan.features.map((feature) => <li key={feature} className="flex gap-2"><Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />{feature}</li>)}</ul></div><div className="mt-6">{current ? <div className="h-[38px] rounded-xl bg-emerald-400/15 text-emerald-300 text-xs font-bold flex items-center justify-center gap-2"><Check className="w-4 h-4" />Active after PayPal approval</div> : configured ? <div id={`paypal-button-${plan.id}`} /> : <div className="h-[38px] rounded-xl bg-white/5 text-slate-500 text-xs font-semibold flex items-center justify-center">Plan ID required</div>}</div></article>; })}</div>
    <div className="surface-card p-5 flex gap-3 text-xs text-slate-400"><ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" /><span>Wallet destination: {walletAddress ? `${walletAddress.slice(0, 8)}…${walletAddress.slice(-6)}` : 'connect a wallet first'}. Use PayPal sandbox plan IDs while testing. IT Coin is not credited from the browser; the server verifies the webhook and treasury balance first.{fulfillmentStatus && <> Fulfillment: <strong className={fulfillmentStatus === 'fulfilled' ? 'text-emerald-300' : fulfillmentStatus === 'failed' ? 'text-red-300' : 'text-amber-200'}>{fulfillmentStatus}</strong>{fulfillmentTx ? ` · ${fulfillmentTx.slice(0, 10)}…` : ''}</>}</span></div>
  </div>;
};
