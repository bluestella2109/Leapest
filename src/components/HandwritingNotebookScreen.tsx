import React, { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Search,
  Volume2,
  Star,
  Sun,
  Moon,
  Menu,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Columns2,
  Maximize2,
  CheckCircle2,
  Circle,
  Triangle,
  X,
  Sparkles,
  Trash2,
  NotebookPen,
  Layers,
  Zap,
  Send,
  ScanText,
  BarChart3,
  BookCheck,
  Wand2,
} from 'lucide-react';
import {
  WordItem,
  GrammarSentenceItem,
  StudyDataset,
  ThemeMode,
  WordStatus,
  getPartsForDataset,
} from '../types';
import { parseWordEntries, stripWordMarkup } from '../utils/wordFormat';
import { getWordPhonetic } from '../utils/phonetics';
import { speakWord } from '../utils/audio';
import {
  getMasteredWords,
  getVagueWords,
  getWordBookmarks,
  getWordMissCounts,
  setWordStatus,
  toggleWordBookmark,
  isWeakWord,
} from '../utils/wordbook';
import {
  PenSettings,
  HandwritingStroke,
  RULING_HEIGHT_PX,
  loadPenSettings,
  savePenSettings,
  loadNotebookEntry,
  saveNotebookEntry,
  getSavedNotebookItemIds,
  clearNotebookDataset,
} from '../utils/handwritingStorage';
import {
  HandwritingRecognitionResult,
  buildRulingRows,
  evaluateHandwritingAgainstTarget,
  recognizeHandwriting,
} from '../utils/handwritingRecognizer';
import {
  AiOcrResult,
  buildHybridVerdict,
  recognizeWithAiOcr,
} from '../utils/handwritingAiOcr';
import {
  BuiltInOcrResult,
  recognizeWithBuiltInOcr,
} from '../utils/handwritingTesseractOcr';
import {
  TrOcrResult,
  recognizeWithTrOcr,
} from '../utils/handwritingTrOcr';
import {
  buildHandwritingDictionaryIndex,
  getDictionaryAssistedText,
} from '../utils/handwritingDictionary';
import { submitLearnerWordSamples } from '../utils/handwritingSheets';
import { HandwritingPad, HandwritingPenToolbar } from './HandwritingPad';
import { HandwritingEngineBreakdown } from './HandwritingEngineBreakdown';
import { HandwritingInlineCorrectionBar } from './HandwritingInlineCorrectionBar';
import { HandwritingAnalyticsPanel } from './HandwritingAnalyticsPanel';
import { LearnerHandwritingCollectModal } from './LearnerHandwritingCollectModal';

function datasetLabel(ds: StudyDataset): string {
  if (ds === 'idioms') return '英熟語';
  if (ds === 'syntax') return '英語構文';
  return '英単語';
}

interface HandwritingNotebookScreenProps {
  words: WordItem[];
  idioms?: WordItem[];
  syntaxItems?: WordItem[];
  grammarItems?: GrammarSentenceItem[];
  initialDataset?: StudyDataset;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onBackToHome: () => void;
  onOpenMenu?: () => void;
  onMasteryChanged?: () => void;
}

type NotebookLayout = 'list' | 'focus';
type NotebookFilter = 'all' | 'unmemorized' | 'weak' | 'bookmarked' | 'noted';

const ITEMS_PER_PAGE = 8;

function getPrimaryMeaning(item: WordItem): string {
  const entries = parseWordEntries(item);
  if (entries.length === 0) return stripWordMarkup(item.meaning);
  const first = entries[0];
  return stripWordMarkup(`${first.posTag ? `${first.posTag} ` : ''}${first.meaningText}`);
}

function getAllMeaningsShort(item: WordItem): string {
  const entries = parseWordEntries(item);
  if (entries.length === 0) return stripWordMarkup(item.meaning);
  return entries
    .slice(0, 3)
    .map(e => stripWordMarkup(`${e.posTag ? `${e.posTag} ` : ''}${e.meaningText}`))
    .join(' ／ ');
}

function getCleanWritableWord(item: WordItem): string {
  return stripWordMarkup(item.word)
    .replace(/[～〜~]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

interface NotebookRowProps {
  item: WordItem;
  dataset: StudyDataset;
  penSettings: PenSettings;
  isDark: boolean;
  hideWord: boolean;
  hideMeaning: boolean;
  status: WordStatus;
  bookmarked: boolean;
  onStatusChange: (id: number, status: WordStatus) => void;
  onToggleBookmark: (id: number) => void;
  onFocusItem: (item: WordItem) => void;
  onHasStrokeChange: (id: number, hasStrokes: boolean) => void;
}

const NotebookSpreadRow: React.FC<NotebookRowProps> = React.memo(
  ({
    item,
    dataset,
    penSettings,
    isDark,
    hideWord,
    hideMeaning,
    status,
    bookmarked,
    onStatusChange,
    onToggleBookmark,
    onFocusItem,
    onHasStrokeChange,
  }) => {
    const saved = useMemo(() => loadNotebookEntry(dataset, item.id), [dataset, item.id]);
    const [strokes, setStrokes] = useState<HandwritingStroke[]>(() => saved?.strokes ?? []);
    const metaRef = useRef<{ width: number; height: number; rowHeight?: number; rowCount: number }>({
      width: saved?.canvasWidth ?? 520,
      height: saved?.canvasHeight ?? 152,
      rowHeight: saved?.rowHeight,
      rowCount: saved?.rowCount ?? 2,
    });
    const [sourceMeta, setSourceMeta] = useState<{
      rowHeight?: number;
      canvasHeight?: number;
      rowCount?: number;
    }>({
      rowHeight: saved?.rowHeight,
      canvasHeight: saved?.canvasHeight,
      rowCount: saved?.rowCount,
    });
    const [recognized, setRecognized] = useState<HandwritingRecognitionResult | null>(null);
    const [peekWord, setPeekWord] = useState(false);
    const [peekMeaning, setPeekMeaning] = useState(false);

    const saveTimerRef = useRef<number | null>(null);
    const cleanWord = useMemo(() => getCleanWritableWord(item), [item]);
    const phonetic = useMemo(
      () => (dataset === 'words' ? getWordPhonetic(item) : ''),
      [dataset, item]
    );
    const primaryMeaning = useMemo(() => getPrimaryMeaning(item), [item]);

    useEffect(() => {
      const entry = loadNotebookEntry(dataset, item.id);
      setStrokes(entry?.strokes ?? []);
      metaRef.current = {
        width: entry?.canvasWidth ?? 520,
        height: entry?.canvasHeight ?? 152,
        rowHeight: entry?.rowHeight,
        rowCount: entry?.rowCount ?? 2,
      };
      setSourceMeta({
        rowHeight: entry?.rowHeight,
        canvasHeight: entry?.canvasHeight,
        rowCount: entry?.rowCount,
      });
      setRecognized(null);
      setPeekWord(false);
      setPeekMeaning(false);
    }, [dataset, item.id]);

    const handleStrokesChange = useCallback(
      (next: HandwritingStroke[]) => {
        setStrokes(next);
        onHasStrokeChange(item.id, next.length > 0);
        if (next.length === 0) {
          setSourceMeta({});
          metaRef.current.rowHeight = undefined;
        }
        if (saveTimerRef.current !== null) window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = window.setTimeout(() => {
          saveNotebookEntry(dataset, item.id, {
            strokes: next,
            canvasWidth: metaRef.current.width,
            canvasHeight: metaRef.current.height,
            rowHeight: metaRef.current.rowHeight,
            rowCount: 2,
          });
        }, 220);
      },
      [dataset, item.id, onHasStrokeChange]
    );

    useEffect(() => {
      return () => {
        if (saveTimerRef.current !== null) window.clearTimeout(saveTimerRef.current);
      };
    }, []);

    const handleCommitMetadata = useCallback(
      (meta: { width: number; height: number; rowHeight: number }) => {
        metaRef.current = {
          width: meta.width,
          height: meta.height,
          rowHeight: meta.rowHeight,
          rowCount: 2,
        };
        setSourceMeta({
          rowHeight: meta.rowHeight,
          canvasHeight: meta.height,
          rowCount: 2,
        });
      },
      []
    );

    const evaluation = useMemo(() => {
      if (!recognized || !recognized.text || !cleanWord) return null;
      return evaluateHandwritingAgainstTarget(recognized, cleanWord);
    }, [recognized, cleanWord]);

    const showWordText = !hideWord || peekWord;
    const showMeaningText = !hideMeaning || peekMeaning;

    return (
      <div className="grid grid-cols-1 md:grid-cols-[minmax(250px,36%)_1fr] border-b border-[#C9A45C]/35 dark:border-purple-900/60 bg-white/95 dark:bg-[#191228]/95 last:border-b-0">
        {/* Left Notebook Page: English Word + Meaning */}
        <div className="p-3.5 sm:p-4 md:border-r-2 md:border-rose-300/65 dark:md:border-rose-500/35 flex flex-col justify-between gap-2.5">
          <div className="space-y-1.5 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="font-mono text-[11px] font-bold text-[#8C6D32] dark:text-[#E4C988] tabular-nums">
                  #{item.id}
                </span>
              </div>

              <div className="flex items-center gap-0.5 shrink-0">
                <button
                  type="button"
                  onClick={() => speakWord(item.word)}
                  title="発音を聞く"
                  aria-label="発音を聞く"
                  className="p-1.5 rounded-lg text-purple-600 dark:text-purple-300 hover:bg-purple-100 dark:hover:bg-purple-900/50 transition cursor-pointer"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onToggleBookmark(item.id)}
                  title="ブックマーク"
                  aria-label="ブックマーク"
                  className={`p-1.5 rounded-lg transition cursor-pointer ${
                    bookmarked
                      ? 'text-[#C9A45C]'
                      : 'text-purple-300 dark:text-purple-700 hover:text-[#C9A45C]'
                  }`}
                >
                  <Star className={`w-3.5 h-3.5 ${bookmarked ? 'fill-current' : ''}`} />
                </button>
                <button
                  type="button"
                  onClick={() => onFocusItem(item)}
                  title="1語集中モードで大きく書く"
                  aria-label="1語集中モードで開く"
                  className="p-1.5 rounded-lg text-[#5D4B7A] dark:text-purple-300 hover:bg-purple-100 dark:hover:bg-purple-900/50 transition cursor-pointer"
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Word Headline */}
            <button
              type="button"
              onClick={() => hideWord && setPeekWord(v => !v)}
              className={`text-left block w-full ${hideWord ? 'cursor-pointer' : 'cursor-default'}`}
            >
              <div
                className={`text-lg sm:text-xl font-extrabold tracking-tight leading-snug break-words transition ${
                  showWordText
                    ? 'text-[#241738] dark:text-white'
                    : 'bg-purple-200/85 dark:bg-purple-900/60 text-transparent rounded-lg px-2 py-0.5 select-none'
                }`}
              >
                {stripWordMarkup(item.word)}
              </div>
            </button>

            {phonetic && showWordText && (
              <div className="font-ipa text-[11px] text-purple-700/80 dark:text-purple-300/80">
                {phonetic}
              </div>
            )}

            {/* Meaning */}
            <button
              type="button"
              onClick={() => hideMeaning && setPeekMeaning(v => !v)}
              className={`text-left block w-full ${hideMeaning ? 'cursor-pointer' : 'cursor-default'}`}
            >
              <div
                className={`text-xs sm:text-sm font-medium leading-relaxed transition ${
                  showMeaningText
                    ? 'text-[#4B386B] dark:text-purple-100/90'
                    : 'bg-rose-200/80 dark:bg-rose-900/40 text-transparent rounded-lg px-2 py-0.5 select-none'
                }`}
              >
                {primaryMeaning}
              </div>
            </button>
          </div>

          {/* Bottom row controls: Status + Instant Recognition Readout */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="inline-flex items-center rounded-lg border border-purple-200/80 dark:border-purple-800/60 overflow-hidden bg-purple-50/40 dark:bg-[#221836]">
              {(
                [
                  { id: 'unmemorized', icon: X, activeCls: 'bg-rose-600 text-white', label: '未暗記' },
                  { id: 'vague', icon: Triangle, activeCls: 'bg-amber-500 text-white', label: '微妙' },
                  { id: 'mastered', icon: Circle, activeCls: 'bg-emerald-600 text-white', label: '習得' },
                ] as const
              ).map(btn => {
                const Icon = btn.icon;
                const active = status === btn.id;
                return (
                  <button
                    key={btn.id}
                    type="button"
                    onClick={() => onStatusChange(item.id, btn.id)}
                    title={btn.label}
                    aria-label={btn.label}
                    className={`p-1.5 transition cursor-pointer ${
                      active
                        ? btn.activeCls
                        : 'text-[#6D5B8A] dark:text-purple-300/70 hover:bg-purple-100/70 dark:hover:bg-purple-900/40'
                    }`}
                  >
                    <Icon className="w-3 h-3" />
                  </button>
                );
              })}
            </div>

            {recognized && recognized.hasStrokes && (
              <div
                className={`text-[11px] font-bold flex items-center gap-1 font-mono ${
                  evaluation && (evaluation.isExactMatch || evaluation.isCandidateMatch)
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-[#6D5B8A] dark:text-purple-200'
                }`}
              >
                {evaluation && (evaluation.isExactMatch || evaluation.isCandidateMatch) && (
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                )}
                <span className="truncate max-w-[140px]" title={recognized.text || ''}>
                  判定: 「{recognized.text || '?'}」
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Right Notebook Page: English 4-Line Handwriting Field */}
        <div className="p-2.5 sm:p-3 bg-[#FFFBF2]/70 dark:bg-[#140F22]/75 flex flex-col justify-center">
          <HandwritingPad
            strokes={strokes}
            onStrokesChange={handleStrokesChange}
            penSettings={penSettings}
            isDark={isDark}
            rowCount={2}
            ghostText={cleanWord}
            showToolbar={false}
            sourceRowHeight={sourceMeta.rowHeight}
            sourceCanvasHeight={sourceMeta.canvasHeight}
            sourceRowCount={sourceMeta.rowCount}
            onCommitMetadata={handleCommitMetadata}
            onRecognized={setRecognized}
            allowPunctuation={dataset !== 'words'}
            placeholder="4本線に書いて練習"
          />
        </div>
      </div>
    );
  }
);

NotebookSpreadRow.displayName = 'NotebookSpreadRow';

export const HandwritingNotebookScreen: React.FC<HandwritingNotebookScreenProps> = ({
  words,
  idioms = [],
  syntaxItems = [],
  grammarItems = [],
  initialDataset = 'words',
  theme,
  onToggleTheme,
  onBackToHome,
  onOpenMenu,
  onMasteryChanged,
}) => {
  const isDark = theme === 'dark';

  const [dataset, setDataset] = useState<StudyDataset>(initialDataset);
  const [layout, setLayout] = useState<NotebookLayout>('list');
  const [filter, setFilter] = useState<NotebookFilter>('all');
  const [selectedPart, setSelectedPart] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(0);

  const [hideWord, setHideWord] = useState(false);
  const [hideMeaning, setHideMeaning] = useState(false);

  const [penSettings, setPenSettings] = useState<PenSettings>(() => loadPenSettings());
  const updatePenSettings = useCallback((next: PenSettings) => {
    setPenSettings(next);
    savePenSettings(next);
  }, []);

  // Track mastery & saved strokes
  const [masteredIds, setMasteredIds] = useState<Set<number>>(() => getMasteredWords(initialDataset));
  const [vagueIds, setVagueIds] = useState<Set<number>>(() => getVagueWords(initialDataset));
  const [bookmarkIds, setBookmarkIds] = useState<Set<number>>(() => getWordBookmarks(initialDataset));
  const [missCounts, setMissCounts] = useState<Record<number, number>>(() =>
    getWordMissCounts(initialDataset)
  );
  const [notedIds, setNotedIds] = useState<Set<number>>(() =>
    getSavedNotebookItemIds(initialDataset)
  );

  const refreshState = useCallback((ds: StudyDataset) => {
    setMasteredIds(getMasteredWords(ds));
    setVagueIds(getVagueWords(ds));
    setBookmarkIds(getWordBookmarks(ds));
    setMissCounts(getWordMissCounts(ds));
    setNotedIds(getSavedNotebookItemIds(ds));
  }, []);

  useEffect(() => {
    refreshState(dataset);
    setSelectedPart('all');
    setPage(0);
    setFocusItemId(null);
  }, [dataset, refreshState]);

  const activeItems = useMemo(() => {
    if (dataset === 'idioms') return idioms;
    if (dataset === 'syntax') return syntaxItems;
    return words;
  }, [dataset, words, idioms, syntaxItems]);

  const parts = useMemo(() => getPartsForDataset(dataset), [dataset]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return activeItems.filter(item => {
      if (selectedPart !== 'all') {
        const partDef = parts.find(p => p.id === selectedPart);
        if (partDef && (item.id < partDef.start || item.id > partDef.end)) return false;
      }
      if (filter === 'unmemorized' && masteredIds.has(item.id)) return false;
      if (filter === 'bookmarked' && !bookmarkIds.has(item.id)) return false;
      if (filter === 'noted' && !notedIds.has(item.id)) return false;
      if (filter === 'weak') {
        if (!isWeakWord(item.id, vagueIds, missCounts, masteredIds, dataset)) {
          return false;
        }
      }
      if (q) {
        const hay = `${stripWordMarkup(item.word)} ${stripWordMarkup(item.meaning)} ${item.id}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    activeItems,
    selectedPart,
    parts,
    filter,
    masteredIds,
    vagueIds,
    bookmarkIds,
    notedIds,
    missCounts,
    searchQuery,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredItems.length / ITEMS_PER_PAGE));
  const safePage = Math.min(page, totalPages - 1);
  const pageItems = useMemo(
    () => filteredItems.slice(safePage * ITEMS_PER_PAGE, (safePage + 1) * ITEMS_PER_PAGE),
    [filteredItems, safePage]
  );

  // Focus mode state
  const [focusItemId, setFocusItemId] = useState<number | null>(null);
  const focusIndex = useMemo(() => {
    if (filteredItems.length === 0) return -1;
    if (focusItemId === null) return 0;
    const idx = filteredItems.findIndex(i => i.id === focusItemId);
    return idx >= 0 ? idx : 0;
  }, [filteredItems, focusItemId]);
  const focusItem = focusIndex >= 0 ? filteredItems[focusIndex] : null;

  const [focusStrokes, setFocusStrokes] = useState<HandwritingStroke[]>([]);
  const [focusRowCount, setFocusRowCount] = useState<number>(4);
  const focusMetaRef = useRef<{ width: number; height: number; rowHeight?: number; rowCount: number }>({
    width: 560,
    height: 312,
    rowHeight: undefined,
    rowCount: 4,
  });
  const [focusSavedMeta, setFocusSavedMeta] = useState<{
    rowHeight?: number;
    canvasHeight?: number;
    rowCount?: number;
  }>({});
  const [focusRecognition, setFocusRecognition] = useState<HandwritingRecognitionResult | null>(null);
  const [focusAiOcr, setFocusAiOcr] = useState<AiOcrResult | null>(null);
  const [focusAiOcrLoading, setFocusAiOcrLoading] = useState(false);
  const [focusAiOcrError, setFocusAiOcrError] = useState<string | null>(null);
  const [focusBuiltInOcr, setFocusBuiltInOcr] = useState<BuiltInOcrResult | null>(null);
  const [focusBuiltInOcrLoading, setFocusBuiltInOcrLoading] = useState(false);
  const [focusBuiltInOcrError, setFocusBuiltInOcrError] = useState<string | null>(null);
  const [focusBuiltInOcrStatus, setFocusBuiltInOcrStatus] = useState<string | null>(null);
  const [focusTrOcr, setFocusTrOcr] = useState<TrOcrResult | null>(null);
  const [focusTrOcrLoading, setFocusTrOcrLoading] = useState(false);
  const [focusTrOcrError, setFocusTrOcrError] = useState<string | null>(null);
  const [focusTrOcrStatus, setFocusTrOcrStatus] = useState<string | null>(null);
  const [ocrQuality, setOcrQuality] = useState<'best' | 'fast'>('best');
  const [useDictionary, setUseDictionary] = useState<boolean>(true);
  const [showAnalyticsPanel, setShowAnalyticsPanel] = useState<boolean>(false);
  const [showFocusExample, setShowFocusExample] = useState<boolean>(true);
  const focusSaveTimerRef = useRef<number | null>(null);

  const dictionaryIndex = useMemo(() => {
    const allWords = [
      ...words.map(w => stripWordMarkup(w.word)),
      ...(idioms || []).map(w => stripWordMarkup(w.word)),
      ...(syntaxItems || []).map(w => stripWordMarkup(w.word)),
    ];
    return buildHandwritingDictionaryIndex(allWords);
  }, [words, idioms, syntaxItems]);

  useEffect(() => {
    if (!focusItem || layout !== 'focus') return;
    const saved = loadNotebookEntry(dataset, focusItem.id);
    setFocusStrokes(saved?.strokes ?? []);
    const rc = saved?.rowCount && saved.rowCount >= 2 ? saved.rowCount : 4;
    setFocusRowCount(rc);
    focusMetaRef.current = {
      width: saved?.canvasWidth ?? 560,
      height: saved?.canvasHeight ?? 312,
      rowHeight: saved?.rowHeight,
      rowCount: rc,
    };
    setFocusSavedMeta({
      rowHeight: saved?.rowHeight,
      canvasHeight: saved?.canvasHeight,
      rowCount: saved?.rowCount,
    });
    setFocusRecognition(null);
    setFocusAiOcr(null);
    setFocusAiOcrError(null);
    setFocusBuiltInOcr(null);
    setFocusBuiltInOcrError(null);
    setFocusBuiltInOcrStatus(null);
    setFocusTrOcr(null);
    setFocusTrOcrError(null);
    setFocusTrOcrStatus(null);
  }, [dataset, focusItem, layout]);

  const handleFocusStrokesChange = useCallback(
    (next: HandwritingStroke[]) => {
      if (!focusItem) return;
      setFocusStrokes(next);
      if (next.length === 0) {
        setFocusSavedMeta({});
        focusMetaRef.current.rowHeight = undefined;
        setFocusBuiltInOcr(null);
        setFocusBuiltInOcrError(null);
        setFocusBuiltInOcrStatus(null);
        setFocusTrOcr(null);
        setFocusTrOcrError(null);
        setFocusTrOcrStatus(null);
      }
      setNotedIds(prev => {
        const copy = new Set(prev);
        if (next.length > 0) copy.add(focusItem.id);
        else copy.delete(focusItem.id);
        return copy;
      });
      if (focusSaveTimerRef.current !== null) window.clearTimeout(focusSaveTimerRef.current);
      focusSaveTimerRef.current = window.setTimeout(() => {
        saveNotebookEntry(dataset, focusItem.id, {
          strokes: next,
          canvasWidth: focusMetaRef.current.width,
          canvasHeight: focusMetaRef.current.height,
          rowHeight: focusMetaRef.current.rowHeight,
          rowCount: focusRowCount,
        });
      }, 220);
    },
    [dataset, focusItem, focusRowCount]
  );

  const handleFocusCommitMetadata = useCallback(
    (meta: { width: number; height: number; rowHeight: number }) => {
      focusMetaRef.current = {
        width: meta.width,
        height: meta.height,
        rowHeight: meta.rowHeight,
        rowCount: focusRowCount,
      };
      setFocusSavedMeta({
        rowHeight: meta.rowHeight,
        canvasHeight: meta.height,
        rowCount: focusRowCount,
      });
    },
    [focusRowCount]
  );

  useEffect(() => {
    return () => {
      if (focusSaveTimerRef.current !== null) window.clearTimeout(focusSaveTimerRef.current);
    };
  }, []);

  const handleHasStrokeChange = useCallback((id: number, hasStrokes: boolean) => {
    setNotedIds(prev => {
      if (hasStrokes === prev.has(id)) return prev;
      const copy = new Set(prev);
      if (hasStrokes) copy.add(id);
      else copy.delete(id);
      return copy;
    });
  }, []);

  const handleStatusChange = useCallback(
    (id: number, status: WordStatus) => {
      setWordStatus(id, status, { incrementMissIfUnmemorized: false }, dataset);
      setMasteredIds(getMasteredWords(dataset));
      setVagueIds(getVagueWords(dataset));
      onMasteryChanged?.();
    },
    [dataset, onMasteryChanged]
  );

  const handleToggleBookmark = useCallback(
    (id: number) => {
      toggleWordBookmark(id, dataset);
      setBookmarkIds(getWordBookmarks(dataset));
      onMasteryChanged?.();
    },
    [dataset, onMasteryChanged]
  );

  const getStatusForId = useCallback(
    (id: number): WordStatus => {
      if (masteredIds.has(id)) return 'mastered';
      if (vagueIds.has(id)) return 'vague';
      return 'unmemorized';
    },
    [masteredIds, vagueIds]
  );

  const handleFocusItem = useCallback((item: WordItem) => {
    setFocusItemId(item.id);
    setLayout('focus');
  }, []);

  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const handleClearAllNotes = () => {
    clearNotebookDataset(dataset);
    setNotedIds(new Set());
    setFocusStrokes([]);
    setConfirmClearAll(false);
    // Force rows to re-read empty storage
    setPage(p => p);
    refreshState(dataset);
    setClearVersion(v => v + 1);
  };
  const [clearVersion, setClearVersion] = useState(0);
  const [isCollectModalOpen, setIsCollectModalOpen] = useState(false);
  const [focusSendStatus, setFocusSendStatus] = useState<string | null>(null);
  const [focusIsSending, setFocusIsSending] = useState(false);
  const [showFocusDebugOverlay, setShowFocusDebugOverlay] = useState(false);

  useEffect(() => {
    setFocusSendStatus(null);
  }, [dataset, focusItem?.id]);

  const handleSendFocusWordToSheet = useCallback(async () => {
    if (!focusItem || focusStrokes.length === 0 || focusIsSending) return;
    const expectedWord = getCleanWritableWord(focusItem);
    const effectiveRowH = focusSavedMeta.rowHeight || RULING_HEIGHT_PX[penSettings.rulingSpacing];
    const effectiveRows = buildRulingRows(focusRowCount, effectiveRowH, 4);
    setFocusIsSending(true);
    try {
      const res = await submitLearnerWordSamples(focusStrokes, effectiveRows, expectedWord);
      if (!res.matched) {
        setFocusSendStatus(
          `文字区切り不一致のため未送信（認識${res.clusterCount}文字 / 正解${res.expectedCount}文字）`
        );
      } else if (res.remaining === 0) {
        setFocusSendStatus(
          `シートへ ${res.extractedCount}文字送信しました（累計 ${res.totalContributed}文字）`
        );
      } else {
        setFocusSendStatus(
          `${res.extractedCount}文字を送信待ちに追加しました（残り ${res.remaining}件）`
        );
      }
    } catch {
      setFocusSendStatus('送信に失敗しました（通信状況を確認してください）');
    } finally {
      setFocusIsSending(false);
    }
  }, [focusItem, focusStrokes, focusIsSending, focusSavedMeta.rowHeight, focusRowCount, penSettings.rulingSpacing]);

  const handleRunFocusAiOcr = useCallback(async () => {
    if (focusStrokes.length === 0 || focusAiOcrLoading) return;
    setFocusAiOcrLoading(true);
    setFocusAiOcrError(null);
    try {
      const effectiveRows = buildRulingRows(
        focusRowCount,
        focusSavedMeta.rowHeight || RULING_HEIGHT_PX[penSettings.rulingSpacing],
        4
      );
      const res = await recognizeWithAiOcr(focusStrokes, {
        mode: 'text',
        rows: effectiveRows,
        allowPunctuation: dataset !== 'words',
        useDictionary,
        localText: focusRecognition?.text,
      });
      setFocusAiOcr(res);
    } catch (err) {
      setFocusAiOcrError(err instanceof Error ? err.message : 'AI-OCR判定に失敗しました');
    } finally {
      setFocusAiOcrLoading(false);
    }
  }, [focusStrokes, focusAiOcrLoading, focusRowCount, focusSavedMeta.rowHeight, penSettings.rulingSpacing, dataset, useDictionary, focusRecognition?.text]);

  const handleRunFocusBuiltInOcr = useCallback(async () => {
    if (focusStrokes.length === 0 || focusBuiltInOcrLoading) return;
    setFocusBuiltInOcrLoading(true);
    setFocusBuiltInOcrError(null);
    setFocusBuiltInOcrStatus(ocrQuality === 'best' ? '高精度OCR準備中...' : '標準OCR準備中...');
    try {
      const effectiveRows = buildRulingRows(
        focusRowCount,
        focusSavedMeta.rowHeight || RULING_HEIGHT_PX[penSettings.rulingSpacing],
        4
      );
      const uncertainBoxes = (focusRecognition?.chars || [])
        .filter(c => c.isUncertain || c.confidence < 0.72)
        .slice(0, 3)
        .map(c => ({ minX: c.minX, minY: c.minY, maxX: c.maxX, maxY: c.maxY, localChar: c.char }));
      const res = await recognizeWithBuiltInOcr(focusStrokes, {
        mode: 'text',
        rows: effectiveRows,
        allowPunctuation: dataset !== 'words',
        quality: ocrQuality,
        useDictionary,
        multiPass: true,
        uncertainBoxes,
        onProgress: (label, pct) => {
          setFocusBuiltInOcrStatus(pct > 0 ? `${label} ${pct}%` : label);
        },
      });
      setFocusBuiltInOcr(res);
    } catch (err) {
      setFocusBuiltInOcrError(err instanceof Error ? err.message : '内蔵OCRの実行に失敗しました');
    } finally {
      setFocusBuiltInOcrLoading(false);
      setFocusBuiltInOcrStatus(null);
    }
  }, [focusStrokes, focusBuiltInOcrLoading, focusRowCount, focusSavedMeta.rowHeight, penSettings.rulingSpacing, dataset, ocrQuality, useDictionary, focusRecognition?.chars]);

  const handleRunFocusTrOcr = useCallback(async () => {
    if (focusStrokes.length === 0 || focusTrOcrLoading) return;
    setFocusTrOcrLoading(true);
    setFocusTrOcrError(null);
    setFocusTrOcrStatus('TrOCR準備中...');
    try {
      const effectiveRows = buildRulingRows(
        focusRowCount,
        focusSavedMeta.rowHeight || RULING_HEIGHT_PX[penSettings.rulingSpacing],
        4
      );
      const localChars = (focusRecognition?.chars || []).map(c => ({
        char: c.char,
        normTop: c.evidence?.normTop,
        normBot: c.evidence?.normBot,
        minY: c.minY,
        maxY: c.maxY,
        confidence: c.confidence,
      }));
      const res = await recognizeWithTrOcr(focusStrokes, {
        mode: 'text',
        rows: effectiveRows,
        allowPunctuation: dataset !== 'words',
        preferWebGpu: true,
        localChars,
        onProgress: (label, pct) => {
          setFocusTrOcrStatus(pct > 0 ? `${label} ${pct}%` : label);
        },
      });
      setFocusTrOcr(res);
    } catch (err) {
      setFocusTrOcrError(err instanceof Error ? err.message : 'TrOCRの実行に失敗しました');
    } finally {
      setFocusTrOcrLoading(false);
      setFocusTrOcrStatus(null);
    }
  }, [focusStrokes, focusTrOcrLoading, focusRowCount, focusSavedMeta.rowHeight, penSettings.rulingSpacing, dataset, focusRecognition?.chars]);

  const focusEvaluation = useMemo(() => {
    if (!focusItem || !focusRecognition || !focusRecognition.text) return null;
    return evaluateHandwritingAgainstTarget(focusRecognition, getCleanWritableWord(focusItem));
  }, [focusItem, focusRecognition]);

  const focusEntries = useMemo(
    () => (focusItem ? parseWordEntries(focusItem) : []),
    [focusItem]
  );

  return (
    <div className="min-h-screen warm-canvas-bg rpg-grid-backdrop text-[#241738] dark:text-[#F7F3FF] flex flex-col relative z-10 transition-colors duration-200">
      {/* Top Header */}
      <header className="sticky top-0 z-30 border-b border-[#C9A45C]/50 dark:border-purple-900/50 bg-[#FAF7FF]/94 dark:bg-[#120D1D]/94 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={onBackToHome}
              className="p-2 rounded-xl border border-purple-200 dark:border-purple-800/60 bg-white dark:bg-[#23193A] hover:bg-purple-50 dark:hover:bg-purple-900/40 text-[#3D2B5A] dark:text-purple-100 transition cursor-pointer shrink-0"
              title="ホームに戻る"
              aria-label="ホームに戻る"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-purple-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                <NotebookPen className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h1 className="text-sm sm:text-base font-extrabold tracking-tight text-[#241738] dark:text-white truncate">
                  英語4本線 手書きノート
                </h1>
                <div className="text-[10px] text-[#6D5B8A] dark:text-purple-300/75 truncate hidden sm:block">
                  左に英単語・意味、右に4本線ノート欄 · 自動保存 · AIなし即時判定
                </div>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowAnalyticsPanel(true)}
              className="px-2.5 py-1.5 rounded-xl border border-teal-400/75 bg-teal-50 dark:bg-teal-950/40 text-teal-800 dark:text-teal-200 hover:bg-teal-100/80 dark:hover:bg-teal-900/50 text-[11px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap"
              title="手書き認識の精度推移・誤認識傾向を確認"
            >
              <BarChart3 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">認識分析</span>
              <span className="sm:hidden">分析</span>
            </button>

            <button
              type="button"
              onClick={() => setIsCollectModalOpen(true)}
              className="px-2.5 py-1.5 rounded-xl border border-emerald-400/75 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200 hover:bg-emerald-100/80 dark:hover:bg-emerald-900/50 text-[11px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap"
              title="1文字ずつ書いてスプレッドシートへ送信"
            >
              <Send className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">手書きデータ協力</span>
              <span className="sm:hidden">データ協力</span>
            </button>

            {/* Layout Switcher */}
            <div className="inline-flex items-center rounded-xl border border-[#C9A45C]/55 bg-white dark:bg-[#1E1535] p-0.5">
              <button
                type="button"
                onClick={() => setLayout('list')}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1 transition cursor-pointer whitespace-nowrap ${
                  layout === 'list'
                    ? 'bg-purple-600 text-white'
                    : 'text-[#4B386B] dark:text-purple-200 hover:bg-purple-50 dark:hover:bg-[#291D45]'
                }`}
              >
                <Columns2 className="w-3.5 h-3.5" />
                <span>見開き一覧</span>
              </button>
              <button
                type="button"
                onClick={() => setLayout('focus')}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1 transition cursor-pointer whitespace-nowrap ${
                  layout === 'focus'
                    ? 'bg-purple-600 text-white'
                    : 'text-[#4B386B] dark:text-purple-200 hover:bg-purple-50 dark:hover:bg-[#291D45]'
                }`}
              >
                <Maximize2 className="w-3.5 h-3.5" />
                <span>1語集中</span>
              </button>
            </div>

            <button
              type="button"
              onClick={onToggleTheme}
              className="p-2 rounded-xl border border-purple-200 dark:border-purple-800/60 bg-white dark:bg-[#1E1535] text-purple-700 dark:text-purple-300 transition cursor-pointer"
              aria-label="テーマ切替"
            >
              {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </button>

            {onOpenMenu && (
              <button
                type="button"
                onClick={onOpenMenu}
                className="p-2 rounded-xl border border-[#C9A45C]/70 bg-[#2D1F4B] text-white transition cursor-pointer"
                aria-label="メニューを開く"
              >
                <Menu className="w-4 h-4 text-[#E4C988]" />
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto w-full flex-1 px-3 sm:px-6 py-4 sm:py-5 space-y-4 pb-24">
        {/* Dataset, Filter & Hide Controls */}
        <section className="rounded-2xl border border-[#C9A45C]/45 dark:border-purple-900/60 bg-white/92 dark:bg-[#1B142B]/92 p-3 sm:p-4 shadow-sm space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            {/* Dataset Switcher */}
            <div className="inline-flex items-center gap-1 rounded-xl bg-purple-100/75 dark:bg-[#241A3B] p-1">
              {(
                [
                  { id: 'words' as StudyDataset, label: '英単語', icon: BookOpen, count: words.length },
                  ...(idioms.length > 0
                    ? [{ id: 'idioms' as StudyDataset, label: '英熟語', icon: Zap, count: idioms.length }]
                    : []),
                  ...(syntaxItems.length > 0
                    ? [{ id: 'syntax' as StudyDataset, label: '英語構文', icon: Layers, count: syntaxItems.length }]
                    : []),
                ]
              ).map(ds => {
                const Icon = ds.icon;
                const active = dataset === ds.id;
                return (
                  <button
                    key={ds.id}
                    type="button"
                    onClick={() => setDataset(ds.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-purple-600 text-white shadow-xs'
                        : 'text-[#3D2B5A] dark:text-purple-200 hover:bg-white/70 dark:hover:bg-[#2E214A]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{ds.label}</span>
                    <span className={`text-[10px] font-mono ${active ? 'text-purple-100' : 'text-[#6D5B8A] dark:text-purple-300/75'}`}>
                      {ds.count}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Red-sheet Hide Toggles + Clear dataset */}
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setHideWord(v => !v)}
                className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-bold flex items-center gap-1 transition cursor-pointer ${
                  hideWord
                    ? 'bg-purple-600 border-purple-600 text-white'
                    : 'border-purple-200 dark:border-purple-800 bg-white dark:bg-[#23193A] text-[#3D2B5A] dark:text-purple-200'
                }`}
              >
                {hideWord ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                <span>英語を隠す</span>
              </button>
              <button
                type="button"
                onClick={() => setHideMeaning(v => !v)}
                className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-bold flex items-center gap-1 transition cursor-pointer ${
                  hideMeaning
                    ? 'bg-rose-600 border-rose-600 text-white'
                    : 'border-purple-200 dark:border-purple-800 bg-white dark:bg-[#23193A] text-[#3D2B5A] dark:text-purple-200'
                }`}
              >
                {hideMeaning ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                <span>意味を隠す</span>
              </button>

              {notedIds.size > 0 && (
                confirmClearAll ? (
                  <div className="inline-flex items-center gap-1 px-2 py-1 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-300 dark:border-rose-800">
                    <span className="text-[10px] font-bold text-rose-700 dark:text-rose-300">
                      全消去?
                    </span>
                    <button
                      type="button"
                      onClick={handleClearAllNotes}
                      className="px-2 py-0.5 rounded-md bg-rose-600 text-white text-[10px] font-bold cursor-pointer"
                    >
                      はい
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmClearAll(false)}
                      className="px-2 py-0.5 rounded-md text-[#5D4B7A] dark:text-purple-200 text-[10px] font-bold cursor-pointer"
                    >
                      戻る
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmClearAll(true)}
                    className="px-2.5 py-1.5 rounded-xl border border-rose-200 dark:border-rose-900/60 text-rose-600 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-[11px] font-bold flex items-center gap-1 transition cursor-pointer"
                    title={`${datasetLabel(dataset)}の書き込みを全消去`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">メモ整理</span>
                  </button>
                )
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Search */}
            <div className="relative flex-1 min-w-[180px] max-w-xs">
              <Search className="w-3.5 h-3.5 text-[#7D6B99] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={e => {
                  setSearchQuery(e.target.value);
                  setPage(0);
                }}
                placeholder="番号・英語・意味で検索..."
                className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-purple-50/70 dark:bg-[#23193A] border border-purple-200 dark:border-purple-800/70 text-xs font-medium text-[#241738] dark:text-white outline-none focus:border-purple-500"
              />
            </div>

            {/* Part / Section Select */}
            <select
              value={selectedPart}
              onChange={e => {
                setSelectedPart(e.target.value);
                setPage(0);
              }}
              aria-label="範囲選択"
              className="px-2.5 py-1.5 rounded-xl bg-purple-50/70 dark:bg-[#23193A] border border-purple-200 dark:border-purple-800/70 text-xs font-bold text-[#3D2B5A] dark:text-purple-100 outline-none focus:border-purple-500 cursor-pointer"
            >
              <option value="all">全範囲 ({activeItems.length})</option>
              {parts.map(p => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.start}〜{p.end})
                </option>
              ))}
            </select>

            {/* Quick Filter Pills */}
            <div className="flex flex-wrap items-center gap-1">
              {(
                [
                  { id: 'all', label: 'すべて' },
                  { id: 'unmemorized', label: '未暗記' },
                  { id: 'weak', label: '苦手' },
                  { id: 'bookmarked', label: '★' },
                  { id: 'noted', label: `記入済(${notedIds.size})` },
                ] as const
              ).map(f => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => {
                    setFilter(f.id);
                    setPage(0);
                  }}
                  className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold transition cursor-pointer whitespace-nowrap ${
                    filter === f.id
                      ? 'bg-[#2D1F4B] dark:bg-purple-400 text-white dark:text-[#160F24]'
                      : 'bg-purple-50/75 dark:bg-[#23193A] text-[#5D4B7A] dark:text-purple-200 hover:bg-purple-100 dark:hover:bg-[#2F214C]'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Shared Sticky Pen Toolbar in Spread List View */}
        {layout === 'list' && (
          <div className="sticky top-[56px] sm:top-[64px] z-20 pt-0.5">
            <HandwritingPenToolbar
              settings={penSettings}
              onChange={updatePenSettings}
              isDark={isDark}
              showSpacingControl
              showGhostToggle
              showCharGuideToggle
              compact
            />
          </div>
        )}

        {/* Empty State */}
        {filteredItems.length === 0 ? (
          <div className="rounded-3xl border border-purple-200 dark:border-purple-900/60 bg-white/90 dark:bg-[#1B142B]/90 p-10 text-center space-y-2">
            <div className="text-sm font-bold text-[#3D2B5A] dark:text-purple-100">
              条件に一致する項目がありません
            </div>
            <button
              type="button"
              onClick={() => {
                setFilter('all');
                setSelectedPart('all');
                setSearchQuery('');
              }}
              className="px-4 py-2 rounded-xl bg-purple-600 text-white text-xs font-bold cursor-pointer"
            >
              フィルタを解除
            </button>
          </div>
        ) : layout === 'list' ? (
          /* ===================== OPEN NOTEBOOK SPREAD LIST VIEW ===================== */
          <section className="rounded-3xl border-2 border-[#C9A45C]/65 dark:border-[#C9A45C]/35 overflow-hidden shadow-xl bg-white dark:bg-[#191228]">
            {/* Notebook Column Header */}
            <div className="hidden md:grid grid-cols-[minmax(250px,36%)_1fr] bg-[#FAF3E4] dark:bg-[#241A3B] border-b-2 border-[#C9A45C]/55 text-[11px] font-bold text-[#6D5122] dark:text-[#E4C988]">
              <div className="px-4 py-2 md:border-r-2 md:border-rose-300/65 dark:md:border-rose-500/35 flex items-center justify-between">
                <span>英単語・意味</span>
                <span className="font-mono">{filteredItems.length}語</span>
              </div>
              <div className="px-4 py-2 flex items-center justify-between">
                <span>手書きノート（英語4本線）</span>
                <span className="text-[10px] font-normal text-[#7D6B99] dark:text-purple-300/80">
                  ※書いた内容は自動で端末に保存されます
                </span>
              </div>
            </div>

            {pageItems.map(item => (
              <NotebookSpreadRow
                key={`${dataset}-${item.id}-${clearVersion}`}
                item={item}
                dataset={dataset}
                penSettings={penSettings}
                isDark={isDark}
                hideWord={hideWord}
                hideMeaning={hideMeaning}
                status={getStatusForId(item.id)}
                bookmarked={bookmarkIds.has(item.id)}
                onStatusChange={handleStatusChange}
                onToggleBookmark={handleToggleBookmark}
                onFocusItem={handleFocusItem}
                onHasStrokeChange={handleHasStrokeChange}
              />
            ))}

            {/* Pagination Footer */}
            <div className="px-4 py-3 bg-[#FAF3E4]/80 dark:bg-[#201635] border-t border-[#C9A45C]/45 flex items-center justify-between gap-2">
              <button
                type="button"
                disabled={safePage === 0}
                onClick={() => {
                  setPage(p => Math.max(0, p - 1));
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="px-3 py-1.5 rounded-xl border border-purple-200 dark:border-purple-800 bg-white dark:bg-[#261C3F] disabled:opacity-40 text-xs font-bold text-[#3D2B5A] dark:text-purple-100 flex items-center gap-1 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>前のページ</span>
              </button>

              <span className="text-xs font-mono font-bold text-[#5D4B7A] dark:text-purple-200 tabular-nums">
                {safePage + 1} / {totalPages} ページ ({safePage * ITEMS_PER_PAGE + 1}〜
                {Math.min(filteredItems.length, (safePage + 1) * ITEMS_PER_PAGE)})
              </span>

              <button
                type="button"
                disabled={safePage >= totalPages - 1}
                onClick={() => {
                  setPage(p => Math.min(totalPages - 1, p + 1));
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="px-3 py-1.5 rounded-xl border border-purple-200 dark:border-purple-800 bg-white dark:bg-[#261C3F] disabled:opacity-40 text-xs font-bold text-[#3D2B5A] dark:text-purple-100 flex items-center gap-1 cursor-pointer"
              >
                <span>次のページ</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </section>
        ) : (
          /* ===================== 1-WORD FOCUSED NOTEBOOK SPREAD ===================== */
          focusItem && (
            <section className="rounded-3xl border-2 border-[#C9A45C]/65 dark:border-[#C9A45C]/35 overflow-hidden shadow-xl bg-white dark:bg-[#191228] grid grid-cols-1 lg:grid-cols-[minmax(300px,38%)_1fr]">
              {/* Left Column: Word Details */}
              <div className="p-5 sm:p-6 lg:border-r-2 lg:border-rose-300/70 dark:lg:border-rose-500/35 flex flex-col justify-between gap-5 bg-[#FFFDF8] dark:bg-[#1B142C]">
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-bold text-[#8C6D32] dark:text-[#E4C988]">
                      #{focusItem.id} · {focusIndex + 1} / {filteredItems.length}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => speakWord(focusItem.word)}
                        className="p-2 rounded-xl border border-purple-200 dark:border-purple-800 text-purple-700 dark:text-purple-300 hover:bg-purple-50 dark:hover:bg-purple-900/40 cursor-pointer"
                        aria-label="発音を聞く"
                      >
                        <Volume2 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleBookmark(focusItem.id)}
                        className={`p-2 rounded-xl border border-purple-200 dark:border-purple-800 transition cursor-pointer ${
                          bookmarkIds.has(focusItem.id)
                            ? 'text-[#C9A45C] bg-amber-50 dark:bg-amber-950/30'
                            : 'text-purple-300 dark:text-purple-600'
                        }`}
                        aria-label="ブックマーク"
                      >
                        <Star
                          className={`w-4 h-4 ${bookmarkIds.has(focusItem.id) ? 'fill-current' : ''}`}
                        />
                      </button>
                    </div>
                  </div>

                  {/* Word + Phonetic */}
                  <div className="space-y-1.5">
                    <div
                      className={`text-3xl sm:text-4xl font-extrabold tracking-tight leading-tight break-words ${
                        hideWord
                          ? 'bg-purple-200/80 dark:bg-purple-900/60 text-transparent rounded-xl px-2 py-1 select-none'
                          : 'text-[#241738] dark:text-white'
                      }`}
                    >
                      {stripWordMarkup(focusItem.word)}
                    </div>
                    {dataset === 'words' && !hideWord && (
                      <div className="font-ipa text-sm text-purple-700 dark:text-purple-300">
                        {getWordPhonetic(focusItem)}
                      </div>
                    )}
                  </div>

                  {/* Meanings */}
                  <div
                    className={`p-3.5 rounded-2xl border border-purple-200/80 dark:border-purple-800/60 bg-purple-50/50 dark:bg-[#23193A] text-sm sm:text-base font-bold leading-relaxed ${
                      hideMeaning
                        ? 'text-transparent select-none'
                        : 'text-[#2D1F4B] dark:text-purple-100'
                    }`}
                  >
                    {getAllMeaningsShort(focusItem)}
                  </div>

                  {/* Optional Example */}
                  {focusEntries.some(e => e.exampleEn) && (
                    <div className="space-y-1.5">
                      <button
                        type="button"
                        onClick={() => setShowFocusExample(v => !v)}
                        className="text-[11px] font-bold text-purple-700 dark:text-purple-300 hover:underline cursor-pointer"
                      >
                        {showFocusExample ? '例文を閉じる' : '例文を表示'}
                      </button>
                      {showFocusExample && (
                        <div className="p-3 rounded-xl bg-white dark:bg-[#161024] border border-purple-200/70 dark:border-purple-900/60 space-y-1 text-xs leading-relaxed">
                          <div className="font-medium text-[#241738] dark:text-purple-100">
                            {stripWordMarkup(focusEntries.find(e => e.exampleEn)?.exampleEn || '')}
                          </div>
                          {focusEntries.find(e => e.exampleEn)?.exampleJp && (
                            <div className="text-[#6D5B8A] dark:text-purple-300/80">
                              {stripWordMarkup(focusEntries.find(e => e.exampleEn)?.exampleJp || '')}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Instant Recognition Readout (shows recognized text during development) */}
                  {focusRecognition && focusRecognition.hasStrokes && (() => {
                    const matched =
                      focusEvaluation?.isExactMatch ||
                      focusEvaluation?.isCandidateMatch;
                    const verdict = buildHybridVerdict(
                      focusRecognition,
                      focusAiOcr,
                      focusBuiltInOcr,
                      focusTrOcr
                    );
                    const focusDictAssist =
                      useDictionary && verdict.finalText
                        ? getDictionaryAssistedText(verdict.finalText, dictionaryIndex, verdict.finalConfidence)
                        : null;
                    return (
                      <div
                        className={`p-3.5 rounded-2xl border text-xs space-y-2 ${
                          matched
                            ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-400 text-emerald-900 dark:text-emerald-200'
                            : 'bg-purple-50/75 dark:bg-[#23193A] border-purple-300/80 dark:border-purple-700 text-[#241738] dark:text-purple-100'
                        }`}
                      >
                        <div className="font-bold flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                            {matched ? (
                              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                            ) : (
                              <Sparkles className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400 shrink-0" />
                            )}
                            <span className="truncate">
                              判定:{' '}
                              <strong className="font-mono text-sm">
                                「{verdict.finalText || '…'}」
                              </strong>
                            </span>
                            {focusDictAssist && focusDictAssist.exactAll && (
                              <span className="px-1.5 py-0.5 rounded bg-teal-100 dark:bg-teal-900/50 border border-teal-300/70 dark:border-teal-700 text-teal-800 dark:text-teal-200 text-[10px] font-bold shrink-0">
                                辞書一致
                              </span>
                            )}
                            {focusDictAssist && focusDictAssist.changed && (
                              <span className="px-1.5 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-300/70 dark:border-indigo-700 text-indigo-800 dark:text-indigo-200 text-[10px] font-bold font-mono shrink-0">
                                辞書候補: {focusDictAssist.suggestedText}
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => setUseDictionary(v => !v)}
                              className={`px-2 py-1 rounded-lg border text-[10px] font-bold flex items-center gap-1 cursor-pointer transition ${
                                useDictionary
                                  ? 'border-teal-500 bg-teal-50 dark:bg-teal-950/50 text-teal-800 dark:text-teal-200'
                                  : 'border-slate-300 dark:border-purple-700 bg-white dark:bg-[#1B142B] text-slate-600 dark:text-purple-300'
                              }`}
                              title="英単語辞書アシストのON/OFF切替（内蔵OCR・AI-OCR・候補照合）"
                            >
                              <BookCheck className="w-3 h-3" />
                              <span>{useDictionary ? '辞書ON' : '辞書OFF'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setOcrQuality(q => (q === 'best' ? 'fast' : 'best'))}
                              className="px-2 py-1 rounded-lg border border-teal-300 dark:border-teal-700 bg-white dark:bg-[#1B142B] text-teal-800 dark:text-teal-200 text-[10px] font-bold cursor-pointer"
                              title="内蔵OCRモデル切替（高精度eng_best / 標準高速）"
                            >
                              {ocrQuality === 'best' ? '高精度' : '高速'}
                            </button>
                            <button
                              type="button"
                              disabled={focusBuiltInOcrLoading || focusStrokes.length === 0}
                              onClick={handleRunFocusBuiltInOcr}
                              className="px-2.5 py-1 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-[10px] font-bold flex items-center gap-1 cursor-pointer disabled:opacity-40 transition"
                              title="端末内蔵のTesseractニューラルOCR（多重前処理投票・疑義文字再照合）"
                            >
                              <ScanText className="w-3 h-3" />
                              <span>{focusBuiltInOcrLoading ? 'OCR中...' : '内蔵OCR'}</span>
                            </button>
                            <button
                              type="button"
                              disabled={focusTrOcrLoading || focusStrokes.length === 0}
                              onClick={handleRunFocusTrOcr}
                              className="px-2.5 py-1 rounded-lg bg-fuchsia-600 hover:bg-fuchsia-700 text-white text-[10px] font-bold flex items-center gap-1 cursor-pointer disabled:opacity-40 transition"
                              title="手書き特化TrOCR（初回のみ端末キャッシュ取得・続け字対応＋4本線大小補正）"
                            >
                              <Wand2 className="w-3 h-3" />
                              <span>{focusTrOcrLoading ? 'TrOCR中...' : 'TrOCR'}</span>
                            </button>
                            <button
                              type="button"
                              disabled={focusAiOcrLoading || focusStrokes.length === 0}
                              onClick={handleRunFocusAiOcr}
                              className="px-2.5 py-1 rounded-lg bg-gradient-to-r from-indigo-600 to-purple-600 text-white text-[10px] font-bold flex items-center gap-1 cursor-pointer disabled:opacity-40"
                            >
                              <Sparkles className="w-3 h-3" />
                              <span>{focusAiOcrLoading ? 'AI中...' : 'AI-OCR'}</span>
                            </button>
                            <button
                              type="button"
                              disabled={focusIsSending || focusStrokes.length === 0}
                              onClick={handleSendFocusWordToSheet}
                              className="px-2.5 py-1 rounded-lg border border-emerald-400/80 bg-white dark:bg-[#1B142B] text-emerald-800 dark:text-emerald-200 text-[10px] font-bold flex items-center gap-1 cursor-pointer disabled:opacity-40"
                            >
                              <Send className="w-3 h-3" />
                              <span>送信</span>
                            </button>
                          </div>
                        </div>
                        <HandwritingEngineBreakdown
                          recognition={focusRecognition}
                          aiOcr={focusAiOcr}
                          aiOcrError={focusAiOcrError}
                          builtInOcr={focusBuiltInOcr}
                          builtInOcrError={focusBuiltInOcrError}
                          builtInOcrLoading={focusBuiltInOcrLoading}
                          builtInOcrStatus={focusBuiltInOcrStatus}
                          trOcr={focusTrOcr}
                          trOcrError={focusTrOcrError}
                          trOcrLoading={focusTrOcrLoading}
                          trOcrStatus={focusTrOcrStatus}
                          useDictionary={useDictionary}
                          compact
                        />

                        {focusRecognition.chars.length > 0 && (
                          <HandwritingInlineCorrectionBar
                            chars={focusRecognition.chars}
                            strokes={focusStrokes}
                            resetKey={`${dataset}-${focusItem.id}`}
                            tesseractText={focusBuiltInOcr?.text}
                            trOcrText={focusTrOcr?.text}
                            aiOcrText={focusAiOcr?.text}
                            onCorrected={() => {
                              // Re-run local recognition immediately so the user sees the adaptation effect
                              const effectiveRows = buildRulingRows(
                                focusRowCount,
                                focusSavedMeta.rowHeight || RULING_HEIGHT_PX[penSettings.rulingSpacing],
                                4
                              );
                              setFocusRecognition(
                                recognizeHandwriting(focusStrokes, effectiveRows, {
                                  allowPunctuation: dataset !== 'words',
                                })
                              );
                            }}
                          />
                        )}

                        {focusSendStatus && (
                          <div className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                            {focusSendStatus}
                          </div>
                        )}
                      </div>
                    );
                  })()}
                </div>

                {/* Left Footer: Status + Prev/Next */}
                <div className="space-y-3 pt-3 border-t border-purple-100 dark:border-purple-900/50">
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: 'unmemorized', label: '× 未暗記', activeCls: 'bg-rose-600 text-white border-rose-600' },
                        { id: 'vague', label: '△ 微妙', activeCls: 'bg-amber-500 text-white border-amber-500' },
                        { id: 'mastered', label: '○ 習得', activeCls: 'bg-emerald-600 text-white border-emerald-600' },
                      ] as const
                    ).map(btn => {
                      const active = getStatusForId(focusItem.id) === btn.id;
                      return (
                        <button
                          key={btn.id}
                          type="button"
                          onClick={() => handleStatusChange(focusItem.id, btn.id)}
                          className={`py-2 rounded-xl border text-xs font-bold transition cursor-pointer ${
                            active
                              ? btn.activeCls
                              : 'border-purple-200 dark:border-purple-800 text-[#4B386B] dark:text-purple-200 hover:bg-purple-50 dark:hover:bg-[#261C3F]'
                          }`}
                        >
                          {btn.label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      disabled={focusIndex <= 0}
                      onClick={() => setFocusItemId(filteredItems[focusIndex - 1].id)}
                      className="flex-1 py-2.5 rounded-xl border border-purple-200 dark:border-purple-800 bg-white dark:bg-[#23193A] disabled:opacity-40 text-xs font-bold text-[#3D2B5A] dark:text-purple-100 flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" />
                      <span>前の語</span>
                    </button>
                    <button
                      type="button"
                      disabled={focusIndex >= filteredItems.length - 1}
                      onClick={() => setFocusItemId(filteredItems[focusIndex + 1].id)}
                      className="flex-1 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-500 disabled:opacity-40 text-white text-xs font-bold flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <span>次の語</span>
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Right Column: Large Multi-Row 4-Line Handwriting Field */}
              <div className="p-4 sm:p-5 bg-[#FFFBF2]/75 dark:bg-[#140F22]/80 flex flex-col gap-3">
                <HandwritingPad
                  key={`${dataset}-focus-${focusItem.id}`}
                  strokes={focusStrokes}
                  onStrokesChange={handleFocusStrokesChange}
                  penSettings={penSettings}
                  onPenSettingsChange={updatePenSettings}
                  isDark={isDark}
                  rowCount={focusRowCount}
                  allowResizeRows
                  onRowCountChange={setFocusRowCount}
                  ghostText={getCleanWritableWord(focusItem)}
                  showToolbar
                  showSpacingControl
                  showGhostToggle
                  sourceRowHeight={focusSavedMeta.rowHeight}
                  sourceCanvasHeight={focusSavedMeta.canvasHeight}
                  sourceRowCount={focusSavedMeta.rowCount}
                  onCommitMetadata={handleFocusCommitMetadata}
                  onRecognized={setFocusRecognition}
                  allowPunctuation={dataset !== 'words'}
                  showDebugOverlay={showFocusDebugOverlay}
                  onToggleDebugOverlay={setShowFocusDebugOverlay}
                  debugRecognition={focusRecognition}
                  placeholder="Apple Pencil / 指 / マウスで4本線に書けます"
                />
              </div>
            </section>
          )
        )}
      </main>

      <LearnerHandwritingCollectModal
        isOpen={isCollectModalOpen}
        onClose={() => setIsCollectModalOpen(false)}
        isDark={isDark}
        words={words}
        idioms={idioms}
        syntaxItems={syntaxItems}
        grammarItems={grammarItems}
      />

      <HandwritingAnalyticsPanel
        isOpen={showAnalyticsPanel}
        onClose={() => setShowAnalyticsPanel(false)}
        useDictionary={useDictionary}
        onToggleDictionary={() => setUseDictionary(v => !v)}
        dictionarySize={dictionaryIndex.size}
      />
    </div>
  );
};
