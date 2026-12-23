import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  PenTool,
  Upload,
  Download,
  RotateCcw,
  Trash2,
  ChevronLeft,
  ChevronRight,
  Check,
  BarChart3,
  Power,
  Layers,
  AlertCircle,
  Loader2,
  Save,
  ShieldCheck,
  Cpu,
  RefreshCw,
  Database,
  FileSpreadsheet,
} from 'lucide-react';
import { HandwritingPad } from './HandwritingPad';
import {
  HandwritingStroke,
  PenSettings,
  loadPenSettings,
  savePenSettings,
} from '../utils/handwritingStorage';
import {
  ALPHABET_ALL,
  ALPHABET_LOWER,
  ALPHABET_UPPER,
  AccuracyReport,
  TrainingProgress,
  TrainingSample,
  TrainerDatasetSummary,
  addManualHandwritingSample,
  clearAllTrainingData,
  compileAndActivateModel,
  deleteTrainingSample,
  deleteTrainingSamplesBatch,
  evaluateRecognizerAccuracy,
  exportTrainingDataJson,
  importDatasetFile,
  loadAllTrainingSamples,
  loadCompiledModel,
  purgeSyntheticSamples,
  summarizeTrainerData,
  syncDeepModelWithRawSamples,
  toggleCustomModelEnabled,
} from '../utils/handwritingTrainer';
import {
  ActiveModelDiagnostics,
  CompiledHandwritingModel,
  getActiveModelDiagnostics,
  getHandwritingDeepModelStatus,
  retrainHandwritingDeepModel,
  RESAMPLE_N,
} from '../utils/handwritingRecognizer';
import { DeepModelStatus } from '../utils/handwritingDeepModel';
import { HandwritingSampleTable } from './HandwritingSampleTable';
import {
  HandwritingSampleDetailModal,
  HandwritingSampleThumbnail,
} from './HandwritingSamplePreview';
import { HandwritingSheetSyncPanel } from './HandwritingSheetSyncPanel';
import { HandwritingFirestoreSyncPanel } from './HandwritingFirestoreSyncPanel';
import {
  autoPushModelToGas,
  getStoredHwGasUrl,
  pullHandwritingDataFromGas,
  syncSampleAddedToGas,
  syncSamplesDeletedToGas,
} from '../utils/handwritingSheets';
import {
  isCurrentUserFirestoreAdmin,
  pullSamplesFromFirestore,
} from '../utils/handwritingFirestore';
import { auth } from '../firebase';

type CollectMode = 'lower' | 'upper' | 'all' | 'weak' | 'single';

export const AdminHandwritingTrainer: React.FC = () => {
  // Detect dark mode dynamically from document root
  const [isDark, setIsDark] = useState<boolean>(() =>
    typeof document !== 'undefined' && document.documentElement.classList.contains('dark')
  );
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const sync = () => setIsDark(document.documentElement.classList.contains('dark'));
    sync();
    const obs = new MutationObserver(sync);
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => obs.disconnect();
  }, []);

  const [samples, setSamples] = useState<TrainingSample[]>([]);
  const [model, setModel] = useState<CompiledHandwritingModel | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [busyTask, setBusyTask] = useState<string | null>(null);
  const [progress, setProgress] = useState<TrainingProgress | null>(null);
  const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  // Manual collection state
  const [collectMode, setCollectMode] = useState<CollectMode>('lower');
  const [targetChar, setTargetChar] = useState<string>('a');
  const [strokes, setStrokes] = useState<HandwritingStroke[]>([]);
  const [penSettings, setPenSettings] = useState<PenSettings>(() => loadPenSettings());
  const [pendingManualDirty, setPendingManualDirty] = useState(false);
  const [sheetDirty, setSheetDirty] = useState(false);

  // Active runtime model diagnostics (transparent source & counts)
  const [diag, setDiag] = useState<ActiveModelDiagnostics>(() => getActiveModelDiagnostics());
  const [deepStatus, setDeepStatus] = useState<DeepModelStatus>(() =>
    getHandwritingDeepModelStatus()
  );
  const [deepExpanded, setDeepExpanded] = useState<boolean>(true);

  // CSV/JSON import options
  const [transposeEmnist, setTransposeEmnist] = useState(true);
  const [csvCaseMode, setCsvCaseMode] = useState<'upper' | 'lower'>('upper');
  const [csvMaxRows, setCsvMaxRows] = useState<number>(5200);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Accuracy benchmark state
  const [report, setReport] = useState<AccuracyReport | null>(null);
  const [quickPreviewSample, setQuickPreviewSample] = useState<TrainingSample | null>(null);

  const flash = useCallback((type: 'ok' | 'err', text: string) => {
    setStatusMsg({ type, text });
  }, []);

  const refreshData = useCallback(async () => {
    try {
      const [loadedSamples, loadedModel] = await Promise.all([
        loadAllTrainingSamples(),
        loadCompiledModel(),
      ]);
      setSamples(loadedSamples);
      setModel(loadedModel);
      syncDeepModelWithRawSamples(loadedSamples);
    } catch (err) {
      flash('err', err instanceof Error ? err.message : '学習データの読み込みに失敗しました');
    } finally {
      setIsLoading(false);
    }
  }, [flash]);

  useEffect(() => {
    void refreshData();
  }, [refreshData]);

  useEffect(() => {
    const syncDiag = () => {
      setDiag(getActiveModelDiagnostics());
      setDeepStatus(getHandwritingDeepModelStatus());
    };
    syncDiag();
    if (typeof window !== 'undefined') {
      window.addEventListener('leapest-hw-model-updated', syncDiag);
      return () => window.removeEventListener('leapest-hw-model-updated', syncDiag);
    }
  }, [model]);

  const handleRetrainDeepModel = useCallback(() => {
    const next = retrainHandwritingDeepModel();
    setDeepStatus(next);
    setDiag(getActiveModelDiagnostics());
    if (next.trained) {
      flash(
        'ok',
        `ディープラーニング再学習完了: 訓練正解率 ${(next.trainAccuracy * 100).toFixed(1)}% / Loss ${next.finalLoss.toFixed(3)}（${next.trainingMs}ms）`
      );
    } else {
      flash('err', '学習可能な文字種が2種類未満のため、ディープラーニングを実行できません');
    }
  }, [flash]);

  const summary: TrainerDatasetSummary = useMemo(
    () => summarizeTrainerData(samples, model),
    [samples, model]
  );

  const targetList = useMemo(() => {
    if (collectMode === 'lower') return ALPHABET_LOWER;
    if (collectMode === 'upper') return ALPHABET_UPPER;
    if (collectMode === 'all') return ALPHABET_ALL;
    if (collectMode === 'weak') {
      return report && report.weakChars.length > 0 ? report.weakChars : ALPHABET_LOWER;
    }
    return [targetChar];
  }, [collectMode, report, targetChar]);

  const handlePenSettingsChange = useCallback((next: PenSettings) => {
    setPenSettings(next);
    savePenSettings(next);
  }, []);

  const stepTarget = useCallback(
    (delta: number) => {
      if (targetList.length === 0) return;
      const idx = targetList.indexOf(targetChar);
      const nextIdx =
        idx < 0 ? 0 : (idx + delta + targetList.length) % targetList.length;
      setTargetChar(targetList[nextIdx]);
      setStrokes([]);
    },
    [targetChar, targetList]
  );

  const manualSamplesForTarget = useMemo(
    () =>
      samples
        .filter(s => s.label === targetChar && s.source === 'manual')
        .sort((a, b) => b.createdAt - a.createdAt),
    [samples, targetChar]
  );

  const handleSaveManualSample = useCallback(async () => {
    const ink = strokes.filter(s => s.tool !== 'marker' && s.points.length > 0);
    if (ink.length === 0) {
      flash('err', '文字を書いてから保存してください');
      return;
    }
    try {
      const saved = await addManualHandwritingSample(targetChar, strokes);
      if (!saved) {
        flash('err', 'ストロークを解析できませんでした');
        return;
      }
      setSamples(prev => [...prev, saved]);
      setPendingManualDirty(true);
      setSheetDirty(true);
      setStrokes([]);
      void syncSampleAddedToGas(saved);
      if (collectMode !== 'single') {
        const idx = targetList.indexOf(targetChar);
        const nextIdx = idx < 0 ? 0 : (idx + 1) % targetList.length;
        setTargetChar(targetList[nextIdx]);
      }
      flash('ok', `「${targetChar}」の手書きデータを保存しました（${ink.length}画 / 1画${RESAMPLE_N}点）`);
    } catch (err) {
      flash('err', err instanceof Error ? err.message : '保存に失敗しました');
    }
  }, [strokes, targetChar, collectMode, targetList, flash]);

  const handleDeleteSample = useCallback(
    async (id: string) => {
      try {
        await deleteTrainingSample(id);
        setSamples(prev => prev.filter(s => s.id !== id));
        setPendingManualDirty(true);
        setSheetDirty(true);
        void syncSamplesDeletedToGas([id]);
        flash('ok', 'サンプルを削除しました（「変更をモデルへ反映」で認識モデルを更新できます）');
      } catch (err) {
        flash('err', err instanceof Error ? err.message : '削除に失敗しました');
      }
    },
    [flash]
  );

  const handleDeleteSamplesBatch = useCallback(
    async (ids: string[]) => {
      if (ids.length === 0) return;
      try {
        await deleteTrainingSamplesBatch(ids);
        const idSet = new Set(ids);
        setSamples(prev => prev.filter(s => !idSet.has(s.id)));
        setPendingManualDirty(true);
        setSheetDirty(true);
        void syncSamplesDeletedToGas(ids);
        flash('ok', `${ids.length.toLocaleString()}件のサンプルを削除しました`);
      } catch (err) {
        flash('err', err instanceof Error ? err.message : '一括削除に失敗しました');
      }
    },
    [flash]
  );

  const handlePurgeSynthetic = useCallback(async () => {
    setBusyTask('purge');
    try {
      const { deletedCount, deletedIds } = await purgeSyntheticSamples();
      if (deletedCount === 0) {
        flash('ok', '削除対象の合成データは見つかりませんでした');
        return;
      }
      const nextSamples = samples.filter(s => !deletedIds.includes(s.id));
      setSamples(nextSamples);
      setPendingManualDirty(true);
      setSheetDirty(true);
      void syncSamplesDeletedToGas(deletedIds);
      flash(
        'ok',
        `合成データ ${deletedCount.toLocaleString()}件 を削除しました。「変更をモデルへ反映」で自作データのみのモデルを再作成できます`
      );
    } catch (err) {
      flash('err', err instanceof Error ? err.message : '合成データの削除に失敗しました');
    } finally {
      setBusyTask(null);
    }
  }, [samples, flash]);

  const handleCompileModel = useCallback(async () => {
    if (samples.length === 0) {
      flash('err', '先に手書きデータを追加または生成してください');
      return;
    }
    setBusyTask('compile');
    setProgress({ phase: 'プロトタイプ作成中...', current: 0, total: 100, percent: 0 });
    try {
      const compiled = await compileAndActivateModel(samples, setProgress, true);
      setModel(compiled);
      setPendingManualDirty(false);
      setSheetDirty(true);
      void autoPushModelToGas(compiled, samples.length).then(pushed => {
        if (pushed) setSheetDirty(false);
      });
      flash(
        'ok',
        `全${samples.length.toLocaleString()}件の学習データから「①認識モデル・②ディープラーニング」を更新しました。続いて下の「ステップ3」で公開できます。`
      );
    } catch (err) {
      flash('err', err instanceof Error ? err.message : 'モデルのコンパイルに失敗しました');
    } finally {
      setBusyTask(null);
      setProgress(null);
    }
  }, [samples, flash]);

  const handleQuickPullFirestoreSamples = useCallback(async () => {
    if (!auth.currentUser?.emailVerified) {
      flash('err', 'Firestoreから取得するにはメール認証済みアカウントでログインしてください');
      return;
    }
    setBusyTask('pull_fs_samples');
    setProgress({ phase: 'Firestoreから学習者サンプルを受信中...', current: 0, total: 100, percent: 10 });
    try {
      const admin = await isCurrentUserFirestoreAdmin();
      const res = await pullSamplesFromFirestore({
        maxDocs: 5000,
        isAdminView: admin,
        onProgress: setProgress,
      });
      await refreshData();
      setPendingManualDirty(true);
      setSheetDirty(true);
      flash(
        'ok',
        `Firestoreから ${res.count.toLocaleString()}件 のサンプルを取り込みました。下の「ステップ2：モデルに反映」を押して学習モデルを更新してください。`
      );
    } catch (err) {
      flash('err', err instanceof Error ? err.message : 'Firestoreからのサンプル取得に失敗しました');
    } finally {
      setBusyTask(null);
      setProgress(null);
    }
  }, [refreshData, flash]);

  const handleQuickPullSheetSamples = useCallback(async () => {
    const gasUrl = getStoredHwGasUrl();
    if (!gasUrl) {
      flash('err', '先に下の「ステップ3」で手書き専用スプレッドシートのGAS URLを設定してください');
      return;
    }
    setBusyTask('pull_sheet_samples');
    setProgress({ phase: 'スプレッドシートから学習者サンプルを受信中...', current: 0, total: 100, percent: 10 });
    try {
      const res = await pullHandwritingDataFromGas({
        gasUrl,
        force: true,
        includeSamples: true,
        onProgress: setProgress,
      });
      await refreshData();
      setPendingManualDirty(true);
      setSheetDirty(false);
      flash(
        'ok',
        `スプレッドシートから ${res.sampleCount.toLocaleString()}件 のサンプルを取り込みました。下の「ステップ2：モデルに反映」を押して学習モデルを更新してください。`
      );
    } catch (err) {
      flash('err', err instanceof Error ? err.message : 'スプレッドシートからのサンプル受信に失敗しました');
    } finally {
      setBusyTask(null);
      setProgress(null);
    }
  }, [refreshData, flash]);

  const handleToggleModel = useCallback(async () => {
    if (!model) return;
    try {
      const updated = await toggleCustomModelEnabled(!model.enabled);
      setModel(updated);
      if (updated) {
        void autoPushModelToGas(updated, samples.length);
      }
      flash(
        'ok',
        updated?.enabled
          ? '自作カスタムモデルを有効にしました'
          : '判定モデルを一時停止しました（自作データのみで判定するため、停止中は候補なしになります）'
      );
    } catch (err) {
      flash('err', err instanceof Error ? err.message : '切り替えに失敗しました');
    }
  }, [model, samples.length, flash]);

  const handleFileImport = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;
      setBusyTask('import');
      setProgress({ phase: 'ファイルを解析中...', current: 0, total: 1, percent: 0 });
      try {
        const res = await importDatasetFile(
          file,
          { transposeEmnist, maxRows: csvMaxRows, caseMode: csvCaseMode },
          setProgress
        );
        await refreshData();
        setModel(res.model);
        setPendingManualDirty(false);
        setSheetDirty(true);
        flash(
          'ok',
          `${res.format.toUpperCase()}から ${res.importedCount.toLocaleString()}件 を取り込み、モデルを更新しました`
        );
      } catch (err) {
        flash('err', err instanceof Error ? err.message : 'ファイル読み込みに失敗しました');
      } finally {
        setBusyTask(null);
        setProgress(null);
      }
    },
    [transposeEmnist, csvMaxRows, csvCaseMode, refreshData, flash]
  );

  const handleExportJson = useCallback(async () => {
    try {
      await exportTrainingDataJson();
      flash('ok', '学習データとモデルをJSONで書き出しました');
    } catch (err) {
      flash('err', err instanceof Error ? err.message : '書き出しに失敗しました');
    }
  }, [flash]);

  const handleRunBenchmark = useCallback(async () => {
    setBusyTask('benchmark');
    setProgress({ phase: '認識率を計測中...', current: 0, total: 52, percent: 0 });
    try {
      const res = await evaluateRecognizerAccuracy(setProgress);
      setReport(res);
      flash(
        'ok',
        `認識率テスト完了: ${(res.overallAccuracy * 100).toFixed(1)}%（標準比 ${
          res.overallAccuracy - res.baselineAccuracy >= 0 ? '+' : ''
        }${((res.overallAccuracy - res.baselineAccuracy) * 100).toFixed(1)}pt）`
      );
    } catch (err) {
      flash('err', err instanceof Error ? err.message : '認識率テストに失敗しました');
    } finally {
      setBusyTask(null);
      setProgress(null);
    }
  }, [flash]);

  const handleResetAll = useCallback(async () => {
    setBusyTask('reset');
    try {
      await clearAllTrainingData();
      setSamples([]);
      setModel(null);
      setReport(null);
      setPendingManualDirty(false);
      setConfirmReset(false);
      flash('ok', '学習データとカスタムモデルを初期化しました');
    } catch (err) {
      flash('err', err instanceof Error ? err.message : '初期化に失敗しました');
    } finally {
      setBusyTask(null);
    }
  }, [flash]);

  const accuracyColorClass = (acc: number) => {
    if (acc >= 0.85)
      return 'bg-emerald-100 dark:bg-emerald-900/40 text-emerald-800 dark:text-emerald-200 border-emerald-300 dark:border-emerald-700/60';
    if (acc >= 0.65)
      return 'bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-200 border-amber-300 dark:border-amber-700/60';
    return 'bg-rose-100 dark:bg-rose-900/40 text-rose-800 dark:text-rose-200 border-rose-300 dark:border-rose-700/60';
  };

  if (isLoading) {
    return (
      <div className="flex-1 flex items-center justify-center p-10 text-purple-600 dark:text-purple-300">
        <Loader2 className="w-5 h-5 animate-spin mr-2" />
        <span className="text-sm font-bold">手書き学習データを読み込み中...</span>
      </div>
    );
  }

  const isBusy = busyTask !== null;
  const accuracyDelta = report ? (report.overallAccuracy - report.baselineAccuracy) * 100 : null;

  return (
    <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 space-y-5">
      {/* Header & Summary */}
      <div className="rounded-2xl border border-purple-200/80 dark:border-purple-800/60 bg-purple-50/70 dark:bg-[#221738] p-4 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-sm sm:text-base font-extrabold text-[#241738] dark:text-purple-50 flex items-center gap-2">
              <PenTool className="w-4 h-4 text-purple-600 dark:text-purple-300" />
              <span>手書きアルファベット学習トレーナー（ローカル処理）</span>
            </h3>
            <p className="text-xs text-[#5D4B7A] dark:text-purple-200/75 mt-1">
              大量の手書き文字をIndexedDBに保存し、形・画数・書き順・方向の特徴モデルを圧縮して認識率を高めます。
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {model && (
              <button
                type="button"
                disabled={isBusy}
                onClick={handleToggleModel}
                className={`px-3 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer transition ${
                  model.enabled
                    ? 'bg-emerald-600 border-emerald-600 text-white hover:bg-emerald-500'
                    : 'bg-white dark:bg-[#1B142B] border-purple-300 dark:border-purple-700 text-[#5D4B7A] dark:text-purple-200'
                }`}
              >
                <Power className="w-3.5 h-3.5" />
                <span>{model.enabled ? '学習モデル ON' : '学習モデル OFF'}</span>
              </button>
            )}
            <button
              type="button"
              disabled={isBusy || samples.length === 0}
              onClick={handleExportJson}
              className="px-3 py-1.5 rounded-xl border border-purple-300 dark:border-purple-700 bg-white dark:bg-[#1B142B] hover:bg-purple-50 dark:hover:bg-purple-900/30 text-xs font-bold text-[#3D2B5A] dark:text-purple-200 flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>JSON書出</span>
            </button>
            {!confirmReset ? (
              <button
                type="button"
                disabled={isBusy || (samples.length === 0 && !model)}
                onClick={() => setConfirmReset(true)}
                className="px-3 py-1.5 rounded-xl border border-rose-300 dark:border-rose-800/70 bg-white dark:bg-[#1B142B] hover:bg-rose-50 dark:hover:bg-rose-900/30 text-xs font-bold text-rose-600 dark:text-rose-300 flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>初期化</span>
              </button>
            ) : (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={handleResetAll}
                  className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer"
                >
                  本当に削除
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="px-2.5 py-1.5 rounded-xl border border-purple-300 dark:border-purple-700 text-xs text-[#5D4B7A] dark:text-purple-200 cursor-pointer"
                >
                  取消
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Active Engine Diagnostics Banner (transparent source of truth) */}
        <div className="rounded-xl bg-white dark:bg-[#1B142B] border border-purple-200/80 dark:border-purple-800/60 p-3 flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <div className="flex items-center gap-2 font-bold text-[#241738] dark:text-purple-100">
            <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>
              自作データ100%判定モード（内蔵フォント・添付データ完全除外）
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[#5D4B7A] dark:text-purple-200/85 tabular-nums">
            <span>
              読込元:{' '}
              <strong className="text-[#241738] dark:text-white">
                {diag.source === 'firestore'
                  ? 'Firebase'
                  : diag.source === 'sheets'
                  ? 'スプレッドシート'
                  : diag.source === 'local'
                  ? '端末キャッシュ'
                  : '未読み込み'}
              </strong>
            </span>
            <span>文字種: {diag.charCount}種</span>
            <span>プロトタイプ: {diag.prototypeCount.toLocaleString()}個</span>
            <span>筆順手本: {diag.strokeExemplarCount.toLocaleString()}件</span>
            <span>
              最終更新:{' '}
              {diag.lastTrainedAt
                ? new Date(diag.lastTrainedAt).toLocaleString('ja-JP', {
                    month: 'numeric',
                    day: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  })
                : '未作成'}
            </span>
          </div>
        </div>

        {/* Metrics Row */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <div className="rounded-xl bg-white dark:bg-[#1B142B] border border-purple-200/70 dark:border-purple-800/50 p-3">
            <div className="text-[11px] font-bold text-[#6E5B8C] dark:text-purple-300/75">累計学習データ</div>
            <div className="text-lg font-extrabold text-[#241738] dark:text-purple-50 mt-0.5 tabular-nums">
              {summary.totalSamples.toLocaleString()} <span className="text-xs font-bold">件</span>
            </div>
            <div className="text-[10px] text-[#6E5B8C] dark:text-purple-300/70 mt-0.5">
              手書 {summary.manualSamples} / 取込 {summary.importedSamples}
              {summary.syntheticSamples > 0 ? ` / 旧合成 ${summary.syntheticSamples}` : ''}
            </div>
          </div>
          <div className="rounded-xl bg-white dark:bg-[#1B142B] border border-purple-200/70 dark:border-purple-800/50 p-3">
            <div className="text-[11px] font-bold text-[#6E5B8C] dark:text-purple-300/75">形状プロトタイプ</div>
            <div className="text-lg font-extrabold text-[#241738] dark:text-purple-50 mt-0.5 tabular-nums">
              {summary.prototypeCount.toLocaleString()} <span className="text-xs font-bold">個</span>
            </div>
            <div className="text-[10px] text-[#6E5B8C] dark:text-purple-300/70 mt-0.5">
              {diag.charCount}文字へ圧縮統合済み
            </div>
          </div>
          <div className="rounded-xl bg-white dark:bg-[#1B142B] border border-purple-200/70 dark:border-purple-800/50 p-3">
            <div className="text-[11px] font-bold text-[#6E5B8C] dark:text-purple-300/75">書き順・方向モデル</div>
            <div className="text-lg font-extrabold text-[#241738] dark:text-purple-50 mt-0.5 tabular-nums">
              {summary.strokeExemplarCount.toLocaleString()} <span className="text-xs font-bold">件</span>
            </div>
            <div className="text-[10px] text-[#6E5B8C] dark:text-purple-300/70 mt-0.5">
              手書き実データから抽出
            </div>
          </div>
          <div className="rounded-xl bg-white dark:bg-[#1B142B] border border-purple-200/70 dark:border-purple-800/50 p-3">
            <div className="text-[11px] font-bold text-[#6E5B8C] dark:text-purple-300/75">最新テスト認識率</div>
            <div className="text-lg font-extrabold text-[#241738] dark:text-purple-50 mt-0.5 tabular-nums">
              {report ? `${(report.overallAccuracy * 100).toFixed(1)}%` : '未計測'}
            </div>
            <div className="text-[10px] text-[#6E5B8C] dark:text-purple-300/70 mt-0.5">
              {report && accuracyDelta !== null
                ? `標準比 ${accuracyDelta >= 0 ? '+' : ''}${accuracyDelta.toFixed(1)}pt`
                : '下部のテストで計測'}
            </div>
          </div>
        </div>

        {/* Chronological Workflow Guide Card */}
        <div className="rounded-xl bg-white dark:bg-[#1B142B] border border-purple-200/80 dark:border-purple-800/60 p-3.5 space-y-2">
          <div className="text-xs font-extrabold text-[#241738] dark:text-purple-50">
            データ収集・保存後の操作順番（上から順に進めるだけ）
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-[11px]">
            <div className="rounded-lg bg-purple-50/70 dark:bg-[#261B3E] border border-purple-200/60 dark:border-purple-800/50 p-2.5 space-y-1">
              <div className="font-extrabold text-purple-700 dark:text-purple-300">
                ステップ1：データを集める
              </div>
              <p className="text-[#4B3A69] dark:text-purple-200/85 leading-relaxed">
                <strong>自分で書く場合:</strong> 文字を書いて「保存して次の文字へ」（スプレッドシートへ自動保存）<br />
                <strong>学習者が書いた場合:</strong> 「1-B」でスプレッドシートからサンプル受信
              </p>
            </div>
            <div className="rounded-lg bg-amber-50/70 dark:bg-amber-950/25 border border-amber-200/80 dark:border-amber-800/50 p-2.5 space-y-1">
              <div className="font-extrabold text-amber-800 dark:text-amber-300">
                ステップ2：モデル学習（必須）
              </div>
              <p className="text-[#4B3A69] dark:text-purple-200/85 leading-relaxed">
                「モデルに反映（①形状＋②DLを一括学習）」を押します。20×20 MLP・ペア専門分類器も同時に更新されます。
              </p>
            </div>
            <div className="rounded-lg bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-200/80 dark:border-emerald-800/50 p-2.5 space-y-1">
              <div className="font-extrabold text-emerald-800 dark:text-emerald-300">
                ステップ3：公開・Firebase移行
              </div>
              <p className="text-[#4B3A69] dark:text-purple-200/85 leading-relaxed">
                データは自動ですべてスプレッドシートに保存されます。必要時に管理者がボタンでFirebaseへ一括移行できます。
              </p>
            </div>
          </div>
        </div>

        {/* Status / Progress */}
        {progress && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs font-bold text-purple-700 dark:text-purple-200">
              <span className="flex items-center gap-1.5">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                {progress.phase}
              </span>
              <span>{progress.percent}%</span>
            </div>
            <div className="h-2 rounded-full bg-purple-200/80 dark:bg-purple-950 overflow-hidden">
              <div
                className="h-full bg-purple-600 dark:bg-purple-400 transition-all duration-150"
                style={{ width: `${Math.min(100, Math.max(0, progress.percent))}%` }}
              />
            </div>
          </div>
        )}

        {statusMsg && !progress && (
          <div
            className={`rounded-xl px-3 py-2 text-xs font-bold flex items-center gap-2 border ${
              statusMsg.type === 'ok'
                ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800/60 text-emerald-700 dark:text-emerald-200'
                : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800/60 text-rose-700 dark:text-rose-200'
            }`}
          >
            {statusMsg.type === 'ok' ? (
              <Check className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{statusMsg.text}</span>
          </div>
        )}
      </div>

      {/* STEP 1: Collect & Pull Samples */}
      <section className="rounded-2xl border border-purple-200/80 dark:border-purple-800/60 bg-white dark:bg-[#1E1533] p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-sm font-extrabold text-[#241738] dark:text-purple-50">
              ステップ1-A：自分で手書きデータを書いて保存（1画{RESAMPLE_N}点）
            </h4>
            <p className="text-xs text-[#6E5B8C] dark:text-purple-300/75 mt-0.5">
              書いた文字を「保存して次の文字へ」で登録します。保存し終わったら下のステップ2へ進んでください。
            </p>
          </div>
        </div>

        {/* Mode selector */}
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: 'lower', label: '小文字 a–z' },
            { id: 'upper', label: '大文字 A–Z' },
            { id: 'all', label: '全52文字' },
            { id: 'weak', label: `苦手集中 (${report?.weakChars.length ?? 0})` },
            { id: 'single', label: '単一文字' },
          ].map(m => (
            <button
              key={m.id}
              type="button"
              onClick={() => {
                const next = m.id as CollectMode;
                setCollectMode(next);
                if (next === 'lower' && !ALPHABET_LOWER.includes(targetChar)) setTargetChar('a');
                if (next === 'upper' && !ALPHABET_UPPER.includes(targetChar)) setTargetChar('A');
                if (next === 'weak' && report?.weakChars.length) setTargetChar(report.weakChars[0]);
              }}
              className={`px-3 py-1.5 rounded-xl border text-xs font-bold cursor-pointer transition ${
                collectMode === m.id
                  ? 'bg-purple-600 border-purple-600 text-white'
                  : 'bg-purple-50/70 dark:bg-[#271B42] border-purple-200 dark:border-purple-800/60 text-[#4B3A69] dark:text-purple-200'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        {/* Target Header + Nav */}
        <div className="flex items-center justify-between gap-3 rounded-xl bg-purple-50/80 dark:bg-[#271B42] border border-purple-200/70 dark:border-purple-800/60 px-3.5 py-2.5">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-xl bg-white dark:bg-[#1B142B] border border-purple-300 dark:border-purple-700 flex items-center justify-center text-3xl font-bold text-[#241738] dark:text-purple-50 font-sans">
              {targetChar}
            </div>
            <div>
              <div className="text-xs font-extrabold text-[#241738] dark:text-purple-100">
                現在の学習文字: 「{targetChar}」
              </div>
              <div className="text-[11px] text-[#6E5B8C] dark:text-purple-300/80 tabular-nums">
                この文字の登録数: 手書き {manualSamplesForTarget.length}件 / 合計{' '}
                {summary.countsByChar[targetChar] ?? 0}件
              </div>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => stepTarget(-1)}
              className="p-2 rounded-xl border border-purple-300 dark:border-purple-700 bg-white dark:bg-[#1B142B] hover:bg-purple-100/60 dark:hover:bg-purple-900/40 text-[#3D2B5A] dark:text-purple-200 cursor-pointer"
              aria-label="前の文字"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => stepTarget(1)}
              className="p-2 rounded-xl border border-purple-300 dark:border-purple-700 bg-white dark:bg-[#1B142B] hover:bg-purple-100/60 dark:hover:bg-purple-900/40 text-[#3D2B5A] dark:text-purple-200 cursor-pointer"
              aria-label="次の文字"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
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
          allowPunctuation={false}
          placeholder={`4本線の上に「${targetChar}」を1文字だけ書いてください`}
        />

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-[11px] text-[#6E5B8C] dark:text-purple-300/75 tabular-nums">
            現在の入力: {strokes.filter(s => s.tool !== 'marker').length} 画
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setStrokes([])}
              className="px-3.5 py-2 rounded-xl border border-purple-300 dark:border-purple-700 bg-white dark:bg-[#1B142B] text-xs font-bold text-[#4B3A69] dark:text-purple-200 cursor-pointer"
            >
              書き直す
            </button>
            <button
              type="button"
              disabled={isBusy || strokes.filter(s => s.tool !== 'marker').length === 0}
              onClick={handleSaveManualSample}
              className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold flex items-center gap-1.5 shadow disabled:opacity-40 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{collectMode === 'single' ? 'この文字を保存' : '保存して次の文字へ'}</span>
            </button>
          </div>
        </div>

        {/* Recent manual samples for current letter */}
        {manualSamplesForTarget.length > 0 && (
          <div className="pt-2 border-t border-purple-100 dark:border-purple-800/50 space-y-2">
            <div className="text-[11px] font-bold text-[#6E5B8C] dark:text-purple-300/80">
              「{targetChar}」の手書き登録履歴（最新 {Math.min(12, manualSamplesForTarget.length)}件 · クリックでプレビュー）
            </div>
            <div className="flex flex-wrap gap-1.5">
              {manualSamplesForTarget.slice(0, 12).map(s => (
                <div
                  key={s.id}
                  className="flex items-center gap-1.5 pl-1 pr-2 py-1 rounded-lg bg-purple-50 dark:bg-[#271B42] border border-purple-200/80 dark:border-purple-800/60 text-[11px] text-[#3D2B5A] dark:text-purple-200"
                >
                  <button
                    type="button"
                    onClick={() => setQuickPreviewSample(s)}
                    className="flex items-center gap-1.5 cursor-pointer hover:opacity-85"
                    title="クリックしてプレビュー"
                  >
                    <HandwritingSampleThumbnail sample={s} size={26} isDark={isDark} />
                    <span className="font-bold">{s.label}</span>
                    <span className="opacity-70 tabular-nums">{s.strokeCount ?? 1}画</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteSample(s.id)}
                    className="text-rose-500 hover:text-rose-600 cursor-pointer ml-0.5"
                    aria-label="削除"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Step 1-B: Pull learner-contributed samples from cloud */}
        <div className="pt-3 border-t border-purple-100 dark:border-purple-800/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-xs font-extrabold text-[#241738] dark:text-purple-100">
              ステップ1-B：学習者に書いてもらったデータをスプレッドシートから受信
            </div>
            <p className="text-[11px] text-[#6E5B8C] dark:text-purple-300/75 mt-0.5">
              学習者協力画面のデータは書き込み節約のためスプレッドシートにのみ保存されます。「スプレッドシートから受信」後、下のステップ2を押してください。
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={isBusy || !getStoredHwGasUrl()}
              onClick={handleQuickPullSheetSamples}
              title={!getStoredHwGasUrl() ? '下のステップ3でGAS URLを設定すると有効になります' : undefined}
              className="px-3.5 py-2 rounded-xl border border-emerald-400 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100/90 dark:hover:bg-emerald-900/60 text-xs font-extrabold text-emerald-800 dark:text-emerald-200 flex items-center gap-1.5 disabled:opacity-40 cursor-pointer whitespace-nowrap"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>スプレッドシートから受信</span>
            </button>
            {Boolean(auth.currentUser?.emailVerified) && (
              <button
                type="button"
                disabled={isBusy}
                onClick={handleQuickPullFirestoreSamples}
                className="px-3.5 py-2 rounded-xl border border-indigo-300 dark:border-indigo-700 bg-indigo-50/70 dark:bg-indigo-950/40 hover:bg-indigo-100/80 dark:hover:bg-indigo-900/50 text-xs font-bold text-indigo-800 dark:text-indigo-200 flex items-center gap-1.5 disabled:opacity-40 cursor-pointer whitespace-nowrap"
              >
                <Database className="w-3.5 h-3.5" />
                <span>Firebaseからサンプル取得</span>
              </button>
            )}
          </div>
        </div>
      </section>

      {/* STEP 2: Compile & Train Deep Learning Model */}
      <section className="rounded-2xl border border-indigo-200/90 dark:border-indigo-800/70 bg-gradient-to-br from-indigo-50/80 via-white to-purple-50/70 dark:from-[#1B1734] dark:via-[#1B142C] dark:to-[#22163A] p-4 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <h4 className="text-sm font-extrabold text-[#241738] dark:text-purple-50 flex items-center gap-2">
              <Layers className="w-4 h-4 text-indigo-600 dark:text-indigo-300 shrink-0" />
              <span>ステップ2：モデルへ反映 ＆ ディープラーニング学習（必須）</span>
            </h4>
            <p className="text-xs text-[#5D4B7A] dark:text-purple-200/80 mt-0.5">
              ステップ1で保存・取得したデータを統合し、<strong>①形状・筆順モデル</strong> と <strong>②ディープラーニング（2層MLP）</strong> をまとめて学習・更新します。
            </p>
          </div>
          <button
            type="button"
            disabled={isBusy || samples.length === 0}
            onClick={handleCompileModel}
            className={`px-4 py-2.5 rounded-xl text-xs font-extrabold flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-40 shrink-0 whitespace-nowrap ${
              pendingManualDirty
                ? 'bg-amber-500 hover:bg-amber-400 text-white shadow-md'
                : 'bg-purple-600 hover:bg-purple-500 text-white shadow-sm'
            }`}
          >
            <Layers className="w-4 h-4" />
            <span>
              {pendingManualDirty
                ? '未反映あり・モデルに反映（①形状＋②DL）'
                : 'モデルに反映（①形状＋②DLを一括学習）'}
            </span>
          </button>
        </div>

        {/* Deep Learning (In-Browser 2-Layer MLP) Detailed Monitor */}
        <div className="rounded-xl bg-white/90 dark:bg-[#161127] border border-indigo-200/80 dark:border-indigo-800/60 p-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-7 h-7 rounded-lg bg-indigo-600/15 dark:bg-indigo-500/25 border border-indigo-400/40 flex items-center justify-center shrink-0">
                <Cpu className="w-4 h-4 text-indigo-600 dark:text-indigo-300" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-extrabold text-[#241738] dark:text-indigo-100 flex flex-wrap items-center gap-1.5">
                  <span>② ディープラーニング（2層MLP）詳細</span>
                  <span className="text-[11px] font-bold text-[#5D4B7A] dark:text-purple-200/80">
                    · {deepStatus.trained ? '学習済み・稼働中' : '未学習'}
                  </span>
                </div>
                <div className="text-[10px] text-[#5D4B7A] dark:text-purple-200/70 font-mono truncate">
                  Input({deepStatus.inputDim}) → Dense({deepStatus.hiddenDim}, ReLU) → Softmax({deepStatus.classCount || 'C'})
                  {deepStatus.parameterCount > 0
                    ? ` · ${deepStatus.parameterCount.toLocaleString()} params (${(deepStatus.memoryBytes / 1024).toFixed(1)} KB)`
                    : ''}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={handleRetrainDeepModel}
                disabled={isBusy || diag.prototypeCount < 2}
                title="上の「モデルに反映」で自動実行されます。DLだけ個別にやり直したい時に使います"
                className="px-2.5 py-1 rounded-lg border border-indigo-300 dark:border-indigo-700 bg-white dark:bg-[#1B142B] hover:bg-indigo-50 dark:hover:bg-indigo-950/50 text-indigo-700 dark:text-indigo-200 text-[11px] font-bold inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" />
                <span>DLのみ再学習</span>
              </button>
              <button
                type="button"
                onClick={() => setDeepExpanded(v => !v)}
                className="px-2 py-1 rounded-lg border border-purple-200 dark:border-purple-800 bg-white/80 dark:bg-[#1B142B] text-[#5D4B7A] dark:text-purple-200 text-[10px] font-bold cursor-pointer"
              >
                {deepExpanded ? '閉じる' : '詳細'}
              </button>
            </div>
          </div>

          {deepExpanded && (
            <div className="space-y-2.5">
              {/* Hyperparameter & metric grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2 text-[11px]">
                <div className="rounded-lg bg-purple-50/50 dark:bg-[#1C1632] border border-indigo-100 dark:border-indigo-900/60 px-2.5 py-2">
                  <div className="text-[10px] text-[#6E5B8C] dark:text-purple-300/70 font-bold">訓練正解率</div>
                  <div className="text-sm font-extrabold text-indigo-700 dark:text-indigo-200 tabular-nums mt-0.5">
                    {deepStatus.trained ? `${(deepStatus.trainAccuracy * 100).toFixed(1)}%` : '—'}
                  </div>
                </div>
                <div className="rounded-lg bg-emerald-50/60 dark:bg-emerald-950/25 border border-emerald-200/80 dark:border-emerald-800/50 px-2.5 py-2">
                  <div className="text-[10px] text-emerald-700 dark:text-emerald-300 font-bold">検証正解率 (Val)</div>
                  <div className="text-sm font-extrabold text-emerald-700 dark:text-emerald-200 tabular-nums mt-0.5">
                    {deepStatus.trained && deepStatus.valSampleCount > 0
                      ? `${(deepStatus.valAccuracy * 100).toFixed(1)}%`
                      : '—'}
                  </div>
                  {deepStatus.trained && deepStatus.valSampleCount > 0 && (
                    <div className="text-[9px] text-emerald-700/80 dark:text-emerald-300/70 tabular-nums">
                      Loss {deepStatus.valLoss.toFixed(3)} · {deepStatus.valSampleCount}件
                    </div>
                  )}
                </div>
                <div className="rounded-lg bg-purple-50/50 dark:bg-[#1C1632] border border-indigo-100 dark:border-indigo-900/60 px-2.5 py-2">
                  <div className="text-[10px] text-[#6E5B8C] dark:text-purple-300/70 font-bold">最終 Loss</div>
                  <div className="text-sm font-extrabold text-[#241738] dark:text-white tabular-nums mt-0.5">
                    {deepStatus.trained ? deepStatus.finalLoss.toFixed(3) : '—'}
                  </div>
                </div>
                <div className="rounded-lg bg-purple-50/50 dark:bg-[#1C1632] border border-indigo-100 dark:border-indigo-900/60 px-2.5 py-2">
                  <div className="text-[10px] text-[#6E5B8C] dark:text-purple-300/70 font-bold">ペア専門分類器</div>
                  <div className="text-sm font-extrabold text-purple-700 dark:text-purple-200 tabular-nums mt-0.5">
                    {deepStatus.trained ? `${deepStatus.pairSpecialistCount}組` : '—'}
                  </div>
                </div>
                <div className="rounded-lg bg-purple-50/50 dark:bg-[#1C1632] border border-indigo-100 dark:border-indigo-900/60 px-2.5 py-2">
                  <div className="text-[10px] text-[#6E5B8C] dark:text-purple-300/70 font-bold">温度校正 (T)</div>
                  <div className="text-sm font-extrabold font-mono text-[#241738] dark:text-white tabular-nums mt-0.5">
                    {deepStatus.trained ? deepStatus.temperature.toFixed(2) : '—'}
                  </div>
                </div>
                <div className="rounded-lg bg-purple-50/50 dark:bg-[#1C1632] border border-indigo-100 dark:border-indigo-900/60 px-2.5 py-2">
                  <div className="text-[10px] text-[#6E5B8C] dark:text-purple-300/70 font-bold">学習時間</div>
                  <div className="text-sm font-extrabold text-[#241738] dark:text-white tabular-nums mt-0.5">
                    {deepStatus.trained ? `${deepStatus.trainingMs}ms` : '—'}
                  </div>
                </div>
                <div className="rounded-lg bg-purple-50/50 dark:bg-[#1C1632] border border-indigo-100 dark:border-indigo-900/60 px-2.5 py-2">
                  <div className="text-[10px] text-[#6E5B8C] dark:text-purple-300/70 font-bold">拡張後データ</div>
                  <div className="text-sm font-extrabold text-[#241738] dark:text-white tabular-nums mt-0.5">
                    {deepStatus.trained
                      ? `${deepStatus.augmentedSampleCount.toLocaleString()}件`
                      : '—'}
                  </div>
                  {deepStatus.trained && (
                    <div className="text-[9px] text-[#6E5B8C] dark:text-purple-300/60 tabular-nums">
                      元 {deepStatus.sampleCount}件{deepStatus.usedRawSamples ? ' (生データ)' : ''}
                    </div>
                  )}
                </div>
                <div className="rounded-lg bg-purple-50/50 dark:bg-[#1C1632] border border-indigo-100 dark:border-indigo-900/60 px-2.5 py-2">
                  <div className="text-[10px] text-[#6E5B8C] dark:text-purple-300/70 font-bold">Adam LR / L2</div>
                  <div className="text-xs font-extrabold font-mono text-[#241738] dark:text-white mt-0.5 leading-snug">
                    {deepStatus.baseLr} / {deepStatus.weightDecay}
                  </div>
                </div>
              </div>

              {/* Per-character accuracy chips */}
              {deepStatus.trained && deepStatus.classAccuracies.length > 0 && (() => {
                const weakDeepChars = deepStatus.classAccuracies
                  .filter(c => c.accuracy < 0.95)
                  .sort((a, b) => a.accuracy - b.accuracy || b.count - a.count);
                return (
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[10px]">
                      <span className="font-bold text-[#4B3869] dark:text-purple-200">
                        文字別の訓練精度（クリックでステップ1のその文字へ移動）
                      </span>
                      {weakDeepChars.length > 0 ? (
                        <span className="font-bold text-amber-700 dark:text-amber-300">
                          要強化: {weakDeepChars.slice(0, 6).map(c => `${c.char}(${Math.round(c.accuracy * 100)}%)`).join(' / ')}
                        </span>
                      ) : (
                        <span className="font-bold text-emerald-700 dark:text-emerald-300">
                          全文字 95%以上
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-1 max-h-28 overflow-y-auto pr-0.5">
                      {deepStatus.classAccuracies.map(entry => {
                        const pct = Math.round(entry.accuracy * 100);
                        return (
                          <button
                            key={entry.char}
                            type="button"
                            onClick={() => {
                              setTargetChar(entry.char);
                              setCollectMode('single');
                              setStrokes([]);
                            }}
                            title={`「${entry.char}」: ${entry.correct}/${entry.count} 正解 (${pct}%)`}
                            className={`px-1.5 py-0.5 rounded border text-[10px] font-bold font-mono inline-flex items-center gap-1 cursor-pointer transition hover:scale-105 ${accuracyColorClass(entry.accuracy)}`}
                          >
                            <span>{entry.char}</span>
                            <span className="opacity-80 tabular-nums">{pct}%</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}

              {/* Fusion explanation */}
              <div className="text-[10px] text-[#5D4B7A] dark:text-purple-200/75 flex flex-wrap items-center justify-between gap-1 pt-1.5 border-t border-indigo-100/80 dark:border-indigo-900/50">
                <span>
                  特徴量: 20×20インク密度(400) + 4×4×4 HOGエッジ方向(64) + 比率/穴/罫線/点/横棒(6)
                </span>
                <span>
                  最適化: Adam + Cosine LR + Dropout + 温度校正 + 混同ペア専門分類器
                </span>
              </div>
              {deepStatus.trained && deepStatus.lastTrainedAt > 0 && (
                <div className="text-[9px] font-mono text-[#6E5B8C]/80 dark:text-purple-300/60 break-all">
                  最終DL学習: {new Date(deepStatus.lastTrainedAt).toLocaleString('ja-JP')} · sig: {deepStatus.signature}
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      {/* STEP 3: Publish & Cloud Sync (Google Sheets primary + Admin Firebase migration) */}
      <div className="space-y-3">
        <div className="px-1">
          <h4 className="text-sm font-extrabold text-[#241738] dark:text-purple-50">
            ステップ3：スプレッドシート保存（主）＆ Firebase 移行（管理者ボタン）
          </h4>
          <p className="text-xs text-[#6E5B8C] dark:text-purple-300/75 mt-0.5">
            手書きデータ・モデル更新はすべてGoogleスプレッドシートへ自動保存されます。準備ができたら下の管理者ボタンでFirebaseへ移行できます。
          </p>
        </div>

        {/* Primary Firebase Firestore Sync & Parallel Verification Panel */}
        {Boolean(auth.currentUser?.emailVerified) && (
          <HandwritingFirestoreSyncPanel
            samples={samples}
            model={model}
            isBusyExternal={isBusy}
            onSyncComplete={async info => {
              if (info.pulled) {
                setPendingManualDirty(Boolean(info.pulledSamples));
                await refreshData();
              }
              flash('ok', info.message);
            }}
            onProgress={setProgress}
          />
        )}

        {/* Dedicated Google Spreadsheet Real-Time Sharing Panel (Parallel Verification) */}
        <HandwritingSheetSyncPanel
          samples={samples}
          model={model}
          isBusyExternal={isBusy}
          localDirty={sheetDirty || pendingManualDirty}
          onSyncComplete={async info => {
            setSheetDirty(false);
            if (info.pulled) {
              setPendingManualDirty(Boolean(info.pulledSamples));
              await refreshData();
            }
            flash('ok', info.message);
          }}
        />
      </div>

      {/* STEP 4: Accuracy Benchmark, Import/Cleanup & Sample Table */}
      {/* Section 4A: Accuracy Benchmark & 52-Letter Heatmap */}
      <section className="rounded-2xl border border-purple-200/80 dark:border-purple-800/60 bg-white dark:bg-[#1E1533] p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-sm font-extrabold text-[#241738] dark:text-purple-50 flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-purple-600 dark:text-purple-300" />
              <span>ステップ4：認識率テスト＆文字別ヒートマップ</span>
            </h4>
            <p className="text-xs text-[#6E5B8C] dark:text-purple-300/75 mt-0.5">
              モデル更新後の認識率を全52文字で計測します。文字を押すとステップ1のその文字へ移動します。
            </p>
          </div>
          <button
            type="button"
            disabled={isBusy}
            onClick={handleRunBenchmark}
            className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold flex items-center gap-1.5 shadow disabled:opacity-40 cursor-pointer"
          >
            <BarChart3 className="w-3.5 h-3.5" />
            <span>認識率を測定</span>
          </button>
        </div>

        {report && (
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center gap-3 rounded-xl bg-purple-50/70 dark:bg-[#271B42] border border-purple-200/70 dark:border-purple-800/60 px-3.5 py-2.5 text-xs font-bold text-[#3D2B5A] dark:text-purple-100 tabular-nums">
              <span>全体: {(report.overallAccuracy * 100).toFixed(1)}%</span>
              <span className="opacity-60">|</span>
              <span>標準モデル: {(report.baselineAccuracy * 100).toFixed(1)}%</span>
              <span className="opacity-60">|</span>
              <span>
                検証 {report.usedValidationSamples}件 + 実データ {report.usedRealSamples}件
              </span>
              {report.deepValSampleCount > 0 && (
                <>
                  <span className="opacity-60">|</span>
                  <span className="text-emerald-700 dark:text-emerald-300">
                    MLP検証: {(report.deepValAccuracy * 100).toFixed(1)}% ({report.pairSpecialistCount}ペア)
                  </span>
                </>
              )}
              {report.cnnValAccuracy !== undefined && report.cnnValAccuracy > 0 && (
                <>
                  <span className="opacity-60">|</span>
                  <span className="text-violet-700 dark:text-violet-300">
                    4ch CNN検証: {(report.cnnValAccuracy * 100).toFixed(1)}% ({report.cnnDynamicSpecialists ?? 0}動的専門)
                  </span>
                </>
              )}
              {report.caseOnlyErrorRate !== undefined && (
                <>
                  <span className="opacity-60">|</span>
                  <span className="text-fuchsia-700 dark:text-fuchsia-300">
                    大小文字ミス: {(report.caseOnlyErrorRate * 100).toFixed(1)}%
                  </span>
                </>
              )}
              {report.previousOverallAccuracy !== undefined && (
                <>
                  <span className="opacity-60">|</span>
                  <span
                    className={`font-mono font-bold ${
                      report.overallAccuracy >= report.previousOverallAccuracy
                        ? 'text-emerald-700 dark:text-emerald-300'
                        : 'text-rose-600 dark:text-rose-300'
                    }`}
                  >
                    前回比: {report.overallAccuracy >= report.previousOverallAccuracy ? '+' : ''}
                    {((report.overallAccuracy - report.previousOverallAccuracy) * 100).toFixed(1)}pt
                  </span>
                </>
              )}
              <span className="opacity-60">|</span>
              <span className="text-rose-600 dark:text-rose-300">
                苦手文字: {report.weakChars.length}文字
              </span>
            </div>

            {report.topConfusions && report.topConfusions.length > 0 && (
              <div className="rounded-xl bg-rose-50/60 dark:bg-rose-950/20 border border-rose-200/80 dark:border-rose-800/50 px-3.5 py-2.5 space-y-1.5">
                <div className="text-[11px] font-extrabold text-rose-800 dark:text-rose-200">
                  よく誤認されるペア上位（クリックでステップ1の正解文字へ移動）
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {report.topConfusions.map(item => (
                    <button
                      key={`${item.expected}-${item.predicted}`}
                      type="button"
                      onClick={() => {
                        setTargetChar(item.expected);
                        setCollectMode('single');
                        setStrokes([]);
                      }}
                      className="px-2 py-1 rounded-lg border border-rose-300 dark:border-rose-700 bg-white dark:bg-[#1B142B] hover:bg-rose-100/70 dark:hover:bg-rose-900/30 text-[11px] font-mono font-bold text-rose-800 dark:text-rose-200 inline-flex items-center gap-1 cursor-pointer transition"
                      title={`正解「${item.expected}」を「${item.predicted}」と誤認 (${item.count}回)`}
                    >
                      <span>{item.expected}</span>
                      <span className="opacity-60">→</span>
                      <span className="text-purple-700 dark:text-purple-300">{item.predicted}</span>
                      <span className="text-[10px] opacity-70 tabular-nums">({item.count})</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* 52-letter heatmap */}
        <div className="space-y-3">
          {[
            { title: '小文字 (a–z)', chars: ALPHABET_LOWER },
            { title: '大文字 (A–Z)', chars: ALPHABET_UPPER },
          ].map(group => (
            <div key={group.title} className="space-y-1.5">
              <div className="text-[11px] font-bold text-[#6E5B8C] dark:text-purple-300/80">
                {group.title}
              </div>
              <div className="grid grid-cols-7 sm:grid-cols-13 gap-1.5">
                {group.chars.map(ch => {
                  const st = report?.byChar[ch];
                  const cnt = summary.countsByChar[ch] ?? 0;
                  const isActive = targetChar === ch;
                  return (
                    <button
                      key={ch}
                      type="button"
                      onClick={() => {
                        setTargetChar(ch);
                        setCollectMode('single');
                        setStrokes([]);
                      }}
                      className={`rounded-lg border py-1.5 px-1 flex flex-col items-center justify-center transition cursor-pointer ${
                        st
                          ? accuracyColorClass(st.accuracy)
                          : 'bg-purple-50/60 dark:bg-[#271B42] border-purple-200/70 dark:border-purple-800/50 text-[#3D2B5A] dark:text-purple-200'
                      } ${isActive ? 'ring-2 ring-purple-500 ring-offset-1 dark:ring-offset-[#1E1533]' : ''}`}
                      title={
                        st
                          ? `${ch}: ${(st.accuracy * 100).toFixed(0)}% (データ${cnt}件)`
                          : `${ch}: データ${cnt}件`
                      }
                    >
                      <span className="text-sm font-extrabold leading-none">{ch}</span>
                      <span className="text-[9px] font-bold opacity-80 mt-0.5 leading-none tabular-nums">
                        {st ? `${Math.round(st.accuracy * 100)}%` : `${cnt}件`}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Section 4B: Import Custom Data & Cleanup */}
      <section className="rounded-2xl border border-purple-200/80 dark:border-purple-800/60 bg-white dark:bg-[#1E1533] p-4 space-y-4">
        <h4 className="text-sm font-extrabold text-[#241738] dark:text-purple-50 flex items-center gap-2">
          <Upload className="w-4 h-4 text-purple-600 dark:text-purple-300" />
          <span>補助管理（バックアップ取込・旧合成データ削除）</span>
        </h4>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {/* CSV / JSON Import */}
          <div className="rounded-xl border border-purple-200/70 dark:border-purple-800/50 bg-purple-50/50 dark:bg-[#261B3E] p-3.5 space-y-3">
            <div>
              <div className="text-xs font-extrabold text-[#241738] dark:text-purple-100">
                自作データ取込（JSON / CSV）
              </div>
              <p className="text-[11px] text-[#6E5B8C] dark:text-purple-300/75 mt-1">
                本アプリのJSONバックアップ、または28×28ピクセル形式CSVを読み込んで学習できます。
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#4B3A69] dark:text-purple-200">
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={transposeEmnist}
                  onChange={e => setTransposeEmnist(e.target.checked)}
                  className="accent-purple-600"
                />
                <span>EMNIST転置補正</span>
              </label>
              <select
                value={csvCaseMode}
                onChange={e => setCsvCaseMode(e.target.value as 'upper' | 'lower')}
                className="px-2 py-1 rounded-lg border border-purple-300 dark:border-purple-700 bg-white dark:bg-[#1B142B] text-[11px]"
              >
                <option value="upper">大文字 A–Z</option>
                <option value="lower">小文字 a–z</option>
              </select>
              <select
                value={csvMaxRows}
                onChange={e => setCsvMaxRows(Number(e.target.value))}
                className="px-2 py-1 rounded-lg border border-purple-300 dark:border-purple-700 bg-white dark:bg-[#1B142B] text-[11px]"
              >
                <option value={2600}>最大2,600行</option>
                <option value={5200}>最大5,200行</option>
                <option value={10400}>最大10,400行</option>
              </select>
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,.json,text/csv,application/json"
              onChange={handleFileImport}
              className="hidden"
            />
            <button
              type="button"
              disabled={isBusy}
              onClick={() => fileInputRef.current?.click()}
              className="w-full py-2.5 rounded-xl border-2 border-dashed border-purple-400 dark:border-purple-600 bg-white dark:bg-[#1B142B] hover:bg-purple-50 dark:hover:bg-purple-900/30 text-purple-700 dark:text-purple-200 text-xs font-bold flex items-center justify-center gap-1.5 disabled:opacity-40 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>CSV / JSONファイルを選択して学習</span>
            </button>
          </div>

          {/* Cleanup old synthetic data */}
          <div className="rounded-xl border border-purple-200/70 dark:border-purple-800/50 bg-purple-50/50 dark:bg-[#261B3E] p-3.5 flex flex-col justify-between gap-3">
            <div>
              <div className="text-xs font-extrabold text-[#241738] dark:text-purple-100">
                合成・添付由来データの削除
              </div>
              <p className="text-[11px] text-[#6E5B8C] dark:text-purple-300/75 mt-1">
                過去に生成・保存された合成フォントデータを一括削除します。手書き実データと取込データは保持されます。
              </p>
              <p className="text-[11px] font-bold text-[#4B3A69] dark:text-purple-200 mt-2 tabular-nums">
                現在の旧合成データ: {summary.syntheticSamples.toLocaleString()} 件
              </p>
            </div>
            <button
              type="button"
              disabled={isBusy || summary.syntheticSamples === 0}
              onClick={handlePurgeSynthetic}
              className="w-full py-2.5 rounded-xl border border-rose-300 dark:border-rose-700 bg-white dark:bg-[#1B142B] hover:bg-rose-50 dark:hover:bg-rose-900/30 text-rose-600 dark:text-rose-300 text-xs font-bold flex items-center justify-center gap-1.5 disabled:opacity-40 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>旧合成データを一括削除</span>
            </button>
          </div>
        </div>
      </section>

      {/* Section 4C: Sample Management Table (Preview & Individual Delete) */}
      <HandwritingSampleTable
        samples={samples}
        selectedChar={targetChar}
        isDark={isDark}
        isBusy={isBusy}
        pendingDirty={pendingManualDirty}
        onDeleteSample={handleDeleteSample}
        onDeleteSamplesBatch={handleDeleteSamplesBatch}
        onRecompileModel={handleCompileModel}
      />

      {/* Quick preview modal from Section 1 strip */}
      <HandwritingSampleDetailModal
        sample={quickPreviewSample}
        isDark={isDark}
        isBusy={isBusy}
        onClose={() => setQuickPreviewSample(null)}
        onDelete={handleDeleteSample}
      />
    </div>
  );
};
