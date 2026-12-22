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
  loadPenSettings,
  savePenSettings,
} from '../utils/handwritingStorage';
import { HandwritingRecognitionResult } from '../utils/handwritingRecognizer';
import { ALPHABET_ALL, ALPHABET_LOWER, ALPHABET_UPPER } from '../utils/handwritingTrainer';
import {
  flushLearnerSampleQueue,
  getLearnerContributedCount,
  getLearnerPendingQueueCount,
  submitLearnerSingleCharSample,
} from '../utils/handwritingSheets';
import {
  flushLearnerFirestoreQueue,
  getFirestoreSyncPrefs,
  getLearnerFirestoreQueueCount,
} from '../utils/handwritingFirestore';
import { RESAMPLE_N } from '../utils/handwritingRecognizer';
import { auth } from '../firebase';

type CollectMode = 'lower' | 'upper' | 'confusable' | 'random';

const CONFUSABLE_CHARS = [
  'a', 'e', 'o', 'c', 'b', 'd', 'p', 'q', 'g',
  'i', 'j', 'l', 'I', 'n', 'm', 'h', 'r', 'u', 'v', 'w',
  't', 'f', 's', 'S', 'z', 'Z', 'k', 'K', 'y', 'Y',
];

function getPool(mode: CollectMode): string[] {
  if (mode === 'lower') return ALPHABET_LOWER;
  if (mode === 'upper') return ALPHABET_UPPER;
  if (mode === 'confusable') return CONFUSABLE_CHARS;
  return ALPHABET_ALL;
}

interface LearnerHandwritingCollectModalProps {
  isOpen: boolean;
  onClose: () => void;
  isDark: boolean;
  initialChar?: string;
}

export const LearnerHandwritingCollectModal: React.FC<LearnerHandwritingCollectModalProps> = ({
  isOpen,
  onClose,
  isDark,
  initialChar,
}) => {
  const [mode, setMode] = useState<CollectMode>('lower');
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

  useEffect(() => {
    if (!isOpen) return;
    setTotalCount(getLearnerContributedCount());
    setPendingCount(computePendingCount());
    setNotice(null);
    if (initialChar && initialChar.length === 1) {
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
  }, [isOpen, initialChar, computePendingCount]);

  const pool = useMemo(() => getPool(mode), [mode]);
  const targetChar = mode === 'random' ? randomChar : pool[targetIdx % pool.length] || 'a';

  const handlePenSettingsChange = useCallback((next: PenSettings) => {
    setPenSettings(next);
    savePenSettings(next);
  }, []);

  const pickNextRandom = useCallback((avoid?: string) => {
    const candidates = avoid ? ALPHABET_ALL.filter(c => c !== avoid) : ALPHABET_ALL;
    return candidates[Math.floor(Math.random() * candidates.length)] || 'a';
  }, []);

  const stepTarget = useCallback(
    (delta: number) => {
      if (mode === 'random') {
        setRandomChar(prev => pickNextRandom(prev));
      } else {
        setTargetIdx(prev => (prev + delta + pool.length) % pool.length);
      }
      setStrokes([]);
      setRecognition(null);
    },
    [mode, pool.length, pickNextRandom]
  );

  const handleSubmitAndNext = useCallback(async () => {
    const inkCount = strokes.filter(s => s.tool !== 'marker' && s.points.length > 0).length;
    if (inkCount === 0 || isSending) return;
    setIsSending(true);
    setNotice(null);
    const submittedChar = targetChar;
    const strokesSnapshot = strokes;
    try {
      const res = await submitLearnerSingleCharSample(submittedChar, strokesSnapshot);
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
              ? `「${submittedChar}」をスプレッドシートへ送信しました（1画${RESAMPLE_N}点）`
              : `「${submittedChar}」を送信待ちキューに追加しました（残り ${sheetsRemaining}件）`,
        });
      } else {
        const fsOk = fsRemaining === 0;
        const statusParts: string[] = [
          fsOk
            ? `Firestore保存済み（1画${RESAMPLE_N}点）`
            : `Firestore待機 ${fsRemaining}件`,
        ];
        if (res.sheetsEnabled) {
          statusParts.push(
            sheetsRemaining === 0
              ? 'シート併用送信済み'
              : `シート待機 ${sheetsRemaining}件`
          );
        }
        setNotice({
          type: fsOk ? 'ok' : 'err',
          text: `「${submittedChar}」: ${statusParts.join(' / ')}`,
        });
      }
      stepTarget(1);
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : '送信に失敗しました',
      });
    } finally {
      setIsSending(false);
    }
  }, [strokes, isSending, targetChar, stepTarget]);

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

  if (!isOpen) return null;

  const inkStrokeCount = strokes.filter(s => s.tool !== 'marker' && s.points.length > 0).length;
  const firstChar = recognition?.chars?.[0] || null;
  const recMatchesTarget =
    firstChar && firstChar.char === targetChar;
  const recCaseInsensitiveMatch =
    firstChar && firstChar.char.toLowerCase() === targetChar.toLowerCase();

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="learner-hw-collect-title"
    >
      <div className="w-full max-w-2xl rounded-3xl bg-[#FAF7FF] dark:bg-[#19122B] border border-[#C9A45C]/60 dark:border-purple-800/70 shadow-2xl overflow-hidden my-auto">
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-purple-200/80 dark:border-purple-800/60 bg-white/90 dark:bg-[#211738] flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2
              id="learner-hw-collect-title"
              className="text-sm sm:text-base font-extrabold text-[#241738] dark:text-purple-50 truncate"
            >
              手書きデータ協力（1画{RESAMPLE_N}点・{useFirestore ? `Firestore${dualWriteSheets ? '＋シート併用' : ''}` : 'スプレッドシートへ送信'}）
            </h2>
            <p className="text-[11px] text-[#6E5B8C] dark:text-purple-300/80 truncate">
              {useFirestore
                ? `書いた1文字を1画${RESAMPLE_N}点の高精度データでFirebase Firestoreへ保存${dualWriteSheets ? '（スプレッドシートにも併用送信）' : ''}し、認識精度向上に反映します`
                : `書いた1文字を1画${RESAMPLE_N}点の高精度データで専用スプレッドシートへ自動送信し、認識精度向上に反映します`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl border border-purple-200 dark:border-purple-700 text-[#4B3A69] dark:text-purple-200 hover:bg-purple-50 dark:hover:bg-purple-900/40 cursor-pointer shrink-0"
            aria-label="閉じる"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 sm:p-5 space-y-3.5">
          {/* Stats & Mode Tabs */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'lower', label: '小文字 (a–z)' },
                  { id: 'upper', label: '大文字 (A–Z)' },
                  { id: 'confusable', label: '誤認しやすい文字' },
                  { id: 'random', label: 'ランダム' },
                ] as const
              ).map(tab => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setMode(tab.id);
                    setTargetIdx(0);
                    if (tab.id === 'random') setRandomChar(pickNextRandom());
                    setStrokes([]);
                    setRecognition(null);
                  }}
                  className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-bold cursor-pointer transition ${
                    mode === tab.id
                      ? 'bg-purple-600 border-purple-600 text-white'
                      : 'bg-white dark:bg-[#23193A] border-purple-200 dark:border-purple-800/60 text-[#4B3A69] dark:text-purple-200 hover:border-purple-400'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2 text-[11px] font-bold tabular-nums text-[#4B3A69] dark:text-purple-200">
              <span>今回 {sessionCount}文字</span>
              <span className="opacity-40">|</span>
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

          {/* Target Character Bar */}
          <div className="flex items-center justify-between gap-3 rounded-2xl bg-white dark:bg-[#23193A] border border-purple-200/80 dark:border-purple-800/60 px-3.5 py-2.5">
            <div className="flex items-center gap-3">
              <div className="w-14 h-14 rounded-2xl bg-purple-50 dark:bg-[#19122B] border-2 border-purple-300 dark:border-purple-700 flex items-center justify-center text-4xl font-extrabold text-[#241738] dark:text-purple-50 font-sans">
                {targetChar}
              </div>
              <div>
                <div className="text-sm font-extrabold text-[#241738] dark:text-purple-50">
                  「{targetChar}」を書いてください
                </div>
                <div className="text-[11px] text-[#6E5B8C] dark:text-purple-300/80">
                  {mode === 'random'
                    ? 'ランダム出題中'
                    : `${(targetIdx % pool.length) + 1} / ${pool.length} 文字目`}
                  ・{targetChar === targetChar.toUpperCase() ? '大文字' : '小文字'}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              {mode === 'random' ? (
                <button
                  type="button"
                  onClick={() => stepTarget(1)}
                  className="px-3 py-2 rounded-xl border border-purple-300 dark:border-purple-700 bg-purple-50/60 dark:bg-[#19122B] text-xs font-bold text-[#3D2B5A] dark:text-purple-200 flex items-center gap-1 cursor-pointer"
                >
                  <Shuffle className="w-3.5 h-3.5" />
                  <span>別の文字</span>
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => stepTarget(-1)}
                    className="p-2 rounded-xl border border-purple-300 dark:border-purple-700 bg-purple-50/60 dark:bg-[#19122B] text-[#3D2B5A] dark:text-purple-200 cursor-pointer"
                    aria-label="前の文字"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => stepTarget(1)}
                    className="p-2 rounded-xl border border-purple-300 dark:border-purple-700 bg-purple-50/60 dark:bg-[#19122B] text-[#3D2B5A] dark:text-purple-200 cursor-pointer"
                    aria-label="次の文字"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </>
              )}
            </div>
          </div>

          {/* 4-Line Handwriting Pad */}
          <HandwritingPad
            strokes={strokes}
            onStrokesChange={setStrokes}
            penSettings={penSettings}
            onPenSettingsChange={handlePenSettingsChange}
            isDark={isDark}
            rowCount={1}
            ghostText={targetChar}
            showToolbar
            compactToolbar
            showGhostToggle
            onRecognized={setRecognition}
            placeholder={`4本線の上に「${targetChar}」を1文字だけ書いてください`}
          />

          {/* Live Recognition Readout (for dev debugging) */}
          <div
            className={`rounded-xl border px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs ${
              !recognition || !recognition.hasStrokes
                ? 'border-purple-200/70 dark:border-purple-800/50 bg-white/70 dark:bg-[#23193A]/70 text-[#6E5B8C] dark:text-purple-300/80'
                : recMatchesTarget
                ? 'border-emerald-400/80 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200'
                : recCaseInsensitiveMatch
                ? 'border-amber-400/80 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200'
                : 'border-rose-300/80 bg-rose-50 dark:bg-rose-950/35 text-rose-800 dark:text-rose-200'
            }`}
          >
            {!recognition || !recognition.hasStrokes ? (
              <span>現在の判定: 文字を書くとリアルタイムで判定結果が表示されます</span>
            ) : (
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
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setStrokes([]);
                  setRecognition(null);
                }}
                className="px-3.5 py-2.5 rounded-xl border border-purple-300 dark:border-purple-700 bg-white dark:bg-[#23193A] text-xs font-bold text-[#4B3A69] dark:text-purple-200 cursor-pointer"
              >
                書き直す
              </button>
              <button
                type="button"
                disabled={isSending || inkStrokeCount === 0}
                onClick={handleSubmitAndNext}
                className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-extrabold flex items-center gap-1.5 shadow-sm disabled:opacity-40 cursor-pointer"
              >
                {isSending ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
                <span>{useFirestore ? (dualWriteSheets ? 'Firestore・シートへ送信して次へ' : 'Firestoreへ送信して次へ') : 'シートへ送信して次へ'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
