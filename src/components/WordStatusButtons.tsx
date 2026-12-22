import React from 'react';
import { X, Triangle, Circle, RotateCcw } from 'lucide-react';
import { WordStatus } from '../types';

interface WordStatusButtonsProps {
  wordId: number;
  status: WordStatus;
  missCount: number;
  correctCount?: number;
  onSelectStatus: (wordId: number, status: WordStatus) => void;
  onResetUnmemorized?: (wordId: number) => void;
  size?: 'xs' | 'sm' | 'md';
  showLabels?: boolean;
  className?: string;
}

export const WordStatusButtons: React.FC<WordStatusButtonsProps> = ({
  wordId,
  status,
  missCount,
  correctCount = 0,
  onSelectStatus,
  onResetUnmemorized,
  size = 'sm',
  showLabels = true,
  className = '',
}) => {
  const heightClass =
    size === 'xs'
      ? 'h-8 sm:h-7 px-2 text-[11px] gap-1'
      : size === 'sm'
      ? 'h-9 sm:h-8 px-2.5 text-xs gap-1.5'
      : 'h-10 sm:h-9 px-3 text-xs sm:text-sm gap-1.5';

  const iconClass = size === 'xs' ? 'w-3.5 h-3.5' : 'w-4 h-4';
  const isHighMiss = missCount >= 2;
  const canReset = Boolean(onResetUnmemorized && (missCount > 0 || status !== 'unmemorized'));

  return (
    <div
      className={`inline-flex items-center rounded-lg border p-0.5 shadow-sm select-none ${
        isHighMiss
          ? 'border-rose-400/80 dark:border-rose-600/80 bg-rose-50/70 dark:bg-[#2A1520]/90'
          : 'border-purple-300/60 dark:border-purple-700/60 bg-white/80 dark:bg-[#191228]/80'
      } ${className}`}
      onClick={e => e.stopPropagation()}
    >
      {/* 未暗記 + 間違い回数 */}
      <button
        type="button"
        onClick={() => onSelectStatus(wordId, 'unmemorized')}
        title={`未暗記 (間違い回数: ${missCount}回 / クリックで+1)`}
        className={`inline-flex items-center justify-center rounded-md font-bold transition-all cursor-pointer tabular-nums ${heightClass} ${
          status === 'unmemorized'
            ? 'bg-rose-500 text-white shadow-sm'
            : isHighMiss
            ? 'text-rose-700 dark:text-rose-300 bg-rose-500/10 hover:bg-rose-500/20'
            : 'text-rose-600 dark:text-rose-400 hover:bg-rose-500/10'
        }`}
      >
        <X className={iconClass} />
        {showLabels && <span className="hidden sm:inline font-semibold">未暗記</span>}
        {missCount > 0 && (
          <span
            className={`text-[10px] font-mono font-black px-1 rounded ${
              status === 'unmemorized'
                ? 'bg-white/25 text-white'
                : isHighMiss
                ? 'bg-rose-600 text-white'
                : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
            }`}
          >
            {missCount}
          </span>
        )}
      </button>

      {/* 微妙 */}
      <button
        type="button"
        onClick={() => onSelectStatus(wordId, 'vague')}
        title="微妙・もう少し"
        className={`inline-flex items-center justify-center rounded-md font-bold transition-all cursor-pointer ${heightClass} ${
          status === 'vague'
            ? 'bg-amber-500 text-white shadow-sm'
            : 'text-amber-600 dark:text-amber-400 hover:bg-amber-500/10'
        }`}
      >
        <Triangle className={iconClass} />
        {showLabels && <span className="hidden sm:inline font-semibold">微妙</span>}
      </button>

      {/* 習得 + 正解回数 */}
      <button
        type="button"
        onClick={() => onSelectStatus(wordId, 'mastered')}
        title={`習得済み (正解回数: ${correctCount}回)`}
        className={`inline-flex items-center justify-center rounded-md font-bold transition-all cursor-pointer tabular-nums ${heightClass} ${
          status === 'mastered'
            ? 'bg-emerald-500 text-white shadow-sm'
            : 'text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/10'
        }`}
      >
        <Circle className={iconClass} />
        {showLabels && <span className="hidden sm:inline font-semibold">習得</span>}
        {correctCount > 0 && (
          <span
            className={`text-[10px] font-mono font-black px-1 rounded ${
              status === 'mastered'
                ? 'bg-white/25 text-white'
                : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
            }`}
          >
            {correctCount}
          </span>
        )}
      </button>

      {/* 個別リセット */}
      {canReset && (
        <button
          type="button"
          onClick={() => onResetUnmemorized?.(wordId)}
          title="この単語の未暗記回数・状態をリセット"
          aria-label="未暗記回数・状態をリセット"
          className={`inline-flex items-center justify-center rounded-md font-bold transition-all cursor-pointer text-[#6D5B8A] dark:text-purple-300 hover:bg-purple-500/15 hover:text-[#241738] dark:hover:text-white border-l border-purple-200/70 dark:border-purple-700/60 ml-0.5 pl-1.5 ${
            size === 'xs' ? 'h-8 sm:h-7 px-1.5' : size === 'sm' ? 'h-9 sm:h-8 px-2' : 'h-10 sm:h-9 px-2'
          }`}
        >
          <RotateCcw className={size === 'xs' ? 'w-3 h-3' : 'w-3.5 h-3.5'} />
        </button>
      )}
    </div>
  );
};
