import React from 'react';

interface FallingAlphabetOverlayProps {
  enabled?: boolean;
}

interface LetterParticle {
  id: number;
  char: string;
  leftPct: number;
  fontSizePx: number;
  durationSec: number;
  delaySec: number;
  swayPx: number;
  rotStart: number;
  rotMid: number;
  rotEnd: number;
  alphaPeak: number;
  isOrange: boolean;
}

const ALPHABET_POOL = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';

const PARTICLES: LetterParticle[] = Array.from({ length: 28 }, (_, i) => {
  const char = ALPHABET_POOL[(i * 7 + 3) % ALPHABET_POOL.length];
  return {
    id: i,
    char,
    leftPct: ((i * 37 + 11) % 94) + 3,
    fontSizePx: 14 + ((i * 5) % 18),
    durationSec: 11 + ((i * 3) % 10),
    delaySec: -((i * 1.9) % 15),
    swayPx: (i % 2 === 0 ? 1 : -1) * (16 + ((i * 7) % 28)),
    rotStart: -22 + ((i * 11) % 35),
    rotMid: (i % 2 === 0 ? 18 : -16),
    rotEnd: (i % 2 === 0 ? 45 : -40),
    alphaPeak: 0.16 + ((i % 4) * 0.05),
    isOrange: i % 2 === 0,
  };
});

export const FallingAlphabetOverlay: React.FC<FallingAlphabetOverlayProps> = ({ enabled = true }) => {
  if (!enabled) return null;

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 pointer-events-none overflow-hidden z-[1] select-none"
    >
      {PARTICLES.map(p => (
        <span
          key={p.id}
          style={
            {
              left: `${p.leftPct}%`,
              top: '-8%',
              fontSize: `${p.fontSizePx}px`,
              '--fall-dur': `${p.durationSec}s`,
              '--fall-delay': `${p.delaySec}s`,
              '--sway-x': `${p.swayPx}px`,
              '--rot-start': `${p.rotStart}deg`,
              '--rot-mid': `${p.rotMid}deg`,
              '--rot-end': `${p.rotEnd}deg`,
              '--alpha-peak': `${p.alphaPeak}`,
            } as React.CSSProperties
          }
          className={`absolute font-extrabold animate-alphabet-fall ${
            p.isOrange
              ? 'text-orange-500 dark:text-amber-300'
              : 'text-amber-500 dark:text-orange-400'
          }`}
        >
          {p.char}
        </span>
      ))}
    </div>
  );
};
