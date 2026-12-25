import React, { useState, useMemo, useCallback } from 'react';
import {
  ArrowLeft,
  Table2,
  Search,
  Volume2,
  Sun,
  Moon,
  Eye,
  EyeOff,
  X,
  ArrowUpRight,
  Info,
  RotateCcw,
  Menu,
} from 'lucide-react';
import { WordItem, ThemeMode, WordStatus, WordPriority } from '../types';
import {
  IRREGULAR_VERBS_LIST,
  IrregularVerbPattern,
  IngSpellingRule,
  IrregularVerbEntry,
} from '../data/referenceData';
import { speakWord, playRedSheetSlideSound } from '../utils/audio';
import { stripWordMarkup } from '../utils/wordFormat';
import {
  getMasteredWords,
  getVagueWords,
  getWordBookmarks,
  getWordMissCounts,
  getWordCorrectCounts,
  getWordPriorities,
  setWordStatus,
  setWordPriority,
  toggleWordBookmark,
} from '../utils/wordbook';
import { getUserWordNotes, saveUserWordNote } from '../utils/wordInsights';
import { WordDetailFullscreenModal } from './WordDetailFullscreenModal';

interface IrregularVerbsScreenProps {
  words: WordItem[];
  theme: ThemeMode;
  onToggleTheme: () => void;
  onBackToHome: () => void;
  onMasteryChanged: () => void;
  onOpenMenu?: () => void;
}

type ConcealColumn = 'past' | 'pp' | 'ing' | 'meaning';

const PATTERN_LABELS: Record<'all' | IrregularVerbPattern, string> = {
  all: 'すべて',
  AAA: 'AAA型（無変化）',
  ABA: 'ABA型（戻る）',
  ABB: 'ABB型（過去と分詞同じ）',
  ABC: 'ABC型（すべて変化）',
};

const ING_RULE_LABELS: Record<'all' | IngSpellingRule, string> = {
  all: 'すべてのing変化',
  normal: 'そのままing',
  drop_e: 'eを消してing',
  double_consonant: '子音を重ねてing',
  ie_to_y: 'ieをyに変えてing',
};

function cleanLookupKey(raw: string): string {
  return stripWordMarkup(raw).toLowerCase().replace(/[^a-z ]/g, '').trim();
}

export const IrregularVerbsScreen: React.FC<IrregularVerbsScreenProps> = ({
  words,
  theme,
  onToggleTheme,
  onBackToHome,
  onMasteryChanged,
  onOpenMenu,
}) => {
  const [patternFilter, setPatternFilter] = useState<'all' | IrregularVerbPattern>('all');
  const [ingRuleFilter, setIngRuleFilter] = useState<'all' | IngSpellingRule>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [concealedCols, setConcealedCols] = useState<Set<ConcealColumn>>(() => new Set());
  const [revealedCells, setRevealedCells] = useState<Set<string>>(() => new Set());
  const [selectedWordId, setSelectedWordId] = useState<number | null>(null);
  const [localVersion, setLocalVersion] = useState(0);

  const wordByKey = useMemo(() => {
    const map = new Map<string, WordItem>();
    for (const w of words) {
      const k = cleanLookupKey(w.word);
      if (k && !map.has(k)) {
        map.set(k, w);
      }
    }
    return map;
  }, [words]);

  const wordById = useMemo(() => {
    const map = new Map<number, WordItem>();
    for (const w of words) {
      map.set(w.id, w);
    }
    return map;
  }, [words]);

  const patternCounts = useMemo(() => {
    return {
      all: IRREGULAR_VERBS_LIST.length,
      AAA: IRREGULAR_VERBS_LIST.filter(v => v.pattern === 'AAA').length,
      ABA: IRREGULAR_VERBS_LIST.filter(v => v.pattern === 'ABA').length,
      ABB: IRREGULAR_VERBS_LIST.filter(v => v.pattern === 'ABB').length,
      ABC: IRREGULAR_VERBS_LIST.filter(v => v.pattern === 'ABC').length,
    };
  }, []);

  const filteredVerbs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return IRREGULAR_VERBS_LIST.filter(v => {
      if (patternFilter !== 'all' && v.pattern !== patternFilter) return false;
      if (ingRuleFilter !== 'all' && v.ingRule !== ingRuleFilter) return false;
      if (!q) return true;
      return (
        v.base.toLowerCase().includes(q) ||
        v.past.toLowerCase().includes(q) ||
        v.pp.toLowerCase().includes(q) ||
        v.ing.toLowerCase().includes(q) ||
        v.third.toLowerCase().includes(q) ||
        v.meaning.toLowerCase().includes(q) ||
        (v.note && v.note.toLowerCase().includes(q))
      );
    });
  }, [patternFilter, ingRuleFilter, searchQuery]);

  const toggleConcealCol = useCallback((col: ConcealColumn) => {
    setConcealedCols(prev => {
      const next = new Set(prev);
      const willConceal = !next.has(col);
      if (willConceal) next.add(col);
      else next.delete(col);
      playRedSheetSlideSound(!willConceal);
      return next;
    });
    setRevealedCells(new Set());
  }, []);

  const toggleCellReveal = useCallback((cellKey: string) => {
    setRevealedCells(prev => {
      const next = new Set(prev);
      const willReveal = !next.has(cellKey);
      if (willReveal) next.add(cellKey);
      else next.delete(cellKey);
      playRedSheetSlideSound(willReveal);
      return next;
    });
  }, []);

  const clearAllConceal = useCallback(() => {
    playRedSheetSlideSound(true);
    setConcealedCols(new Set());
    setRevealedCells(new Set());
  }, []);

  const speakVerbSequence = useCallback((v: IrregularVerbEntry) => {
    const pastClean = v.past.split('/')[0].trim();
    const ppClean = v.pp.split('/')[0].trim();
    speakWord(`${v.base}. ${pastClean}. ${ppClean}. ${v.ing}`);
  }, []);

  const refreshWordbookState = useCallback(() => {
    setLocalVersion(v => v + 1);
    onMasteryChanged();
  }, [onMasteryChanged]);

  const masteredSet = useMemo(() => getMasteredWords(), [localVersion]);
  const vagueSet = useMemo(() => getVagueWords(), [localVersion]);
  const bookmarkSet = useMemo(() => getWordBookmarks(), [localVersion]);
  const missCounts = useMemo(() => getWordMissCounts(), [localVersion]);
  const correctCounts = useMemo(() => getWordCorrectCounts(), [localVersion]);
  const priorities = useMemo(() => getWordPriorities(), [localVersion]);
  const userNotes = useMemo(() => getUserWordNotes(), [localVersion]);

  const selectedWord = selectedWordId !== null ? wordById.get(selectedWordId) || null : null;
  const selectedStatus: WordStatus = selectedWord
    ? masteredSet.has(selectedWord.id)
      ? 'mastered'
      : vagueSet.has(selectedWord.id)
      ? 'vague'
      : 'unmemorized'
    : 'unmemorized';

  const getPatternBadgeClass = (pattern: IrregularVerbPattern) => {
    switch (pattern) {
      case 'AAA':
        return 'bg-emerald-100 dark:bg-emerald-900/45 text-emerald-800 dark:text-emerald-200 border-emerald-200 dark:border-emerald-700/70';
      case 'ABA':
        return 'bg-sky-100 dark:bg-sky-900/45 text-sky-800 dark:text-sky-200 border-sky-200 dark:border-sky-700/70';
      case 'ABB':
        return 'bg-purple-100 dark:bg-purple-900/55 text-purple-800 dark:text-purple-200 border-purple-200 dark:border-purple-700/70';
      case 'ABC':
        return 'bg-amber-100 dark:bg-amber-900/45 text-amber-800 dark:text-amber-200 border-amber-200 dark:border-amber-700/70';
    }
  };

  const renderConcealableCell = (
    verbBase: string,
    col: ConcealColumn,
    value: string,
    speakableValue?: string
  ) => {
    const cellKey = `${verbBase}:${col}`;
    const isHidden = concealedCols.has(col) && !revealedCells.has(cellKey);

    if (isHidden) {
      return (
        <button
          type="button"
          onClick={() => toggleCellReveal(cellKey)}
          className="w-full py-1.5 px-2.5 rounded-lg bg-rose-500/15 dark:bg-rose-500/20 border border-rose-400/50 text-[11px] font-bold text-rose-700 dark:text-rose-200 flex items-center justify-center gap-1 cursor-pointer hover:bg-rose-500/25 transition"
          title="タップして表示"
        >
          <Eye className="w-3 h-3 shrink-0" />
          <span>表示</span>
        </button>
      );
    }

    return (
      <div className="flex items-center justify-between gap-1.5">
        <span className={col === 'meaning' ? 'text-xs font-medium' : 'font-mono text-sm font-bold'}>
          {value}
        </span>
        {speakableValue && (
          <button
            type="button"
            onClick={() => speakWord(speakableValue.split('/')[0].trim())}
            className="p-1 rounded-md text-purple-500 dark:text-purple-300 hover:bg-purple-100 dark:hover:bg-purple-900/45 cursor-pointer shrink-0"
            title={`${speakableValue} を発音`}
          >
            <Volume2 className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    );
  };

  return (
    <div className="min-h-screen warm-canvas-bg rpg-grid-backdrop text-[#1E1638] dark:text-[#F5F3FF] flex flex-col">
      {/* Sticky Header */}
      <header className="sticky top-0 z-30 border-b border-purple-200/55 dark:border-purple-400/15 bg-white/85 dark:bg-[#191330]/88 backdrop-blur-xl">
        <div className="max-w-7xl mx-auto px-3.5 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            {onOpenMenu && (
              <button
                type="button"
                onClick={onOpenMenu}
                className="lg:hidden w-9 h-9 rounded-xl bg-white/85 dark:bg-[#231B42]/85 border border-purple-200/70 dark:border-purple-400/20 flex items-center justify-center text-[#3A2D5C] dark:text-purple-100 hover:border-purple-400/60 transition cursor-pointer shrink-0"
                aria-label="メニューを開く"
                title="メニューを開く"
              >
                <Menu className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onBackToHome}
              className="px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-xl border border-purple-200/65 dark:border-purple-400/18 bg-white dark:bg-[#1E1533] hover:bg-purple-50 dark:hover:bg-purple-900/40 text-xs font-bold text-[#3D2B5A] dark:text-purple-100 flex items-center gap-1.5 transition cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-4 h-4 text-purple-600 dark:text-purple-400" />
              <span>戻る</span>
            </button>
            <div className="min-w-0">
              <h1 className="text-sm sm:text-lg font-extrabold tracking-tight truncate">
                不規則活用動詞 一覧表
              </h1>
              <p className="hidden sm:block text-[10px] font-mono font-bold uppercase tracking-[0.18em] text-purple-700 dark:text-purple-300">
                IRREGULAR VERBS CONJUGATION TABLE
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onToggleTheme}
              className="p-2 rounded-xl border border-purple-200/65 dark:border-purple-400/18 bg-white dark:bg-[#1E1533] text-purple-700 dark:text-purple-300 hover:border-purple-400 transition cursor-pointer shrink-0"
              aria-label="テーマ切替"
            >
              {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl mx-auto w-full px-3.5 sm:px-6 py-4 sm:py-7 pb-24 md:pb-10 space-y-5">
        {/* Intro, Search, Filters & Red-Sheet Conceal Controls */}
        <section className="rounded-2xl sm:rounded-3xl border border-purple-200/65 dark:border-purple-400/18 bg-white/90 dark:bg-[#1F183B]/90 backdrop-blur-md p-4 sm:p-5 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-purple-600 text-white flex items-center justify-center shrink-0">
                <Table2 className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-sm sm:text-base font-extrabold text-[#1E1638] dark:text-white">
                  原形・過去形・過去分詞形・ing形・三単現の完全活用表
                </h2>
                <p className="text-xs text-[#594E78] dark:text-purple-200/80 mt-0.5 leading-relaxed">
                  変化パターン（AAA / ABA / ABB / ABC）や -ing 形の綴りルールごとに整理しました。列ごとの赤シート隠し機能で暗記チェックができます。
                </p>
              </div>
            </div>

            <div className="text-xs font-mono font-bold text-purple-700 dark:text-purple-300 shrink-0 tabular-nums">
              {filteredVerbs.length} / {IRREGULAR_VERBS_LIST.length} 動詞
            </div>
          </div>

          {/* Search & -ing Rule Filter */}
          <div className="flex flex-col md:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-purple-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="動詞・活用形・意味で検索（例: write, written, lying, 泳ぐ）..."
                className="w-full pl-10 pr-9 py-2.5 rounded-xl bg-purple-50/75 dark:bg-[#241A3B] border border-purple-200/65 dark:border-purple-400/18 focus:border-purple-500 text-xs sm:text-sm text-[#1E1638] dark:text-white placeholder-[#7D6B99] dark:placeholder-purple-200/45 outline-none transition"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-lg text-purple-400 hover:text-purple-600 dark:hover:text-purple-200 cursor-pointer"
                  aria-label="検索をクリア"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <select
              value={ingRuleFilter}
              onChange={e => setIngRuleFilter(e.target.value as 'all' | IngSpellingRule)}
              className="px-3.5 py-2.5 rounded-xl bg-purple-50/75 dark:bg-[#241A3B] border border-purple-200/65 dark:border-purple-400/18 text-xs sm:text-sm font-bold text-[#1E1638] dark:text-white outline-none cursor-pointer"
              aria-label="ing形の綴りルールで絞り込み"
            >
              {(['all', 'normal', 'drop_e', 'double_consonant', 'ie_to_y'] as const).map(rule => (
                <option key={rule} value={rule}>
                  {ING_RULE_LABELS[rule]}
                </option>
              ))}
            </select>
          </div>

          {/* Pattern Filter Tabs */}
          <div className="flex flex-wrap items-center gap-1.5">
            {(['all', 'AAA', 'ABA', 'ABB', 'ABC'] as const).map(pat => {
              const active = patternFilter === pat;
              return (
                <button
                  key={pat}
                  type="button"
                  onClick={() => setPatternFilter(pat)}
                  className={`px-3 py-1.5 rounded-xl border text-xs font-bold transition cursor-pointer tabular-nums ${
                    active
                      ? 'bg-purple-600 border-purple-500 text-white shadow-xs'
                      : 'bg-purple-50/70 dark:bg-[#261F47] border-purple-200/60 dark:border-purple-400/16 text-[#4B386B] dark:text-purple-200 hover:border-purple-400'
                  }`}
                >
                  {PATTERN_LABELS[pat]} ({patternCounts[pat]})
                </button>
              );
            })}
          </div>

          {/* Column Concealment Drill Bar */}
          <div className="pt-3 border-t border-purple-100 dark:border-purple-400/15 flex flex-wrap items-center gap-2">
            <span className="text-xs font-extrabold text-[#4B386B] dark:text-purple-200 flex items-center gap-1.5 mr-1">
              <EyeOff className="w-3.5 h-3.5 text-rose-500" />
              <span>赤シート暗記:</span>
            </span>
            {(
              [
                { col: 'past', label: '過去形を隠す' },
                { col: 'pp', label: '過去分詞を隠す' },
                { col: 'ing', label: 'ing形を隠す' },
                { col: 'meaning', label: '意味を隠す' },
              ] as const
            ).map(btn => {
              const active = concealedCols.has(btn.col);
              return (
                <button
                  key={btn.col}
                  type="button"
                  onClick={() => toggleConcealCol(btn.col)}
                  className={`px-2.5 py-1.5 rounded-xl border text-xs font-bold transition cursor-pointer flex items-center gap-1 ${
                    active
                      ? 'bg-rose-600 border-rose-500 text-white shadow-xs'
                      : 'bg-white dark:bg-[#261F47] border-purple-200/65 dark:border-purple-400/18 text-[#3D2B5A] dark:text-purple-200 hover:border-rose-400'
                  }`}
                >
                  {active ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                  <span>{btn.label}</span>
                </button>
              );
            })}

            {(concealedCols.size > 0 || revealedCells.size > 0) && (
              <button
                type="button"
                onClick={clearAllConceal}
                className="px-2.5 py-1.5 rounded-xl border border-purple-200/65 dark:border-purple-400/18 bg-purple-50 dark:bg-[#261B3E] text-xs font-bold text-purple-700 dark:text-purple-200 flex items-center gap-1 cursor-pointer ml-auto"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>すべて表示</span>
              </button>
            )}
          </div>
        </section>

        {/* Empty State */}
        {filteredVerbs.length === 0 ? (
          <div className="rounded-2xl border border-purple-200/65 dark:border-purple-400/18 bg-white/88 dark:bg-[#1F183B]/88 backdrop-blur-md p-10 text-center space-y-2">
            <Search className="w-8 h-8 text-purple-400 mx-auto" />
            <div className="text-sm font-bold text-[#1E1638] dark:text-white">
              条件に一致する不規則動詞が見つかりませんでした
            </div>
            <p className="text-xs text-[#645785] dark:text-purple-300/75">
              検索キーワードやパターンフィルタを変更してお試しください。
            </p>
          </div>
        ) : (
          <>
            {/* Desktop Table View (md and above) */}
            <div className="hidden md:block rounded-2xl sm:rounded-3xl border border-purple-200/65 dark:border-purple-400/18 bg-white/90 dark:bg-[#1F183B]/90 backdrop-blur-md shadow-sm overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-purple-200/65 dark:border-purple-400/20 bg-purple-50/90 dark:bg-[#261F47] text-[11px] font-mono font-extrabold uppercase tracking-wider text-[#4B386B] dark:text-purple-200">
                      <th className="py-3 px-4 w-20">型</th>
                      <th className="py-3 px-4">原形 (Base)</th>
                      <th className="py-3 px-4">過去形 (Past)</th>
                      <th className="py-3 px-4">過去分詞形 (P.P.)</th>
                      <th className="py-3 px-4">-ing 形</th>
                      <th className="py-3 px-4">三単現</th>
                      <th className="py-3 px-4">意味・ポイント</th>
                      <th className="py-3 px-3 text-center w-20">連続発音</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-purple-100 dark:divide-purple-900/50">
                    {filteredVerbs.map(v => {
                      const linkedWord = wordByKey.get(v.base.toLowerCase());
                      return (
                        <tr
                          key={v.base}
                          className="hover:bg-purple-50/50 dark:hover:bg-[#241A3B]/60 transition"
                        >
                          <td className="py-3 px-4 align-top">
                            <span
                              className={`inline-block text-[11px] font-mono font-extrabold px-2 py-0.5 rounded-md border ${getPatternBadgeClass(
                                v.pattern
                              )}`}
                            >
                              {v.pattern}
                            </span>
                          </td>

                          <td className="py-3 px-4 align-top">
                            <div className="flex items-center justify-between gap-1.5">
                              <div className="min-w-0">
                                {linkedWord ? (
                                  <button
                                    type="button"
                                    onClick={() => setSelectedWordId(linkedWord.id)}
                                    className="font-mono text-sm font-black text-purple-800 dark:text-purple-200 hover:underline inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <span>{v.base}</span>
                                    <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
                                  </button>
                                ) : (
                                  <span className="font-mono text-sm font-black text-[#1E1638] dark:text-white">
                                    {v.base}
                                  </span>
                                )}
                                {linkedWord && (
                                  <div className="text-[10px] font-mono text-purple-500 dark:text-purple-400 tabular-nums">
                                    No.{linkedWord.id}
                                  </div>
                                )}
                              </div>
                              <button
                                type="button"
                                onClick={() => speakWord(v.base)}
                                className="p-1 rounded-md text-purple-500 dark:text-purple-300 hover:bg-purple-100 dark:hover:bg-purple-900/45 cursor-pointer shrink-0"
                                title={`${v.base} を発音`}
                              >
                                <Volume2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>

                          <td className="py-3 px-4 align-top">
                            {renderConcealableCell(v.base, 'past', v.past, v.past)}
                          </td>

                          <td className="py-3 px-4 align-top">
                            {renderConcealableCell(v.base, 'pp', v.pp, v.pp)}
                          </td>

                          <td className="py-3 px-4 align-top">
                            <div className="space-y-1">
                              {renderConcealableCell(v.base, 'ing', v.ing, v.ing)}
                              {v.ingRule !== 'normal' && (
                                <span className="inline-block text-[10px] font-bold px-1.5 py-0.5 rounded bg-purple-100/80 dark:bg-purple-900/50 text-purple-700 dark:text-purple-300">
                                  {ING_RULE_LABELS[v.ingRule]}
                                </span>
                              )}
                            </div>
                          </td>

                          <td className="py-3 px-4 align-top font-mono text-xs font-semibold text-[#594E78] dark:text-purple-200/85">
                            {v.third}
                          </td>

                          <td className="py-3 px-4 align-top max-w-xs">
                            <div className="space-y-1">
                              {renderConcealableCell(v.base, 'meaning', v.meaning)}
                              {v.note && (
                                <div className="flex items-start gap-1 text-[11px] text-[#7C602B] dark:text-[#E4C988] leading-snug">
                                  <Info className="w-3 h-3 shrink-0 mt-0.5" />
                                  <span>{v.note}</span>
                                </div>
                              )}
                            </div>
                          </td>

                          <td className="py-3 px-3 align-top text-center">
                            <button
                              type="button"
                              onClick={() => speakVerbSequence(v)}
                              className="p-2 rounded-xl border border-purple-200/65 dark:border-purple-400/18 bg-purple-50/70 dark:bg-[#261F47] text-purple-700 dark:text-purple-200 hover:bg-purple-100 dark:hover:bg-purple-900/50 transition cursor-pointer inline-flex items-center justify-center"
                              title="原形・過去・過去分詞・ing形を続けて発音"
                            >
                              <Volume2 className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Mobile Card View (< md) */}
            <div className="md:hidden space-y-3">
              {filteredVerbs.map(v => {
                const linkedWord = wordByKey.get(v.base.toLowerCase());
                return (
                  <article
                    key={v.base}
                    className="rounded-2xl border border-purple-200/65 dark:border-purple-400/18 bg-white/90 dark:bg-[#1F183B]/90 backdrop-blur-md p-4 shadow-xs space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`text-[11px] font-mono font-extrabold px-2 py-0.5 rounded-md border shrink-0 ${getPatternBadgeClass(
                            v.pattern
                          )}`}
                        >
                          {v.pattern}
                        </span>
                        {linkedWord ? (
                          <button
                            type="button"
                            onClick={() => setSelectedWordId(linkedWord.id)}
                            className="font-mono text-lg font-black text-purple-800 dark:text-purple-200 hover:underline inline-flex items-center gap-1 cursor-pointer truncate"
                          >
                            <span>{v.base}</span>
                            <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
                          </button>
                        ) : (
                          <span className="font-mono text-lg font-black text-[#1E1638] dark:text-white truncate">
                            {v.base}
                          </span>
                        )}
                        <span className="text-[11px] font-mono text-[#645785] dark:text-purple-300/80 shrink-0">
                          ({v.third})
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => speakVerbSequence(v)}
                        className="px-2.5 py-1.5 rounded-xl border border-purple-200/65 dark:border-purple-400/18 bg-purple-50 dark:bg-[#261F47] text-purple-700 dark:text-purple-200 text-xs font-bold flex items-center gap-1 shrink-0 cursor-pointer"
                        title="連続発音"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                        <span>連続</span>
                      </button>
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                      <div className="rounded-xl bg-purple-50/70 dark:bg-[#261F47] border border-purple-200/55 dark:border-purple-400/15 p-2 space-y-1">
                        <div className="text-[10px] font-bold text-[#645785] dark:text-purple-300/75">
                          過去形
                        </div>
                        {renderConcealableCell(v.base, 'past', v.past, v.past)}
                      </div>
                      <div className="rounded-xl bg-purple-50/70 dark:bg-[#261F47] border border-purple-200/55 dark:border-purple-400/15 p-2 space-y-1">
                        <div className="text-[10px] font-bold text-[#645785] dark:text-purple-300/75">
                          過去分詞
                        </div>
                        {renderConcealableCell(v.base, 'pp', v.pp, v.pp)}
                      </div>
                      <div className="rounded-xl bg-purple-50/70 dark:bg-[#261F47] border border-purple-200/55 dark:border-purple-400/15 p-2 space-y-1">
                        <div className="text-[10px] font-bold text-[#645785] dark:text-purple-300/75">
                          -ing形
                        </div>
                        {renderConcealableCell(v.base, 'ing', v.ing, v.ing)}
                      </div>
                    </div>

                    <div className="space-y-1 pt-1 border-t border-purple-100 dark:border-purple-400/15">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex-1">
                          {renderConcealableCell(v.base, 'meaning', v.meaning)}
                        </div>
                        {v.ingRule !== 'normal' && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-purple-100 dark:bg-purple-900/50 text-purple-700 dark:text-purple-300 shrink-0">
                            {ING_RULE_LABELS[v.ingRule]}
                          </span>
                        )}
                      </div>
                      {v.note && (
                        <div className="flex items-start gap-1 text-[11px] text-[#7C602B] dark:text-[#E4C988] leading-snug">
                          <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                          <span>{v.note}</span>
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          </>
        )}
      </main>

      {/* Word Detail Fullscreen Modal */}
      <WordDetailFullscreenModal
        word={selectedWord}
        wordsList={words}
        wordStatus={selectedStatus}
        priority={selectedWord ? priorities[selectedWord.id] || 'none' : 'none'}
        missCount={selectedWord ? Number(missCounts[selectedWord.id] || 0) : 0}
        correctCount={selectedWord ? Number(correctCounts[selectedWord.id] || 0) : 0}
        isBookmarked={selectedWord ? bookmarkSet.has(selectedWord.id) : false}
        customNote={selectedWord ? userNotes[selectedWord.id] || '' : ''}
        onClose={() => setSelectedWordId(null)}
        onSelectWordId={id => setSelectedWordId(id)}
        onSelectStatus={(id, status) => {
          setWordStatus(id, status, { incrementMissIfUnmemorized: status === 'unmemorized' });
          refreshWordbookState();
        }}
        onChangePriority={(id: number, priority: WordPriority) => {
          setWordPriority(id, priority);
          refreshWordbookState();
        }}
        onToggleBookmark={id => {
          toggleWordBookmark(id);
          refreshWordbookState();
        }}
        onSaveNote={(id, note) => {
          saveUserWordNote(id, note);
          setLocalVersion(v => v + 1);
        }}
      />
    </div>
  );
};
