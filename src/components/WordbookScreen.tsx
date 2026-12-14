import React, { useState, useMemo } from 'react';
import {
  ArrowLeft,
  Search,
  Volume2,
  Star,
  CheckCircle,
  Eye,
  EyeOff,
  Play,
  BookOpen,
  RotateCw,
  Brain,
  Sun,
  Moon
} from 'lucide-react';
import { WordItem, TimerSettings, getLeapPart, ThemeMode } from '../types';
import { speakWord } from '../utils/audio';
import {
  getWordBookmarks,
  toggleWordBookmark,
  getMasteredWords,
  toggleWordMastered
} from '../utils/wordbook';
import { stripWordMarkup, RichBoldText } from '../utils/wordFormat';
import { WordEntriesCard } from './WordEntriesCard';

interface WordbookScreenProps {
  words: WordItem[];
  settings: TimerSettings;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onBackToHome: () => void;
  onStartWithRange: (start: number, end: number) => void;
  onStartQuizWithWords?: (start: number, end: number) => void;
  isSyncingSheet?: boolean;
  onSyncSheet?: () => void;
}

const PAGE_SIZE = 60;

export const WordbookScreen: React.FC<WordbookScreenProps> = ({
  words,
  theme,
  onToggleTheme,
  onBackToHome,
  onStartWithRange,
  onStartQuizWithWords,
  isSyncingSheet,
  onSyncSheet,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedPart, setSelectedPart] = useState<
    'all' | 'part1' | 'part2' | 'part3' | 'part4' | 'plusAlpha' | 'bookmarked' | 'mastered'
  >('all');
  const [isRedSheetMode, setIsRedSheetMode] = useState(false);
  const [revealedWordIds, setRevealedWordIds] = useState<Set<number>>(new Set());
  const [visibleLimit, setVisibleLimit] = useState(PAGE_SIZE);

  const [bookmarks, setBookmarks] = useState<Set<number>>(() => getWordBookmarks());
  const [mastered, setMastered] = useState<Set<number>>(() => getMasteredWords());

  const handleToggleBookmark = (id: number) => {
    toggleWordBookmark(id);
    setBookmarks(new Set(getWordBookmarks()));
  };

  const handleToggleMastered = (id: number) => {
    toggleWordMastered(id);
    setMastered(new Set(getMasteredWords()));
  };

  const handleToggleReveal = (id: number) => {
    setRevealedWordIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  // Filtered words by Part, keyword (word/meaning/example), OR word index / index range (e.g., 42, #42, No.42, 100-150)
  const filteredWords = useMemo(() => {
    const rawQ = searchQuery.trim();
    const q = rawQ.toLowerCase();

    // Check if query is an index range like "100-200" or "100~200"
    const rangeMatch = q.match(/^(\d+)\s*[-~〜]\s*(\d+)$/);
    const rangeStart = rangeMatch ? Math.min(Number(rangeMatch[1]), Number(rangeMatch[2])) : null;
    const rangeEnd = rangeMatch ? Math.max(Number(rangeMatch[1]), Number(rangeMatch[2])) : null;

    // Check if query is a single index like "42", "no.42", "#42"
    const singleIndexMatch = q.match(/^(?:no\.?\s*|#)?(\d+)$/);
    const exactIndex = singleIndexMatch ? Number(singleIndexMatch[1]) : null;

    return words.filter(item => {
      if (selectedPart === 'part1' && (item.id < 1 || item.id > 400)) return false;
      if (selectedPart === 'part2' && (item.id < 401 || item.id > 1000)) return false;
      if (selectedPart === 'part3' && (item.id < 1001 || item.id > 1400)) return false;
      if (selectedPart === 'part4' && (item.id < 1401 || item.id > 2000)) return false;
      if (selectedPart === 'plusAlpha' && (item.id < 2001 || item.id > 2300)) return false;
      if (selectedPart === 'bookmarked' && !bookmarks.has(item.id)) return false;
      if (selectedPart === 'mastered' && !mastered.has(item.id)) return false;

      if (q) {
        if (rangeStart !== null && rangeEnd !== null) {
          return item.id >= rangeStart && item.id <= rangeEnd;
        }
        if (exactIndex !== null) {
          return item.id === exactIndex || String(item.id).startsWith(String(exactIndex));
        }

        const cleanWord = stripWordMarkup(item.word).toLowerCase();
        const cleanMeaning = stripWordMarkup(item.meaning).toLowerCase();
        const cleanEx = stripWordMarkup(item.example).toLowerCase();
        const cleanExJp = stripWordMarkup(item.exampleJp).toLowerCase();

        return (
          cleanWord.includes(q) ||
          cleanMeaning.includes(q) ||
          cleanEx.includes(q) ||
          cleanExJp.includes(q)
        );
      }

      return true;
    });
  }, [words, selectedPart, searchQuery, bookmarks, mastered]);

  const displayedWords = useMemo(() => {
    return filteredWords.slice(0, visibleLimit);
  }, [filteredWords, visibleLimit]);

  const masteredPercentage = words.length > 0 ? Math.round((mastered.size / words.length) * 100) : 0;

  const handleStartCurrentSlice = () => {
    if (filteredWords.length === 0) return;
    const minId = Math.min(...filteredWords.map(w => w.id));
    const maxId = Math.max(...filteredWords.map(w => w.id));
    onStartWithRange(minId, maxId);
  };

  const handleStartQuizCurrentSlice = () => {
    if (filteredWords.length === 0 || !onStartQuizWithWords) return;
    const minId = Math.min(...filteredWords.map(w => w.id));
    const maxId = Math.max(...filteredWords.map(w => w.id));
    onStartQuizWithWords(minId, maxId);
  };

  return (
    <div className="min-h-screen bg-[#F6F5F0] dark:bg-[#0B1120] luxury-canvas-bg text-slate-900 dark:text-slate-100 flex flex-col transition-colors duration-200">
      {/* Header */}
      <header className="sticky top-0 z-30 bg-white/90 dark:bg-slate-950/90 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 px-4 sm:px-8 py-4 shadow-sm">
        <div className="max-w-6xl mx-auto flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              onClick={onBackToHome}
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 transition flex items-center gap-1.5 text-xs font-bold whitespace-nowrap"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>ホーム</span>
            </button>
            <div className="flex items-center gap-2.5">
              <BookOpen className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0" />
              <h1 className="font-editorial text-lg sm:text-xl font-bold text-slate-950 dark:text-white whitespace-nowrap">
                LEAP 単語帳一覧
              </h1>
              <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                · 全 {words.length} 語
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={onToggleTheme}
              className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-amber-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
              title="テーマ切り替え"
            >
              {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </button>

            {onSyncSheet && (
              <button
                onClick={onSyncSheet}
                disabled={isSyncingSheet}
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-emerald-500 text-emerald-700 dark:text-emerald-400 transition disabled:opacity-50 whitespace-nowrap"
              >
                <RotateCw className={`w-3.5 h-3.5 ${isSyncingSheet ? 'animate-spin' : ''}`} />
                <span>{isSyncingSheet ? '同期中...' : '最新シート同期'}</span>
              </button>
            )}

            <button
              onClick={() => {
                setIsRedSheetMode(r => !r);
                setRevealedWordIds(new Set());
              }}
              className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition border whitespace-nowrap ${
                isRedSheetMode
                  ? 'bg-rose-600 border-rose-600 text-white shadow-sm'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-rose-400'
              }`}
            >
              {isRedSheetMode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              <span>赤シート: {isRedSheetMode ? 'ON' : 'OFF'}</span>
            </button>

            {onStartQuizWithWords && (
              <button
                onClick={handleStartQuizCurrentSlice}
                disabled={filteredWords.length < 4}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-700 hover:bg-indigo-600 text-white text-xs font-bold transition shadow-sm disabled:opacity-40 whitespace-nowrap"
              >
                <Brain className="w-3.5 h-3.5" />
                <span>クイズ出題</span>
              </button>
            )}

            <button
              onClick={handleStartCurrentSlice}
              disabled={filteredWords.length === 0}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 dark:bg-amber-400 hover:opacity-90 text-white dark:text-slate-950 text-xs font-extrabold transition shadow-sm disabled:opacity-40 whitespace-nowrap"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>タイマー開始 ({filteredWords.length}語)</span>
            </button>
          </div>
        </div>

        {/* Search Bar & Part Filters */}
        <div className="max-w-6xl mx-auto mt-4 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
          {/* Dedicated Search Bar (keyword, meaning, example, or word index / range) */}
          <div className="relative flex-1 max-w-xl">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => {
                setSearchQuery(e.target.value);
                setVisibleLimit(PAGE_SIZE);
              }}
              placeholder="キーワード（英単語・意味・例文）または単語番号（例: 42, No.42, 100-150）で検索..."
              className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl pl-10 pr-9 py-2.5 text-xs sm:text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-indigo-600 dark:focus:border-amber-400 focus:ring-2 focus:ring-indigo-500/20 transition"
              aria-label="単語検索バー"
            />
            {searchQuery && (
              <button
                onClick={() => {
                  setSearchQuery('');
                  setVisibleLimit(PAGE_SIZE);
                }}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-500 hover:text-slate-900 dark:hover:text-white font-bold"
              >
                ✕
              </button>
            )}
          </div>

          {/* Part Filter Tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 max-w-full text-xs">
            {[
              { id: 'all', label: 'すべて' },
              { id: 'part1', label: 'Part 1 (1〜400)' },
              { id: 'part2', label: 'Part 2 (401〜1000)' },
              { id: 'part3', label: 'Part 3 (1001〜1400)' },
              { id: 'part4', label: 'Part 4 (1401〜2000)' },
              { id: 'plusAlpha', label: '+α (2001〜2300)' },
              { id: 'bookmarked', label: `要復習 (${bookmarks.size})` },
              { id: 'mastered', label: `習得済 (${mastered.size})` },
            ].map(tab => (
              <button
                key={tab.id}
                onClick={() => {
                  setSelectedPart(tab.id as any);
                  setVisibleLimit(PAGE_SIZE);
                }}
                className={`px-3 py-1.5 rounded-xl whitespace-nowrap transition border cursor-pointer ${
                  selectedPart === tab.id
                    ? 'bg-slate-900 dark:bg-amber-400 text-white dark:text-slate-950 border-slate-900 dark:border-amber-400 font-bold shadow-sm'
                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-slate-400'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Mastery Progress Bar */}
        <div className="max-w-6xl mx-auto mt-3 flex items-center justify-between text-xs text-slate-600 dark:text-slate-400 gap-3">
          <div className="flex items-center gap-2 flex-1">
            <span className="font-semibold">単語習得率</span>
            <div className="flex-1 max-w-xs h-2 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
              <div
                style={{ width: `${masteredPercentage}%` }}
                className="h-full bg-emerald-600 dark:bg-emerald-400 transition-all duration-300"
              />
            </div>
            <span className="font-mono tabular-nums text-emerald-700 dark:text-emerald-400 font-bold">
              {masteredPercentage}% ({mastered.size}/{words.length})
            </span>
          </div>

          <span className="font-mono tabular-nums font-semibold">
            ヒット: {filteredWords.length}件
          </span>
        </div>
      </header>

      {/* Main Word Grid */}
      <main className="flex-1 max-w-6xl w-full mx-auto p-4 sm:p-8">
        {filteredWords.length === 0 ? (
          <div className="text-center py-20 px-4 rounded-3xl border border-dashed border-slate-300 dark:border-slate-700 bg-white/70 dark:bg-slate-900/50">
            <BookOpen className="w-10 h-10 text-slate-400 mx-auto mb-3" />
            <h3 className="text-base font-bold text-slate-800 dark:text-slate-200">
              条件に一致する単語が見つかりませんでした
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              検索キーワード（例: agree, 賛成, 120, 100-150）を変更するかフィルターをリセットしてください。
            </p>
            <button
              onClick={() => {
                setSearchQuery('');
                setSelectedPart('all');
              }}
              className="mt-4 px-4 py-2 rounded-xl bg-slate-900 dark:bg-amber-400 text-white dark:text-slate-950 text-xs font-bold hover:opacity-90 transition"
            >
              フィルターを初期化
            </button>
          </div>
        ) : (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {displayedWords.map(item => {
                const isBookmarked = bookmarks.has(item.id);
                const isMastered = mastered.has(item.id);
                const isHidden = isRedSheetMode && !revealedWordIds.has(item.id);
                const part = getLeapPart(item.id);

                return (
                  <div
                    key={item.id}
                    className={`p-5 rounded-2xl border transition flex flex-col justify-between shadow-sm ${
                      isMastered
                        ? 'bg-emerald-50/40 dark:bg-emerald-950/20 border-emerald-300 dark:border-emerald-800/70'
                        : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <div>
                      {/* Card Header */}
                      <div className="flex items-center justify-between pb-2.5 border-b border-slate-100 dark:border-slate-800">
                        <div className="flex items-center gap-2 text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                          <span className="font-bold text-slate-900 dark:text-white">No. {item.id}</span>
                          {part && (
                            <>
                              <span>·</span>
                              <span className="font-semibold text-indigo-700 dark:text-indigo-300">
                                {part.shortName}
                              </span>
                            </>
                          )}
                        </div>

                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => speakWord(item.word)}
                            className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:text-indigo-700 dark:hover:text-sky-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                            title="発音を聞く"
                          >
                            <Volume2 className="w-4 h-4" />
                          </button>

                          <button
                            onClick={() => handleToggleBookmark(item.id)}
                            className={`p-1.5 rounded-lg transition ${
                              isBookmarked
                                ? 'text-amber-500 hover:text-amber-600'
                                : 'text-slate-400 hover:text-amber-500 hover:bg-slate-100 dark:hover:bg-slate-800'
                            }`}
                            title={isBookmarked ? '要復習を解除' : '要復習に追加'}
                          >
                            <Star className={`w-4 h-4 ${isBookmarked ? 'fill-amber-400' : ''}`} />
                          </button>

                          <button
                            onClick={() => handleToggleMastered(item.id)}
                            className={`p-1.5 rounded-lg transition ${
                              isMastered
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-slate-400 hover:text-emerald-600 hover:bg-slate-100 dark:hover:bg-slate-800'
                            }`}
                            title={isMastered ? '習得済みを解除' : '習得済みにする'}
                          >
                            <CheckCircle className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      {/* Word Heading */}
                      <div className="pt-3 pb-3">
                        <h2
                          onClick={() => speakWord(item.word)}
                          className="text-xl sm:text-2xl font-black text-slate-950 dark:text-white tracking-tight cursor-pointer hover:text-indigo-700 dark:hover:text-amber-300 transition"
                        >
                          <RichBoldText
                            text={item.word}
                            boldClassName="font-black text-amber-700 dark:text-amber-300 underline decoration-amber-500/40 decoration-2"
                          />
                        </h2>
                      </div>

                      {/* Meanings & Paired Examples */}
                      <WordEntriesCard
                        item={item}
                        showMeaning={true}
                        showExamples={true}
                        isHidden={isHidden}
                        onReveal={() => handleToggleReveal(item.id)}
                        compact={true}
                      />
                    </div>

                    {/* Card Footer */}
                    <div className="pt-3 mt-3 flex items-center justify-between border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-mono">LEAP 2300</span>
                      <button
                        onClick={() => onStartWithRange(item.id, Math.min(words.length, item.id + 10))}
                        className="text-indigo-700 dark:text-amber-400 hover:underline font-bold flex items-center gap-1"
                      >
                        <span>ここからタイマー開始</span>
                        <span>→</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {visibleLimit < filteredWords.length && (
              <div className="flex justify-center pt-2">
                <button
                  onClick={() => setVisibleLimit(v => v + PAGE_SIZE)}
                  className="px-6 py-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:border-slate-400 text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100 shadow-sm transition"
                >
                  さらに表示 ({displayedWords.length} / {filteredWords.length}語)
                </button>
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
};
