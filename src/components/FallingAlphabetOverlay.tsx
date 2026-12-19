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
  variant: 0 | 1 | 2;
}

const ALPHABET_POOL = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';

const PARTICLES: LetterParticle[] = Array.from({ length: 10 }, (_, i) => {
  const char = ALPHABET_POOL[(i * 7 + 3) % ALPHABET_POOL.length];
  return {
    id: i,
    char,
    leftPct: ((i * 41 + 9) % 92) + 4,
    fontSizePx: 9 + (i % 5),
    durationSec: 16 + ((i * 3) % 10),
    delaySec: -((i * 2.4) % 18),
    swayPx: (i % 2 === 0 ? 1 : -1) * (10 + ((i * 5) % 14)),
    rotStart: -16 + ((i * 9) % 28),
    rotMid: i % 2 === 0 ? 12 : -12,
    rotEnd: i % 2 === 0 ? 28 : -26,
    alphaPeak: 0.08 + (i % 3) * 0.025,
    variant: (i % 3) as 0 | 1 | 2,
  };
});

export const FallingAlphabetOverlay: React.FC<FallingAlphabetOverlayProps> = React.memo(({ enabled = true }) => {
  if (!enabled) return null;

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 pointer-events-none overflow-hidden z-[100] select-none contain-strict"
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
          className={`absolute font-medium animate-alphabet-fall ${
            p.variant === 0
              ? 'text-purple-400/75 dark:text-purple-300/70'
              : p.variant === 1
              ? 'text-violet-400/75 dark:text-violet-300/70'
              : 'text-purple-300/80 dark:text-purple-200/65'
          }`}
        >
          {p.char}
        </span>
      ))}
    </div>
  );
});
