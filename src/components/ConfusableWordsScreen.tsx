import React, { useState, useMemo, useCallback } from 'react';
import {
  ArrowLeft,
  ArrowLeftRight,
  Search,
  Volume2,
  Sun,
  Moon,
  Eye,
  EyeOff,
  X,
  ArrowUpRight,
  Lightbulb,
  Sparkles,
  BookOpen,
  Menu,
} from 'lucide-react';
import { WordItem, ThemeMode, WordStatus, WordPriority } from '../types';
import { CONFUSABLE_GROUPS, ConfusableCategory } from '../data/referenceData';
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

interface ConfusableWordsScreenProps {
  words: WordItem[];
  theme: ThemeMode;
  onToggleTheme: () => void;
  onBackToHome: () => void;
  onMasteryChanged: () => void;
  onOpenMenu?: () => void;
}

function cleanLookupKey(raw: string): string {
  return stripWordMarkup(raw).toLowerCase().replace(/[^a-z ]/g, '').trim();
}

export const ConfusableWordsScreen: React.FC<ConfusableWordsScreenProps> = ({
  words,
  theme,
  onToggleTheme,
  onBackToHome,
  onMasteryChanged,
  onOpenMenu,
}) => {
  const [categoryFilter, setCategoryFilter] = useState<'all' | ConfusableCategory>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [concealDetails, setConcealDetails] = useState(false);
  const [revealedGroupIds, setRevealedGroupIds] = useState<Set<string>>(() => new Set());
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

  const counts = useMemo(() => {
    return {
      all: CONFUSABLE_GROUPS.length,
      spelling: CONFUSABLE_GROUPS.filter(g => g.category === 'spelling').length,
      meaning: CONFUSABLE_GROUPS.filter(g => g.category === 'meaning').length,
    };
  }, []);

  const filteredGroups = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return CONFUSABLE_GROUPS.filter(group => {
      if (categoryFilter !== 'all' && group.category !== categoryFilter) return false;
      if (!q) return true;
      if (group.title.toLowerCase().includes(q)) return true;
      if (group.subtitle.toLowerCase().includes(q)) return true;
      if (group.distinctionSummary.toLowerCase().includes(q)) return true;
      return group.items.some(
        item =>
          item.word.toLowerCase().includes(q) ||
          item.meaning.toLowerCase().includes(q) ||
          item.nuance.toLowerCase().includes(q) ||
          item.collocation.toLowerCase().includes(q)
      );
    });
  }, [categoryFilter, searchQuery]);

  const toggleConcealAll = useCallback(() => {
    setConcealDetails(prev => {
      const next = !prev;
      playRedSheetSlideSound(!next);
      return next;
    });
    setRevealedGroupIds(new Set());
  }, []);

  const toggleRevealGroup = useCallback((id: string) => {
    setRevealedGroupIds(prev => {
      const next = new Set(prev);
      const willReveal = !next.has(id);
      if (willReveal) next.add(id);
      else next.delete(id);
      playRedSheetSlideSound(willReveal);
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
                似た意味・似た綴りの比較帳
              </h1>
              <p className="hidden sm:block text-[10px] font-mono font-bold uppercase tracking-[0.18em] text-purple-700 dark:text-purple-300">
                CONFUSABLE WORDS & SYNONYMS
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleConcealAll}
              className={`px-3 py-1.5 sm:py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
                concealDetails
                  ? 'bg-rose-600 border-rose-500 text-white shadow-xs'
                  : 'border-purple-200/65 dark:border-purple-400/18 bg-white dark:bg-[#1E1533] text-purple-700 dark:text-purple-200 hover:border-purple-400'
              }`}
              title="意味と違いのポイントを隠してセルフチェック"
            >
              {concealDetails ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
              <span className="hidden sm:inline">
                {concealDetails ? '意味を表示' : '意味を隠す'}
              </span>
            </button>

            <button
              type="button"
              onClick={onToggleTheme}
              className="p-2 rounded-xl border border-purple-200/65 dark:border-purple-400/18 bg-white dark:bg-[#1E1533] text-purple-700 dark:text-purple-300 hover:border-purple-400 transition cursor-pointer"
              aria-label="テーマ切替"
            >
              {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl mx-auto w-full px-3.5 sm:px-6 py-4 sm:py-7 pb-24 md:pb-10 space-y-5">
        {/* Intro & Toolbar */}
        <section className="rounded-2xl sm:rounded-3xl border border-purple-200/65 dark:border-purple-400/18 bg-white/90 dark:bg-[#1F183B]/90 backdrop-blur-md p-4 sm:p-5 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-purple-600 text-white flex items-center justify-center shrink-0">
                <ArrowLeftRight className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-sm sm:text-base font-extrabold text-[#1E1638] dark:text-white">
                  紛らわしい単語を横並びで整理
                </h2>
                <p className="text-xs text-[#594E78] dark:text-purple-200/80 mt-0.5 leading-relaxed">
                  スペルがそっくりな単語と、日本語訳は同じでも使い分けが違う類義語を横に並べて比較できます。「意味を隠す」で暗記チェックも可能です。
                </p>
              </div>
            </div>

            <div className="text-xs font-mono font-bold text-purple-700 dark:text-purple-300 shrink-0 tabular-nums">
              {filteredGroups.length} / {CONFUSABLE_GROUPS.length} グループ
            </div>
          </div>

          <div className="flex flex-col md:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-purple-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="単語（例: adapt, borrow）・意味・使い分けで検索..."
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

            <div className="grid grid-cols-3 sm:flex items-center gap-1.5 bg-purple-50/80 dark:bg-[#261F47] p-1 rounded-xl border border-purple-200/60 dark:border-purple-400/16">
              {(
                [
                  { id: 'all', label: 'すべて' },
                  { id: 'spelling', label: '似た綴り' },
                  { id: 'meaning', label: '似た意味' },
                ] as const
              ).map(tab => {
                const active = categoryFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setCategoryFilter(tab.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer whitespace-nowrap tabular-nums ${
                      active
                        ? 'bg-purple-600 text-white shadow-xs'
                        : 'text-[#4B386B] dark:text-purple-200 hover:bg-white/70 dark:hover:bg-[#1F183B]'
                    }`}
                  >
                    {tab.label} ({counts[tab.id]})
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Groups List */}
        {filteredGroups.length === 0 ? (
          <div className="rounded-2xl border border-purple-200/65 dark:border-purple-400/18 bg-white/88 dark:bg-[#1F183B]/88 backdrop-blur-md p-10 text-center space-y-2">
            <Search className="w-8 h-8 text-purple-400 mx-auto" />
            <div className="text-sm font-bold text-[#1E1638] dark:text-white">
              一致する比較グループがありません
            </div>
            <p className="text-xs text-[#645785] dark:text-purple-300/75">
              別のキーワードまたはタブをお試しください。
            </p>
          </div>
        ) : (
          <div key={`conf-${categoryFilter}`} className="space-y-4 animate-view-slide-in">
            {filteredGroups.map(group => {
              const isHidden = concealDetails && !revealedGroupIds.has(group.id);
              const gridColsClass =
                group.items.length === 2
                  ? 'grid-cols-1 md:grid-cols-2'
                  : group.items.length === 4
                  ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4'
                  : 'grid-cols-1 md:grid-cols-3';

              return (
                <article
                  key={group.id}
                  className="rounded-2xl sm:rounded-3xl border border-purple-200/65 dark:border-purple-400/18 bg-white/90 dark:bg-[#1F183B]/90 backdrop-blur-md shadow-sm overflow-hidden"
                >
                  {/* Group Header */}
                  <div className="px-4 sm:px-5 py-3.5 border-b border-purple-100 dark:border-purple-400/15 bg-purple-50/50 dark:bg-[#221838]/75 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <div className="space-y-0.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`text-[11px] font-bold px-2 py-0.5 rounded-md border ${
                            group.category === 'spelling'
                              ? 'bg-purple-100 dark:bg-purple-900/55 text-purple-800 dark:text-purple-200 border-purple-200 dark:border-purple-700/70'
                              : 'bg-emerald-100 dark:bg-emerald-900/45 text-emerald-800 dark:text-emerald-200 border-emerald-200 dark:border-emerald-700/70'
                          }`}
                        >
                          {group.category === 'spelling' ? '似た綴り' : '似た意味'}
                        </span>
                        <h3 className="text-base sm:text-lg font-black text-[#1E1638] dark:text-white tracking-tight">
                          {group.title}
                        </h3>
                      </div>
                      <p className="text-xs text-[#594E78] dark:text-purple-200/80">
                        {group.subtitle}
                      </p>
                    </div>

                    {concealDetails && (
                      <button
                        type="button"
                        onClick={() => toggleRevealGroup(group.id)}
                        className="px-3 py-1.5 rounded-xl border border-purple-300 dark:border-purple-700 bg-white dark:bg-[#1F183B] text-xs font-bold text-purple-700 dark:text-purple-200 flex items-center gap-1.5 self-start sm:self-center shrink-0 cursor-pointer"
                      >
                        {isHidden ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                        <span>{isHidden ? '答えを表示' : '再び隠す'}</span>
                      </button>
                    )}
                  </div>

                  {/* Side-by-Side Word Cards */}
                  <div className="p-4 sm:p-5 space-y-3.5">
                    <div className={`grid ${gridColsClass} gap-3`}>
                      {group.items.map(item => {
                        const linkedWord = wordByKey.get(item.word.toLowerCase());
                        return (
                          <div
                            key={item.word}
                            className="rounded-2xl border border-purple-200/60 dark:border-purple-400/16 bg-purple-50/40 dark:bg-[#261F47]/85 p-3.5 flex flex-col justify-between gap-2.5"
                          >
                            <div className="space-y-2">
                              {/* Word Title + Audio + Link */}
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    {linkedWord ? (
                                      <button
                                        type="button"
                                        onClick={() => setSelectedWordId(linkedWord.id)}
                                        className="text-base sm:text-lg font-black text-purple-800 dark:text-purple-200 hover:underline inline-flex items-center gap-1 cursor-pointer text-left"
                                      >
                                        <span>{item.word}</span>
                                        <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
                                      </button>
                                    ) : (
                                      <span className="text-base sm:text-lg font-black text-[#1E1638] dark:text-white">
                                        {item.word}
                                      </span>
                                    )}
                                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-white dark:bg-[#1F183B] border border-purple-200/60 dark:border-purple-400/16 text-purple-700 dark:text-purple-300">
                                      {item.pos}
                                    </span>
                                  </div>
                                  {linkedWord && (
                                    <div className="text-[10px] font-mono font-bold text-purple-500 dark:text-purple-400 tabular-nums mt-0.5">
                                      収録 No.{linkedWord.id}
                                    </div>
                                  )}
                                </div>

                                <button
                                  type="button"
                                  onClick={() => speakWord(item.word)}
                                  className="p-2 rounded-xl bg-white dark:bg-[#1F183B] border border-purple-200/65 dark:border-purple-400/18 text-purple-700 dark:text-purple-300 hover:bg-purple-100 dark:hover:bg-purple-900/50 transition cursor-pointer shrink-0"
                                  title={`${item.word} を発音`}
                                >
                                  <Volume2 className="w-4 h-4" />
                                </button>
                              </div>

                              {/* Meaning & Nuance (Concealable) */}
                              {isHidden ? (
                                <button
                                  type="button"
                                  onClick={() => toggleRevealGroup(group.id)}
                                  className="w-full py-3 px-3 rounded-xl bg-rose-500/15 dark:bg-rose-500/20 border border-rose-400/50 text-xs font-bold text-rose-700 dark:text-rose-200 flex items-center justify-center gap-1.5 cursor-pointer transition hover:bg-rose-500/25"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                  <span>タップして意味と違いを確認</span>
                                </button>
                              ) : (
                                <div className="space-y-1.5">
                                  <div className="text-sm font-extrabold text-[#1E1638] dark:text-white leading-snug">
                                    {item.meaning}
                                  </div>
                                  <p className="text-xs text-[#4B386B] dark:text-purple-200/85 leading-relaxed">
                                    {item.nuance}
                                  </p>
                                </div>
                              )}
                            </div>

                            {/* Collocation */}
                            {!isHidden && (
                              <div className="pt-2 border-t border-purple-200/55 dark:border-purple-400/15 flex items-center justify-between gap-2">
                                <span className="text-[11px] font-mono font-semibold text-purple-800 dark:text-purple-200/90 truncate">
                                  {item.collocation}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => speakWord(item.collocation)}
                                  className="p-1 rounded-lg text-purple-600 dark:text-purple-300 hover:bg-purple-100 dark:hover:bg-purple-900/40 cursor-pointer shrink-0"
                                  title="フレーズを発音"
                                >
                                  <Volume2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    {/* Distinction Summary Callout */}
                    <div className="rounded-xl bg-purple-50/90 dark:bg-[#261F47] border border-purple-200/60 dark:border-purple-400/16 px-3.5 py-2.5 flex items-start gap-2.5">
                      <Lightbulb className="w-4 h-4 text-[#B89042] dark:text-[#E4C988] shrink-0 mt-0.5" />
                      <div className="text-xs text-[#362552] dark:text-purple-100 leading-relaxed flex-1">
                        <span className="font-extrabold text-purple-800 dark:text-purple-200 mr-1.5">
                          見分け方:
                        </span>
                        {isHidden ? (
                          <span className="italic text-[#7D6B99] dark:text-purple-300/60">
                            赤シートモードで非表示中（「答えを表示」で開けます）
                          </span>
                        ) : (
                          <span>{group.distinctionSummary}</span>
                        )}
                      </div>
                    </div>
                  </div>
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
