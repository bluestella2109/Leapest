import React from 'react';

interface RpgFrameCornersProps {
  className?: string;
}

/**
 * Clean container wrapper — decorative corner flourishes removed for crisp LEAPEST UI.
 */
export const RpgFrameCorners: React.FC<RpgFrameCornersProps> = () => {
  return null;
};

/**
 * Clean container frame without corner ornaments.
 */
export const RpgPalaceFrame: React.FC<{ className?: string }> = () => {
  return null;
};

/**
 * Refined minimalist hairline section divider matching the LEAPEST aesthetic.
 */
export const RpgClassicalDivider: React.FC<{ label?: string }> = ({ label }) => {
  return (
    <div aria-hidden="true" className="flex items-center gap-3 py-1 select-none">
      <div className="h-px flex-1 bg-purple-200/70 dark:bg-purple-400/15" />
      {label && (
        <span className="text-[11px] font-bold tracking-[0.12em] text-[#6B5E8B] dark:text-[#A99DC9] whitespace-nowrap">
          {label}
        </span>
      )}
      <div className="h-px flex-1 bg-purple-200/70 dark:bg-purple-400/15" />
    </div>
  );
};

/**
 * Clean LEAPEST crest level badge.
 */
export const RpgHeraldicCrest: React.FC<{ level: number }> = ({ level }) => {
  return (
    <div className="relative w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-gradient-to-br from-purple-500 via-purple-600 to-violet-700 text-white shadow-[0_8px_20px_-6px_rgba(124,58,237,0.5)] flex flex-col items-center justify-center shrink-0">
      <span className="text-[9px] font-bold tracking-[0.14em] text-purple-100/90 leading-none">
        RANK
      </span>
      <span className="text-base sm:text-lg font-extrabold tabular-nums leading-tight mt-0.5">
        Lv.{level}
      </span>
    </div>
  );
};

/**
 * Removed heavy side columns to keep every screen airy and aligned with the LEAPEST home UI.
 */
export const RpgPalaceColumns: React.FC = () => {
  return null;
};

/**
 * Removed busy rotating magic circle watermark for calm legibility.
 */
export const RpgArcaneRing: React.FC<{ className?: string }> = () => {
  return null;
};

/**
 * Subtle hairline divider with optional centered label.
 */
export const RpgSigilDivider: React.FC<{ label?: string }> = ({ label }) => {
  return (
    <div className="flex items-center gap-3 my-1">
      <div className="h-px flex-1 bg-purple-200/65 dark:bg-purple-400/15" />
      {label && (
        <span className="text-[11px] font-bold tracking-[0.1em] text-[#6B5E8B] dark:text-[#A99DC9]">
          {label}
        </span>
      )}
      <div className="h-px flex-1 bg-purple-200/65 dark:bg-purple-400/15" />
    </div>
  );
};
