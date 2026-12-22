import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  FileSpreadsheet,
  ExternalLink,
  Copy,
  Check,
  RefreshCw,
  Upload,
  Download,
  Code2,
  AlertCircle,
  Loader2,
  X,
  Zap,
  RotateCcw,
  Share2,
  ChevronDown,
  ChevronUp,
  Save,
} from 'lucide-react';
import {
  DEFAULT_HW_CSV_PUB_URL,
  GasSheetInfo,
  buildLearnerShareLink,
  fetchGasSheetInfo,
  getCachedGasSheetInfo,
  getHandwritingGasScriptTemplate,
  getLastPulledSheetTimestamp,
  getLastPushedSheetTimestamp,
  getStoredHwGasUrl,
  isAutoPullFromSheetEnabled,
  isAutoPushToGasEnabled,
  isValidGasWebAppUrl,
  normalizeGasUrl,
  pullHandwritingDataFromGas,
  pushFullDatasetToGas,
  pushModelOnlyToGas,
  resetHandwritingSheetViaGas,
  setAutoPullFromSheetEnabled,
  setAutoPushToGasEnabled,
  setStoredHwGasUrl,
} from '../utils/handwritingSheets';
import { CompiledHandwritingModel } from '../utils/handwritingRecognizer';
import { TrainingProgress, TrainingSample } from '../utils/handwritingTrainer';

type ConfirmAction = 'push_full' | 'push_model' | 'pull_full' | 'reset_sheet' | null;

interface HandwritingSheetSyncPanelProps {
  samples: TrainingSample[];
  model: CompiledHandwritingModel | null;
  isBusyExternal: boolean;
  localDirty: boolean;
  onSyncComplete: (info: {
    pulled?: boolean;
    pulledSamples?: boolean;
    message: string;
  }) => Promise<void> | void;
  onProgress?: (p: TrainingProgress | null) => void;
}

function formatDateTime(ts: number): string {
  if (!ts) return '未同期';
  try {
    return new Date(ts).toLocaleString('ja-JP', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return String(ts);
  }
}

export const HandwritingSheetSyncPanel: React.FC<HandwritingSheetSyncPanelProps> = ({
  samples,
  model,
  isBusyExternal,
  localDirty,
  onSyncComplete,
  onProgress,
}) => {
  const [savedGasUrl, setSavedGasUrl] = useState<string>(() => getStoredHwGasUrl());
  const [gasUrlInput, setGasUrlInput] = useState<string>(() => getStoredHwGasUrl());
  const [sheetInfo, setSheetInfo] = useState<GasSheetInfo | null>(() => getCachedGasSheetInfo());
  const [isCheckingMeta, setIsCheckingMeta] = useState(false);

  const [autoPush, setAutoPush] = useState<boolean>(() => isAutoPushToGasEnabled());
  const [autoPull, setAutoPull] = useState<boolean>(() => isAutoPullFromSheetEnabled());

  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [progress, setProgress] = useState<TrainingProgress | null>(null);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [showScript, setShowScript] = useState<boolean>(() => !getStoredHwGasUrl());
  const [copiedScript, setCopiedScript] = useState(false);
  const [copiedShareLink, setCopiedShareLink] = useState(false);
  const [confirmAction, setConfirmAction] = useState<ConfirmAction>(null);

  const gasScript = useMemo(() => getHandwritingGasScriptTemplate(), []);

  const localCounts = useMemo(() => {
    let protoCount = 0;
    let strokeCount = 0;
    if (model) {
      for (const list of Object.values(model.prototypesByChar || {})) protoCount += list.length;
      for (const list of Object.values(model.strokeModelsByChar || {})) strokeCount += list.length;
    }
    return { sampleCount: samples.length, protoCount, strokeCount };
  }, [samples, model]);

  const setProgressBoth = useCallback(
    (p: TrainingProgress | null) => {
      setProgress(p);
      onProgress?.(p);
    },
    [onProgress]
  );

  const refreshMeta = useCallback(async (urlOverride?: string) => {
    const target = urlOverride !== undefined ? normalizeGasUrl(urlOverride) : savedGasUrl;
    if (!target || !isValidGasWebAppUrl(target)) return;
    setIsCheckingMeta(true);
    try {
      const info = await fetchGasSheetInfo(target);
      setSheetInfo(info);
      setNotice({
        type: 'ok',
        text: `接続確認OK: 「${info.spreadsheetTitle}」（サンプル${info.meta.sampleCount.toLocaleString()}件 / プロトタイプ${info.meta.prototypeCount.toLocaleString()}個）`,
      });
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'GASへの接続確認に失敗しました',
      });
    } finally {
      setIsCheckingMeta(false);
    }
  }, [savedGasUrl]);

  useEffect(() => {
    if (!savedGasUrl) return;
    let active = true;
    (async () => {
      try {
        const info = await fetchGasSheetInfo(savedGasUrl);
        if (active) setSheetInfo(info);
      } catch {
        // Keep cached info quietly on mount
      }
    })();
    return () => {
      active = false;
    };
  }, [savedGasUrl]);

  const handleSaveGasUrl = useCallback(async () => {
    const trimmed = gasUrlInput.trim();
    if (!trimmed) {
      setStoredHwGasUrl('');
      setSavedGasUrl('');
      setSheetInfo(null);
      setNotice({ type: 'ok', text: 'GASウェブアプリURLを解除しました。' });
      return;
    }
    if (!isValidGasWebAppUrl(trimmed)) {
      setNotice({
        type: 'err',
        text: '有効なGASウェブアプリURL（https://script.google.com/macros/s/.../exec）を入力してください。',
      });
      return;
    }
    const clean = normalizeGasUrl(trimmed);
    setStoredHwGasUrl(clean);
    setSavedGasUrl(clean);
    setGasUrlInput(clean);
    await refreshMeta(clean);
  }, [gasUrlInput, refreshMeta]);

  const handleCopyScript = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(gasScript);
      setCopiedScript(true);
      setTimeout(() => setCopiedScript(false), 2000);
    } catch {
      setNotice({ type: 'err', text: 'スクリプトのコピーに失敗しました' });
    }
  }, [gasScript]);

  const handleCopyShareLink = useCallback(async () => {
    const link = buildLearnerShareLink(savedGasUrl);
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      setCopiedShareLink(true);
      setTimeout(() => setCopiedShareLink(false), 2000);
      setNotice({
        type: 'ok',
        text: '学習者端末用の共有リンクをコピーしました。開くだけでこのスプレッドシートからの自動読み取りが有効になります。',
      });
    } catch {
      setNotice({ type: 'err', text: 'リンクのコピーに失敗しました' });
    }
  }, [savedGasUrl]);

  const executePushFull = useCallback(async () => {
    setConfirmAction(null);
    if (!savedGasUrl) return;
    if (samples.length === 0) {
      setNotice({ type: 'err', text: '先に手書き文字データを登録または学習してください。' });
      return;
    }
    setBusyAction('push_full');
    setNotice(null);
    try {
      const res = await pushFullDatasetToGas({
        gasUrl: savedGasUrl,
        samples,
        model,
        onProgress: setProgressBoth,
      });
      if (res.remoteInfo) setSheetInfo(res.remoteInfo);
      const msg = res.verified
        ? `GAS経由で全${res.sampleCount.toLocaleString()}件・プロトタイプ${res.prototypeCount.toLocaleString()}個をスプレッドシートに書き起こし、反映を確認しました`
        : `全${res.sampleCount.toLocaleString()}件をGASへ送信しました（数秒後に「状態更新」で反映件数を確認できます）`;
      setNotice({ type: 'ok', text: msg });
      await onSyncComplete({ message: msg });
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'GASへの書き起こしに失敗しました',
      });
    } finally {
      setBusyAction(null);
      setProgressBoth(null);
    }
  }, [savedGasUrl, samples, model, setProgressBoth, onSyncComplete]);

  const executePushModel = useCallback(async () => {
    setConfirmAction(null);
    if (!savedGasUrl || !model) {
      setNotice({ type: 'err', text: '先に認識モデルを統合・学習してください。' });
      return;
    }
    setBusyAction('push_model');
    setNotice(null);
    try {
      const res = await pushModelOnlyToGas({
        gasUrl: savedGasUrl,
        model,
        totalSampleCount: samples.length,
        onProgress: setProgressBoth,
      });
      if (res.remoteInfo) setSheetInfo(res.remoteInfo);
      const msg = res.verified
        ? `最新モデル（プロトタイプ${res.prototypeCount.toLocaleString()}個）をGAS経由で即時反映しました`
        : `最新モデルをGASへ送信しました`;
      setNotice({ type: 'ok', text: msg });
      await onSyncComplete({ message: msg });
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'モデル反映に失敗しました',
      });
    } finally {
      setBusyAction(null);
      setProgressBoth(null);
    }
  }, [savedGasUrl, model, samples.length, setProgressBoth, onSyncComplete]);

  const executePullFull = useCallback(async () => {
    setConfirmAction(null);
    if (!savedGasUrl) return;
    setBusyAction('pull_full');
    setNotice(null);
    try {
      const res = await pullHandwritingDataFromGas({
        gasUrl: savedGasUrl,
        force: true,
        includeSamples: true,
        onProgress: setProgressBoth,
      });
      const msg = `スプレッドシートから最新データ（サンプル${res.sampleCount.toLocaleString()}件 / プロトタイプ${res.prototypeCount.toLocaleString()}個）を受信しました（続けて「ステップ2：モデルに反映」を実行できます）`;
      setNotice({ type: 'ok', text: msg });
      await onSyncComplete({ pulled: true, pulledSamples: true, message: msg });
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'スプレッドシートからの受信に失敗しました',
      });
    } finally {
      setBusyAction(null);
      setProgressBoth(null);
    }
  }, [savedGasUrl, setProgressBoth, onSyncComplete]);

  const executeResetSheet = useCallback(async () => {
    setConfirmAction(null);
    if (!savedGasUrl) return;
    setBusyAction('reset_sheet');
    setNotice(null);
    try {
      await resetHandwritingSheetViaGas(savedGasUrl);
      await refreshMeta(savedGasUrl);
      setNotice({ type: 'ok', text: '専用スプレッドシートの全タブを初期化しました。' });
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'リセットに失敗しました',
      });
    } finally {
      setBusyAction(null);
    }
  }, [savedGasUrl, refreshMeta]);

  const handleToggleAutoPush = useCallback((next: boolean) => {
    setAutoPush(next);
    setAutoPushToGasEnabled(next);
  }, []);

  const handleToggleAutoPull = useCallback((next: boolean) => {
    setAutoPull(next);
    setAutoPullFromSheetEnabled(next);
  }, []);

  const isBusy = isBusyExternal || busyAction !== null;
  const lastPulledAt = getLastPulledSheetTimestamp();
  const lastPushedAt = getLastPushedSheetTimestamp();

  const confirmModalCopy = useMemo(() => {
    if (confirmAction === 'push_full') {
      return {
        title: '全データをGAS経由でスプレッドシートへ書き起こし',
        body: `専用スプレッドシートの内容を上書きし、全 ${localCounts.sampleCount.toLocaleString()} 件のサンプルと ${localCounts.protoCount.toLocaleString()} 個の形状プロトタイプを順次送信します（数秒〜数十秒かかります）。実行してよろしいですか？`,
        confirmLabel: '書き起こして反映する',
        destructive: false,
      };
    }
    if (confirmAction === 'push_model') {
      return {
        title: '学習済みモデルのみGAS経由で即時反映',
        body: `ModelPrototypes（${localCounts.protoCount.toLocaleString()}個）と ModelStrokes を更新します。Samplesタブは保持され、学習者端末へ素早く反映できます。実行してよろしいですか？`,
        confirmLabel: 'モデルを即時反映',
        destructive: false,
      };
    }
    if (confirmAction === 'pull_full') {
      return {
        title: 'スプレッドシートから最新データを受信・反映',
        body: 'GAS経由でスプレッドシート上のサンプル・学習済みモデルを取得し、この端末のローカルDBへ保存して認識モデルを更新します。よろしいですか？',
        confirmLabel: '受信して反映する',
        destructive: false,
      };
    }
    if (confirmAction === 'reset_sheet') {
      return {
        title: '専用スプレッドシートの内容をリセット',
        body: 'スプレッドシートの Meta / ModelPrototypes / ModelStrokes / Samples タブのデータをすべて消去し、見出し行のみに戻します。よろしいですか？',
        confirmLabel: 'リセットする',
        destructive: true,
      };
    }
    return null;
  }, [confirmAction, localCounts]);

  return (
    <section className="rounded-2xl border border-purple-200/80 dark:border-purple-800/60 bg-white dark:bg-[#1E1533] p-4 space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h4 className="text-sm font-extrabold text-[#241738] dark:text-purple-50 flex items-center gap-2">
            <FileSpreadsheet className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <span>専用スプレッドシート GAS リアルタイム連携（Leap words とは別管理）</span>
          </h4>
          <p className="text-xs text-[#6E5B8C] dark:text-purple-300/75 mt-0.5">
            Googleアカウント連携不要。専用スプレッドシートの GAS ウェブアプリ経由で書き込み・リアルタイム反映・学習者端末での読み取りを行います。
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowScript(prev => !prev)}
          className="px-3 py-1.5 rounded-xl border border-purple-300 dark:border-purple-700 bg-purple-50/70 dark:bg-[#271B42] hover:bg-purple-100/70 dark:hover:bg-purple-900/40 text-xs font-bold text-[#3D2B5A] dark:text-purple-200 flex items-center gap-1.5 cursor-pointer"
        >
          <Code2 className="w-3.5 h-3.5" />
          <span>GASスクリプト</span>
          {showScript ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </button>
      </div>

      {/* Inline status notice */}
      {notice && !progress && (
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

      {/* Progress */}
      {progress && (
        <div className="space-y-1.5 rounded-xl border border-purple-200 dark:border-purple-800/60 bg-purple-50/60 dark:bg-[#261B3E] p-3">
          <div className="flex items-center justify-between text-xs font-bold text-purple-700 dark:text-purple-200">
            <span className="flex items-center gap-1.5">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              {progress.phase}
            </span>
            <span className="tabular-nums">{progress.percent}%</span>
          </div>
          <div className="h-2 rounded-full bg-purple-200/80 dark:bg-purple-950 overflow-hidden">
            <div
              className="h-full bg-emerald-600 dark:bg-emerald-400 transition-all duration-150"
              style={{ width: `${Math.min(100, Math.max(0, progress.percent))}%` }}
            />
          </div>
        </div>
      )}

      {/* GAS URL Config */}
      <div className="rounded-xl border border-purple-200/70 dark:border-purple-800/50 bg-purple-50/40 dark:bg-[#261B3E] p-3 space-y-2">
        <label className="block text-[11px] font-extrabold text-[#241738] dark:text-purple-100">
          手書きデータ専用 GAS ウェブアプリ URL（ランキング・Leap words とは別のURL）
        </label>
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
          <input
            type="url"
            value={gasUrlInput}
            onChange={e => setGasUrlInput(e.target.value)}
            placeholder="https://script.google.com/macros/s/AKfycb.../exec"
            className="flex-1 min-w-0 px-3 py-2 rounded-lg border border-purple-300 dark:border-purple-700 bg-white dark:bg-[#1B142B] text-xs font-mono text-[#241738] dark:text-purple-100"
          />
          <button
            type="button"
            disabled={isBusy || isCheckingMeta}
            onClick={handleSaveGasUrl}
            className="px-3.5 py-2 rounded-lg bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40 shrink-0"
          >
            {isCheckingMeta ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            <span>保存・接続確認</span>
          </button>
        </div>
      </div>

      {/* Learner Published CSV Source (read-only) */}
      <div className="rounded-xl border border-purple-200/70 dark:border-purple-800/50 bg-purple-50/30 dark:bg-[#231938] p-3 space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] font-extrabold text-[#241738] dark:text-purple-100">
            学習者端末の読み込み元（公開CSV・GAS実行枠消費ゼロ）
          </span>
          <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
            Meta確認 → 更新時のみ ModelPrototypes / ModelStrokes 取得
          </span>
        </div>
        <div className="px-2.5 py-1.5 rounded-lg border border-purple-200/80 dark:border-purple-800/60 bg-white/80 dark:bg-[#1B142B] text-[10px] font-mono text-[#4B3A69] dark:text-purple-200/85 break-all select-all">
          {DEFAULT_HW_CSV_PUB_URL}
        </div>
      </div>

      {/* Connected Sheet Card & Actions */}
      {savedGasUrl && (
        <div className="rounded-xl border border-emerald-200/80 dark:border-emerald-800/60 bg-emerald-50/40 dark:bg-emerald-950/20 p-3.5 space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="text-xs font-extrabold text-[#241738] dark:text-purple-50 truncate">
                {sheetInfo?.spreadsheetTitle || '専用スプレッドシート（GAS接続済み）'}
              </div>
              <div className="text-[10px] font-mono text-[#6E5B8C] dark:text-purple-300/75 truncate max-w-md mt-0.5">
                {savedGasUrl}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {sheetInfo?.sheetUrl && (
                <a
                  href={sheetInfo.sheetUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-2.5 py-1.5 rounded-lg border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-[#1B142B] text-[11px] font-bold text-emerald-700 dark:text-emerald-300 flex items-center gap-1 hover:bg-emerald-50 dark:hover:bg-emerald-900/30"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>シートを開く</span>
                </a>
              )}
              <button
                type="button"
                onClick={handleCopyShareLink}
                className="px-2.5 py-1.5 rounded-lg border border-purple-300 dark:border-purple-700 bg-white dark:bg-[#1B142B] text-[11px] font-bold text-[#3D2B5A] dark:text-purple-200 flex items-center gap-1 cursor-pointer hover:bg-purple-50 dark:hover:bg-purple-900/30"
              >
                {copiedShareLink ? (
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                ) : (
                  <Share2 className="w-3.5 h-3.5" />
                )}
                <span>{copiedShareLink ? 'コピー済' : '学習者共有リンク'}</span>
              </button>
              <button
                type="button"
                disabled={isBusy || isCheckingMeta}
                onClick={() => refreshMeta()}
                className="p-1.5 rounded-lg border border-purple-200 dark:border-purple-700 bg-white dark:bg-[#1B142B] text-[#3D2B5A] dark:text-purple-200 cursor-pointer disabled:opacity-40"
                title="スプレッドシートの状態を更新"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isCheckingMeta ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>

          {/* Metrics */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
            <div className="rounded-lg bg-white/90 dark:bg-[#1B142B] border border-purple-200/60 dark:border-purple-800/50 px-2.5 py-2">
              <div className="text-[10px] font-bold text-[#6E5B8C] dark:text-purple-300/70">シート内サンプル</div>
              <div className="text-sm font-extrabold text-[#241738] dark:text-purple-50 tabular-nums">
                {sheetInfo ? `${sheetInfo.meta.sampleCount.toLocaleString()}件` : '—'}
              </div>
            </div>
            <div className="rounded-lg bg-white/90 dark:bg-[#1B142B] border border-purple-200/60 dark:border-purple-800/50 px-2.5 py-2">
              <div className="text-[10px] font-bold text-[#6E5B8C] dark:text-purple-300/70">形状プロトタイプ</div>
              <div className="text-sm font-extrabold text-[#241738] dark:text-purple-50 tabular-nums">
                {sheetInfo ? `${sheetInfo.meta.prototypeCount.toLocaleString()}個` : '—'}
              </div>
            </div>
            <div className="rounded-lg bg-white/90 dark:bg-[#1B142B] border border-purple-200/60 dark:border-purple-800/50 px-2.5 py-2">
              <div className="text-[10px] font-bold text-[#6E5B8C] dark:text-purple-300/70">最終反映（シート）</div>
              <div className="text-[11px] font-extrabold text-[#241738] dark:text-purple-50 tabular-nums mt-0.5">
                {formatDateTime(sheetInfo?.meta.updatedAt || lastPushedAt)}
              </div>
            </div>
            <div className="rounded-lg bg-white/90 dark:bg-[#1B142B] border border-purple-200/60 dark:border-purple-800/50 px-2.5 py-2">
              <div className="text-[10px] font-bold text-[#6E5B8C] dark:text-purple-300/70">この端末の最終受信</div>
              <div className="text-[11px] font-extrabold text-[#241738] dark:text-purple-50 tabular-nums mt-0.5">
                {formatDateTime(lastPulledAt)}
              </div>
            </div>
          </div>

          {localDirty && (
            <div className="rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 px-3 py-2 text-[11px] font-bold text-amber-800 dark:text-amber-200">
              モデル再統合後、変更内容を確実に行き渡らせるため「モデルのみ即時反映」または「全データを書き起こし」を実行できます。
            </div>
          )}

          {/* Action Buttons (ordered chronologically: Pull from sheet -> Publish model -> Full overwrite -> Reset) */}
          <div className="space-y-2">
            <div className="text-[11px] text-[#5D4B7A] dark:text-purple-200/80">
              操作順: 学習者データを取り込む時は「① シートから受信」→ 上のステップ2でモデル更新 →「③ モデルのみ即時反映」
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={isBusy}
                onClick={() => setConfirmAction('pull_full')}
                className="px-3.5 py-2 rounded-xl border border-purple-300 dark:border-purple-700 bg-white dark:bg-[#1B142B] hover:bg-purple-50 dark:hover:bg-purple-900/30 text-[#3D2B5A] dark:text-purple-100 text-xs font-bold flex items-center gap-1.5 disabled:opacity-40 cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                <span>① シートから受信</span>
              </button>

              <button
                type="button"
                disabled={isBusy || !model}
                onClick={() => setConfirmAction('push_model')}
                className="px-3.5 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs disabled:opacity-40 cursor-pointer whitespace-nowrap"
              >
                <Zap className="w-3.5 h-3.5" />
                <span>③ モデルのみ即時反映</span>
              </button>

              <button
                type="button"
                disabled={isBusy || samples.length === 0}
                onClick={() => setConfirmAction('push_full')}
                className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs disabled:opacity-40 cursor-pointer whitespace-nowrap"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>全データを書き起こし（{localCounts.sampleCount.toLocaleString()}件）</span>
              </button>

              <button
                type="button"
                disabled={isBusy}
                onClick={() => setConfirmAction('reset_sheet')}
                className="px-3 py-2 rounded-xl border border-rose-200 dark:border-rose-800/70 bg-white dark:bg-[#1B142B] hover:bg-rose-50 dark:hover:bg-rose-900/30 text-rose-600 dark:text-rose-300 text-xs font-bold flex items-center gap-1.5 disabled:opacity-40 cursor-pointer ml-auto whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>シート初期化</span>
              </button>
            </div>
          </div>

          {/* Real-time toggles */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-5 pt-2 border-t border-emerald-200/60 dark:border-emerald-800/50 text-[11px] font-bold text-[#3D2B5A] dark:text-purple-200">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={autoPush}
                onChange={e => handleToggleAutoPush(e.target.checked)}
                className="accent-emerald-600"
              />
              <span>追加・削除・モデル更新をGASで自動リアルタイム反映</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={autoPull}
                onChange={e => handleToggleAutoPull(e.target.checked)}
                className="accent-purple-600"
              />
              <span>この端末で更新を自動受信（60秒ごと＆タブ復帰時）</span>
            </label>
          </div>
        </div>
      )}

      {/* Collapsible GAS script & setup guide */}
      {showScript && (
        <div className="rounded-xl border border-purple-200/80 dark:border-purple-800/60 bg-purple-50/50 dark:bg-[#23183A] p-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-extrabold text-[#241738] dark:text-purple-100">
              専用スプレッドシート用 GAS セットアップ手順
            </div>
            <button
              type="button"
              onClick={handleCopyScript}
              className="px-3 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-500 text-white text-[11px] font-bold flex items-center gap-1.5 cursor-pointer"
            >
              {copiedScript ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedScript ? 'コピーしました' : 'GASコードをコピー'}</span>
            </button>
          </div>

          <ol className="list-decimal list-inside text-[11px] text-[#4B3A69] dark:text-purple-200/85 space-y-1 leading-relaxed">
            <li>Leap words やランキングとは<strong>別の新規 Google スプレッドシート</strong>を作成します。</li>
            <li>メニューの「拡張機能」→「Apps Script」を開き、既存コードを削除して下のコードを貼り付けて保存します。</li>
            <li>右上の「デプロイ」→「新しいデプロイ」→ 種類「ウェブアプリ」を選択します。</li>
            <li>「次のユーザーとして実行: <strong>自分</strong>」「アクセスできるユーザー: <strong>全員</strong>」でデプロイします。</li>
            <li>発行されたウェブアプリ URL（<code>.../exec</code>）を上の入力欄に貼り付けて「保存・接続確認」を押します。</li>
          </ol>

          <pre className="max-h-56 overflow-auto rounded-lg bg-[#1A132A] text-purple-100 p-3 text-[10px] leading-relaxed font-mono border border-purple-800/70">
            <code>{gasScript}</code>
          </pre>
        </div>
      )}

      {/* Custom Explicit Confirmation Modal */}
      {confirmAction && confirmModalCopy && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="hw-gas-confirm-title"
        >
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#1E1533] border border-purple-200 dark:border-purple-700 shadow-2xl p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <h5
                id="hw-gas-confirm-title"
                className="text-sm font-extrabold text-[#241738] dark:text-purple-50"
              >
                {confirmModalCopy.title}
              </h5>
              <button
                type="button"
                onClick={() => setConfirmAction(null)}
                className="p-1 rounded-lg text-[#6E5B8C] dark:text-purple-300 hover:bg-purple-100/70 dark:hover:bg-purple-900/40 cursor-pointer"
                aria-label="閉じる"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-[#4B3A69] dark:text-purple-200/85 leading-relaxed">
              {confirmModalCopy.body}
            </p>
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setConfirmAction(null)}
                className="px-3.5 py-2 rounded-xl border border-purple-200 dark:border-purple-700 text-xs font-bold text-[#4B3A69] dark:text-purple-200 cursor-pointer hover:bg-purple-50 dark:hover:bg-purple-900/30"
              >
                キャンセル
              </button>
              <button
                type="button"
                onClick={() => {
                  if (confirmAction === 'push_full') executePushFull();
                  else if (confirmAction === 'push_model') executePushModel();
                  else if (confirmAction === 'pull_full') executePullFull();
                  else if (confirmAction === 'reset_sheet') executeResetSheet();
                }}
                className={`px-4 py-2 rounded-xl text-white text-xs font-bold cursor-pointer ${
                  confirmModalCopy.destructive
                    ? 'bg-rose-600 hover:bg-rose-500'
                    : 'bg-emerald-600 hover:bg-emerald-500'
                }`}
              >
                {confirmModalCopy.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
