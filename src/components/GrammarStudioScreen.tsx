import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import {
  ArrowLeft,
  Search,
  Volume2,
  Star,
  Play,
  Pause,
  Square,
  RefreshCw,
  Sun,
  Moon,
  Filter,
  X,
  Gamepad2,
  List,
  LayoutGrid,
  Eye,
  EyeOff,
  Download,
  CheckCircle2,
  AlertTriangle,
  Circle,
  Menu,
  Sparkles,
  BookOpenCheck,
  Shuffle,
  Lightbulb,
  RotateCcw,
  ChevronRight,
  ChevronDown,
  Trophy,
  ArrowRight,
  Check,
  HelpCircle,
  Undo2,
  GripVertical,
  Printer,
  BookOpen,
  PenLine,
  Headphones,
} from 'lucide-react';
import {
  GrammarSentenceItem,
  GrammarStatus,
  ThemeMode,
  WordItem,
  CustomWordList,
} from '../types';
import { groupRichMarkupRuns, splitByBackslash, stripWordMarkup } from '../utils/wordFormat';
import {
  speakWord,
  stopSpeech,
  playQuizSound,
  playRedSheetSlideSound,
  playSheetModeSound,
} from '../utils/audio';
import { ListeningSpeedToggle } from './ListeningSpeedToggle';
import {
  getGrammarBookmarks,
  toggleGrammarBookmark,
  getGrammarMastered,
  getGrammarVague,
  setGrammarStatus,
  bulkSetGrammarStatus,
  resetGrammarUnmemorized,
  resetAllGrammarUnmemorized,
  getGrammarMissCounts,
  getGrammarCorrectCounts,
  recordGrammarPracticeResult,
  exportGrammarCsvString,
} from '../utils/grammarSheets';
import {
  GrammarQuizMode,
  GrammarQuizQuestion,
  ScrambleTile,
  generateGrammarQuizQuestions,
  isGrammarTextEquivalent,
} from '../utils/grammarQuiz';
import {
  GRAMMAR_TOPICS,
  GRAMMAR_PATTERNS,
  GrammarTopicId,
  GrammarPatternId,
  classifyGrammarTopic,
  detectGrammarPatterns,
  getUserGrammarNotes,
  saveUserGrammarNote,
} from '../utils/grammarInsights';
import { recordQuizResult, awardLearningXp } from '../utils/history';
import { GrammarDetailFullscreenModal } from './GrammarDetailFullscreenModal';
import { ContinuousAudioPlayer, AudioPlayableItem } from './ContinuousAudioPlayer';

const WordbookPrintModal = React.lazy(() =>
  import('./WordbookPrintModal').then(m => ({ default: m.WordbookPrintModal }))
);
import {
  getLastWrongGrammarInfo,
  saveLastWrongGrammar,
  clearLastWrongGrammar,
  WrongGrammarQueueInfo,
} from '../utils/wrongQueue';

interface GrammarStudioScreenProps {
  items: GrammarSentenceItem[];
  allWords?: WordItem[];
  customLists?: CustomWordList[];
  theme: ThemeMode;
  soundVolume?: number;
  onToggleTheme: () => void;
  onBackToHome: () => void;
  onOpenWordbook?: () => void;
  onOpenMenu?: () => void;
  isSyncingSheet?: boolean;
  lastSyncedTime?: number | null;
  onSyncSheet?: () => void;
  onMasteryChanged?: () => void;
}

type StudioTab = 'list' | 'quiz';
type ConcealMode = 'none' | 'meaning' | 'english' | 'bold';
type ListViewStyle = 'card' | 'compact';
type StatusFilterMode = 'all' | 'unmemorized' | 'vague' | 'mastered' | 'bookmarked' | 'with_notes';
type SortMode = 'id_asc' | 'id_desc' | 'most_missed' | 'random';
type QuizScopeMode =
  | 'filtered'
  | 'all'
  | 'chapter'
  | 'range'
  | 'unmemorized'
  | 'weak'
  | 'last_wrong'
  | 'bookmarked'
  | 'bold_only';

interface GrammarRichTextProps {
  text: string;
  concealBold?: boolean;
  concealAll?: boolean;
  isRevealed?: boolean;
  onReveal?: () => void;
  className?: string;
}

const GrammarRichText: React.FC<GrammarRichTextProps> = ({
  text,
  concealBold = false,
  concealAll = false,
  isRevealed = false,
  onReveal,
  className = '',
}) => {
  const clean = text.replace(/\\/g, '');

  if (concealAll && !isRevealed) {
    return (
      <button
        type="button"
        onClick={e => {
          e.stopPropagation();
          onReveal?.();
        }}
        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-rose-600/90 hover:bg-rose-500 text-white text-xs font-bold transition cursor-pointer select-none"
        title="タップして表示"
      >
        <Eye className="w-3.5 h-3.5" />
        <span>タップして表示</span>
      </button>
    );
  }

  const groups = groupRichMarkupRuns(clean);
  return (
    <span className={className}>
      {groups.map((grp, idx) => {
        if (grp.kind === 'bold') {
          if (concealBold && !isRevealed) {
            return (
              <button
                key={idx}
                type="button"
                onClick={e => {
                  e.stopPropagation();
                  onReveal?.();
                }}
                className="inline-block align-baseline mx-0.5 px-2 py-0.5 rounded bg-rose-600 hover:bg-rose-500 text-transparent select-none transition cursor-pointer border border-rose-700"
                title="タップして太字マーカーを表示"
              >
                {grp.runs.map((sub, j) =>
                  sub.italic ? (
                    <em key={j} className="italic">
                      {sub.text}
                    </em>
                  ) : (
                    <React.Fragment key={j}>{sub.text}</React.Fragment>
                  )
                )}
              </button>
            );
          }
          return (
            <strong
              key={idx}
              className="font-extrabold text-purple-800 dark:text-purple-200 bg-purple-100 dark:bg-purple-500/30 px-1 py-0.5 rounded border-b-2 border-purple-500/70"
            >
              {grp.runs.map((sub, j) =>
                sub.italic ? (
                  <em key={j} className="italic">
                    {sub.text}
                  </em>
                ) : (
                  <React.Fragment key={j}>{sub.text}</React.Fragment>
                )
              )}
            </strong>
          );
        }
        const tok = grp.token;
        if (tok.italic) {
          return (
            <em key={idx} className="italic font-normal text-[#1E1033] dark:text-purple-50">
              {tok.text}
            </em>
          );
        }
        return <React.Fragment key={idx}>{tok.text}</React.Fragment>;
      })}
    </span>
  );
};

interface QuizAnswerRecord {
  question: GrammarQuizQuestion;
  isCorrect: boolean;
  userAnswerDisplay: string;
}

export const GrammarStudioScreen: React.FC<GrammarStudioScreenProps> = ({
  items,
  allWords = [],
  customLists = [],
  theme,
  soundVolume = 0.7,
  onToggleTheme,
  onBackToHome,
  onOpenWordbook,
  onOpenMenu,
  isSyncingSheet = false,
  lastSyncedTime,
  onSyncSheet,
  onMasteryChanged,
}) => {
  const [activeTab, setActiveTab] = useState<StudioTab>('list');

  // List filter / view state
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTopicId, setSelectedTopicId] = useState<'all' | GrammarTopicId>('all');
  const [selectedPatternId, setSelectedPatternId] = useState<'all' | GrammarPatternId>('all');
  const [selectedRangeKey, setSelectedRangeKey] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilterMode>('all');
  const [sortMode, setSortMode] = useState<SortMode>('id_asc');
  const [randomSeed, setRandomSeed] = useState(1);
  const [concealMode, setConcealMode] = useState<ConcealMode>('none');
  const [peekIds, setPeekIds] = useState<Set<number>>(() => new Set());
  const [viewStyle, setViewStyle] = useState<ListViewStyle>('card');
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [displayLimit, setDisplayLimit] = useState(60);

  // Detail fullscreen modal & PDF modal state
  const [detailItemId, setDetailItemId] = useState<number | null>(null);
  const [userNotes, setUserNotes] = useState<Record<number, string>>(() => getUserGrammarNotes());
  const [isPdfModalOpen, setIsPdfModalOpen] = useState(false);

  // Mastery & bookmark state
  const [bookmarks, setBookmarks] = useState<Set<number>>(() => getGrammarBookmarks());
  const [mastered, setMastered] = useState<Set<number>>(() => getGrammarMastered());
  const [vague, setVague] = useState<Set<number>>(() => getGrammarVague());
  const [missCounts, setMissCounts] = useState<Record<number, number>>(() => getGrammarMissCounts());
  const [correctCounts, setCorrectCounts] = useState<Record<number, number>>(() =>
    getGrammarCorrectCounts()
  );
  const [showResetAllConfirm, setShowResetAllConfirm] = useState(false);

  // Continuous audio & shadowing player
  const [isAudioPlayerActive, setIsAudioPlayerActive] = useState(false);
  const [activeAudioItemId, setActiveAudioItemId] = useState<number | null>(null);

  // Quiz setup & session state
  const [lastWrongInfo, setLastWrongInfo] = useState<WrongGrammarQueueInfo | null>(() =>
    getLastWrongGrammarInfo()
  );
  const [quizMode, setQuizMode] = useState<GrammarQuizMode>('mixed');
  const [quizScope, setQuizScope] = useState<QuizScopeMode>('all');
  const [quizChapterId, setQuizChapterId] = useState<GrammarTopicId>('ch07_infinitives');
  const [quizRangeStart, setQuizRangeStart] = useState(1);
  const [quizRangeEnd, setQuizRangeEnd] = useState(100);
  const [quizCount, setQuizCount] = useState(10);

  const [quizPhase, setQuizPhase] = useState<'setup' | 'playing' | 'summary'>('setup');
  const [questions, setQuestions] = useState<GrammarQuizQuestion[]>([]);
  const [qIndex, setQIndex] = useState(0);
  const [records, setRecords] = useState<QuizAnswerRecord[]>([]);
  const [currentAnswered, setCurrentAnswered] = useState<{
    isCorrect: boolean;
    userDisplay: string;
    selectedIdx?: number;
    autoMastered?: boolean;
  } | null>(null);
  const [quizStreak, setQuizStreak] = useState(0);
  const [maxQuizStreak, setMaxQuizStreak] = useState(0);
  const [quizStartTime, setQuizStartTime] = useState<number>(Date.now());
  const [earnedXpDisplay, setEarnedXpDisplay] = useState<number>(0);

  // Per-question interactive input state
  const [selectedScrambleTiles, setSelectedScrambleTiles] = useState<ScrambleTile[]>([]);
  const [draggedTileIdx, setDraggedTileIdx] = useState<number | null>(null);
  const [typingInput, setTypingInput] = useState('');
  const [showTypingHint, setShowTypingHint] = useState(false);
  const [revealedPrefixCount, setRevealedPrefixCount] = useState(0);
  const typingInputRef = useRef<HTMLInputElement | null>(null);

  const [actionToast, setActionToast] = useState<string | null>(null);
  const showToast = useCallback((msg: string) => {
    setActionToast(msg);
    window.setTimeout(() => {
      setActionToast(prev => (prev === msg ? null : prev));
    }, 2400);
  }, []);

  const maxId = useMemo(() => {
    if (items.length === 0) return 0;
    return Math.max(...items.map(it => it.id));
  }, [items]);

  const rangeBuckets = useMemo(() => {
    const buckets: Array<{ key: string; label: string; start: number; end: number }> = [];
    for (let start = 1; start <= maxId; start += 100) {
      const end = Math.min(maxId, start + 99);
      buckets.push({
        key: `${start}-${end}`,
        label: `${start}〜${end}`,
        start,
        end,
      });
    }
    return buckets;
  }, [maxId]);

  const boldCount = useMemo(
    () => items.filter(it => it.exampleEn.includes('**') || it.meaningJp.includes('**')).length,
    [items]
  );

  const topicCounts = useMemo(() => {
    const map = new Map<GrammarTopicId, number>();
    for (const it of items) {
      const topic = classifyGrammarTopic(it);
      map.set(topic.id, (map.get(topic.id) || 0) + 1);
    }
    return map;
  }, [items]);

  const patternCounts = useMemo(() => {
    const map = new Map<GrammarPatternId, number>();
    for (const it of items) {
      const pats = detectGrammarPatterns(it);
      for (const p of pats) {
        map.set(p, (map.get(p) || 0) + 1);
      }
    }
    return map;
  }, [items]);

  // Filtered & sorted list items
  const filteredItems = useMemo(() => {
    let list = items;

    if (selectedTopicId !== 'all') {
      list = list.filter(it => classifyGrammarTopic(it).id === selectedTopicId);
    }

    if (selectedPatternId !== 'all') {
      list = list.filter(it => detectGrammarPatterns(it).has(selectedPatternId));
    }

    if (selectedRangeKey !== 'all') {
      const [sStr, eStr] = selectedRangeKey.split('-');
      const s = Number(sStr);
      const e = Number(eStr);
      if (Number.isFinite(s) && Number.isFinite(e)) {
        list = list.filter(it => it.id >= s && it.id <= e);
      }
    }

    if (statusFilter === 'unmemorized') {
      list = list.filter(it => !mastered.has(it.id) && !vague.has(it.id));
    } else if (statusFilter === 'vague') {
      list = list.filter(it => vague.has(it.id));
    } else if (statusFilter === 'mastered') {
      list = list.filter(it => mastered.has(it.id));
    } else if (statusFilter === 'bookmarked') {
      list = list.filter(it => bookmarks.has(it.id));
    } else if (statusFilter === 'with_notes') {
      list = list.filter(it => Boolean(it.syntax || it.note));
    }

    const q = searchQuery.trim().toLowerCase();
    if (q) {
      list = list.filter(it => {
        if (String(it.id) === q || `no.${it.id}` === q) return true;
        const enPlain = stripWordMarkup(it.exampleEn).toLowerCase();
        const jpPlain = stripWordMarkup(it.meaningJp).toLowerCase();
        const synPlain = (it.syntax || '').toLowerCase();
        const notePlain = (it.note || '').toLowerCase();
        const topicLabel = classifyGrammarTopic(it).label.toLowerCase();
        return (
          enPlain.includes(q) ||
          jpPlain.includes(q) ||
          synPlain.includes(q) ||
          notePlain.includes(q) ||
          topicLabel.includes(q)
        );
      });
    }

    if (sortMode === 'id_desc') {
      return [...list].sort((a, b) => b.id - a.id);
    }
    if (sortMode === 'most_missed') {
      return [...list].sort((a, b) => (missCounts[b.id] || 0) - (missCounts[a.id] || 0) || a.id - b.id);
    }
    if (sortMode === 'random') {
      const copy = [...list];
      let seed = randomSeed * 9301 + 49297;
      for (let i = copy.length - 1; i > 0; i--) {
        seed = (seed * 9301 + 49297) % 233280;
        const j = seed % (i + 1);
        [copy[i], copy[j]] = [copy[j], copy[i]];
      }
      return copy;
    }

    return [...list].sort((a, b) => a.id - b.id);
  }, [
    items,
    selectedTopicId,
    selectedPatternId,
    selectedRangeKey,
    statusFilter,
    searchQuery,
    sortMode,
    randomSeed,
    mastered,
    vague,
    bookmarks,
    missCounts,
  ]);

  const visibleItems = useMemo(
    () => filteredItems.slice(0, displayLimit),
    [filteredItems, displayLimit]
  );

  const activeFilterCount =
    (selectedTopicId !== 'all' ? 1 : 0) +
    (selectedPatternId !== 'all' ? 1 : 0) +
    (selectedRangeKey !== 'all' ? 1 : 0) +
    (statusFilter !== 'all' ? 1 : 0) +
    (sortMode !== 'id_asc' ? 1 : 0);

  const hasActiveFilter = activeFilterCount > 0 || searchQuery.trim() !== '';

  const handleResetAllFilters = useCallback(() => {
    setSelectedTopicId('all');
    setSelectedPatternId('all');
    setSelectedRangeKey('all');
    setStatusFilter('all');
    setSortMode('id_asc');
    setSearchQuery('');
    setDisplayLimit(60);
  }, []);

  const activeScopeLabel = useMemo(() => {
    const parts: string[] = [];
    if (selectedTopicId !== 'all') {
      const found = GRAMMAR_TOPICS.find(t => t.id === selectedTopicId);
      if (found) parts.push(found.shortLabel);
    }
    if (selectedPatternId !== 'all') {
      const found = GRAMMAR_PATTERNS.find(p => p.id === selectedPatternId);
      if (found) parts.push(found.label);
    }
    if (selectedRangeKey !== 'all') {
      parts.push(`No.${selectedRangeKey}`);
    }
    if (parts.length === 0) {
      return `表示中 (${filteredItems.length}文)`;
    }
    return `${parts.join(' · ')} (${filteredItems.length}文)`;
  }, [selectedTopicId, selectedPatternId, selectedRangeKey, filteredItems.length]);

  const detailItem = useMemo(
    () => (detailItemId !== null ? items.find(it => it.id === detailItemId) || null : null),
    [items, detailItemId]
  );

  const handleSaveDetailNote = useCallback((id: number, note: string) => {
    const updated = saveUserGrammarNote(id, note);
    setUserNotes({ ...updated });
  }, []);

  const audioPlayableItems: AudioPlayableItem[] = useMemo(
    () =>
      filteredItems.map(it => ({
        id: it.id,
        primaryEn: stripWordMarkup(splitByBackslash(it.exampleEn)[0] || it.exampleEn),
        meaningJp: stripWordMarkup(splitByBackslash(it.meaningJp)[0] || it.meaningJp),
        subLabel: `${classifyGrammarTopic(it).shortLabel} No.${it.id}`,
      })),
    [filteredItems]
  );

  const handleStopAutoPlay = useCallback(() => {
    setIsAudioPlayerActive(false);
    setActiveAudioItemId(null);
  }, []);

  const handleChangeConceal = (mode: ConcealMode) => {
    playSheetModeSound(soundVolume);
    setConcealMode(mode);
    setPeekIds(new Set());
  };

  const togglePeekItem = (id: number) => {
    setPeekIds(prev => {
      const next = new Set(prev);
      const willOpen = !next.has(id);
      playRedSheetSlideSound(willOpen, soundVolume);
      if (willOpen) next.add(id);
      else next.delete(id);
      return next;
    });
  };

  const handleSelectStatus = useCallback(
    (id: number, status: GrammarStatus) => {
      setGrammarStatus(id, status, { incrementMissIfUnmemorized: true });
      setMastered(new Set(getGrammarMastered()));
      setVague(new Set(getGrammarVague()));
      setMissCounts({ ...getGrammarMissCounts() });
      if (status === 'mastered') {
        awardLearningXp(5);
      }
      onMasteryChanged?.();
    },
    [onMasteryChanged]
  );

  const handleToggleBookmark = useCallback((id: number) => {
    toggleGrammarBookmark(id);
    setBookmarks(new Set(getGrammarBookmarks()));
  }, []);

  const handleBulkMasterFiltered = () => {
    if (filteredItems.length === 0) return;
    bulkSetGrammarStatus(
      filteredItems.map(it => it.id),
      'mastered'
    );
    setMastered(new Set(getGrammarMastered()));
    setVague(new Set(getGrammarVague()));
    onMasteryChanged?.();
    showToast(`${filteredItems.length}件を「習得済み」に設定しました`);
  };

  const handleResetGrammarItem = useCallback(
    (id: number) => {
      resetGrammarUnmemorized(id);
      setMastered(new Set(getGrammarMastered()));
      setVague(new Set(getGrammarVague()));
      setMissCounts({ ...getGrammarMissCounts() });
      onMasteryChanged?.();
      showToast('この例文の未暗記回数・状態をリセットしました');
    },
    [onMasteryChanged]
  );

  const handleResetAllGrammar = useCallback(
    (resetMastered: boolean) => {
      const count = resetAllGrammarUnmemorized({ resetMastered });
      setMastered(new Set(getGrammarMastered()));
      setVague(new Set(getGrammarVague()));
      setMissCounts({ ...getGrammarMissCounts() });
      setShowResetAllConfirm(false);
      onMasteryChanged?.();
      showToast(
        resetMastered
          ? `全例文の習得・未暗記設定をリセットしました（${count}件）`
          : count > 0
          ? `${count}件の未暗記回数・あいまいをリセットしました`
          : 'リセット対象の未暗記記録はありませんでした'
      );
    },
    [onMasteryChanged]
  );

  const handleExportCsv = () => {
    const csv = exportGrammarCsvString(filteredItems);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ronhyo_grammar_${filteredItems.length}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`CSV (${filteredItems.length}文) をダウンロードしました`);
  };

  // ---------------- QUIZ LOGIC ----------------

  const lastWrongGrammarItems = useMemo(() => {
    if (!lastWrongInfo || lastWrongInfo.itemIds.length === 0) return [];
    const map = new Map(items.map(it => [it.id, it]));
    return lastWrongInfo.itemIds
      .map(id => map.get(id))
      .filter((it): it is GrammarSentenceItem => Boolean(it));
  }, [lastWrongInfo, items]);

  const quizCandidatePool = useMemo(() => {
    if (quizScope === 'filtered') return filteredItems;
    if (quizScope === 'chapter') {
      return items.filter(it => classifyGrammarTopic(it).id === quizChapterId);
    }
    if (quizScope === 'range') {
      const s = Math.min(quizRangeStart, quizRangeEnd);
      const e = Math.max(quizRangeStart, quizRangeEnd);
      return items.filter(it => it.id >= s && it.id <= e);
    }
    if (quizScope === 'unmemorized') {
      return items.filter(it => !mastered.has(it.id) && !vague.has(it.id));
    }
    if (quizScope === 'weak') {
      return items.filter(it => vague.has(it.id) || (missCounts[it.id] || 0) > 0);
    }
    if (quizScope === 'last_wrong') {
      return lastWrongGrammarItems;
    }
    if (quizScope === 'bookmarked') {
      return items.filter(it => bookmarks.has(it.id));
    }
    if (quizScope === 'bold_only') {
      return items.filter(it => it.exampleEn.includes('**') || it.meaningJp.includes('**'));
    }
    return items;
  }, [
    quizScope,
    quizChapterId,
    filteredItems,
    items,
    quizRangeStart,
    quizRangeEnd,
    mastered,
    vague,
    missCounts,
    lastWrongGrammarItems,
    bookmarks,
  ]);

  const resetQuestionUiState = useCallback(() => {
    setCurrentAnswered(null);
    setSelectedScrambleTiles([]);
    setDraggedTileIdx(null);
    setTypingInput('');
    setShowTypingHint(false);
    setRevealedPrefixCount(0);
  }, []);

  const startQuizWithItems = useCallback(
    (sourceList: GrammarSentenceItem[], countOverride?: number, modeOverride?: GrammarQuizMode) => {
      if (sourceList.length === 0) {
        showToast('条件に一致する例文がありません');
        return;
      }
      handleStopAutoPlay();
      const effectiveMode = modeOverride ?? quizMode;
      if (effectiveMode !== quizMode) {
        setQuizMode(effectiveMode);
      }
      const targetCount = countOverride ?? quizCount;
      const generated = generateGrammarQuizQuestions(sourceList, items, effectiveMode, targetCount);
      if (generated.length === 0) {
        showToast('問題を生成できませんでした');
        return;
      }
      setQuestions(generated);
      setQIndex(0);
      setRecords([]);
      setQuizStreak(0);
      setMaxQuizStreak(0);
      setQuizStartTime(Date.now());
      setEarnedXpDisplay(0);
      resetQuestionUiState();
      setQuizPhase('playing');
      setActiveTab('quiz');
    },
    [quizCount, items, quizMode, handleStopAutoPlay, resetQuestionUiState, showToast]
  );

  const currentQuestion = questions[qIndex] || null;

  const finalizeAnswer = useCallback(
    (isCorrect: boolean, userDisplay: string, selectedIdx?: number) => {
      if (!currentQuestion || currentAnswered) return;

      playQuizSound(isCorrect ? 'correct' : 'wrong', soundVolume);
      const { autoMastered } = recordGrammarPracticeResult(currentQuestion.item.id, isCorrect);
      setMissCounts({ ...getGrammarMissCounts() });
      setCorrectCounts({ ...getGrammarCorrectCounts() });
      if (autoMastered) {
        setMastered(new Set(getGrammarMastered()));
        setVague(new Set(getGrammarVague()));
        awardLearningXp(5);
        onMasteryChanged?.();
        showToast(`No.${currentQuestion.item.id} が3回正解で自動習得済みになりました！`);
      }

      setCurrentAnswered({ isCorrect, userDisplay, selectedIdx, autoMastered });
      setRecords(prev => [...prev, { question: currentQuestion, isCorrect, userAnswerDisplay: userDisplay }]);

      if (isCorrect) {
        setQuizStreak(prev => {
          const next = prev + 1;
          setMaxQuizStreak(m => Math.max(m, next));
          return next;
        });
      } else {
        setQuizStreak(0);
      }

      // Speak correct sentence gently after answering
      speakWord(currentQuestion.targetPlainEn);
    },
    [currentQuestion, currentAnswered, soundVolume, onMasteryChanged, showToast]
  );

  const handleNextQuestion = useCallback(() => {
    stopSpeech();
    if (qIndex + 1 < questions.length) {
      setQIndex(i => i + 1);
      resetQuestionUiState();
    } else {
      // Complete quiz session
      const missedIds = records.filter(r => !r.isCorrect).map(r => r.question.item.id);
      if (missedIds.length > 0) {
        const saved = saveLastWrongGrammar(missedIds, '論表例文演習');
        setLastWrongInfo(saved);
      } else if (quizScope === 'last_wrong') {
        clearLastWrongGrammar();
        setLastWrongInfo(null);
      }

      const correctTotal = records.filter(r => r.isCorrect).length;
      const accuracyScore = Math.round((correctTotal / Math.max(1, questions.length)) * 1000);
      const durationSeconds = Math.max(5, Math.round((Date.now() - quizStartTime) / 1000));
      const estimatedXp = Math.max(10, Math.round(accuracyScore / 15) + questions.length * 5);

      recordQuizResult({
        score: accuracyScore,
        wordsPracticed: questions.length,
        durationSeconds,
      });
      setEarnedXpDisplay(estimatedXp);
      playQuizSound('fanfare', soundVolume);
      onMasteryChanged?.();
      setQuizPhase('summary');
    }
  }, [
    qIndex,
    questions.length,
    records,
    quizScope,
    quizStartTime,
    soundVolume,
    onMasteryChanged,
    resetQuestionUiState,
  ]);

  // Focus typing input when entering a typing question
  useEffect(() => {
    if (
      quizPhase === 'playing' &&
      currentQuestion &&
      (currentQuestion.type === 'cloze_typing' || currentQuestion.type === 'composition_typing') &&
      !currentAnswered
    ) {
      window.setTimeout(() => typingInputRef.current?.focus(), 80);
    }
  }, [quizPhase, currentQuestion, currentAnswered]);

  // Scramble interactions
  const availableScrambleTiles = useMemo(() => {
    if (!currentQuestion?.scrambleTiles) return [];
    const usedUids = new Set(selectedScrambleTiles.map(t => t.uid));
    return currentQuestion.scrambleTiles.filter(t => !usedUids.has(t.uid));
  }, [currentQuestion, selectedScrambleTiles]);

  const handlePickScrambleTile = (tile: ScrambleTile) => {
    if (currentAnswered) return;
    setSelectedScrambleTiles(prev => [...prev, tile]);
  };

  const handleRemoveScrambleTile = (uid: string) => {
    if (currentAnswered) return;
    setSelectedScrambleTiles(prev => prev.filter(t => t.uid !== uid));
  };

  const handleDropScrambleReorder = (targetIndex: number) => {
    if (draggedTileIdx === null || draggedTileIdx === targetIndex || currentAnswered) return;
    setSelectedScrambleTiles(prev => {
      const next = [...prev];
      const [moved] = next.splice(draggedTileIdx, 1);
      next.splice(targetIndex, 0, moved);
      return next;
    });
    setDraggedTileIdx(null);
  };

  const handleScrambleHint = () => {
    if (!currentQuestion?.correctTokenOrder || !currentQuestion.scrambleTiles || currentAnswered) return;
    const expectedOrder = currentQuestion.correctTokenOrder;
    // Find first mismatch or next position
    let matchCount = 0;
    while (
      matchCount < selectedScrambleTiles.length &&
      matchCount < expectedOrder.length &&
      selectedScrambleTiles[matchCount].text === expectedOrder[matchCount]
    ) {
      matchCount++;
    }
    if (matchCount >= expectedOrder.length) return;
    const neededText = expectedOrder[matchCount];
    const prefix = selectedScrambleTiles.slice(0, matchCount);
    const usedUids = new Set(prefix.map(t => t.uid));
    const nextTile = currentQuestion.scrambleTiles.find(
      t => t.text === neededText && !usedUids.has(t.uid)
    );
    if (nextTile) {
      setSelectedScrambleTiles([...prefix, nextTile]);
    }
  };

  const handleSubmitScramble = () => {
    if (!currentQuestion?.correctTokenOrder || currentAnswered) return;
    const built = `${selectedScrambleTiles.map(t => t.text).join(' ')}${currentQuestion.endingPunctuation}`;
    const expected = `${currentQuestion.correctTokenOrder.join(' ')}${currentQuestion.endingPunctuation}`;
    const isCorrect =
      selectedScrambleTiles.length === currentQuestion.correctTokenOrder.length &&
      isGrammarTextEquivalent(built, expected);
    finalizeAnswer(isCorrect, built || '（未入力）');
  };

  const handleSubmitTyping = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!currentQuestion || currentAnswered) return;
    const trimmed = typingInput.trim();
    if (!trimmed) return;

    if (currentQuestion.type === 'cloze_typing') {
      const expected = currentQuestion.blankAnswer || '';
      const accepted = currentQuestion.acceptedBlankAnswers || [];
      const isCorrect = isGrammarTextEquivalent(trimmed, expected, accepted);
      finalizeAnswer(isCorrect, trimmed);
    } else {
      const isCorrect = isGrammarTextEquivalent(trimmed, currentQuestion.targetPlainEn);
      finalizeAnswer(isCorrect, trimmed);
    }
  };

  const handleRevealNextWordInComposition = () => {
    if (!currentQuestion || currentAnswered) return;
    const words = currentQuestion.targetPlainEn.split(/\s+/).filter(Boolean);
    const nextCount = Math.min(words.length, revealedPrefixCount + 1);
    setRevealedPrefixCount(nextCount);
    setTypingInput(words.slice(0, nextCount).join(' ') + (nextCount < words.length ? ' ' : ''));
    typingInputRef.current?.focus();
  };

  const quizModesMeta: Array<{
    id: GrammarQuizMode;
    title: string;
    subtitle: string;
  }> = [
    {
      id: 'mixed',
      title: '総合ミックス演習',
      subtitle: '並び替え・4択・穴埋め記述・和訳判定をミックス',
    },
    {
      id: 'scramble',
      title: '語順整序・並び替え',
      subtitle: '単語タイルをタップ＆ドラッグして英文を組み立てる',
    },
    {
      id: 'cloze_choice',
      title: '空欄補充 (4択)',
      subtitle: '**太字**マークや重要文法語を4択から選択',
    },
    {
      id: 'cloze_typing',
      title: '空欄補充 (記述入力)',
      subtitle: '**太字**マークや文法ポイントをタイピング解答',
    },
    {
      id: 'translation_mcq',
      title: '日↔英 4択判定',
      subtitle: '和訳に合う英文・英文に合う和訳を素早く判定',
    },
    {
      id: 'composition_typing',
      title: '和文英訳タイピング',
      subtitle: '日本語訳から英文全体を構成するライティング練習',
    },
  ];

  const wrongRecords = useMemo(() => records.filter(r => !r.isCorrect), [records]);

  const formattedLastSync = useMemo(() => {
    if (!lastSyncedTime) return null;
    const d = new Date(lastSyncedTime);
    return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(
      d.getMinutes()
    ).padStart(2, '0')}`;
  }, [lastSyncedTime]);

  return (
    <div className="min-h-screen warm-canvas-bg text-[#1E1638] dark:text-[#F5F3FF] pb-24 md:pb-10">
      {/* Top Header */}
      <header className="sticky top-0 z-30 border-b border-purple-200/55 dark:border-purple-400/15 bg-white/85 dark:bg-[#191330]/88 backdrop-blur-xl">
        <div className="max-w-6xl mx-auto px-3 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-2">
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
              onClick={() => {
                handleStopAutoPlay();
                onBackToHome();
              }}
              className="p-2 rounded-xl border border-purple-200 dark:border-purple-800 bg-white dark:bg-[#1E1533] hover:border-[#C9A45C] text-purple-700 dark:text-purple-200 transition cursor-pointer shrink-0"
              aria-label="ホームへ戻る"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>

            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <BookOpenCheck className="w-4 h-4 sm:w-5 sm:h-5 text-purple-600 dark:text-purple-400 shrink-0" />
                <h1 className="text-sm sm:text-lg font-extrabold tracking-tight truncate">
                  論表例文データ
                </h1>
              </div>
              <div className="text-[10px] sm:text-[11px] font-mono text-[#645785] dark:text-purple-300/80 flex items-center gap-1.5 tabular-nums truncate">
                <span>全{items.length}文</span>
                <span>·</span>
                <span className="text-emerald-700 dark:text-emerald-400 font-bold">
                  習得 {mastered.size}
                </span>
                {formattedLastSync && (
                  <>
                    <span className="hidden sm:inline">·</span>
                    <span className="hidden sm:inline">同期 {formattedLastSync}</span>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {onOpenWordbook && (
              <button
                type="button"
                onClick={() => {
                  handleStopAutoPlay();
                  onOpenWordbook();
                }}
                className="p-2 sm:px-2.5 sm:py-2 rounded-xl border border-[#C9A45C]/65 bg-[#FAF4E8] dark:bg-[#261F47] hover:border-purple-500 text-purple-800 dark:text-[#E4C988] text-xs font-extrabold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0"
                title="LEAP英単語帳へ切替"
              >
                <BookOpen className="w-4 h-4 shrink-0" />
                <span className="hidden lg:inline">単語図鑑</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setIsPdfModalOpen(true)}
              className="p-2 sm:px-3 sm:py-2 rounded-xl border border-purple-500 bg-purple-600 hover:bg-purple-500 text-white text-xs font-extrabold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0"
              title="論表例文リストのPDF出力・小テスト印刷"
            >
              <Printer className="w-4 h-4" />
              <span className="hidden md:inline">PDF・小テスト</span>
            </button>

            {onSyncSheet && (
              <button
                type="button"
                onClick={onSyncSheet}
                disabled={isSyncingSheet}
                className="p-2 rounded-xl border border-[#C9A45C]/55 bg-white dark:bg-[#1E1533] hover:border-[#C9A45C] text-purple-700 dark:text-purple-200 transition cursor-pointer disabled:opacity-60 shrink-0"
                title="スプレッドシートの論表例文データを最新に同期"
                aria-label="シート同期"
              >
                <RefreshCw className={`w-4 h-4 ${isSyncingSheet ? 'animate-spin' : ''}`} />
              </button>
            )}
          </div>
        </div>

        {/* Mode Tabs: List vs Problem Arena */}
        <div className="max-w-6xl mx-auto px-3.5 sm:px-6 pb-2.5 flex items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('list')}
            className={`flex-1 sm:flex-none px-4 py-2 rounded-xl border text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 transition cursor-pointer ${
              activeTab === 'list'
                ? 'bg-purple-600 border-purple-600 text-white shadow-sm'
                : 'bg-white dark:bg-[#1E1533] border-purple-200 dark:border-purple-800 text-[#4B386B] dark:text-purple-200 hover:border-[#C9A45C]'
            }`}
          >
            <List className="w-4 h-4" />
            <span>例文リスト ({filteredItems.length})</span>
          </button>

          <button
            type="button"
            onClick={() => {
              handleStopAutoPlay();
              setActiveTab('quiz');
            }}
            className={`flex-1 sm:flex-none px-4 py-2 rounded-xl border text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 transition cursor-pointer ${
              activeTab === 'quiz'
                ? 'bg-purple-600 border-purple-600 text-white shadow-sm'
                : 'bg-white dark:bg-[#1E1533] border-purple-200 dark:border-purple-800 text-[#4B386B] dark:text-purple-200 hover:border-[#C9A45C]'
            }`}
          >
            <Gamepad2 className="w-4 h-4" />
            <span>文法問題演習</span>
          </button>
        </div>
      </header>

      {/* Toast Feedback */}
      {actionToast && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-50 bg-[#2F2657] border border-[#C9A45C] text-white text-xs font-bold px-4 py-2.5 rounded-xl shadow-xl flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{actionToast}</span>
        </div>
      )}

      <main className="max-w-6xl mx-auto px-3.5 sm:px-6 py-4 sm:py-6 space-y-4">
        {/* ================= TAB 1: WORDBOOK-STYLE GRAMMAR LIST ================= */}
        {activeTab === 'list' && (
          <>
            {/* Search & Quick Controls Card (Uncluttered: Filter Drawer opens on button click) */}
            <section className="rounded-2xl border border-purple-200/70 dark:border-purple-400/20 bg-white dark:bg-[#1F183B] p-3 sm:p-4 shadow-sm space-y-2.5">
              <div className="flex flex-col md:flex-row gap-2">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-purple-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={e => {
                      setSearchQuery(e.target.value);
                      setDisplayLimit(60);
                    }}
                    placeholder="No.・英語例文・日本語訳・章・構文で検索..."
                    className="w-full pl-10 pr-9 py-2 rounded-xl border border-purple-200 dark:border-purple-800 bg-purple-50/50 dark:bg-[#130D21] text-sm focus:outline-none focus:border-purple-500"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-purple-400 hover:text-purple-700 cursor-pointer"
                      aria-label="検索をクリア"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>

                <div className="flex items-center justify-between md:justify-end gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setIsFilterOpen(o => !o)}
                    aria-expanded={isFilterOpen}
                    className={`px-3 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0 ${
                      isFilterOpen || activeFilterCount > 0
                        ? 'bg-purple-600 border-purple-600 text-white shadow-sm'
                        : 'bg-purple-50/80 dark:bg-[#251B3D] border-purple-200 dark:border-purple-800 text-[#3D2B5A] dark:text-purple-200 hover:border-purple-400'
                    }`}
                  >
                    <Filter className="w-3.5 h-3.5" />
                    <span>絞り込み</span>
                    {activeFilterCount > 0 && (
                      <span className="tabular-nums text-[10px] px-1.5 py-0.5 rounded-md bg-white/25 text-white font-extrabold">
                        {activeFilterCount}
                      </span>
                    )}
                    <ChevronDown
                      className={`w-3.5 h-3.5 transition-transform ${isFilterOpen ? 'rotate-180' : ''}`}
                    />
                  </button>

                  {/* View Style Switcher */}
                  <div className="inline-flex rounded-xl border border-purple-200 dark:border-purple-800 overflow-hidden bg-purple-50/70 dark:bg-[#130D21] p-0.5">
                    <button
                      type="button"
                      onClick={() => setViewStyle('card')}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 transition ${
                        viewStyle === 'card'
                          ? 'bg-purple-600 text-white shadow-xs'
                          : 'text-[#4B386B] dark:text-purple-200'
                      }`}
                      title="カード表示"
                    >
                      <LayoutGrid className="w-3.5 h-3.5" />
                      <span>カード</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewStyle('compact')}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 transition ${
                        viewStyle === 'compact'
                          ? 'bg-purple-600 text-white shadow-xs'
                          : 'text-[#4B386B] dark:text-purple-200'
                      }`}
                      title="一覧表示"
                    >
                      <List className="w-3.5 h-3.5" />
                      <span>一覧</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Collapsible Filter Drawer (Chapters 1-24, Patterns, Range, Status, Sort, Batch Actions) */}
              {isFilterOpen && (
                <div className="pt-3 border-t border-purple-100 dark:border-purple-400/16 space-y-3.5 animate-card-enter">
                  {/* Chapter Filter (1-24) */}
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-extrabold text-[#594E78] dark:text-purple-300">
                        章で絞り込む（全24章）:
                      </span>
                      {hasActiveFilter && (
                        <button
                          type="button"
                          onClick={handleResetAllFilters}
                          className="text-xs font-bold text-rose-600 dark:text-rose-300 hover:underline cursor-pointer flex items-center gap-1"
                        >
                          <X className="w-3.5 h-3.5" />
                          <span>絞り込みをすべて解除</span>
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                      <select
                        value={selectedTopicId}
                        onChange={e => {
                          setSelectedTopicId(e.target.value as 'all' | GrammarTopicId);
                          setDisplayLimit(60);
                        }}
                        className="px-2.5 py-2 rounded-xl border border-purple-200 dark:border-purple-800 bg-purple-50/40 dark:bg-[#130D21] text-xs font-bold cursor-pointer"
                        aria-label="章を選択"
                      >
                        <option value="all">すべての章 ({items.length}文)</option>
                        {GRAMMAR_TOPICS.map(t => (
                          <option key={t.id} value={t.id}>
                            {t.label} ({t.rangeText} / {topicCounts.get(t.id) || 0}文)
                          </option>
                        ))}
                      </select>

                      <select
                        value={selectedPatternId}
                        onChange={e => {
                          setSelectedPatternId(e.target.value as 'all' | GrammarPatternId);
                          setDisplayLimit(60);
                        }}
                        className="px-2.5 py-2 rounded-xl border border-purple-200 dark:border-purple-800 bg-purple-50/40 dark:bg-[#130D21] text-xs font-bold cursor-pointer"
                        aria-label="表現パターンを選択"
                      >
                        <option value="all">すべての表現パターン</option>
                        {GRAMMAR_PATTERNS.map(p => (
                          <option key={p.id} value={p.id}>
                            {p.label} ({patternCounts.get(p.id) || 0}文)
                          </option>
                        ))}
                      </select>

                      <select
                        value={selectedRangeKey}
                        onChange={e => {
                          setSelectedRangeKey(e.target.value);
                          setDisplayLimit(60);
                        }}
                        className="px-2.5 py-2 rounded-xl border border-purple-200 dark:border-purple-800 bg-purple-50/40 dark:bg-[#130D21] text-xs font-bold cursor-pointer"
                        aria-label="番号範囲"
                      >
                        <option value="all">全番号範囲 (1〜{maxId})</option>
                        {rangeBuckets.map(b => (
                          <option key={b.key} value={b.key}>
                            No.{b.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* All 24 Chapter Quick Buttons */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedTopicId('all');
                          setDisplayLimit(60);
                        }}
                        className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold transition cursor-pointer whitespace-nowrap shrink-0 ${
                          selectedTopicId === 'all'
                            ? 'bg-purple-600 border-purple-600 text-white'
                            : 'bg-white dark:bg-[#130D21] border-purple-200 dark:border-purple-800 text-[#4B386B] dark:text-purple-200 hover:border-purple-400'
                        }`}
                      >
                        全章
                      </button>
                      {GRAMMAR_TOPICS.map(topic => {
                        const active = selectedTopicId === topic.id;
                        return (
                          <button
                            key={topic.id}
                            type="button"
                            onClick={() => {
                              setSelectedTopicId(prev => (prev === topic.id ? 'all' : topic.id));
                              setDisplayLimit(60);
                            }}
                            className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold transition cursor-pointer whitespace-nowrap shrink-0 tabular-nums ${
                              active
                                ? 'bg-purple-600 border-purple-600 text-white'
                                : 'bg-purple-50/70 dark:bg-[#23193B] border-purple-200 dark:border-purple-800 text-[#3D2B5A] dark:text-purple-200 hover:border-purple-400'
                            }`}
                            title={`${topic.label} (No.${topic.rangeText})`}
                          >
                            {topic.shortLabel} ({topic.rangeText})
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Quick Pattern Chips */}
                  <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-purple-100/80 dark:border-purple-900/40">
                    <span className="text-[11px] font-bold text-purple-700 dark:text-purple-300 whitespace-nowrap shrink-0 mr-1">
                      表現パターン:
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedPatternId('all');
                        setDisplayLimit(60);
                      }}
                      className={`px-2 py-0.5 rounded-lg border text-[11px] font-bold transition cursor-pointer whitespace-nowrap shrink-0 ${
                        selectedPatternId === 'all'
                          ? 'bg-[#2F2657] border-[#2F2657] text-white dark:bg-purple-500 dark:border-purple-500'
                          : 'bg-white dark:bg-[#130D21] border-[#C9A45C]/55 dark:border-purple-800 text-[#4B386B] dark:text-purple-200'
                      }`}
                    >
                      すべて
                    </button>
                    {GRAMMAR_PATTERNS.map(pat => {
                      const active = selectedPatternId === pat.id;
                      return (
                        <button
                          key={pat.id}
                          type="button"
                          onClick={() => {
                            setSelectedPatternId(prev => (prev === pat.id ? 'all' : pat.id));
                            setDisplayLimit(60);
                          }}
                          className={`px-2 py-0.5 rounded-lg border text-[11px] font-bold transition cursor-pointer whitespace-nowrap shrink-0 ${
                            active
                              ? 'bg-[#2F2657] border-[#2F2657] text-white dark:bg-purple-500 dark:border-purple-500'
                              : 'bg-white dark:bg-[#130D21] border-[#C9A45C]/55 dark:border-purple-800 text-[#4B386B] dark:text-purple-200 hover:border-[#C9A45C]'
                          }`}
                        >
                          {pat.label}
                        </button>
                      );
                    })}
                  </div>

                  {/* Status Filter */}
                  <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-purple-100/80 dark:border-purple-900/40">
                    <span className="text-[11px] font-bold text-[#645785] dark:text-purple-300 mr-1">
                      状態:
                    </span>
                    {(
                      [
                        { id: 'all', label: 'すべて' },
                        { id: 'unmemorized', label: '未習得' },
                        { id: 'vague', label: 'あいまい' },
                        { id: 'mastered', label: '習得済み' },
                        { id: 'bookmarked', label: 'ブックマーク' },
                        { id: 'with_notes', label: '構文・備考あり' },
                      ] as const
                    ).map(opt => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setStatusFilter(opt.id);
                          setDisplayLimit(60);
                        }}
                        className={`px-2.5 py-1 rounded-lg border text-xs font-bold transition cursor-pointer whitespace-nowrap shrink-0 ${
                          statusFilter === opt.id
                            ? 'bg-purple-600 border-purple-600 text-white'
                            : 'bg-purple-50 dark:bg-[#23193B] border-purple-200 dark:border-purple-800 text-[#3D2B5A] dark:text-purple-200'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>

                  {/* Sort Order & Batch Actions */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-purple-100/80 dark:border-purple-900/40">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] font-bold text-[#645785] dark:text-purple-300 mr-1">
                        並び順:
                      </span>
                      {(
                        [
                          { id: 'id_asc', label: '番号順' },
                          { id: 'id_desc', label: '逆順' },
                          { id: 'most_missed', label: 'ミス多い順' },
                          { id: 'random', label: 'ランダム' },
                        ] as const
                      ).map(opt => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            if (opt.id === 'random') setRandomSeed(s => s + 1);
                            setSortMode(opt.id);
                          }}
                          className={`px-2.5 py-1 rounded-lg border text-xs font-bold transition cursor-pointer whitespace-nowrap shrink-0 ${
                            sortMode === opt.id
                              ? 'bg-[#2F2657] border-[#2F2657] text-white dark:bg-purple-500 dark:border-purple-500'
                              : 'bg-white dark:bg-[#130D21] border-purple-200 dark:border-purple-800 text-[#3D2B5A] dark:text-purple-200'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={handleBulkMasterFiltered}
                        className="px-2.5 py-1 rounded-lg border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-200 text-xs font-bold cursor-pointer whitespace-nowrap shrink-0"
                      >
                        表示範囲を習得済みにする
                      </button>
                      {!showResetAllConfirm ? (
                        <button
                          type="button"
                          onClick={() => setShowResetAllConfirm(true)}
                          className="px-2.5 py-1 rounded-lg border border-purple-200 dark:border-purple-800 bg-white dark:bg-[#130D21] hover:border-rose-400 text-[#4B386B] dark:text-purple-200 text-xs font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>未暗記を全リセット</span>
                        </button>
                      ) : (
                        <div className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-rose-300 dark:border-rose-700 bg-rose-50/90 dark:bg-rose-950/50 px-2 py-1">
                          <button
                            type="button"
                            onClick={() => handleResetAllGrammar(false)}
                            className="px-2 py-0.5 rounded bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-bold cursor-pointer whitespace-nowrap"
                          >
                            未暗記回数のみ
                          </button>
                          <button
                            type="button"
                            onClick={() => handleResetAllGrammar(true)}
                            className="px-2 py-0.5 rounded bg-[#2F2657] hover:bg-[#3F2C69] text-white text-[11px] font-bold cursor-pointer whitespace-nowrap"
                          >
                            全状態もリセット
                          </button>
                          <button
                            type="button"
                            onClick={() => setShowResetAllConfirm(false)}
                            className="px-1.5 py-0.5 text-[11px] font-bold text-[#594E78] dark:text-purple-200 cursor-pointer"
                          >
                            取消
                          </button>
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={handleExportCsv}
                        className="px-2.5 py-1 rounded-lg border border-purple-200 dark:border-purple-800 bg-white dark:bg-[#130D21] text-xs font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>CSV</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Memorization Red-Sheet + Auto-Play + Print/Quiz Toolbar */}
              <div className="pt-2.5 border-t border-purple-100 dark:border-purple-400/16 flex flex-wrap items-center justify-between gap-2.5">
                {/* Red Sheet Modes */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-bold text-rose-700 dark:text-rose-300 flex items-center gap-1 mr-1 whitespace-nowrap shrink-0">
                    {concealMode === 'none' ? (
                      <Eye className="w-3.5 h-3.5" />
                    ) : (
                      <EyeOff className="w-3.5 h-3.5" />
                    )}
                    <span>赤シート:</span>
                  </span>
                  {(
                    [
                      { id: 'none', label: 'OFF' },
                      { id: 'meaning', label: '和訳を隠す' },
                      { id: 'english', label: '英語を隠す' },
                      { id: 'bold', label: '**太字**を隠す' },
                    ] as const
                  ).map(opt => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => handleChangeConceal(opt.id)}
                      className={`px-2.5 py-1 rounded-lg border text-xs font-bold transition cursor-pointer whitespace-nowrap shrink-0 ${
                        concealMode === opt.id
                          ? 'bg-rose-600 border-rose-600 text-white'
                          : 'bg-white dark:bg-[#130D21] border-purple-200 dark:border-purple-800 text-[#4B386B] dark:text-purple-200 hover:border-rose-400'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                {/* Right Controls: Reset, Audio & Shadowing Player, PDF Print, Start Quiz */}
                <div className="flex flex-wrap items-center gap-2 ml-auto">
                  {!showResetAllConfirm ? (
                    <button
                      type="button"
                      onClick={() => setShowResetAllConfirm(true)}
                      className="px-2.5 py-1.5 rounded-lg border border-purple-200 dark:border-purple-800 bg-white dark:bg-[#130D21] hover:border-rose-400 text-[#4B386B] dark:text-purple-200 text-xs font-bold flex items-center gap-1 transition cursor-pointer whitespace-nowrap shrink-0"
                      title="未暗記回数や状態をすべてリセット"
                    >
                      <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                      <span>未暗記リセット</span>
                    </button>
                  ) : (
                    <div className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-rose-300 dark:border-rose-700 bg-rose-50/95 dark:bg-rose-950/60 px-2 py-1">
                      <button
                        type="button"
                        onClick={() => handleResetAllGrammar(false)}
                        className="px-2 py-0.5 rounded bg-rose-600 hover:bg-rose-500 text-white text-[10px] font-bold cursor-pointer whitespace-nowrap"
                      >
                        未暗記回数のみ
                      </button>
                      <button
                        type="button"
                        onClick={() => handleResetAllGrammar(true)}
                        className="px-2 py-0.5 rounded bg-[#2F2657] hover:bg-[#3F2C69] text-white text-[10px] font-bold cursor-pointer whitespace-nowrap"
                      >
                        全状態も
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowResetAllConfirm(false)}
                        className="px-1.5 py-0.5 text-[10px] font-bold text-[#594E78] dark:text-purple-200 cursor-pointer"
                      >
                        取消
                      </button>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => setIsAudioPlayerActive(prev => !prev)}
                    disabled={filteredItems.length === 0}
                    className={`px-3 py-1.5 rounded-lg border text-xs font-bold flex items-center gap-1.5 transition cursor-pointer disabled:opacity-40 whitespace-nowrap shrink-0 ${
                      isAudioPlayerActive
                        ? 'bg-purple-600 border-purple-600 text-white'
                        : 'bg-white dark:bg-[#130D21] border-purple-200 dark:border-purple-800 text-purple-700 dark:text-purple-200 hover:border-purple-400'
                    }`}
                  >
                    <Headphones className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {isAudioPlayerActive ? '音声プレイヤーを閉じる' : '音声・シャドーイング'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setIsPdfModalOpen(true)}
                    disabled={filteredItems.length === 0}
                    className="px-3 py-1.5 rounded-lg border border-[#C9A45C] bg-white dark:bg-[#130D21] hover:border-purple-500 text-[#2F2657] dark:text-[#E4C988] text-xs font-extrabold flex items-center gap-1.5 transition cursor-pointer disabled:opacity-40 whitespace-nowrap shrink-0"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>PDF出力</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setQuizScope('filtered');
                      startQuizWithItems(filteredItems, quizCount);
                    }}
                    disabled={filteredItems.length === 0}
                    className="px-3 py-1.5 rounded-lg bg-[#2F2657] hover:bg-[#3A2860] dark:bg-purple-500 dark:hover:bg-purple-400 text-white text-xs font-extrabold flex items-center gap-1.5 transition cursor-pointer disabled:opacity-40 whitespace-nowrap shrink-0"
                  >
                    <Gamepad2 className="w-3.5 h-3.5 text-[#E4C988] dark:text-white" />
                    <span>この範囲で演習</span>
                  </button>
                </div>
              </div>
            </section>

            {/* Count / Legend bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-[#594E78] dark:text-purple-300/85">
              <div className="tabular-nums flex flex-wrap items-center gap-2">
                <span>
                  表示中 <strong className="text-[#1E1638] dark:text-white">{visibleItems.length}</strong> /{' '}
                  {filteredItems.length} 文
                </span>
                <span>·</span>
                <span>太字マーカー付き {boldCount} 文</span>
                {hasActiveFilter && (
                  <>
                    <span>·</span>
                    <span className="font-bold text-purple-700 dark:text-purple-300">
                      絞込: {activeScopeLabel}
                    </span>
                    <button
                      type="button"
                      onClick={handleResetAllFilters}
                      className="text-rose-600 dark:text-rose-300 font-bold hover:underline cursor-pointer"
                    >
                      解除
                    </button>
                  </>
                )}
                <span>·</span>
                <span className="text-[#7C5D24] dark:text-[#E4C988] font-bold">
                  タップで詳細・解説を表示
                </span>
              </div>
            </div>

            {/* Sentence Cards / Compact Rows (Primary Main Content) */}
            {filteredItems.length === 0 ? (
              <div className="rounded-2xl border border-purple-200 dark:border-purple-800 bg-white dark:bg-[#1F183B] p-10 text-center space-y-3">
                <p className="text-sm font-bold text-[#594E78] dark:text-purple-200">
                  条件に一致する例文が見つかりませんでした
                </p>
                <button
                  type="button"
                  onClick={handleResetAllFilters}
                  className="px-4 py-2 rounded-xl bg-purple-600 text-white text-xs font-bold cursor-pointer"
                >
                  フィルターをリセット
                </button>
              </div>
            ) : (
              <div className={viewStyle === 'card' ? 'space-y-4' : 'space-y-2.5'}>
                {visibleItems.map(item => {
                  const enParts = splitByBackslash(item.exampleEn);
                  const jpParts = splitByBackslash(item.meaningJp);
                  const isMastered = mastered.has(item.id);
                  const isVague = vague.has(item.id);
                  const isBookmarked = bookmarks.has(item.id);
                  const isPeeked = peekIds.has(item.id);
                  const missCount = missCounts[item.id] || 0;
                  const correctCount = correctCounts[item.id] || 0;
                  const topicMeta = classifyGrammarTopic(item);
                  const personalMemo = userNotes[item.id];
                  const isCurrentlyPlaying =
                    isAudioPlayerActive && activeAudioItemId === item.id;

                  return (
                    <article
                      key={item.id}
                      id={`grammar-card-${item.id}`}
                      onClick={() => setDetailItemId(item.id)}
                      className={`group rounded-2xl border transition cursor-pointer ${
                        isCurrentlyPlaying
                          ? 'border-amber-500 ring-2 ring-amber-400/50 bg-amber-50/40 dark:bg-amber-950/20'
                          : isMastered
                          ? 'border-emerald-300/80 dark:border-emerald-800/70 bg-white dark:bg-[#1F183B] hover:border-purple-500 dark:hover:border-purple-400'
                          : isVague
                          ? 'border-amber-300/80 dark:border-amber-800/70 bg-white dark:bg-[#1F183B] hover:border-purple-500 dark:hover:border-purple-400'
                          : 'border-[#C9A45C]/55 dark:border-purple-800/65 bg-white dark:bg-[#1F183B] hover:border-purple-500 dark:hover:border-purple-400'
                      } ${
                        viewStyle === 'card'
                          ? 'p-5 sm:p-6 md:p-7 space-y-4'
                          : 'p-3.5 sm:p-4.5 space-y-2.5'
                      } shadow-sm hover:shadow-md`}
                    >
                      {/* Card Header Row */}
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-mono tabular-nums">
                          <span className="font-black text-purple-700 dark:text-purple-300 text-sm">
                            No.{item.id}
                          </span>
                          <span className="text-purple-300 dark:text-purple-700">·</span>
                          <span className="font-sans font-bold text-[#645785] dark:text-purple-200">
                            {topicMeta.shortLabel}
                          </span>
                          {(correctCount > 0 || missCount > 0) && (
                            <span className="text-[11px] text-[#645785] dark:text-purple-300/75">
                              · 正解 {correctCount} / ミス {missCount}
                            </span>
                          )}
                          {item.syntax && (
                            <span className="text-[11px] font-sans font-bold text-purple-700 dark:text-purple-300">
                              · 構文あり
                            </span>
                          )}
                        </div>

                        <div
                          className="flex flex-wrap items-center gap-1.5"
                          onClick={e => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={() => speakWord(enParts.join(' '))}
                            className="p-2 rounded-lg border border-purple-200 dark:border-purple-800 bg-purple-50 dark:bg-[#241A3B] hover:border-purple-400 text-purple-700 dark:text-purple-300 transition cursor-pointer shrink-0"
                            title="英文を読み上げ"
                            aria-label={`No.${item.id}を読み上げ`}
                          >
                            <Volume2 className="w-4 h-4" />
                          </button>

                          <button
                            type="button"
                            onClick={() => handleToggleBookmark(item.id)}
                            className={`p-2 rounded-lg border transition cursor-pointer shrink-0 ${
                              isBookmarked
                                ? 'bg-amber-100 dark:bg-amber-900/40 border-amber-400 text-amber-600 dark:text-amber-300'
                                : 'bg-white dark:bg-[#130D21] border-purple-200 dark:border-purple-800 text-purple-300 hover:text-amber-500'
                            }`}
                            title="ブックマーク"
                            aria-label="ブックマーク切替"
                          >
                            <Star className={`w-4 h-4 ${isBookmarked ? 'fill-current' : ''}`} />
                          </button>

                          {/* Status buttons */}
                          <div className="inline-flex rounded-lg border border-purple-200 dark:border-purple-800 overflow-hidden bg-white dark:bg-[#130D21]">
                            <button
                              type="button"
                              onClick={() => handleSelectStatus(item.id, 'unmemorized')}
                              className={`px-2 py-1.5 text-[11px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 ${
                                !isMastered && !isVague
                                  ? 'bg-rose-600 text-white'
                                  : 'text-[#645785] dark:text-purple-300 hover:bg-purple-50 dark:hover:bg-purple-900/30'
                              }`}
                              title="未習得"
                            >
                              <Circle className="w-3 h-3" />
                              <span className="hidden sm:inline">未習得</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleSelectStatus(item.id, 'vague')}
                              className={`px-2 py-1.5 text-[11px] font-bold flex items-center gap-1 border-l border-purple-200 dark:border-purple-800 cursor-pointer whitespace-nowrap shrink-0 ${
                                isVague
                                  ? 'bg-amber-500 text-white'
                                  : 'text-[#645785] dark:text-purple-300 hover:bg-purple-50 dark:hover:bg-purple-900/30'
                              }`}
                              title="あいまい"
                            >
                              <AlertTriangle className="w-3 h-3" />
                              <span className="hidden sm:inline">あいまい</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleSelectStatus(item.id, 'mastered')}
                              className={`px-2 py-1.5 text-[11px] font-bold flex items-center gap-1 border-l border-purple-200 dark:border-purple-800 cursor-pointer whitespace-nowrap shrink-0 ${
                                isMastered
                                  ? 'bg-emerald-600 text-white'
                                  : 'text-[#645785] dark:text-purple-300 hover:bg-purple-50 dark:hover:bg-purple-900/30'
                              }`}
                              title="習得済み"
                            >
                              <CheckCircle2 className="w-3 h-3" />
                              <span className="hidden sm:inline">習得</span>
                            </button>
                            {(missCount > 0 || isMastered || isVague) && (
                              <button
                                type="button"
                                onClick={() => handleResetGrammarItem(item.id)}
                                className="px-2 py-1.5 text-[11px] font-bold flex items-center border-l border-purple-200 dark:border-purple-800 text-[#645785] dark:text-purple-300 hover:bg-purple-50 dark:hover:bg-purple-900/30 cursor-pointer shrink-0"
                                title="この例文の未暗記回数・状態をリセット"
                                aria-label="未暗記回数・状態をリセット"
                              >
                                <RotateCcw className="w-3 h-3" />
                              </button>
                            )}
                          </div>

                          <button
                            type="button"
                            onClick={() => setDetailItemId(item.id)}
                            className="px-2.5 py-1.5 rounded-lg border border-purple-300 dark:border-purple-700 bg-purple-50 dark:bg-[#241A3B] hover:bg-purple-600 hover:text-white hover:border-purple-600 text-purple-700 dark:text-purple-200 text-xs font-bold flex items-center gap-1 transition cursor-pointer whitespace-nowrap shrink-0"
                            title="詳しい文法解説を開く"
                          >
                            <BookOpen className="w-3.5 h-3.5" />
                            <span>詳細・解説</span>
                          </button>
                        </div>
                      </div>

                      {/* Main Content: Hero English & Japanese Sentences */}
                      <div
                        className={
                          viewStyle === 'card'
                            ? 'space-y-3'
                            : 'grid grid-cols-1 md:grid-cols-2 gap-3 items-start'
                        }
                      >
                        {/* English Block */}
                        <div className="space-y-2">
                          {enParts.map((part, pIdx) => (
                            <div key={pIdx} className="flex items-start gap-2.5">
                              {enParts.length > 1 && (
                                <button
                                  type="button"
                                  onClick={e => {
                                    e.stopPropagation();
                                    speakWord(part);
                                  }}
                                  className="mt-1.5 p-1.5 rounded-lg hover:bg-purple-100 dark:hover:bg-purple-900/50 text-purple-500 hover:text-purple-700 dark:hover:text-purple-200 shrink-0 cursor-pointer"
                                  title="この文を読み上げ"
                                >
                                  <Volume2 className="w-4 h-4" />
                                </button>
                              )}
                              <div
                                className={
                                  viewStyle === 'card'
                                    ? 'text-lg sm:text-[21px] md:text-[23px] font-medium leading-relaxed text-[#180D2B] dark:text-white tracking-[0.005em]'
                                    : 'text-base sm:text-lg font-medium leading-relaxed text-[#180D2B] dark:text-white'
                                }
                              >
                                <GrammarRichText
                                  text={part}
                                  concealBold={concealMode === 'bold'}
                                  concealAll={concealMode === 'english'}
                                  isRevealed={isPeeked}
                                  onReveal={() => togglePeekItem(item.id)}
                                />
                              </div>
                            </div>
                          ))}
                        </div>

                        {/* Japanese Meaning Block */}
                        <div
                          className={`space-y-1.5 ${
                            viewStyle === 'card'
                              ? 'pt-2.5 border-t border-purple-100 dark:border-purple-400/15'
                              : 'md:pl-4 md:border-l border-purple-100 dark:border-purple-400/15'
                          }`}
                        >
                          {jpParts.map((part, pIdx) => (
                            <div
                              key={pIdx}
                              className={
                                viewStyle === 'card'
                                  ? 'text-sm sm:text-base font-medium leading-relaxed text-[#4B386B] dark:text-purple-100/95'
                                  : 'text-xs sm:text-sm font-medium leading-relaxed text-[#4B386B] dark:text-purple-100/90'
                              }
                            >
                              <GrammarRichText
                                text={part}
                                concealBold={concealMode === 'bold'}
                                concealAll={concealMode === 'meaning'}
                                isRevealed={isPeeked}
                                onReveal={() => togglePeekItem(item.id)}
                              />
                            </div>
                          ))}
                        </div>
                      </div>

                      {/* Optional Syntax, Notes & Personal Memo */}
                      {(item.syntax || item.note || personalMemo) && (
                        <div className="pt-2.5 border-t border-dashed border-purple-200/60 dark:border-purple-400/16 space-y-1 text-xs sm:text-[13px]">
                          {item.syntax && (
                            <div className="flex items-start gap-2 text-[#7C5D24] dark:text-[#E4C988]">
                              <span className="font-extrabold shrink-0">構文:</span>
                              <GrammarRichText text={item.syntax} />
                            </div>
                          )}
                          {item.note && (
                            <div className="flex items-start gap-2 text-[#594E78] dark:text-purple-200/80">
                              <span className="font-extrabold shrink-0">備考:</span>
                              <GrammarRichText text={item.note} />
                            </div>
                          )}
                          {personalMemo && (
                            <div className="flex items-start gap-2 text-purple-700 dark:text-purple-200 font-semibold">
                              <PenLine className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                              <span>{personalMemo}</span>
                            </div>
                          )}
                        </div>
                      )}
                    </article>
                  );
                })}

                {visibleItems.length < filteredItems.length && (
                  <div className="pt-2 flex justify-center">
                    <button
                      type="button"
                      onClick={() => setDisplayLimit(l => l + 60)}
                      className="px-6 py-3 rounded-xl border border-[#C9A45C]/70 bg-white dark:bg-[#1F183B] hover:border-purple-500 text-xs sm:text-sm font-extrabold text-purple-700 dark:text-purple-200 transition cursor-pointer"
                    >
                      さらに表示する（残り {filteredItems.length - visibleItems.length} 文）
                    </button>
                  </div>
                )}
              </div>
            )}
          </>
        )}

        {/* ================= TAB 2: INTERACTIVE GRAMMAR PROBLEM ARENA ================= */}
        {activeTab === 'quiz' && (
          <>
            {/* SETUP VIEW */}
            {quizPhase === 'setup' && (
              <div className="space-y-5">
                {lastWrongGrammarItems.length > 0 && (
                  <div className="rounded-2xl border-2 border-rose-300/80 dark:border-rose-700/70 bg-rose-50/85 dark:bg-[#241324] p-4 sm:p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2 text-xs font-extrabold text-rose-700 dark:text-rose-300">
                        <RotateCcw className="w-4 h-4 shrink-0" />
                        <span>前回の誤答 {lastWrongGrammarItems.length} 問が記録されています</span>
                      </div>
                      <div className="text-xs text-[#594E78] dark:text-purple-200/80 truncate">
                        間違えた構文・例文だけを即座に解き直せます
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          startQuizWithItems(
                            lastWrongGrammarItems,
                            lastWrongGrammarItems.length,
                            'mixed'
                          )
                        }
                        className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold flex items-center gap-1.5 shadow-sm transition cursor-pointer whitespace-nowrap"
                      >
                        <Shuffle className="w-3.5 h-3.5" />
                        <span>総合で即解き直し</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          startQuizWithItems(
                            lastWrongGrammarItems,
                            lastWrongGrammarItems.length,
                            'cloze_typing'
                          )
                        }
                        className="px-3 py-2 rounded-xl border border-rose-300 dark:border-rose-700 bg-white dark:bg-[#1F183B] text-rose-700 dark:text-rose-200 text-xs font-bold hover:border-rose-500 transition cursor-pointer whitespace-nowrap"
                      >
                        空欄記述で
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          startQuizWithItems(
                            lastWrongGrammarItems,
                            lastWrongGrammarItems.length,
                            'scramble'
                          )
                        }
                        className="px-3 py-2 rounded-xl border border-rose-300 dark:border-rose-700 bg-white dark:bg-[#1F183B] text-rose-700 dark:text-rose-200 text-xs font-bold hover:border-rose-500 transition cursor-pointer whitespace-nowrap"
                      >
                        並び替えで
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          clearLastWrongGrammar();
                          setLastWrongInfo(null);
                          if (quizScope === 'last_wrong') setQuizScope('all');
                        }}
                        className="px-2.5 py-2 rounded-xl border border-purple-200 dark:border-purple-800 bg-white/80 dark:bg-[#1F183B] text-[11px] font-bold text-[#645785] dark:text-purple-300 hover:text-rose-600 transition cursor-pointer whitespace-nowrap"
                      >
                        クリア
                      </button>
                    </div>
                  </div>
                )}

                <section className="rounded-2xl border border-[#C9A45C]/60 dark:border-purple-400/20 bg-white dark:bg-[#1F183B] p-4 sm:p-6 shadow-sm space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="text-[11px] font-mono font-bold uppercase tracking-widest text-purple-700 dark:text-purple-300">
                        GRAMMAR ARENA
                      </div>
                      <h2 className="text-base sm:text-xl font-extrabold">
                        1. 問題形式を選ぶ
                      </h2>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-3">
                    {quizModesMeta.map(m => {
                      const active = quizMode === m.id;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => setQuizMode(m.id)}
                          className={`p-3.5 sm:p-4 rounded-2xl border-2 text-left transition cursor-pointer space-y-1 ${
                            active
                              ? 'bg-purple-600 border-purple-600 text-white shadow-md'
                              : 'bg-purple-50/50 dark:bg-[#141026] border-purple-200/60 dark:border-purple-400/16 hover:border-[#C9A45C] text-[#1E1638] dark:text-white'
                          }`}
                        >
                          <div className="text-sm font-extrabold">{m.title}</div>
                          <div
                            className={`text-xs leading-relaxed ${
                              active ? 'text-purple-100' : 'text-[#594E78] dark:text-purple-200/75'
                            }`}
                          >
                            {m.subtitle}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </section>

                <section className="rounded-2xl border border-[#C9A45C]/60 dark:border-purple-400/20 bg-white dark:bg-[#1F183B] p-4 sm:p-6 shadow-sm space-y-4">
                  <h2 className="text-base sm:text-xl font-extrabold">2. 出題範囲・問題数</h2>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {[
                      { id: 'all', label: `全例文 (${items.length})` },
                      { id: 'chapter', label: '章を指定 (全24章)' },
                      { id: 'filtered', label: `リスト絞込 (${filteredItems.length})` },
                      { id: 'range', label: '番号範囲を指定' },
                      { id: 'unmemorized', label: '未習得のみ' },
                      { id: 'weak', label: 'あいまい・ミスあり' },
                      ...(lastWrongGrammarItems.length > 0
                        ? [{ id: 'last_wrong', label: `前回の誤答 (${lastWrongGrammarItems.length})` }]
                        : []),
                      { id: 'bookmarked', label: `ブックマーク (${bookmarks.size})` },
                      { id: 'bold_only', label: `**太字**付き (${boldCount})` },
                    ].map(opt => {
                      const isAlert = opt.id === 'last_wrong';
                      const active = quizScope === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setQuizScope(opt.id as QuizScopeMode)}
                          className={`p-2.5 rounded-xl border text-xs font-extrabold transition cursor-pointer ${
                            active
                              ? isAlert
                                ? 'bg-rose-600 border-rose-500 text-white'
                                : 'bg-[#2F2657] border-[#2F2657] text-white dark:bg-purple-500 dark:border-purple-500'
                              : isAlert
                              ? 'bg-rose-50/70 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800/60 text-rose-700 dark:text-rose-300 hover:border-rose-400'
                              : 'bg-white dark:bg-[#141026] border-purple-200 dark:border-purple-800 text-[#3D2B5A] dark:text-purple-200 hover:border-[#C9A45C]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>

                  {quizScope === 'chapter' && (
                    <div className="flex flex-wrap items-center gap-2 p-3 rounded-xl bg-purple-50 dark:bg-[#141026] border border-purple-200 dark:border-purple-800 text-xs font-bold">
                      <span>出題する章:</span>
                      <select
                        value={quizChapterId}
                        onChange={e => setQuizChapterId(e.target.value as GrammarTopicId)}
                        className="flex-1 min-w-[220px] px-3 py-1.5 rounded-lg border border-purple-300 dark:border-purple-700 bg-white dark:bg-[#1F183B] text-xs font-bold cursor-pointer"
                      >
                        {GRAMMAR_TOPICS.map(t => (
                          <option key={t.id} value={t.id}>
                            {t.label} (No.{t.rangeText} / {topicCounts.get(t.id) || 0}文)
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {quizScope === 'range' && (
                    <div className="flex flex-wrap items-center gap-3 p-3 rounded-xl bg-purple-50 dark:bg-[#141026] border border-purple-200 dark:border-purple-800 text-xs font-bold">
                      <span>No.</span>
                      <input
                        type="number"
                        min={1}
                        max={maxId}
                        value={quizRangeStart}
                        onChange={e => setQuizRangeStart(Math.max(1, Number(e.target.value) || 1))}
                        className="w-20 px-2.5 py-1.5 rounded-lg border border-purple-300 dark:border-purple-700 bg-white dark:bg-[#1F183B] text-center tabular-nums"
                      />
                      <span>〜 No.</span>
                      <input
                        type="number"
                        min={1}
                        max={maxId}
                        value={quizRangeEnd}
                        onChange={e => setQuizRangeEnd(Math.min(maxId, Number(e.target.value) || maxId))}
                        className="w-20 px-2.5 py-1.5 rounded-lg border border-purple-300 dark:border-purple-700 bg-white dark:bg-[#1F183B] text-center tabular-nums"
                      />
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-purple-100 dark:border-purple-400/15">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-extrabold">問題数:</span>
                      {[5, 10, 20, 30].map(cnt => (
                        <button
                          key={cnt}
                          type="button"
                          onClick={() => setQuizCount(cnt)}
                          className={`px-3 py-1.5 rounded-xl border text-xs font-extrabold font-mono cursor-pointer transition ${
                            quizCount === cnt
                              ? 'bg-purple-600 border-purple-600 text-white'
                              : 'bg-white dark:bg-[#141026] border-purple-200 dark:border-purple-800 text-[#3D2B5A] dark:text-purple-200'
                          }`}
                        >
                          {cnt}問
                        </button>
                      ))}
                    </div>

                    <div className="text-xs font-mono text-[#645785] dark:text-purple-300">
                      対象プール: {quizCandidatePool.length}文
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => startQuizWithItems(quizCandidatePool)}
                    disabled={quizCandidatePool.length === 0}
                    className="w-full py-3.5 rounded-2xl bg-purple-600 hover:bg-purple-500 text-white font-extrabold text-sm sm:text-base shadow-md flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-40"
                  >
                    <Sparkles className="w-4 h-4" />
                    <span>問題演習スタート</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </section>
              </div>
            )}

            {/* ACTIVE PLAYING VIEW */}
            {quizPhase === 'playing' && currentQuestion && (
              <div className="max-w-3xl mx-auto space-y-4">
                {/* Progress & Status Bar */}
                <div className="rounded-2xl border border-[#C9A45C]/55 bg-white dark:bg-[#1F183B] p-3.5 sm:p-4 space-y-2.5 shadow-xs">
                  <div className="flex items-center justify-between gap-2 text-xs font-bold">
                    <button
                      type="button"
                      onClick={() => {
                        stopSpeech();
                        setQuizPhase('setup');
                      }}
                      className="text-[#645785] dark:text-purple-300 hover:text-purple-700 cursor-pointer flex items-center gap-1"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>設定に戻る</span>
                    </button>

                    <div className="flex items-center gap-2 font-mono tabular-nums">
                      <span>
                        Q {qIndex + 1} / {questions.length}
                      </span>
                      <span>·</span>
                      <span className="text-emerald-700 dark:text-emerald-400">
                        正解 {records.filter(r => r.isCorrect).length}
                      </span>
                      {quizStreak >= 2 && (
                        <>
                          <span>·</span>
                          <span className="text-amber-600 dark:text-amber-300">
                            {quizStreak}連続
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="w-full h-2 rounded-full bg-purple-100 dark:bg-[#141026] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-purple-600 dark:bg-purple-400 transition-all duration-300"
                      style={{
                        width: `${Math.round(
                          ((qIndex + (currentAnswered ? 1 : 0)) / Math.max(1, questions.length)) *
                            100
                        )}%`,
                      }}
                    />
                  </div>
                </div>

                {/* Question Card */}
                <section className="rounded-2xl sm:rounded-3xl border border-purple-200/75 dark:border-purple-400/22 bg-white dark:bg-[#1F183B] p-4 sm:p-6 shadow-md space-y-5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-xs font-mono font-bold text-purple-700 dark:text-purple-300 flex items-center gap-2">
                      <span>No.{currentQuestion.item.id}</span>
                      <span>·</span>
                      <span>
                        {currentQuestion.type === 'scramble'
                          ? '語順整序・並び替え'
                          : currentQuestion.type === 'cloze_choice'
                          ? '空欄補充 (4択)'
                          : currentQuestion.type === 'cloze_typing'
                          ? '空欄補充 (記述)'
                          : currentQuestion.type === 'translation_mcq'
                          ? currentQuestion.mcqDirection === 'jp_to_en'
                            ? '日→英 4択判定'
                            : '英→日 4択判定'
                          : '和文英訳タイピング'}
                      </span>
                    </div>

                    {currentAnswered && (
                      <div className="flex items-center gap-1.5">
                        <ListeningSpeedToggle compact includeNormal={false} />
                        <button
                          type="button"
                          onClick={() => speakWord(currentQuestion.targetPlainEn)}
                          className="p-2 rounded-xl border border-purple-200 dark:border-purple-800 bg-purple-50 dark:bg-[#241A3B] text-purple-700 dark:text-purple-300 cursor-pointer"
                          title="英文を読み上げ"
                        >
                          <Volume2 className="w-4 h-4" />
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Prompt Area */}
                  {currentQuestion.type === 'translation_mcq' &&
                  currentQuestion.mcqDirection === 'en_to_jp' ? (
                    <div className="p-4 rounded-2xl bg-purple-50/70 dark:bg-[#141026] border border-purple-200/60 dark:border-purple-400/16 space-y-1">
                      <div className="text-[11px] font-bold text-[#645785] dark:text-purple-300">
                        次の英文の意味として最も適切なものを選んでください
                      </div>
                      <div className="text-base sm:text-xl font-extrabold leading-relaxed">
                        {currentQuestion.targetPlainEn}
                      </div>
                    </div>
                  ) : (
                    <div className="p-4 rounded-2xl bg-purple-50/70 dark:bg-[#141026] border border-purple-200/60 dark:border-purple-400/16 space-y-1.5">
                      <div className="text-[11px] font-bold text-[#645785] dark:text-purple-300">
                        日本語訳
                      </div>
                      <div className="text-sm sm:text-lg font-extrabold leading-relaxed">
                        {currentQuestion.promptJp}
                      </div>
                    </div>
                  )}

                  {/* MODE A: SCRAMBLE */}
                  {currentQuestion.type === 'scramble' && (
                    <div className="space-y-4">
                      {/* Answer Drop Zone */}
                      <div className="min-h-[76px] p-3.5 rounded-2xl border-2 border-dashed border-purple-300 dark:border-purple-700 bg-[#F4F2FA] dark:bg-[#130D21] flex flex-wrap items-center gap-2">
                        {selectedScrambleTiles.length === 0 ? (
                          <span className="text-xs text-purple-400">
                            下の単語タイルをタップして英文を組み立ててください（ドラッグで並べ替え可）
                          </span>
                        ) : (
                          selectedScrambleTiles.map((tile, idx) => (
                            <button
                              key={tile.uid}
                              type="button"
                              draggable={!currentAnswered}
                              onDragStart={() => setDraggedTileIdx(idx)}
                              onDragOver={e => e.preventDefault()}
                              onDrop={() => handleDropScrambleReorder(idx)}
                              onClick={() => handleRemoveScrambleTile(tile.uid)}
                              className="px-3 py-1.5 rounded-xl border border-purple-500 bg-purple-600 text-white text-sm font-bold flex items-center gap-1 shadow-xs hover:bg-purple-500 transition cursor-pointer"
                              title="タップで戻す・ドラッグで順番入替"
                            >
                              <GripVertical className="w-3 h-3 opacity-60" />
                              <span>{tile.text}</span>
                            </button>
                          ))
                        )}
                        {currentQuestion.endingPunctuation && (
                          <span className="text-lg font-black text-purple-700 dark:text-purple-300 px-1">
                            {currentQuestion.endingPunctuation}
                          </span>
                        )}
                      </div>

                      {/* Bank */}
                      <div className="flex flex-wrap gap-2">
                        {availableScrambleTiles.map(tile => (
                          <button
                            key={tile.uid}
                            type="button"
                            disabled={!!currentAnswered}
                            onClick={() => handlePickScrambleTile(tile)}
                            className="px-3.5 py-2 rounded-xl border border-[#C9A45C]/65 bg-white dark:bg-[#23193B] hover:border-purple-500 text-sm font-bold shadow-xs transition cursor-pointer disabled:opacity-40"
                          >
                            {tile.text}
                          </button>
                        ))}
                      </div>

                      {!currentAnswered && (
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                setSelectedScrambleTiles(prev => prev.slice(0, prev.length - 1))
                              }
                              disabled={selectedScrambleTiles.length === 0}
                              className="px-3 py-2 rounded-xl border border-purple-200 dark:border-purple-800 bg-white dark:bg-[#130D21] text-xs font-bold flex items-center gap-1 cursor-pointer disabled:opacity-40"
                            >
                              <Undo2 className="w-3.5 h-3.5" />
                              <span>1つ戻す</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setSelectedScrambleTiles([])}
                              disabled={selectedScrambleTiles.length === 0}
                              className="px-3 py-2 rounded-xl border border-purple-200 dark:border-purple-800 bg-white dark:bg-[#130D21] text-xs font-bold flex items-center gap-1 cursor-pointer disabled:opacity-40"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              <span>リセット</span>
                            </button>
                            <button
                              type="button"
                              onClick={handleScrambleHint}
                              className="px-3 py-2 rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200 text-xs font-bold flex items-center gap-1 cursor-pointer"
                            >
                              <Lightbulb className="w-3.5 h-3.5" />
                              <span>次の1語</span>
                            </button>
                          </div>

                          <button
                            type="button"
                            onClick={handleSubmitScramble}
                            disabled={selectedScrambleTiles.length === 0}
                            className="px-5 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-sm font-extrabold flex items-center gap-1.5 transition cursor-pointer disabled:opacity-40"
                          >
                            <Check className="w-4 h-4" />
                            <span>回答する</span>
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {/* MODE B: CLOZE CHOICE */}
                  {currentQuestion.type === 'cloze_choice' && (
                    <div className="space-y-4">
                      <div className="p-4 rounded-2xl border border-purple-200 dark:border-purple-800 bg-[#F4F2FA] dark:bg-[#130D21] text-base sm:text-xl font-bold leading-relaxed">
                        {currentQuestion.blankedSentence}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {currentQuestion.options?.map((opt, idx) => {
                          const isCorrectOpt = idx === currentQuestion.correctOptionIndex;
                          const isChosen = currentAnswered?.selectedIdx === idx;
                          let cls =
                            'border-purple-200 dark:border-purple-800 bg-white dark:bg-[#23193B] hover:border-purple-500';
                          if (currentAnswered) {
                            if (isCorrectOpt) {
                              cls =
                                'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-900 dark:text-emerald-100';
                            } else if (isChosen) {
                              cls =
                                'border-rose-500 bg-rose-50 dark:bg-rose-950/60 text-rose-900 dark:text-rose-100';
                            } else {
                              cls =
                                'border-purple-100 dark:border-purple-900/40 bg-white/50 dark:bg-[#141026]/50 opacity-55';
                            }
                          }

                          return (
                            <button
                              key={idx}
                              type="button"
                              disabled={!!currentAnswered}
                              onClick={() => finalizeAnswer(isCorrectOpt, opt, idx)}
                              className={`p-3.5 rounded-xl border-2 text-left text-sm sm:text-base font-bold flex items-center gap-3 transition cursor-pointer ${cls}`}
                            >
                              <span className="w-6 h-6 rounded-lg bg-purple-100 dark:bg-purple-900/60 text-purple-800 dark:text-purple-200 text-xs font-mono font-extrabold flex items-center justify-center shrink-0">
                                {String.fromCharCode(65 + idx)}
                              </span>
                              <span className="flex-1">{opt}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* MODE C: TRANSLATION MCQ */}
                  {currentQuestion.type === 'translation_mcq' && (
                    <div className="grid grid-cols-1 gap-2.5">
                      {currentQuestion.options?.map((opt, idx) => {
                        const isCorrectOpt = idx === currentQuestion.correctOptionIndex;
                        const isChosen = currentAnswered?.selectedIdx === idx;
                        let cls =
                          'border-purple-200 dark:border-purple-800 bg-white dark:bg-[#23193B] hover:border-purple-500';
                        if (currentAnswered) {
                          if (isCorrectOpt) {
                            cls =
                              'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-900 dark:text-emerald-100';
                          } else if (isChosen) {
                            cls =
                              'border-rose-500 bg-rose-50 dark:bg-rose-950/60 text-rose-900 dark:text-rose-100';
                          } else {
                            cls =
                              'border-purple-100 dark:border-purple-900/40 bg-white/50 dark:bg-[#141026]/50 opacity-55';
                          }
                        }

                        return (
                          <button
                            key={idx}
                            type="button"
                            disabled={!!currentAnswered}
                            onClick={() => finalizeAnswer(isCorrectOpt, opt, idx)}
                            className={`p-3.5 rounded-xl border-2 text-left text-sm font-bold flex items-start gap-3 transition cursor-pointer ${cls}`}
                          >
                            <span className="w-6 h-6 rounded-lg bg-purple-100 dark:bg-purple-900/60 text-purple-800 dark:text-purple-200 text-xs font-mono font-extrabold flex items-center justify-center shrink-0 mt-0.5">
                              {String.fromCharCode(65 + idx)}
                            </span>
                            <span className="flex-1 leading-relaxed">{opt}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {/* MODE D & E: CLOZE TYPING & COMPOSITION TYPING */}
                  {(currentQuestion.type === 'cloze_typing' ||
                    currentQuestion.type === 'composition_typing') && (
                    <form onSubmit={handleSubmitTyping} className="space-y-3.5">
                      {currentQuestion.type === 'cloze_typing' && (
                        <div className="p-4 rounded-2xl border border-purple-200 dark:border-purple-800 bg-[#F4F2FA] dark:bg-[#130D21] text-base sm:text-xl font-bold leading-relaxed">
                          {currentQuestion.blankedSentence}
                        </div>
                      )}

                      {showTypingHint && currentQuestion.hintText && (
                        <div className="px-3.5 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 text-xs font-mono font-bold text-amber-900 dark:text-amber-200">
                          ヒント: {currentQuestion.hintText}
                        </div>
                      )}

                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          ref={typingInputRef}
                          type="text"
                          disabled={!!currentAnswered}
                          value={typingInput}
                          onChange={e => setTypingInput(e.target.value)}
                          placeholder={
                            currentQuestion.type === 'cloze_typing'
                              ? '空欄に入る語句を入力...'
                              : '英語の文を入力...'
                          }
                          className="flex-1 px-4 py-3 rounded-xl border-2 border-purple-300 dark:border-purple-700 bg-white dark:bg-[#130D21] text-base font-medium focus:outline-none focus:border-purple-600 disabled:opacity-60"
                        />
                        {!currentAnswered && (
                          <button
                            type="submit"
                            disabled={!typingInput.trim()}
                            className="px-5 py-3 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-sm font-extrabold transition cursor-pointer disabled:opacity-40 shrink-0"
                          >
                            解答する
                          </button>
                        )}
                      </div>

                      {!currentAnswered && (
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setShowTypingHint(h => !h)}
                              className="px-3 py-1.5 rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200 text-xs font-bold flex items-center gap-1 cursor-pointer"
                            >
                              <Lightbulb className="w-3.5 h-3.5" />
                              <span>{showTypingHint ? 'ヒントを隠す' : '頭文字ヒント'}</span>
                            </button>
                            {currentQuestion.type === 'composition_typing' && (
                              <button
                                type="button"
                                onClick={handleRevealNextWordInComposition}
                                className="px-3 py-1.5 rounded-xl border border-purple-200 dark:border-purple-800 bg-white dark:bg-[#130D21] text-xs font-bold cursor-pointer"
                              >
                                次の1語を入れる
                              </button>
                            )}
                          </div>

                          <button
                            type="button"
                            onClick={() => finalizeAnswer(false, '（スキップ）')}
                            className="px-3 py-1.5 rounded-xl border border-purple-200 dark:border-purple-800 text-xs font-bold text-[#645785] dark:text-purple-300 flex items-center gap-1 cursor-pointer"
                          >
                            <HelpCircle className="w-3.5 h-3.5" />
                            <span>答えを見る</span>
                          </button>
                        </div>
                      )}
                    </form>
                  )}

                  {/* FEEDBACK & EXPLANATION PANEL */}
                  {currentAnswered && (
                    <div
                      className={`p-4 rounded-2xl border-2 space-y-3 ${
                        currentAnswered.isCorrect
                          ? 'bg-emerald-50/80 dark:bg-emerald-950/40 border-emerald-400'
                          : 'bg-rose-50/80 dark:bg-rose-950/40 border-rose-400'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 font-extrabold text-sm sm:text-base">
                          {currentAnswered.isCorrect ? (
                            <>
                              <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                              <span className="text-emerald-800 dark:text-emerald-200">正解！</span>
                              {currentAnswered.autoMastered && (
                                <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-emerald-600 text-white text-[11px] font-extrabold">
                                  3回正解で自動習得済み！
                                </span>
                              )}
                            </>
                          ) : (
                            <>
                              <AlertTriangle className="w-5 h-5 text-rose-600 dark:text-rose-400" />
                              <span className="text-rose-800 dark:text-rose-200">
                                もう一度確認しよう
                              </span>
                            </>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleToggleBookmark(currentQuestion.item.id)}
                            className={`p-1.5 rounded-lg border cursor-pointer ${
                              bookmarks.has(currentQuestion.item.id)
                                ? 'bg-amber-100 border-amber-400 text-amber-600'
                                : 'bg-white dark:bg-[#1F183B] border-purple-200 dark:border-purple-800 text-purple-400'
                            }`}
                            title="ブックマーク"
                          >
                            <Star
                              className={`w-3.5 h-3.5 ${
                                bookmarks.has(currentQuestion.item.id) ? 'fill-current' : ''
                              }`}
                            />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSelectStatus(currentQuestion.item.id, 'mastered')}
                            className={`px-2.5 py-1 rounded-lg border text-xs font-bold cursor-pointer ${
                              mastered.has(currentQuestion.item.id)
                                ? 'bg-emerald-600 border-emerald-600 text-white'
                                : 'bg-white dark:bg-[#1F183B] border-purple-200 dark:border-purple-800'
                            }`}
                          >
                            {mastered.has(currentQuestion.item.id) ? '習得済み' : '習得済みにする'}
                          </button>
                        </div>
                      </div>

                      {!currentAnswered.isCorrect && (
                        <div className="text-xs text-rose-800 dark:text-rose-200">
                          あなたの解答: <span className="font-bold">{currentAnswered.userDisplay}</span>
                        </div>
                      )}

                      {/* Full Reference Sentences with **Bold** Markers */}
                      <div className="p-3 rounded-xl bg-white/90 dark:bg-[#141026]/90 border border-purple-200/70 dark:border-purple-400/18 space-y-1.5">
                        {splitByBackslash(currentQuestion.item.exampleEn).map((enLine, i) => (
                          <div key={i} className="text-sm sm:text-base font-semibold">
                            <GrammarRichText text={enLine} />
                          </div>
                        ))}
                        <div className="pt-1 border-t border-purple-100 dark:border-purple-400/15 space-y-0.5">
                          {splitByBackslash(currentQuestion.item.meaningJp).map((jpLine, i) => (
                            <div key={i} className="text-xs sm:text-sm text-[#4B386B] dark:text-purple-200">
                              <GrammarRichText text={jpLine} />
                            </div>
                          ))}
                        </div>
                        {(currentQuestion.item.syntax || currentQuestion.item.note) && (
                          <div className="pt-1 border-t border-dashed border-purple-200 dark:border-purple-800 text-xs space-y-0.5">
                            {currentQuestion.item.syntax && (
                              <div className="text-[#7C5D24] dark:text-[#E4C988]">
                                <strong>構文:</strong> {currentQuestion.item.syntax}
                              </div>
                            )}
                            {currentQuestion.item.note && (
                              <div className="text-[#594E78] dark:text-purple-300">
                                <strong>備考:</strong> {currentQuestion.item.note}
                              </div>
                            )}
                          </div>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={handleNextQuestion}
                        className="w-full py-3 rounded-xl bg-[#2F2657] hover:bg-[#3A2860] dark:bg-purple-500 dark:hover:bg-purple-400 text-white font-extrabold text-sm flex items-center justify-center gap-2 transition cursor-pointer"
                      >
                        <span>
                          {qIndex + 1 < questions.length ? '次の問題へ' : '結果を見る'}
                        </span>
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </section>
              </div>
            )}

            {/* SUMMARY VIEW */}
            {quizPhase === 'summary' && (
              <div className="max-w-3xl mx-auto space-y-4">
                <section className="rounded-3xl border border-purple-300/70 dark:border-purple-400/25 bg-white dark:bg-[#1F183B] p-6 sm:p-8 text-center space-y-4 shadow-md">
                  <div className="w-14 h-14 mx-auto rounded-2xl bg-purple-600 text-white flex items-center justify-center">
                    <Trophy className="w-7 h-7" />
                  </div>
                  <div>
                    <div className="text-xs font-mono font-bold uppercase tracking-widest text-purple-700 dark:text-purple-300">
                      GRAMMAR TRAINING COMPLETE
                    </div>
                    <h2 className="text-2xl sm:text-3xl font-black mt-1 font-mono tabular-nums">
                      {records.filter(r => r.isCorrect).length} / {questions.length} 問正解 (
                      {Math.round(
                        (records.filter(r => r.isCorrect).length / Math.max(1, questions.length)) * 100
                      )}
                      %)
                    </h2>
                  </div>

                  <div className="flex flex-wrap items-center justify-center gap-4 text-xs sm:text-sm font-mono tabular-nums text-[#594E78] dark:text-purple-200">
                    <span>最大連続正解: {maxQuizStreak}</span>
                    <span>·</span>
                    <span className="text-purple-700 dark:text-purple-300 font-extrabold">
                      +{earnedXpDisplay} XP 獲得
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
                    {wrongRecords.length > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          startQuizWithItems(
                            wrongRecords.map(r => r.question.item),
                            wrongRecords.length
                          )
                        }
                        className="px-5 py-3 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs sm:text-sm font-extrabold flex items-center gap-2 transition cursor-pointer"
                      >
                        <Shuffle className="w-4 h-4" />
                        <span>間違えた {wrongRecords.length} 問を復習する</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => startQuizWithItems(quizCandidatePool)}
                      className="px-5 py-3 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs sm:text-sm font-extrabold flex items-center gap-2 transition cursor-pointer"
                    >
                      <RotateCcw className="w-4 h-4" />
                      <span>同じ設定でもう一度</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setQuizPhase('setup')}
                      className="px-5 py-3 rounded-xl border border-purple-300 dark:border-purple-700 bg-white dark:bg-[#130D21] text-xs sm:text-sm font-extrabold cursor-pointer"
                    >
                      問題設定に戻る
                    </button>
                  </div>

                  {wrongRecords.length > 0 && (
                    <div className="pt-3 border-t border-purple-100 dark:border-purple-400/15 space-y-2">
                      <div className="text-[11px] font-bold text-rose-700 dark:text-rose-300">
                        形式を変えて誤答 {wrongRecords.length} 問を即復習
                      </div>
                      <div className="flex flex-wrap items-center justify-center gap-2">
                        {(
                          [
                            { mode: 'mixed', label: '総合ミックス' },
                            { mode: 'cloze_typing', label: '空欄記述' },
                            { mode: 'scramble', label: '語順並び替え' },
                            { mode: 'composition_typing', label: '和文英訳' },
                          ] as Array<{ mode: GrammarQuizMode; label: string }>
                        ).map(opt => (
                          <button
                            key={opt.mode}
                            type="button"
                            onClick={() =>
                              startQuizWithItems(
                                wrongRecords.map(r => r.question.item),
                                wrongRecords.length,
                                opt.mode
                              )
                            }
                            className="px-3 py-1.5 rounded-xl border border-rose-200 dark:border-rose-800/70 bg-rose-50/70 dark:bg-rose-950/30 hover:border-rose-500 text-rose-800 dark:text-rose-200 text-xs font-bold transition cursor-pointer whitespace-nowrap"
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </section>

                {/* Detailed Breakdown */}
                <section className="rounded-2xl border border-[#C9A45C]/50 bg-white dark:bg-[#1F183B] p-4 sm:p-5 space-y-3">
                  <h3 className="text-sm font-extrabold">解答の振り返り</h3>
                  <div className="space-y-2.5">
                    {records.map((rec, i) => (
                      <div
                        key={i}
                        className={`p-3.5 rounded-xl border space-y-1.5 ${
                          rec.isCorrect
                            ? 'border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/40 dark:bg-emerald-950/20'
                            : 'border-rose-200 dark:border-rose-800/60 bg-rose-50/40 dark:bg-rose-950/20'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <div className="flex items-center gap-1.5 font-extrabold">
                            {rec.isCorrect ? (
                              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                            ) : (
                              <AlertTriangle className="w-4 h-4 text-rose-600" />
                            )}
                            <span className="font-mono">No.{rec.question.item.id}</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => speakWord(rec.question.targetPlainEn)}
                            className="p-1 rounded hover:bg-purple-100 dark:hover:bg-purple-900/50 text-purple-600 dark:text-purple-300 cursor-pointer"
                          >
                            <Volume2 className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <div className="text-sm font-semibold">
                          <GrammarRichText text={rec.question.targetRawEn} />
                        </div>
                        <div className="text-xs text-[#594E78] dark:text-purple-200">
                          <GrammarRichText text={rec.question.promptJp} />
                        </div>
                        {!rec.isCorrect && (
                          <div className="text-xs text-rose-700 dark:text-rose-300">
                            あなたの解答: {rec.userAnswerDisplay}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </section>
              </div>
            )}
          </>
        )}
      </main>

      {/* Fullscreen Grammar Detail Modal */}
      <GrammarDetailFullscreenModal
        item={detailItem}
        itemsList={filteredItems.length > 0 ? filteredItems : items}
        allWords={allWords}
        status={
          detailItem
            ? mastered.has(detailItem.id)
              ? 'mastered'
              : vague.has(detailItem.id)
              ? 'vague'
              : 'unmemorized'
            : 'unmemorized'
        }
        missCount={detailItem ? missCounts[detailItem.id] || 0 : 0}
        correctCount={detailItem ? correctCounts[detailItem.id] || 0 : 0}
        isBookmarked={detailItem ? bookmarks.has(detailItem.id) : false}
        customNote={detailItem ? userNotes[detailItem.id] : undefined}
        onClose={() => setDetailItemId(null)}
        onSelectItemId={id => setDetailItemId(id)}
        onSelectStatus={handleSelectStatus}
        onResetUnmemorized={handleResetGrammarItem}
        onToggleBookmark={handleToggleBookmark}
        onSaveNote={handleSaveDetailNote}
      />

      {/* Separate Tab PDF List & Mini-Quiz Modal */}
      {isPdfModalOpen && (
        <React.Suspense fallback={null}>
          <WordbookPrintModal
            isOpen={isPdfModalOpen}
            onClose={() => setIsPdfModalOpen(false)}
            allWords={allWords}
            filteredWords={allWords}
            customLists={customLists}
            initialDataset="grammar"
            allGrammarItems={items}
            filteredGrammarItems={filteredItems}
            initialGrammarScopeLabel={activeScopeLabel}
          />
        </React.Suspense>
      )}

      {/* Dockable Continuous Audio & Shadowing Player */}
      <ContinuousAudioPlayer
        items={audioPlayableItems}
        isActive={isAudioPlayerActive && activeTab === 'list'}
        onStop={handleStopAutoPlay}
        showExampleToggle={false}
        cardElementPrefix="grammar-card-"
        onActiveItemChange={setActiveAudioItemId}
      />
    </div>
  );
};
