import React, { useState, useMemo, useEffect } from 'react';
import {
  ArrowLeft,
  Search,
  Volume2,
  Star,
  CheckCircle2,
  Circle,
  Play,
  RotateCw,
  Sun,
  Moon,
  Sparkles,
  Filter,
  X,
  Gamepad2,
  FileText,
  LayoutGrid,
  List,
  Lightbulb,
  Tag,
  PenLine,
  Save,
  ChevronDown,
  ChevronUp,
  BarChart3,
  Maximize2,
} from 'lucide-react';
import { WordItem, TimerSettings, LEAP_PARTS, ThemeMode, WordbookViewMode } from '../types';
import {
  getWordBookmarks,
  toggleWordBookmark,
  getMasteredWords,
  toggleWordMastered,
} from '../utils/wordbook';
import { speakWord } from '../utils/audio';
import { RichBoldText, parseWordEntries, stripWordMarkup } from '../utils/wordFormat';
import { getWordInsights, getUserWordNotes, saveUserWordNote } from '../utils/wordInsights';
import { WordEntriesCard } from './WordEntriesCard';
import { WordDetailFullscreenModal } from './WordDetailFullscreenModal';
import { RpgFrameCorners } from './RpgDecorations';

const VIEW_MODE_STORAGE_KEY = 'leapest_wordbook_view_mode_v1';

interface WordbookScreenProps {
  words: WordItem[];
  settings: TimerSettings;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onBackToHome: () => void;
  onOpenDashboard: () => void;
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
  onOpenDashboard,
  onStartWithRange,
  onStartQuizWithWords,
  onMasteryChanged,
  isSyncingSheet = false,
  onSyncSheet,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedPart, setSelectedPart] = useState<string>('all');
  const [onlyUnmemorized, setOnlyUnmemorized] = useState<boolean>(false);
  const [viewMode, setViewMode] = useState<WordbookViewMode>(() => {
    try {
      const saved = localStorage.getItem(VIEW_MODE_STORAGE_KEY);
      if (saved === 'detailed' || saved === 'standard' || saved === 'list') {
        return saved;
      }
    } catch {}
    return 'standard';
  });

  const [bookmarks, setBookmarks] = useState<Set<number>>(() => getWordBookmarks());
  const [mastered, setMastered] = useState<Set<number>>(() => getMasteredWords());
  const [userNotes, setUserNotes] = useState<Record<number, string>>(() => getUserWordNotes());
  const [editingNoteId, setEditingNoteId] = useState<number | null>(null);
  const [noteDraft, setNoteDraft] = useState<string>('');
  const [expandedListIds, setExpandedListIds] = useState<Set<number>>(() => new Set());
  const [selectedDetailWordId, setSelectedDetailWordId] = useState<number | null>(null);
  const [displayLimit, setDisplayLimit] = useState(80);
  const [recentToggledId, setRecentToggledId] = useState<number | null>(null);

  useEffect(() => {
    setBookmarks(getWordBookmarks());
    setMastered(getMasteredWords());
    setUserNotes(getUserWordNotes());
  }, []);

  const handleChangeViewMode = (mode: WordbookViewMode) => {
    setViewMode(mode);
    try {
      localStorage.setItem(VIEW_MODE_STORAGE_KEY, mode);
    } catch {}
    if (mode === 'list') {
      setDisplayLimit(prev => Math.max(prev, 150));
    }
  };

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

  const handleOpenNoteEditor = (id: number) => {
    setEditingNoteId(id);
    setNoteDraft(userNotes[id] || '');
  };

  const handleSaveNote = (id: number) => {
    const next = saveUserWordNote(id, noteDraft);
    setUserNotes(next);
    setEditingNoteId(null);
  };

  const toggleListExpand = (id: number) => {
    setExpandedListIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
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
        if (
          w.word.toLowerCase().includes(q) ||
          w.meaning.toLowerCase().includes(q) ||
          (w.example || '').toLowerCase().includes(q) ||
          (w.exampleJp || '').toLowerCase().includes(q) ||
          String(w.id).includes(q) ||
          (userNotes[w.id] || '').toLowerCase().includes(q)
        ) {
          return true;
        }
        const ins = getWordInsights(w);
        return (
          ins.topic.toLowerCase().includes(q) ||
          ins.memoryTip.toLowerCase().includes(q) ||
          ins.grammarNote.toLowerCase().includes(q)
        );
      });
    }

    return list;
  }, [partBaseWords, onlyUnmemorized, searchQuery, mastered, userNotes]);

  const visibleWords = useMemo(() => filteredWords.slice(0, displayLimit), [filteredWords, displayLimit]);

  const activePartDef = LEAP_PARTS.find(p => p.id === selectedPart);
  const startRangeForAction = activePartDef ? activePartDef.start : 1;
  const endRangeForAction = activePartDef ? activePartDef.end : words.length;

  const masteredRatio =
    partBaseWords.length > 0 ? Math.round((partMasteredCount / partBaseWords.length) * 100) : 0;

  return (
    <div className="min-h-screen warm-canvas-bg rpg-grid-backdrop text-[#241738] dark:text-[#F7F3FF] flex flex-col transition-colors duration-200 relative z-10">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 border-b border-purple-200/80 dark:border-purple-900/50 bg-[#FAF7FF]/92 dark:bg-[#120D1D]/92 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              onClick={onBackToHome}
              className="p-2 rounded-xl border border-purple-200 dark:border-purple-800/60 bg-white dark:bg-[#1E1533] hover:bg-purple-50 dark:hover:bg-purple-900/40 text-[#3D2B5A] dark:text-purple-100 transition cursor-pointer"
              title="ホームに戻る"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-2.5">
              <img
                src="/assets/aistudio/IMG_0088_76d3f81d.png"
                alt="Leapest ロゴ"
                className="w-9 h-9 rounded-full object-cover shadow-sm border-2 border-purple-300/70 dark:border-purple-600/60"
              />
              <div>
                <h1 className="text-lg font-extrabold tracking-tight text-[#241738] dark:text-white leading-none">
                  Leapest 単語図鑑
                </h1>
                <p className="text-[11px] font-mono text-[#5D4B7A] dark:text-purple-300/75 mt-0.5">
                  暗記済み {mastered.size} / {words.length}語 · 未暗記 {words.length - mastered.size}語
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={onOpenDashboard}
              className="px-3 py-2 rounded-xl border border-purple-200 dark:border-purple-800/60 bg-white dark:bg-[#1E1533] hover:bg-purple-50 dark:hover:bg-purple-900/40 text-xs font-bold text-purple-700 dark:text-purple-200 flex items-center gap-1.5 transition cursor-pointer"
            >
              <BarChart3 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">統計グラフ</span>
            </button>

            {onSyncSheet && (
              <button
                onClick={onSyncSheet}
                disabled={isSyncingSheet}
                className="px-3 py-2 rounded-xl border border-purple-200 dark:border-purple-800/60 bg-white dark:bg-[#1E1533] hover:bg-purple-50 dark:hover:bg-purple-900/40 text-xs font-bold text-[#3D2B5A] dark:text-purple-200 flex items-center gap-1.5 transition cursor-pointer"
              >
                <RotateCw className={`w-3.5 h-3.5 ${isSyncingSheet ? 'animate-spin' : ''}`} />
                <span className="hidden sm:inline">最新同期</span>
              </button>
            )}

            <button
              onClick={() => onStartQuizWithWords(startRangeForAction, endRangeForAction, onlyUnmemorized)}
              className="px-3.5 py-2 rounded-xl bg-[#2D1F4B] dark:bg-purple-400 hover:opacity-90 text-purple-50 dark:text-[#170F29] text-xs font-bold flex items-center gap-1.5 shadow-sm transition cursor-pointer"
            >
              <Gamepad2 className="w-3.5 h-3.5" />
              <span>{onlyUnmemorized ? '未暗記でクエスト' : 'この範囲でクエスト'}</span>
            </button>

            <button
              onClick={() => onStartWithRange(startRangeForAction, endRangeForAction, onlyUnmemorized)}
              className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-purple-500 to-violet-600 hover:from-purple-400 hover:to-violet-500 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm transition cursor-pointer"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>{onlyUnmemorized ? '未暗記タイマー' : 'タイマー開始'}</span>
            </button>

            <button
              onClick={onToggleTheme}
              className="p-2 rounded-xl border border-purple-200 dark:border-purple-800/60 bg-white dark:bg-[#1E1533] text-purple-600 dark:text-purple-300 transition cursor-pointer"
              title={theme === 'light' ? 'ダークモードに切替' : 'ライトモードに切替'}
            >
              {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 space-y-5">
        {/* Search + View Mode Switcher + Filter Bar */}
        <section className="relative animate-card-enter bg-white/95 dark:bg-[#1B142B]/95 border border-purple-200/90 dark:border-purple-800/50 rounded-3xl p-4 sm:p-5 shadow-md space-y-4">
          <div className="flex flex-col lg:flex-row gap-3">
            {/* Search Box */}
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-purple-500 dark:text-purple-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={e => {
                  setSearchQuery(e.target.value);
                  setDisplayLimit(viewMode === 'list' ? 150 : 80);
                }}
                placeholder="単語・意味・トピック・覚え方・単語番号（例: 401）で検索..."
                className="w-full pl-10 pr-10 py-3 rounded-2xl bg-purple-50/70 dark:bg-[#251B3D] border border-purple-200 dark:border-purple-800/60 focus:border-purple-500 text-sm text-[#241738] dark:text-white placeholder-[#7D6B99] dark:placeholder-purple-200/40 outline-none transition"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-1 rounded-lg text-[#5D4B7A] hover:text-purple-700 dark:text-purple-300 transition cursor-pointer"
                  aria-label="検索をクリア"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5 shrink-0">
              {/* 3-Mode View Switcher: 詳細 / 標準 / 一覧 */}
              <div
                className="inline-flex p-1 rounded-2xl bg-purple-100/80 dark:bg-[#251B3D] border border-purple-200 dark:border-purple-800/60"
                role="group"
                aria-label="表示モード切替"
              >
                {(
                  [
                    { id: 'detailed', label: '詳細', Icon: FileText },
                    { id: 'standard', label: '標準', Icon: LayoutGrid },
                    { id: 'list', label: '一覧', Icon: List },
                  ] as const
                ).map(({ id, label, Icon }) => {
                  const active = viewMode === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => handleChangeViewMode(id)}
                      className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
                        active
                          ? 'bg-gradient-to-r from-purple-500 to-violet-600 text-white shadow-sm'
                          : 'text-[#5D4B7A] dark:text-purple-200/80 hover:text-[#241738] dark:hover:text-white'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Unmemorized-Only Toggle Button */}
              <button
                type="button"
                onClick={() => {
                  setOnlyUnmemorized(prev => !prev);
                  setDisplayLimit(viewMode === 'list' ? 150 : 80);
                }}
                className={`px-4 py-2.5 rounded-2xl border-2 text-xs font-bold flex items-center justify-between gap-2.5 transition cursor-pointer ${
                  onlyUnmemorized
                    ? 'bg-gradient-to-r from-purple-500 to-violet-600 border-purple-500 text-white shadow-md'
                    : 'bg-purple-50/80 dark:bg-[#251B3D] border-purple-200 dark:border-purple-800/60 text-[#3D2B5A] dark:text-purple-200 hover:border-purple-400'
                }`}
              >
                <div className="flex items-center gap-1.5">
                  <Filter className="w-3.5 h-3.5" />
                  <span>未暗記のみ</span>
                </div>
                <span
                  className={`font-mono text-xs px-2 py-0.5 rounded-lg ${
                    onlyUnmemorized
                      ? 'bg-white/20 text-white'
                      : 'bg-purple-200/70 dark:bg-purple-900/70 text-purple-800 dark:text-purple-300'
                  }`}
                >
                  {partUnmemorizedCount}語
                </span>
              </button>
            </div>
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
                    setDisplayLimit(viewMode === 'list' ? 150 : 80);
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                    active
                      ? 'bg-[#2D1F4B] dark:bg-purple-400 text-purple-50 dark:text-[#170F29] border-[#2D1F4B] dark:border-purple-300 shadow-xs'
                      : 'bg-purple-50/70 dark:bg-[#251B3D] border-purple-200/80 dark:border-purple-800/50 text-[#4B386B] dark:text-purple-200/85 hover:border-purple-400'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* Part Mastery Progress Bar */}
          <div className="pt-2 border-t border-purple-100 dark:border-purple-900/40 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-3 font-medium text-[#4B386B] dark:text-purple-200/85 flex-wrap">
              <span>
                表示モード: <strong className="text-purple-700 dark:text-purple-300">{viewMode === 'detailed' ? '詳細' : viewMode === 'standard' ? '標準' : '一覧'}</strong>
              </span>
              <span className="text-purple-300 dark:text-purple-700">·</span>
              <span>
                表示結果: <strong className="font-mono text-[#241738] dark:text-white">{filteredWords.length}語</strong>
              </span>
              <span className="text-purple-300 dark:text-purple-700">·</span>
              <span>
                この範囲の暗記率: <strong className="font-mono text-purple-700 dark:text-purple-300">{masteredRatio}%</strong>
                <span className="ml-1 font-mono text-[11px] text-[#6D5B8A] dark:text-purple-300/70">
                  ({partMasteredCount}/{partBaseWords.length})
                </span>
              </span>
            </div>

            <div className="sm:w-64 h-2.5 rounded-full bg-purple-100 dark:bg-purple-950/80 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-purple-400 via-violet-500 to-emerald-500 transition-all duration-500 rounded-full"
                style={{ width: `${masteredRatio}%` }}
              />
            </div>
          </div>
        </section>

        {/* Empty State */}
        {visibleWords.length === 0 ? (
          <div className="text-center py-16 px-4 bg-white/90 dark:bg-[#1B142B]/90 border border-dashed border-purple-300 dark:border-purple-800 rounded-3xl space-y-3">
            <Sparkles className="w-8 h-8 text-purple-500 dark:text-purple-400 mx-auto" />
            <div className="text-base font-bold text-[#241738] dark:text-white">
              {onlyUnmemorized && partUnmemorizedCount === 0
                ? 'この範囲の単語はすべて暗記済みです'
                : '条件に一致する単語が見つかりませんでした'}
            </div>
            <p className="text-xs text-[#5D4B7A] dark:text-purple-200/70">
              {onlyUnmemorized && partUnmemorizedCount === 0
                ? '未暗記のみフィルターをオフにするか、別のPartを選択してください。'
                : '検索キーワードやパートフィルターを変更してみてください。'}
            </p>
            {onlyUnmemorized && (
              <button
                type="button"
                onClick={() => setOnlyUnmemorized(false)}
                className="px-4 py-2 rounded-xl bg-gradient-to-r from-purple-500 to-violet-600 text-white text-xs font-bold cursor-pointer"
              >
                すべて表示する
              </button>
            )}
          </div>
        ) : viewMode === 'list' ? (
          /* VIEW MODE 3: COMPACT LIST (一覧) */
          <div className="bg-white/95 dark:bg-[#1B142B]/95 border border-purple-200/90 dark:border-purple-800/50 rounded-3xl shadow-sm overflow-hidden divide-y divide-purple-200/80 dark:divide-purple-900/50">
            <div className="hidden sm:grid sm:grid-cols-12 gap-3 px-5 py-3 bg-purple-50/80 dark:bg-[#23193A] text-[11px] font-bold text-[#5D4B7A] dark:text-purple-300/80 uppercase tracking-wider">
              <div className="col-span-1">No.</div>
              <div className="col-span-3">英単語 / トピック</div>
              <div className="col-span-5">意味・覚え方</div>
              <div className="col-span-3 text-right">操作・暗記状態</div>
            </div>

            {visibleWords.map(w => {
              const isBookmarked = bookmarks.has(w.id);
              const isMastered = mastered.has(w.id);
              const isExpanded = expandedListIds.has(w.id);
              const insights = getWordInsights(w);
              const entries = parseWordEntries(w);
              const primaryMeaning = entries[0]
                ? `${entries[0].posTag ? `${entries[0].posTag} ` : ''}${entries[0].meaningText}`
                : w.meaning;

              return (
                <div
                  key={w.id}
                  className={`transition-colors ${
                    isMastered ? 'bg-emerald-50/35 dark:bg-[#172521]/45' : 'hover:bg-purple-50/40 dark:hover:bg-[#23193A]/60'
                  }`}
                >
                  <div
                    onClick={() => setSelectedDetailWordId(w.id)}
                    className="px-4 sm:px-5 py-3 grid grid-cols-1 sm:grid-cols-12 gap-2.5 sm:gap-3 items-center cursor-pointer"
                  >
                    <div className="sm:col-span-1 flex items-center justify-between sm:justify-start gap-2">
                      <span className="font-mono text-xs font-bold text-purple-700 dark:text-purple-400">
                        {w.id}
                      </span>
                      <span className="sm:hidden text-[10px] font-semibold text-[#5D4B7A] dark:text-purple-300/75">
                        {insights.topic}
                      </span>
                    </div>

                    <div className="sm:col-span-3 min-w-0">
                      <button
                        type="button"
                        onClick={e => {
                          e.stopPropagation();
                          setSelectedDetailWordId(w.id);
                        }}
                        title="タップして全画面で詳細を表示"
                        className="text-left font-extrabold text-base sm:text-lg text-[#241738] dark:text-white hover:text-purple-700 dark:hover:text-purple-300 transition truncate block max-w-full cursor-pointer"
                      >
                        <RichBoldText text={w.word} />
                      </button>
                      <div className="hidden sm:flex items-center gap-1 text-[10px] font-medium text-[#6D5B8A] dark:text-purple-300/70 truncate">
                        <Tag className="w-2.5 h-2.5 text-purple-500 shrink-0" />
                        <span className="truncate">{insights.topic}</span>
                      </div>
                    </div>

                    <div className="sm:col-span-5 min-w-0 space-y-0.5">
                      <div className="text-xs sm:text-sm font-semibold text-[#362552] dark:text-purple-50 truncate">
                        <RichBoldText
                          text={primaryMeaning}
                          boldClassName="font-extrabold text-purple-800 dark:text-purple-300"
                        />
                      </div>
                      <div className="text-[11px] text-[#5D4B7A] dark:text-purple-200/70 truncate flex items-center gap-1">
                        <Lightbulb className="w-3 h-3 text-violet-500 shrink-0" />
                        <span className="truncate">{insights.memoryTip}</span>
                      </div>
                    </div>

                    <div className="sm:col-span-3 flex items-center justify-end gap-1.5" onClick={e => e.stopPropagation()}>
                      <button
                        type="button"
                        onClick={() => setSelectedDetailWordId(w.id)}
                        className="p-1.5 rounded-lg border border-purple-200 dark:border-purple-800/60 text-purple-700 dark:text-purple-300 hover:bg-purple-100/70 transition cursor-pointer"
                        title="全画面で詳細を見る"
                      >
                        <Maximize2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => speakWord(w.word)}
                        className="p-1.5 rounded-lg border border-purple-200 dark:border-purple-800/60 text-purple-700 dark:text-purple-300 hover:bg-purple-100/70 transition cursor-pointer"
                        title="発音"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleBookmark(w.id)}
                        className={`p-1.5 rounded-lg border transition cursor-pointer ${
                          isBookmarked
                            ? 'bg-purple-100 dark:bg-purple-900/50 border-purple-400 text-purple-600 dark:text-purple-300'
                            : 'border-purple-200 dark:border-purple-800/60 text-purple-400'
                        }`}
                        title="要復習"
                      >
                        <Star className={`w-3.5 h-3.5 ${isBookmarked ? 'fill-current' : ''}`} />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleMastered(w.id)}
                        className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-bold flex items-center gap-1 transition cursor-pointer ${
                          isMastered
                            ? 'bg-emerald-600 border-emerald-600 text-white'
                            : 'bg-white dark:bg-[#251B3D] border-purple-300 dark:border-purple-700 text-purple-700 dark:text-purple-300'
                        }`}
                      >
                        {isMastered ? <CheckCircle2 className="w-3 h-3" /> : <Circle className="w-3 h-3" />}
                        <span>{isMastered ? '暗記済' : '未暗記'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleListExpand(w.id)}
                        className="p-1.5 rounded-lg border border-purple-200 dark:border-purple-800/60 text-[#5D4B7A] dark:text-purple-300 hover:bg-purple-100/70 transition cursor-pointer"
                        title="詳細・備考を展開"
                      >
                        {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="px-4 sm:px-6 pb-4 pt-1 bg-purple-50/35 dark:bg-[#161024]">
                      <WordEntriesCard
                        item={w}
                        showMeaning={true}
                        showExamples={true}
                        showInsights={true}
                        customNote={userNotes[w.id]}
                        compact={true}
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ) : viewMode === 'detailed' ? (
          /* VIEW MODE 1: DETAILED (詳細) */
          <div className="grid grid-cols-1 gap-5">
            {visibleWords.map(w => {
              const isBookmarked = bookmarks.has(w.id);
              const isMastered = mastered.has(w.id);
              const isPop = recentToggledId === w.id;
              const insights = getWordInsights(w);
              const isEditingNote = editingNoteId === w.id;

              return (
                <div
                  key={w.id}
                  className={`relative rounded-3xl border p-5 sm:p-6 shadow-sm transition-all space-y-4 overflow-hidden ${
                    isPop ? 'animate-pop-spring' : ''
                  } ${
                    isMastered
                      ? 'bg-emerald-50/45 dark:bg-[#172521]/65 border-emerald-300/80 dark:border-emerald-800/60'
                      : 'bg-white/95 dark:bg-[#1B142B]/95 border-purple-200/90 dark:border-purple-800/50 hover:border-purple-400 dark:hover:border-purple-500'
                  }`}
                >
                  <RpgFrameCorners />

                  <div className="relative z-10 flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2.5 text-xs">
                        <span className="font-mono font-bold text-purple-700 dark:text-purple-400">
                          No. {w.id}
                        </span>
                        <span className="text-purple-300 dark:text-purple-700">·</span>
                        <span className="inline-flex items-center gap-1 font-bold text-[#5D4B7A] dark:text-purple-200/80">
                          <Tag className="w-3.5 h-3.5 text-purple-500" />
                          <span>{insights.topic}</span>
                        </span>
                        <span className="text-purple-300 dark:text-purple-700">·</span>
                        <span className="font-mono text-[11px] text-[#6D5B8A] dark:text-purple-300/70">
                          {insights.levelLabel}
                        </span>
                        {w.isCustomEdited && (
                          <span className="text-[11px] font-bold text-purple-700 dark:text-purple-300">
                            · 編集済
                          </span>
                        )}
                      </div>

                      <h2
                        onClick={() => setSelectedDetailWordId(w.id)}
                        title="タップして全画面で詳細を表示"
                        className="text-3xl sm:text-4xl font-extrabold text-[#241738] dark:text-white tracking-tight cursor-pointer hover:text-purple-700 dark:hover:text-purple-300 transition inline-block"
                      >
                        <RichBoldText
                          text={w.word}
                          boldClassName="font-black underline decoration-purple-400 decoration-2 underline-offset-4"
                        />
                      </h2>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                      <button
                        type="button"
                        onClick={() => setSelectedDetailWordId(w.id)}
                        className="px-2.5 py-2 rounded-xl border border-purple-200 dark:border-purple-800/60 bg-purple-50/70 dark:bg-[#251B3D] text-purple-700 dark:text-purple-300 hover:bg-purple-100 dark:hover:bg-purple-900/50 text-xs font-bold flex items-center gap-1 transition cursor-pointer"
                        title="画面いっぱいに表示"
                      >
                        <Maximize2 className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">拡大</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => speakWord(w.word)}
                        className="p-2.5 rounded-xl border border-purple-200 dark:border-purple-800/60 bg-purple-50/70 dark:bg-[#251B3D] text-purple-700 dark:text-purple-300 hover:bg-purple-100 dark:hover:bg-purple-900/50 transition cursor-pointer"
                        title="英語を発音"
                      >
                        <Volume2 className="w-4 h-4" />
                      </button>

                      <button
                        type="button"
                        onClick={() => handleToggleBookmark(w.id)}
                        className={`p-2.5 rounded-xl border transition cursor-pointer ${
                          isBookmarked
                            ? 'bg-purple-100 dark:bg-purple-900/50 border-purple-400 text-purple-600 dark:text-purple-300'
                            : 'border-purple-200 dark:border-purple-800/60 text-purple-400 dark:text-purple-600 hover:text-purple-500'
                        }`}
                        title="要復習スター"
                      >
                        <Star className={`w-4 h-4 ${isBookmarked ? 'fill-current' : ''}`} />
                      </button>

                      <button
                        type="button"
                        onClick={() => handleOpenNoteEditor(w.id)}
                        className="px-3 py-2 rounded-xl border border-purple-200 dark:border-purple-800/60 bg-purple-50/70 dark:bg-[#251B3D] text-xs font-bold text-[#4B386B] dark:text-purple-200 flex items-center gap-1.5 hover:border-purple-400 transition cursor-pointer"
                      >
                        <PenLine className="w-3.5 h-3.5 text-purple-500" />
                        <span>マイメモ</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleToggleMastered(w.id)}
                        className={`px-3.5 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
                          isMastered
                            ? 'bg-emerald-600 hover:bg-emerald-500 border-emerald-600 text-white shadow-xs'
                            : 'bg-white dark:bg-[#251B3D] border-purple-300 dark:border-purple-700 text-purple-700 dark:text-purple-300 hover:bg-purple-50 dark:hover:bg-purple-900/50'
                        }`}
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

                  {/* Full Meaning, Examples, Topic, Memory Tip, Grammar Notes */}
                  <div className="relative z-10">
                    <WordEntriesCard
                      item={w}
                      showMeaning={true}
                      showExamples={true}
                      showInsights={true}
                      customNote={userNotes[w.id]}
                    />
                  </div>

                  {/* Inline Personal Note Editor */}
                  {isEditingNote && (
                    <div className="relative z-10 p-3.5 rounded-2xl bg-purple-50 dark:bg-[#23193A] border border-purple-300 dark:border-purple-700 space-y-2.5">
                      <label className="text-xs font-bold text-[#3D2B5A] dark:text-purple-200 block">
                        自分用の覚え方・備考を保存（この端末に保存されます）
                      </label>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          value={noteDraft}
                          onChange={e => setNoteDraft(e.target.value)}
                          placeholder="例: 語呂合わせ・試験で出た派生語・混同しやすい単語など..."
                          className="flex-1 px-3 py-2 rounded-xl bg-white dark:bg-[#161024] border border-purple-300 dark:border-purple-700 text-xs text-[#241738] dark:text-white outline-none focus:border-purple-500"
                          autoFocus
                        />
                        <div className="flex items-center gap-2 justify-end">
                          <button
                            type="button"
                            onClick={() => setEditingNoteId(null)}
                            className="px-3 py-2 rounded-xl border border-purple-300 dark:border-purple-700 text-xs font-semibold text-[#4B386B] dark:text-purple-200 cursor-pointer"
                          >
                            閉じる
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSaveNote(w.id)}
                            className="px-4 py-2 rounded-xl bg-gradient-to-r from-purple-500 to-violet-600 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                          >
                            <Save className="w-3.5 h-3.5" />
                            <span>保存</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          /* VIEW MODE 2: STANDARD (標準) */
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {visibleWords.map(w => {
              const isBookmarked = bookmarks.has(w.id);
              const isMastered = mastered.has(w.id);
              const isPop = recentToggledId === w.id;
              const insights = getWordInsights(w);

              return (
                <div
                  key={w.id}
                  onClick={() => setSelectedDetailWordId(w.id)}
                  className={`rounded-3xl border p-4 sm:p-5 shadow-sm transition-all flex flex-col justify-between gap-3.5 cursor-pointer ${
                    isPop ? 'animate-pop-spring' : ''
                  } ${
                    isMastered
                      ? 'bg-emerald-50/45 dark:bg-[#172521]/65 border-emerald-300/80 dark:border-emerald-800/60'
                      : 'bg-white/95 dark:bg-[#1B142B]/95 border-purple-200/90 dark:border-purple-800/50 hover:border-purple-400 dark:hover:border-purple-500'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-mono font-bold text-purple-700 dark:text-purple-400">
                          No. {w.id}
                        </span>
                        <span className="text-[10px] font-semibold text-[#6D5B8A] dark:text-purple-300/75">
                          · {insights.topic}
                        </span>
                        {w.isCustomEdited && (
                          <span className="text-[10px] font-bold text-purple-700 dark:text-purple-300">
                            · 編集済
                          </span>
                        )}
                      </div>
                      <h2
                        onClick={e => {
                          e.stopPropagation();
                          setSelectedDetailWordId(w.id);
                        }}
                        title="タップして全画面で詳細を表示"
                        className="text-2xl sm:text-3xl font-extrabold text-[#241738] dark:text-white tracking-tight mt-0.5 cursor-pointer hover:text-purple-700 dark:hover:text-purple-300 transition truncate"
                      >
                        <RichBoldText
                          text={w.word}
                          boldClassName="font-black underline decoration-purple-400 decoration-2 underline-offset-4"
                        />
                      </h2>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0" onClick={e => e.stopPropagation()}>
                      <button
                        type="button"
                        onClick={() => setSelectedDetailWordId(w.id)}
                        className="p-2 rounded-xl border border-purple-200 dark:border-purple-800/60 bg-purple-50/70 dark:bg-[#251B3D] text-purple-700 dark:text-purple-300 hover:bg-purple-100 dark:hover:bg-purple-900/50 transition cursor-pointer"
                        title="全画面で詳細を見る"
                      >
                        <Maximize2 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => speakWord(w.word)}
                        className="p-2 rounded-xl border border-purple-200 dark:border-purple-800/60 bg-purple-50/70 dark:bg-[#251B3D] text-purple-700 dark:text-purple-300 hover:bg-purple-100 dark:hover:bg-purple-900/50 transition cursor-pointer"
                        title="英語を発音"
                      >
                        <Volume2 className="w-4 h-4" />
                      </button>

                      <button
                        type="button"
                        onClick={() => handleToggleBookmark(w.id)}
                        className={`p-2 rounded-xl border transition cursor-pointer ${
                          isBookmarked
                            ? 'bg-purple-100 dark:bg-purple-900/50 border-purple-400 text-purple-600 dark:text-purple-300'
                            : 'border-purple-200 dark:border-purple-800/60 text-purple-400 dark:text-purple-600 hover:text-purple-500'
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
                            : 'bg-white dark:bg-[#251B3D] border-purple-300 dark:border-purple-700 text-purple-700 dark:text-purple-300 hover:bg-purple-50 dark:hover:bg-purple-900/50'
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

                  {/* Compact Insights Preview */}
                  <div className="rounded-2xl bg-purple-50/75 dark:bg-[#23193A]/85 border border-purple-200/75 dark:border-purple-900/50 px-3 py-2.5 text-[11px] space-y-1">
                    <div className="flex items-start gap-1.5 text-[#362552] dark:text-purple-100/90 leading-snug">
                      <Lightbulb className="w-3.5 h-3.5 text-violet-600 dark:text-purple-300 shrink-0 mt-0.5" />
                      <span>
                        <strong className="text-purple-800 dark:text-purple-300 mr-1">覚え方:</strong>
                        {insights.memoryTip}
                      </span>
                    </div>
                    <div className="text-[#5D4B7A] dark:text-purple-200/75 leading-snug pl-5">
                      <strong className="mr-1">備考:</strong>
                      {insights.grammarNote}
                      {userNotes[w.id] && (
                        <span className="ml-2 text-purple-700 dark:text-purple-300 font-semibold">
                          / メモ: {stripWordMarkup(userNotes[w.id])}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {filteredWords.length > displayLimit && (
          <div className="text-center pt-2">
            <button
              onClick={() => setDisplayLimit(prev => prev + 80)}
              className="px-6 py-3 rounded-2xl bg-white dark:bg-[#1E1533] border border-purple-300 dark:border-purple-700 hover:bg-purple-50 dark:hover:bg-purple-900/40 text-xs font-bold text-purple-800 dark:text-purple-200 shadow-sm transition cursor-pointer"
            >
              さらに単語を読み込む ({displayLimit} / {filteredWords.length}件表示中)
            </button>
          </div>
        )}
      </main>

      {/* Fullscreen Word Detail Window */}
      <WordDetailFullscreenModal
        word={
          selectedDetailWordId !== null
            ? words.find(w => w.id === selectedDetailWordId) || null
            : null
        }
        wordsList={filteredWords}
        isMastered={selectedDetailWordId !== null ? mastered.has(selectedDetailWordId) : false}
        isBookmarked={selectedDetailWordId !== null ? bookmarks.has(selectedDetailWordId) : false}
        customNote={selectedDetailWordId !== null ? userNotes[selectedDetailWordId] : undefined}
        onClose={() => setSelectedDetailWordId(null)}
        onSelectWordId={id => setSelectedDetailWordId(id)}
        onToggleMastered={handleToggleMastered}
        onToggleBookmark={handleToggleBookmark}
        onSaveNote={(id, note) => {
          const next = saveUserWordNote(id, note);
          setUserNotes(next);
        }}
      />
    </div>
  );
};
