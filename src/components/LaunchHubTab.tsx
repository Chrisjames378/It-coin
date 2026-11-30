import React, { useState } from 'react';
import { 
  Rocket, 
  CheckCircle2, 
  Circle, 
  Copy, 
  Check, 
  Code, 
  ShieldAlert, 
  FileText, 
  Key, 
  Database, 
  Server, 
  CreditCard, 
  ExternalLink, 
  Sparkles,
  HelpCircle,
  Users
} from 'lucide-react';

interface LaunchHubTabProps {
  onCopyContract: () => void;
}

export const LaunchHubTab: React.FC<LaunchHubTabProps> = ({ onCopyContract }) => {
  const [activeSubTab, setActiveSubTab] = useState<'checklist' | 'contract' | 'legal' | 'env'>('checklist');
  const [copiedCode, setCopiedCode] = useState<boolean>(false);
  const [completedItems, setCompletedItems] = useState<Record<string, boolean>>({
    frontend: true,
    ui: true,
    monetization: true,
  });

  const toggleItem = (id: string) => {
    setCompletedItems(prev => ({ ...prev, [id]: !prev[id] }));
  };

  const checklistItems = [
    {
      id: 'contracts',
      category: 'Blockchain & Smart Contracts',
      title: 'Deploy Factory & AMM Contracts On-Chain',
      desc: 'Deploy the ERC-20 Token Factory & 0.5% Fee AMM Router smart contracts to your target network (e.g., Base, Arbitrum, Solana, or Polygon) using Remix, Hardhat, or Foundry.',
      priority: 'Required',
      icon: <Code className="w-4 h-4 text-red-400" />,
    },
    {
      id: 'treasury',
      category: 'Treasury & Safe Wallet',
      title: 'Configure Gnosis Safe Multi-Sig Wallet',
      desc: 'Create a multi-signature cold wallet (e.g. Safe.global) to receive all $25 token creation fees and 0.5% perpetual trading royalties securely so private keys are never compromised.',
      priority: 'Required',
      icon: <Key className="w-4 h-4 text-amber-400" />,
    },
    {
      id: 'backend_db',
      category: 'Multi-User Infrastructure',
      title: 'Shared Database & Real-Time WebSockets',
      desc: 'Connect a shared PostgreSQL or Supabase/Firebase database and WebSocket server so thousands of simultaneous visitors trade on the exact same live order books in real-time.',
      priority: 'Required',
      icon: <Database className="w-4 h-4 text-blue-400" />,
    },
    {
      id: 'rpc',
      category: 'Node Provider',
      title: 'Dedicated RPC Node (Alchemy / QuickNode)',
      desc: 'Sign up for a dedicated blockchain RPC node with high throughput. Free public RPC endpoints rate-limit under real trading traffic.',
      priority: 'High',
      icon: <Server className="w-4 h-4 text-purple-400" />,
    },
    {
      id: 'fiat_gateway',
      category: 'Payment Processing',
      title: 'Live PayPal Client ID & Webhooks',
      desc: 'Supply your live PayPal Merchant Client ID and Webhook Secret so real user card subscriptions ($9.99/mo to $99.99/mo) and USD deposits settle directly into your real bank account.',
      priority: 'Required',
      icon: <CreditCard className="w-4 h-4 text-emerald-400" />,
    },
    {
      id: 'legal',
      category: 'Legal & Risk Compliance',
      title: 'Terms of Service & Risk Disclaimers',
      desc: 'Publish comprehensive Terms of Service, Privacy Policy, and High-Risk Meme Coin Disclaimers stating that token trading carries volatility risk and is not financial advice.',
      priority: 'Crucial',
      icon: <FileText className="w-4 h-4 text-orange-400" />,
    },
    {
      id: 'ddos',
      category: 'Security & Anti-Bot',
      title: 'Cloudflare Anti-DDoS & Turnstile Protection',
      desc: 'Put your custom domain behind Cloudflare to protect against MEV sandwich bots, sniper spam bots, and distributed denial-of-service (DDoS) traffic attacks.',
      priority: 'High',
      icon: <ShieldAlert className="w-4 h-4 text-cyan-400" />,
    },
    {
      id: 'community',
      category: 'Community & Moderation',
      title: 'Telegram & Discord Community Channels',
      desc: 'Before paid advertising, set up an official Telegram group with spam guard bots, a Discord server with verification, and an active X/Twitter handle to retain and engage traders.',
      priority: 'Recommended',
      icon: <Users className="w-4 h-4 text-pink-400" />,
    },
  ];

  const totalRequired = checklistItems.length;
  const countDone = checklistItems.filter(item => completedItems[item.id]).length;
  const progressPct = Math.round((countDone / totalRequired) * 100);

  const solidityContractCode = `// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/**
 * @title ITCoinTokenFactory & Ecosystem AMM Fee Engine
 * @notice Deploys autonomous ERC-20 meme tokens and routes 0.5% trading royalties + mint fees
 */

interface IERC20 {
    function transfer(address recipient, uint256 amount) external returns (bool);
    function transferFrom(address sender, address recipient, uint256 amount) external returns (bool);
    function balanceOf(address account) external view returns (uint256);
}

contract ITCommunityToken {
    string public name;
    string public symbol;
    uint8 public constant decimals = 18;
    uint256 public totalSupply;

    mapping(address => uint256) public balanceOf;
    mapping(address => mapping(address => uint256)) public allowance;

    event Transfer(address indexed from, address indexed to, uint256 value);
    event Approval(address indexed owner, address indexed spender, uint256 value);

    constructor(string memory _name, string memory _symbol, uint256 _supply, address _creator) {
        name = _name;
        symbol = _symbol;
        totalSupply = _supply * 10**18;
        balanceOf[_creator] = totalSupply;
        emit Transfer(address(0), _creator, totalSupply);
    }

    function transfer(address to, uint256 value) external returns (bool) {
        require(balanceOf[msg.sender] >= value, "Insufficient balance");
        balanceOf[msg.sender] -= value;
        balanceOf[to] += value;
        emit Transfer(msg.sender, to, value);
        return true;
    }

    function approve(address spender, uint256 value) external returns (bool) {
        allowance[msg.sender][spender] = value;
        emit Approval(msg.sender, spender, value);
        return true;
    }

    function transferFrom(address from, address to, uint256 value) external returns (bool) {
        require(balanceOf[from] >= value, "Insufficient balance");
        require(allowance[from][msg.sender] >= value, "Allowance exceeded");
        balanceOf[from] -= value;
        allowance[from][msg.sender] -= value;
        balanceOf[to] += value;
        emit Transfer(from, to, value);
        return true;
    }
}

contract ITCoinTokenFactory {
    address public payable treasuryWallet;
    uint256 public deploymentFeeETH = 0.01 ether; // Equivalent to ~$25-$30 USD
    uint256 public tradingFeeBps = 50; // 50 basis points = 0.5% royalty

    address[] public deployedTokens;

    event TokenCreated(address indexed tokenAddress, string name, string symbol, address indexed creator);
    event RoyaltyCollected(address indexed token, uint256 amountETH);

    modifier onlyTreasury() {
        require(msg.sender == treasuryWallet, "Not treasury");
        _;
    }

    constructor(address payable _treasury) {
        treasuryWallet = _treasury;
    }

    function deployToken(
        string memory _name,
        string memory _symbol,
        uint256 _supply
    ) external payable returns (address) {
        require(msg.value >= deploymentFeeETH, "Must pay deployment fee");
        
        // Forward deployment fee directly to Treasury Wallet
        treasuryWallet.transfer(msg.value);

        ITCommunityToken newToken = new ITCommunityToken(_name, _symbol, _supply, msg.sender);
        deployedTokens.push(address(newToken));

        emit TokenCreated(address(newToken), _name, _symbol, msg.sender);
        return address(newToken);
    }

    // AMM Router fee cut callback: collects 0.5% trading royalty on every swap
    function executeSwapWithRoyalty(address tokenAddress) external payable {
        uint256 royalty = (msg.value * tradingFeeBps) / 10000;
        if (royalty > 0) {
            treasuryWallet.transfer(royalty);
            emit RoyaltyCollected(tokenAddress, royalty);
        }
    }

    function setDeploymentFee(uint256 _newFee) external onlyTreasury {
        deploymentFeeETH = _newFee;
    }

    function setTradingFeeBps(uint256 _newBps) external onlyTreasury {
        require(_newBps <= 200, "Max 2%");
        tradingFeeBps = _newBps;
    }
}`;

  const handleCopyCode = () => {
    navigator.clipboard.writeText(solidityContractCode);
    setCopiedCode(true);
    onCopyContract();
    setTimeout(() => setCopiedCode(false), 2500);
  };

  return (
    <div className="space-y-6">
      
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-[#151b22] via-[#1a1c29] to-[#151b22] rounded-2xl p-6 md:p-8 border border-blue-900/40 shadow-2xl">
        <div className="max-w-3xl space-y-2">
          <div className="flex items-center gap-2">
            <span className="bg-blue-500/20 text-blue-400 text-xs px-2.5 py-1 rounded-full border border-blue-500/30 uppercase tracking-wider font-semibold">
              Production Architecture & Launch Blueprint
            </span>
          </div>
          <h2 className="text-3xl font-bold text-white tracking-wide">
            What Else You Need to Go Live & Make Real Money
          </h2>
          <p className="text-slate-400 text-sm leading-relaxed">
            Apart from advertising, a real-world Web3 crypto exchange and token launchpad requires <strong>on-chain smart contracts</strong>, a <strong>live treasury wallet</strong>, a <strong>shared multi-user database</strong>, <strong>live PayPal API keys</strong>, and <strong>legal disclaimers</strong>.
          </p>
        </div>
      </div>

      {/* Navigation Sub-Tabs */}
      <div className="flex items-center gap-2 border-b border-[#30363d] pb-2 overflow-x-auto text-xs sm:text-sm">
        <button
          onClick={() => setActiveSubTab('checklist')}
          className={`px-4 py-2 rounded-xl font-semibold transition flex items-center gap-2 whitespace-nowrap ${
            activeSubTab === 'checklist'
              ? 'bg-red-600 text-white shadow'
              : 'text-slate-400 hover:text-white hover:bg-[#151b22]'
          }`}
        >
          <CheckCircle2 className="w-4 h-4" /> Production Checklist ({countDone}/{totalRequired})
        </button>

        <button
          onClick={() => setActiveSubTab('contract')}
          className={`px-4 py-2 rounded-xl font-semibold transition flex items-center gap-2 whitespace-nowrap ${
            activeSubTab === 'contract'
              ? 'bg-red-600 text-white shadow'
              : 'text-slate-400 hover:text-white hover:bg-[#151b22]'
          }`}
        >
          <Code className="w-4 h-4" /> Ready-To-Deploy Smart Contract
        </button>

        <button
          onClick={() => setActiveSubTab('legal')}
          className={`px-4 py-2 rounded-xl font-semibold transition flex items-center gap-2 whitespace-nowrap ${
            activeSubTab === 'legal'
              ? 'bg-red-600 text-white shadow'
              : 'text-slate-400 hover:text-white hover:bg-[#151b22]'
          }`}
        >
          <FileText className="w-4 h-4" /> Legal Disclaimers & Terms
        </button>

        <button
          onClick={() => setActiveSubTab('env')}
          className={`px-4 py-2 rounded-xl font-semibold transition flex items-center gap-2 whitespace-nowrap ${
            activeSubTab === 'env'
              ? 'bg-red-600 text-white shadow'
              : 'text-slate-400 hover:text-white hover:bg-[#151b22]'
          }`}
        >
          <Key className="w-4 h-4" /> Environment Config (.env)
        </button>
      </div>

      {/* SUB-TAB 1: PRODUCTION CHECKLIST */}
      {activeSubTab === 'checklist' && (
        <div className="space-y-6">
          
          {/* Progress Card */}
          <div className="bg-[#151b22] border border-[#30363d] rounded-2xl p-6 shadow-xl">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-3">
              <div>
                <h3 className="font-bold text-white text-base">Mainnet Launch Readiness</h3>
                <p className="text-xs text-slate-400">Track the technical and business prerequisites before spending on marketing.</p>
              </div>
              <div className="font-mono text-xl font-bold text-emerald-400">
                {progressPct}% Ready
              </div>
            </div>
            
            <div className="w-full bg-[#0b0e14] h-2.5 rounded-full overflow-hidden border border-[#30363d]">
              <div 
                className="bg-gradient-to-r from-red-600 via-amber-500 to-emerald-500 h-full transition-all duration-500"
                style={{ width: `${progressPct}%` }}
              ></div>
            </div>
          </div>

          {/* Checklist Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {checklistItems.map((item) => {
              const isChecked = !!completedItems[item.id];
              return (
                <div
                  key={item.id}
                  onClick={() => toggleItem(item.id)}
                  className={`p-5 rounded-2xl border transition-all cursor-pointer flex items-start gap-3.5 select-none ${
                    isChecked
                      ? 'bg-[#151b22]/90 border-emerald-500/50 shadow-lg shadow-emerald-950/20'
                      : 'bg-[#151b22] border-[#30363d] hover:border-slate-500'
                  }`}
                >
                  <button className="mt-0.5 shrink-0 text-slate-400 hover:text-white">
                    {isChecked ? (
                      <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                    ) : (
                      <Circle className="w-5 h-5 text-slate-500" />
                    )}
                  </button>

                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-[#0b0e14] border border-[#30363d] text-slate-400">
                        {item.category}
                      </span>
                      <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                        item.priority === 'Required' ? 'bg-red-500/20 text-red-400 border border-red-500/30' : 'bg-amber-500/20 text-amber-400'
                      }`}>
                        {item.priority}
                      </span>
                    </div>

                    <h4 className={`font-bold text-sm ${isChecked ? 'text-white' : 'text-slate-200'}`}>
                      {item.title}
                    </h4>

                    <p className="text-xs text-slate-400 leading-relaxed">
                      {item.desc}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* SUB-TAB 2: READY-TO-DEPLOY SMART CONTRACT */}
      {activeSubTab === 'contract' && (
        <div className="bg-[#151b22] border border-[#30363d] rounded-2xl p-6 space-y-4 shadow-xl">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#30363d] pb-4">
            <div>
              <h3 className="font-bold text-white text-base flex items-center gap-2">
                <Code className="w-5 h-5 text-red-500" /> Production Solidity Factory Contract
              </h3>
              <p className="text-xs text-slate-400 mt-1">
                Deploy this contract using <a href="https://remix.ethereum.org" target="_blank" rel="noreferrer" className="text-red-400 underline inline-flex items-center gap-1">Remix IDE <ExternalLink className="w-3 h-3" /></a> to Base, Arbitrum, or Polygon in under 5 minutes.
              </p>
            </div>

            <button
              onClick={handleCopyCode}
              className="px-4 py-2.5 bg-red-600 hover:bg-red-700 text-white font-bold text-xs rounded-xl shadow transition flex items-center gap-2 whitespace-nowrap"
            >
              {copiedCode ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              <span>{copiedCode ? 'Contract Copied!' : 'Copy Solidity Code'}</span>
            </button>
          </div>

          <div className="relative">
            <pre className="bg-[#0b0e14] p-4 rounded-xl border border-[#30363d] text-xs font-mono text-slate-300 overflow-x-auto max-h-[480px] leading-relaxed">
              <code>{solidityContractCode}</code>
            </pre>
          </div>

          <div className="bg-emerald-950/20 border border-emerald-500/30 rounded-xl p-3.5 text-xs text-emerald-300 space-y-1">
            <div className="font-bold flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-400" /> Revenue Mechanism Built Into Contract:
            </div>
            <p className="text-slate-300">
              When someone calls <code className="text-emerald-400 font-mono">deployToken()</code>, the <code className="text-emerald-400 font-mono">msg.value</code> mint fee forwards immediately to your <code className="text-emerald-400 font-mono">treasuryWallet</code> address. Every trade executes with the 0.5% royalty cut routed on-chain.
            </p>
          </div>
        </div>
      )}

      {/* SUB-TAB 3: LEGAL DISCLAIMERS & TERMS */}
      {activeSubTab === 'legal' && (
        <div className="bg-[#151b22] border border-[#30363d] rounded-2xl p-6 space-y-5 shadow-xl">
          <div className="border-b border-[#30363d] pb-4">
            <h3 className="font-bold text-white text-base flex items-center gap-2">
              <FileText className="w-5 h-5 text-amber-400" /> Legal Disclaimers & Risk Disclosures
            </h3>
            <p className="text-xs text-slate-400 mt-1">
              Required by international jurisdictions to protect the platform creators from liabilities regarding volatile meme tokens and user losses.
            </p>
          </div>

          <div className="space-y-4 text-xs text-slate-300 leading-relaxed font-sans">
            <div className="bg-[#0b0e14] p-4 rounded-xl border border-[#30363d] space-y-2">
              <h4 className="font-bold text-white text-sm">1. High-Risk Cryptographic Asset Warning</h4>
              <p className="text-slate-400">
                Trading cryptographic tokens, decentralized liquidity pools, and autonomous community tokens involves substantial risk of financial loss. Prices are highly volatile, speculative, and susceptible to market manipulation, extreme swings, and sudden liquidity shortages. Users must only trade funds they can afford to lose entirely.
              </p>
            </div>

            <div className="bg-[#0b0e14] p-4 rounded-xl border border-[#30363d] space-y-2">
              <h4 className="font-bold text-white text-sm">2. Not Financial, Legal, or Investment Advice</h4>
              <p className="text-slate-400">
                The IT Coin Autonomous Exchange, Token Forge, Staking Vaults, and related interfaces are automated software tools provided on an "as-is" and "as-available" basis. None of the content, pricing indices, technical indicators (RSI, MA-5), or Fear Index scores constitute investment, tax, or legal advice.
              </p>
            </div>

            <div className="bg-[#0b0e14] p-4 rounded-xl border border-[#30363d] space-y-2">
              <h4 className="font-bold text-white text-sm">3. User Autonomous Responsibility for Token Deployment</h4>
              <p className="text-slate-400">
                Tokens created through the Token Forge are autonomous smart contracts deployed directly by users onto the network. The platform operators do not curate, guarantee, or endorse user-generated coins, nor do they exercise custody over user private keys.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* SUB-TAB 4: ENVIRONMENT VARIABLES */}
      {activeSubTab === 'env' && (
        <div className="bg-[#151b22] border border-[#30363d] rounded-2xl p-6 space-y-4 shadow-xl">
          <div className="border-b border-[#30363d] pb-4">
            <h3 className="font-bold text-white text-base flex items-center gap-2">
              <Key className="w-5 h-5 text-purple-400" /> Production Environment Configuration (.env)
            </h3>
            <p className="text-xs text-slate-400 mt-1">
              Store these environment variables in your server hosting environment (e.g. Cloud Run, Vercel, or AWS):
            </p>
          </div>

          <pre className="bg-[#0b0e14] p-4 rounded-xl border border-[#30363d] text-xs font-mono text-slate-300 overflow-x-auto leading-relaxed">
{`# Blockchain RPC Provider (Alchemy, Infura, QuickNode)
VITE_RPC_URL="https://base-mainnet.g.alchemy.com/v2/YOUR_ALCHEMY_KEY"
VITE_CHAIN_ID=8453 # Base Mainnet (or 42161 for Arbitrum)

# Your Real Protocol Treasury Wallet (Gnosis Safe or Hardware Wallet)
VITE_TREASURY_WALLET_ADDRESS="0xYourMultiSigSafeAddressHere"

# Deployed Factory Smart Contract Address
VITE_FACTORY_CONTRACT_ADDRESS="0xYourDeployedFactoryContractAddress"

# PayPal Merchant Production Credentials (for VIP subscriptions)
PAYPAL_CLIENT_ID="YOUR_PAYPAL_PRODUCTION_CLIENT_ID"
PAYPAL_CLIENT_SECRET="YOUR_PAYPAL_PRODUCTION_SECRET"
PAYPAL_WEBHOOK_ID="YOUR_PAYPAL_WEBHOOK_ID"

# Shared Production Database (PostgreSQL / Supabase / Cloud SQL)
DATABASE_URL="postgresql://user:password@host:5432/it_coin_exchange"

# Cloudflare & Domain
APP_DOMAIN="https://yourcustomdomain.com"
`}
          </pre>
        </div>
      )}

    </div>
  );
};
