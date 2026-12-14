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
 * Ornate Western-palace champagne-gold & amethyst filigree border frame for Home Salon cards.
 */
export const RpgPalaceFrame: React.FC<{ className?: string }> = ({ className = '' }) => {
  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit] ${className}`}
    >
      {/* Inner hairline gilt rule */}
      <div className="absolute inset-2 sm:inset-3 rounded-[inherit] border border-[#C9A45C]/45 dark:border-[#C9A45C]/30" />

      {/* Four ornate Baroque gold corner medallions */}
      {[
        'top-1.5 left-1.5 sm:top-2 sm:left-2',
        'top-1.5 right-1.5 sm:top-2 sm:right-2 -scale-x-100',
        'bottom-1.5 left-1.5 sm:bottom-2 sm:left-2 -scale-y-100',
        'bottom-1.5 right-1.5 sm:bottom-2 sm:right-2 scale-x-[-1] scale-y-[-1]',
      ].map((pos, idx) => (
        <svg
          key={idx}
          className={`absolute ${pos} w-9 h-9 sm:w-12 sm:h-12 text-[#B89042]/75 dark:text-[#E4C988]/65`}
          viewBox="0 0 48 48"
          fill="none"
        >
          <path
            d="M4 28V10C4 6.68629 6.68629 4 10 4H28"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
          <path
            d="M8 20V11C8 9.34315 9.34315 8 11 8H20"
            stroke="currentColor"
            strokeWidth="1"
            strokeOpacity="0.65"
          />
          <path
            d="M12 12C15 12 17 14 17 17C14 17 12 15 12 12Z"
            fill="currentColor"
            fillOpacity="0.4"
            stroke="currentColor"
            strokeWidth="1"
          />
          <circle cx="6.5" cy="6.5" r="1.8" fill="currentColor" />
          <path d="M24 4L26 6.5L24 9L22 6.5L24 4Z" fill="currentColor" fillOpacity="0.55" />
          <path d="M4 24L6.5 22L9 24L6.5 26L4 24Z" fill="currentColor" fillOpacity="0.55" />
        </svg>
      ))}
    </div>
  );
};

/**
 * Symmetrical Classical Western filigree divider with diamond crest.
 */
export const RpgClassicalDivider: React.FC<{ label?: string }> = ({ label }) => {
  return (
    <div aria-hidden="true" className="flex items-center justify-center gap-2.5 sm:gap-4 py-0.5 select-none">
      <svg className="w-12 sm:w-20 h-4 text-[#B89042]/75 dark:text-[#E4C988]/65 shrink-0" viewBox="0 0 80 16" fill="none">
        <path d="M0 8H62" stroke="currentColor" strokeWidth="1" strokeOpacity="0.55" />
        <path d="M64 8C67 4 71 4 74 8C71 12 67 12 64 8Z" stroke="currentColor" strokeWidth="1.2" fill="currentColor" fillOpacity="0.25" />
        <circle cx="54" cy="8" r="1.5" fill="currentColor" />
      </svg>

      <div className="flex items-center gap-2 text-[10px] sm:text-[11px] font-mono font-extrabold uppercase tracking-[0.22em] text-[#8C6D32] dark:text-[#E4C988] whitespace-nowrap">
        <span className="inline-block w-1.5 h-1.5 rotate-45 bg-[#C9A45C]" />
        {label && <span>{label}</span>}
        <span className="inline-block w-1.5 h-1.5 rotate-45 bg-[#C9A45C]" />
      </div>

      <svg className="w-12 sm:w-20 h-4 text-[#B89042]/75 dark:text-[#E4C988]/65 shrink-0 -scale-x-100" viewBox="0 0 80 16" fill="none">
        <path d="M0 8H62" stroke="currentColor" strokeWidth="1" strokeOpacity="0.55" />
        <path d="M64 8C67 4 71 4 74 8C71 12 67 12 64 8Z" stroke="currentColor" strokeWidth="1.2" fill="currentColor" fillOpacity="0.25" />
        <circle cx="54" cy="8" r="1.5" fill="currentColor" />
      </svg>
    </div>
  );
};

/**
 * Western Academy Coat-of-Arms Shield + Laurel Wreath SVG Crest for RPG Rank Display.
 */
export const RpgHeraldicCrest: React.FC<{ level: number }> = ({ level }) => {
  return (
    <div className="relative w-16 h-16 sm:w-20 sm:h-20 flex items-center justify-center shrink-0">
      <svg
        aria-hidden="true"
        viewBox="0 0 84 84"
        fill="none"
        className="w-full h-full drop-shadow-sm"
      >
        {/* Golden Laurel Wreath Outer Arc */}
        <path
          d="M19 59C11 50 10 35 16 24"
          stroke="#C9A45C"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <path
          d="M65 59C73 50 74 35 68 24"
          stroke="#C9A45C"
          strokeWidth="2"
          strokeLinecap="round"
        />
        {/* Laurel Leaves */}
        <path d="M13 44L8 40L13 38" fill="#C9A45C" fillOpacity="0.7" />
        <path d="M14 34L10 29L16 29" fill="#C9A45C" fillOpacity="0.7" />
        <path d="M71 44L76 40L71 38" fill="#C9A45C" fillOpacity="0.7" />
        <path d="M70 34L74 29L68 29" fill="#C9A45C" fillOpacity="0.7" />

        {/* Crown */}
        <path
          d="M31 19L35 11L42 16L49 11L53 19H31Z"
          fill="#E4C988"
          stroke="#9E7B34"
          strokeWidth="1.4"
          strokeLinejoin="round"
        />

        {/* Shield Body */}
        <path
          d="M23 23H61V43C61 56 49 65 42 69C35 65 23 56 23 43V23Z"
          fill="url(#crestGrad)"
          stroke="#C9A45C"
          strokeWidth="2.2"
        />
        <path
          d="M27 27H57V42.5C57 52.5 47.5 60 42 63.5C36.5 60 27 52.5 27 42.5V27Z"
          stroke="#F4E6C8"
          strokeOpacity="0.45"
          strokeWidth="1"
        />
        <defs>
          <linearGradient id="crestGrad" x1="23" y1="23" x2="61" y2="69" gradientUnits="userSpaceOnUse">
            <stop stopColor="#6D28D9" />
            <stop offset="1" stopColor="#2D1F4B" />
          </linearGradient>
        </defs>
      </svg>

      <div className="absolute inset-0 flex flex-col items-center justify-center pt-2 text-white">
        <span className="text-[8px] sm:text-[9px] font-mono uppercase tracking-widest text-[#F4E6C8] leading-none">
          RANK
        </span>
        <span className="text-sm sm:text-base font-black font-mono leading-tight">
          Lv.{level}
        </span>
      </div>
    </div>
  );
};

/**
 * Fluted Neoclassical Marble Columns framing the palace viewport on desktop screens.
 */
export const RpgPalaceColumns: React.FC = () => {
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 hidden xl:flex justify-between px-4 opacity-50 dark:opacity-35">
      {[false, true].map((flip, i) => (
        <svg
          key={i}
          className={`h-full w-10 text-[#C9A45C]/45 dark:text-[#C9A45C]/30 ${flip ? '-scale-x-100' : ''}`}
          viewBox="0 0 40 800"
          preserveAspectRatio="none"
          fill="none"
        >
          {/* Corinthian Capital top */}
          <path d="M2 32H38L34 52H6L2 32Z" stroke="currentColor" strokeWidth="1.2" fill="currentColor" fillOpacity="0.08" />
          <circle cx="8" cy="36" r="3" stroke="currentColor" strokeWidth="1" />
          <circle cx="32" cy="36" r="3" stroke="currentColor" strokeWidth="1" />
          {/* Fluted Shaft */}
          <line x1="9" y1="52" x2="9" y2="758" stroke="currentColor" strokeWidth="1" />
          <line x1="16" y1="52" x2="16" y2="758" stroke="currentColor" strokeWidth="0.7" strokeOpacity="0.65" />
          <line x1="24" y1="52" x2="24" y2="758" stroke="currentColor" strokeWidth="0.7" strokeOpacity="0.65" />
          <line x1="31" y1="52" x2="31" y2="758" stroke="currentColor" strokeWidth="1" />
          {/* Base Plinth */}
          <rect x="4" y="758" width="32" height="16" stroke="currentColor" strokeWidth="1.2" fill="currentColor" fillOpacity="0.08" />
        </svg>
      ))}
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
