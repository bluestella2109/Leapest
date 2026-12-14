import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import {
  ArrowLeft,
  Search,
  Volume2,
  Star,
  CheckCircle2,
  Circle,
  Play,
  Pause,
  Square,
  SkipBack,
  SkipForward,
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
  Eye,
  EyeOff,
  ArrowUpDown,
  Shuffle,
  Download,
  Copy,
  Check,
  Headphones,
} from 'lucide-react';
import { WordItem, TimerSettings, LEAP_PARTS, ThemeMode, WordbookViewMode } from '../types';
import {
  getWordBookmarks,
  toggleWordBookmark,
  getMasteredWords,
  toggleWordMastered,
  bulkSetWordsMastered,
  bulkAddWordBookmarks,
} from '../utils/wordbook';
import { speakWord, playRedSheetSlideSound, playSheetModeSound } from '../utils/audio';
import { autoSyncLeaderboardToSheet } from '../utils/rankingService';
import { generateCsvString } from '../utils/csv';
import { RichBoldText, parseWordEntries, stripWordMarkup } from '../utils/wordFormat';
import { getWordInsights, getUserWordNotes, saveUserWordNote } from '../utils/wordInsights';
import { getWordPhonetic } from '../utils/phonetics';
import { WordEntriesCard } from './WordEntriesCard';
import { WordDetailFullscreenModal } from './WordDetailFullscreenModal';
import { RpgFrameCorners } from './RpgDecorations';

const VIEW_MODE_STORAGE_KEY = 'leapest_wordbook_view_mode_v1';

type ConcealMode = 'none' | 'meaning' | 'word';
type WordbookSortMode = 'id_asc' | 'id_desc' | 'alpha' | 'random';
type PosFilterMode = 'all' | 'verb' | 'noun' | 'adj' | 'other';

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
  const [onlyWithNotes, setOnlyWithNotes] = useState<boolean>(false);
  const [posFilter, setPosFilter] = useState<PosFilterMode>('all');
  const [sortMode, setSortMode] = useState<WordbookSortMode>('id_asc');
  const [shuffleSeed, setShuffleSeed] = useState<number>(1);
  const [concealMode, setConcealMode] = useState<ConcealMode>('none');
  const [peekIds, setPeekIds] = useState<Set<number>>(() => new Set());

  const [isFilterOpen, setIsFilterOpen] = useState<boolean>(false);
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
  const [actionToast, setActionToast] = useState<string | null>(null);

  // Continuous sequential audio player state
  const [isAutoPlaying, setIsAutoPlaying] = useState(false);
  const [isAutoPaused, setIsAutoPaused] = useState(false);
  const [autoPlayIndex, setAutoPlayIndex] = useState(0);
  const autoPlayTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setBookmarks(getWordBookmarks());
    setMastered(getMasteredWords());
    setUserNotes(getUserWordNotes());
  }, []);

  const showToast = useCallback((msg: string) => {
    setActionToast(msg);
    window.setTimeout(() => {
      setActionToast(prev => (prev === msg ? null : prev));
    }, 2400);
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

  const handleChangeConcealMode = (mode: ConcealMode) => {
    playSheetModeSound();
    setConcealMode(mode);
    setPeekIds(new Set());
  };

  const togglePeek = (id: number) => {
    setPeekIds(prev => {
      const willPeek = !prev.has(id);
      playRedSheetSlideSound(willPeek);
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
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

    if (onlyWithNotes) {
      list = list.filter(w => Boolean(userNotes[w.id]?.trim()));
    }

    if (posFilter !== 'all') {
      list = list.filter(w => {
        if (posFilter === 'verb') return /\[(?:他|自|動)\]/.test(w.meaning);
        if (posFilter === 'noun') return w.meaning.includes('[名]');
        if (posFilter === 'adj') return w.meaning.includes('[形]');
        return /\[(?:副|前|接|助|熟|代|間)\]/.test(w.meaning);
      });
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
          ins.grammarNote.toLowerCase().includes(q) ||
          ins.derivatives.some(d => d.word.toLowerCase().includes(q) || d.meaning.toLowerCase().includes(q)) ||
          ins.idioms.some(idItem => idItem.phrase.toLowerCase().includes(q) || idItem.meaning.toLowerCase().includes(q)) ||
          ins.contrasts.some(ct => ct.pair.toLowerCase().includes(q) || ct.note.toLowerCase().includes(q)) ||
          ins.affixes.some(ax => ax.token.toLowerCase().includes(q) || ax.meaning.toLowerCase().includes(q))
        );
      });
    }

    if (sortMode === 'id_desc') {
      return [...list].sort((a, b) => b.id - a.id);
    }
    if (sortMode === 'alpha') {
      return [...list].sort((a, b) => stripWordMarkup(a.word).localeCompare(stripWordMarkup(b.word)));
    }
    if (sortMode === 'random') {
      // Deterministic Fisher-Yates using shuffleSeed so list stays stable while toggling mastery
      const arr = [...list];
      let seed = shuffleSeed * 9301 + 49297;
      for (let i = arr.length - 1; i > 0; i--) {
        seed = (seed * 9301 + 49297) % 233280;
        const j = Math.floor((seed / 233280) * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
      }
      return arr;
    }
    return list;
  }, [partBaseWords, onlyUnmemorized, onlyWithNotes, posFilter, searchQuery, mastered, userNotes, sortMode, shuffleSeed]);

  // Stop & clean up continuous audio player
  const stopAutoPlay = useCallback(() => {
    if (autoPlayTimerRef.current !== null) {
      window.clearTimeout(autoPlayTimerRef.current);
      autoPlayTimerRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setIsAutoPlaying(false);
    setIsAutoPaused(false);
  }, []);

  useEffect(() => {
    return () => {
      if (autoPlayTimerRef.current !== null) {
        window.clearTimeout(autoPlayTimerRef.current);
      }
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  // Clamp autoplay index when filtered list shrinks
  useEffect(() => {
    if (filteredWords.length === 0) {
      stopAutoPlay();
      return;
    }
    if (autoPlayIndex >= filteredWords.length) {
      setAutoPlayIndex(0);
    }
  }, [filteredWords.length, autoPlayIndex, stopAutoPlay]);

  // Trigger speech when continuous audio player advances
  useEffect(() => {
    if (!isAutoPlaying || isAutoPaused) return;
    const target = filteredWords[autoPlayIndex];
    if (!target) {
      stopAutoPlay();
      return;
    }

    let cancelled = false;
    const scheduleNext = () => {
      if (cancelled) return;
      autoPlayTimerRef.current = window.setTimeout(() => {
        if (cancelled) return;
        setAutoPlayIndex(prev => {
          if (prev + 1 < filteredWords.length) return prev + 1;
          stopAutoPlay();
          return 0;
        });
      }, 1250);
    };

    // Fallback safety timer in case speechSynthesis onend fails in background tabs
    const safetyTimer = window.setTimeout(scheduleNext, 4500);

    speakWord(target.word, () => {
      window.clearTimeout(safetyTimer);
      scheduleNext();
    });

    return () => {
      cancelled = true;
      window.clearTimeout(safetyTimer);
      if (autoPlayTimerRef.current !== null) {
        window.clearTimeout(autoPlayTimerRef.current);
        autoPlayTimerRef.current = null;
      }
    };
  }, [isAutoPlaying, isAutoPaused, autoPlayIndex, filteredWords, stopAutoPlay]);

  const handleBulkMaster = (targetMastered: boolean) => {
    const ids = filteredWords.map(w => w.id);
    const changed = bulkSetWordsMastered(ids, targetMastered);
    setMastered(new Set(getMasteredWords()));
    onMasteryChanged();
    autoSyncLeaderboardToSheet();
    showToast(
      changed > 0
        ? `${changed}語を${targetMastered ? '暗記済' : '未暗記'}に更新しました`
        : `すでにすべて${targetMastered ? '暗記済' : '未暗記'}です`
    );
  };

  const handleBulkBookmark = () => {
    const ids = filteredWords.map(w => w.id);
    const added = bulkAddWordBookmarks(ids);
    setBookmarks(new Set(getWordBookmarks()));
    showToast(added > 0 ? `${added}語を要復習スターに追加しました` : 'すべてすでに要復習に登録済みです');
  };

  const handleCopyFilteredCsv = async () => {
    if (filteredWords.length === 0) return;
    const csv = generateCsvString(filteredWords);
    try {
      await navigator.clipboard.writeText(csv);
      showToast(`${filteredWords.length}語のCSVをコピーしました`);
    } catch {
      showToast('クリップボードへのコピーに失敗しました');
    }
  };

  const handleDownloadFilteredCsv = () => {
    if (filteredWords.length === 0) return;
    const csv = generateCsvString(filteredWords);
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `leapest_words_${filteredWords.length}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast(`${filteredWords.length}語のCSVを保存しました`);
  };

  const visibleWords = useMemo(() => filteredWords.slice(0, displayLimit), [filteredWords, displayLimit]);

  const activePartDef = LEAP_PARTS.find(p => p.id === selectedPart);
  const startRangeForAction = activePartDef ? activePartDef.start : 1;
  const endRangeForAction = activePartDef ? activePartDef.end : words.length;

  const masteredRatio =
    partBaseWords.length > 0 ? Math.round((partMasteredCount / partBaseWords.length) * 100) : 0;
  const activeFilterCount =
    (selectedPart !== 'all' ? 1 : 0) +
    (onlyUnmemorized ? 1 : 0) +
    (onlyWithNotes ? 1 : 0) +
    (posFilter !== 'all' ? 1 : 0) +
    (sortMode !== 'id_asc' ? 1 : 0);

  const currentAutoPlayWord = isAutoPlaying ? filteredWords[autoPlayIndex] || null : null;

  return (
    <div className="min-h-screen warm-canvas-bg rpg-grid-backdrop text-[#241738] dark:text-[#F7F3FF] flex flex-col transition-colors duration-200 relative z-10 overflow-x-hidden">
      {/* Compact Single-Row Top Bar */}
      <header className="sticky top-0 z-30 border-b border-purple-200/80 dark:border-purple-900/50 bg-[#FAF7FF]/92 dark:bg-[#120D1D]/92 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-3 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              onClick={onBackToHome}
              className="p-2 rounded-xl border border-purple-200 dark:border-purple-800/60 bg-white dark:bg-[#1E1533] hover:bg-purple-50 dark:hover:bg-purple-900/40 text-[#3D2B5A] dark:text-purple-100 transition cursor-pointer shrink-0"
              title="ホームに戻る"
              aria-label="ホームに戻る"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-2 min-w-0">
              <img
                src="/assets/aistudio/IMG_0088_76d3f81d.png"
                alt="Leapest ロゴ"
                className="w-8 h-8 sm:w-9 sm:h-9 rounded-full object-cover shadow-sm border-2 border-purple-300/70 dark:border-purple-600/60 shrink-0"
              />
              <div className="min-w-0">
                <h1 className="text-sm sm:text-lg font-extrabold tracking-tight text-[#241738] dark:text-white leading-none truncate">
                  Leapest 単語図鑑
                </h1>
                <p className="text-[10px] sm:text-[11px] font-mono text-[#5D4B7A] dark:text-purple-300/75 mt-0.5 truncate">
                  暗記 {mastered.size}/{words.length}
                </p>
              </div>
            </div>
          </div>

          {/* Compact Icon-First Action Bar */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              onClick={onOpenDashboard}
              className="p-2 rounded-xl border border-purple-200 dark:border-purple-800/60 bg-white dark:bg-[#1E1533] hover:bg-purple-50 dark:hover:bg-purple-900/40 text-purple-700 dark:text-purple-200 transition cursor-pointer"
              title="統計グラフ"
              aria-label="統計グラフ"
            >
              <BarChart3 className="w-4 h-4" />
            </button>

            {onSyncSheet && (
              <button
                onClick={onSyncSheet}
                disabled={isSyncingSheet}
                className="p-2 rounded-xl border border-purple-200 dark:border-purple-800/60 bg-white dark:bg-[#1E1533] hover:bg-purple-50 dark:hover:bg-purple-900/40 text-[#3D2B5A] dark:text-purple-200 transition cursor-pointer"
                title="最新シートと同期"
                aria-label="最新シートと同期"
              >
                <RotateCw className={`w-4 h-4 ${isSyncingSheet ? 'animate-spin' : ''}`} />
              </button>
            )}

            <button
              onClick={() => onStartQuizWithWords(startRangeForAction, endRangeForAction, onlyUnmemorized)}
              className="p-2 sm:px-3 sm:py-2 rounded-xl bg-[#2D1F4B] dark:bg-purple-400 hover:opacity-90 text-purple-50 dark:text-[#170F29] text-xs font-bold flex items-center gap-1.5 shadow-sm transition cursor-pointer"
              title={onlyUnmemorized ? '未暗記でクエスト' : 'この範囲でクエスト'}
              aria-label="クエスト"
            >
              <Gamepad2 className="w-4 h-4" />
              <span className="hidden md:inline">クエスト</span>
            </button>

            <button
              onClick={() => onStartWithRange(startRangeForAction, endRangeForAction, onlyUnmemorized)}
              className="p-2 sm:px-3 sm:py-2 rounded-xl bg-gradient-to-r from-purple-500 to-violet-600 hover:from-purple-400 hover:to-violet-500 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm transition cursor-pointer"
              title={onlyUnmemorized ? '未暗記タイマー開始' : 'タイマー開始'}
              aria-label="タイマー開始"
            >
              <Play className="w-4 h-4 fill-current" />
              <span className="hidden md:inline">タイマー</span>
            </button>

            <button
              onClick={onToggleTheme}
              className="p-2 rounded-xl border border-purple-200 dark:border-purple-800/60 bg-white dark:bg-[#1E1533] text-purple-600 dark:text-purple-300 transition cursor-pointer"
              title={theme === 'light' ? '濃紫テーマに切替' : '淡紫テーマに切替'}
              aria-label="テーマ切替"
            >
              {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-3 sm:px-6 py-4 sm:py-6 space-y-4">
        {/* Compact Search + Filter Toggle + 3-Mode Switcher */}
        <section className="relative animate-card-enter bg-white/95 dark:bg-[#1B142B]/95 border border-purple-200/90 dark:border-purple-800/50 rounded-2xl sm:rounded-3xl p-3 sm:p-4 shadow-md space-y-3">
          <div className="flex flex-col md:flex-row gap-2.5">
            {/* Search Input */}
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-purple-500 dark:text-purple-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={e => {
                  setSearchQuery(e.target.value);
                  setDisplayLimit(viewMode === 'list' ? 150 : 80);
                }}
                placeholder="単語・意味・派生語・熟語・No.を検索..."
                className="w-full pl-9 pr-9 py-2.5 rounded-xl bg-purple-50/70 dark:bg-[#251B3D] border border-purple-200 dark:border-purple-800/60 focus:border-purple-500 text-xs sm:text-sm text-[#241738] dark:text-white placeholder-[#7D6B99] dark:placeholder-purple-200/40 outline-none transition"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-lg text-[#5D4B7A] hover:text-purple-700 dark:text-purple-300 transition cursor-pointer"
                  aria-label="検索をクリア"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            {/* Filter Drawer Toggle + View Mode Switcher */}
            <div className="flex items-center justify-between md:justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setIsFilterOpen(prev => !prev)}
                aria-expanded={isFilterOpen}
                className={`px-3 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
                  isFilterOpen || activeFilterCount > 0
                    ? 'bg-gradient-to-r from-purple-500 to-violet-600 border-purple-500 text-white shadow-sm'
                    : 'bg-purple-50/80 dark:bg-[#251B3D] border-purple-200 dark:border-purple-800/60 text-[#3D2B5A] dark:text-purple-200 hover:border-purple-400'
                }`}
              >
                <Filter className="w-3.5 h-3.5" />
                <span>絞り込み</span>
                {activeFilterCount > 0 && (
                  <span className="font-mono text-[10px] px-1.5 py-0.2 rounded-md bg-white/25 text-white">
                    {activeFilterCount}
                  </span>
                )}
                {isFilterOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              </button>

              {/* 3-Mode View Switcher: 詳細 / 標準 / 一覧 */}
              <div
                className="inline-flex p-0.5 rounded-xl bg-purple-100/80 dark:bg-[#251B3D] border border-purple-200 dark:border-purple-800/60"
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
                      className={`px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 transition cursor-pointer ${
                        active
                          ? 'bg-gradient-to-r from-purple-500 to-violet-600 text-white shadow-xs'
                          : 'text-[#5D4B7A] dark:text-purple-200/80 hover:text-[#241738] dark:hover:text-white'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Quick Convenience Bar: Red-Sheet Conceal + Continuous Audio Player */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-purple-100 dark:border-purple-900/40">
            {/* Red-Sheet Conceal Switcher */}
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#5D4B7A] dark:text-purple-300/85">
                {concealMode === 'none' ? <Eye className="w-3.5 h-3.5 text-purple-500" /> : <EyeOff className="w-3.5 h-3.5 text-rose-500" />}
                <span>暗記シート:</span>
              </span>
              <div className="inline-flex p-0.5 rounded-xl bg-purple-100/80 dark:bg-[#251B3D] border border-purple-200 dark:border-purple-800/60">
                {(
                  [
                    { id: 'none', label: '通常' },
                    { id: 'meaning', label: '意味隠し' },
                    { id: 'word', label: '単語隠し' },
                  ] as const
                ).map(opt => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handleChangeConcealMode(opt.id)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                      concealMode === opt.id
                        ? opt.id === 'none'
                          ? 'bg-white dark:bg-[#1B142B] text-[#241738] dark:text-white shadow-xs'
                          : 'bg-rose-500 text-white shadow-xs'
                        : 'text-[#5D4B7A] dark:text-purple-200/80 hover:text-[#241738] dark:hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              {concealMode !== 'none' && peekIds.size > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    playRedSheetSlideSound(false);
                    setPeekIds(new Set());
                  }}
                  className="text-[11px] font-bold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                >
                  すべて隠す
                </button>
              )}
            </div>

            {/* Continuous Sequential Audio Listening Toggle */}
            <div className="flex items-center gap-1.5">
              {!isAutoPlaying ? (
                <button
                  type="button"
                  disabled={filteredWords.length === 0}
                  onClick={() => {
                    setAutoPlayIndex(0);
                    setIsAutoPaused(false);
                    setIsAutoPlaying(true);
                  }}
                  className="px-3 py-1.5 rounded-xl border border-purple-200 dark:border-purple-800/60 bg-purple-50/85 dark:bg-[#251B3D] hover:border-purple-400 disabled:opacity-40 text-[11px] font-bold text-purple-800 dark:text-purple-200 flex items-center gap-1.5 transition cursor-pointer"
                >
                  <Headphones className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />
                  <span>連続リスニング ({filteredWords.length}語)</span>
                </button>
              ) : (
                <div className="inline-flex items-center gap-1 px-2 py-1 rounded-xl bg-gradient-to-r from-purple-500 to-violet-600 text-white text-[11px] font-bold shadow-xs">
                  <button
                    type="button"
                    onClick={() => setAutoPlayIndex(prev => Math.max(0, prev - 1))}
                    disabled={autoPlayIndex === 0}
                    className="p-1 rounded-lg hover:bg-white/20 disabled:opacity-40 cursor-pointer"
                    title="前の単語へ"
                  >
                    <SkipBack className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (!isAutoPaused && typeof window !== 'undefined' && 'speechSynthesis' in window) {
                        window.speechSynthesis.cancel();
                      }
                      setIsAutoPaused(prev => !prev);
                    }}
                    className="p-1 rounded-lg hover:bg-white/20 cursor-pointer"
                    title={isAutoPaused ? '再開' : '一時停止'}
                  >
                    {isAutoPaused ? <Play className="w-3.5 h-3.5 fill-current" /> : <Pause className="w-3.5 h-3.5 fill-current" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => setAutoPlayIndex(prev => Math.min(filteredWords.length - 1, prev + 1))}
                    disabled={autoPlayIndex >= filteredWords.length - 1}
                    className="p-1 rounded-lg hover:bg-white/20 disabled:opacity-40 cursor-pointer"
                    title="次の単語へ"
                  >
                    <SkipForward className="w-3.5 h-3.5" />
                  </button>
                  <span className="px-1.5 font-mono truncate max-w-[110px] sm:max-w-[180px]">
                    {currentAutoPlayWord ? `${stripWordMarkup(currentAutoPlayWord.word)} (${autoPlayIndex + 1}/${filteredWords.length})` : ''}
                  </span>
                  <button
                    type="button"
                    onClick={stopAutoPlay}
                    className="p-1 rounded-lg hover:bg-white/20 cursor-pointer"
                    title="停止"
                  >
                    <Square className="w-3 h-3 fill-current" />
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Collapsible Filter, Sort & Batch Actions Panel */}
          {isFilterOpen && (
            <div className="pt-3 border-t border-purple-100 dark:border-purple-900/50 space-y-3.5 animate-card-enter">
              {/* Row 1: Toggle Filters + Reset */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setOnlyUnmemorized(prev => !prev);
                      setDisplayLimit(viewMode === 'list' ? 150 : 80);
                    }}
                    className={`px-3 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
                      onlyUnmemorized
                        ? 'bg-gradient-to-r from-purple-500 to-violet-600 border-purple-500 text-white shadow-sm'
                        : 'bg-purple-50/80 dark:bg-[#251B3D] border-purple-200 dark:border-purple-800/60 text-[#3D2B5A] dark:text-purple-200 hover:border-purple-400'
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>未暗記のみ</span>
                    <span
                      className={`font-mono text-[11px] px-1.5 py-0.2 rounded-md ${
                        onlyUnmemorized
                          ? 'bg-white/20 text-white'
                          : 'bg-purple-200/70 dark:bg-purple-900/70 text-purple-800 dark:text-purple-300'
                      }`}
                    >
                      {partUnmemorizedCount}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setOnlyWithNotes(prev => !prev);
                      setDisplayLimit(viewMode === 'list' ? 150 : 80);
                    }}
                    className={`px-3 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
                      onlyWithNotes
                        ? 'bg-gradient-to-r from-purple-500 to-violet-600 border-purple-500 text-white shadow-sm'
                        : 'bg-purple-50/80 dark:bg-[#251B3D] border-purple-200 dark:border-purple-800/60 text-[#3D2B5A] dark:text-purple-200 hover:border-purple-400'
                    }`}
                  >
                    <PenLine className="w-3.5 h-3.5" />
                    <span>マイメモあり ({Object.keys(userNotes).length})</span>
                  </button>
                </div>

                {activeFilterCount > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedPart('all');
                      setOnlyUnmemorized(false);
                      setOnlyWithNotes(false);
                      setPosFilter('all');
                      setSortMode('id_asc');
                    }}
                    className="text-xs font-bold text-purple-700 dark:text-purple-300 hover:underline cursor-pointer"
                  >
                    条件をリセット
                  </button>
                )}
              </div>

              {/* Row 2: Part Filter */}
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                {[
                  { id: 'all', label: `すべて (${words.length})` },
                  ...LEAP_PARTS.map(p => ({ id: p.id, label: `${p.shortName} (${p.start}-${p.end})` })),
                  { id: 'bookmarked', label: `要復習 (${bookmarks.size})` },
                ].map(tab => {
                  const active = selectedPart === tab.id;
                  return (
                    <button
                      key={tab.id}
                      onClick={() => {
                        setSelectedPart(tab.id);
                        setDisplayLimit(viewMode === 'list' ? 150 : 80);
                      }}
                      className={`px-2.5 sm:px-3 py-1.5 rounded-xl text-[11px] sm:text-xs font-bold border transition cursor-pointer ${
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

              {/* Row 3: POS Filter + Sort Order */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-purple-100/80 dark:border-purple-900/40">
                <div className="space-y-1.5">
                  <div className="text-[11px] font-bold text-[#5D4B7A] dark:text-purple-300/80">品詞フィルター</div>
                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        { id: 'all', label: '全品詞' },
                        { id: 'verb', label: '動詞' },
                        { id: 'noun', label: '名詞' },
                        { id: 'adj', label: '形容詞' },
                        { id: 'other', label: '副詞・熟語他' },
                      ] as const
                    ).map(opt => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setPosFilter(opt.id)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                          posFilter === opt.id
                            ? 'bg-purple-600 border-purple-600 text-white'
                            : 'bg-purple-50/70 dark:bg-[#251B3D] border-purple-200 dark:border-purple-800/60 text-[#4B386B] dark:text-purple-200/85'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="text-[11px] font-bold text-[#5D4B7A] dark:text-purple-300/80 flex items-center gap-1">
                    <ArrowUpDown className="w-3 h-3" />
                    <span>並び替え</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        { id: 'id_asc', label: 'No.昇順' },
                        { id: 'id_desc', label: 'No.降順' },
                        { id: 'alpha', label: 'A→Z順' },
                        { id: 'random', label: 'シャッフル' },
                      ] as const
                    ).map(opt => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          if (opt.id === 'random') {
                            setShuffleSeed(s => s + 1);
                          }
                          setSortMode(opt.id);
                        }}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border inline-flex items-center gap-1 transition cursor-pointer ${
                          sortMode === opt.id
                            ? 'bg-purple-600 border-purple-600 text-white'
                            : 'bg-purple-50/70 dark:bg-[#251B3D] border-purple-200 dark:border-purple-800/60 text-[#4B386B] dark:text-purple-200/85'
                        }`}
                      >
                        {opt.id === 'random' && <Shuffle className="w-3 h-3" />}
                        <span>{opt.label}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Row 4: Bulk Learning Actions & CSV Export for Filtered Words */}
              <div className="pt-2 border-t border-purple-100/80 dark:border-purple-900/40 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    disabled={filteredWords.length === 0}
                    onClick={() => handleBulkMaster(true)}
                    className="px-2.5 py-1.5 rounded-lg border border-emerald-300 dark:border-emerald-700/70 bg-emerald-50/80 dark:bg-emerald-950/40 hover:bg-emerald-100 text-[11px] font-bold text-emerald-800 dark:text-emerald-200 flex items-center gap-1 disabled:opacity-40 cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>表示中({filteredWords.length})を暗記済</span>
                  </button>
                  <button
                    type="button"
                    disabled={filteredWords.length === 0}
                    onClick={() => handleBulkMaster(false)}
                    className="px-2.5 py-1.5 rounded-lg border border-purple-200 dark:border-purple-800/60 bg-purple-50/70 dark:bg-[#251B3D] hover:border-purple-400 text-[11px] font-bold text-[#4B386B] dark:text-purple-200 flex items-center gap-1 disabled:opacity-40 cursor-pointer"
                  >
                    <Circle className="w-3.5 h-3.5" />
                    <span>一括未暗記へ</span>
                  </button>
                  <button
                    type="button"
                    disabled={filteredWords.length === 0}
                    onClick={handleBulkBookmark}
                    className="px-2.5 py-1.5 rounded-lg border border-purple-200 dark:border-purple-800/60 bg-purple-50/70 dark:bg-[#251B3D] hover:border-purple-400 text-[11px] font-bold text-purple-700 dark:text-purple-300 flex items-center gap-1 disabled:opacity-40 cursor-pointer"
                  >
                    <Star className="w-3.5 h-3.5" />
                    <span>一括スター追加</span>
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={filteredWords.length === 0}
                    onClick={handleCopyFilteredCsv}
                    className="px-2.5 py-1.5 rounded-lg border border-purple-200 dark:border-purple-800/60 bg-white dark:bg-[#1E1533] hover:bg-purple-50 text-[11px] font-bold text-[#3D2B5A] dark:text-purple-200 flex items-center gap-1 disabled:opacity-40 cursor-pointer"
                    title="表示中の単語をCSV形式でコピー"
                  >
                    <Copy className="w-3.5 h-3.5 text-purple-500" />
                    <span>CSVコピー</span>
                  </button>
                  <button
                    type="button"
                    disabled={filteredWords.length === 0}
                    onClick={handleDownloadFilteredCsv}
                    className="px-2.5 py-1.5 rounded-lg border border-purple-200 dark:border-purple-800/60 bg-white dark:bg-[#1E1533] hover:bg-purple-50 text-[11px] font-bold text-[#3D2B5A] dark:text-purple-200 flex items-center gap-1 disabled:opacity-40 cursor-pointer"
                    title="表示中の単語をCSVファイルで保存"
                  >
                    <Download className="w-3.5 h-3.5 text-purple-500" />
                    <span>CSV保存</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Action Feedback Banner */}
          {actionToast && (
            <div className="px-3 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-700 text-xs font-bold text-emerald-800 dark:text-emerald-200 flex items-center gap-1.5 animate-card-enter">
              <Check className="w-4 h-4 shrink-0" />
              <span>{actionToast}</span>
            </div>
          )}

          {/* Compact Mastery Summary Line */}
          <div className="pt-2 border-t border-purple-100 dark:border-purple-900/40 flex items-center justify-between gap-3 text-[11px] sm:text-xs">
            <div className="flex items-center gap-2 font-medium text-[#4B386B] dark:text-purple-200/85 min-w-0 truncate">
              <span>
                結果: <strong className="font-mono text-[#241738] dark:text-white">{filteredWords.length}語</strong>
              </span>
              <span className="text-purple-300 dark:text-purple-700">·</span>
              <span>
                暗記率 <strong className="font-mono text-purple-700 dark:text-purple-300">{masteredRatio}%</strong>
              </span>
              {selectedPart !== 'all' && (
                <>
                  <span className="text-purple-300 dark:text-purple-700">·</span>
                  <span className="truncate font-bold text-purple-700 dark:text-purple-300">
                    {selectedPart === 'bookmarked' ? '要復習' : activePartDef?.shortName}
                  </span>
                </>
              )}
              {onlyUnmemorized && (
                <span className="font-bold text-violet-700 dark:text-purple-300 shrink-0">· 未暗記のみ</span>
              )}
            </div>

            <div className="w-24 sm:w-48 h-2 rounded-full bg-purple-100 dark:bg-purple-950/80 overflow-hidden shrink-0">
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
              const isPeeked = peekIds.has(w.id);
              const hideWord = concealMode === 'word' && !isPeeked;
              const hideMeaning = concealMode === 'meaning' && !isPeeked;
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
                    onClick={() => {
                      if (concealMode !== 'none' && !isPeeked) {
                        togglePeek(w.id);
                      } else {
                        setSelectedDetailWordId(w.id);
                      }
                    }}
                    className="px-3 sm:px-5 py-2.5 sm:py-3 grid grid-cols-1 sm:grid-cols-12 gap-2 sm:gap-3 items-center cursor-pointer"
                  >
                    <div className="sm:col-span-4 min-w-0 flex items-center justify-between sm:justify-start gap-2.5">
                      <span className="font-mono text-xs font-bold text-purple-700 dark:text-purple-400 w-10 shrink-0">
                        {w.id}
                      </span>
                      <div className="min-w-0 flex-1">
                        {hideWord ? (
                          <button
                            type="button"
                            onClick={e => {
                              e.stopPropagation();
                              togglePeek(w.id);
                            }}
                            className="relative inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl red-sheet-film text-white text-xs font-bold cursor-pointer shadow-xs overflow-hidden animate-red-sheet-enter hover:scale-[1.02] active:scale-[0.98] transition"
                            title="赤シートをスライドして英単語を表示"
                          >
                            <div className="absolute inset-0 red-sheet-sheen pointer-events-none" />
                            <Eye className="w-3.5 h-3.5 relative z-10" />
                            <span className="relative z-10">赤シート: 英単語</span>
                          </button>
                        ) : (
                          <>
                            <div className="flex items-baseline gap-2 min-w-0 flex-wrap">
                              <button
                                type="button"
                                onClick={e => {
                                  e.stopPropagation();
                                  setSelectedDetailWordId(w.id);
                                }}
                                title="タップして全画面で詳細を表示"
                                className="text-left font-extrabold text-sm sm:text-base text-[#241738] dark:text-white hover:text-purple-700 dark:hover:text-purple-300 transition truncate max-w-full cursor-pointer"
                              >
                                <RichBoldText text={w.word} />
                              </button>
                              <span className="font-ipa text-[11px] font-medium text-purple-600/90 dark:text-purple-300/85 truncate">
                                {getWordPhonetic(w)}
                              </span>
                            </div>
                            <div className="hidden sm:flex items-center gap-1 text-[10px] font-medium text-[#6D5B8A] dark:text-purple-300/70 truncate">
                              <Tag className="w-2.5 h-2.5 text-purple-500 shrink-0" />
                              <span className="truncate">{insights.topic}</span>
                            </div>
                          </>
                        )}
                      </div>
                      <span className="sm:hidden text-[10px] font-semibold text-[#5D4B7A] dark:text-purple-300/75 shrink-0">
                        {insights.topic}
                      </span>
                    </div>

                    <div className="sm:col-span-5 min-w-0 space-y-0.5 pl-12 sm:pl-0">
                      {hideMeaning ? (
                        <button
                          type="button"
                          onClick={e => {
                            e.stopPropagation();
                            togglePeek(w.id);
                          }}
                          className="relative inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl red-sheet-film text-white text-xs font-bold cursor-pointer shadow-xs overflow-hidden animate-red-sheet-enter hover:scale-[1.02] active:scale-[0.98] transition"
                          title="赤シートをスライドして意味を表示"
                        >
                          <div className="absolute inset-0 red-sheet-sheen pointer-events-none" />
                          <Eye className="w-3.5 h-3.5 relative z-10" />
                          <span className="relative z-10">赤シート: 意味</span>
                        </button>
                      ) : (
                        <>
                          <div className="text-xs sm:text-sm font-semibold text-[#362552] dark:text-purple-50 truncate">
                            <RichBoldText
                              text={primaryMeaning}
                              boldClassName="font-extrabold text-purple-800 dark:text-purple-300"
                            />
                          </div>
                          <div className="hidden sm:flex text-[11px] text-[#5D4B7A] dark:text-purple-200/70 truncate items-center gap-1">
                            <Lightbulb className="w-3 h-3 text-violet-500 shrink-0" />
                            <span className="truncate">{insights.memoryTip}</span>
                          </div>
                        </>
                      )}
                    </div>

                    <div className="sm:col-span-3 flex items-center justify-end gap-1" onClick={e => e.stopPropagation()}>
                      <button
                        type="button"
                        onClick={() => setSelectedDetailWordId(w.id)}
                        className="p-1.5 rounded-lg border border-purple-200 dark:border-purple-800/60 text-purple-700 dark:text-purple-300 hover:bg-purple-100/70 transition cursor-pointer"
                        title="全画面で詳細を見る"
                        aria-label="全画面表示"
                      >
                        <Maximize2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => speakWord(w.word)}
                        className="p-1.5 rounded-lg border border-purple-200 dark:border-purple-800/60 text-purple-700 dark:text-purple-300 hover:bg-purple-100/70 transition cursor-pointer"
                        title="発音"
                        aria-label="発音"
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
                        aria-label="要復習"
                      >
                        <Star className={`w-3.5 h-3.5 ${isBookmarked ? 'fill-current' : ''}`} />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleMastered(w.id)}
                        className={`p-1.5 sm:px-2.5 sm:py-1.5 rounded-lg border text-[11px] font-bold flex items-center gap-1 transition cursor-pointer ${
                          isMastered
                            ? 'bg-emerald-600 border-emerald-600 text-white'
                            : 'bg-white dark:bg-[#251B3D] border-purple-300 dark:border-purple-700 text-purple-700 dark:text-purple-300'
                        }`}
                        title={isMastered ? '暗記済' : '未暗記'}
                        aria-label="暗記状態切替"
                      >
                        {isMastered ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Circle className="w-3.5 h-3.5" />}
                        <span className="hidden sm:inline">{isMastered ? '暗記済' : '未暗記'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleListExpand(w.id)}
                        className="p-1.5 rounded-lg border border-purple-200 dark:border-purple-800/60 text-[#5D4B7A] dark:text-purple-300 hover:bg-purple-100/70 transition cursor-pointer"
                        title="詳細・備考を展開"
                        aria-label="展開"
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
                        isHidden={hideMeaning}
                        onReveal={() => togglePeek(w.id)}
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
              const isPeeked = peekIds.has(w.id);
              const hideWord = concealMode === 'word' && !isPeeked;
              const hideMeaning = concealMode === 'meaning' && !isPeeked;
              const insights = getWordInsights(w);
              const isEditingNote = editingNoteId === w.id;

              return (
                <div
                  key={w.id}
                  className={`relative rounded-2xl sm:rounded-3xl border p-4 sm:p-6 shadow-sm transition-all space-y-3 sm:space-y-4 overflow-hidden ${
                    isPop ? 'animate-pop-spring' : ''
                  } ${
                    isMastered
                      ? 'bg-emerald-50/45 dark:bg-[#172521]/65 border-emerald-300/80 dark:border-emerald-800/60'
                      : 'bg-white/95 dark:bg-[#1B142B]/95 border-purple-200/90 dark:border-purple-800/50 hover:border-purple-400 dark:hover:border-purple-500'
                  }`}
                >
                  <RpgFrameCorners />

                  <div className="relative z-10 flex flex-col sm:flex-row sm:items-start justify-between gap-2.5 sm:gap-3">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-[11px] sm:text-xs">
                        <span className="font-mono font-bold text-purple-700 dark:text-purple-400">
                          No. {w.id}
                        </span>
                        <span className="text-purple-300 dark:text-purple-700">·</span>
                        <span className="inline-flex items-center gap-1 font-bold text-[#5D4B7A] dark:text-purple-200/80">
                          <Tag className="w-3 h-3 text-purple-500" />
                          <span>{insights.topic}</span>
                        </span>
                        <span className="hidden sm:inline text-purple-300 dark:text-purple-700">·</span>
                        <span className="hidden sm:inline font-mono text-[11px] text-[#6D5B8A] dark:text-purple-300/70">
                          {insights.levelLabel}
                        </span>
                        {w.isCustomEdited && (
                          <span className="text-[11px] font-bold text-purple-700 dark:text-purple-300">
                            · 編集済
                          </span>
                        )}
                      </div>

                      {hideWord ? (
                        <button
                          type="button"
                          onClick={() => togglePeek(w.id)}
                          className="relative mt-1 inline-flex items-center gap-2 px-4 py-2.5 rounded-xl red-sheet-film text-white text-xs sm:text-sm font-bold cursor-pointer shadow-md overflow-hidden animate-red-sheet-enter hover:scale-[1.02] active:scale-[0.98] transition"
                          title="赤シートをスライドして英単語・発音記号を表示"
                        >
                          <div className="absolute inset-0 red-sheet-sheen pointer-events-none" />
                          <Eye className="w-4 h-4 relative z-10" />
                          <span className="relative z-10">赤シートで英単語を隠蔽中 (タップでスライド)</span>
                        </button>
                      ) : (
                        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                          <h2
                            onClick={() => setSelectedDetailWordId(w.id)}
                            title="タップして全画面で詳細を表示"
                            className="text-2xl sm:text-4xl font-extrabold text-[#241738] dark:text-white tracking-tight cursor-pointer hover:text-purple-700 dark:hover:text-purple-300 transition inline-block"
                          >
                            <RichBoldText
                              text={w.word}
                              boldClassName="font-black underline decoration-purple-400 decoration-2 underline-offset-4"
                            />
                          </h2>
                          <span className="font-ipa text-sm sm:text-base font-medium text-purple-700/90 dark:text-purple-300/90">
                            {getWordPhonetic(w)}
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setSelectedDetailWordId(w.id)}
                        className="p-2 rounded-xl border border-purple-200 dark:border-purple-800/60 bg-purple-50/70 dark:bg-[#251B3D] text-purple-700 dark:text-purple-300 hover:bg-purple-100 dark:hover:bg-purple-900/50 transition cursor-pointer"
                        title="画面いっぱいに表示"
                        aria-label="画面いっぱいに表示"
                      >
                        <Maximize2 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => speakWord(w.word)}
                        className="p-2 rounded-xl border border-purple-200 dark:border-purple-800/60 bg-purple-50/70 dark:bg-[#251B3D] text-purple-700 dark:text-purple-300 hover:bg-purple-100 dark:hover:bg-purple-900/50 transition cursor-pointer"
                        title="英語を発音"
                        aria-label="英語を発音"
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
                        aria-label="要復習スター"
                      >
                        <Star className={`w-4 h-4 ${isBookmarked ? 'fill-current' : ''}`} />
                      </button>

                      <button
                        type="button"
                        onClick={() => handleOpenNoteEditor(w.id)}
                        className="p-2 sm:px-3 sm:py-2 rounded-xl border border-purple-200 dark:border-purple-800/60 bg-purple-50/70 dark:bg-[#251B3D] text-xs font-bold text-[#4B386B] dark:text-purple-200 flex items-center gap-1.5 hover:border-purple-400 transition cursor-pointer"
                        title="マイメモ"
                        aria-label="マイメモ"
                      >
                        <PenLine className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-purple-500" />
                        <span className="hidden sm:inline">メモ</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleToggleMastered(w.id)}
                        className={`px-3 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
                          isMastered
                            ? 'bg-emerald-600 hover:bg-emerald-500 border-emerald-600 text-white shadow-xs'
                            : 'bg-white dark:bg-[#251B3D] border-purple-300 dark:border-purple-700 text-purple-700 dark:text-purple-300 hover:bg-purple-50 dark:hover:bg-purple-900/50'
                        }`}
                      >
                        {isMastered ? (
                          <>
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>暗記済</span>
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
                      isHidden={hideMeaning}
                      onReveal={() => togglePeek(w.id)}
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
          /* VIEW MODE 2: STANDARD (標準 — Lighter, smaller, multi-column quick-scan cards) */
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-3">
            {visibleWords.map(w => {
              const isBookmarked = bookmarks.has(w.id);
              const isMastered = mastered.has(w.id);
              const isPop = recentToggledId === w.id;
              const isPeeked = peekIds.has(w.id);
              const hideWord = concealMode === 'word' && !isPeeked;
              const hideMeaning = concealMode === 'meaning' && !isPeeked;
              const entries = parseWordEntries(w);
              const shownEntries = entries.slice(0, 2);
              const extraCount = entries.length - shownEntries.length;

              return (
                <div
                  key={w.id}
                  onClick={() => {
                    if (concealMode !== 'none' && !isPeeked) {
                      togglePeek(w.id);
                    } else {
                      setSelectedDetailWordId(w.id);
                    }
                  }}
                  className={`rounded-2xl border p-3 sm:p-3.5 shadow-xs transition-all flex flex-col justify-between gap-2 cursor-pointer ${
                    isPop ? 'animate-pop-spring' : ''
                  } ${
                    isMastered
                      ? 'bg-emerald-50/45 dark:bg-[#172521]/65 border-emerald-300/80 dark:border-emerald-800/60'
                      : 'bg-white/95 dark:bg-[#1B142B]/95 border-purple-200/90 dark:border-purple-800/50 hover:border-purple-400 dark:hover:border-purple-500'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[11px] font-mono font-bold text-purple-700 dark:text-purple-400 leading-none">
                          No. {w.id}
                        </span>
                        {userNotes[w.id] && (
                          <PenLine className="w-3 h-3 text-purple-500 shrink-0" />
                        )}
                      </div>
                      {hideWord ? (
                        <div className="relative mt-1.5 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl red-sheet-film text-white text-xs font-bold shadow-xs overflow-hidden animate-red-sheet-enter">
                          <div className="absolute inset-0 red-sheet-sheen pointer-events-none" />
                          <Eye className="w-3.5 h-3.5 relative z-10" />
                          <span className="relative z-10">赤シート: 英単語</span>
                        </div>
                      ) : (
                        <>
                          <h2 className="text-lg sm:text-xl font-extrabold text-[#241738] dark:text-white tracking-tight mt-1 truncate">
                            <RichBoldText
                              text={w.word}
                              boldClassName="font-black underline decoration-purple-400 decoration-2 underline-offset-2"
                            />
                          </h2>
                          <div className="font-ipa text-[11px] sm:text-xs font-medium text-purple-600/90 dark:text-purple-300/85 truncate">
                            {getWordPhonetic(w)}
                          </div>
                        </>
                      )}
                    </div>

                    <div className="flex items-center gap-1 shrink-0" onClick={e => e.stopPropagation()}>
                      <button
                        type="button"
                        onClick={() => speakWord(w.word)}
                        className="p-1.5 rounded-lg border border-purple-200 dark:border-purple-800/60 bg-purple-50/70 dark:bg-[#251B3D] text-purple-700 dark:text-purple-300 hover:bg-purple-100 transition cursor-pointer"
                        title="英語を発音"
                        aria-label="英語を発音"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => handleToggleBookmark(w.id)}
                        className={`p-1.5 rounded-lg border transition cursor-pointer ${
                          isBookmarked
                            ? 'bg-purple-100 dark:bg-purple-900/50 border-purple-400 text-purple-600 dark:text-purple-300'
                            : 'border-purple-200 dark:border-purple-800/60 text-purple-400 dark:text-purple-600 hover:text-purple-500'
                        }`}
                        title="要復習スター"
                        aria-label="要復習スター"
                      >
                        <Star className={`w-3.5 h-3.5 ${isBookmarked ? 'fill-current' : ''}`} />
                      </button>

                      <button
                        type="button"
                        onClick={() => handleToggleMastered(w.id)}
                        className={`p-1.5 rounded-lg border transition cursor-pointer ${
                          isMastered
                            ? 'bg-emerald-600 hover:bg-emerald-500 border-emerald-600 text-white'
                            : 'bg-white dark:bg-[#251B3D] border-purple-300 dark:border-purple-700 text-purple-700 dark:text-purple-300 hover:bg-purple-50'
                        }`}
                        title={isMastered ? '暗記済み（クリックで解除）' : '暗記済みにする'}
                        aria-label="暗記状態切替"
                      >
                        {isMastered ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Circle className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>

                  {/* Concise Meanings Only (Respects Red-Sheet Meaning Conceal) */}
                  <div className="space-y-1 pt-1 border-t border-purple-100/90 dark:border-purple-900/40">
                    {hideMeaning ? (
                      <div className="relative py-2.5 px-3 rounded-xl red-sheet-film text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-xs overflow-hidden animate-red-sheet-enter">
                        <div className="absolute inset-0 red-sheet-sheen pointer-events-none" />
                        <Eye className="w-3.5 h-3.5 relative z-10" />
                        <span className="relative z-10">赤シートで意味を隠蔽中 (タップでスライド)</span>
                      </div>
                    ) : (
                      <>
                        {shownEntries.map(entry => (
                          <div key={entry.index} className="flex items-start gap-1.5 text-xs text-[#362552] dark:text-purple-100 leading-snug">
                            {entry.circledNum && (
                              <span className="shrink-0 font-bold text-purple-600 dark:text-purple-400">
                                {entry.circledNum}
                              </span>
                            )}
                            <span className="line-clamp-2 font-medium">
                              {entry.posTag && (
                                <span className="text-[10px] font-mono font-bold text-purple-700 dark:text-purple-300 mr-1">
                                  {entry.posTag}
                                </span>
                              )}
                              <RichBoldText
                                text={entry.meaningText}
                                boldClassName="font-extrabold text-purple-900 dark:text-purple-200"
                              />
                            </span>
                          </div>
                        ))}
                        {extraCount > 0 && (
                          <div className="text-[10px] font-semibold text-purple-600 dark:text-purple-400">
                            +{extraCount} 件の意味（タップで詳細）
                          </div>
                        )}
                      </>
                    )}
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
