import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import {
  ArrowLeft,
  GraduationCap,
  Clock,
  Flag,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  XCircle,
  Volume2,
  Sun,
  Moon,
  RotateCcw,
  SlidersHorizontal,
  Play,
  Send,
  AlertTriangle,
  Grid,
  Check,
  ArrowRight,
  Star,
  Menu,
} from 'lucide-react';
import confetti from 'canvas-confetti';
import {
  WordItem,
  ThemeMode,
  StudyDataset,
  getLeapPart,
  getIdiomPart,
  getSyntaxPart,
  getPartsForDataset,
  WordStatus,
  CustomWordList,
} from '../types';
import {
  parseWordEntries,
  stripWordMarkup,
  RichBoldText,
  buildBlankedExample,
} from '../utils/wordFormat';
import {
  buildTrickyWordMeaningSelection,
  buildTrickyWordEnglishSelection,
  formatWordMeaningOption,
} from '../utils/trickyDistractors';
import { getWordPhonetic } from '../utils/phonetics';
import { speakWord, playQuizSound } from '../utils/audio';
import { SpeechRateControl } from './SpeechRateControl';
import { recordQuizResult } from '../utils/history';
import { autoSyncLeaderboardToSheet } from '../utils/rankingService';
import {
  getMasteredWords,
  getVagueWords,
  getWordMissCounts,
  getWordCorrectCounts,
  incrementWordMissCount,
  incrementWordCorrectWithAutoMaster,
  isRepeatedlyMissed,
  setWordStatus,
  getWeakWords,
  getCustomWordLists,
} from '../utils/wordbook';
import { WordStatusButtons } from './WordStatusButtons';
import { WordEntriesCard } from './WordEntriesCard';
import {
  getLastWrongWordsInfo,
  saveLastWrongWords,
  clearLastWrongWords,
  getLastWrongIdiomsInfo,
  saveLastWrongIdioms,
  clearLastWrongIdioms,
  getLastWrongSyntaxInfo,
  saveLastWrongSyntax,
  clearLastWrongSyntax,
  WrongWordsQueueInfo,
} from '../utils/wrongQueue';

type ExamFormatType = 'mixed' | 'en_to_jp' | 'jp_to_en' | 'example_fill';
type SingleQuestionFormat = 'en_to_jp' | 'jp_to_en' | 'example_fill';
type ExamScopePreset = string;

interface ExamQuestion {
  index: number;
  format: SingleQuestionFormat;
  target: WordItem;
  options: WordItem[];
  optionLabelOverrides?: Record<number, string>;
  primaryMeaning: string;
  blankedSentence?: string;
  jpHint?: string;
}

export interface ExamScopeInitial {
  start: number;
  end: number;
  customListId?: string;
  onlyWeak?: boolean;
  dataset?: StudyDataset;
}

interface ExamModeScreenProps {
  words: WordItem[];
  idioms?: WordItem[];
  syntaxItems?: WordItem[];
  initialDataset?: StudyDataset;
  theme: ThemeMode;
  soundVolume: number;
  onToggleTheme: () => void;
  onBackToHome: () => void;
  onExamComplete: () => void;
  onMasteryChanged: () => void;
  onUpdateExamActive?: (active: boolean) => void;
  initialScope?: ExamScopeInitial | null;
  onOpenMenu?: () => void;
}

function shuffleArr<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function getPrimaryMeaning(item: WordItem): string {
  const entries = parseWordEntries(item);
  if (entries.length === 0) return stripWordMarkup(item.meaning);
  const first = entries[0];
  return stripWordMarkup(`${first.posTag ? `${first.posTag} ` : ''}${first.meaningText}`);
}

function formatClock(sec: number): string {
  const clamped = Math.max(0, Math.floor(sec));
  const m = Math.floor(clamped / 60);
  const s = clamped % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function buildExamQuestions(
  pool: WordItem[],
  allWords: WordItem[],
  count: number,
  formatType: ExamFormatType
): ExamQuestion[] {
  const selected = shuffleArr(pool).slice(0, Math.min(pool.length, count));
  const distractorPool = allWords.length >= 12 ? allWords : pool;

  return selected.map((target, idx) => {
    const entries = parseWordEntries(target);
    const entryWithEx =
      entries.find(
        e =>
          e.exampleEn &&
          e.exampleEn.trim().length > 4 &&
          buildBlankedExample(e.exampleEn, target.word) !== stripWordMarkup(e.exampleEn)
      ) || entries.find(e => e.exampleEn && e.exampleEn.trim().length > 4);
    const canExampleFill = Boolean(entryWithEx);

    let qFormat: SingleQuestionFormat;
    if (formatType === 'mixed') {
      const cycle = idx % 3;
      if (cycle === 2 && canExampleFill) qFormat = 'example_fill';
      else if (cycle === 1) qFormat = 'jp_to_en';
      else qFormat = 'en_to_jp';
    } else if (formatType === 'example_fill') {
      qFormat = canExampleFill ? 'example_fill' : 'en_to_jp';
    } else {
      qFormat = formatType;
    }

    if (qFormat === 'en_to_jp') {
      const { distractors, optionLabelOverrides } = buildTrickyWordMeaningSelection(
        target,
        distractorPool,
        3,
        'hard',
        false
      );
      return {
        index: idx,
        format: qFormat,
        target,
        options: shuffleArr([target, ...distractors]),
        optionLabelOverrides,
        primaryMeaning: getPrimaryMeaning(target),
        blankedSentence: entryWithEx?.exampleEn
          ? buildBlankedExample(entryWithEx.exampleEn, target.word)
          : undefined,
        jpHint: entryWithEx?.exampleJp ? stripWordMarkup(entryWithEx.exampleJp) : undefined,
      };
    }

    const { distractors, optionLabelOverrides } = buildTrickyWordEnglishSelection(
      target,
      distractorPool,
      qFormat,
      3,
      'hard',
      false
    );

    return {
      index: idx,
      format: qFormat,
      target,
      options: shuffleArr([target, ...distractors]),
      optionLabelOverrides,
      primaryMeaning: getPrimaryMeaning(target),
      blankedSentence: entryWithEx?.exampleEn
        ? buildBlankedExample(entryWithEx.exampleEn, target.word)
        : undefined,
      jpHint: entryWithEx?.exampleJp ? stripWordMarkup(entryWithEx.exampleJp) : undefined,
    };
  });
}

export const ExamModeScreen: React.FC<ExamModeScreenProps> = ({
  words,
  idioms = [],
  syntaxItems = [],
  initialDataset = 'words',
  theme,
  soundVolume,
  onToggleTheme,
  onBackToHome,
  onExamComplete,
  onMasteryChanged,
  onUpdateExamActive,
  initialScope,
  onOpenMenu,
}) => {
  const [dataset, setDataset] = useState<StudyDataset>(() => {
    const requested = initialScope?.dataset ?? initialDataset;
    if (requested === 'syntax' && syntaxItems.length > 0) return 'syntax';
    if (requested === 'idioms' && idioms.length > 0) return 'idioms';
    return 'words';
  });
  const isIdiom = dataset === 'idioms';
  const isSyntax = dataset === 'syntax';
  const itemUnit = isSyntax ? '構文' : isIdiom ? '熟語' : '語';
  const itemLabel = isSyntax ? '英語構文' : isIdiom ? '英熟語' : '英単語';

  const activeDeck = useMemo(
    () => (isSyntax && syntaxItems.length > 0 ? syntaxItems : isIdiom && idioms.length > 0 ? idioms : words),
    [isSyntax, syntaxItems, isIdiom, idioms, words]
  );
  const activeParts = useMemo(
    () => getPartsForDataset(dataset, activeDeck.length),
    [dataset, activeDeck.length]
  );

  const [customLists, setCustomLists] = useState<CustomWordList[]>(() =>
    getCustomWordLists(dataset)
  );

  const [stage, setStage] = useState<'setup' | 'testing' | 'result'>('setup');
  const [scopePreset, setScopePreset] = useState<ExamScopePreset>(() => {
    if (initialScope?.customListId) return 'custom_list';
    if (initialScope?.onlyWeak) return 'weak';
    if (initialScope) return 'custom';
    const requested = initialScope?.dataset ?? initialDataset;
    if (requested === 'syntax' && syntaxItems.length > 0) return 'syn1';
    if (requested === 'idioms' && idioms.length > 0) return 'sec1';
    return 'part1';
  });
  const [selectedListId, setSelectedListId] = useState<string>(
    initialScope?.customListId || customLists[0]?.id || ''
  );
  const [rangeStartInput, setRangeStartInput] = useState<string>(
    String(initialScope?.start ?? 1)
  );
  const [rangeEndInput, setRangeEndInput] = useState<string>(() => {
    if (initialScope?.end) return String(initialScope.end);
    const requested = initialScope?.dataset ?? initialDataset;
    if (requested === 'syntax' && syntaxItems.length > 0) {
      return String(Math.min(50, syntaxItems.length || 50));
    }
    if (requested === 'idioms' && idioms.length > 0) {
      return String(Math.min(100, idioms.length || 100));
    }
    return String(Math.min(400, words.length));
  });
  const [onlyUnmemorized, setOnlyUnmemorized] = useState<boolean>(false);
  const [questionCount, setQuestionCount] = useState<number>(30);
  const [timeLimitMinutes, setTimeLimitMinutes] = useState<number>(10); // 0 = unlimited
  const [formatType, setFormatType] = useState<ExamFormatType>('mixed');

  // Active Exam state
  const [questions, setQuestions] = useState<ExamQuestion[]>([]);
  const [currentIdx, setCurrentIdx] = useState<number>(0);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [flagged, setFlagged] = useState<Set<number>>(() => new Set());
  const [remainingSeconds, setRemainingSeconds] = useState<number>(600);
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0);
  const [showGridPalette, setShowGridPalette] = useState<boolean>(false);
  const [confirmSubmitOpen, setConfirmSubmitOpen] = useState<boolean>(false);
  const [reviewFilter, setReviewFilter] = useState<'wrong_only' | 'all'>('wrong_only');
  const [autoMasteredCount, setAutoMasteredCount] = useState<number>(0);

  const [lastWrongInfo, setLastWrongInfo] = useState<WrongWordsQueueInfo | null>(() =>
    dataset === 'syntax'
      ? getLastWrongSyntaxInfo()
      : dataset === 'idioms'
      ? getLastWrongIdiomsInfo()
      : getLastWrongWordsInfo()
  );

  // Word / idiom / syntax mastery tracking
  const [mastered, setMastered] = useState<Set<number>>(() => getMasteredWords(dataset));
  const [vague, setVague] = useState<Set<number>>(() => getVagueWords(dataset));
  const [missCounts, setMissCounts] = useState<Record<number, number>>(() =>
    getWordMissCounts(dataset)
  );
  const [correctCounts, setCorrectCounts] = useState<Record<number, number>>(() =>
    getWordCorrectCounts(dataset)
  );

  const examStartRef = useRef<number>(Date.now());
  const submittedRef = useRef<boolean>(false);

  useEffect(() => {
    onUpdateExamActive?.(stage === 'testing');
    return () => {
      onUpdateExamActive?.(false);
    };
  }, [stage, onUpdateExamActive]);

  const refreshWordStates = useCallback(
    (targetDataset: StudyDataset = dataset) => {
      setMastered(new Set(getMasteredWords(targetDataset)));
      setVague(new Set(getVagueWords(targetDataset)));
      setMissCounts({ ...getWordMissCounts(targetDataset) });
      setCorrectCounts({ ...getWordCorrectCounts(targetDataset) });
      setCustomLists(getCustomWordLists(targetDataset));
      onMasteryChanged();
    },
    [dataset, onMasteryChanged]
  );

  const handleSwitchDataset = (nextDataset: StudyDataset) => {
    if (nextDataset === dataset) return;
    if (nextDataset === 'idioms' && idioms.length === 0) return;
    if (nextDataset === 'syntax' && syntaxItems.length === 0) return;
    setDataset(nextDataset);
    const nextDeck = nextDataset === 'syntax' ? syntaxItems : nextDataset === 'idioms' ? idioms : words;
    const nextParts = getPartsForDataset(nextDataset, nextDeck.length);
    const firstPart = nextParts[0];
    setScopePreset(firstPart ? firstPart.id : 'all');
    setRangeStartInput('1');
    setRangeEndInput(String(firstPart ? Math.min(firstPart.end, nextDeck.length) : nextDeck.length));
    const nextLists = getCustomWordLists(nextDataset);
    setCustomLists(nextLists);
    setSelectedListId(nextLists[0]?.id || '');
    setLastWrongInfo(
      nextDataset === 'syntax'
        ? getLastWrongSyntaxInfo()
        : nextDataset === 'idioms'
        ? getLastWrongIdiomsInfo()
        : getLastWrongWordsInfo()
    );
    setMastered(new Set(getMasteredWords(nextDataset)));
    setVague(new Set(getVagueWords(nextDataset)));
    setMissCounts({ ...getWordMissCounts(nextDataset) });
    setCorrectCounts({ ...getWordCorrectCounts(nextDataset) });
  };

  const getWordStatusLocal = (id: number): WordStatus => {
    if (mastered.has(id)) return 'mastered';
    if (vague.has(id)) return 'vague';
    return 'unmemorized';
  };

  const parsedCustomRange = useMemo(() => {
    const maxId = Math.max(activeDeck.length, 1);
    const s = Math.max(1, Math.min(Number(rangeStartInput) || 1, maxId));
    const e = Math.max(s, Math.min(Number(rangeEndInput) || maxId, maxId));
    return { start: s, end: e };
  }, [rangeStartInput, rangeEndInput, activeDeck.length]);

  const lastWrongWords = useMemo(() => {
    if (!lastWrongInfo || lastWrongInfo.wordIds.length === 0) return [];
    const wordMap = new Map(activeDeck.map(w => [w.id, w]));
    return lastWrongInfo.wordIds
      .map(id => wordMap.get(id))
      .filter((w): w is WordItem => Boolean(w));
  }, [lastWrongInfo, activeDeck]);

  const scopePool = useMemo(() => {
    let base: WordItem[];
    if (scopePreset === 'all') {
      base = activeDeck;
    } else if (scopePreset === 'weak') {
      base = getWeakWords(activeDeck, undefined, dataset);
    } else if (scopePreset === 'last_wrong') {
      base = lastWrongWords;
    } else if (scopePreset === 'custom_list') {
      const list = customLists.find(l => l.id === selectedListId);
      if (!list) base = [];
      else {
        const set = new Set(list.wordIds);
        base = activeDeck.filter(w => set.has(w.id));
      }
    } else if (scopePreset === 'custom') {
      base = activeDeck.filter(
        w => w.id >= parsedCustomRange.start && w.id <= parsedCustomRange.end
      );
    } else {
      const part = activeParts.find(p => p.id === scopePreset);
      base = part
        ? activeDeck.filter(w => w.id >= part.start && w.id <= part.end)
        : activeDeck;
    }

    if (onlyUnmemorized && scopePreset !== 'weak' && scopePreset !== 'last_wrong') {
      return base.filter(w => !mastered.has(w.id));
    }
    return base;
  }, [
    activeDeck,
    activeParts,
    dataset,
    scopePreset,
    lastWrongWords,
    customLists,
    selectedListId,
    parsedCustomRange,
    onlyUnmemorized,
    mastered,
  ]);

  const submitExam = useCallback(() => {
    if (submittedRef.current || questions.length === 0) return;
    submittedRef.current = true;
    setConfirmSubmitOpen(false);

    const elapsed = Math.max(1, Math.round((Date.now() - examStartRef.current) / 1000));
    setElapsedSeconds(elapsed);

    let rightCnt = 0;
    let newlyMasteredCnt = 0;
    const wrongWordIds: number[] = [];
    for (const q of questions) {
      const chosenId = answers[q.index];
      if (chosenId === q.target.id) {
        rightCnt++;
        const { autoMastered } = incrementWordCorrectWithAutoMaster(q.target.id, dataset);
        if (autoMastered) newlyMasteredCnt++;
      } else {
        incrementWordMissCount(q.target.id, dataset);
        wrongWordIds.push(q.target.id);
      }
    }
    setAutoMasteredCount(newlyMasteredCnt);

    if (wrongWordIds.length > 0) {
      const saved = isSyntax
        ? saveLastWrongSyntax(wrongWordIds, '本番模試（英語構文）')
        : isIdiom
        ? saveLastWrongIdioms(wrongWordIds, '本番模試（英熟語）')
        : saveLastWrongWords(wrongWordIds, '本番模試');
      setLastWrongInfo(saved);
    } else if (scopePreset === 'last_wrong') {
      if (isSyntax) clearLastWrongSyntax();
      else if (isIdiom) clearLastWrongIdioms();
      else clearLastWrongWords();
      setLastWrongInfo(null);
    }

    const scorePoints = Math.round((rightCnt / questions.length) * 1000) + rightCnt * 15;
    recordQuizResult({
      score: scorePoints,
      wordsPracticed: questions.length,
      durationSeconds: elapsed,
    });
    refreshWordStates(dataset);
    onExamComplete();
    if (!isIdiom && !isSyntax) {
      autoSyncLeaderboardToSheet();
    }

    const pct = Math.round((rightCnt / questions.length) * 100);
    setReviewFilter(rightCnt < questions.length ? 'wrong_only' : 'all');
    setStage('result');

    playQuizSound(pct >= 70 ? 'fanfare' : 'correct', soundVolume);
    if (pct >= 75) {
      try {
        confetti({ particleCount: 70, spread: 70, origin: { y: 0.6 } });
      } catch {}
    }
  }, [questions, answers, dataset, isIdiom, isSyntax, scopePreset, refreshWordStates, onExamComplete, soundVolume]);

  // Countdown tick during testing
  useEffect(() => {
    if (stage !== 'testing') return;
    const id = window.setInterval(() => {
      const elapsed = Math.floor((Date.now() - examStartRef.current) / 1000);
      setElapsedSeconds(elapsed);
      if (timeLimitMinutes > 0) {
        const left = timeLimitMinutes * 60 - elapsed;
        setRemainingSeconds(Math.max(0, left));
        if (left <= 0) {
          submitExam();
        }
      }
    }, 500);
    return () => window.clearInterval(id);
  }, [stage, timeLimitMinutes, submitExam]);

  const startExamWithPool = (customPool?: WordItem[], formatOverride?: ExamFormatType) => {
    const pool = customPool && customPool.length > 0 ? customPool : scopePool;
    if (pool.length === 0) return;

    const effectiveFormat = formatOverride ?? formatType;
    if (effectiveFormat !== formatType) {
      setFormatType(effectiveFormat);
    }

    const built = buildExamQuestions(pool, activeDeck, questionCount, effectiveFormat);
    if (built.length === 0) return;

    submittedRef.current = false;
    setQuestions(built);
    setCurrentIdx(0);
    setAnswers({});
    setFlagged(new Set());
    setElapsedSeconds(0);
    setRemainingSeconds(timeLimitMinutes > 0 ? timeLimitMinutes * 60 : 0);
    setShowGridPalette(false);
    setConfirmSubmitOpen(false);
    setAutoMasteredCount(0);
    examStartRef.current = Date.now();
    setStage('testing');
  };

  const applyPreset = (id: ExamScopePreset) => {
    setScopePreset(id);
    const part = activeParts.find(p => p.id === id);
    if (part) {
      setRangeStartInput(String(part.start));
      setRangeEndInput(String(Math.min(part.end, activeDeck.length)));
    } else if (id === 'all') {
      setRangeStartInput('1');
      setRangeEndInput(String(activeDeck.length));
    }
  };

  const currentQuestion = questions[currentIdx];
  const answeredCount = Object.keys(answers).length;

  const toggleFlag = useCallback((idx: number) => {
    setFlagged(prev => {
      const next = new Set(prev);
      if (next.has(idx)) next.delete(idx);
      else next.add(idx);
      return next;
    });
  }, []);

  // Keyboard navigation during testing
  useEffect(() => {
    if (stage !== 'testing' || !currentQuestion || confirmSubmitOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        setCurrentIdx(i => Math.min(questions.length - 1, i + 1));
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setCurrentIdx(i => Math.max(0, i - 1));
      } else if (e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        toggleFlag(currentQuestion.index);
      } else if (['1', '2', '3', '4'].includes(e.key)) {
        const opt = currentQuestion.options[Number(e.key) - 1];
        if (opt) {
          setAnswers(prev => ({ ...prev, [currentQuestion.index]: opt.id }));
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [stage, currentQuestion, confirmSubmitOpen, questions.length, toggleFlag]);

  // Score calculation for Result stage
  const examReport = useMemo(() => {
    if (questions.length === 0) return null;
    let rightCount = 0;
    const wrongOrSkipped: ExamQuestion[] = [];
    const partStats = new Map<string, { label: string; total: number; correct: number }>();

    for (const q of questions) {
      const isRight = answers[q.index] === q.target.id;
      if (isRight) rightCount++;
      else wrongOrSkipped.push(q);

      const part = isSyntax
        ? getSyntaxPart(q.target.id)
        : isIdiom
        ? getIdiomPart(q.target.id)
        : getLeapPart(q.target.id);
      const key = part ? part.id : 'other';
      const label = part ? part.shortName : 'その他';
      const cur = partStats.get(key) || { label, total: 0, correct: 0 };
      cur.total++;
      if (isRight) cur.correct++;
      partStats.set(key, cur);
    }

    const score100 = Math.round((rightCount / questions.length) * 100);
    const grade =
      score100 >= 90 ? 'S' : score100 >= 80 ? 'A' : score100 >= 70 ? 'B' : score100 >= 60 ? 'C' : 'D';

    return {
      rightCount,
      total: questions.length,
      score100,
      grade,
      wrongOrSkipped,
      partBreakdown: Array.from(partStats.values()),
    };
  }, [questions, answers, isIdiom, isSyntax]);

  return (
    <div className="min-h-screen warm-canvas-bg rpg-grid-backdrop text-[#1E1638] dark:text-[#F5F3FF] flex flex-col transition-colors duration-200 relative z-10">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-purple-200/55 dark:border-purple-400/15 bg-white/85 dark:bg-[#191330]/88 backdrop-blur-xl">
        <div className="max-w-5xl mx-auto px-3 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-2">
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
                if (stage === 'testing') {
                  setConfirmSubmitOpen(true);
                } else {
                  onBackToHome();
                }
              }}
              className="p-2 rounded-xl border border-purple-200/65 dark:border-purple-400/18 bg-white dark:bg-[#261F47] hover:bg-purple-50 text-[#3D2B5A] dark:text-purple-100 transition cursor-pointer shrink-0"
              title={stage === 'testing' ? '採点・提出確認' : 'ホームに戻る'}
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-2 min-w-0">
              <div className="p-2 rounded-xl bg-purple-600 text-white shrink-0">
                <GraduationCap className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h1 className="text-sm sm:text-base font-extrabold tracking-tight text-[#1E1638] dark:text-white truncate">
                  本番形式 模擬テスト
                </h1>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {stage === 'testing' && (
              <div
                className={`px-3 py-1.5 rounded-xl border font-mono text-xs sm:text-sm font-extrabold flex items-center gap-1.5 tabular-nums ${
                  timeLimitMinutes > 0 && remainingSeconds <= 30
                    ? 'bg-rose-600 border-rose-500 text-white animate-pulse'
                    : timeLimitMinutes > 0 && remainingSeconds <= 120
                    ? 'bg-amber-50 dark:bg-amber-950/60 border-amber-400 text-amber-700 dark:text-amber-300'
                    : 'bg-white dark:bg-[#261F47] border-purple-200 dark:border-purple-800 text-[#1E1638] dark:text-white'
                }`}
              >
                <Clock className="w-3.5 h-3.5" />
                <span>
                  {timeLimitMinutes > 0 ? formatClock(remainingSeconds) : formatClock(elapsedSeconds)}
                </span>
              </div>
            )}

            <button
              type="button"
              onClick={onToggleTheme}
              className="p-2 rounded-xl border border-purple-200/65 dark:border-purple-400/18 bg-white dark:bg-[#261F47] text-purple-600 dark:text-purple-300 transition cursor-pointer"
              aria-label="テーマ切替"
            >
              {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </header>

      {/* STAGE 1: EXAM SETUP */}
      {stage === 'setup' && (
        <main key="exam-setup" className="animate-view-slide-in flex-1 max-w-4xl w-full mx-auto px-3 sm:px-6 py-5 sm:py-7 pb-24 md:pb-10 space-y-5">
          <div className="text-center space-y-1.5 max-w-2xl mx-auto">
            <div className="text-[11px] font-mono font-bold uppercase tracking-[0.2em] text-purple-600 dark:text-purple-400">
              MOCK EXAMINATION MODE
            </div>
            <h2 className="font-editorial text-2xl sm:text-3xl font-bold text-[#1E1638] dark:text-white">
              まとまった範囲で本番形式テスト
            </h2>
            <p className="text-xs sm:text-sm text-[#594E78] dark:text-purple-200/75">
              解答中は正誤を表示せず、見直しフラグ・問題番号パレットで行き来しながら制限時間内に解き切る実践モードです。
            </p>
          </div>

          {lastWrongWords.length > 0 && (
            <div className="rounded-2xl border-2 border-rose-300/80 dark:border-rose-700/70 bg-rose-50/85 dark:bg-[#241324] p-4 sm:p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-2 text-xs font-extrabold text-rose-700 dark:text-rose-300">
                  <RotateCcw className="w-4 h-4 shrink-0" />
                  <span>前回の誤答 {lastWrongWords.length} {itemUnit}が記録されています</span>
                </div>
                <div className="text-xs text-[#594E78] dark:text-purple-200/80 truncate">
                  出典: {lastWrongInfo?.sourceLabel || '前回の演習'} · 間違えた問題だけで即再テストできます
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => startExamWithPool(lastWrongWords)}
                  className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold flex items-center gap-1.5 shadow-sm transition cursor-pointer whitespace-nowrap"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>この {lastWrongWords.length} {itemUnit}で即再テスト</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (isSyntax) clearLastWrongSyntax();
                    else if (isIdiom) clearLastWrongIdioms();
                    else clearLastWrongWords();
                    setLastWrongInfo(null);
                    if (scopePreset === 'last_wrong') setScopePreset(activeParts[0]?.id || 'all');
                  }}
                  className="px-2.5 py-2 rounded-xl border border-purple-200 dark:border-purple-800 bg-white/80 dark:bg-[#1F183B] text-[11px] font-bold text-[#645785] dark:text-purple-300 hover:text-rose-600 transition cursor-pointer whitespace-nowrap"
                >
                  クリア
                </button>
              </div>
            </div>
          )}

          <section className="bg-white/90 dark:bg-[#1F183B]/90 backdrop-blur-md border border-purple-200/90 dark:border-purple-400/15 rounded-3xl p-4 sm:p-6 space-y-5 shadow-sm">
            {(idioms.length > 0 || syntaxItems.length > 0) && (
              <div className="space-y-2 pb-4 border-b border-purple-100 dark:border-purple-400/15">
                <div className="text-xs sm:text-sm font-bold text-[#1E1638] dark:text-white">
                  出題する教材
                </div>
                <div className="inline-flex flex-wrap p-1 rounded-2xl bg-purple-100/80 dark:bg-[#251B3D] border border-purple-200/60 dark:border-purple-400/16 w-full sm:w-auto">
                  <button
                    type="button"
                    onClick={() => handleSwitchDataset('words')}
                    className={`flex-1 sm:flex-initial px-4 sm:px-5 py-2 rounded-xl text-xs font-extrabold transition cursor-pointer ${
                      dataset === 'words'
                        ? 'bg-[#2F2657] dark:bg-purple-400 text-purple-50 dark:text-[#170F29] shadow-sm'
                        : 'text-[#594E78] dark:text-purple-200 hover:text-purple-700'
                    }`}
                  >
                    英単語 ({words.length})
                  </button>
                  {idioms.length > 0 && (
                    <button
                      type="button"
                      onClick={() => handleSwitchDataset('idioms')}
                      className={`flex-1 sm:flex-initial px-4 sm:px-5 py-2 rounded-xl text-xs font-extrabold transition cursor-pointer ${
                        dataset === 'idioms'
                          ? 'bg-[#2F2657] dark:bg-purple-400 text-purple-50 dark:text-[#170F29] shadow-sm'
                          : 'text-[#594E78] dark:text-purple-200 hover:text-purple-700'
                      }`}
                    >
                      英熟語 ({idioms.length})
                    </button>
                  )}
                  {syntaxItems.length > 0 && (
                    <button
                      type="button"
                      onClick={() => handleSwitchDataset('syntax')}
                      className={`flex-1 sm:flex-initial px-4 sm:px-5 py-2 rounded-xl text-xs font-extrabold transition cursor-pointer ${
                        dataset === 'syntax'
                          ? 'bg-[#2F2657] dark:bg-purple-400 text-purple-50 dark:text-[#170F29] shadow-sm'
                          : 'text-[#594E78] dark:text-purple-200 hover:text-purple-700'
                      }`}
                    >
                      英語構文 ({syntaxItems.length})
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Scope */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <h3 className="text-xs sm:text-sm font-bold text-[#1E1638] dark:text-white">
                  1. 出題範囲（まとまった範囲を指定）
                </h3>
                <span className="text-xs font-mono font-bold text-purple-700 dark:text-purple-300 tabular-nums">
                  対象プール: {scopePool.length} {itemUnit}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {[
                  ...activeParts.map(p => ({ id: p.id, label: `${p.shortName} (${p.start}-${p.end})` })),
                  { id: 'all', label: `全範囲 (1-${activeDeck.length})` },
                  { id: 'custom', label: '自由番号範囲' },
                  { id: 'weak', label: '苦手・要注意中心' },
                  ...(lastWrongWords.length > 0
                    ? [{ id: 'last_wrong', label: `前回の誤答 (${lastWrongWords.length})` }]
                    : []),
                ].map(opt => {
                  const active = scopePreset === opt.id;
                  const isAlertScope = opt.id === 'weak' || opt.id === 'last_wrong';
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => applyPreset(opt.id as ExamScopePreset)}
                      className={`px-3 py-2.5 rounded-xl border text-xs font-bold transition cursor-pointer truncate ${
                        active
                          ? isAlertScope
                            ? 'bg-rose-600 text-white border-rose-500 shadow-sm'
                            : 'bg-[#2F2657] dark:bg-purple-400 text-purple-50 dark:text-[#170F29] border-transparent shadow-sm'
                          : isAlertScope
                          ? 'bg-rose-50/70 dark:bg-rose-950/30 border-rose-200 dark:border-rose-900/60 text-rose-700 dark:text-rose-300 hover:border-rose-400'
                          : 'bg-purple-50/70 dark:bg-[#251B3D] border-purple-200/65 dark:border-purple-400/18 text-[#4B386B] dark:text-purple-200 hover:border-purple-400'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>

              {customLists.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  <span className="text-[11px] font-bold text-[#594E78] dark:text-purple-300">
                    マイリスト:
                  </span>
                  {customLists.map(list => {
                    const active = scopePreset === 'custom_list' && selectedListId === list.id;
                    return (
                      <button
                        key={list.id}
                        type="button"
                        onClick={() => {
                          setSelectedListId(list.id);
                          setScopePreset('custom_list');
                        }}
                        className={`px-2.5 py-1 rounded-xl border text-xs font-bold cursor-pointer ${
                          active
                            ? 'bg-purple-600 border-purple-500 text-white'
                            : 'bg-purple-50/70 dark:bg-[#251B3D] border-purple-200 dark:border-purple-400/15 text-[#4B386B] dark:text-purple-200'
                        }`}
                      >
                        {list.name} ({list.wordIds.length})
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Custom Numeric Range Inputs */}
              <div className="p-3 rounded-2xl bg-purple-50/60 dark:bg-[#261F47] border border-purple-200/80 dark:border-purple-400/15 flex flex-wrap items-center gap-2.5">
                <span className="text-xs font-bold flex items-center gap-1 text-[#3D2B5A] dark:text-purple-200">
                  <SlidersHorizontal className="w-3.5 h-3.5 text-purple-500" />
                  <span>番号指定:</span>
                </span>
                <input
                  type="number"
                  min={1}
                  max={activeDeck.length}
                  value={rangeStartInput}
                  onChange={e => {
                    setScopePreset('custom');
                    setRangeStartInput(e.target.value);
                  }}
                  className="w-24 px-2.5 py-1.5 rounded-xl bg-white dark:bg-[#16122B] border border-purple-200 dark:border-purple-700 text-xs sm:text-sm font-mono font-bold tabular-nums"
                />
                <span className="text-xs font-bold">〜</span>
                <input
                  type="number"
                  min={1}
                  max={activeDeck.length}
                  value={rangeEndInput}
                  onChange={e => {
                    setScopePreset('custom');
                    setRangeEndInput(e.target.value);
                  }}
                  className="w-24 px-2.5 py-1.5 rounded-xl bg-white dark:bg-[#16122B] border border-purple-200 dark:border-purple-700 text-xs sm:text-sm font-mono font-bold tabular-nums"
                />

                <button
                  type="button"
                  onClick={() => setOnlyUnmemorized(v => !v)}
                  className={`ml-auto px-3 py-1.5 rounded-xl border text-xs font-bold cursor-pointer inline-flex items-center gap-1 ${
                    onlyUnmemorized
                      ? 'bg-purple-600 border-purple-500 text-white'
                      : 'bg-white dark:bg-[#16122B] border-purple-200 dark:border-purple-700 text-[#4B386B] dark:text-purple-200'
                  }`}
                >
                  {onlyUnmemorized ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>未暗記のみ出題</span>
                    </>
                  ) : (
                    '未暗記のみに絞る'
                  )}
                </button>
              </div>
            </div>

            {/* Count / Time / Format */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2 border-t border-purple-100 dark:border-purple-400/15">
              <div className="space-y-2">
                <div className="text-xs font-bold text-[#1E1638] dark:text-white">2. 出題数</div>
                <div className="grid grid-cols-4 gap-1.5">
                  {[20, 30, 50, 100].map(cnt => (
                    <button
                      key={cnt}
                      type="button"
                      onClick={() => setQuestionCount(cnt)}
                      className={`py-2 rounded-xl border text-xs font-mono font-bold tabular-nums cursor-pointer ${
                        questionCount === cnt
                          ? 'bg-[#2F2657] dark:bg-purple-400 text-white dark:text-[#170F29] border-transparent'
                          : 'bg-purple-50/70 dark:bg-[#251B3D] border-purple-200 dark:border-purple-400/15'
                      }`}
                    >
                      {cnt}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-bold text-[#1E1638] dark:text-white">3. 制限時間</div>
                <div className="grid grid-cols-3 gap-1.5">
                  {[
                    { min: 5, label: '5分' },
                    { min: 10, label: '10分' },
                    { min: 15, label: '15分' },
                    { min: 20, label: '20分' },
                    { min: 30, label: '30分' },
                    { min: 0, label: '無制限' },
                  ].map(opt => (
                    <button
                      key={opt.min}
                      type="button"
                      onClick={() => setTimeLimitMinutes(opt.min)}
                      className={`py-2 rounded-xl border text-xs font-bold cursor-pointer ${
                        timeLimitMinutes === opt.min
                          ? 'bg-[#2F2657] dark:bg-purple-400 text-white dark:text-[#170F29] border-transparent'
                          : 'bg-purple-50/70 dark:bg-[#251B3D] border-purple-200 dark:border-purple-400/15'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-bold text-[#1E1638] dark:text-white">4. 出題形式</div>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      { id: 'mixed', label: '総合ミックス' },
                      { id: 'en_to_jp', from: '英', to: '日' },
                      { id: 'jp_to_en', from: '日', to: '英' },
                      { id: 'example_fill', label: '例文空所' },
                    ] as const
                  ).map(opt => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setFormatType(opt.id)}
                      className={`py-2 px-2 rounded-xl border text-xs font-bold cursor-pointer flex items-center justify-center gap-1 ${
                        formatType === opt.id
                          ? 'bg-purple-600 border-purple-500 text-white'
                          : 'bg-purple-50/70 dark:bg-[#251B3D] border-purple-200 dark:border-purple-400/15'
                      }`}
                    >
                      {'from' in opt ? (
                        <>
                          <span>{opt.from}</span>
                          <ArrowRight className="w-3 h-3" />
                          <span>{opt.to}</span>
                        </>
                      ) : (
                        opt.label
                      )}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {scopePool.length === 0 && (
              <div className="text-center text-xs font-bold text-rose-600 dark:text-rose-400">
                選択範囲に出題できる{itemLabel}がありません。範囲やフィルターを見直してください。
              </div>
            )}

            <button
              type="button"
              disabled={scopePool.length === 0}
              onClick={() => startExamWithPool()}
              className="w-full py-4 rounded-2xl bg-purple-600 hover:bg-purple-500 disabled:opacity-40 text-white font-extrabold text-base shadow-lg flex items-center justify-center gap-2 cursor-pointer"
            >
              <Play className="w-5 h-5 fill-current" />
              <span>
                模擬テストを開始（{Math.min(scopePool.length, questionCount)}問 /{' '}
                {timeLimitMinutes > 0 ? `${timeLimitMinutes}分` : '無制限'}）
              </span>
            </button>
          </section>
        </main>
      )}

      {/* STAGE 2: ACTIVE TESTING */}
      {stage === 'testing' && currentQuestion && (
        <main key="exam-testing" className="animate-view-slide-in flex-1 max-w-4xl w-full mx-auto px-3 sm:px-6 py-4 sm:py-6 flex flex-col gap-4">
          {/* Exam Progress & Controls Bar */}
          <div className="bg-white/95 dark:bg-[#1F183B] border border-purple-200/65 dark:border-purple-400/18 rounded-2xl p-3 sm:p-4 flex flex-wrap items-center justify-between gap-2 shadow-sm">
            <div className="flex items-center gap-3">
              <span className="font-mono text-xs sm:text-sm font-extrabold text-[#1E1638] dark:text-white tabular-nums">
                第 {currentIdx + 1} 問 / {questions.length}
              </span>
              <span className="text-xs font-mono text-[#594E78] dark:text-purple-300 tabular-nums">
                解答済 {answeredCount}/{questions.length}
              </span>
              {flagged.size > 0 && (
                <span className="text-xs font-mono font-bold text-amber-600 dark:text-amber-400 flex items-center gap-1 tabular-nums">
                  <Flag className="w-3.5 h-3.5 fill-current" />
                  <span>{flagged.size}</span>
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowGridPalette(v => !v)}
                className="px-3 py-1.5 rounded-xl border border-purple-200 dark:border-purple-800 bg-purple-50/70 dark:bg-[#251B3D] text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Grid className="w-3.5 h-3.5" />
                <span>問題一覧</span>
              </button>
              <button
                type="button"
                onClick={() => setConfirmSubmitOpen(true)}
                className="px-3.5 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-extrabold flex items-center gap-1.5 shadow-sm cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>採点提出</span>
              </button>
            </div>
          </div>

          {/* Inline Submit Confirmation Panel */}
          {confirmSubmitOpen && (
            <div className="p-4 rounded-2xl border-2 border-amber-400 bg-amber-50 dark:bg-[#2A1E15] space-y-3 shadow-md">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <div className="space-y-1 text-xs sm:text-sm">
                  <div className="font-extrabold text-[#1E1638] dark:text-white">
                    解答を提出して採点しますか？
                  </div>
                  <div className="text-[#594E78] dark:text-purple-200/80 tabular-nums">
                    解答済み: <strong>{answeredCount}</strong> / {questions.length}問 · 未解答:{' '}
                    <strong>{questions.length - answeredCount}</strong>問 · 見直しフラグ:{' '}
                    <strong>{flagged.size}</strong>件
                  </div>
                </div>
              </div>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmSubmitOpen(false)}
                  className="px-4 py-2 rounded-xl border border-purple-300 dark:border-purple-700 bg-white dark:bg-[#1F183B] text-xs font-bold cursor-pointer"
                >
                  テストに戻る
                </button>
                <button
                  type="button"
                  onClick={submitExam}
                  className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-extrabold cursor-pointer"
                >
                  提出して結果を見る
                </button>
              </div>
            </div>
          )}

          {/* Question Navigation Grid Palette */}
          {showGridPalette && (
            <div className="p-3.5 rounded-2xl bg-white/95 dark:bg-[#1F183B] border border-purple-200/65 dark:border-purple-400/18 space-y-2.5 shadow-sm">
              <div className="text-[11px] font-bold text-[#594E78] dark:text-purple-300 flex flex-wrap gap-3">
                <span>紫: 解答済み</span>
                <span>白: 未解答</span>
                <span className="text-amber-600 dark:text-amber-400 inline-flex items-center gap-1">
                  <Star className="w-3 h-3 fill-current" />
                  <span>印: 見直しフラグ</span>
                </span>
              </div>
              <div className="grid grid-cols-5 sm:grid-cols-10 gap-1.5">
                {questions.map((q, idx) => {
                  const isAnswered = answers[q.index] !== undefined;
                  const isFlagged = flagged.has(q.index);
                  const isCurrent = idx === currentIdx;
                  return (
                    <button
                      key={q.index}
                      type="button"
                      onClick={() => {
                        setCurrentIdx(idx);
                        setShowGridPalette(false);
                      }}
                      className={`h-9 rounded-lg border font-mono text-xs font-bold relative cursor-pointer tabular-nums ${
                        isCurrent
                          ? 'ring-2 ring-purple-500 border-purple-600'
                          : 'border-purple-200/65 dark:border-purple-400/18'
                      } ${
                        isAnswered
                          ? 'bg-purple-600 text-white border-purple-500'
                          : 'bg-purple-50/70 dark:bg-[#251B3D] text-[#3D2B5A] dark:text-purple-200'
                      }`}
                    >
                      {idx + 1}
                      {isFlagged && (
                        <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-amber-400 border border-white" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Question Card */}
          <div className="flex-1 flex flex-col justify-center">
            <div className="bg-white/95 dark:bg-[#1F183B] border border-purple-200/65 dark:border-purple-400/18 rounded-3xl p-5 sm:p-8 shadow-lg space-y-6">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-mono font-bold text-purple-600 dark:text-purple-400">
                  <span>Q{currentIdx + 1}</span>
                  <span>·</span>
                  <span className="inline-flex items-center gap-1">
                    {currentQuestion.format === 'en_to_jp' ? (
                      <>
                        <span>{itemLabel}</span>
                        <ArrowRight className="w-3 h-3" />
                        <span>意味</span>
                      </>
                    ) : currentQuestion.format === 'jp_to_en' ? (
                      <>
                        <span>意味</span>
                        <ArrowRight className="w-3 h-3" />
                        <span>{itemLabel}</span>
                      </>
                    ) : (
                      '例文空所補充'
                    )}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => toggleFlag(currentQuestion.index)}
                  className={`px-3 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
                    flagged.has(currentQuestion.index)
                      ? 'bg-amber-500 border-amber-500 text-white'
                      : 'border-purple-200 dark:border-purple-800 text-[#594E78] dark:text-purple-200'
                  }`}
                >
                  <Flag className="w-3.5 h-3.5" />
                  <span>{flagged.has(currentQuestion.index) ? '見直し中' : '見直す'}</span>
                </button>
              </div>

              {/* Prompt */}
              <div className="text-center space-y-2 py-2">
                {currentQuestion.format === 'en_to_jp' && (
                  <>
                    <div className="text-xs font-semibold text-[#594E78] dark:text-purple-300/80">
                      次の{itemLabel}の意味として最も適切なものを選んでください
                    </div>
                    <h3 className={`font-editorial font-bold text-[#1E1638] dark:text-white break-words ${isIdiom || isSyntax ? 'text-2xl sm:text-4xl' : 'text-3xl sm:text-5xl'}`}>
                      <RichBoldText text={currentQuestion.target.word} />
                    </h3>
                  </>
                )}

                {currentQuestion.format === 'jp_to_en' && (
                  <>
                    <div className="text-xs font-semibold text-[#594E78] dark:text-purple-300/80">
                      次の意味を表す{itemLabel}を選んでください
                    </div>
                    <h3 className="text-xl sm:text-3xl font-bold text-[#1E1638] dark:text-white leading-snug">
                      {currentQuestion.primaryMeaning}
                    </h3>
                  </>
                )}

                {currentQuestion.format === 'example_fill' && (
                  <>
                    <div className="text-xs font-semibold text-[#594E78] dark:text-purple-300/80">
                      空欄に入る最も適切な{itemLabel}を選んでください
                    </div>
                    <p className="text-lg sm:text-2xl font-bold text-[#1E1638] dark:text-white leading-relaxed">
                      {currentQuestion.blankedSentence}
                    </p>
                    {currentQuestion.jpHint && (
                      <p className="text-xs sm:text-sm text-[#594E78] dark:text-purple-300/80">
                        {currentQuestion.jpHint}
                      </p>
                    )}
                  </>
                )}
              </div>

              {/* 4 Choices (No instant feedback during exam!) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {currentQuestion.options.map((opt, oIdx) => {
                  const isSelected = answers[currentQuestion.index] === opt.id;
                  const labelText =
                    currentQuestion.optionLabelOverrides?.[opt.id] ??
                    (currentQuestion.format === 'en_to_jp'
                      ? formatWordMeaningOption(opt)
                      : stripWordMarkup(opt.word));

                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() =>
                        setAnswers(prev => ({ ...prev, [currentQuestion.index]: opt.id }))
                      }
                      className={`p-3.5 sm:p-4 rounded-2xl border-2 text-left transition flex items-center gap-3 cursor-pointer min-h-[56px] ${
                        isSelected
                          ? 'bg-purple-600 border-purple-500 text-white shadow-md'
                          : 'bg-purple-50/50 dark:bg-[#261F47] border-purple-200/65 dark:border-purple-400/18 hover:border-purple-400 text-[#1E1638] dark:text-white'
                      }`}
                    >
                      <span
                        className={`w-7 h-7 rounded-lg font-mono text-xs font-bold flex items-center justify-center shrink-0 ${
                          isSelected
                            ? 'bg-white/20 text-white'
                            : 'bg-white dark:bg-[#16122B] border border-purple-200 dark:border-purple-700 text-purple-700 dark:text-purple-300'
                        }`}
                      >
                        {oIdx + 1}
                      </span>
                      <span className="text-sm sm:text-base font-bold leading-snug break-words">
                        {labelText}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Bottom Prev / Next Controls */}
              <div className="pt-2 border-t border-purple-100 dark:border-purple-900/40 flex items-center justify-between gap-2">
                <button
                  type="button"
                  disabled={currentIdx === 0}
                  onClick={() => setCurrentIdx(i => Math.max(0, i - 1))}
                  className="px-4 py-2.5 rounded-xl border border-purple-200 dark:border-purple-800 text-xs font-bold flex items-center gap-1 disabled:opacity-40 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>前の問題</span>
                </button>

                {currentIdx + 1 < questions.length ? (
                  <button
                    type="button"
                    onClick={() => setCurrentIdx(i => Math.min(questions.length - 1, i + 1))}
                    className="px-5 py-2.5 rounded-xl bg-[#2F2657] dark:bg-purple-400 text-white dark:text-[#170F29] text-xs font-extrabold flex items-center gap-1 cursor-pointer"
                  >
                    <span>次の問題</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmSubmitOpen(true)}
                    className="px-5 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-extrabold flex items-center gap-1.5 shadow-sm cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>採点して提出</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </main>
      )}

      {/* STAGE 3: FORMAL SCORE REPORT */}
      {stage === 'result' && examReport && (
        <main key="exam-result" className="animate-view-slide-in flex-1 max-w-4xl w-full mx-auto px-3 sm:px-6 py-5 sm:py-8 pb-24 md:pb-10 space-y-6">
          {/* Score Card */}
          <section className="bg-white/95 dark:bg-[#1F183B] border border-purple-200 dark:border-purple-800 rounded-3xl p-5 sm:p-8 shadow-xl space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="text-[11px] font-mono font-bold uppercase tracking-widest text-purple-600 dark:text-purple-400">
                  OFFICIAL SCORE REPORT
                </div>
                <h2 className="font-editorial text-2xl sm:text-3xl font-extrabold text-[#1E1638] dark:text-white">
                  模擬テスト 成績表
                </h2>
                <p className="text-xs text-[#594E78] dark:text-purple-200/75">
                  各{itemLabel}の正解数と誤答数が学習記録に反映されました。
                </p>
                {autoMasteredCount > 0 && (
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-xs font-extrabold">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>うち {autoMasteredCount} {itemUnit}が累計3回正解で自動習得済みになりました！</span>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-4">
                <div className="w-16 h-16 rounded-2xl bg-purple-600 text-white flex flex-col items-center justify-center shadow-lg">
                  <span className="text-[10px] font-mono uppercase opacity-80">RANK</span>
                  <span className="text-2xl font-black leading-none">{examReport.grade}</span>
                </div>
                <div className="text-right">
                  <div className="font-mono text-4xl font-black text-purple-700 dark:text-purple-300 tabular-nums leading-none">
                    {examReport.score100}
                    <span className="text-base font-bold opacity-75 ml-0.5">点</span>
                  </div>
                  <div className="text-xs font-mono text-[#594E78] dark:text-purple-300 mt-1 tabular-nums">
                    {examReport.rightCount} / {examReport.total} 正解 · 所要 {formatClock(elapsedSeconds)}
                  </div>
                </div>
              </div>
            </div>

            {/* Part Breakdown Bars */}
            {examReport.partBreakdown.length > 0 && (
              <div className="space-y-2.5 pt-4 border-t border-purple-100 dark:border-purple-400/15">
                <div className="text-xs font-bold text-[#1E1638] dark:text-white">
                  セクション別正答率
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {examReport.partBreakdown.map(pb => {
                    const pct = pb.total > 0 ? Math.round((pb.correct / pb.total) * 100) : 0;
                    return (
                      <div
                        key={pb.label}
                        className="p-3 rounded-2xl bg-purple-50/70 dark:bg-[#261F47] border border-purple-200/80 dark:border-purple-400/15 space-y-1.5"
                      >
                        <div className="flex items-center justify-between text-xs font-bold tabular-nums">
                          <span>{pb.label}</span>
                          <span className="font-mono text-purple-700 dark:text-purple-300">
                            {pb.correct}/{pb.total} ({pct}%)
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-purple-200/70 dark:bg-purple-950 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-purple-600 dark:bg-purple-400 transition-all duration-300"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Actions */}
            <div className="flex flex-wrap items-center gap-2.5 pt-2">
              {examReport.wrongOrSkipped.length > 0 && (
                <button
                  type="button"
                  onClick={() => startExamWithPool(examReport.wrongOrSkipped.map(q => q.target))}
                  className="px-4 py-3 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold flex items-center gap-1.5 shadow-md cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>間違えた {examReport.wrongOrSkipped.length} {itemUnit}だけで再テスト</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => startExamWithPool()}
                className="px-4 py-3 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-extrabold flex items-center gap-1.5 shadow-md cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>同じ条件でもう一度</span>
              </button>
              <button
                type="button"
                onClick={() => setStage('setup')}
                className="px-4 py-3 rounded-xl border border-purple-300 dark:border-purple-700 text-xs font-bold cursor-pointer"
              >
                テスト設定に戻る
              </button>
            </div>

            {examReport.wrongOrSkipped.length > 0 && (
              <div className="pt-3 border-t border-purple-100 dark:border-purple-400/15 space-y-2">
                <div className="text-[11px] font-bold text-rose-700 dark:text-rose-300">
                  形式を切り替えて誤答 {examReport.wrongOrSkipped.length} {itemUnit}を再テスト
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {(
                    [
                      { fmt: 'mixed', label: '総合ミックス' },
                      { fmt: 'en_to_jp', label: '英→日' },
                      { fmt: 'jp_to_en', label: '日→英' },
                      { fmt: 'example_fill', label: '例文空所' },
                    ] as Array<{ fmt: ExamFormatType; label: string }>
                  ).map(opt => (
                    <button
                      key={opt.fmt}
                      type="button"
                      onClick={() =>
                        startExamWithPool(
                          examReport.wrongOrSkipped.map(q => q.target),
                          opt.fmt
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

          {/* Question-by-Question Review */}
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <h3 className="text-sm font-bold text-[#1E1638] dark:text-white">
                解答・解説レビュー
              </h3>
              <div className="inline-flex p-0.5 rounded-xl bg-purple-100/80 dark:bg-[#251B3D] border border-purple-200/65 dark:border-purple-400/18">
                <button
                  type="button"
                  onClick={() => setReviewFilter('wrong_only')}
                  className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                    reviewFilter === 'wrong_only'
                      ? 'bg-rose-600 text-white'
                      : 'text-[#594E78] dark:text-purple-200'
                  }`}
                >
                  誤答・未解答 ({examReport.wrongOrSkipped.length})
                </button>
                <button
                  type="button"
                  onClick={() => setReviewFilter('all')}
                  className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                    reviewFilter === 'all'
                      ? 'bg-purple-600 text-white'
                      : 'text-[#594E78] dark:text-purple-200'
                  }`}
                >
                  全問 ({questions.length})
                </button>
              </div>
            </div>

            <div className="space-y-3">
              {(reviewFilter === 'wrong_only' ? examReport.wrongOrSkipped : questions).map(q => {
                const chosenId = answers[q.index];
                const isRight = chosenId === q.target.id;
                const chosenOpt = q.options.find(o => o.id === chosenId);
                const wMiss = missCounts[q.target.id] || 0;
                const wCorrect = correctCounts[q.target.id] || 0;
                const isHighMiss = isRepeatedlyMissed(q.target.id, missCounts);

                return (
                  <div
                    key={q.index}
                    className={`rounded-2xl border p-4 space-y-2.5 shadow-sm ${
                      isHighMiss
                        ? 'bg-rose-50/50 dark:bg-[#2A1320]/80 border-rose-400/90 dark:border-rose-700'
                        : 'bg-white/95 dark:bg-[#1F183B] border-purple-200 dark:border-purple-400/15'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-xs font-bold text-purple-600 dark:text-purple-400 tabular-nums">
                          Q{q.index + 1} · No.{q.target.id}
                        </span>
                        {isRight ? (
                          <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 dark:text-emerald-400">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>正解</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs font-bold text-rose-700 dark:text-rose-400">
                            <XCircle className="w-3.5 h-3.5" />
                            <span>{chosenOpt ? '不正解' : '未解答'}</span>
                          </span>
                        )}
                        {isHighMiss && (
                          <span className="text-[10px] font-extrabold px-1.5 py-0.5 rounded bg-rose-600 text-white">
                            要注意
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 flex-wrap">
                        <WordStatusButtons
                          wordId={q.target.id}
                          status={getWordStatusLocal(q.target.id)}
                          missCount={wMiss}
                          correctCount={wCorrect}
                          onSelectStatus={(id, status) => {
                            setWordStatus(
                              id,
                              status,
                              { incrementMissIfUnmemorized: status === 'unmemorized' },
                              dataset
                            );
                            refreshWordStates(dataset);
                          }}
                          size="xs"
                        />
                        <SpeechRateControl variant="compact" />
                        <button
                          type="button"
                          onClick={() => speakWord(q.target.word)}
                          className="p-1.5 rounded-lg border border-purple-200 dark:border-purple-800 text-purple-700 dark:text-purple-300 cursor-pointer"
                          title="音声を再生"
                        >
                          <Volume2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    <div className="flex items-baseline gap-2.5 flex-wrap">
                      <span className="font-editorial text-xl font-bold text-[#1E1638] dark:text-white">
                        <RichBoldText text={q.target.word} />
                      </span>
                      {!isIdiom && !isSyntax && (
                        <span className="font-ipa text-xs text-purple-700 dark:text-purple-300">
                          {getWordPhonetic(q.target)}
                        </span>
                      )}
                      {!isRight && chosenOpt && (
                        <span className="text-xs text-rose-600 dark:text-rose-400 font-semibold">
                          あなたの解答:{' '}
                          {q.optionLabelOverrides?.[chosenOpt.id] ??
                            (q.format === 'en_to_jp'
                              ? formatWordMeaningOption(chosenOpt)
                              : stripWordMarkup(chosenOpt.word))}
                        </span>
                      )}
                    </div>

                    <WordEntriesCard
                      item={q.target}
                      dataset={dataset}
                      showExamples={true}
                      showInsights={isIdiom || isSyntax}
                      compact={true}
                    />
                  </div>
                );
              })}
            </div>
          </section>
        </main>
      )}
    </div>
  );
};
