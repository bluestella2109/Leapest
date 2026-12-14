import React from 'react';
import { Sparkles, Trophy } from 'lucide-react';

export interface ConfettiParticle {
  id: number;
  x: number;
  y: number;
  color: string;
  angle: number;
  distance: number;
}

export interface ComboNotification {
  id: number;
  x: number;
  y: number;
  text: string;
}

interface RetroArcadeConfettiOverlayProps {
  particles: ConfettiParticle[];
  notifications: ComboNotification[];
}

export const RetroArcadeConfettiOverlay: React.FC<RetroArcadeConfettiOverlayProps> = ({
  particles,
  notifications,
}) => {
  return (
    <div className="fixed inset-0 pointer-events-none overflow-hidden z-[9999] select-none">
      {/* Pixel confetti particles */}
      {particles.map(p => (
        <div
          key={p.id}
          className="absolute w-2.5 h-2.5 rounded-sm animate-pixel-confetti shadow-sm"
          style={
            {
              left: `${p.x}px`,
              top: `${p.y}px`,
              backgroundColor: p.color,
              '--confetti-angle': `${p.angle}deg`,
              '--confetti-dist': `${p.distance}px`,
            } as React.CSSProperties
          }
        />
      ))}

      {/* Floating combo multipliers */}
      {notifications.map(n => (
        <div
          key={n.id}
          className="absolute -translate-x-1/2 -translate-y-1/2 animate-combo-float flex items-center gap-1 px-3 py-1.5 rounded-xl bg-purple-900/90 dark:bg-purple-950/95 border-2 border-amber-400 text-amber-300 shadow-[0_0_20px_rgba(251,191,36,0.5)] font-mono font-black text-sm sm:text-base backdrop-blur-md z-50"
          style={{ left: `${n.x}px`, top: `${n.y}px` }}
        >
          <Trophy className="w-4 h-4 text-amber-400 shrink-0" />
          <span>{n.text}</span>
        </div>
      ))}
    </div>
  );
};
