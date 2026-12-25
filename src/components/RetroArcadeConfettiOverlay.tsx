import React from 'react';
import { Check, Trophy, X } from 'lucide-react';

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

export interface VerdictFlashEvent {
  id: number;
  kind: 'correct' | 'wrong';
  label: string;
}

interface RetroArcadeConfettiOverlayProps {
  particles: ConfettiParticle[];
  notifications: ComboNotification[];
  verdictFlash?: VerdictFlashEvent | null;
}

export const RetroArcadeConfettiOverlay: React.FC<RetroArcadeConfettiOverlayProps> = ({
  particles,
  notifications,
  verdictFlash = null,
}) => {
  return (
    <div className="fixed inset-0 pointer-events-none overflow-hidden z-[9999] select-none">
      {/* Unmistakable full-screen edge tint flash for correct / incorrect */}
      {verdictFlash && (
        <div
          key={`flash-${verdictFlash.id}`}
          className="absolute inset-0 animate-verdict-flash"
          style={{
            background:
              verdictFlash.kind === 'correct'
                ? 'radial-gradient(circle at center, rgba(16,185,129,0.22) 0%, rgba(16,185,129,0.12) 55%, rgba(16,185,129,0.34) 100%)'
                : 'radial-gradient(circle at center, rgba(244,63,94,0.20) 0%, rgba(244,63,94,0.12) 55%, rgba(244,63,94,0.36) 100%)',
          }}
        />
      )}

      {/* Expanding shockwave rings */}
      {verdictFlash && (
        <>
          <div
            key={`ring1-${verdictFlash.id}`}
            className={`absolute left-1/2 top-1/2 w-40 h-40 sm:w-52 sm:h-52 rounded-full border-4 animate-verdict-ring ${
              verdictFlash.kind === 'correct'
                ? 'border-emerald-400/90'
                : 'border-rose-400/90'
            }`}
          />
          {verdictFlash.kind === 'correct' && (
            <div
              key={`ring2-${verdictFlash.id}`}
              className="absolute left-1/2 top-1/2 w-28 h-28 sm:w-36 sm:h-36 rounded-full border-4 border-amber-300/85 animate-verdict-ring"
              style={{ animationDelay: '0.08s' }}
            />
          )}
        </>
      )}

      {/* Large centered ○ / × burst badge */}
      {verdictFlash && (
        <div
          key={`badge-${verdictFlash.id}`}
          className={`absolute left-1/2 top-1/2 flex flex-col items-center justify-center ${
            verdictFlash.kind === 'correct'
              ? 'animate-verdict-correct'
              : 'animate-verdict-wrong'
          }`}
        >
          <div
            className={`w-36 h-36 sm:w-44 sm:h-44 rounded-full flex flex-col items-center justify-center gap-1 border-8 shadow-2xl ${
              verdictFlash.kind === 'correct'
                ? 'bg-emerald-500/95 border-white text-white shadow-emerald-500/50'
                : 'bg-rose-600/95 border-white text-white shadow-rose-600/50'
            }`}
          >
            {verdictFlash.kind === 'correct' ? (
              <Check className="w-16 h-16 sm:w-20 sm:h-20 stroke-[3.5]" />
            ) : (
              <X className="w-16 h-16 sm:w-20 sm:h-20 stroke-[3.5]" />
            )}
            <span className="text-base sm:text-lg font-black tracking-wide leading-none">
              {verdictFlash.label}
            </span>
          </div>
        </div>
      )}

      {/* Enlarged confetti particles */}
      {particles.map((p, idx) => (
        <div
          key={p.id}
          className={`absolute animate-pixel-confetti shadow-md ${
            idx % 3 === 0
              ? 'w-3.5 h-3.5 sm:w-4 sm:h-4 rounded-full'
              : idx % 3 === 1
              ? 'w-3 h-4 sm:w-3.5 sm:h-5 rounded-sm'
              : 'w-4 h-3 sm:w-5 sm:h-3.5 rounded-sm'
          }`}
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

      {/* Floating combo callouts (no numerical score breakdown) */}
      {notifications.map(n => (
        <div
          key={n.id}
          className="absolute -translate-x-1/2 -translate-y-1/2 animate-combo-float flex items-center gap-1.5 px-4 py-2 rounded-2xl bg-purple-900/95 dark:bg-purple-950/95 border-2 border-amber-400 text-amber-200 shadow-[0_0_28px_rgba(251,191,36,0.6)] font-black text-base sm:text-lg backdrop-blur-md z-50 whitespace-nowrap"
          style={{ left: `${n.x}px`, top: `${n.y}px` }}
        >
          <Trophy className="w-5 h-5 text-amber-300 shrink-0" />
          <span>{n.text}</span>
        </div>
      ))}
    </div>
  );
};
