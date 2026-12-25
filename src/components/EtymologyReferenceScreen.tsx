import React, { useState, useMemo, useCallback } from 'react';
import {
  ArrowLeft,
  Search,
  Volume2,
  Sun,
  Moon,
  Puzzle,
  Sparkles,
  BookOpen,
  ChevronDown,
  ChevronUp,
  Plus,
  X,
  ArrowUpRight,
  Layers,
  Menu,
} from 'lucide-react';
import { WordItem, ThemeMode, WordStatus, WordPriority } from '../types';
import {
  AFFIX_REFERENCE_LIST,
  AffixCategory,
  AffixReferenceEntry,
} from '../data/referenceData';
import { speakWord } from '../utils/audio';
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

interface EtymologyReferenceScreenProps {
  words: WordItem[];
  theme: ThemeMode;
  onToggleTheme: () => void;
  onBackToHome: () => void;
  onMasteryChanged: () => void;
  onOpenMenu?: () => void;
}

const CATEGORY_LABELS: Record<'all' | AffixCategory, string> = {
  all: 'すべて',
  prefix: '接頭辞（前）',
  root: '語根（核）',
  suffix: '接尾辞（後）',
};

function cleanLookupKey(raw: string): string {
  return stripWordMarkup(raw).toLowerCase().replace(/[^a-z-]/g, '').trim();
}

function getAffixMatchingWords(entry: AffixReferenceEntry, words: WordItem[]): WordItem[] {
  const results: WordItem[] = [];
  const seen = new Set<number>();

  for (const w of words) {
    const plain = cleanLookupKey(w.word);
    if (!plain || plain.includes(' ')) continue;

    let matched = false;
    if (entry.matchPrefixes && entry.matchPrefixes.length > 0) {
      for (const p of entry.matchPrefixes) {
        if (plain.startsWith(p) && plain.length >= p.length + 3) {
          matched = true;
          break;
        }
      }
    }
    if (!matched && entry.matchSubstrings && entry.matchSubstrings.length > 0) {
      for (const sub of entry.matchSubstrings) {
        if (plain.includes(sub) && plain.length >= sub.length + 1) {
          matched = true;
          break;
        }
      }
    }
    if (!matched && entry.matchSuffixes && entry.matchSuffixes.length > 0) {
      for (const suf of entry.matchSuffixes) {
        if (plain.endsWith(suf) && plain.length >= suf.length + 3) {
          matched = true;
          break;
        }
      }
    }

    if (matched && !seen.has(w.id)) {
      seen.add(w.id);
      results.push(w);
    }
  }

  return results;
}

export const EtymologyReferenceScreen: React.FC<EtymologyReferenceScreenProps> = ({
  words,
  theme,
  onToggleTheme,
  onBackToHome,
  onMasteryChanged,
  onOpenMenu,
}) => {
  const [categoryFilter, setCategoryFilter] = useState<'all' | AffixCategory>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set(['pre-re', 'root-spect']));
  const [showAllMatchesIds, setShowAllMatchesIds] = useState<Set<string>>(() => new Set());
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

  const matchedMap = useMemo(() => {
    const map = new Map<string, WordItem[]>();
    for (const entry of AFFIX_REFERENCE_LIST) {
      map.set(entry.id, getAffixMatchingWords(entry, words));
    }
    return map;
  }, [words]);

  const categoryCounts = useMemo(() => {
    return {
      all: AFFIX_REFERENCE_LIST.length,
      prefix: AFFIX_REFERENCE_LIST.filter(e => e.category === 'prefix').length,
      root: AFFIX_REFERENCE_LIST.filter(e => e.category === 'root').length,
      suffix: AFFIX_REFERENCE_LIST.filter(e => e.category === 'suffix').length,
    };
  }, []);

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return AFFIX_REFERENCE_LIST.filter(entry => {
      if (categoryFilter !== 'all' && entry.category !== categoryFilter) return false;
      if (!q) return true;
      if (entry.displayToken.toLowerCase().includes(q)) return true;
      if (entry.variants.some(v => v.toLowerCase().includes(q))) return true;
      if (entry.coreMeaning.toLowerCase().includes(q)) return true;
      if (entry.imageHint.toLowerCase().includes(q)) return true;
      if (
        entry.curatedExamples.some(
          ex => ex.word.toLowerCase().includes(q) || ex.meaning.toLowerCase().includes(q)
        )
      ) {
        return true;
      }
      const matched = matchedMap.get(entry.id) || [];
      return matched.some(
        w =>
          stripWordMarkup(w.word).toLowerCase().includes(q) ||
          stripWordMarkup(w.meaning).toLowerCase().includes(q)
      );
    });
  }, [categoryFilter, searchQuery, matchedMap]);

  const toggleExpand = useCallback((id: string) => {
    setExpandedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const toggleShowAllMatches = useCallback((id: string) => {
    setShowAllMatchesIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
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

  const getCategoryBadgeStyle = (category: AffixCategory) => {
    if (category === 'prefix') {
      return 'bg-purple-100 dark:bg-purple-900/55 text-purple-800 dark:text-purple-200 border-purple-200 dark:border-purple-700/70';
    }
    if (category === 'root') {
      return 'bg-amber-100 dark:bg-amber-900/45 text-amber-800 dark:text-amber-200 border-amber-200 dark:border-amber-700/70';
    }
    return 'bg-emerald-100 dark:bg-emerald-900/45 text-emerald-800 dark:text-emerald-200 border-emerald-200 dark:border-emerald-700/70';
  };

  return (
    <div className="min-h-screen warm-canvas-bg rpg-grid-backdrop text-[#1E1638] dark:text-[#F5F3FF] flex flex-col">
      {/* Sticky Header */}
      <header className="sticky top-0 z-30 border-b border-purple-200/55 dark:border-purple-400/15 bg-white/85 dark:bg-[#191330]/88 backdrop-blur-xl">
        <div className="max-w-6xl mx-auto px-3.5 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-2.5">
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
                語源・接頭辞・接尾辞一覧
              </h1>
              <p className="hidden sm:block text-[10px] font-mono font-bold uppercase tracking-[0.18em] text-purple-700 dark:text-purple-300">
                ETYMOLOGY & AFFIX CODEX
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

      <main className="flex-1 max-w-6xl mx-auto w-full px-3.5 sm:px-6 py-4 sm:py-7 pb-24 md:pb-10 space-y-5">
        {/* Intro & Search / Filter Toolbar */}
        <section className="rounded-2xl sm:rounded-3xl border border-purple-200/65 dark:border-purple-400/18 bg-white/90 dark:bg-[#1F183B]/90 backdrop-blur-md p-4 sm:p-5 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-purple-600 text-white flex items-center justify-center shrink-0">
                <Puzzle className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-sm sm:text-base font-extrabold text-[#1E1638] dark:text-white">
                  パーツから意味を組み立てる語彙マップ
                </h2>
                <p className="text-xs text-[#594E78] dark:text-purple-200/80 mt-0.5 leading-relaxed">
                  接頭辞（方向・否定）・語根（核のイメージ）・接尾辞（品詞）を関連単語とまとめて確認できます。収録単語をタップすると詳細カードが開きます。
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 text-xs font-mono font-bold text-purple-700 dark:text-purple-300 shrink-0 tabular-nums">
              <Layers className="w-4 h-4" />
              <span>{filteredEntries.length} / {AFFIX_REFERENCE_LIST.length} 項目</span>
            </div>
          </div>

          <div className="flex flex-col md:flex-row gap-3">
            {/* Search Input */}
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-purple-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="接辞（例: re-, spect, -able）・意味・関連単語で検索..."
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

            {/* Category Tabs */}
            <div className="grid grid-cols-2 sm:flex items-center gap-1.5 bg-purple-50/80 dark:bg-[#261F47] p-1 rounded-xl border border-purple-200/60 dark:border-purple-400/16">
              {(['all', 'prefix', 'root', 'suffix'] as const).map(cat => {
                const active = categoryFilter === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategoryFilter(cat)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer whitespace-nowrap tabular-nums ${
                      active
                        ? 'bg-purple-600 text-white shadow-xs'
                        : 'text-[#4B386B] dark:text-purple-200 hover:bg-white/70 dark:hover:bg-[#1F183B]'
                    }`}
                  >
                    {CATEGORY_LABELS[cat]} ({categoryCounts[cat]})
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Entries List */}
        {filteredEntries.length === 0 ? (
          <div className="rounded-2xl border border-purple-200/65 dark:border-purple-400/18 bg-white/88 dark:bg-[#1F183B]/88 backdrop-blur-md p-10 text-center space-y-2">
            <Search className="w-8 h-8 text-purple-400 mx-auto" />
            <div className="text-sm font-bold text-[#1E1638] dark:text-white">
              条件に一致する語源・接辞が見つかりませんでした
            </div>
            <p className="text-xs text-[#645785] dark:text-purple-300/75">
              検索キーワードやカテゴリフィルタを変更してお試しください。
            </p>
          </div>
        ) : (
          <div key={`ety-${categoryFilter}`} className="space-y-3.5 animate-view-slide-in">
            {filteredEntries.map(entry => {
              const matchedWords = matchedMap.get(entry.id) || [];
              const isExpanded = expandedIds.has(entry.id) || Boolean(searchQuery.trim());
              const showAll = showAllMatchesIds.has(entry.id);
              const visibleMatches = showAll ? matchedWords : matchedWords.slice(0, 12);

              return (
                <article
                  key={entry.id}
                  className="rounded-2xl border border-purple-200/65 dark:border-purple-400/18 bg-white/90 dark:bg-[#1F183B]/90 backdrop-blur-md shadow-sm overflow-hidden transition"
                >
                  {/* Entry Header */}
                  <div className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-1.5 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`text-[11px] font-bold px-2 py-0.5 rounded-md border ${getCategoryBadgeStyle(
                            entry.category
                          )}`}
                        >
                          {entry.category === 'prefix'
                            ? '接頭辞'
                            : entry.category === 'root'
                            ? '語根'
                            : '接尾辞'}
                        </span>
                        <h3 className="font-mono text-lg sm:text-xl font-black text-[#1E1638] dark:text-white tracking-tight">
                          {entry.displayToken}
                        </h3>
                        {entry.posEffect && (
                          <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-purple-50 dark:bg-[#261B3E] text-purple-700 dark:text-purple-300 border border-purple-200/70 dark:border-purple-400/18">
                            {entry.posEffect}
                          </span>
                        )}
                      </div>

                      <div className="text-sm sm:text-base font-extrabold text-purple-800 dark:text-purple-200">
                        {entry.coreMeaning}
                      </div>

                      <p className="text-xs sm:text-sm text-[#594E78] dark:text-purple-200/80 leading-relaxed">
                        {entry.imageHint}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 self-start sm:self-center">
                      <span className="text-xs font-mono font-bold text-[#645785] dark:text-purple-300/80 tabular-nums px-2.5 py-1 rounded-lg bg-purple-50 dark:bg-[#241A3B] border border-purple-200/55 dark:border-purple-400/15">
                        関連語 {matchedWords.length}件
                      </span>
                      <button
                        type="button"
                        onClick={() => toggleExpand(entry.id)}
                        className="px-3 py-1.5 rounded-xl border border-purple-200/65 dark:border-purple-400/18 bg-white dark:bg-[#261F47] hover:border-purple-400 text-xs font-bold text-purple-700 dark:text-purple-200 flex items-center gap-1 transition cursor-pointer"
                      >
                        <span>{isExpanded ? '閉じる' : '関連語を見る'}</span>
                        {isExpanded ? (
                          <ChevronUp className="w-4 h-4" />
                        ) : (
                          <ChevronDown className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Curated Breakdown Strip (Always Visible) */}
                  <div className="px-4 sm:px-5 pb-4 pt-0">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                      {entry.curatedExamples.map(ex => {
                        const linkedWord = wordByKey.get(ex.word.toLowerCase());
                        return (
                          <div
                            key={ex.word}
                            className="rounded-xl border border-purple-200/75 dark:border-purple-400/15 bg-purple-50/55 dark:bg-[#261F47]/85 p-3 flex flex-col justify-between gap-2"
                          >
                            <div className="space-y-1">
                              <div className="flex items-center justify-between gap-1.5">
                                {linkedWord ? (
                                  <button
                                    type="button"
                                    onClick={() => setSelectedWordId(linkedWord.id)}
                                    className="text-sm font-extrabold text-purple-800 dark:text-purple-200 hover:underline inline-flex items-center gap-1 cursor-pointer text-left"
                                  >
                                    <span>{ex.word}</span>
                                    <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
                                  </button>
                                ) : (
                                  <span className="text-sm font-extrabold text-[#1E1638] dark:text-white">
                                    {ex.word}
                                  </span>
                                )}
                                <button
                                  type="button"
                                  onClick={() => speakWord(ex.word)}
                                  className="p-1.5 rounded-lg bg-white dark:bg-[#1F183B] border border-purple-200/60 dark:border-purple-400/16 text-purple-700 dark:text-purple-300 hover:bg-purple-100 dark:hover:bg-purple-900/50 transition cursor-pointer shrink-0"
                                  title={`${ex.word} を発音`}
                                >
                                  <Volume2 className="w-3.5 h-3.5" />
                                </button>
                              </div>

                              <div className="flex flex-wrap items-center gap-1 text-[11px] font-mono font-bold text-[#4B386B] dark:text-purple-200/90">
                                {ex.parts.map((part, pIdx) => (
                                  <React.Fragment key={`${ex.word}-${part}-${pIdx}`}>
                                    {pIdx > 0 && (
                                      <Plus className="w-3 h-3 text-purple-400 shrink-0" />
                                    )}
                                    <span className="px-1.5 py-0.5 rounded bg-white dark:bg-[#1F183B] border border-purple-200/70 dark:border-purple-400/18">
                                      {part}
                                    </span>
                                  </React.Fragment>
                                ))}
                              </div>
                            </div>

                            <div className="text-xs text-[#594E78] dark:text-purple-200/80 leading-snug">
                              {ex.meaning}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Expanded Dataset Matches */}
                  {isExpanded && (
                    <div className="border-t border-purple-100 dark:border-purple-400/15 bg-purple-50/40 dark:bg-[#150F24]/70 px-4 sm:px-5 py-4 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 text-xs font-extrabold text-purple-800 dark:text-purple-200">
                          <BookOpen className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                          <span>収録単語データからの関連語抽出（タップで詳細表示）</span>
                        </div>
                        <span className="text-[11px] font-mono text-[#645785] dark:text-purple-300/75 tabular-nums">
                          {matchedWords.length}語ヒット
                        </span>
                      </div>

                      {matchedWords.length === 0 ? (
                        <p className="text-xs text-[#645785] dark:text-purple-300/75">
                          現在の単語データ内に一致する見出し語はありません。
                        </p>
                      ) : (
                        <>
                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                            {visibleMatches.map(w => {
                              const plainWord = stripWordMarkup(w.word);
                              const plainMeaning = stripWordMarkup(w.meaning).split('\\')[0];
                              const isMastered = masteredSet.has(w.id);
                              return (
                                <div
                                  key={w.id}
                                  className="rounded-xl border border-purple-200/80 dark:border-purple-400/15 bg-white dark:bg-[#1E1533] px-3 py-2.5 flex items-center justify-between gap-2 hover:border-purple-400 transition"
                                >
                                  <button
                                    type="button"
                                    onClick={() => setSelectedWordId(w.id)}
                                    className="min-w-0 flex-1 text-left cursor-pointer"
                                  >
                                    <div className="flex items-center gap-1.5">
                                      <span className="text-[10px] font-mono font-bold text-purple-500 dark:text-purple-400 tabular-nums shrink-0">
                                        No.{w.id}
                                      </span>
                                      <span className="text-sm font-extrabold text-[#1E1638] dark:text-white truncate">
                                        {plainWord}
                                      </span>
                                      {isMastered && (
                                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300 shrink-0">
                                          習得
                                        </span>
                                      )}
                                    </div>
                                    <div className="text-xs text-[#594E78] dark:text-purple-200/80 truncate mt-0.5">
                                      {plainMeaning}
                                    </div>
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => speakWord(plainWord)}
                                    className="p-1.5 rounded-lg border border-purple-200/60 dark:border-purple-400/16 bg-purple-50/70 dark:bg-[#261B3E] text-purple-700 dark:text-purple-300 hover:bg-purple-100 dark:hover:bg-purple-900/50 transition cursor-pointer shrink-0"
                                    title={`${plainWord} を発音`}
                                  >
                                    <Volume2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              );
                            })}
                          </div>

                          {matchedWords.length > 12 && (
                            <div className="flex justify-center pt-1">
                              <button
                                type="button"
                                onClick={() => toggleShowAllMatches(entry.id)}
                                className="px-4 py-1.5 rounded-xl border border-purple-200/65 dark:border-purple-400/18 bg-white dark:bg-[#1E1533] text-xs font-bold text-purple-700 dark:text-purple-200 hover:border-purple-400 transition cursor-pointer inline-flex items-center gap-1.5 tabular-nums"
                              >
                                <Sparkles className="w-3.5 h-3.5" />
                                <span>
                                  {showAll
                                    ? '上位12件のみ表示に戻す'
                                    : `残り ${matchedWords.length - 12} 語をすべて表示`}
                                </span>
                              </button>
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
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
