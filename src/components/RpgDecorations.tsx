import React from 'react';

interface RpgFrameCornersProps {
  className?: string;
}

/**
 * Clean vector RPG frame corner flourishes for stage & quest panels.
 */
export const RpgFrameCorners: React.FC<RpgFrameCornersProps> = ({ className = '' }) => {
  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit] ${className}`}
    >
      {/* Top-Left Corner Crest */}
      <svg
        className="absolute top-2.5 left-2.5 w-6 h-6 text-purple-400/60 dark:text-purple-400/45"
        viewBox="0 0 24 24"
        fill="none"
      >
        <path d="M2 14V4C2 2.89543 2.89543 2 4 2H14" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
        <path d="M6 6L8.5 8.5L6 11L3.5 8.5L6 6Z" fill="currentColor" fillOpacity="0.45" />
      </svg>

      {/* Top-Right Corner Crest */}
      <svg
        className="absolute top-2.5 right-2.5 w-6 h-6 text-purple-400/60 dark:text-purple-400/45"
        viewBox="0 0 24 24"
        fill="none"
      >
        <path d="M22 14V4C22 2.89543 21.1046 2 20 2H10" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
        <path d="M18 6L20.5 8.5L18 11L15.5 8.5L18 6Z" fill="currentColor" fillOpacity="0.45" />
      </svg>

      {/* Bottom-Left Corner Crest */}
      <svg
        className="absolute bottom-2.5 left-2.5 w-6 h-6 text-purple-400/60 dark:text-purple-400/45"
        viewBox="0 0 24 24"
        fill="none"
      >
        <path d="M2 10V20C2 21.1046 2.89543 22 4 22H14" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
        <path d="M6 13L8.5 15.5L6 18L3.5 15.5L6 13Z" fill="currentColor" fillOpacity="0.45" />
      </svg>

      {/* Bottom-Right Corner Crest */}
      <svg
        className="absolute bottom-2.5 right-2.5 w-6 h-6 text-purple-400/60 dark:text-purple-400/45"
        viewBox="0 0 24 24"
        fill="none"
      >
        <path d="M22 10V20C22 21.1046 21.1046 22 20 22H10" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
        <path d="M18 13L20.5 15.5L18 18L15.5 15.5L18 13Z" fill="currentColor" fillOpacity="0.45" />
      </svg>
    </div>
  );
};

/**
 * Subtle rotating geometric magic circle watermark behind the RPG Chronometer / Stage.
 */
export const RpgArcaneRing: React.FC<{ className?: string }> = ({ className = '' }) => {
  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none flex items-center justify-center ${className}`}
    >
      <svg
        className="w-56 h-56 sm:w-64 sm:h-64 text-purple-400/18 dark:text-purple-400/15 animate-rune-spin"
        viewBox="0 0 200 200"
        fill="none"
      >
        <circle cx="100" cy="100" r="90" stroke="currentColor" strokeWidth="1" strokeDasharray="4 6" />
        <circle cx="100" cy="100" r="74" stroke="currentColor" strokeWidth="0.9" />
        <polygon
          points="100,14 174,57 174,143 100,186 26,143 26,57"
          stroke="currentColor"
          strokeWidth="0.85"
          strokeDasharray="3 3"
        />
        <polygon
          points="100,26 164,137 36,137"
          stroke="currentColor"
          strokeWidth="0.75"
          fill="none"
        />
        <polygon
          points="100,174 36,63 164,63"
          stroke="currentColor"
          strokeWidth="0.75"
          fill="none"
        />
      </svg>
    </div>
  );
};

/**
 * Subtle RPG divider with center diamond sigil.
 */
export const RpgSigilDivider: React.FC<{ label?: string }> = ({ label }) => {
  return (
    <div className="flex items-center gap-3 my-1">
      <div className="h-px flex-1 bg-gradient-to-r from-transparent via-purple-300/80 dark:via-purple-700/70 to-purple-300/80 dark:to-purple-700/70" />
      <div className="flex items-center gap-1.5 text-[10px] font-mono font-bold uppercase tracking-[0.18em] text-purple-600/80 dark:text-purple-300/80">
        <span className="inline-block w-1.5 h-1.5 rotate-45 bg-purple-400 dark:bg-purple-400" />
        {label && <span>{label}</span>}
        <span className="inline-block w-1.5 h-1.5 rotate-45 bg-purple-400 dark:bg-purple-400" />
      </div>
      <div className="h-px flex-1 bg-gradient-to-l from-transparent via-purple-300/80 dark:via-purple-700/70 to-purple-300/80 dark:to-purple-700/70" />
    </div>
  );
};
