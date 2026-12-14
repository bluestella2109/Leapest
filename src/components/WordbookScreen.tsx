import React, { useState, useMemo, useEffect } from 'react';
import {
  ArrowLeft,
  Search,
  Volume2,
  Star,
  CheckCircle2,
  Circle,
  Play,
  BookOpen,
  RotateCw,
  Sun,
  Moon,
  Sparkles,
  Filter,
  X,
  Gamepad2,
} from 'lucide-react';
import { WordItem, TimerSettings, LEAP_PARTS, ThemeMode } from '../types';
import {
  getWordBookmarks,
  toggleWordBookmark,
  getMasteredWords,
  toggleWordMastered,
} from '../utils/wordbook';
import { speakWord } from '../utils/audio';
import { RichBoldText } from '../utils/wordFormat';
import { WordEntriesCard } from './WordEntriesCard';

interface WordbookScreenProps {
  words: WordItem[];
  settings: TimerSettings;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onBackToHome: () => void;
  onStartWithRange: (start: number, end: number, onlyUnmemorized?: boolean) => void;
  onStartQuizWithWords: (start: number, end: number, onlyUnmemorized?: boolean) => void;
  onMasteryChanged: () => void;
  isSyncingSheet?: boolean;
  onSyncSheet?: () => void;
}

export const WordbookScreen: React.FC<WordbookScreenProps> = ({
  words,
  theme,
  onToggleTheme,
  onBackToHome,
  onStartWithRange,
  onStartQuizWithWords,
  onMasteryChanged,
  isSyncingSheet = false,
  onSyncSheet,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedPart, setSelectedPart] = useState<string>('all');
  const [onlyUnmemorized, setOnlyUnmemorized] = useState<boolean>(false);
  const [bookmarks, setBookmarks] = useState<Set<number>>(() => getWordBookmarks());
  const [mastered, setMastered] = useState<Set<number>>(() => getMasteredWords());
  const [displayLimit, setDisplayLimit] = useState(80);
  const [recentToggledId, setRecentToggledId] = useState<number | null>(null);

  useEffect(() => {
    setBookmarks(getWordBookmarks());
    setMastered(getMasteredWords());
  }, []);

  const handleToggleBookmark = (id: number) => {
    toggleWordBookmark(id);
    setBookmarks(new Set(getWordBookmarks()));
  };

  const handleToggleMastered = (id: number) => {
    toggleWordMastered(id);
    setMastered(new Set(getMasteredWords()));
    setRecentToggledId(id);
    onMasteryChanged();
    setTimeout(() => {
      setRecentToggledId(prev => (prev === id ? null : prev));
    }, 500);
  };

  const partBaseWords = useMemo(() => {
    if (selectedPart === 'bookmarked') {
      return words.filter(w => bookmarks.has(w.id));
    }
    const partDef = LEAP_PARTS.find(p => p.id === selectedPart);
    if (partDef) {
      return words.filter(w => w.id >= partDef.start && w.id <= partDef.end);
    }
    return words;
  }, [words, selectedPart, bookmarks]);

  const partUnmemorizedCount = useMemo(
    () => partBaseWords.filter(w => !mastered.has(w.id)).length,
    [partBaseWords, mastered]
  );

  const partMasteredCount = partBaseWords.length - partUnmemorizedCount;

  const filteredWords = useMemo(() => {
    let list = partBaseWords;

    if (onlyUnmemorized) {
      list = list.filter(w => !mastered.has(w.id));
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      const numMatch = Number(q);
      list = list.filter(w => {
        if (!Number.isNaN(numMatch) && String(w.id) === q) return true;
        return (
          w.word.toLowerCase().includes(q) ||
          w.meaning.toLowerCase().includes(q) ||
          (w.example || '').toLowerCase().includes(q) ||
          (w.exampleJp || '').toLowerCase().includes(q) ||
          String(w.id).includes(q)
        );
      });
    }

    return list;
  }, [partBaseWords, onlyUnmemorized, searchQuery, mastered]);

  const visibleWords = useMemo(() => filteredWords.slice(0, displayLimit), [filteredWords, displayLimit]);

  const activePartDef = LEAP_PARTS.find(p => p.id === selectedPart);
  const startRangeForAction = activePartDef ? activePartDef.start : 1;
  const endRangeForAction = activePartDef ? activePartDef.end : words.length;

  const masteredRatio =
    partBaseWords.length > 0 ? Math.round((partMasteredCount / partBaseWords.length) * 100) : 0;

  return (
    <div className="min-h-screen warm-canvas-bg text-[#231709] dark:text-[#FEF7E6] flex flex-col transition-colors duration-200">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 border-b border-amber-200/80 dark:border-amber-900/50 bg-[#FFFBF2]/92 dark:bg-[#160F08]/92 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              onClick={onBackToHome}
              className="p-2 rounded-xl border border-amber-200 dark:border-amber-800/60 bg-white dark:bg-[#23170B] hover:bg-amber-50 dark:hover:bg-amber-900/40 text-[#473114] dark:text-amber-100 transition cursor-pointer"
              title="ホームに戻る"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-amber-400 to-orange-500 text-white flex items-center justify-center shadow-sm">
                <BookOpen className="w-4 h-4" />
              </div>
              <div>
                <h1 className="font-editorial text-lg font-bold tracking-tight text-[#231709] dark:text-white leading-none">
                  LEAP 単語帳マスター
                </h1>
                <p className="text-[11px] font-mono text-[#6E563B] dark:text-amber-300/75 mt-0.5">
                  暗記済み {mastered.size} / {words.length}語 · 未暗記 {words.length - mastered.size}語
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {onSyncSheet && (
              <button
                onClick={onSyncSheet}
                disabled={isSyncingSheet}
                className="px-3 py-2 rounded-xl border border-amber-200 dark:border-amber-800/60 bg-white dark:bg-[#23170B] hover:bg-amber-50 dark:hover:bg-amber-900/40 text-xs font-bold text-[#473114] dark:text-amber-200 flex items-center gap-1.5 transition cursor-pointer"
              >
                <RotateCw className={`w-3.5 h-3.5 ${isSyncingSheet ? 'animate-spin' : ''}`} />
                <span className="hidden sm:inline">最新同期</span>
              </button>
            )}

            <button
              onClick={() => onStartQuizWithWords(startRangeForAction, endRangeForAction, onlyUnmemorized)}
              className="px-3.5 py-2 rounded-xl bg-[#2B1C0B] dark:bg-amber-400 hover:opacity-90 text-amber-100 dark:text-[#1D1206] text-xs font-bold flex items-center gap-1.5 shadow-sm transition cursor-pointer"
            >
              <Gamepad2 className="w-3.5 h-3.5" />
              <span>{onlyUnmemorized ? '未暗記でゲーム' : 'この範囲でゲーム'}</span>
            </button>

            <button
              onClick={() => onStartWithRange(startRangeForAction, endRangeForAction, onlyUnmemorized)}
              className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm transition cursor-pointer"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>{onlyUnmemorized ? '未暗記タイマー' : 'タイマー開始'}</span>
            </button>

            <button
              onClick={onToggleTheme}
              className="p-2 rounded-xl border border-amber-200 dark:border-amber-800/60 bg-white dark:bg-[#23170B] text-orange-600 dark:text-amber-300 transition cursor-pointer"
              title={theme === 'light' ? 'ダークモードに切替' : 'ライトモードに切替'}
            >
              {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 space-y-5">
        {/* Search + Filter Bar */}
        <section className="animate-card-enter bg-white/95 dark:bg-[#1C130A]/95 border border-amber-200/90 dark:border-amber-800/50 rounded-3xl p-4 sm:p-5 shadow-md space-y-4">
          <div className="flex flex-col md:flex-row gap-3">
            {/* Search Box */}
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-orange-500 dark:text-amber-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={e => {
                  setSearchQuery(e.target.value);
                  setDisplayLimit(80);
                }}
                placeholder="単語・意味・例文・単語番号（例: 401）でリアルタイム検索..."
                className="w-full pl-10 pr-10 py-3 rounded-2xl bg-amber-50/70 dark:bg-[#261A0E] border border-amber-200 dark:border-amber-800/60 focus:border-orange-500 text-sm text-[#231709] dark:text-white placeholder-[#8A6D4A] dark:placeholder-amber-200/40 outline-none transition"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-1 rounded-lg text-[#6E563B] hover:text-orange-700 dark:text-amber-300 transition cursor-pointer"
                  aria-label="検索をクリア"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            {/* Unmemorized-Only Toggle Button */}
            <button
              type="button"
              onClick={() => {
                setOnlyUnmemorized(prev => !prev);
                setDisplayLimit(80);
              }}
              className={`px-4 py-3 rounded-2xl border-2 text-xs sm:text-sm font-bold flex items-center justify-between gap-3 transition cursor-pointer shrink-0 ${
                onlyUnmemorized
                  ? 'bg-gradient-to-r from-amber-500 to-orange-500 border-orange-500 text-white shadow-md'
                  : 'bg-amber-50/80 dark:bg-[#261A0E] border-amber-200 dark:border-amber-800/60 text-[#473114] dark:text-amber-200 hover:border-orange-400'
              }`}
            >
              <div className="flex items-center gap-2">
                <Filter className="w-4 h-4" />
                <span>未暗記のみ絞り込み</span>
              </div>
              <span
                className={`font-mono text-xs px-2 py-0.5 rounded-lg ${
                  onlyUnmemorized
                    ? 'bg-white/20 text-white'
                    : 'bg-amber-200/70 dark:bg-amber-900/70 text-orange-800 dark:text-amber-300'
                }`}
              >
                {partUnmemorizedCount}語
              </span>
            </button>
          </div>

          {/* Part Filter Chips */}
          <div className="flex flex-wrap items-center gap-2">
            {[
              { id: 'all', label: `すべて (${words.length})` },
              ...LEAP_PARTS.map(p => ({ id: p.id, label: `${p.shortName} (${p.start}-${p.end})` })),
              { id: 'bookmarked', label: `要復習スター (${bookmarks.size})` },
            ].map(tab => {
              const active = selectedPart === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => {
                    setSelectedPart(tab.id);
                    setDisplayLimit(80);
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                    active
                      ? 'bg-[#2B1C0B] dark:bg-amber-400 text-amber-100 dark:text-[#1D1206] border-[#2B1C0B] dark:border-amber-300 shadow-xs'
                      : 'bg-amber-50/70 dark:bg-[#261A0E] border-amber-200/80 dark:border-amber-800/50 text-[#5C4321] dark:text-amber-200/85 hover:border-amber-400'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* Part Mastery Progress Bar */}
          <div className="pt-2 border-t border-amber-100 dark:border-amber-900/40 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-3 font-medium text-[#5C4321] dark:text-amber-200/85">
              <span>
                表示結果: <strong className="font-mono text-[#231709] dark:text-white">{filteredWords.length}語</strong>
              </span>
              <span className="text-amber-400 dark:text-amber-700">·</span>
              <span>
                この範囲の暗記率: <strong className="font-mono text-orange-700 dark:text-amber-300">{masteredRatio}%</strong>
                <span className="ml-1 font-mono text-[11px] text-[#7A6144] dark:text-amber-300/70">
                  ({partMasteredCount}/{partBaseWords.length})
                </span>
              </span>
            </div>

            <div className="sm:w-64 h-2.5 rounded-full bg-amber-100 dark:bg-amber-950/80 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-amber-400 via-orange-500 to-emerald-500 transition-all duration-500 rounded-full"
                style={{ width: `${masteredRatio}%` }}
              />
            </div>
          </div>
        </section>

        {/* Word Cards List */}
        {visibleWords.length === 0 ? (
          <div className="text-center py-16 px-4 bg-white/90 dark:bg-[#1C130A]/90 border border-dashed border-amber-300 dark:border-amber-800 rounded-3xl space-y-3">
            <Sparkles className="w-8 h-8 text-orange-500 dark:text-amber-400 mx-auto" />
            <div className="text-base font-bold text-[#231709] dark:text-white">
              {onlyUnmemorized && partUnmemorizedCount === 0
                ? 'この範囲の単語はすべて暗記済みです'
                : '条件に一致する単語が見つかりませんでした'}
            </div>
            <p className="text-xs text-[#6E563B] dark:text-amber-200/70">
              {onlyUnmemorized && partUnmemorizedCount === 0
                ? '未暗記のみフィルターをオフにするか、別のPartを選択してください。'
                : '検索キーワードやパートフィルターを変更してみてください。'}
            </p>
            {onlyUnmemorized && (
              <button
                type="button"
                onClick={() => setOnlyUnmemorized(false)}
                className="px-4 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 text-white text-xs font-bold cursor-pointer"
              >
                すべて表示する
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {visibleWords.map(w => {
              const isBookmarked = bookmarks.has(w.id);
              const isMastered = mastered.has(w.id);
              const isPop = recentToggledId === w.id;

              return (
                <div
                  key={w.id}
                  className={`rounded-3xl border p-4 sm:p-5 shadow-sm transition-all flex flex-col justify-between gap-3.5 ${
                    isPop ? 'animate-pop-spring' : ''
                  } ${
                    isMastered
                      ? 'bg-emerald-50/45 dark:bg-[#182218]/65 border-emerald-300/80 dark:border-emerald-800/60'
                      : 'bg-white/95 dark:bg-[#1C130A]/95 border-amber-200/90 dark:border-amber-800/50 hover:border-orange-400 dark:hover:border-amber-500'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-mono font-bold text-orange-700 dark:text-amber-400">
                          No. {w.id}
                        </span>
                        {w.isCustomEdited && (
                          <span className="text-[10px] font-bold text-orange-700 dark:text-amber-300">
                            · 編集済
                          </span>
                        )}
                      </div>
                      <h2
                        onClick={() => speakWord(w.word)}
                        className="font-editorial text-2xl sm:text-3xl font-bold text-[#231709] dark:text-white tracking-tight mt-0.5 cursor-pointer hover:text-orange-700 dark:hover:text-amber-300 transition truncate"
                      >
                        <RichBoldText
                          text={w.word}
                          boldClassName="font-extrabold underline decoration-amber-400 decoration-2 underline-offset-4"
                        />
                      </h2>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => speakWord(w.word)}
                        className="p-2 rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50/70 dark:bg-[#261A0E] text-orange-700 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/50 transition cursor-pointer"
                        title="英語を発音"
                      >
                        <Volume2 className="w-4 h-4" />
                      </button>

                      <button
                        type="button"
                        onClick={() => handleToggleBookmark(w.id)}
                        className={`p-2 rounded-xl border transition cursor-pointer ${
                          isBookmarked
                            ? 'bg-amber-100 dark:bg-amber-900/50 border-amber-400 text-orange-600 dark:text-amber-300'
                            : 'border-amber-200 dark:border-amber-800/60 text-amber-400 dark:text-amber-600 hover:text-orange-500'
                        }`}
                        title="要復習スター"
                      >
                        <Star className={`w-4 h-4 ${isBookmarked ? 'fill-current' : ''}`} />
                      </button>

                      <button
                        type="button"
                        onClick={() => handleToggleMastered(w.id)}
                        className={`px-3 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
                          isMastered
                            ? 'bg-emerald-600 hover:bg-emerald-500 border-emerald-600 text-white shadow-xs'
                            : 'bg-white dark:bg-[#261A0E] border-amber-300 dark:border-amber-700 text-orange-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-900/50'
                        }`}
                        title="暗記済み / 未暗記を切り替え"
                      >
                        {isMastered ? (
                          <>
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>暗記済み</span>
                          </>
                        ) : (
                          <>
                            <Circle className="w-3.5 h-3.5" />
                            <span>未暗記</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Meanings and Examples */}
                  <WordEntriesCard item={w} showMeaning={true} showExamples={true} compact={true} />
                </div>
              );
            })}
          </div>
        )}

        {filteredWords.length > displayLimit && (
          <div className="text-center pt-2">
            <button
              onClick={() => setDisplayLimit(prev => prev + 80)}
              className="px-6 py-3 rounded-2xl bg-white dark:bg-[#23170B] border border-amber-300 dark:border-amber-700 hover:bg-amber-50 dark:hover:bg-amber-900/40 text-xs font-bold text-orange-800 dark:text-amber-200 shadow-sm transition cursor-pointer"
            >
              さらに単語を読み込む ({displayLimit} / {filteredWords.length}件表示中)
            </button>
          </div>
        )}
      </main>
    </div>
  );
};
