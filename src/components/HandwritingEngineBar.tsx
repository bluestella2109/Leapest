import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Loader2,
  AlertCircle,
  X,
  ScanText,
  RefreshCw,
} from 'lucide-react';
import {
  HW_MODEL_META,
  HwEngineState,
  HwInferencePhase,
  HwModelTier,
  HwRecognitionResult,
  engineDisplayLabel,
} from '../utils/handwritingTypes';
import {
  cancelHwModelDownload,
  getHwEngineState,
  setHwModelTier,
  startHwModelDownload,
  subscribeHwEngineState,
} from '../utils/handwritingEngine';

function formatMb(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0';
  return (bytes / (1024 * 1024)).toFixed(0);
}

export function useHwEngineState(): HwEngineState {
  const [state, setState] = useState<HwEngineState>(() => getHwEngineState());
  useEffect(() => subscribeHwEngineState(setState), []);
  return state;
}

interface HandwritingEngineBarProps {
  compact?: boolean;
  onRecognize?: () => void;
  recognizeLabel?: string;
  canRecognize?: boolean;
  isRecognizing?: boolean;
  phase?: HwInferencePhase;
}

export const HandwritingEngineBar: React.FC<HandwritingEngineBarProps> = ({
  compact = false,
  onRecognize,
  recognizeLabel = '読み取る',
  canRecognize = false,
  isRecognizing = false,
  phase = 'idle',
}) => {
  const state = useHwEngineState();
  const meta = HW_MODEL_META[state.tier];
  const isDownloading = state.status === 'downloading' || state.status === 'initializing';
  const isReady = state.status === 'ready';
  const isError = state.status === 'error';

  const phaseText =
    phase === 'preprocessing'
      ? '行を整形中...'
      : phase === 'recognizing'
      ? '文字を認識中...'
      : phase === 'rescoring'
      ? '語彙と照合中...'
      : recognizeLabel;

  const handleToggleTier = () => {
    if (isDownloading) return;
    const nextTier: HwModelTier = state.tier === 'base' ? 'small' : 'base';
    setHwModelTier(nextTier);
  };

  return (
    <div
      className={`rounded-2xl border border-purple-200/60 dark:border-purple-400/16 bg-[#FFFDF8]/95 dark:bg-[#1B142C]/95 ${
        compact ? 'px-3 py-2' : 'px-3.5 py-2.5'
      } space-y-2`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        {/* Status line — quiet inline text + icon (no static pill chrome) */}
        <div className="flex items-center gap-2 min-w-0 flex-1 text-xs">
          {isReady ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          ) : isDownloading ? (
            <Loader2 className="w-4 h-4 text-purple-600 dark:text-purple-300 animate-spin shrink-0" />
          ) : isError ? (
            <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
          ) : (
            <ScanText className="w-4 h-4 text-[#645785] dark:text-purple-300 shrink-0" />
          )}

          <div className="min-w-0 flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 leading-snug">
            <span className="font-bold text-[#1E1638] dark:text-purple-50 whitespace-nowrap">
              {meta.shortLabel}
            </span>
            <span className="text-[#8C7AA8] dark:text-purple-400/70">·</span>
            {isReady ? (
              <span className="text-emerald-700 dark:text-emerald-300 font-semibold">
                {state.device === 'webgpu' ? '端末内準備完了 (WebGPU)' : '端末内準備完了 (WASM)'}
              </span>
            ) : isDownloading ? (
              <span className="text-purple-700 dark:text-purple-200 font-semibold tabular-nums">
                {state.phaseLabel} {state.progress}%
                {state.totalBytes > 0 && (
                  <>
                    {' '}
                    ({formatMb(state.loadedBytes)} / {formatMb(state.totalBytes)} MB)
                  </>
                )}
              </span>
            ) : isError ? (
              <span className="text-amber-700 dark:text-amber-300 font-semibold">
                {state.errorMessage || '読込エラー'} · Tesseractで代替可
              </span>
            ) : (
              <span className="text-[#645785] dark:text-purple-300/85">
                {state.cachedTiers[state.tier]
                  ? '取得済 · タップで有効化'
                  : `未取得 (約${meta.approxMb}MB) · 今はTesseractで即時読取`}
              </span>
            )}
          </div>
        </div>

        {/* Interactive controls */}
        <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
          {!isDownloading && (
            <button
              type="button"
              onClick={handleToggleTier}
              className="min-h-[36px] px-2.5 py-1.5 rounded-xl border border-purple-200 dark:border-purple-800/80 text-[11px] font-bold text-[#4B386B] dark:text-purple-200 hover:bg-purple-50 dark:hover:bg-[#2A1E44] transition cursor-pointer whitespace-nowrap"
              title="TrOCRモデルの精度と容量を切り替え"
            >
              {state.tier === 'base' ? '軽量に切替' : '高精度に切替'}
            </button>
          )}

          {isDownloading ? (
            <button
              type="button"
              onClick={cancelHwModelDownload}
              className="min-h-[36px] px-2.5 py-1.5 rounded-xl border border-rose-200 dark:border-rose-800/70 text-[11px] font-bold text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 flex items-center gap-1 transition cursor-pointer whitespace-nowrap"
            >
              <X className="w-3.5 h-3.5" />
              <span>中止</span>
            </button>
          ) : (
            !isReady && (
              <button
                type="button"
                onClick={() => startHwModelDownload(state.tier)}
                className="min-h-[36px] px-3 py-1.5 rounded-xl border border-[#C9A45C]/70 dark:border-purple-700 bg-[#FAF3E4] dark:bg-[#271C40] text-[#5C4115] dark:text-[#E4C988] hover:bg-[#F3E6CA] dark:hover:bg-[#312352] text-[11px] font-bold flex items-center gap-1 transition cursor-pointer whitespace-nowrap"
              >
                {isError ? (
                  <RefreshCw className="w-3.5 h-3.5" />
                ) : (
                  <Download className="w-3.5 h-3.5" />
                )}
                <span>{isError ? '再試行' : state.cachedTiers[state.tier] ? '有効化' : 'モデルを取得'}</span>
              </button>
            )
          )}

          {onRecognize && (
            <button
              type="button"
              onClick={onRecognize}
              disabled={!canRecognize || isRecognizing}
              className="min-h-[40px] px-4 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-500 disabled:opacity-40 text-white text-xs font-extrabold flex items-center gap-1.5 shadow-xs transition cursor-pointer whitespace-nowrap"
            >
              {isRecognizing ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
              ) : (
                <ScanText className="w-3.5 h-3.5 shrink-0" />
              )}
              <span>{phaseText}</span>
            </button>
          )}
        </div>
      </div>

      {/* Real download progress bar */}
      {isDownloading && (
        <div className="w-full h-1.5 rounded-full bg-purple-100 dark:bg-purple-950/70 overflow-hidden">
          <div
            className="h-full bg-purple-600 dark:bg-[#C9A45C] transition-all duration-200"
            style={{ width: `${Math.max(2, Math.min(100, state.progress))}%` }}
          />
        </div>
      )}
    </div>
  );
};

interface HwResultViewProps {
  result: HwRecognitionResult;
  onSelectCandidate?: (text: string) => void;
  compact?: boolean;
}

export const HwResultView: React.FC<HwResultViewProps> = ({
  result,
  onSelectCandidate,
  compact = false,
}) => {
  if (!result.text && !result.rawText) {
    return (
      <div className="text-xs text-[#645785] dark:text-purple-300/80 py-1">
        文字を判別できませんでした。もう少し大きくはっきり書いてもう一度お試しください。
      </div>
    );
  }

  const confidencePct = Math.round(result.confidence * 100);
  const altCandidates = result.candidates.filter(
    c => c.text.toLowerCase() !== result.text.toLowerCase()
  );

  return (
    <div
      className={`rounded-2xl border border-purple-200/60 dark:border-purple-400/16 bg-white/95 dark:bg-[#181126]/95 ${
        compact ? 'px-3 py-2 space-y-1.5' : 'px-4 py-3 space-y-2'
      }`}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div className="flex flex-wrap items-baseline gap-2 min-w-0">
          <span className="text-[11px] font-bold text-[#645785] dark:text-purple-300">
            読取結果
          </span>
          <strong
            className={`font-mono font-black tracking-wide text-[#1E1638] dark:text-white break-words ${
              compact ? 'text-base' : 'text-xl'
            }`}
          >
            {result.text}
          </strong>
        </div>
        <span className="text-[11px] text-[#645785] dark:text-purple-300/80 tabular-nums whitespace-nowrap">
          {engineDisplayLabel(result.engine)} · {confidencePct}%
          {result.fromCache ? ' · キャッシュ' : ''}
        </span>
      </div>

      {result.wasSnapped && result.rawText && (
        <div className="text-[11px] text-[#645785] dark:text-purple-300/80">
          原文OCR: <span className="font-mono font-semibold">{result.rawText}</span>
          <span className="ml-1.5">→ 語彙補正済</span>
        </div>
      )}

      {altCandidates.length > 0 && onSelectCandidate && (
        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
          <span className="text-[10px] font-bold text-[#7D6B99] dark:text-purple-300/75">
            他の候補:
          </span>
          {altCandidates.map(cand => (
            <button
              key={cand.text}
              type="button"
              onClick={() => onSelectCandidate(cand.text)}
              className="px-2.5 py-1 rounded-lg border border-purple-200 dark:border-purple-800 bg-purple-50/70 dark:bg-[#241A3B] hover:border-purple-400 text-[11px] font-mono font-bold text-[#3D2B5A] dark:text-purple-100 transition cursor-pointer"
            >
              {cand.text}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
