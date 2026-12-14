import React from 'react';
import { Volume2, Eye } from 'lucide-react';
import { WordItem } from '../types';
import { parseWordEntries, RichBoldText } from '../utils/wordFormat';
import { speakWord } from '../utils/audio';

interface WordEntriesCardProps {
  item: Pick<WordItem, 'id' | 'word' | 'meaning' | 'example' | 'exampleJp'>;
  showMeaning?: boolean;
  showExamples?: boolean;
  isHidden?: boolean;
  onReveal?: () => void;
  compact?: boolean;
}

export const WordEntriesCard: React.FC<WordEntriesCardProps> = ({
  item,
  showMeaning = true,
  showExamples = true,
  isHidden = false,
  onReveal,
  compact = false,
}) => {
  const entries = React.useMemo(() => parseWordEntries(item), [item]);

  if (isHidden) {
    return (
      <button
        type="button"
        onClick={onReveal}
        className="w-full py-4 px-3 rounded-2xl bg-amber-50 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-700/80 text-amber-800 dark:text-amber-200 text-xs font-bold flex items-center justify-center gap-2 hover:bg-amber-100 dark:hover:bg-amber-950/80 transition cursor-pointer shadow-xs"
      >
        <Eye className="w-4 h-4 text-orange-500 dark:text-amber-400" />
        <span>タップして意味・訳を表示 (Vキー)</span>
      </button>
    );
  }

  if (!showMeaning) {
    return null;
  }

  return (
    <div className={compact ? 'space-y-2 text-left' : 'space-y-3 text-left w-full'}>
      {entries.map((entry) => (
        <div
          key={entry.index}
          className={`rounded-2xl border border-amber-200/80 dark:border-amber-900/50 bg-amber-50/70 dark:bg-[#23170B]/85 ${
            compact ? 'p-2.5' : 'p-3.5 sm:p-4'
          } space-y-1.5 transition-colors`}
        >
          {/* Meaning row */}
          <div className="flex items-start gap-2">
            {entry.posTag && (
              <span className="shrink-0 text-[11px] font-mono font-bold px-1.5 py-0.5 rounded-md bg-orange-100 dark:bg-orange-950/80 text-orange-800 dark:text-orange-200 border border-orange-200 dark:border-orange-800/70 mt-0.5">
                {entry.posTag}
              </span>
            )}
            {entry.circledNum && (
              <span className="shrink-0 text-sm font-extrabold text-orange-600 dark:text-amber-400 leading-snug">
                {entry.circledNum}
              </span>
            )}
            <div className={`${compact ? 'text-xs sm:text-sm' : 'text-sm sm:text-base'} font-semibold text-[#231709] dark:text-[#FEF7E6] leading-relaxed`}>
              <RichBoldText
                text={entry.meaningText}
                boldClassName="font-extrabold text-orange-900 dark:text-amber-200 bg-amber-200/75 dark:bg-amber-500/25 px-1 rounded"
              />
            </div>
          </div>

          {/* Matching Example Sentence & Japanese Translation */}
          {showExamples && (entry.exampleEn || entry.exampleJp) && (
            <div className="pt-2 mt-1.5 border-t border-amber-200/70 dark:border-amber-900/50 space-y-1">
              {entry.exampleEn && (
                <div className="flex items-start justify-between gap-2">
                  <p className={`${compact ? 'text-xs' : 'text-xs sm:text-sm'} text-[#3B2810] dark:text-amber-100/95 leading-relaxed font-medium`}>
                    {entry.circledNum && (
                      <span className="text-orange-600 dark:text-amber-400 font-bold mr-1">
                        {entry.circledNum}
                      </span>
                    )}
                    <RichBoldText
                      text={entry.exampleEn}
                      boldClassName="font-extrabold text-orange-700 dark:text-amber-300 bg-orange-100 dark:bg-orange-500/20 px-1 rounded underline decoration-amber-400/70 decoration-2 underline-offset-2"
                    />
                  </p>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      speakWord(entry.exampleEn || '');
                    }}
                    className="shrink-0 p-1.5 rounded-lg text-amber-700/75 dark:text-amber-300/80 hover:text-orange-700 dark:hover:text-amber-200 hover:bg-amber-200/60 dark:hover:bg-amber-900/50 transition cursor-pointer"
                    title="例文を発音"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
              {entry.exampleJp && (
                <p className={`${compact ? 'text-[11px]' : 'text-xs'} text-[#6E563B] dark:text-amber-200/75 leading-relaxed pl-0.5`}>
                  {entry.circledNum && (
                    <span className="text-amber-700/80 dark:text-amber-400/80 font-semibold mr-1">
                      {entry.circledNum}
                    </span>
                  )}
                  <RichBoldText
                    text={entry.exampleJp}
                    boldClassName="font-extrabold text-orange-800 dark:text-amber-200 bg-amber-100/90 dark:bg-amber-500/20 px-0.5 rounded"
                  />
                </p>
              )}
            </div>
          )}
        </div>
      ))}
    </div>
  );
};
