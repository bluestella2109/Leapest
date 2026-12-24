import React from 'react';
import { Check, Sparkles, Trophy, X } from 'lucide-react';

export interface ConfettiParticle {
  id: number;
  x: number;
  y: number;
  color: string;
  angle: number;
  distance: number;
  size?: number;
  shape?: 'square' | 'rect' | 'circle';
}

export interface ComboNotification {
  id: number;
  x: number;
  y: number;
  text: string;
}

export interface VerdictOverlayEffect {
  id: number;
  type: 'correct' | 'wrong';
  label: string;
  subLabel?: string;
  isFever?: boolean;
}

interface RetroArcadeConfettiOverlayProps {
  particles: ConfettiParticle[];
  notifications: ComboNotification[];
  verdictEffect?: VerdictOverlayEffect | null;
}

export const RetroArcadeConfettiOverlay: React.FC<RetroArcadeConfettiOverlayProps> = ({
  particles,
  notifications,
  verdictEffect,
}) => {
  return (
    <div className="fixed inset-0 pointer-events-none overflow-hidden z-[9999] select-none">
      {/* Full-viewport correct / incorrect flash & big emblem stamp */}
      {verdictEffect && verdictEffect.type === 'correct' && (
        <React.Fragment key={`vc-${verdictEffect.id}`}>
          {/* Soft emerald screen-edge glow */}
          <div className="absolute inset-0 animate-verdict-wrong-flash bg-[radial-gradient(circle_at_center,rgba(16,185,129,0.22)_0%,rgba(16,185,129,0.06)_52%,transparent_78%)]" />
          {/* Expanding shockwave rings */}
          <div
            className="absolute left-1/2 top-[44%] w-52 h-52 sm:w-64 sm:h-64 rounded-full border-emerald-400/90 animate-verdict-ring"
          />
          {verdictEffect.isFever && (
            <div
              className="absolute left-1/2 top-[44%] w-64 h-64 sm:w-80 sm:h-80 rounded-full border-amber-400/80 animate-verdict-ring"
              style={{ animationDelay: '90ms' }}
            />
          )}
          {/* Giant centered Correct stamp */}
          <div className="absolute left-1/2 top-[44%] animate-verdict-correct-stamp flex flex-col items-center gap-2">
            <div
              className={`w-28 h-28 sm:w-36 sm:h-36 rounded-full flex items-center justify-center border-[6px] shadow-[0_14px_48px_rgba(16,185,129,0.55)] ${
                verdictEffect.isFever
                  ? 'bg-gradient-to-br from-amber-400 via-emerald-500 to-teal-500 border-white text-white shadow-[0_14px_56px_rgba(245,158,11,0.65)]'
                  : 'bg-gradient-to-br from-emerald-400 via-emerald-500 to-teal-600 border-white text-white'
              }`}
            >
              <Check className="w-16 h-16 sm:w-20 sm:h-20 stroke-[3.5] drop-shadow-md" />
            </div>
            <div
              className={`px-6 py-2 rounded-2xl border-2 border-white shadow-2xl flex items-center gap-2 ${
                verdictEffect.isFever
                  ? 'bg-gradient-to-r from-amber-500 to-orange-500 text-white'
                  : 'bg-emerald-600 text-white'
              }`}
            >
              {verdictEffect.isFever && <Sparkles className="w-5 h-5 shrink-0" />}
              <span className="text-2xl sm:text-3xl font-black tracking-wide whitespace-nowrap drop-shadow">
                {verdictEffect.label}
              </span>
            </div>
            {verdictEffect.subLabel && (
              <div className="px-3.5 py-1 rounded-full bg-white/95 dark:bg-[#1B142B]/95 border-2 border-emerald-400 text-emerald-700 dark:text-emerald-300 font-mono font-black text-sm sm:text-base shadow-lg">
                {verdictEffect.subLabel}
              </div>
            )}
          </div>
        </React.Fragment>
      )}

      {verdictEffect && verdictEffect.type === 'wrong' && (
        <React.Fragment key={`vw-${verdictEffect.id}`}>
          {/* Soft rose edge flash vignette */}
          <div className="absolute inset-0 animate-verdict-wrong-flash bg-[radial-gradient(circle_at_center,transparent_36%,rgba(244,63,94,0.28)_100%)]" />
          {/* Big centered Incorrect stamp */}
          <div className="absolute left-1/2 top-[44%] animate-verdict-wrong-stamp flex flex-col items-center gap-2">
            <div className="w-24 h-24 sm:w-32 sm:h-32 rounded-full bg-gradient-to-br from-rose-500 to-red-600 border-[6px] border-white text-white flex items-center justify-center shadow-[0_14px_46px_rgba(244,63,94,0.58)]">
              <X className="w-14 h-14 sm:w-18 sm:h-18 stroke-[3.5] drop-shadow-md" />
            </div>
            <div className="px-6 py-2 rounded-2xl bg-rose-600 border-2 border-white text-white shadow-2xl">
              <span className="text-2xl sm:text-3xl font-black tracking-wide whitespace-nowrap drop-shadow">
                {verdictEffect.label}
              </span>
            </div>
          </div>
        </React.Fragment>
      )}

      {/* Bigger, varied pixel confetti particles */}
      {particles.map(p => {
        const size = p.size ?? 12;
        const shapeCls =
          p.shape === 'circle'
            ? 'rounded-full'
            : p.shape === 'rect'
            ? 'rounded-[2px]'
            : 'rounded-sm';
        return (
          <div
            key={p.id}
            className={`absolute animate-pixel-confetti shadow-md ${shapeCls}`}
            style={
              {
                left: `${p.x}px`,
                top: `${p.y}px`,
                width: `${p.shape === 'rect' ? size * 1.65 : size}px`,
                height: `${p.shape === 'rect' ? size * 0.65 : size}px`,
                backgroundColor: p.color,
                '--confetti-angle': `${p.angle}deg`,
                '--confetti-dist': `${p.distance}px`,
              } as React.CSSProperties
            }
          />
        );
      })}

      {/* Floating combo multipliers */}
      {notifications.map(n => (
        <div
          key={n.id}
          className="absolute -translate-x-1/2 -translate-y-1/2 animate-combo-float flex items-center gap-1.5 px-4 py-2 rounded-2xl bg-purple-900/95 dark:bg-purple-950/95 border-2 border-amber-400 text-amber-300 shadow-[0_0_26px_rgba(251,191,36,0.65)] font-mono font-black text-base sm:text-lg backdrop-blur-md z-50"
          style={{ left: `${n.x}px`, top: `${n.y}px` }}
        >
          <Trophy className="w-5 h-5 text-amber-400 shrink-0" />
          <span>{n.text}</span>
        </div>
      ))}
    </div>
  );
};
