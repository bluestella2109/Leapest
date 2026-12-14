import React from 'react';
import { Volume2, Eye, Lightbulb, FileText, Tag } from 'lucide-react';
import { WordItem } from '../types';
import { parseWordEntries, RichBoldText } from '../utils/wordFormat';
import { getWordInsights } from '../utils/wordInsights';
import { speakWord } from '../utils/audio';

interface WordEntriesCardProps {
  item: Pick<WordItem, 'id' | 'word' | 'meaning' | 'example' | 'exampleJp'>;
  showMeaning?: boolean;
  showExamples?: boolean;
  showInsights?: boolean;
  customNote?: string;
  isHidden?: boolean;
  onReveal?: () => void;
  compact?: boolean;
}

export const WordEntriesCard: React.FC<WordEntriesCardProps> = ({
  item,
  showMeaning = true,
  showExamples = true,
  showInsights = false,
  customNote,
  isHidden = false,
  onReveal,
  compact = false,
}) => {
  const entries = React.useMemo(() => parseWordEntries(item), [item]);
  const insights = React.useMemo(
    () => (showInsights ? getWordInsights(item as WordItem) : null),
    [item, showInsights]
  );

  if (isHidden) {
    return (
      <button
        type="button"
        onClick={onReveal}
        className="w-full py-4 px-3 rounded-2xl bg-purple-50 dark:bg-purple-950/50 border border-purple-300 dark:border-purple-700/80 text-purple-800 dark:text-purple-200 text-xs font-bold flex items-center justify-center gap-2 hover:bg-purple-100 dark:hover:bg-purple-950/80 transition cursor-pointer shadow-xs"
      >
        <Eye className="w-4 h-4 text-purple-600 dark:text-purple-400" />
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
          className={`rounded-2xl border border-purple-200/80 dark:border-purple-900/50 bg-purple-50/65 dark:bg-[#23193A]/85 ${
            compact ? 'p-2.5' : 'p-3.5 sm:p-4'
          } space-y-1.5 transition-colors`}
        >
          {/* Meaning row */}
          <div className="flex items-start gap-2">
            {entry.posTag && (
              <span className="shrink-0 text-[11px] font-mono font-bold px-1.5 py-0.5 rounded-md bg-purple-100 dark:bg-purple-950/80 text-purple-800 dark:text-purple-200 border border-purple-200 dark:border-purple-800/70 mt-0.5">
                {entry.posTag}
              </span>
            )}
            {entry.circledNum && (
              <span className="shrink-0 text-sm font-extrabold text-purple-600 dark:text-purple-400 leading-snug">
                {entry.circledNum}
              </span>
            )}
            <div className={`${compact ? 'text-xs sm:text-sm' : 'text-sm sm:text-base'} font-semibold text-[#241738] dark:text-[#F7F3FF] leading-relaxed`}>
              <RichBoldText
                text={entry.meaningText}
                boldClassName="font-extrabold text-purple-900 dark:text-purple-200 bg-purple-200/75 dark:bg-purple-500/25 px-1 rounded"
              />
            </div>
          </div>

          {/* Matching Example Sentence & Japanese Translation */}
          {showExamples && (entry.exampleEn || entry.exampleJp) && (
            <div className="pt-2 mt-1.5 border-t border-purple-200/70 dark:border-purple-900/50 space-y-1">
              {entry.exampleEn && (
                <div className="flex items-start justify-between gap-2">
                  <p className={`${compact ? 'text-xs' : 'text-xs sm:text-sm'} text-[#362552] dark:text-purple-100/95 leading-relaxed font-medium`}>
                    {entry.circledNum && (
                      <span className="text-purple-600 dark:text-purple-400 font-bold mr-1">
                        {entry.circledNum}
                      </span>
                    )}
                    <RichBoldText
                      text={entry.exampleEn}
                      boldClassName="font-extrabold text-violet-700 dark:text-purple-300 bg-purple-100 dark:bg-purple-500/20 px-1 rounded underline decoration-purple-400/70 decoration-2 underline-offset-2"
                    />
                  </p>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      speakWord(entry.exampleEn || '');
                    }}
                    className="shrink-0 p-1.5 rounded-lg text-purple-700/75 dark:text-purple-300/80 hover:text-purple-800 dark:hover:text-purple-200 hover:bg-purple-200/60 dark:hover:bg-purple-900/50 transition cursor-pointer"
                    title="例文を発音"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
              {entry.exampleJp && (
                <p className={`${compact ? 'text-[11px]' : 'text-xs'} text-[#5D4B7A] dark:text-purple-200/75 leading-relaxed pl-0.5`}>
                  {entry.circledNum && (
                    <span className="text-purple-700/80 dark:text-purple-400/80 font-semibold mr-1">
                      {entry.circledNum}
                    </span>
                  )}
                  <RichBoldText
                    text={entry.exampleJp}
                    boldClassName="font-extrabold text-purple-800 dark:text-purple-200 bg-purple-100/90 dark:bg-purple-500/20 px-0.5 rounded"
                  />
                </p>
              )}
            </div>
          )}
        </div>
      ))}

      {/* Memory Tip, Topic, Grammar/Usage Notes */}
      {showInsights && insights && (
        <div className="rounded-2xl border border-purple-300/75 dark:border-purple-800/60 bg-gradient-to-br from-purple-50/95 to-violet-50/75 dark:from-[#261B3E] dark:to-[#1E1533] p-3.5 space-y-2 text-xs">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-bold text-purple-700 dark:text-purple-300">
            <span className="inline-flex items-center gap-1">
              <Tag className="w-3.5 h-3.5" />
              <span>トピック: {insights.topic}</span>
            </span>
            <span className="text-purple-400 dark:text-purple-700">·</span>
            <span className="text-[#5D4B7A] dark:text-purple-200/75">{insights.levelLabel}</span>
          </div>

          <div className="flex items-start gap-2 text-[#362552] dark:text-purple-100/90 leading-relaxed">
            <Lightbulb className="w-3.5 h-3.5 text-violet-600 dark:text-purple-300 shrink-0 mt-0.5" />
            <div>
              <span className="font-bold text-purple-800 dark:text-purple-300 mr-1">覚え方:</span>
              <span>{insights.memoryTip}</span>
            </div>
          </div>

          <div className="flex items-start gap-2 text-[#5D4B7A] dark:text-purple-200/80 leading-relaxed">
            <FileText className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400 shrink-0 mt-0.5" />
            <div>
              <span className="font-bold text-purple-900 dark:text-purple-200 mr-1">備考・語法:</span>
              <span>{insights.grammarNote}</span>
            </div>
          </div>

          {customNote && (
            <div className="pt-1.5 border-t border-purple-200/70 dark:border-purple-800/50 text-[#362552] dark:text-purple-100 font-medium">
              <span className="font-bold text-purple-700 dark:text-purple-300 mr-1">マイメモ:</span>
              <span>{customNote}</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
