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

      {/* Memory Tip, Topic, Grammar/Usage Notes */}
      {showInsights && insights && (
        <div className="rounded-2xl border border-amber-300/75 dark:border-amber-800/60 bg-gradient-to-br from-amber-50/90 to-orange-50/70 dark:from-[#261A0D] dark:to-[#1F140A] p-3.5 space-y-2 text-xs">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-bold text-orange-700 dark:text-amber-300">
            <span className="inline-flex items-center gap-1">
              <Tag className="w-3.5 h-3.5" />
              <span>トピック: {insights.topic}</span>
            </span>
            <span className="text-amber-400 dark:text-amber-700">·</span>
            <span className="text-[#6E563B] dark:text-amber-200/75">{insights.levelLabel}</span>
          </div>

          <div className="flex items-start gap-2 text-[#3B2810] dark:text-amber-100/90 leading-relaxed">
            <Lightbulb className="w-3.5 h-3.5 text-orange-500 dark:text-amber-400 shrink-0 mt-0.5" />
            <div>
              <span className="font-bold text-orange-800 dark:text-amber-300 mr-1">覚え方:</span>
              <span>{insights.memoryTip}</span>
            </div>
          </div>

          <div className="flex items-start gap-2 text-[#5C4321] dark:text-amber-200/80 leading-relaxed">
            <FileText className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <div>
              <span className="font-bold text-amber-900 dark:text-amber-200 mr-1">備考・語法:</span>
              <span>{insights.grammarNote}</span>
            </div>
          </div>

          {customNote && (
            <div className="pt-1.5 border-t border-amber-200/70 dark:border-amber-800/50 text-[#473114] dark:text-amber-100 font-medium">
              <span className="font-bold text-orange-700 dark:text-amber-300 mr-1">マイメモ:</span>
              <span>{customNote}</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
