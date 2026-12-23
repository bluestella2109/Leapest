import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Database,
  RefreshCw,
  Upload,
  Download,
  Check,
  AlertCircle,
  Loader2,
  RotateCcw,
  ShieldCheck,
  Layers,
} from 'lucide-react';
import {
  FirestoreModelMeta,
  FirestoreSyncPrefs,
  fetchFirestoreModelMeta,
  fetchFirestoreSampleCount,
  getFirestoreSyncPrefs,
  getLastFirestorePulledAt,
  getLastFirestorePushedAt,
  isCurrentUserFirestoreAdmin,
  pullHandwritingModelFromFirestore,
  pullSamplesFromFirestore,
  pushModelToFirestore,
  pushSamplesBatchToFirestore,
  resetHandwritingModelInFirestore,
  setFirestoreSyncPrefs,
} from '../utils/handwritingFirestore';
import { CompiledHandwritingModel, RESAMPLE_N } from '../utils/handwritingRecognizer';
import { TrainingProgress, TrainingSample } from '../utils/handwritingTrainer';
import { getCachedGasSheetInfo, migrateSheetsToFirestore } from '../utils/handwritingSheets';
import { auth } from '../firebase';
import { FirestoreMigrationPanel } from './FirestoreMigrationPanel';

type FsConfirmAction =
  | 'migrate_from_sheets'
  | 'push_full'
  | 'push_model'
  | 'pull_samples'
  | 'reset_model'
  | null;

interface HandwritingFirestoreSyncPanelProps {
  samples: TrainingSample[];
  model: CompiledHandwritingModel | null;
  isBusyExternal: boolean;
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

export const HandwritingFirestoreSyncPanel: React.FC<HandwritingFirestoreSyncPanelProps> = ({
  samples,
  model,
  isBusyExternal,
  onSyncComplete,
  onProgress,
}) => {
  const [prefs, setPrefs] = useState<FirestoreSyncPrefs>(() => getFirestoreSyncPrefs());
  const [isAdminUser, setIsAdminUser] = useState<boolean>(false);
  const [remoteMeta, setRemoteMeta] = useState<FirestoreModelMeta | null>(null);
  const [remoteSampleCount, setRemoteSampleCount] = useState<number | null>(null);
  const [isChecking, setIsChecking] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [progress, setProgress] = useState<TrainingProgress | null>(null);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [confirmAction, setConfirmAction] = useState<FsConfirmAction>(null);
  const [showMigration, setShowMigration] = useState(true);

  const localCounts = useMemo(() => {
    let protoCount = 0;
    let strokeCount = 0;
    if (model) {
      for (const list of Object.values(model.prototypesByChar || {})) protoCount += list.length;
      for (const list of Object.values(model.strokeModelsByChar || {})) strokeCount += list.length;
    }
    let highResSamples = 0;
    for (const s of samples) {
      const ptsLen = s.orderedStrokes?.[0]?.pts?.length ?? 0;
      if (ptsLen >= RESAMPLE_N) highResSamples++;
    }
    return {
      sampleCount: samples.length,
      protoCount,
      strokeCount,
      highResSamples,
    };
  }, [samples, model]);

  const sheetCache = useMemo(() => getCachedGasSheetInfo(), [remoteMeta, busyAction]);

  const setProgressBoth = useCallback(
    (p: TrainingProgress | null) => {
      setProgress(p);
      onProgress?.(p);
    },
    [onProgress]
  );

  const refreshStatus = useCallback(async (quiet = false) => {
    if (!auth.currentUser?.emailVerified) {
      setIsAdminUser(false);
      setRemoteMeta(null);
      setRemoteSampleCount(null);
      return;
    }
    setIsChecking(true);
    try {
      const admin = await isCurrentUserFirestoreAdmin();
      setIsAdminUser(admin);
      const [meta, count] = await Promise.all([
        fetchFirestoreModelMeta(),
        fetchFirestoreSampleCount(admin).catch(() => null),
      ]);
      setRemoteMeta(meta);
      setRemoteSampleCount(count);
      if (!quiet) {
        setNotice({
          type: 'ok',
          text: meta
            ? `Firestore接続OK（サンプル${(count ?? meta.sampleCount).toLocaleString()}件 / モデル${meta.prototypeCount.toLocaleString()}個 / ${meta.pointsPerStroke}点/画）`
            : `Firestore接続OK（公開モデル未作成・保存済みサンプル ${(count ?? 0).toLocaleString()}件）`,
        });
      }
    } catch (err) {
      if (!quiet) {
        setNotice({
          type: 'err',
          text: err instanceof Error ? err.message : 'Firestore状態の取得に失敗しました',
        });
      }
    } finally {
      setIsChecking(false);
    }
  }, []);

  useEffect(() => {
    void refreshStatus(true);
  }, [refreshStatus]);

  const updatePref = useCallback((patch: Partial<FirestoreSyncPrefs>) => {
    const next = setFirestoreSyncPrefs(patch);
    setPrefs(next);
  }, []);

  const executeMigrateFromSheets = useCallback(async () => {
    setConfirmAction(null);
    setBusyAction('migrate_from_sheets');
    setNotice(null);
    try {
      const res = await migrateSheetsToFirestore({
        onProgress: setProgressBoth,
      });
      await refreshStatus(true);
      const srcLabel = res.sourceUsed === 'gas' ? 'GAS' : '公開CSV';
      const msg = `スプレッドシート(${srcLabel}) → Firebase移行完了：サンプル新規${res.uploadedSamples.toLocaleString()}件送信（既同期${res.skippedSamples.toLocaleString()}件省略 / シート読込${res.pulledSamples.toLocaleString()}件）・モデル${res.prototypeCount.toLocaleString()}個（変更${res.writtenModelShards}文字書込）`;
      setNotice({ type: 'ok', text: msg });
      await onSyncComplete({ pulled: true, pulledSamples: true, message: msg });
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'スプレッドシート → Firebase移行に失敗しました',
      });
    } finally {
      setBusyAction(null);
      setProgressBoth(null);
    }
  }, [setProgressBoth, refreshStatus, onSyncComplete]);

  const executePushFull = useCallback(async () => {
    setConfirmAction(null);
    if (samples.length === 0) {
      setNotice({ type: 'err', text: '先にローカルの手書きサンプルを用意してください。' });
      return;
    }
    setBusyAction('push_full');
    setNotice(null);
    try {
      const batchRes = await pushSamplesBatchToFirestore(samples, setProgressBoth);
      let modelMsg = '';
      if (model) {
        const mRes = await pushModelToFirestore({
          model,
          sampleCount: Math.max(samples.length, batchRes.total),
          onProgress: setProgressBoth,
        });
        modelMsg =
          mRes.writtenShards === 0 && mRes.metaSkipped
            ? '・モデルは変更なしのため書込0件'
            : `・モデル変更${mRes.writtenShards}文字分のみ書込（${mRes.skippedShards}文字省略）`;
      }
      await refreshStatus(true);
      const msg =
        batchRes.uploaded === 0
          ? `サンプル${batchRes.skipped.toLocaleString()}件は同期済みのため書込0件で完了${modelMsg}`
          : `Firestoreへ未同期${batchRes.uploaded.toLocaleString()}件を送信（既同期${batchRes.skipped.toLocaleString()}件省略）${modelMsg}`;
      setNotice({ type: 'ok', text: msg });
      await onSyncComplete({ message: msg });
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Firestoreへの全件送信に失敗しました',
      });
    } finally {
      setBusyAction(null);
      setProgressBoth(null);
    }
  }, [samples, model, setProgressBoth, refreshStatus, onSyncComplete]);

  const executePushModel = useCallback(async () => {
    setConfirmAction(null);
    if (!model) {
      setNotice({ type: 'err', text: '先に認識モデルを統合・学習してください。' });
      return;
    }
    setBusyAction('push_model');
    setNotice(null);
    try {
      const res = await pushModelToFirestore({
        model,
        sampleCount: Math.max(samples.length, remoteSampleCount ?? 0),
        onProgress: setProgressBoth,
      });
      await refreshStatus(true);
      const msg =
        res.writtenShards === 0 && res.metaSkipped
          ? 'モデルは最新状態のためFirestoreへの書き込み0件で完了しました'
          : `Firestoreへモデル公開完了（変更${res.writtenShards}文字書込 / ${res.skippedShards}文字省略・${res.prototypeCount.toLocaleString()}個）`;
      setNotice({ type: 'ok', text: msg });
      await onSyncComplete({ message: msg });
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Firestoreへのモデル公開に失敗しました',
      });
    } finally {
      setBusyAction(null);
      setProgressBoth(null);
    }
  }, [model, samples.length, remoteSampleCount, setProgressBoth, refreshStatus, onSyncComplete]);

  const handlePullModel = useCallback(async () => {
    setBusyAction('pull_model');
    setNotice(null);
    try {
      const res = await pullHandwritingModelFromFirestore({
        force: true,
        onProgress: setProgressBoth,
      });
      await refreshStatus(true);
      if (!res.updated) {
        setNotice({ type: 'err', text: res.skippedReason || '取得できるモデルがありませんでした' });
        return;
      }
      const msg = `Firestoreから最新モデル（${res.prototypeCount.toLocaleString()}個 / ${res.pointsPerStroke}点/画）を読み込みました`;
      setNotice({ type: 'ok', text: msg });
      await onSyncComplete({ pulled: true, message: msg });
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Firestoreからのモデル取得に失敗しました',
      });
    } finally {
      setBusyAction(null);
      setProgressBoth(null);
    }
  }, [setProgressBoth, refreshStatus, onSyncComplete]);

  const executePullSamples = useCallback(async () => {
    setConfirmAction(null);
    setBusyAction('pull_samples');
    setNotice(null);
    try {
      const res = await pullSamplesFromFirestore({
        maxDocs: 5000,
        isAdminView: isAdminUser,
        onProgress: setProgressBoth,
      });
      await refreshStatus(true);
      const msg = `Firestoreからサンプル ${res.count.toLocaleString()}件 を端末に取り込みました（続けて「ステップ2：モデルに反映」を実行してください）`;
      setNotice({ type: 'ok', text: msg });
      await onSyncComplete({ pulled: true, pulledSamples: true, message: msg });
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Firestoreからのサンプル取得に失敗しました',
      });
    } finally {
      setBusyAction(null);
      setProgressBoth(null);
    }
  }, [isAdminUser, setProgressBoth, refreshStatus, onSyncComplete]);

  const executeResetModel = useCallback(async () => {
    setConfirmAction(null);
    setBusyAction('reset_model');
    setNotice(null);
    try {
      await resetHandwritingModelInFirestore();
      await refreshStatus(true);
      const msg = 'Firestoreの公開モデルを削除しました（サンプル・スプレッドシートは保持されています）';
      setNotice({ type: 'ok', text: msg });
      await onSyncComplete({ message: msg });
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Firestoreモデルの削除に失敗しました',
      });
    } finally {
      setBusyAction(null);
    }
  }, [refreshStatus, onSyncComplete]);

  const isBusy = isBusyExternal || busyAction !== null;

  return (
    <section className="rounded-2xl border border-indigo-200/90 dark:border-indigo-800/60 bg-gradient-to-br from-indigo-50/70 via-white to-purple-50/60 dark:from-[#1B1636] dark:via-[#1E1533] dark:to-[#1F1733] p-4 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h4 className="text-sm font-extrabold text-[#241738] dark:text-purple-50 flex items-center gap-2">
            <Database className="w-4 h-4 text-indigo-600 dark:text-indigo-300 shrink-0" />
            <span>Firebase Firestore 移行・同期（管理者ボタンで移行）</span>
          </h4>
          <p className="text-[11px] text-[#5D4B7A] dark:text-purple-300/80 mt-0.5">
            手書きデータの自動保存先はすべて<strong>Googleスプレッドシート（主保存先）</strong>です。Firestoreへの書き込みは下の管理者ボタン押下時のみ実行されます。
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span
            className={`px-2 py-1 rounded-lg border text-[10px] font-bold flex items-center gap-1 ${
              isAdminUser
                ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-200'
                : 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-200'
            }`}
          >
            <ShieldCheck className="w-3 h-3" />
            <span>{isAdminUser ? '管理者権限あり' : '一般権限（モデル公開不可）'}</span>
          </span>
          <button
            type="button"
            disabled={isChecking || isBusy}
            onClick={() => setShowMigration(v => !v)}
            className="px-2.5 py-1.5 rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/30 hover:bg-amber-100 text-[11px] font-bold text-amber-800 dark:text-amber-200 flex items-center gap-1 cursor-pointer disabled:opacity-40"
          >
            <Database className="w-3 h-3" />
            <span>{showMigration ? '旧DB移行を隠す' : '旧DBから移行'}</span>
          </button>
          <button
            type="button"
            disabled={isChecking || isBusy}
            onClick={() => refreshStatus(false)}
            className="px-2.5 py-1.5 rounded-xl border border-indigo-300 dark:border-indigo-700 bg-white dark:bg-[#1B142B] hover:bg-indigo-50 dark:hover:bg-indigo-950/40 text-[11px] font-bold text-[#3D2B5A] dark:text-purple-200 flex items-center gap-1 cursor-pointer disabled:opacity-40"
          >
            <RefreshCw className={`w-3 h-3 ${isChecking ? 'animate-spin' : ''}`} />
            <span>状態更新</span>
          </button>
        </div>
      </div>

      {showMigration && (
        <FirestoreMigrationPanel
          compact
          onMigrationComplete={async info => {
            await refreshStatus(true);
            setNotice({ type: 'ok', text: info.message });
            await onSyncComplete(info);
          }}
        />
      )}

      {/* 3-Way Comparison Table: Local / Firestore / Google Sheets */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
        <div className="rounded-xl bg-white dark:bg-[#1B142B] border border-purple-200/80 dark:border-purple-800/50 p-3 space-y-1">
          <div className="text-[11px] font-extrabold text-purple-700 dark:text-purple-300">
            この端末（ローカル）
          </div>
          <div className="font-bold tabular-nums text-[#241738] dark:text-purple-50">
            サンプル {localCounts.sampleCount.toLocaleString()}件
          </div>
          <div className="text-[10px] text-[#6E5B8C] dark:text-purple-300/75 tabular-nums">
            モデル {localCounts.protoCount}個 / 書き順 {localCounts.strokeCount}件
          </div>
          <div className="text-[10px] text-emerald-700 dark:text-emerald-300 font-bold tabular-nums">
            32点高精度: {localCounts.highResSamples.toLocaleString()}件
          </div>
        </div>

        <div className="rounded-xl bg-white dark:bg-[#1B142B] border border-indigo-300/90 dark:border-indigo-700/70 p-3 space-y-1">
          <div className="text-[11px] font-extrabold text-indigo-700 dark:text-indigo-300">
            Firebase Firestore（移行先）
          </div>
          <div className="font-bold tabular-nums text-[#241738] dark:text-purple-50">
            サンプル {remoteSampleCount !== null ? `${remoteSampleCount.toLocaleString()}件` : '—'}
          </div>
          <div className="text-[10px] text-[#6E5B8C] dark:text-purple-300/75 tabular-nums">
            モデル {remoteMeta?.prototypeCount ?? 0}個 / 書き順 {remoteMeta?.strokeExemplarCount ?? 0}件
            {remoteMeta ? ` (${remoteMeta.pointsPerStroke}点/画)` : ''}
          </div>
          <div className="text-[10px] text-[#6E5B8C] dark:text-purple-300/70">
            更新: {formatDateTime(remoteMeta?.updatedAtMs || getLastFirestorePushedAt() || getLastFirestorePulledAt())}
          </div>
        </div>

        <div className="rounded-xl bg-white dark:bg-[#1B142B] border border-emerald-300/90 dark:border-emerald-700/70 p-3 space-y-1">
          <div className="text-[11px] font-extrabold text-emerald-700 dark:text-emerald-300">
            スプレッドシート（主・自動保存）
          </div>
          <div className="font-bold tabular-nums text-[#241738] dark:text-purple-50">
            サンプル {sheetCache?.meta ? `${sheetCache.meta.sampleCount.toLocaleString()}件` : '未確認'}
          </div>
          <div className="text-[10px] text-[#6E5B8C] dark:text-purple-300/75 tabular-nums">
            モデル {sheetCache?.meta?.prototypeCount ?? 0}個 / 書き順 {sheetCache?.meta?.strokeExemplarCount ?? 0}件
          </div>
          <div className="text-[10px] text-[#6E5B8C] dark:text-purple-300/70">
            更新: {formatDateTime(sheetCache?.meta?.updatedAt || 0)}
          </div>
        </div>
      </div>

      {/* Prominent Admin Migration Callout */}
      <div className="rounded-xl bg-gradient-to-r from-emerald-500/10 via-indigo-500/10 to-purple-500/10 dark:from-emerald-950/40 dark:via-indigo-950/40 dark:to-purple-950/40 border border-indigo-300/90 dark:border-indigo-700/70 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="min-w-0">
          <div className="text-xs font-extrabold text-[#241738] dark:text-indigo-100">
            管理者専用：スプレッドシート → Firebase 一括移行
          </div>
          <div className="text-[10px] text-[#5D4B7A] dark:text-purple-200/80 mt-0.5">
            スプレッドシートに蓄積された全サンプル・最新モデルを取得し、差分のみFirebaseへ安全に移行します。
          </div>
        </div>
        <button
          type="button"
          disabled={isBusy || !isAdminUser}
          onClick={() => setConfirmAction('migrate_from_sheets')}
          title={!isAdminUser ? '管理者アカウントでのログインが必要です' : undefined}
          className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 shadow-sm disabled:opacity-40 cursor-pointer shrink-0 whitespace-nowrap"
        >
          <Upload className="w-4 h-4" />
          <span>スプレッドシート → Firebase へデータ移行</span>
        </button>
      </div>

      {/* Optional pull preferences */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl bg-white/80 dark:bg-[#1B142B]/80 border border-indigo-200/70 dark:border-indigo-800/50 px-3 py-2 text-[11px] font-bold text-[#3D2B5A] dark:text-purple-200">
        <span className="text-emerald-700 dark:text-emerald-300">
          保存先: Googleスプレッドシート固定（自動書込はFirestoreへ送信しません）
        </span>
        <div className="flex items-center gap-1.5 ml-auto">
          <span>参照先:</span>
          <select
            value={prefs.primaryPullSource}
            onChange={e =>
              updatePref({
                primaryPullSource: e.target.value === 'firestore' ? 'firestore' : 'sheets',
              })
            }
            className="px-2 py-0.5 rounded-lg border border-indigo-200 dark:border-indigo-700 bg-white dark:bg-[#23193A] text-[11px]"
          >
            <option value="sheets">スプレッドシートCSV（推奨）</option>
            <option value="firestore">Firestore（移行後）</option>
          </select>
        </div>
      </div>

      {/* Progress / Status */}
      {progress && (
        <div className="space-y-1">
          <div className="flex items-center justify-between text-xs font-bold text-indigo-700 dark:text-indigo-200">
            <span className="flex items-center gap-1.5">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              {progress.phase}
            </span>
            <span>{progress.percent}%</span>
          </div>
          <div className="h-2 rounded-full bg-indigo-200/80 dark:bg-indigo-950 overflow-hidden">
            <div
              className="h-full bg-indigo-600 dark:bg-indigo-400 transition-all duration-150"
              style={{ width: `${Math.min(100, Math.max(0, progress.percent))}%` }}
            />
          </div>
        </div>
      )}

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

      {/* Action Buttons (ordered chronologically: Pull samples -> Publish model -> Backup/Pull model -> Delete) */}
      <div className="space-y-2">
        <div className="text-[11px] text-[#5D4B7A] dark:text-purple-200/80">
          操作順: 学習者データを取り込む時は「① サンプルも取得」→ 上のステップ2でモデル更新 →「③ モデルのみFirestore公開」
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={isBusy}
            onClick={() => setConfirmAction('pull_samples')}
            className="px-3.5 py-2 rounded-xl border border-purple-300 dark:border-purple-700 bg-white dark:bg-[#1B142B] hover:bg-purple-50 dark:hover:bg-purple-900/30 text-xs font-bold text-[#3D2B5A] dark:text-purple-200 flex items-center gap-1.5 disabled:opacity-40 cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>① サンプルも取得</span>
          </button>

          <button
            type="button"
            disabled={isBusy || !model || !isAdminUser}
            onClick={() => setConfirmAction('push_model')}
            className="px-3.5 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm disabled:opacity-40 cursor-pointer whitespace-nowrap"
            title={!isAdminUser ? '管理者アカウントでのログインが必要です' : undefined}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>③ モデルのみFirestore公開</span>
          </button>

          <button
            type="button"
            disabled={isBusy || samples.length === 0}
            onClick={() => setConfirmAction('push_full')}
            className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm disabled:opacity-40 cursor-pointer whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>未同期分をFirestoreへ送信</span>
          </button>

          <button
            type="button"
            disabled={isBusy}
            onClick={handlePullModel}
            className="px-3.5 py-2 rounded-xl border border-indigo-300 dark:border-indigo-700 bg-white dark:bg-[#1B142B] hover:bg-indigo-50 dark:hover:bg-indigo-950/40 text-xs font-bold text-indigo-800 dark:text-indigo-200 flex items-center gap-1.5 disabled:opacity-40 cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>公開モデルを取得</span>
          </button>

          {isAdminUser && remoteMeta && (
            <button
              type="button"
              disabled={isBusy}
              onClick={() => setConfirmAction('reset_model')}
              className="px-3 py-2 rounded-xl border border-rose-300 dark:border-rose-800 bg-white dark:bg-[#1B142B] hover:bg-rose-50 dark:hover:bg-rose-950/40 text-xs font-bold text-rose-600 dark:text-rose-300 flex items-center gap-1.5 disabled:opacity-40 cursor-pointer ml-auto whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>公開モデル削除</span>
            </button>
          )}
        </div>
      </div>

      {/* Inline Confirmation Banner */}
      {confirmAction && (
        <div className="rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-bold text-amber-900 dark:text-amber-100">
            {confirmAction === 'migrate_from_sheets' &&
              'スプレッドシートの全サンプルと最新モデルを取得し、差分のみFirebase Firestoreへ移行しますか？'}
            {confirmAction === 'push_full' &&
              `端末のサンプル ${samples.length.toLocaleString()}件 のうち未同期分のみ（既同期は自動スキップ）と変更モデルをFirestoreへ送信しますか？`}
            {confirmAction === 'push_model' &&
              '変更のあった文字モデルのみをFirestoreに公開し、全学習者へ配信しますか？'}
            {confirmAction === 'pull_samples' &&
              'Firestoreのサンプル（最大5,000件）を端末にダウンロードして統合しますか？'}
            {confirmAction === 'reset_model' &&
              'Firestoreの公開モデルを削除しますか？（サンプルは消えません）'}
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                if (confirmAction === 'migrate_from_sheets') void executeMigrateFromSheets();
                else if (confirmAction === 'push_full') void executePushFull();
                else if (confirmAction === 'push_model') void executePushModel();
                else if (confirmAction === 'pull_samples') void executePullSamples();
                else if (confirmAction === 'reset_model') void executeResetModel();
              }}
              className={`px-3 py-1.5 rounded-lg text-white font-bold cursor-pointer ${
                confirmAction === 'reset_model'
                  ? 'bg-rose-600 hover:bg-rose-500'
                  : 'bg-indigo-600 hover:bg-indigo-500'
              }`}
            >
              実行する
            </button>
            <button
              type="button"
              onClick={() => setConfirmAction(null)}
              className="px-2.5 py-1.5 rounded-lg border border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200 font-bold cursor-pointer"
            >
              取消
            </button>
          </div>
        </div>
      )}
    </section>
  );
};
