import React, { useState, useCallback, useEffect, useMemo } from 'react';
import {
  X,
  ChevronLeft,
  ChevronRight,
  Send,
  Check,
  AlertCircle,
  Loader2,
  Shuffle,
  Upload,
  Sparkles,
  Brain,
  Cpu,
} from 'lucide-react';
import { HandwritingPad } from './HandwritingPad';
import {
  HandwritingStroke,
  PenSettings,
  RULING_HEIGHT_PX,
  loadPenSettings,
  savePenSettings,
} from '../utils/handwritingStorage';
import {
  HandwritingRecognitionResult,
  buildRulingRows,
  extractLabeledCharSamplesFromWord,
  getActiveModelDiagnostics,
  getHandwritingDeepModelStatus,
} from '../utils/handwritingRecognizer';
import {
  AiOcrResult,
  buildHybridVerdict,
  recognizeWithAiOcr,
} from '../utils/handwritingAiOcr';
import { ALPHABET_ALL, ALPHABET_LOWER, ALPHABET_UPPER } from '../utils/handwritingTrainer';
import {
  flushLearnerSampleQueue,
  getLearnerContributedCount,
  getLearnerPendingQueueCount,
  submitLearnerSingleCharSample,
  submitLearnerWordSamples,
} from '../utils/handwritingSheets';
import {
  flushLearnerFirestoreQueue,
  getFirestoreSyncPrefs,
  getLearnerFirestoreQueueCount,
} from '../utils/handwritingFirestore';
import { auth } from '../firebase';
import { GrammarSentenceItem, WordItem } from '../types';
import { stripWordMarkup } from '../utils/wordFormat';

export type CollectMode =
  | 'lower'
  | 'upper'
  | 'confusable'
  | 'random'
  | 'leap_words'
  | 'idioms_syntax'
  | 'examples';

interface CollectTextEntry {
  id: string;
  tag: string;
  text: string;
  meaning?: string;
}

const CONFUSABLE_CHARS = [
  'a', 'e', 'o', 'c', 'b', 'd', 'p', 'q', 'g',
  'i', 'j', 'l', 'I', 'n', 'm', 'h', 'r', 'u', 'v', 'w',
  't', 'f', 's', 'S', 'z', 'Z', 'k', 'K', 'y', 'Y',
];

function getSingleCharPool(mode: CollectMode): string[] {
  if (mode === 'lower') return ALPHABET_LOWER;
  if (mode === 'upper') return ALPHABET_UPPER;
  if (mode === 'confusable') return CONFUSABLE_CHARS;
  return ALPHABET_ALL;
}

function cleanWritableEnglish(raw: string): string {
  return stripWordMarkup(raw)
    .replace(/◇.*$/, '')
    .replace(/\(≒[^)]*\)/g, '')
    .replace(/\(=[^)]*\)/g, '')
    .replace(/\[[^\]]*\]/g, '')
    .replace(/〈[^〉]*〉/g, '')
    .replace(/[～〜~]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function countAsciiLetters(text: string): number {
  return text.replace(/[^a-zA-Z]/g, '').length;
}

function getRowCountForEntry(mode: CollectMode, text: string): number {
  if (mode === 'lower' || mode === 'upper' || mode === 'confusable' || mode === 'random') {
    return 1;
  }
  if (mode === 'examples') {
    if (text.length >= 60) return 3;
    if (text.length >= 26) return 2;
    return 1;
  }
  if (text.length >= 26) return 3;
  if (text.includes(' ') || text.length >= 13) return 2;
  return 1;
}

function pickRandomIndex(length: number, avoid?: number): number {
  if (length <= 1) return 0;
  let next = Math.floor(Math.random() * length);
  if (avoid !== undefined && next === avoid) {
    next = (next + 1 + Math.floor(Math.random() * (length - 1))) % length;
  }
  return next;
}

interface LearnerHandwritingCollectModalProps {
  isOpen: boolean;
  onClose: () => void;
  isDark: boolean;
  initialChar?: string;
  initialMode?: CollectMode;
  words?: WordItem[];
  idioms?: WordItem[];
  syntaxItems?: WordItem[];
  grammarItems?: GrammarSentenceItem[];
}

export const LearnerHandwritingCollectModal: React.FC<LearnerHandwritingCollectModalProps> = ({
  isOpen,
  onClose,
  isDark,
  initialChar,
  initialMode,
  words = [],
  idioms = [],
  syntaxItems = [],
  grammarItems = [],
}) => {
  const [mode, setMode] = useState<CollectMode>(initialMode || 'lower');
  const [targetIdx, setTargetIdx] = useState<number>(0);
  const [randomChar, setRandomChar] = useState<string>(() =>
    ALPHABET_ALL[Math.floor(Math.random() * ALPHABET_ALL.length)]
  );
  const [strokes, setStrokes] = useState<HandwritingStroke[]>([]);
  const [recognition, setRecognition] = useState<HandwritingRecognitionResult | null>(null);
  const [aiOcrResult, setAiOcrResult] = useState<AiOcrResult | null>(null);
  const [isAiOcrLoading, setIsAiOcrLoading] = useState(false);
  const [aiOcrError, setAiOcrError] = useState<string | null>(null);

  const [penSettings, setPenSettings] = useState<PenSettings>(() => loadPenSettings());
  const [isSending, setIsSending] = useState(false);
  const [isFlushing, setIsFlushing] = useState(false);
  const [sessionCount, setSessionCount] = useState(0);
  const [totalCount, setTotalCount] = useState<number>(() => getLearnerContributedCount());
  const [pendingCount, setPendingCount] = useState<number>(() =>
    (auth.currentUser?.emailVerified ? getLearnerFirestoreQueueCount() : 0) +
    getLearnerPendingQueueCount()
  );
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const computePendingCount = useCallback(() => {
    const fsActive = Boolean(auth.currentUser?.emailVerified);
    return (
      (fsActive ? getLearnerFirestoreQueueCount() : 0) +
      (getFirestoreSyncPrefs().dualWriteSheets || !fsActive ? getLearnerPendingQueueCount() : 0)
    );
  }, []);

  const showToast = useCallback((type: 'ok' | 'err', text: string) => {
    setToast({ type, text });
  }, []);

  useEffect(() => {
    if (!toast || toast.type === 'err') return;
    const t = window.setTimeout(() => setToast(null), 2600);
    return () => window.clearTimeout(t);
  }, [toast]);

  const wordEntries = useMemo<CollectTextEntry[]>(() => {
    const out: CollectTextEntry[] = [];
    for (const w of words) {
      const text = cleanWritableEnglish(w.word);
      if (countAsciiLetters(text) === 0) continue;
      out.push({
        id: `w-${w.id}`,
        tag: `No.${w.id}`,
        text,
        meaning: stripWordMarkup(w.meaning),
      });
    }
    return out;
  }, [words]);

  const idiomSyntaxEntries = useMemo<CollectTextEntry[]>(() => {
    const list: CollectTextEntry[] = [];
    for (const item of idioms) {
      const text = cleanWritableEnglish(item.word);
      if (countAsciiLetters(text) === 0) continue;
      list.push({
        id: `i-${item.id}`,
        tag: `熟語 No.${item.id}`,
        text,
        meaning: stripWordMarkup(item.meaning),
      });
    }
    for (const item of syntaxItems) {
      const text = cleanWritableEnglish(item.word);
      if (countAsciiLetters(text) === 0) continue;
      list.push({
        id: `s-${item.id}`,
        tag: `構文 No.${item.id}`,
        text,
        meaning: stripWordMarkup(item.meaning),
      });
    }
    return list;
  }, [idioms, syntaxItems]);

  const exampleEntries = useMemo<CollectTextEntry[]>(() => {
    const list: CollectTextEntry[] = [];
    for (const g of grammarItems) {
      const text = cleanWritableEnglish(g.exampleEn);
      if (countAsciiLetters(text) === 0) continue;
      list.push({
        id: `g-${g.id}`,
        tag: `暗記例文 No.${g.id}`,
        text,
        meaning: stripWordMarkup(g.meaningJp),
      });
    }
    if (list.length === 0) {
      for (const w of words) {
        if (!w.example) continue;
        const text = cleanWritableEnglish(w.example);
        if (countAsciiLetters(text) < 4) continue;
        list.push({
          id: `we-${w.id}`,
          tag: `例文 No.${w.id}`,
          text,
          meaning: w.exampleJp ? stripWordMarkup(w.exampleJp) : stripWordMarkup(w.meaning),
        });
      }
    }
    return list;
  }, [grammarItems, words]);

  const isMultiCharMode =
    mode === 'leap_words' || mode === 'idioms_syntax' || mode === 'examples';

  const singlePool = useMemo(() => getSingleCharPool(mode), [mode]);
  const textPool = useMemo<CollectTextEntry[]>(() => {
    if (mode === 'leap_words') return wordEntries;
    if (mode === 'idioms_syntax') return idiomSyntaxEntries;
    if (mode === 'examples') return exampleEntries;
    return [];
  }, [mode, wordEntries, idiomSyntaxEntries, exampleEntries]);

  useEffect(() => {
    if (!isOpen) return;
    setTotalCount(getLearnerContributedCount());
    setPendingCount(computePendingCount());
    setToast(null);
    setAiOcrResult(null);
    setAiOcrError(null);
    if (initialMode) {
      setMode(initialMode);
      setTargetIdx(0);
    } else if (initialChar && initialChar.length === 1) {
      const lowerIdx = ALPHABET_LOWER.indexOf(initialChar);
      const upperIdx = ALPHABET_UPPER.indexOf(initialChar);
      if (lowerIdx >= 0) {
        setMode('lower');
        setTargetIdx(lowerIdx);
      } else if (upperIdx >= 0) {
        setMode('upper');
        setTargetIdx(upperIdx);
      }
    }
  }, [isOpen, initialChar, initialMode, computePendingCount]);

  const currentEntry: CollectTextEntry | null =
    isMultiCharMode && textPool.length > 0
      ? textPool[targetIdx % textPool.length]
      : null;

  const targetText = isMultiCharMode
    ? currentEntry?.text || ''
    : mode === 'random'
    ? randomChar
    : singlePool[targetIdx % singlePool.length] || 'a';

  const rowCount = useMemo(
    () => getRowCountForEntry(mode, targetText),
    [mode, targetText]
  );

  const rulingRows = useMemo(
    () => buildRulingRows(rowCount, RULING_HEIGHT_PX[penSettings.rulingSpacing], 4),
    [rowCount, penSettings.rulingSpacing]
  );

  const resetCanvasState = useCallback(() => {
    setStrokes([]);
    setRecognition(null);
    setAiOcrResult(null);
    setAiOcrError(null);
  }, []);

  const wordSegPreview = useMemo(() => {
    if (!isMultiCharMode || !targetText) return null;
    const expectedCount = countAsciiLetters(targetText);
    const inkCount = strokes.filter(s => s.tool !== 'marker' && s.points.length > 0).length;
    if (inkCount === 0) {
      return { expectedCount, clusterCount: 0, matched: false };
    }
    const res = extractLabeledCharSamplesFromWord(strokes, rulingRows, targetText);
    return {
      expectedCount: res.expectedCount,
      clusterCount: res.clusterCount,
      matched: res.matched,
    };
  }, [isMultiCharMode, targetText, strokes, rulingRows]);

  const handlePenSettingsChange = useCallback((next: PenSettings) => {
    setPenSettings(next);
    savePenSettings(next);
  }, []);

  const pickNextRandomChar = useCallback((avoid?: string) => {
    const candidates = avoid ? ALPHABET_ALL.filter(c => c !== avoid) : ALPHABET_ALL;
    return candidates[Math.floor(Math.random() * candidates.length)] || 'a';
  }, []);

  const stepTarget = useCallback(
    (delta: number) => {
      if (mode === 'random') {
        setRandomChar(prev => pickNextRandomChar(prev));
      } else if (isMultiCharMode) {
        if (textPool.length > 0) {
          setTargetIdx(prev => (prev + delta + textPool.length) % textPool.length);
        }
      } else {
        setTargetIdx(prev => (prev + delta + singlePool.length) % singlePool.length);
      }
      resetCanvasState();
    },
    [mode, isMultiCharMode, textPool.length, singlePool.length, pickNextRandomChar, resetCanvasState]
  );

  const handleShuffleTarget = useCallback(() => {
    if (mode === 'random') {
      setRandomChar(prev => pickNextRandomChar(prev));
    } else if (isMultiCharMode && textPool.length > 0) {
      setTargetIdx(prev => pickRandomIndex(textPool.length, prev));
    } else if (singlePool.length > 0) {
      setTargetIdx(prev => pickRandomIndex(singlePool.length, prev));
    }
    resetCanvasState();
  }, [mode, isMultiCharMode, textPool.length, singlePool.length, pickNextRandomChar, resetCanvasState]);

  const handleRunAiOcr = useCallback(async () => {
    const inkCount = strokes.filter(s => s.tool !== 'marker' && s.points.length > 0).length;
    if (inkCount === 0 || isAiOcrLoading) return;
    setIsAiOcrLoading(true);
    setAiOcrError(null);
    try {
      const res = await recognizeWithAiOcr(strokes, {
        mode: isMultiCharMode ? 'text' : 'single_char',
        rows: rulingRows,
      });
      setAiOcrResult(res);
    } catch (err) {
      setAiOcrError(err instanceof Error ? err.message : 'AI-OCR判定に失敗しました');
    } finally {
      setIsAiOcrLoading(false);
    }
  }, [strokes, isAiOcrLoading, isMultiCharMode, rulingRows]);

  const handleSubmitAndNext = useCallback(async () => {
    const inkCount = strokes.filter(s => s.tool !== 'marker' && s.points.length > 0).length;
    if (inkCount === 0 || isSending || !targetText) return;
    setIsSending(true);
    const submittedText = targetText;
    const strokesSnapshot = strokes;
    try {
      if (!isMultiCharMode) {
        const res = await submitLearnerSingleCharSample(submittedText, strokesSnapshot);
        if (!res.ok) {
          showToast('err', 'うまく読み取れませんでした。もう一度書いてみてください。');
          return;
        }
        setSessionCount(prev => prev + 1);
        setTotalCount(res.totalContributed);
        const fsActive = Boolean(auth.currentUser?.emailVerified);
        const fsRemaining = fsActive ? (res.firestoreRemaining ?? 0) : 0;
        const sheetsRemaining = res.sheetsEnabled !== false ? res.remaining : 0;
        setPendingCount(fsRemaining + sheetsRemaining);
        showToast(
          fsRemaining === 0 && (!fsActive ? sheetsRemaining === 0 : true) ? 'ok' : 'err',
          fsRemaining === 0
            ? `「${submittedText}」を送信しました！ご協力ありがとうございます`
            : `「${submittedText}」を待機キューに保存しました`
        );
        stepTarget(1);
      } else {
        const res = await submitLearnerWordSamples(strokesSnapshot, rulingRows, submittedText);
        if (!res.matched) {
          showToast(
            'err',
            `区切りが合いません（${res.clusterCount} / ${res.expectedCount}文字）。文字を少し離して書いてください。`
          );
          return;
        }
        setSessionCount(prev => prev + res.extractedCount);
        setTotalCount(res.totalContributed);
        const fsActive = Boolean(auth.currentUser?.emailVerified);
        const fsRemaining = fsActive ? (res.firestoreRemaining ?? 0) : 0;
        const sheetsRemaining = res.sheetsEnabled !== false ? res.remaining : 0;
        setPendingCount(fsRemaining + sheetsRemaining);
        showToast('ok', `「${submittedText}」から ${res.extractedCount}文字を送信しました！`);
        stepTarget(1);
      }
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : '送信に失敗しました');
    } finally {
      setIsSending(false);
    }
  }, [strokes, isSending, targetText, isMultiCharMode, rulingRows, stepTarget, showToast]);

  const handleManualFlush = useCallback(async () => {
    if (isFlushing) return;
    setIsFlushing(true);
    try {
      const fsActive = Boolean(auth.currentUser?.emailVerified);
      const fsRes = fsActive ? await flushLearnerFirestoreQueue() : { sent: 0, remaining: 0 };
      const useSheets = getFirestoreSyncPrefs().dualWriteSheets || !fsActive;
      const sheetsRes = useSheets ? await flushLearnerSampleQueue() : { sent: 0, remaining: 0 };
      const totalRemaining = fsRes.remaining + sheetsRes.remaining;
      const totalSent = fsRes.sent + (useSheets ? sheetsRes.sent : 0);
      setTotalCount(getLearnerContributedCount());
      setPendingCount(totalRemaining);
      showToast(
        totalRemaining === 0 ? 'ok' : 'err',
        totalRemaining === 0
          ? `未送信 ${totalSent}件をすべて送信しました`
          : `残り ${totalRemaining}件は次回再試行します`
      );
    } finally {
      setIsFlushing(false);
    }
  }, [isFlushing, showToast]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  // Keep engine status fresh when model updates
  const [, setDiagTick] = useState(0);
  useEffect(() => {
    const bump = () => setDiagTick(v => v + 1);
    window.addEventListener('leapest-hw-model-updated', bump);
    return () => window.removeEventListener('leapest-hw-model-updated', bump);
  }, []);

  if (!isOpen) return null;

  const modelDiag = getActiveModelDiagnostics();
  const deepStatus = getHandwritingDeepModelStatus();
  const inkStrokeCount = strokes.filter(s => s.tool !== 'marker' && s.points.length > 0).length;

  // Clear AI-OCR result whenever strokes are erased
  const handleStrokesChange = (next: HandwritingStroke[]) => {
    setStrokes(next);
    if (next.length === 0) {
      setAiOcrResult(null);
      setAiOcrError(null);
    }
  };

  const hybrid = buildHybridVerdict(recognition, aiOcrResult);
  const verdictText = hybrid.finalText;
  const verdictMatchesTarget = !isMultiCharMode
    ? verdictText === targetText
    : verdictText.replace(/[^a-zA-Z]/g, '').toLowerCase() ===
        targetText.replace(/[^a-zA-Z]/g, '').toLowerCase() && targetText.length > 0;

  const totalPoolLength = isMultiCharMode ? textPool.length : singlePool.length;
  const currentPos = mode === 'random' ? 0 : (targetIdx % Math.max(1, totalPoolLength)) + 1;
  const progressPct =
    mode === 'random' || totalPoolLength === 0
      ? 0
      : Math.min(100, Math.round((currentPos / totalPoolLength) * 100));

  const singleTabs: Array<{ id: CollectMode; label: string }> = [
    { id: 'lower', label: 'a–z' },
    { id: 'upper', label: 'A–Z' },
    { id: 'confusable', label: '紛らわしい文字' },
    { id: 'random', label: 'ランダム' },
  ];
  const multiTabs: Array<{ id: CollectMode; label: string }> = [
    { id: 'leap_words', label: 'Leap単語' },
    { id: 'idioms_syntax', label: '熟語・構文' },
    { id: 'examples', label: '暗記例文' },
  ];
  const selectMode = (next: CollectMode) => {
    setMode(next);
    setTargetIdx(0);
    if (next === 'random') setRandomChar(pickNextRandomChar());
    resetCanvasState();
    setToast(null);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="learner-hw-collect-title"
    >
      <div className="w-full max-w-2xl max-h-[96vh] sm:max-h-[92vh] rounded-t-3xl sm:rounded-3xl bg-[#FAF8FE] dark:bg-[#161024] border border-[#DFD2F2] dark:border-purple-800/70 shadow-2xl flex flex-col overflow-hidden">
        {/* Clean Friendly Header */}
        <div className="px-4 sm:px-5 py-3 border-b border-[#EAE0F6] dark:border-purple-800/60 bg-white dark:bg-[#1D1531] flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <h2
              id="learner-hw-collect-title"
              className="text-sm sm:text-base font-black text-[#1F1432] dark:text-purple-50 whitespace-nowrap"
            >
              手書きデータ協力
            </h2>
            <span className="px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 text-[11px] font-extrabold tabular-nums whitespace-nowrap">
              今回 +{sessionCount} / 累計 {totalCount}
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {pendingCount > 0 && (
              <button
                type="button"
                disabled={isFlushing}
                onClick={handleManualFlush}
                className="px-2.5 py-1.5 rounded-xl bg-amber-100 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-200 text-[11px] font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50 whitespace-nowrap"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>再送 {pendingCount}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl border border-[#DFD2F2] dark:border-purple-700 text-[#4B3A69] dark:text-purple-200 hover:bg-purple-50 dark:hover:bg-purple-900/40 cursor-pointer"
              aria-label="閉じる"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-3.5 sm:p-5 space-y-3">
          {/* Simple 2-Step Category Switcher */}
          <div className="space-y-2">
            <div className="grid grid-cols-2 p-1 rounded-2xl bg-[#EFE8F8] dark:bg-[#24193D]">
              <button
                type="button"
                onClick={() => {
                  if (isMultiCharMode) selectMode('lower');
                }}
                className={`py-2 rounded-xl text-xs font-extrabold cursor-pointer transition whitespace-nowrap ${
                  !isMultiCharMode
                    ? 'bg-white dark:bg-purple-600 text-[#1F1432] dark:text-white shadow-xs'
                    : 'text-[#5D4B7A] dark:text-purple-200/75'
                }`}
              >
                1文字ずつ書く
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!isMultiCharMode) selectMode('leap_words');
                }}
                className={`py-2 rounded-xl text-xs font-extrabold cursor-pointer transition whitespace-nowrap ${
                  isMultiCharMode
                    ? 'bg-white dark:bg-purple-600 text-[#1F1432] dark:text-white shadow-xs'
                    : 'text-[#5D4B7A] dark:text-purple-200/75'
                }`}
              >
                単語・熟語・例文
              </button>
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {(!isMultiCharMode ? singleTabs : multiTabs).map(tab => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => selectMode(tab.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition whitespace-nowrap shrink-0 ${
                    mode === tab.id
                      ? 'bg-[#2A1B47] dark:bg-purple-500 text-white'
                      : 'bg-white dark:bg-[#23193A] border border-purple-200/70 dark:border-purple-800/60 text-[#554272] dark:text-purple-200/80'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {isMultiCharMode && textPool.length === 0 ? (
            <div className="rounded-2xl border border-amber-300/70 bg-amber-50 dark:bg-amber-950/35 px-4 py-8 text-center text-xs sm:text-sm font-bold text-amber-800 dark:text-amber-200">
              このカテゴリのデータがまだ読み込まれていません。ホーム画面で同期してからお試しください。
            </div>
          ) : (
            <>
              {/* Big Focused Target Card with Progress Bar */}
              <div className="rounded-2xl bg-white dark:bg-[#23193A] border border-purple-200/90 dark:border-purple-800/60 p-3.5 sm:p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-3">
                  {!isMultiCharMode ? (
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-16 h-16 rounded-2xl bg-purple-50 dark:bg-[#19122B] border-2 border-purple-300 dark:border-purple-700 flex items-center justify-center text-4xl font-black text-[#241738] dark:text-purple-50 shrink-0">
                        {targetText}
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm sm:text-base font-black text-[#241738] dark:text-purple-50">
                          「{targetText}」を書く
                        </div>
                        <div className="text-xs font-semibold text-[#6E5B8C] dark:text-purple-300/80 mt-0.5 tabular-nums">
                          {targetText === targetText.toUpperCase() ? '大文字' : '小文字'}
                          {mode !== 'random' ? ` · ${currentPos} / ${totalPoolLength}` : ' · ランダム'}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="text-[11px] font-bold text-[#6E5B8C] dark:text-purple-300/85 tabular-nums">
                        {currentEntry?.tag} · {currentPos} / {totalPoolLength}
                      </div>
                      <div className="text-xl sm:text-2xl font-black text-[#241738] dark:text-purple-50 break-words leading-snug">
                        {targetText}
                      </div>
                      {currentEntry?.meaning && (
                        <div className="text-xs text-[#5D4B7A] dark:text-purple-200/85 line-clamp-1">
                          {currentEntry.meaning}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Simple Icon Navigation */}
                  <div className="flex items-center gap-1 shrink-0">
                    {mode !== 'random' && (
                      <button
                        type="button"
                        onClick={() => stepTarget(-1)}
                        className="p-2 rounded-xl border border-purple-200 dark:border-purple-700 bg-purple-50/70 dark:bg-[#19122B] text-[#3D2B5A] dark:text-purple-200 cursor-pointer"
                        aria-label="前へ"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleShuffleTarget}
                      className="p-2 rounded-xl border border-purple-200 dark:border-purple-700 bg-purple-50/70 dark:bg-[#19122B] text-[#3D2B5A] dark:text-purple-200 cursor-pointer"
                      aria-label="ランダムに切替"
                      title="ランダムに切替"
                    >
                      <Shuffle className="w-4 h-4" />
                    </button>
                    {mode !== 'random' && (
                      <button
                        type="button"
                        onClick={() => stepTarget(1)}
                        className="p-2 rounded-xl border border-purple-200 dark:border-purple-700 bg-purple-50/70 dark:bg-[#19122B] text-[#3D2B5A] dark:text-purple-200 cursor-pointer"
                        aria-label="スキップして次へ"
                        title="スキップ"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>

                {mode !== 'random' && totalPoolLength > 0 && (
                  <div className="h-1.5 rounded-full bg-purple-100 dark:bg-purple-950 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-purple-600 to-emerald-500 transition-all duration-300"
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>
                )}
              </div>

              {/* Spacious 4-Line Canvas */}
              <HandwritingPad
                key={`collect-${mode}-${currentEntry?.id ?? targetText}`}
                strokes={strokes}
                onStrokesChange={handleStrokesChange}
                penSettings={penSettings}
                onPenSettingsChange={handlePenSettingsChange}
                isDark={isDark}
                rowCount={rowCount}
                ghostText={targetText}
                showToolbar
                compactToolbar
                showSpacingControl
                showGhostToggle
                onRecognized={setRecognition}
                placeholder={
                  isMultiCharMode
                    ? '1文字ずつ少し離して書いてください'
                    : `ここに「${targetText}」を書く`
                }
              />

              {/* Compact Dual-Engine Recognition Card */}
              <div className="rounded-2xl bg-white dark:bg-[#211738] border border-purple-200/80 dark:border-purple-800/60 p-3 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    {!recognition?.hasStrokes ? (
                      <span className="text-xs font-semibold text-[#6E5B8C] dark:text-purple-300/80">
                        書くと ①学習データ・②ディープラーニング で自動判定します
                      </span>
                    ) : (
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-bold text-[#6E5B8C] dark:text-purple-300">
                          判定
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-lg font-mono text-sm font-black ${
                            verdictMatchesTarget
                              ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-200'
                              : 'bg-purple-100 dark:bg-purple-900/50 text-[#241738] dark:text-white'
                          }`}
                        >
                          「{verdictText || '?'}」
                        </span>
                        {hybrid.finalConfidence > 0 && (
                          <span className="text-[11px] font-mono font-bold text-[#6E5B8C] dark:text-purple-300">
                            {Math.round(hybrid.finalConfidence * 100)}%
                          </span>
                        )}
                        {isMultiCharMode && wordSegPreview && (
                          <span
                            className={`text-[11px] font-bold px-2 py-0.5 rounded-lg ${
                              wordSegPreview.matched
                                ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-200'
                                : 'bg-rose-100 dark:bg-rose-950/50 text-rose-700 dark:text-rose-200'
                            }`}
                          >
                            区切り {wordSegPreview.clusterCount}/{wordSegPreview.expectedCount}
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  {/* One-Tap AI-OCR Precision Button */}
                  <button
                    type="button"
                    disabled={inkStrokeCount === 0 || isAiOcrLoading}
                    onClick={handleRunAiOcr}
                    className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white text-[11px] font-extrabold flex items-center gap-1.5 shadow-xs disabled:opacity-35 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    {isAiOcrLoading ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5" />
                    )}
                    <span>{isAiOcrLoading ? 'AI判定中...' : 'AI-OCR判定'}</span>
                  </button>
                </div>

                {/* Engine Breakdown Chips */}
                {recognition?.hasStrokes && (
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] pt-1 border-t border-purple-100 dark:border-purple-900/50">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-purple-50 dark:bg-purple-950/60 text-[#3D2B5A] dark:text-purple-200 font-bold">
                      <Cpu className="w-3 h-3 text-purple-600 dark:text-purple-400" />
                      <span>①学習60%: {hybrid.strokeText || '?'}</span>
                    </span>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-sky-50 dark:bg-sky-950/50 text-sky-900 dark:text-sky-200 font-bold">
                      <Brain className="w-3 h-3 text-sky-600 dark:text-sky-400" />
                      <span>
                        ②DL20%: {recognition.engineSummary?.deepTrained ? hybrid.deepText || '?' : '学習待ち'}
                      </span>
                    </span>
                    {!isMultiCharMode && recognition.chars[0]?.rulingLabel && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-rose-50 dark:bg-rose-950/45 text-rose-800 dark:text-rose-200 font-bold">
                        <span>罫線: {recognition.chars[0].rulingLabel}</span>
                      </span>
                    )}
                    {isMultiCharMode && recognition.wholeShape && (
                      <span
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-900 dark:text-emerald-200 font-bold"
                        title="書いた文字全体の画像・線・4本線をスキャンして文字起こし（重み20%）"
                      >
                        <span>
                          ③スキャン20%:{' '}
                          {recognition.wholeShape.matchedText || recognition.wholeShape.envelopeCode}
                          {recognition.wholeShape.matchedText
                            ? ` (${Math.round(recognition.wholeShape.score * 100)}%)`
                            : ''}
                        </span>
                      </span>
                    )}
                    {aiOcrResult && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/50 text-indigo-900 dark:text-indigo-200 font-bold">
                        <Sparkles className="w-3 h-3 text-indigo-600 dark:text-indigo-400" />
                        <span>
                          ②AI-OCR: {aiOcrResult.text || '?'} ({Math.round(aiOcrResult.confidence * 100)}%)
                        </span>
                      </span>
                    )}
                    {!deepStatus.trained && modelDiag.charCount < 2 && (
                      <span className="text-[10px] text-[#7A6699] dark:text-purple-300/75">
                        ※2文字以上の学習データでDL判定が自動起動します
                      </span>
                    )}
                  </div>
                )}

                {aiOcrError && (
                  <div className="text-[11px] font-bold text-rose-600 dark:text-rose-400 flex items-center gap-1.5">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>{aiOcrError}</span>
                  </div>
                )}
              </div>

              {/* Toast Feedback */}
              {toast && (
                <div
                  className={`rounded-xl px-3.5 py-2 text-xs font-bold flex items-center gap-2 border ${
                    toast.type === 'ok'
                      ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800/60 text-emerald-800 dark:text-emerald-200'
                      : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800/60 text-rose-800 dark:text-rose-200'
                  }`}
                >
                  {toast.type === 'ok' ? (
                    <Check className="w-4 h-4 shrink-0" />
                  ) : (
                    <AlertCircle className="w-4 h-4 shrink-0" />
                  )}
                  <span>{toast.text}</span>
                </div>
              )}
            </>
          )}
        </div>

        {/* Sticky Thumb-Friendly Action Footer */}
        {!(isMultiCharMode && textPool.length === 0) && (
          <div className="px-4 sm:px-5 py-3 border-t border-[#EAE0F6] dark:border-purple-800/60 bg-white dark:bg-[#1D1531] grid grid-cols-3 gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                resetCanvasState();
                setToast(null);
              }}
              className="py-3 rounded-2xl border border-purple-300 dark:border-purple-700 bg-purple-50/60 dark:bg-[#23193A] text-xs sm:text-sm font-extrabold text-[#3D2B5A] dark:text-purple-100 cursor-pointer"
            >
              書き直す
            </button>
            <button
              type="button"
              disabled={
                isSending ||
                inkStrokeCount === 0 ||
                (isMultiCharMode && !wordSegPreview?.matched)
              }
              onClick={handleSubmitAndNext}
              className="col-span-2 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-black flex items-center justify-center gap-2 shadow-sm disabled:opacity-40 cursor-pointer"
            >
              {isSending ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Send className="w-4 h-4" />
              )}
              <span>送信して次へ</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
