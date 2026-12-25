import React from 'react';
import { Volume2, Eye, Lightbulb, FileText, Tag, GitBranch, MessageSquareQuote, ArrowLeftRight, Puzzle, Target } from 'lucide-react';
import { WordItem, StudyDataset } from '../types';
import { parseWordEntries, RichBoldText, highlightIdiomInExample, highlightSyntaxInExample } from '../utils/wordFormat';
import { getWordInsights } from '../utils/wordInsights';
import { getIdiomInsights } from '../utils/idiomInsights';
import { getSyntaxInsights } from '../utils/syntaxInsights';
import { speakWord } from '../utils/audio';

interface WordEntriesCardProps {
  item: Pick<WordItem, 'id' | 'word' | 'meaning' | 'example' | 'exampleJp'>;
  dataset?: StudyDataset;
  showMeaning?: boolean;
  showExamples?: boolean;
  showInsights?: boolean;
  customNote?: string;
  isHidden?: boolean;
  onReveal?: () => void;
  compact?: boolean;
}

export const WordEntriesCard: React.FC<WordEntriesCardProps> = React.memo(({
  item,
  dataset = 'words',
  showMeaning = true,
  showExamples = true,
  showInsights = false,
  customNote,
  isHidden = false,
  onReveal,
  compact = false,
}) => {
  const isIdiom = dataset === 'idioms';
  const isSyntax = dataset === 'syntax';
  const entries = React.useMemo(() => parseWordEntries(item), [item]);
  const insights = React.useMemo(
    () => (showInsights && !isIdiom && !isSyntax ? getWordInsights(item as WordItem) : null),
    [item, showInsights, isIdiom, isSyntax]
  );
  const idiomInsights = React.useMemo(
    () => (showInsights && isIdiom ? getIdiomInsights(item as WordItem) : null),
    [item, showInsights, isIdiom]
  );
  const syntaxInsights = React.useMemo(
    () => (showInsights && isSyntax ? getSyntaxInsights(item as WordItem) : null),
    [item, showInsights, isSyntax]
  );

  if (isHidden) {
    return (
      <button
        type="button"
        onClick={onReveal}
        onPointerDown={onReveal}
        className="relative w-full py-4 px-4 rounded-2xl red-sheet-film text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2.5 overflow-hidden transition-all duration-300 hover:scale-[1.01] active:scale-[0.99] cursor-pointer shadow-md group animate-red-sheet-enter"
        title="タップして赤シートをスライドして意味を表示"
      >
        <div className="absolute inset-0 red-sheet-sheen pointer-events-none" />
        <div className="relative z-10 flex items-center gap-2">
          <Eye className="w-4 h-4 transition-transform group-hover:scale-110" />
          <span>赤シートで隠蔽中 — タップしてスライド (Vキー)</span>
        </div>
        <div className="absolute right-3 top-1/2 -translate-y-1/2 px-2 py-0.5 rounded-full bg-white/20 text-[10px] font-mono tracking-wider border border-white/30 hidden sm:block">
          PEEK
        </div>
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
          className={`rounded-2xl border border-purple-200/55 dark:border-purple-400/15 bg-purple-50/65 dark:bg-[#261F47]/85 ${
            compact ? 'p-2.5' : 'p-3 sm:p-4'
          } space-y-1.5 transition-colors`}
        >
          {/* Meaning row */}
          <div className="flex items-start gap-2">
            {entry.posTag && (
              <span className="shrink-0 text-[11px] font-mono font-bold px-1.5 py-0.5 rounded-md bg-purple-100 dark:bg-purple-950/80 text-purple-800 dark:text-purple-200 border border-purple-200/65 dark:border-purple-400/20 mt-0.5">
                {entry.posTag}
              </span>
            )}
            {entry.circledNum && (
              <span className="shrink-0 text-sm font-extrabold text-purple-600 dark:text-purple-400 leading-snug">
                {entry.circledNum}
              </span>
            )}
            <div className={`${compact ? 'text-xs sm:text-sm' : 'text-sm sm:text-base'} font-semibold text-[#1E1638] dark:text-[#F5F3FF] leading-relaxed`}>
              <RichBoldText
                text={entry.meaningText}
                boldClassName="font-extrabold text-purple-900 dark:text-purple-200 bg-purple-200/75 dark:bg-purple-500/25 px-1 rounded"
              />
            </div>
          </div>

          {/* Matching Example Sentence & Japanese Translation */}
          {showExamples && (entry.exampleEn || entry.exampleJp) && (
            <div className="pt-2 mt-1.5 border-t border-purple-200/70 dark:border-purple-400/15 space-y-1">
              {entry.exampleEn && (
                <div className="flex items-start justify-between gap-2">
                  <p className={`${compact ? 'text-xs' : 'text-xs sm:text-sm'} text-[#362552] dark:text-purple-100/95 leading-relaxed font-medium`}>
                    {entry.circledNum && (
                      <span className="text-purple-600 dark:text-purple-400 font-bold mr-1">
                        {entry.circledNum}
                      </span>
                    )}
                    <RichBoldText
                      text={
                        isIdiom
                          ? highlightIdiomInExample(entry.exampleEn, item.word)
                          : isSyntax
                          ? highlightSyntaxInExample(entry.exampleEn, item.word)
                          : entry.exampleEn
                      }
                      boldClassName={
                        isIdiom || isSyntax
                          ? 'font-extrabold text-violet-900 dark:text-amber-100 bg-amber-200/80 dark:bg-amber-400/25 px-1 rounded underline decoration-amber-500/85 dark:decoration-amber-400/75 decoration-2 underline-offset-2'
                          : 'font-extrabold text-violet-700 dark:text-purple-300 bg-purple-100 dark:bg-purple-500/20 px-1 rounded underline decoration-purple-400/70 decoration-2 underline-offset-2'
                      }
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
                <p className={`${compact ? 'text-[11px]' : 'text-xs'} text-[#594E78] dark:text-purple-200/75 leading-relaxed pl-0.5`}>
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

      {/* Memory Tip, Topic, Grammar/Usage Notes & Lexical Breakdown (Idioms) */}
      {showInsights && isIdiom && idiomInsights && (
        <div className="rounded-2xl border border-purple-300/75 dark:border-purple-400/18 bg-purple-50/90 dark:bg-[#261F47] p-3.5 space-y-2.5 text-xs">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] font-bold text-purple-700 dark:text-purple-300">
            <span className="inline-flex items-center gap-1">
              <Tag className="w-3.5 h-3.5" />
              <span>{idiomInsights.topic}</span>
            </span>
            <span className="text-purple-400 dark:text-purple-700">·</span>
            <span className="text-[#594E78] dark:text-purple-200/80">{idiomInsights.patternLabel}</span>
            {idiomInsights.corePreposition && (
              <>
                <span className="text-purple-400 dark:text-purple-700">·</span>
                <span className="font-mono text-amber-800 dark:text-amber-300">
                  コア前置詞: {idiomInsights.corePreposition}
                </span>
              </>
            )}
          </div>

          <div className="flex items-start gap-2 text-[#362552] dark:text-purple-100/90 leading-relaxed">
            <Lightbulb className="w-3.5 h-3.5 text-violet-600 dark:text-purple-300 shrink-0 mt-0.5" />
            <div>
              <span className="font-bold text-purple-800 dark:text-purple-300 mr-1">イメージ・覚え方:</span>
              <span>{idiomInsights.memoryTip}</span>
            </div>
          </div>

          <div className="flex items-start gap-2 text-[#594E78] dark:text-purple-200/80 leading-relaxed">
            <FileText className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400 shrink-0 mt-0.5" />
            <div>
              <span className="font-bold text-purple-900 dark:text-purple-200 mr-1">語法:</span>
              <span>{idiomInsights.grammarNote}</span>
            </div>
          </div>

          {idiomInsights.synonyms.length > 0 && (
            <div className="pt-2 border-t border-purple-200/55 dark:border-purple-400/15 space-y-1">
              <div className="flex items-center gap-1.5 font-bold text-emerald-700 dark:text-emerald-300 text-[11px]">
                <MessageSquareQuote className="w-3.5 h-3.5 shrink-0" />
                <span>言い換え熟語・類義表現</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {idiomInsights.synonyms.slice(0, 4).map((syn, idx) => (
                  <div
                    key={idx}
                    className="inline-flex flex-wrap items-center gap-1 px-2 py-1 rounded-lg bg-emerald-50/90 dark:bg-emerald-950/35 border border-emerald-200/80 dark:border-emerald-800/55 text-[11px]"
                  >
                    <span className="font-bold text-emerald-900 dark:text-emerald-200">{syn.phrase}</span>
                    <span className="text-[#4B5A53] dark:text-emerald-100/80">({syn.meaning})</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {idiomInsights.antonyms.length > 0 && (
            <div className="pt-2 border-t border-purple-200/55 dark:border-purple-400/15 space-y-1">
              <div className="flex items-center gap-1.5 font-bold text-rose-700 dark:text-rose-300 text-[11px]">
                <ArrowLeftRight className="w-3.5 h-3.5 shrink-0" />
                <span>反対の意味の熟語・対比表現</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {idiomInsights.antonyms.slice(0, 4).map((ant, idx) => (
                  <div
                    key={idx}
                    className="inline-flex flex-wrap items-center gap-1 px-2 py-1 rounded-lg bg-rose-50/90 dark:bg-rose-950/35 border border-rose-200/80 dark:border-rose-800/55 text-[11px]"
                  >
                    <span className="font-bold text-rose-900 dark:text-rose-200">{ant.phrase}</span>
                    <span className="text-[#5C454D] dark:text-rose-100/80">({ant.meaning})</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {customNote && (
            <div className="pt-1.5 border-t border-purple-200/55 dark:border-purple-400/15 text-[#362552] dark:text-purple-100 font-medium">
              <span className="font-bold text-purple-700 dark:text-purple-300 mr-1">マイメモ:</span>
              <span>{customNote}</span>
            </div>
          )}
        </div>
      )}

      {/* Memory Tip, Topic, Grammar/Usage Notes & Lexical Breakdown (Syntax) */}
      {showInsights && isSyntax && syntaxInsights && (
        <div className="rounded-2xl border border-purple-300/75 dark:border-purple-400/18 bg-purple-50/90 dark:bg-[#261F47] p-3.5 space-y-2.5 text-xs">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] font-bold text-purple-700 dark:text-purple-300">
            <span className="inline-flex items-center gap-1">
              <Tag className="w-3.5 h-3.5" />
              <span>{syntaxInsights.topic}</span>
            </span>
            <span className="text-purple-400 dark:text-purple-700">·</span>
            <span className="text-[#594E78] dark:text-purple-200/80">{syntaxInsights.patternLabel}</span>
          </div>

          <div className="flex items-start gap-2 text-[#362552] dark:text-purple-100/90 leading-relaxed">
            <Lightbulb className="w-3.5 h-3.5 text-violet-600 dark:text-purple-300 shrink-0 mt-0.5" />
            <div>
              <span className="font-bold text-purple-800 dark:text-purple-300 mr-1">構造・覚え方:</span>
              <span>{syntaxInsights.memoryTip}</span>
            </div>
          </div>

          <div className="flex items-start gap-2 text-[#594E78] dark:text-purple-200/85 leading-relaxed">
            <Target className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <div>
              <span className="font-bold text-amber-800 dark:text-amber-300 mr-1">入試・テスト攻略:</span>
              <span>{syntaxInsights.examTip}</span>
            </div>
          </div>

          {syntaxInsights.synonyms.length > 0 && (
            <div className="pt-2 border-t border-purple-200/55 dark:border-purple-400/15 space-y-1">
              <div className="flex items-center gap-1.5 font-bold text-emerald-700 dark:text-emerald-300 text-[11px]">
                <MessageSquareQuote className="w-3.5 h-3.5 shrink-0" />
                <span>似た構文・言い換え表現</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {syntaxInsights.synonyms.slice(0, 4).map((syn, idx) => (
                  <div
                    key={idx}
                    className="inline-flex flex-wrap items-center gap-1 px-2 py-1 rounded-lg bg-emerald-50/90 dark:bg-emerald-950/35 border border-emerald-200/80 dark:border-emerald-800/55 text-[11px]"
                  >
                    <span className="font-bold text-emerald-900 dark:text-emerald-200">{syn.phrase}</span>
                    <span className="text-[#4B5A53] dark:text-emerald-100/80">({syn.meaning})</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {syntaxInsights.antonyms.length > 0 && (
            <div className="pt-2 border-t border-purple-200/55 dark:border-purple-400/15 space-y-1">
              <div className="flex items-center gap-1.5 font-bold text-rose-700 dark:text-rose-300 text-[11px]">
                <ArrowLeftRight className="w-3.5 h-3.5 shrink-0" />
                <span>対義構文・対比表現</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {syntaxInsights.antonyms.slice(0, 4).map((ant, idx) => (
                  <div
                    key={idx}
                    className="inline-flex flex-wrap items-center gap-1 px-2 py-1 rounded-lg bg-rose-50/90 dark:bg-rose-950/35 border border-rose-200/80 dark:border-rose-800/55 text-[11px]"
                  >
                    <span className="font-bold text-rose-900 dark:text-rose-200">{ant.phrase}</span>
                    <span className="text-[#5C454D] dark:text-rose-100/80">({ant.meaning})</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {customNote && (
            <div className="pt-1.5 border-t border-purple-200/55 dark:border-purple-400/15 text-[#362552] dark:text-purple-100 font-medium">
              <span className="font-bold text-purple-700 dark:text-purple-300 mr-1">マイメモ:</span>
              <span>{customNote}</span>
            </div>
          )}
        </div>
      )}

      {/* Memory Tip, Topic, Grammar/Usage Notes & Lexical Breakdown (Words) */}
      {showInsights && !isIdiom && !isSyntax && insights && (
        <div className="rounded-2xl border border-purple-300/75 dark:border-purple-400/18 bg-purple-50/90 dark:bg-[#261F47] p-3.5 space-y-2.5 text-xs">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-bold text-purple-700 dark:text-purple-300">
            <span className="inline-flex items-center gap-1">
              <Tag className="w-3.5 h-3.5" />
              <span>トピック: {insights.topic}</span>
            </span>
            <span className="text-purple-400 dark:text-purple-700">·</span>
            <span className="text-[#594E78] dark:text-purple-200/75">{insights.levelLabel}</span>
          </div>

          <div className="flex items-start gap-2 text-[#362552] dark:text-purple-100/90 leading-relaxed">
            <Lightbulb className="w-3.5 h-3.5 text-violet-600 dark:text-purple-300 shrink-0 mt-0.5" />
            <div>
              <span className="font-bold text-purple-800 dark:text-purple-300 mr-1">覚え方:</span>
              <span>{insights.memoryTip}</span>
            </div>
          </div>

          <div className="flex items-start gap-2 text-[#594E78] dark:text-purple-200/80 leading-relaxed">
            <FileText className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400 shrink-0 mt-0.5" />
            <div>
              <span className="font-bold text-purple-900 dark:text-purple-200 mr-1">備考・語法:</span>
              <span>{insights.grammarNote}</span>
            </div>
          </div>

          <div className="flex items-start gap-2 text-[#594E78] dark:text-purple-200/85 leading-relaxed">
            <Target className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <div>
              <span className="font-bold text-amber-800 dark:text-amber-300 mr-1">テスト攻略:</span>
              <span>{insights.examTip}</span>
            </div>
          </div>

          {/* Affix / Morphology Breakdown */}
          {insights.affixes.length > 0 && (
            <div className="pt-2 border-t border-purple-200/55 dark:border-purple-400/15 space-y-1.5">
              <div className="flex items-center gap-1.5 font-bold text-purple-800 dark:text-purple-200 text-[11px]">
                <Puzzle className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400 shrink-0" />
                <span>接頭辞・語根・接尾辞（語構成）</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {insights.affixes.map((ax, idx) => (
                  <div
                    key={idx}
                    className="inline-flex flex-wrap items-center gap-1.5 px-2 py-1 rounded-lg bg-white/85 dark:bg-[#1F183B]/85 border border-purple-200/60 dark:border-purple-400/16 text-[11px]"
                  >
                    <span className="font-bold text-purple-700 dark:text-purple-300">{ax.kind}</span>
                    <span className="font-mono font-extrabold text-[#1E1638] dark:text-white">{ax.token}</span>
                    <span className="text-[#594E78] dark:text-purple-200/80">{ax.meaning}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Derivatives */}
          {insights.derivatives.length > 0 && (
            <div className="pt-2 border-t border-purple-200/55 dark:border-purple-400/15 space-y-1.5">
              <div className="flex items-center gap-1.5 font-bold text-purple-800 dark:text-purple-200 text-[11px]">
                <GitBranch className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400 shrink-0" />
                <span>派生語・関連語形</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {insights.derivatives.map((d, idx) => {
                  const speakable = d.word.replace(/（[^）]*）/g, '').trim();
                  return (
                    <div
                      key={idx}
                      className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-white/85 dark:bg-[#1F183B]/85 border border-purple-200/60 dark:border-purple-400/16"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-[10px] font-mono font-bold px-1 py-0.2 rounded bg-purple-100 dark:bg-purple-900/70 text-purple-800 dark:text-purple-200">
                            {d.pos}
                          </span>
                          <span className="font-bold text-xs text-[#1E1638] dark:text-white">
                            {d.word}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#594E78] dark:text-purple-200/75 leading-snug mt-0.5">
                          {d.meaning}
                        </p>
                      </div>
                      {/[a-zA-Z]{2,}/.test(speakable) && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            speakWord(speakable.split('/')[0].trim());
                          }}
                          className="shrink-0 p-1 rounded-md text-purple-600 dark:text-purple-300 hover:bg-purple-100 dark:hover:bg-purple-900/50 transition cursor-pointer"
                          title="発音する"
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Common Idioms / Collocations */}
          {insights.idioms.length > 0 && (
            <div className="pt-2 border-t border-purple-200/55 dark:border-purple-400/15 space-y-1.5">
              <div className="flex items-center gap-1.5 font-bold text-purple-800 dark:text-purple-200 text-[11px]">
                <MessageSquareQuote className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400 shrink-0" />
                <span>よく使われる熟語・慣用表現</span>
              </div>
              <div className="space-y-1">
                {insights.idioms.map((idItem, idx) => {
                  const speakable = idItem.phrase.replace(/[～〜+()（）]/g, ' ').replace(/\s+/g, ' ').trim();
                  return (
                    <div
                      key={idx}
                      className="flex items-start justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-white/80 dark:bg-[#1F183B]/80 border border-purple-200/55 dark:border-purple-400/15"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-xs text-purple-900 dark:text-purple-100">
                          {idItem.phrase}
                        </div>
                        <div className="text-[11px] text-[#594E78] dark:text-purple-200/80 leading-snug">
                          {idItem.meaning}
                        </div>
                      </div>
                      {/[a-zA-Z]{2,}/.test(speakable) && !speakable.includes('目的語') && !speakable.includes('名詞') && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            speakWord(speakable);
                          }}
                          className="shrink-0 p-1 rounded-md text-purple-600 dark:text-purple-300 hover:bg-purple-100 dark:hover:bg-purple-900/50 transition cursor-pointer"
                          title="表現を発音"
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Contrasts */}
          {insights.contrasts.length > 0 && (
            <div className="pt-2 border-t border-purple-200/55 dark:border-purple-400/15 space-y-1.5">
              <div className="flex items-center gap-1.5 font-bold text-purple-800 dark:text-purple-200 text-[11px]">
                <ArrowLeftRight className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400 shrink-0" />
                <span>対比表現・混同注意</span>
              </div>
              <div className="space-y-1">
                {insights.contrasts.map((ct, idx) => (
                  <div
                    key={idx}
                    className="px-2.5 py-1.5 rounded-lg bg-white/80 dark:bg-[#1F183B]/80 border border-purple-200/55 dark:border-purple-400/15"
                  >
                    <div className="font-bold text-xs text-[#1E1638] dark:text-white">
                      {ct.pair}
                    </div>
                    <div className="text-[11px] text-[#594E78] dark:text-purple-200/80 leading-snug mt-0.5">
                      {ct.note}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {customNote && (
            <div className="pt-1.5 border-t border-purple-200/55 dark:border-purple-400/15 text-[#362552] dark:text-purple-100 font-medium">
              <span className="font-bold text-purple-700 dark:text-purple-300 mr-1">マイメモ:</span>
              <span>{customNote}</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
});
