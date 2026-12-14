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
        className="w-full py-4 px-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800/70 text-rose-700 dark:text-rose-300 text-xs font-semibold flex items-center justify-center gap-2 hover:bg-rose-100 dark:hover:bg-rose-950/80 transition cursor-pointer"
      >
        <Eye className="w-4 h-4" />
        <span>タップして意味・訳を表示</span>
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
          className={`rounded-xl border border-slate-200/90 dark:border-slate-700/80 bg-slate-50/90 dark:bg-slate-800/60 ${
            compact ? 'p-2.5' : 'p-3.5'
          } space-y-1.5`}
        >
          {/* Meaning row */}
          <div className="flex items-start gap-2">
            {entry.posTag && (
              <span className="shrink-0 text-[11px] font-mono font-bold px-1.5 py-0.5 rounded bg-indigo-100 dark:bg-indigo-950 text-indigo-800 dark:text-indigo-200 border border-indigo-200 dark:border-indigo-800 mt-0.5">
                {entry.posTag}
              </span>
            )}
            {entry.circledNum && (
              <span className="shrink-0 text-sm font-extrabold text-amber-700 dark:text-amber-300 leading-snug">
                {entry.circledNum}
              </span>
            )}
            <div className={`${compact ? 'text-xs sm:text-sm' : 'text-sm sm:text-base'} font-semibold text-slate-900 dark:text-slate-100 leading-relaxed`}>
              <RichBoldText
                text={entry.meaningText}
                boldClassName="font-extrabold text-amber-800 dark:text-amber-300 bg-amber-200/60 dark:bg-amber-500/20 px-1 rounded"
              />
            </div>
          </div>

          {/* Matching Example Sentence & Japanese Translation */}
          {showExamples && (entry.exampleEn || entry.exampleJp) && (
            <div className="pt-1.5 mt-1.5 border-t border-slate-200/80 dark:border-slate-700/70 space-y-1">
              {entry.exampleEn && (
                <div className="flex items-start justify-between gap-2">
                  <p className={`${compact ? 'text-xs' : 'text-xs sm:text-sm'} text-slate-800 dark:text-slate-200 leading-relaxed font-medium`}>
                    {entry.circledNum && (
                      <span className="text-amber-700 dark:text-amber-400 font-bold mr-1">
                        {entry.circledNum}
                      </span>
                    )}
                    <RichBoldText
                      text={entry.exampleEn}
                      boldClassName="font-extrabold text-indigo-800 dark:text-sky-300 bg-indigo-100/80 dark:bg-sky-500/20 px-1 rounded"
                    />
                  </p>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      speakWord(entry.exampleEn || '');
                    }}
                    className="shrink-0 p-1 rounded-lg text-slate-500 dark:text-slate-400 hover:text-indigo-700 dark:hover:text-sky-300 hover:bg-slate-200/70 dark:hover:bg-slate-700 transition"
                    title="例文を発音"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
              {entry.exampleJp && (
                <p className={`${compact ? 'text-[11px]' : 'text-xs'} text-slate-600 dark:text-slate-300 leading-relaxed pl-0.5`}>
                  {entry.circledNum && (
                    <span className="text-slate-500 dark:text-slate-400 font-semibold mr-1">
                      {entry.circledNum}
                    </span>
                  )}
                  <RichBoldText
                    text={entry.exampleJp}
                    boldClassName="font-extrabold text-amber-800 dark:text-amber-300 bg-amber-100/80 dark:bg-amber-500/15 px-0.5 rounded"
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
