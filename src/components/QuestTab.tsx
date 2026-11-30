import React, { useState } from 'react';
import { Skull, Compass, ShieldAlert, Award, Sparkles } from 'lucide-react';
import { playQuestSound } from '../utils/audio';

interface QuestTabProps {
  onRewardClaim: (amount: number) => void;
}

export const QuestTab: React.FC<QuestTabProps> = ({ onRewardClaim }) => {
  const [gameState, setGameState] = useState<'idle' | 'raiding' | 'success' | 'trap'>('idle');
  const [currentDepth, setCurrentDepth] = useState<number>(0);
  const [rewardEarned, setRewardEarned] = useState<number>(0);
  const [foundArtifact, setFoundArtifact] = useState<string | null>(null);

  const startRaid = () => {
    setGameState('raiding');
    setCurrentDepth(1);
    setRewardEarned(0);
    setFoundArtifact(null);
    playQuestSound();

    let step = 1;
    const interval = setInterval(() => {
      step++;
      setCurrentDepth(step);
      playQuestSound();

      if (step >= 4) {
        clearInterval(interval);
        // Random outcome
        const isSuccess = Math.random() > 0.15;
        if (isSuccess) {
          const reward = Math.floor(Math.random() * 200) + 100;
          const artifacts = [
            'Cursed Georgie Paper Boat',
            'Sewer Grate Key',
            'Silver Bullet Shell',
            'Black Spot Matchbox',
          ];
          const artifact = artifacts[Math.floor(Math.random() * artifacts.length)];
          setRewardEarned(reward);
          setFoundArtifact(artifact);
          setGameState('success');
          onRewardClaim(reward);
        } else {
          setGameState('trap');
        }
      }
    }, 1200);
  };

  return (
    <div className="space-y-6">
      
      {/* Banner */}
      <div className="bg-gradient-to-r from-[#151b22] via-[#211212] to-[#151b22] rounded-2xl p-6 md:p-8 border border-red-900/40 shadow-2xl">
        <span className="bg-red-500/20 text-red-400 text-xs px-2.5 py-1 rounded-full border border-red-500/30 uppercase tracking-wider font-semibold">
          Interactive Derry Mini-Game
        </span>
        <h2 className="text-3xl font-bold text-white mt-3 tracking-wide">Derry Storm Drain Raid</h2>
        <p className="text-slate-400 text-sm mt-1 max-w-2xl leading-relaxed">
          Navigate the flooded storm drains of Neibolt Street to recover floating $IT token caches and rare cursed artifacts before Pennywise locks the sewer grates!
        </p>
      </div>

      <div className="bg-[#151b22] rounded-2xl p-6 md:p-8 border border-[#30363d] max-w-2xl mx-auto text-center space-y-6 shadow-2xl">
        
        <div className="w-full h-64 bg-[#0b0e14] rounded-2xl border border-[#30363d] flex flex-col items-center justify-center relative overflow-hidden p-6 space-y-3">
          
          {gameState === 'idle' && (
            <>
              <div className="text-6xl animate-bounce">🎈</div>
              <h3 className="text-xl font-bold text-white">Sewer Entrance Sealed</h3>
              <p className="text-xs text-slate-400 max-w-md">
                Click below to descend into the storm drains beneath Derry. Survive 4 tunnel levels to claim $IT tokens!
              </p>
            </>
          )}

          {gameState === 'raiding' && (
            <>
              <div className="text-6xl animate-pulse">🔦 Tunnel Level {currentDepth}/4</div>
              <h3 className="text-xl font-bold text-amber-400 font-mono">Exploring Flood Drains...</h3>
              <p className="text-xs text-slate-400">Dodging red balloons and shadow whispers...</p>
              <div className="w-48 bg-[#30363d] h-2 rounded-full overflow-hidden mt-2">
                <div
                  className="bg-red-600 h-full transition-all duration-500"
                  style={{ width: `${(currentDepth / 4) * 100}%` }}
                ></div>
              </div>
            </>
          )}

          {gameState === 'success' && (
            <>
              <div className="text-6xl animate-bounce">🎉🪙</div>
              <h3 className="text-2xl font-bold text-emerald-400">Raid Successful!</h3>
              <p className="text-sm text-slate-200 font-mono">
                You recovered <span className="text-emerald-400 font-bold">+{rewardEarned} $IT</span> tokens!
              </p>
              {foundArtifact && (
                <span className="text-xs font-mono bg-amber-500/20 text-amber-400 px-3 py-1 rounded-full border border-amber-500/30 flex items-center gap-1">
                  <Sparkles className="w-3.5 h-3.5" /> Discovered Artifact: {foundArtifact}
                </span>
              )}
            </>
          )}

          {gameState === 'trap' && (
            <>
              <div className="text-6xl animate-bounce">🎈🤡</div>
              <h3 className="text-2xl font-bold text-red-500 font-creepster tracking-wider">
                Pennywise Triggered A Trap!
              </h3>
              <p className="text-xs text-slate-400 max-w-md">
                You barely escaped the storm drain alive! Try another raid route to recover lost tokens.
              </p>
            </>
          )}

        </div>

        <div>
          {gameState !== 'raiding' ? (
            <button
              onClick={startRaid}
              className="w-full py-3.5 bg-red-600 hover:bg-red-700 text-white font-bold rounded-xl shadow-lg shadow-red-900/40 transition text-base flex items-center justify-center gap-2"
            >
              <Skull className="w-5 h-5" /> {gameState === 'idle' ? 'Begin Derry Sewer Raid' : 'Raid Again'}
            </button>
          ) : (
            <button
              disabled
              className="w-full py-3.5 bg-[#30363d] text-slate-400 font-bold rounded-xl text-base cursor-not-allowed flex items-center justify-center gap-2"
            >
              <Compass className="w-5 h-5 animate-spin" /> Descending Tunnels...
            </button>
          )}
        </div>

      </div>
    </div>
  );
};
