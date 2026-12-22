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
  ActiveModelDiagnostics,
  HandwritingRecognitionResult,
  RESAMPLE_N,
  buildRulingRows,
  extractLabeledCharSamplesFromWord,
  getActiveModelDiagnostics,
} from '../utils/handwritingRecognizer';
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
  const [penSettings, setPenSettings] = useState<PenSettings>(() => loadPenSettings());
  const [isSending, setIsSending] = useState(false);
  const [isFlushing, setIsFlushing] = useState(false);
  const [sessionCount, setSessionCount] = useState(0);
  const [totalCount, setTotalCount] = useState<number>(() => getLearnerContributedCount());
  const [pendingCount, setPendingCount] = useState<number>(() =>
    (auth.currentUser?.emailVerified ? getLearnerFirestoreQueueCount() : 0) +
    getLearnerPendingQueueCount()
  );
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const useFirestore = Boolean(auth.currentUser?.emailVerified);
  const dualWriteSheets = getFirestoreSyncPrefs().dualWriteSheets || !useFirestore;

  const computePendingCount = useCallback(() => {
    const fsActive = Boolean(auth.currentUser?.emailVerified);
    return (
      (fsActive ? getLearnerFirestoreQueueCount() : 0) +
      (getFirestoreSyncPrefs().dualWriteSheets || !fsActive ? getLearnerPendingQueueCount() : 0)
    );
  }, []);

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
    setNotice(null);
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
      setStrokes([]);
      setRecognition(null);
    },
    [mode, isMultiCharMode, textPool.length, singlePool.length, pickNextRandomChar]
  );

  const handleShuffleTarget = useCallback(() => {
    if (mode === 'random') {
      setRandomChar(prev => pickNextRandomChar(prev));
    } else if (isMultiCharMode && textPool.length > 0) {
      setTargetIdx(prev => pickRandomIndex(textPool.length, prev));
    } else if (singlePool.length > 0) {
      setTargetIdx(prev => pickRandomIndex(singlePool.length, prev));
    }
    setStrokes([]);
    setRecognition(null);
  }, [mode, isMultiCharMode, textPool.length, singlePool.length, pickNextRandomChar]);

  const handleSubmitAndNext = useCallback(async () => {
    const inkCount = strokes.filter(s => s.tool !== 'marker' && s.points.length > 0).length;
    if (inkCount === 0 || isSending || !targetText) return;
    setIsSending(true);
    setNotice(null);
    const submittedText = targetText;
    const strokesSnapshot = strokes;
    try {
      if (!isMultiCharMode) {
        const res = await submitLearnerSingleCharSample(submittedText, strokesSnapshot);
        if (!res.ok) {
          setNotice({ type: 'err', text: '手書きデータの特徴抽出に失敗しました。もう一度書いてください。' });
          return;
        }
        setSessionCount(prev => prev + 1);
        setTotalCount(res.totalContributed);
        const fsActive = Boolean(auth.currentUser?.emailVerified);
        const fsRemaining = fsActive ? (res.firestoreRemaining ?? 0) : 0;
        const sheetsRemaining = res.sheetsEnabled !== false ? res.remaining : 0;
        setPendingCount(fsRemaining + sheetsRemaining);
        if (!fsActive) {
          setNotice({
            type: 'ok',
            text:
              sheetsRemaining === 0
                ? `「${submittedText}」をスプレッドシートへ送信しました（1画${RESAMPLE_N}点）`
                : `「${submittedText}」を送信待ちキューに追加しました（残り ${sheetsRemaining}件）`,
          });
        } else {
          const fsOk = fsRemaining === 0;
          const statusParts: string[] = [
            fsOk ? `Firestore保存済み（1画${RESAMPLE_N}点）` : `Firestore待機 ${fsRemaining}件`,
          ];
          if (res.sheetsEnabled) {
            statusParts.push(
              sheetsRemaining === 0 ? 'シート併用送信済み' : `シート待機 ${sheetsRemaining}件`
            );
          }
          setNotice({
            type: fsOk ? 'ok' : 'err',
            text: `「${submittedText}」: ${statusParts.join(' / ')}`,
          });
        }
        stepTarget(1);
      } else {
        const res = await submitLearnerWordSamples(strokesSnapshot, rulingRows, submittedText);
        if (!res.matched) {
          setNotice({
            type: 'err',
            text: `文字区切りが一致しないため未送信（認識 ${res.clusterCount}文字 / 想定 ${res.expectedCount}文字）。文字どうしの間隔を少し空けて書き直すか、スキップしてください。`,
          });
          return;
        }
        setSessionCount(prev => prev + res.extractedCount);
        setTotalCount(res.totalContributed);
        const fsActive = Boolean(auth.currentUser?.emailVerified);
        const fsRemaining = fsActive ? (res.firestoreRemaining ?? 0) : 0;
        const sheetsRemaining = res.sheetsEnabled !== false ? res.remaining : 0;
        setPendingCount(fsRemaining + sheetsRemaining);
        if (!fsActive) {
          setNotice({
            type: 'ok',
            text:
              sheetsRemaining === 0
                ? `「${submittedText}」から ${res.extractedCount}文字をスプレッドシートへ送信しました`
                : `「${submittedText}」から ${res.extractedCount}文字を送信待ちに追加しました（残り ${sheetsRemaining}件）`,
          });
        } else {
          const fsOk = fsRemaining === 0;
          const statusParts: string[] = [
            fsOk
              ? `Firestoreへ ${res.extractedCount}文字保存済み`
              : `Firestore待機 ${fsRemaining}件`,
          ];
          if (res.sheetsEnabled) {
            statusParts.push(
              sheetsRemaining === 0 ? 'シート併用送信済み' : `シート待機 ${sheetsRemaining}件`
            );
          }
          setNotice({
            type: fsOk ? 'ok' : 'err',
            text: `「${submittedText}」: ${statusParts.join(' / ')}`,
          });
        }
        stepTarget(1);
      }
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : '送信に失敗しました',
      });
    } finally {
      setIsSending(false);
    }
  }, [strokes, isSending, targetText, isMultiCharMode, rulingRows, stepTarget]);

  const handleManualFlush = useCallback(async () => {
    if (isFlushing) return;
    setIsFlushing(true);
    try {
      const fsActive = Boolean(auth.currentUser?.emailVerified);
      const fsRes = fsActive
        ? await flushLearnerFirestoreQueue()
        : { sent: 0, remaining: 0 };
      const useSheets = getFirestoreSyncPrefs().dualWriteSheets || !fsActive;
      const sheetsRes = useSheets
        ? await flushLearnerSampleQueue()
        : { sent: 0, remaining: 0 };
      const totalRemaining = fsRes.remaining + sheetsRes.remaining;
      const totalSent = fsRes.sent + (useSheets ? sheetsRes.sent : 0);
      setTotalCount(getLearnerContributedCount());
      setPendingCount(totalRemaining);
      setNotice({
        type: totalRemaining === 0 ? 'ok' : 'err',
        text:
          totalRemaining === 0
            ? `待機データ ${totalSent}件をすべて送信しました`
            : fsActive
            ? `Firestore残り ${fsRes.remaining}件${
                useSheets ? ` / シート残り ${sheetsRes.remaining}件` : ''
              }（次回再試行します）`
            : `${sheetsRes.sent}件送信（残り ${sheetsRes.remaining}件は次回再試行します）`,
      });
    } finally {
      setIsFlushing(false);
    }
  }, [isFlushing]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const [modelDiag, setModelDiag] = useState<ActiveModelDiagnostics>(() =>
    getActiveModelDiagnostics()
  );

  useEffect(() => {
    const syncDiag = () => setModelDiag(getActiveModelDiagnostics());
    if (isOpen) syncDiag();
    window.addEventListener('leapest-hw-model-updated', syncDiag);
    return () => window.removeEventListener('leapest-hw-model-updated', syncDiag);
  }, [isOpen]);

  if (!isOpen) return null;

  const inkStrokeCount = strokes.filter(s => s.tool !== 'marker' && s.points.length > 0).length;
  const firstChar = recognition?.chars?.[0] || null;
  const recMatchesTarget = !isMultiCharMode && firstChar && firstChar.char === targetText;
  const recCaseInsensitiveMatch =
    !isMultiCharMode &&
    firstChar &&
    firstChar.char.toLowerCase() === targetText.toLowerCase();

  const normalizedTargetLetters = targetText.replace(/[^a-zA-Z]/g, '').toLowerCase();
  const normalizedRecLetters = (recognition?.text || '').replace(/[^a-zA-Z]/g, '').toLowerCase();
  const wordRecExactMatch =
    isMultiCharMode &&
    normalizedTargetLetters.length > 0 &&
    normalizedRecLetters === normalizedTargetLetters;

  const singleTabs: Array<{ id: CollectMode; label: string; count?: number }> = [
    { id: 'lower', label: 'a–z' },
    { id: 'upper', label: 'A–Z' },
    { id: 'confusable', label: '誤認しやすい文字' },
    { id: 'random', label: 'ランダム' },
  ];
  const multiTabs: Array<{ id: CollectMode; label: string; count?: number }> = [
    { id: 'leap_words', label: 'Leap単語', count: wordEntries.length },
    { id: 'idioms_syntax', label: '熟語・構文', count: idiomSyntaxEntries.length },
    { id: 'examples', label: '暗記例文', count: exampleEntries.length },
  ];
  const selectMode = (next: CollectMode) => {
    setMode(next);
    setTargetIdx(0);
    if (next === 'random') setRandomChar(pickNextRandomChar());
    setStrokes([]);
    setRecognition(null);
    setNotice(null);
  };
  const sourceLabel =
    modelDiag.source === 'firestore'
      ? 'Firebase'
      : modelDiag.source === 'sheets'
      ? 'スプレッドシート'
      : modelDiag.source === 'local'
      ? '端末キャッシュ'
      : '未読み込み';

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="learner-hw-collect-title"
    >
      <div className="w-full max-w-4xl rounded-3xl bg-[#FAF8FE] dark:bg-[#161024] border border-[#DFD2F2] dark:border-purple-800/70 shadow-2xl overflow-hidden my-auto">
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-[#EAE0F6] dark:border-purple-800/60 bg-white dark:bg-[#1D1531] flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2
              id="learner-hw-collect-title"
              className="text-sm sm:text-base font-extrabold text-[#1F1432] dark:text-purple-50 truncate"
            >
              手書きデータ収集
            </h2>
            <p className="text-[11px] text-[#6E5B8C] dark:text-purple-300/80 truncate tabular-nums">
              判定モデル: {sourceLabel}（{modelDiag.charCount}種 / {modelDiag.prototypeCount}個）・1画{RESAMPLE_N}点
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl border border-[#DFD2F2] dark:border-purple-700 text-[#4B3A69] dark:text-purple-200 hover:bg-purple-50 dark:hover:bg-purple-900/40 cursor-pointer shrink-0"
            aria-label="閉じる"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 sm:p-5 space-y-3.5 max-h-[85vh] overflow-y-auto">
          {/* Consolidated 2-Level Mode Selector & Stats */}
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex p-0.5 rounded-xl bg-[#EFE8F8] dark:bg-[#24193D] border border-[#E2D6F2] dark:border-purple-800/60">
                <button
                  type="button"
                  onClick={() => {
                    if (isMultiCharMode) selectMode('lower');
                  }}
                  className={`px-3 py-1.5 rounded-[10px] text-xs font-bold cursor-pointer transition whitespace-nowrap ${
                    !isMultiCharMode
                      ? 'bg-white dark:bg-purple-600 text-[#1F1432] dark:text-white shadow-xs'
                      : 'text-[#5D4B7A] dark:text-purple-200/75'
                  }`}
                >
                  1文字練習
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!isMultiCharMode) selectMode('leap_words');
                  }}
                  className={`px-3 py-1.5 rounded-[10px] text-xs font-bold cursor-pointer transition whitespace-nowrap ${
                    isMultiCharMode
                      ? 'bg-white dark:bg-purple-600 text-[#1F1432] dark:text-white shadow-xs'
                      : 'text-[#5D4B7A] dark:text-purple-200/75'
                  }`}
                >
                  単語・熟語・例文
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-1">
                {(!isMultiCharMode ? singleTabs : multiTabs).map(tab => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => selectMode(tab.id)}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer transition whitespace-nowrap ${
                      mode === tab.id
                        ? 'bg-[#2A1B47] dark:bg-purple-500 text-white'
                        : 'text-[#554272] dark:text-purple-200/80 hover:bg-purple-100/70 dark:hover:bg-purple-900/40'
                    }`}
                  >
                    {tab.label}
                    {'count' in tab && tab.count > 0 ? ` (${tab.count})` : ''}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-2 text-[11px] font-bold tabular-nums text-[#4B3A69] dark:text-purple-200">
              <span>今回 {sessionCount}文字</span>
              <span className="opacity-35">|</span>
              <span className="text-emerald-700 dark:text-emerald-300">累計 {totalCount}文字</span>
              {pendingCount > 0 && (
                <button
                  type="button"
                  disabled={isFlushing}
                  onClick={handleManualFlush}
                  className="px-2 py-1 rounded-lg bg-amber-100 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-200 text-[10px] font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                >
                  <Upload className="w-3 h-3" />
                  <span>未送信 {pendingCount}件</span>
                </button>
              )}
            </div>
          </div>

          {isMultiCharMode && textPool.length === 0 ? (
            <div className="rounded-2xl border border-amber-300/70 bg-amber-50 dark:bg-amber-950/35 px-4 py-6 text-center text-xs sm:text-sm font-bold text-amber-800 dark:text-amber-200">
              このカテゴリのデータがまだ読み込まれていません。ホームで同期してからお試しください。
            </div>
          ) : (
            <>
              {/* Target Display Bar */}
              <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 rounded-2xl bg-white dark:bg-[#23193A] border border-purple-200/80 dark:border-purple-800/60 px-4 py-3">
                {!isMultiCharMode ? (
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-16 h-16 rounded-2xl bg-purple-50 dark:bg-[#19122B] border-2 border-purple-300 dark:border-purple-700 flex items-center justify-center text-4xl font-extrabold text-[#241738] dark:text-purple-50 font-sans shrink-0">
                      {targetText}
                    </div>
                    <div>
                      <div className="text-sm font-extrabold text-[#241738] dark:text-purple-50">
                        「{targetText}」を書いてください
                      </div>
                      <div className="text-[11px] text-[#6E5B8C] dark:text-purple-300/80">
                        {mode === 'random'
                          ? 'ランダム出題中'
                          : `${(targetIdx % singlePool.length) + 1} / ${singlePool.length} 文字目`}
                        ・{targetText === targetText.toUpperCase() ? '大文字' : '小文字'}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold text-[#6E5B8C] dark:text-purple-300/85">
                      <span>{currentEntry?.tag}</span>
                      <span>
                        ({(targetIdx % textPool.length) + 1} / {textPool.length})
                      </span>
                      <span>・想定英字 {countAsciiLetters(targetText)}文字</span>
                    </div>
                    <div className="text-lg sm:text-xl font-extrabold text-[#241738] dark:text-purple-50 font-sans break-words leading-snug">
                      {targetText}
                    </div>
                    {currentEntry?.meaning && (
                      <div className="text-xs text-[#5D4B7A] dark:text-purple-200/85 line-clamp-2">
                        {currentEntry.meaning}
                      </div>
                    )}
                  </div>
                )}

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={handleShuffleTarget}
                    className="px-2.5 py-2 rounded-xl border border-purple-300 dark:border-purple-700 bg-purple-50/60 dark:bg-[#19122B] text-xs font-bold text-[#3D2B5A] dark:text-purple-200 flex items-center gap-1 cursor-pointer"
                    title="ランダムに出題"
                  >
                    <Shuffle className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">ランダム</span>
                  </button>
                  {mode !== 'random' && (
                    <>
                      <button
                        type="button"
                        onClick={() => stepTarget(-1)}
                        className="p-2 rounded-xl border border-purple-300 dark:border-purple-700 bg-purple-50/60 dark:bg-[#19122B] text-[#3D2B5A] dark:text-purple-200 cursor-pointer"
                        aria-label="前へ"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => stepTarget(1)}
                        className="p-2 rounded-xl border border-purple-300 dark:border-purple-700 bg-purple-50/60 dark:bg-[#19122B] text-[#3D2B5A] dark:text-purple-200 cursor-pointer"
                        aria-label="次へ"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </>
                  )}
                </div>
              </div>

              {/* Large 4-Line Handwriting Pad */}
              <HandwritingPad
                key={`collect-${mode}-${currentEntry?.id ?? targetText}`}
                strokes={strokes}
                onStrokesChange={setStrokes}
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
                    ? '4本線の上に1文字ずつ少し間隔を空けて書いてください（活字体推奨）'
                    : `4本線の上に「${targetText}」を1文字だけ書いてください`
                }
              />

              {/* Live Recognition & Segmentation Readout */}
              <div
                className={`rounded-xl border px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs ${
                  !recognition || !recognition.hasStrokes
                    ? 'border-purple-200/70 dark:border-purple-800/50 bg-white/70 dark:bg-[#23193A]/70 text-[#6E5B8C] dark:text-purple-300/80'
                    : (!isMultiCharMode ? recMatchesTarget : wordRecExactMatch)
                    ? 'border-emerald-400/80 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200'
                    : (!isMultiCharMode ? recCaseInsensitiveMatch : wordSegPreview?.matched)
                    ? 'border-amber-400/80 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200'
                    : 'border-rose-300/80 bg-rose-50 dark:bg-rose-950/35 text-rose-800 dark:text-rose-200'
                }`}
              >
                {!recognition || !recognition.hasStrokes ? (
                  <span>
                    現在の判定: 文字を書くとリアルタイムで判定結果
                    {isMultiCharMode ? 'と区切り文字数' : ''}が表示されます
                  </span>
                ) : !isMultiCharMode ? (
                  <>
                    <div className="font-bold flex items-center gap-2">
                      <span>
                        現在の判定:{' '}
                        <strong className="font-mono text-sm">
                          「{recognition.text || '?'}」
                        </strong>
                      </span>
                      {firstChar && (
                        <span className="text-[11px] font-mono opacity-85">
                          ({Math.round(firstChar.confidence * 100)}%)
                        </span>
                      )}
                      <span className="text-[10px] font-bold">
                        {recMatchesTarget
                          ? '完全一致'
                          : recCaseInsensitiveMatch
                          ? '大/小文字違い'
                          : '誤判定（送信して学習に活用できます）'}
                      </span>
                    </div>
                    {firstChar && firstChar.candidates.length > 0 && (
                      <div className="flex items-center gap-1.5 text-[10px] font-mono opacity-90">
                        {firstChar.candidates.slice(0, 3).map((c, idx) => (
                          <span
                            key={`${c.char}-${idx}`}
                            className="px-1.5 py-0.5 rounded bg-black/5 dark:bg-white/10"
                          >
                            {c.char}:{Math.round(c.score * 100)}%
                          </span>
                        ))}
                      </div>
                    )}
                  </>
                ) : (
                  <>
                    <div className="font-bold flex flex-wrap items-center gap-2">
                      <span>
                        現在の判定:{' '}
                        <strong className="font-mono text-sm">
                          「{recognition.text || '?'}」
                        </strong>
                      </span>
                      {wordSegPreview && (
                        <span
                          className={`text-[11px] font-mono font-bold px-2 py-0.5 rounded-lg ${
                            wordSegPreview.matched
                              ? 'bg-emerald-600/15 text-emerald-800 dark:text-emerald-200'
                              : 'bg-rose-600/15 text-rose-800 dark:text-rose-200'
                          }`}
                        >
                          区切り: {wordSegPreview.clusterCount} / {wordSegPreview.expectedCount}文字
                          {wordSegPreview.matched ? ' (送信OK)' : ' (不一致)'}
                        </span>
                      )}
                    </div>
                    {isMultiCharMode && wordSegPreview && !wordSegPreview.matched && (
                      <span className="text-[11px] font-bold">
                        1文字ずつ少し離して書くと送信できます
                      </span>
                    )}
                  </>
                )}
              </div>

              {/* Inline Upload Notice */}
              {notice && (
                <div
                  className={`rounded-xl px-3 py-2 text-xs font-bold flex items-center gap-2 border ${
                    notice.type === 'ok'
                      ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800/60 text-emerald-700 dark:text-emerald-200'
                      : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800/60 text-rose-700 dark:text-rose-200'
                  }`}
                >
                  {notice.type === 'ok' ? (
                    <Check className="w-4 h-4 shrink-0" />
                  ) : (
                    <AlertCircle className="w-4 h-4 shrink-0" />
                  )}
                  <span>{notice.text}</span>
                </div>
              )}

              {/* Action Buttons */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <span className="text-[11px] font-bold text-[#6E5B8C] dark:text-purple-300/80">
                  {inkStrokeCount}画
                  {isMultiCharMode ? ` · ${rowCount}行表示` : ''}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setStrokes([]);
                      setRecognition(null);
                      setNotice(null);
                    }}
                    className="px-3.5 py-2.5 rounded-xl border border-purple-300 dark:border-purple-700 bg-white dark:bg-[#23193A] text-xs font-bold text-[#4B3A69] dark:text-purple-200 cursor-pointer"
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
                    className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-extrabold flex items-center gap-1.5 shadow-sm disabled:opacity-40 cursor-pointer"
                  >
                    {isSending ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Send className="w-4 h-4" />
                    )}
                    <span>
                      {useFirestore
                        ? dualWriteSheets
                          ? 'Firestore・シートへ送信して次へ'
                          : 'Firestoreへ送信して次へ'
                        : 'シートへ送信して次へ'}
                    </span>
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
