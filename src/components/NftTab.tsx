import React from 'react';
import { NFTItem } from '../types';
import { Drama, Check, Sparkles } from 'lucide-react';

interface NftTabProps {
  nfts: NFTItem[];
  userITBalance: number;
  onMintNFT: (nft: NFTItem) => void;
}

export const NftTab: React.FC<NftTabProps> = ({ nfts, userITBalance, onMintNFT }) => {
  const ownedCount = nfts.filter((n) => n.owned).length;
  const isFullSet = ownedCount === nfts.length;

  return (
    <div className="space-y-6">
      
      {/* Banner */}
      <div className="bg-gradient-to-r from-[#151b22] via-[#211518] to-[#151b22] rounded-2xl p-6 md:p-8 border border-red-900/40 shadow-2xl flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div>
          <span className="bg-red-500/20 text-red-400 text-xs px-2.5 py-1 rounded-full border border-red-500/30 uppercase tracking-wider font-semibold">
            Digital Artifacts
          </span>
          <h2 className="text-3xl font-bold text-white mt-3 tracking-wide">Spooky NFT Marketplace</h2>
          <p className="text-slate-400 text-sm mt-1 max-w-xl">
            Mint rare cursed digital collectibles using your $IT tokens. Collect all 4 artifacts to unlock hidden vault APY boosts!
          </p>
        </div>

        <div className="bg-[#0b0e14] p-5 rounded-2xl border border-[#30363d] text-center min-w-[200px]">
          <div className="text-xs text-slate-400 uppercase font-semibold">Collection Progress</div>
          <div className="text-2xl font-mono font-bold text-red-500 mt-1">
            {ownedCount} / {nfts.length} Owned
          </div>
          {isFullSet && (
            <span className="mt-1 inline-flex items-center gap-1 text-[10px] bg-amber-500/20 text-amber-400 px-2 py-0.5 rounded border border-amber-500/30">
              <Sparkles className="w-3 h-3" /> +25% Vault Boost Active
            </span>
          )}
        </div>
      </div>

      {/* NFT Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        {nfts.map((nft) => (
          <div
            key={nft.id}
            className="bg-[#151b22] rounded-2xl p-5 border border-[#30363d] flex flex-col justify-between space-y-4 hover:border-red-600/60 transition shadow-xl group"
          >
            <div className="w-full h-48 rounded-xl bg-[#0b0e14] border border-[#30363d] flex flex-col items-center justify-center text-center p-4 relative overflow-hidden group-hover:scale-102 transition duration-300">
              <div className="text-6xl mb-2 animate-float">
                {nft.iconName === 'balloon' && '🎈'}
                {nft.iconName === 'bicycle' && '🚲'}
                {nft.iconName === 'book' && '📜'}
                {nft.iconName === 'key' && '🔑'}
              </div>
              <span className="text-[11px] font-mono text-slate-400">
                #{nft.id.toString().padStart(3, '0')} - {nft.subtitle}
              </span>
            </div>

            <div className="space-y-1">
              <h4 className="font-bold text-white text-base">{nft.name}</h4>
              <p className="text-xs text-slate-400 line-clamp-2">{nft.description}</p>
            </div>

            <div className="pt-3 border-t border-[#30363d] flex items-center justify-between">
              <div className="font-mono text-white font-bold text-sm">
                {nft.priceIT.toLocaleString()} $IT
              </div>

              {nft.owned ? (
                <button
                  disabled
                  className="px-3.5 py-1.5 bg-emerald-600/20 text-emerald-400 rounded-xl text-xs font-semibold border border-emerald-500/30 flex items-center gap-1"
                >
                  <Check className="w-3.5 h-3.5" /> Owned
                </button>
              ) : (
                <button
                  onClick={() => onMintNFT(nft)}
                  disabled={userITBalance < nft.priceIT}
                  className="px-4 py-1.5 bg-red-600 hover:bg-red-700 disabled:bg-[#30363d] text-white font-semibold rounded-xl text-xs transition shadow"
                >
                  Mint NFT
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
