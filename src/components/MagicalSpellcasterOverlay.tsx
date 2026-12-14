import React, { useEffect, useState } from 'react';
import { Sparkles } from 'lucide-react';

export interface SpellEffect {
  id: number;
  x: number;
  y: number;
  text?: string;
}

interface MagicalSpellcasterOverlayProps {
  effects: SpellEffect[];
}

export const MagicalSpellcasterOverlay: React.FC<MagicalSpellcasterOverlayProps> = ({ effects }) => {
  return (
    <div className="fixed inset-0 pointer-events-none overflow-hidden z-[9999] select-none">
      {effects.map(fx => (
        <div
          key={fx.id}
          className="absolute -translate-x-1/2 -translate-y-1/2 animate-spell-burst flex flex-col items-center gap-1"
          style={{ left: `${fx.x}px`, top: `${fx.y}px` }}
        >
          <div className="relative flex items-center justify-center">
            <div className="absolute w-24 h-24 rounded-full bg-purple-500/30 dark:bg-purple-400/20 animate-ping" />
            <div className="absolute w-16 h-16 rounded-full bg-fuchsia-500/40 blur-sm animate-pulse" />
            <Sparkles className="w-10 h-10 text-fuchsia-400 dark:text-fuchsia-300 relative z-10 animate-spin" />
          </div>
          {fx.text && (
            <span className="font-mono font-black text-sm sm:text-base text-fuchsia-300 dark:text-fuchsia-200 drop-shadow-[0_2px_8px_rgba(192,132,252,0.8)] whitespace-nowrap">
              {fx.text}
            </span>
          )}
        </div>
      ))}
    </div>
  );
};
