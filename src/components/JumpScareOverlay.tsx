import React from 'react';
import { ShieldAlert, Gift } from 'lucide-react';

interface JumpScareOverlayProps {
  isOpen: boolean;
  onSurvive: () => void;
}

export const JumpScareOverlay: React.FC<JumpScareOverlayProps> = ({
  isOpen,
  onSurvive,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/95 z-50 flex flex-col items-center justify-center p-6 animate-in fade-in duration-300">
      <div className="text-center space-y-5 max-w-lg relative z-10">
        
        {/* Glow backdrop */}
        <div className="absolute -top-24 left-1/2 -translate-x-1/2 w-64 h-64 bg-red-600/30 rounded-full blur-3xl pointer-events-none"></div>

        <div className="w-32 h-32 mx-auto rounded-full bg-red-600/20 border-4 border-red-600 flex items-center justify-center shadow-2xl animate-bounce text-6xl">
          🎈
        </div>

        <h2 className="font-creepster text-5xl sm:text-7xl text-red-600 tracking-wider drop-shadow-[0_5px_15px_rgba(220,38,38,0.8)]">
          "YOU'LL FLOAT TOO!"
        </h2>

        <div className="bg-[#151b22] border border-red-900/60 rounded-2xl p-4 space-y-2 text-left">
          <div className="flex items-center gap-2 text-red-400 font-bold text-xs uppercase tracking-wider">
            <ShieldAlert className="w-4 h-4 text-red-500" /> Autonomous Liquidation Shock Event
          </div>
          <p className="text-slate-300 text-xs sm:text-sm font-mono leading-relaxed">
            Pennywise triggered an automated volatility spike in the Derry liquidity pool! The Fear Index peaked to 100/100!
          </p>
        </div>

        <div className="pt-2">
          <button
            onClick={onSurvive}
            className="w-full sm:w-auto px-8 py-3.5 bg-gradient-to-r from-red-600 to-amber-600 hover:from-red-500 hover:to-amber-500 text-white font-bold rounded-xl shadow-xl shadow-red-900/50 transition transform hover:scale-105 flex items-center justify-center gap-2 text-sm"
          >
            <Gift className="w-4 h-4" /> Survive & Claim 50 $IT Red Balloon Reward
          </button>
        </div>
      </div>
    </div>
  );
};
