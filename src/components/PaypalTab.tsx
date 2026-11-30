import React, { useState } from 'react';
import { SubscriptionPlan } from '../types';
import { CreditCard, Check, DollarSign, ShieldCheck } from 'lucide-react';

interface PaypalTabProps {
  activeSubscription: string | null;
  onSubscribe: (plan: SubscriptionPlan) => void;
  onDepositUSD: (amount: number) => void;
}

export const PaypalTab: React.FC<PaypalTabProps> = ({
  activeSubscription,
  onSubscribe,
  onDepositUSD,
}) => {
  const [depositAmount, setDepositAmount] = useState<string>('100');

  const plans: SubscriptionPlan[] = [
    {
      id: 'seeker',
      name: 'Scare Seeker VIP',
      tierKey: 'Seeker',
      price: 9.99,
      bonusIT: 500,
      features: [
        '500 $IT Monthly Airdrop',
        'Advanced RSI & MA Indicators',
        'Priority Order Execution',
        'Reduced Gas Relayer Fees',
      ],
    },
    {
      id: 'master',
      name: 'Nightmare Master VIP',
      tierKey: 'Master',
      price: 29.99,
      bonusIT: 2500,
      popular: true,
      features: [
        '2,500 $IT Monthly Airdrop',
        'Automated DCA Trading Bot Access',
        'Zero-Fee Multi-Chain Bridge Transfers',
        '1.5x Staking APY Multiplier',
      ],
    },
    {
      id: 'syndicate',
      name: 'Pennywise Syndicate VIP',
      tierKey: 'Syndicate',
      price: 99.99,
      bonusIT: 10000,
      features: [
        '10,000 $IT Monthly Airdrop',
        'Exclusive Derry Whale Lounge Access',
        'Private DAO Governance Voting Rights',
        'Early Token Deployer Perks',
      ],
    },
  ];

  const handleDepositSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const val = parseFloat(depositAmount) || 0;
    if (val > 0) {
      onDepositUSD(val);
      setDepositAmount('100');
    }
  };

  return (
    <div className="space-y-6">
      
      {/* Banner */}
      <div className="bg-gradient-to-r from-[#151b22] via-[#151f2c] to-[#151b22] rounded-2xl p-6 md:p-8 border border-blue-900/40 shadow-2xl flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div>
          <span className="bg-blue-500/20 text-blue-400 text-xs px-2.5 py-1 rounded-full border border-blue-500/30 uppercase tracking-wider font-semibold">
            PayPal Merchant Integration
          </span>
          <h2 className="text-3xl font-bold text-white mt-3 tracking-wide">VIP Subscriptions & Fiat On-Ramp</h2>
          <p className="text-slate-400 text-sm mt-1 max-w-xl">
            Subscribe to VIP Derry market intelligence feeds, automatic DCA bots, and exclusive $IT token welcome airdrops via secure PayPal subscription billing.
          </p>
        </div>

        <div className="bg-[#0b0e14] p-5 rounded-2xl border border-[#30363d] text-center min-w-[220px]">
          <div className="text-xs text-slate-400 uppercase font-semibold">Subscription Status</div>
          <div className={`text-base font-mono font-bold mt-1 ${activeSubscription ? 'text-blue-400' : 'text-slate-400'}`}>
            {activeSubscription ? `${activeSubscription} (Active ✓)` : 'Free Tier (Inactive)'}
          </div>
        </div>
      </div>

      {/* Subscription Tiers */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {plans.map((plan) => {
          const isCurrent = activeSubscription === plan.name;
          return (
            <div
              key={plan.id}
              className={`bg-[#151b22] rounded-2xl p-6 border flex flex-col justify-between space-y-5 relative overflow-hidden shadow-xl ${
                plan.popular ? 'border-blue-500 ring-2 ring-blue-500/20' : 'border-[#30363d]'
              }`}
            >
              {plan.popular && (
                <div className="absolute top-0 right-0 bg-blue-600 text-white text-[10px] px-3 py-1 rounded-bl-xl font-bold uppercase tracking-wider">
                  Most Popular
                </div>
              )}

              <div>
                <h3 className="font-bold text-white text-lg">{plan.name}</h3>
                <p className="text-xs text-slate-400 mt-1">Includes welcome {plan.bonusIT.toLocaleString()} $IT token bonus.</p>

                <div className="my-4 text-3xl font-mono font-bold text-blue-400">
                  ${plan.price.toFixed(2)}
                  <span className="text-xs font-normal text-slate-400"> / month</span>
                </div>

                <ul className="space-y-2 text-xs text-slate-300 pt-2 border-t border-[#30363d]">
                  {plan.features.map((feat, idx) => (
                    <li key={idx} className="flex items-center gap-2">
                      <Check className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <button
                onClick={() => onSubscribe(plan)}
                className={`w-full py-3 rounded-xl font-bold text-xs transition shadow flex items-center justify-center gap-2 ${
                  isCurrent
                    ? 'bg-emerald-600 text-white cursor-default'
                    : 'bg-blue-600 hover:bg-blue-500 text-white shadow-blue-900/30'
                }`}
              >
                <CreditCard className="w-4 h-4" />
                <span>{isCurrent ? 'Current Plan ✓' : 'Subscribe with PayPal'}</span>
              </button>
            </div>
          );
        })}
      </div>

      {/* Fiat On-Ramp Box */}
      <div className="bg-[#151b22] rounded-2xl p-6 border border-[#30363d] flex flex-col md:flex-row items-center justify-between gap-6 shadow-xl">
        <div className="space-y-1">
          <h3 className="font-bold text-white text-base">Instant USD Deposit via PayPal Checkout</h3>
          <p className="text-xs text-slate-400">
            Instantly top up your crypto wallet using your PayPal account balance, debit card, or linked bank account.
          </p>
        </div>

        <form onSubmit={handleDepositSubmit} className="flex items-center gap-3 w-full md:w-auto shrink-0">
          <div className="relative">
            <span className="absolute left-3 top-2.5 text-slate-400 text-xs">$</span>
            <input
              type="number"
              min={10}
              value={depositAmount}
              onChange={(e) => setDepositAmount(e.target.value)}
              placeholder="100"
              className="bg-[#0b0e14] border border-[#30363d] rounded-xl pl-7 pr-3 py-2.5 text-xs font-mono text-white w-36 focus:outline-none focus:border-blue-500"
            />
          </div>

          <button
            type="submit"
            className="px-6 py-2.5 bg-blue-600 hover:bg-blue-500 text-white font-bold rounded-xl shadow-lg shadow-blue-900/30 text-xs whitespace-nowrap flex items-center gap-2 transition"
          >
            <CreditCard className="w-4 h-4" /> Deposit via PayPal
          </button>
        </form>
      </div>

    </div>
  );
};
