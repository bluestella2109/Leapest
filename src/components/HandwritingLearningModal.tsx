import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  X,
  Brain,
  Trash2,
  Check,
  Loader2,
  Sparkles,
  ArrowRight,
  RotateCcw,
  AlertCircle,
} from 'lucide-react';
import { PenSettings, HandwritingStroke } from '../utils/handwritingStorage';
import {
  HandwritingTrainingSample,
  HandwritingCorrectionPair,
  loadTrainingSamples,
  loadCorrectionPairs,
  isTrainingEnabled,
  setTrainingEnabled,
  saveTrainingSampleFromStrokes,
  deleteTrainingSample,
  deleteCorrectionPair,
  clearAllTrainingData,
  selectRelevantTrainingContext,
  subscribeHandwritingTraining,
} from '../utils/handwritingTraining';
import {
  preprocessHandwritingToJpeg,
  requestHandwritingRecognition,
  isAbortLikeError,
  isHandwritingAnswerMatch,
  HandwritingRecognitionResult,
} from '../utils/handwritingRecognition';
import { HandwritingPad } from './HandwritingPad';

const QUICK_CONFUSABLE_CHARS = [
  'a', 'o', 'e', 'c',
  'r', 'v', 'n', 'm', 'u',
  'i', 'l', 't', 'f',
  'g', 'q', 'y', 'b', 'd', 'p',
];

export interface HandwritingLearningModalProps {
  open: boolean;
  onClose: () => void;
  penSettings: PenSettings;
  isDark: boolean;
  initialTargetWord?: string;
}

export const HandwritingLearningModal: React.FC<HandwritingLearningModalProps> = ({
  open,
  onClose,
  penSettings,
  isDark,
  initialTargetWord = '',
}) => {
  const [activeTab, setActiveTab] = useState<'train' | 'library'>('train');
  const [targetLabel, setTargetLabel] = useState<string>(initialTargetWord || 'r');
  const [trainStrokes, setTrainStrokes] = useState<HandwritingStroke[]>([]);
  const [samples, setSamples] = useState<HandwritingTrainingSample[]>([]);
  const [corrections, setCorrections] = useState<HandwritingCorrectionPair[]>([]);
  const [enabled, setEnabled] = useState<boolean>(true);
  const [toast, setToast] = useState<string | null>(null);
  const [confirmClearAll, setConfirmClearAll] = useState<boolean>(false);

  const [testing, setTesting] = useState<boolean>(false);
  const [testResult, setTestResult] = useState<HandwritingRecognitionResult | null>(null);
  const [testError, setTestError] = useState<string | null>(null);
  const testAbortRef = useRef<AbortController | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const refreshData = useCallback(() => {
    setSamples(loadTrainingSamples().sort((a, b) => b.createdAt - a.createdAt));
    setCorrections(loadCorrectionPairs().sort((a, b) => b.updatedAt - a.updatedAt));
    setEnabled(isTrainingEnabled());
  }, []);

  useEffect(() => {
    if (!open) return;
    refreshData();
    if (initialTargetWord) {
      setTargetLabel(initialTargetWord);
    }
    setActiveTab('train');
    setConfirmClearAll(false);
    setTestResult(null);
    setTestError(null);
    return subscribeHandwritingTraining(refreshData);
  }, [open, initialTargetWord, refreshData]);

  useEffect(() => {
    return () => {
      testAbortRef.current?.abort();
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  const showToast = (msg: string) => {
    setToast(msg);
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2200);
  };

  if (!open) return null;

  const handleSaveSample = () => {
    const clean = targetLabel.trim();
    if (!clean || trainStrokes.length === 0) return;
    const saved = saveTrainingSampleFromStrokes(clean, trainStrokes);
    if (!saved) {
      showToast('有効なストロークを描いてください');
      return;
    }
    setTrainStrokes([]);
    setTestResult(null);
    setTestError(null);
    showToast(`「${clean}」の筆跡を学習しました`);
  };

  const handleRunTest = async () => {
    if (trainStrokes.length === 0) return;
    testAbortRef.current?.abort();
    const controller = new AbortController();
    testAbortRef.current = controller;

    const img = preprocessHandwritingToJpeg(trainStrokes);
    if (!img) return;

    setTesting(true);
    setTestError(null);
    setTestResult(null);

    try {
      const trainingCtx = selectRelevantTrainingContext(trainStrokes);
      const res = await requestHandwritingRecognition(img, controller.signal, trainingCtx);
      if (controller.signal.aborted) return;
      setTestResult(res);
    } catch (err: unknown) {
      if (isAbortLikeError(err, controller.signal)) return;
      setTestError(err instanceof Error ? err.message : 'テスト認識に失敗しました');
    } finally {
      if (!controller.signal.aborted) {
        setTesting(false);
      }
    }
  };

  const totalCount = samples.length + corrections.length;

  return (
    <div
      className="fixed inset-0 z-[95] flex items-center justify-center p-3 sm:p-5 bg-[#120A20]/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="手書き学習モード"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[90dvh] rounded-3xl border border-[#C9A45C]/55 dark:border-purple-700/70 bg-[#FCF9FF] dark:bg-[#191227] shadow-2xl flex flex-col overflow-hidden animate-hw-result-pop"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-purple-200/70 dark:border-purple-800/60 bg-white/85 dark:bg-[#201633]/90 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-2xl bg-purple-600 text-white flex items-center justify-center shrink-0 shadow-xs">
              <Brain className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-extrabold text-[#241738] dark:text-[#F7F3FF] truncate">
                手書き学習モード
              </h2>
              <p className="text-[11px] text-[#6D5B8A] dark:text-purple-300/80 truncate">
                あなたの文字の癖を記憶して認識精度を上げます（端末に保存）
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="閉じる"
            className="p-2 rounded-xl border border-purple-200 dark:border-purple-800 text-[#4B386B] dark:text-purple-200 hover:bg-purple-50 dark:hover:bg-[#2B1F44] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tabs & Enabled Toggle */}
        <div className="px-4 sm:px-5 py-2.5 border-b border-purple-100 dark:border-purple-900/50 flex flex-wrap items-center justify-between gap-2 bg-purple-50/45 dark:bg-[#160F24]">
          <div className="inline-flex rounded-xl border border-purple-200 dark:border-purple-800 bg-white dark:bg-[#221836] p-0.5">
            <button
              type="button"
              onClick={() => setActiveTab('train')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                activeTab === 'train'
                  ? 'bg-purple-600 text-white shadow-xs'
                  : 'text-[#5D4B7A] dark:text-purple-200 hover:bg-purple-50 dark:hover:bg-[#2C1F47]'
              }`}
            >
              筆跡を教える
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('library')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer flex items-center gap-1.5 ${
                activeTab === 'library'
                  ? 'bg-purple-600 text-white shadow-xs'
                  : 'text-[#5D4B7A] dark:text-purple-200 hover:bg-purple-50 dark:hover:bg-[#2C1F47]'
              }`}
            >
              <span>学習データ</span>
              <span
                className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono ${
                  activeTab === 'library'
                    ? 'bg-white/25 text-white'
                    : 'bg-purple-100 dark:bg-purple-900/60 text-purple-700 dark:text-purple-200'
                }`}
              >
                {totalCount}
              </span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              const next = !enabled;
              setTrainingEnabled(next);
              setEnabled(next);
            }}
            aria-pressed={enabled}
            className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold border flex items-center gap-1.5 transition cursor-pointer ${
              enabled
                ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-400 text-emerald-800 dark:text-emerald-200'
                : 'bg-white dark:bg-[#221836] border-purple-200 dark:border-purple-800 text-[#6D5B8A] dark:text-purple-300'
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full ${
                enabled ? 'bg-emerald-500' : 'bg-slate-400'
              }`}
            />
            <span>{enabled ? '認識に活用中' : '活用オフ'}</span>
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {toast && (
            <div className="rounded-xl border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/50 px-3 py-2 text-xs font-bold text-emerald-800 dark:text-emerald-200 flex items-center gap-2 animate-hw-result-pop">
              <Check className="w-4 h-4 shrink-0" />
              <span>{toast}</span>
            </div>
          )}

          {activeTab === 'train' ? (
            <div className="space-y-4">
              {/* Target Label Input */}
              <div className="space-y-2">
                <label
                  htmlFor="hw-train-label"
                  className="text-xs font-extrabold text-[#3D2B5A] dark:text-purple-100 block"
                >
                  覚えさせたい文字・単語
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id="hw-train-label"
                    type="text"
                    value={targetLabel}
                    onChange={e => setTargetLabel(e.target.value)}
                    placeholder="例: r, a, achieve, through"
                    maxLength={64}
                    className="flex-1 rounded-xl border border-purple-200 dark:border-purple-700 bg-white dark:bg-[#221836] px-3 py-2 text-sm font-mono font-bold text-[#241738] dark:text-[#F7F3FF] focus:outline-none focus:ring-2 focus:ring-purple-500"
                  />
                  {trainStrokes.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setTrainStrokes([]);
                        setTestResult(null);
                        setTestError(null);
                      }}
                      className="px-3 py-2 rounded-xl border border-purple-200 dark:border-purple-800 text-xs font-bold text-[#5D4B7A] dark:text-purple-200 hover:bg-purple-50 dark:hover:bg-[#2B1F44] flex items-center gap-1 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>消す</span>
                    </button>
                  )}
                </div>

                {/* Quick tricky letters */}
                <div className="flex flex-wrap items-center gap-1">
                  <span className="text-[10px] font-bold text-[#6D5B8A] dark:text-purple-300/70 mr-1">
                    誤認識しやすい文字:
                  </span>
                  {QUICK_CONFUSABLE_CHARS.map(ch => (
                    <button
                      key={ch}
                      type="button"
                      onClick={() => {
                        setTargetLabel(ch);
                        setTestResult(null);
                        setTestError(null);
                      }}
                      className={`w-7 h-7 rounded-lg font-mono text-xs font-bold border transition cursor-pointer ${
                        targetLabel === ch
                          ? 'bg-purple-600 text-white border-purple-600'
                          : 'bg-white dark:bg-[#221836] border-purple-200/80 dark:border-purple-800 text-[#3D2B5A] dark:text-purple-200 hover:border-purple-400'
                      }`}
                    >
                      {ch}
                    </button>
                  ))}
                </div>
              </div>

              {/* Training Canvas (auto-recognition off while writing sample) */}
              <HandwritingPad
                strokes={trainStrokes}
                onStrokesChange={setTrainStrokes}
                penSettings={{ ...penSettings, showGhostGuide: false, autoRecognize: false }}
                isDark={isDark}
                rowCount={2}
                ghostText={targetLabel.trim() || undefined}
                forceHideGhost={!targetLabel.trim()}
                showToolbar={false}
                enableRecognition={false}
                placeholder="ここにいつもの書き方で書いてください"
              />

              {/* Test Result Feedback */}
              {(testing || testResult || testError) && (
                <div
                  className={`rounded-xl border px-3 py-2 text-xs flex flex-wrap items-center gap-2 ${
                    testing
                      ? 'border-purple-300 dark:border-purple-700 bg-purple-50/70 dark:bg-purple-950/35 text-purple-800 dark:text-purple-200 animate-hw-frame-pulse'
                      : testError
                      ? 'border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-200'
                      : 'border-emerald-300 dark:border-emerald-800 bg-emerald-50/80 dark:bg-emerald-950/35 text-emerald-900 dark:text-emerald-100 animate-hw-result-pop'
                  }`}
                >
                  {testing ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span className="font-bold">学習データを使ってテスト認識中...</span>
                    </>
                  ) : testError ? (
                    <>
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      <span>{testError}</span>
                    </>
                  ) : testResult ? (
                    <>
                      <Sparkles className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                      <span className="font-bold">テスト結果:</span>
                      <span className="font-mono font-extrabold text-sm">
                        {testResult.recognizedWord || '（判別不可）'}
                      </span>
                      <span className="font-mono text-[10px] opacity-80">
                        {Math.round(testResult.confidence * 100)}%
                      </span>
                      {targetLabel.trim() &&
                        isHandwritingAnswerMatch(testResult.recognizedWord, targetLabel) && (
                          <span className="ml-auto px-2 py-0.5 rounded-md bg-emerald-600 text-white text-[10px] font-bold">
                            一致!
                          </span>
                        )}
                    </>
                  ) : null}
                </div>
              )}

              {/* Actions */}
              <div className="flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={trainStrokes.length === 0 || testing}
                  onClick={() => void handleRunTest()}
                  className="px-3.5 py-2.5 rounded-xl border border-purple-300 dark:border-purple-700 bg-white dark:bg-[#221836] hover:bg-purple-50 dark:hover:bg-[#2D2047] disabled:opacity-40 text-xs font-bold text-[#3D2B5A] dark:text-purple-100 flex items-center gap-1.5 transition cursor-pointer"
                >
                  {testing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                  <span>認識テスト</span>
                </button>
                <button
                  type="button"
                  disabled={trainStrokes.length === 0 || !targetLabel.trim()}
                  onClick={handleSaveSample}
                  className="px-4 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-500 disabled:opacity-40 text-white text-xs font-extrabold shadow-sm flex items-center gap-1.5 transition cursor-pointer"
                >
                  <Check className="w-4 h-4" />
                  <span>この筆跡を学習する</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              {/* Saved Handwriting Samples */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-extrabold text-[#3D2B5A] dark:text-purple-100">
                    登録済みの筆跡サンプル（{samples.length}件 / 最大40件）
                  </h3>
                  {totalCount > 0 && !confirmClearAll && (
                    <button
                      type="button"
                      onClick={() => setConfirmClearAll(true)}
                      className="text-[11px] font-bold text-rose-600 dark:text-rose-300 hover:underline cursor-pointer"
                    >
                      すべて削除
                    </button>
                  )}
                  {confirmClearAll && (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          clearAllTrainingData();
                          setConfirmClearAll(false);
                          showToast('学習データをリセットしました');
                        }}
                        className="px-2 py-1 rounded-lg bg-rose-600 text-white text-[10px] font-bold cursor-pointer"
                      >
                        本当に削除
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmClearAll(false)}
                        className="px-2 py-1 rounded-lg border border-purple-200 dark:border-purple-700 text-[10px] font-bold text-[#5D4B7A] dark:text-purple-200 cursor-pointer"
                      >
                        キャンセル
                      </button>
                    </div>
                  )}
                </div>

                {samples.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-purple-200 dark:border-purple-800 p-6 text-center text-xs text-[#6D5B8A] dark:text-purple-300/75">
                    まだ筆跡サンプルがありません。「筆跡を教える」タブや認識バーの「教える」から登録すると、自動的に認識へ活用されます。
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {samples.map(sample => (
                      <div
                        key={sample.id}
                        className="rounded-xl border border-purple-200/80 dark:border-purple-800/70 bg-white dark:bg-[#221836] p-2 flex flex-col gap-1.5 group"
                      >
                        <div className="relative h-14 rounded-lg bg-white border border-purple-100 flex items-center justify-center overflow-hidden p-1">
                          <img
                            src={`data:${sample.mimeType};base64,${sample.imageBase64}`}
                            alt={sample.label}
                            className="max-w-full max-h-full object-contain"
                          />
                          <button
                            type="button"
                            onClick={() => deleteTrainingSample(sample.id)}
                            title="削除"
                            aria-label={`${sample.label}を削除`}
                            className="absolute top-1 right-1 p-1 rounded-md bg-rose-600/90 text-white opacity-85 hover:opacity-100 cursor-pointer"
                          >
                            <Trash2 className="w-2.5 h-2.5" />
                          </button>
                        </div>
                        <div className="flex items-center justify-between gap-1 px-0.5">
                          <span className="font-mono font-extrabold text-xs text-[#241738] dark:text-[#F7F3FF] truncate">
                            {sample.label}
                          </span>
                          <span className="text-[9px] font-mono text-[#6D5B8A] dark:text-purple-300/70 shrink-0">
                            {sample.strokeCount}画
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Saved Correction Pairs */}
              <div className="space-y-2">
                <h3 className="text-xs font-extrabold text-[#3D2B5A] dark:text-purple-100">
                  誤認識の補正ルール（{corrections.length}件）
                </h3>
                {corrections.length === 0 ? (
                  <p className="text-[11px] text-[#6D5B8A] dark:text-purple-300/70">
                    認識結果バーの「教える」で正しい単語を登録すると、よくある誤認識パターンも自動で記憶します。
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {corrections.map((pair, idx) => (
                      <span
                        key={`${pair.from}-${pair.to}-${idx}`}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-purple-200 dark:border-purple-800 bg-white dark:bg-[#221836] text-[11px] font-mono"
                      >
                        <span className="text-rose-600 dark:text-rose-300 line-through">
                          {pair.from}
                        </span>
                        <ArrowRight className="w-3 h-3 text-[#8B7AA8]" />
                        <span className="font-bold text-emerald-700 dark:text-emerald-300">
                          {pair.to}
                        </span>
                        <button
                          type="button"
                          onClick={() => deleteCorrectionPair(pair.from, pair.to)}
                          aria-label="補正ルールを削除"
                          className="ml-0.5 text-[#8B7AA8] hover:text-rose-600 cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
