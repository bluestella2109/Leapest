import React, { useEffect, useState, useCallback, useMemo } from 'react';
import {
  BarChart3,
  BookCheck,
  Brain,
  Cpu,
  Layers,
  RefreshCw,
  RotateCcw,
  ScanLine,
  ScanText,
  Sparkles,
  TrendingDown,
  TrendingUp,
  X,
  AlertTriangle,
  CheckCircle2,
  Scale,
  Wand2,
} from 'lucide-react';
import {
  CalibratedEngineId,
  PersistedAdaptationState,
  clearAdaptationBuffers,
  getAdaptationStateSync,
  getAdaptiveEngineWeights,
  getBenchmarkHistory,
  hydrateAdaptationState,
} from '../utils/handwritingAdaptation';
import {
  getHandwritingCnnStatus,
  getHandwritingDeepModelStatus,
} from '../utils/handwritingRecognizer';
import type { CnnModelStatus } from '../utils/handwritingCnnModel';
import type { DeepModelStatus } from '../utils/handwritingDeepModel';

interface HandwritingAnalyticsPanelProps {
  isOpen: boolean;
  onClose: () => void;
  useDictionary: boolean;
  onToggleDictionary: () => void;
  dictionarySize?: number;
}

const ENGINE_META: Array<{
  id: CalibratedEngineId;
  label: string;
  barCls: string;
  textCls: string;
  Icon: React.FC<{ className?: string }>;
}> = [
  {
    id: 'stroke',
    label: '① 学習データ・筆順',
    barCls: 'bg-purple-600 dark:bg-purple-400',
    textCls: 'text-[#3D2B5A] dark:text-purple-100',
    Icon: Cpu,
  },
  {
    id: 'deep',
    label: '②a ディープMLP',
    barCls: 'bg-sky-600 dark:bg-sky-400',
    textCls: 'text-sky-900 dark:text-sky-200',
    Icon: Brain,
  },
  {
    id: 'cnn',
    label: '②b 4ch 2D-CNN（時系列）',
    barCls: 'bg-violet-600 dark:bg-violet-400',
    textCls: 'text-violet-900 dark:text-violet-200',
    Icon: Layers,
  },
  {
    id: 'scan',
    label: '③ スキャン（4本線・大小）',
    barCls: 'bg-emerald-600 dark:bg-emerald-400',
    textCls: 'text-emerald-900 dark:text-emerald-200',
    Icon: ScanLine,
  },
  {
    id: 'evidence',
    label: '③b 多角判定マテリアル（16項目）',
    barCls: 'bg-cyan-600 dark:bg-cyan-400',
    textCls: 'text-cyan-900 dark:text-cyan-200',
    Icon: Scale,
  },
  {
    id: 'tesseract',
    label: '④a 内蔵OCR（Tesseract）',
    barCls: 'bg-teal-600 dark:bg-teal-400',
    textCls: 'text-teal-900 dark:text-teal-200',
    Icon: ScanText,
  },
  {
    id: 'trocr',
    label: '④b TrOCR 手書き特化（端末内）',
    barCls: 'bg-fuchsia-600 dark:bg-fuchsia-400',
    textCls: 'text-fuchsia-900 dark:text-fuchsia-200',
    Icon: Wand2,
  },
  {
    id: 'aiOcr',
    label: '⑤ AI-OCR精密判定',
    barCls: 'bg-indigo-600 dark:bg-indigo-400',
    textCls: 'text-indigo-900 dark:text-indigo-200',
    Icon: Sparkles,
  },
];

function formatShortDate(ts: number): string {
  if (!ts) return '—';
  const d = new Date(ts);
  const mm = d.getMonth() + 1;
  const dd = d.getDate();
  const hh = String(d.getHours()).padStart(2, '0');
  const mi = String(d.getMinutes()).padStart(2, '0');
  return `${mm}/${dd} ${hh}:${mi}`;
}

export const HandwritingAnalyticsPanel: React.FC<HandwritingAnalyticsPanelProps> = ({
  isOpen,
  onClose,
  useDictionary,
  onToggleDictionary,
  dictionarySize = 0,
}) => {
  const [adaptation, setAdaptation] = useState<PersistedAdaptationState>(() =>
    getAdaptationStateSync()
  );
  const [cnnStatus, setCnnStatus] = useState<CnnModelStatus>(() =>
    getHandwritingCnnStatus()
  );
  const [deepStatus, setDeepStatus] = useState<DeepModelStatus>(() =>
    getHandwritingDeepModelStatus()
  );
  const [confirmReset, setConfirmReset] = useState(false);
  const [resetting, setResetting] = useState(false);

  const reloadAll = useCallback(() => {
    setAdaptation({ ...getAdaptationStateSync() });
    setCnnStatus(getHandwritingCnnStatus());
    setDeepStatus(getHandwritingDeepModelStatus());
  }, []);

  useEffect(() => {
    if (!isOpen) {
      setConfirmReset(false);
      return;
    }
    let active = true;
    void hydrateAdaptationState().then(() => {
      if (active) reloadAll();
    });
    reloadAll();

    const onUpdate = () => reloadAll();
    window.addEventListener('leapest-hw-adaptation-updated', onUpdate);
    window.addEventListener('leapest-hw-model-updated', onUpdate);
    return () => {
      active = false;
      window.removeEventListener('leapest-hw-adaptation-updated', onUpdate);
      window.removeEventListener('leapest-hw-model-updated', onUpdate);
    };
  }, [isOpen, reloadAll]);

  const adaptiveWeights = useMemo(() => getAdaptiveEngineWeights(), [adaptation]);
  const benchmarkHistory = useMemo(() => getBenchmarkHistory(), [adaptation]);

  const topConfusions = useMemo(() => {
    const entries = Object.values(adaptation.confusions || {})
      .filter(item => item.predicted && item.expected && item.count > 0)
      .sort((a, b) => b.count - a.count || b.lastSeenAt - a.lastSeenAt)
      .slice(0, 10);
    return entries;
  }, [adaptation]);

  const maxConfusionCount = topConfusions[0]?.count || 1;
  const totalConfusionCount = useMemo(
    () =>
      Object.values(adaptation.confusions || {}).reduce(
        (acc, item) => acc + (item.count || 0),
        0
      ),
    [adaptation]
  );

  const latestBm = benchmarkHistory[benchmarkHistory.length - 1] || null;
  const prevBm =
    benchmarkHistory.length >= 2
      ? benchmarkHistory[benchmarkHistory.length - 2]
      : null;
  const charAccDeltaPt =
    latestBm && prevBm
      ? Math.round((latestBm.charAccuracy - prevBm.charAccuracy) * 1000) / 10
      : null;

  const handleResetLocalBuffers = async () => {
    setResetting(true);
    try {
      await clearAdaptationBuffers();
      setConfirmReset(false);
      reloadAll();
    } finally {
      setResetting(false);
    }
  };

  if (!isOpen) return null;

  const correctionCount = adaptation.corrections.length;
  const confusionPairTypes = Object.keys(adaptation.confusions || {}).length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-5 bg-[#120D1D]/70 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="手書き認識アナリティクス"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[92vh] rounded-3xl border border-[#C9A45C]/60 dark:border-purple-700/60 bg-[#FAF7FF] dark:bg-[#171026] text-[#241738] dark:text-[#F7F3FF] shadow-2xl flex flex-col overflow-hidden"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-[#C9A45C]/40 dark:border-purple-900/60 bg-white/90 dark:bg-[#1E1535]/90 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-purple-600 to-teal-600 text-white flex items-center justify-center shrink-0 shadow-xs">
              <BarChart3 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-extrabold truncate">
                手書き認識アナリティクス
              </h2>
              <p className="text-[10px] sm:text-[11px] text-[#6D5B8A] dark:text-purple-300/80 truncate">
                精度推移・エンジン信頼度・誤認識傾向・辞書アシスト状況（端末内リアルタイム集計）
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={reloadAll}
              className="p-2 rounded-xl border border-purple-200 dark:border-purple-800 bg-white dark:bg-[#23193A] text-purple-700 dark:text-purple-200 hover:bg-purple-50 dark:hover:bg-purple-900/40 transition cursor-pointer"
              title="最新状態に更新"
              aria-label="最新状態に更新"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl border border-purple-200 dark:border-purple-800 bg-white dark:bg-[#23193A] text-[#3D2B5A] dark:text-purple-100 hover:bg-purple-50 dark:hover:bg-purple-900/40 transition cursor-pointer"
              aria-label="閉じる"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
          {/* KPI Summary Row */}
          <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
            <div className="p-3 rounded-2xl border border-purple-200/80 dark:border-purple-800/60 bg-white dark:bg-[#1E1535] space-y-1">
              <div className="text-[10px] font-bold text-[#6D5B8A] dark:text-purple-300/80">
                累計修正学習
              </div>
              <div className="text-xl font-extrabold font-mono tabular-nums text-purple-700 dark:text-purple-200">
                {correctionCount}
                <span className="text-[11px] font-sans font-bold ml-0.5">件</span>
              </div>
              <div className="text-[9.5px] text-[#7A6699] dark:text-purple-300/70">
                重み×2.5 優先学習
              </div>
            </div>

            <div className="p-3 rounded-2xl border border-rose-200/80 dark:border-rose-900/50 bg-white dark:bg-[#1E1535] space-y-1">
              <div className="text-[10px] font-bold text-[#6D5B8A] dark:text-purple-300/80">
                混同ペア種数
              </div>
              <div className="text-xl font-extrabold font-mono tabular-nums text-rose-600 dark:text-rose-300">
                {confusionPairTypes}
                <span className="text-[11px] font-sans font-bold ml-0.5">組</span>
              </div>
              <div className="text-[9.5px] text-[#7A6699] dark:text-purple-300/70">
                累計 {totalConfusionCount}回記録
              </div>
            </div>

            <div className="p-3 rounded-2xl border border-violet-200/80 dark:border-violet-800/60 bg-white dark:bg-[#1E1535] space-y-1">
              <div className="text-[10px] font-bold text-[#6D5B8A] dark:text-purple-300/80">
                4ch CNN検証
              </div>
              <div className="text-xl font-extrabold font-mono tabular-nums text-violet-700 dark:text-violet-300">
                {cnnStatus.trained
                  ? `${Math.round(cnnStatus.valAccuracy * 100)}%`
                  : '待機'}
              </div>
              <div className="text-[9.5px] text-[#7A6699] dark:text-purple-300/70 truncate">
                {cnnStatus.trained
                  ? `修正${cnnStatus.hardExampleCount} · 専門${cnnStatus.dynamicSpecialistCount}組`
                  : '画データ蓄積待ち'}
              </div>
            </div>

            <div className="p-3 rounded-2xl border border-sky-200/80 dark:border-sky-800/60 bg-white dark:bg-[#1E1535] space-y-1">
              <div className="text-[10px] font-bold text-[#6D5B8A] dark:text-purple-300/80">
                MLP検証精度
              </div>
              <div className="text-xl font-extrabold font-mono tabular-nums text-sky-700 dark:text-sky-300">
                {deepStatus.trained
                  ? `${Math.round(deepStatus.valAccuracy * 100)}%`
                  : '待機'}
              </div>
              <div className="text-[9.5px] text-[#7A6699] dark:text-purple-300/70 truncate">
                {deepStatus.trained
                  ? `${deepStatus.sampleCount}件 · ${deepStatus.classCount}文字種`
                  : '学習データ待機'}
              </div>
            </div>

            <div className="p-3 rounded-2xl border border-emerald-200/80 dark:border-emerald-800/60 bg-white dark:bg-[#1E1535] space-y-1">
              <div className="text-[10px] font-bold text-[#6D5B8A] dark:text-purple-300/80">
                個人適応重み
              </div>
              <div
                className={`text-lg font-extrabold leading-7 ${
                  adaptiveWeights.applied
                    ? 'text-emerald-700 dark:text-emerald-300'
                    : 'text-[#7A6699] dark:text-purple-300/70'
                }`}
              >
                {adaptiveWeights.applied ? '自動調整ON' : '収集中'}
              </div>
              <div className="text-[9.5px] text-[#7A6699] dark:text-purple-300/70 font-mono tabular-nums">
                評価 {adaptiveWeights.totalFeedback}回
              </div>
            </div>

            <button
              type="button"
              onClick={onToggleDictionary}
              className={`p-3 rounded-2xl border text-left transition cursor-pointer space-y-1 ${
                useDictionary
                  ? 'border-teal-400 dark:border-teal-600 bg-teal-50/90 dark:bg-teal-950/40'
                  : 'border-slate-300 dark:border-purple-800 bg-white dark:bg-[#1E1535]'
              }`}
              title="クリックで辞書モードをON/OFF切替"
            >
              <div className="flex items-center justify-between gap-1 text-[10px] font-bold text-teal-800 dark:text-teal-200">
                <span>辞書モード</span>
                <BookCheck className="w-3.5 h-3.5 shrink-0" />
              </div>
              <div
                className={`text-lg font-extrabold leading-7 ${
                  useDictionary
                    ? 'text-teal-700 dark:text-teal-300'
                    : 'text-slate-600 dark:text-purple-300/70'
                }`}
              >
                {useDictionary ? 'ON（推奨）' : 'OFF（生読取）'}
              </div>
              <div className="text-[9.5px] text-[#6D5B8A] dark:text-purple-300/75 font-mono tabular-nums truncate">
                登録語彙 {dictionarySize.toLocaleString()}語
              </div>
            </button>
          </section>

          {/* Accuracy Trend Chart */}
          <section className="p-4 rounded-2xl border border-purple-200/80 dark:border-purple-800/60 bg-white dark:bg-[#1E1535] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-0.5">
                <h3 className="text-xs sm:text-sm font-extrabold flex items-center gap-1.5">
                  <TrendingUp className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                  精度推移（ベンチマークA/B履歴）
                </h3>
                <p className="text-[10px] text-[#6D5B8A] dark:text-purple-300/75">
                  管理者ベンチマーク実行時の文字正答率と大小文字のみ誤認率の履歴（最大12回）
                </p>
              </div>
              {charAccDeltaPt !== null && (
                <div
                  className={`px-2 py-1 rounded-lg border text-[11px] font-mono font-extrabold tabular-nums flex items-center gap-1 ${
                    charAccDeltaPt >= 0
                      ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-200'
                      : 'bg-rose-50 dark:bg-rose-950/40 border-rose-300 dark:border-rose-700 text-rose-700 dark:text-rose-200'
                  }`}
                >
                  {charAccDeltaPt >= 0 ? (
                    <TrendingUp className="w-3.5 h-3.5" />
                  ) : (
                    <TrendingDown className="w-3.5 h-3.5" />
                  )}
                  <span>
                    前回比 {charAccDeltaPt >= 0 ? '+' : ''}
                    {charAccDeltaPt.toFixed(1)}pt
                  </span>
                </div>
              )}
            </div>

            {benchmarkHistory.length === 0 ? (
              <div className="py-6 px-4 rounded-xl border border-dashed border-purple-200 dark:border-purple-800/70 bg-purple-50/40 dark:bg-[#171026]/60 text-center space-y-1">
                <p className="text-xs font-bold text-[#4B3869] dark:text-purple-200">
                  まだベンチマーク履歴がありません
                </p>
                <p className="text-[11px] text-[#6D5B8A] dark:text-purple-300/75">
                  管理画面の手書きトレーナーからA/B検証を実行すると、ここへ文字正答率や誤認率の推移グラフが自動で表示されます。
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex items-end gap-2 sm:gap-3 h-40 pt-4 px-2 pb-1 rounded-xl bg-purple-50/50 dark:bg-[#171026]/70 border border-purple-100 dark:border-purple-900/50 overflow-x-auto">
                  {benchmarkHistory.map(entry => {
                    const charPct = Math.round(entry.charAccuracy * 100);
                    const caseErrPct = Math.round(entry.caseOnlyErrorRate * 100);
                    const barH = Math.max(4, Math.min(100, charPct));
                    const errH = Math.max(caseErrPct > 0 ? 3 : 0, Math.min(100, caseErrPct));
                    return (
                      <div
                        key={entry.id}
                        className="flex-1 min-w-[44px] flex flex-col items-center gap-1 h-full justify-end"
                        title={`${formatShortDate(entry.createdAt)} · 正答率 ${charPct}% · 単語完全一致 ${Math.round(
                          entry.wordExactMatchRate * 100
                        )}% · 大小誤認 ${caseErrPct}% (${entry.sampleCount}件)`}
                      >
                        <div className="text-[10px] font-mono font-extrabold text-teal-800 dark:text-teal-200 tabular-nums">
                          {charPct}%
                        </div>
                        <div className="w-full max-w-[38px] flex-1 flex items-end justify-center gap-1">
                          <div
                            className="w-3.5 sm:w-4 rounded-t-md bg-gradient-to-t from-purple-600 to-teal-500 dark:from-purple-500 dark:to-teal-400 transition-[height] duration-300"
                            style={{ height: `${barH}%` }}
                          />
                          {caseErrPct > 0 && (
                            <div
                              className="w-2 rounded-t-sm bg-fuchsia-500/85 dark:bg-fuchsia-400/85"
                              style={{ height: `${errH}%` }}
                            />
                          )}
                        </div>
                        <div className="text-[9px] font-mono text-[#6D5B8A] dark:text-purple-300/75 whitespace-nowrap">
                          {formatShortDate(entry.createdAt).split(' ')[0]}
                        </div>
                      </div>
                    );
                  })}
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-[#5D4B7A] dark:text-purple-200/85">
                  <div className="flex items-center gap-3">
                    <span className="inline-flex items-center gap-1">
                      <span className="w-2.5 h-2.5 rounded-xs bg-teal-500 inline-block" />
                      文字正答率
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="w-2.5 h-2.5 rounded-xs bg-fuchsia-500 inline-block" />
                      大小文字のみ誤認率
                    </span>
                  </div>
                  {latestBm && (
                    <div className="font-mono tabular-nums flex flex-wrap items-center gap-2">
                      <span>最新完全一致: {Math.round(latestBm.wordExactMatchRate * 100)}%</span>
                      <span>分割不一致: {Math.round(latestBm.segmentationMismatchRate * 100)}%</span>
                      <span>({latestBm.sampleCount}サンプル)</span>
                    </div>
                  )}
                </div>
              </div>
            )}
          </section>

          {/* Bottom 2-Column Grid: Engine Reliability + Confusion Pairs */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Engine Reliability & Adaptive Multipliers */}
            <section className="p-4 rounded-2xl border border-purple-200/80 dark:border-purple-800/60 bg-white dark:bg-[#1E1535] space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs sm:text-sm font-extrabold flex items-center gap-1.5">
                  <Scale className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                  エンジン別 信頼度と適応重み
                </h3>
                <span className="text-[10px] font-mono text-[#6D5B8A] dark:text-purple-300/80 tabular-nums">
                  EMA / 倍率
                </span>
              </div>

              <div className="space-y-2.5">
                {ENGINE_META.map(meta => {
                  const IconComp = meta.Icon;
                  const rec = adaptation.engineReliability[meta.id];
                  const mult = adaptiveWeights.multipliers[meta.id] ?? 1;
                  const emaPct = Math.round((rec?.emaAccuracy ?? 0) * 100);
                  const total = rec?.total ?? 0;
                  const hits = rec?.hits ?? 0;
                  return (
                    <div key={meta.id} className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <div className={`flex items-center gap-1.5 font-bold min-w-0 ${meta.textCls}`}>
                          <IconComp className="w-3.5 h-3.5 shrink-0 opacity-85" />
                          <span className="truncate">{meta.label}</span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0 font-mono tabular-nums text-[10.5px]">
                          <span className="font-extrabold text-[#241738] dark:text-white">
                            {emaPct}%
                          </span>
                          <span
                            className={`px-1.5 py-0.5 rounded text-[9.5px] font-bold ${
                              mult > 1.03
                                ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-200'
                                : mult < 0.97
                                ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-200'
                                : 'bg-purple-100/70 dark:bg-[#2A1E46] text-[#5D4B7A] dark:text-purple-200'
                            }`}
                          >
                            ×{mult.toFixed(2)}
                          </span>
                          <span className="text-[9.5px] text-[#7A6699] dark:text-purple-300/70 w-10 text-right">
                            {hits}/{total}
                          </span>
                        </div>
                      </div>
                      <div className="h-2 w-full rounded-full bg-purple-100 dark:bg-[#171026] overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-[width] duration-300 ${meta.barCls}`}
                          style={{ width: `${Math.max(0, Math.min(100, emaPct))}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              <p className="text-[10px] text-[#6D5B8A] dark:text-purple-300/75 leading-relaxed pt-1 border-t border-purple-100 dark:border-purple-900/50">
                文字をタップして手動修正すると、各エンジンの的中率（EMA）が更新され、4回以上の評価で個人適応倍率（×0.72〜×1.35）が自動適用されます。
              </p>
            </section>

            {/* Top 10 Confusion Pairs */}
            <section className="p-4 rounded-2xl border border-purple-200/80 dark:border-purple-800/60 bg-white dark:bg-[#1E1535] space-y-3 flex flex-col">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs sm:text-sm font-extrabold flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 text-rose-500 dark:text-rose-400" />
                  誤認識ペアランキング Top 10
                </h3>
                <span className="text-[10px] font-mono text-[#6D5B8A] dark:text-purple-300/80">
                  誤認 → 正解
                </span>
              </div>

              {topConfusions.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center py-8 px-4 rounded-xl border border-dashed border-purple-200 dark:border-purple-800/70 bg-purple-50/40 dark:bg-[#171026]/60 text-center space-y-1">
                  <CheckCircle2 className="w-6 h-6 text-emerald-500 opacity-80" />
                  <p className="text-xs font-bold text-[#4B3869] dark:text-purple-200">
                    まだ誤認識傾向が記録されていません
                  </p>
                  <p className="text-[11px] text-[#6D5B8A] dark:text-purple-300/75">
                    1語集中の判定欄で文字をタップして修正すると、混同しやすいペアがここに集計され、CNN専門分類器が自動で強化されます。
                  </p>
                </div>
              ) : (
                <div className="space-y-2 flex-1">
                  {topConfusions.map((pair, idx) => {
                    const isCaseOnly =
                      pair.predicted.toLowerCase() === pair.expected.toLowerCase();
                    const pct = Math.max(8, Math.round((pair.count / maxConfusionCount) * 100));
                    return (
                      <div key={`${pair.predicted}-${pair.expected}-${idx}`} className="space-y-1">
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="w-4 text-[10px] font-mono font-bold text-[#7A6699] dark:text-purple-300/70">
                              {idx + 1}.
                            </span>
                            <span className="px-1.5 py-0.5 rounded bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800/60 font-mono font-extrabold text-rose-700 dark:text-rose-200">
                              {pair.predicted}
                            </span>
                            <span className="text-[#7A6699] dark:text-purple-400 font-bold">→</span>
                            <span className="px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800/60 font-mono font-extrabold text-emerald-700 dark:text-emerald-200">
                              {pair.expected}
                            </span>
                            <span
                              className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${
                                isCaseOnly
                                  ? 'bg-fuchsia-100/80 dark:bg-fuchsia-950/60 text-fuchsia-800 dark:text-fuchsia-200'
                                  : 'bg-amber-100/80 dark:bg-amber-950/60 text-amber-800 dark:text-amber-200'
                              }`}
                            >
                              {isCaseOnly ? '大小誤認' : '形状混同'}
                            </span>
                          </div>
                          <span className="font-mono font-extrabold text-[#241738] dark:text-white tabular-nums">
                            {pair.count}回
                          </span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-purple-100 dark:bg-[#171026] overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              isCaseOnly
                                ? 'bg-fuchsia-500 dark:bg-fuchsia-400'
                                : 'bg-rose-500 dark:bg-rose-400'
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        </div>

        {/* Footer: Safe local-only buffer reset */}
        <div className="px-4 sm:px-6 py-3 border-t border-[#C9A45C]/40 dark:border-purple-900/60 bg-white/90 dark:bg-[#1E1535]/90 flex flex-wrap items-center justify-between gap-2 text-[10.5px] shrink-0">
          <div className="text-[#6D5B8A] dark:text-purple-300/80">
            ※手書きサンプルや修正データの保存先はGoogleスプレッドシートのまま変更ありません。下のリセットは端末内キャッシュのみ初期化します。
          </div>
          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="px-2.5 py-1.5 rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50/70 dark:bg-rose-950/30 text-rose-700 dark:text-rose-200 hover:bg-rose-100 dark:hover:bg-rose-900/50 font-bold flex items-center gap-1 cursor-pointer transition shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>端末内分析ログを初期化</span>
            </button>
          ) : (
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                disabled={resetting}
                onClick={handleResetLocalBuffers}
                className="px-2.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold cursor-pointer disabled:opacity-50"
              >
                {resetting ? '初期化中...' : '本当に初期化する'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="px-2.5 py-1.5 rounded-xl border border-purple-200 dark:border-purple-800 bg-white dark:bg-[#23193A] font-bold cursor-pointer"
              >
                キャンセル
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
