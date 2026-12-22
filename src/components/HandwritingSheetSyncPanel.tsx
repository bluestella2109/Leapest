import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  FileSpreadsheet,
  ExternalLink,
  Copy,
  Check,
  RefreshCw,
  Upload,
  Download,
  Plus,
  Link2,
  Share2,
  LogOut,
  AlertCircle,
  Loader2,
  Unlink,
  X,
  ShieldCheck,
} from 'lucide-react';
import {
  User,
  BOOTSTRAPPED_ADMIN_EMAIL,
  initWorkspaceAuth,
  signInWithGoogleWorkspace,
  signOutGoogle,
  getWorkspaceAccessToken,
  clearWorkspaceAccessToken,
} from '../firebase';
import {
  DEFAULT_HANDWRITING_SHEET_TITLE,
  HandwritingSheetConfig,
  SheetRemoteMeta,
  WorkspaceAuthError,
  buildSpreadsheetUrl,
  checkSpreadsheetPublicReader,
  clearRemoteHandwritingSheetConfig,
  createHandwritingSpreadsheet,
  fetchSpreadsheetMetadata,
  getCachedHandwritingSheetConfig,
  getLastPulledSheetTimestamp,
  isAutoPullFromSheetEnabled,
  loadRemoteHandwritingSheetConfig,
  parseSpreadsheetId,
  pullHandwritingDataFromSpreadsheet,
  readRemoteSheetMeta,
  saveRemoteHandwritingSheetConfig,
  setAutoPullFromSheetEnabled,
  setSpreadsheetPublicReader,
  writeFullDatasetToSpreadsheet,
} from '../utils/handwritingSheets';
import { CompiledHandwritingModel } from '../utils/handwritingRecognizer';
import { TrainingProgress, TrainingSample } from '../utils/handwritingTrainer';

type ConfirmAction =
  | { kind: 'push_full' }
  | { kind: 'share_public' }
  | { kind: 'pull_full' }
  | { kind: 'unlink' }
  | null;

interface HandwritingSheetSyncPanelProps {
  samples: TrainingSample[];
  model: CompiledHandwritingModel | null;
  isBusyExternal: boolean;
  localDirty: boolean;
  onSyncComplete: (info: { pulled?: boolean; message: string }) => Promise<void> | void;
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
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [needsAuth, setNeedsAuth] = useState(true);
  const [user, setUser] = useState<User | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  const [config, setConfig] = useState<HandwritingSheetConfig | null>(() =>
    getCachedHandwritingSheetConfig()
  );
  const [remoteMeta, setRemoteMeta] = useState<SheetRemoteMeta | null>(null);
  const [publicReadable, setPublicReadable] = useState<boolean | null>(null);
  const [isLoadingMeta, setIsLoadingMeta] = useState(false);

  const [newSheetTitle, setNewSheetTitle] = useState(DEFAULT_HANDWRITING_SHEET_TITLE);
  const [linkInput, setLinkInput] = useState('');
  const [autoPull, setAutoPull] = useState<boolean>(() => isAutoPullFromSheetEnabled());

  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [progress, setProgress] = useState<TrainingProgress | null>(null);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [confirmAction, setConfirmAction] = useState<ConfirmAction>(null);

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

  // Initialize Workspace auth listener (token lives in memory only)
  useEffect(() => {
    const unsubscribe = initWorkspaceAuth(
      (signedInUser, token) => {
        setUser(signedInUser);
        setAccessToken(token);
        setNeedsAuth(false);
        setIsCheckingAuth(false);
      },
      signedInUser => {
        setUser(signedInUser);
        setAccessToken(null);
        setNeedsAuth(true);
        setIsCheckingAuth(false);
      }
    );
    return unsubscribe;
  }, []);

  // Load shared spreadsheet pointer from Firestore on mount
  useEffect(() => {
    let active = true;
    (async () => {
      const cfg = await loadRemoteHandwritingSheetConfig();
      if (!active) return;
      if (cfg) {
        setConfig(cfg);
        setPublicReadable(cfg.isPublicReadable);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const refreshRemoteMeta = useCallback(
    async (targetSpreadsheetId: string, tokenOverride?: string | null) => {
      setIsLoadingMeta(true);
      try {
        const token = tokenOverride ?? accessToken ?? getWorkspaceAccessToken();
        const meta = await readRemoteSheetMeta(targetSpreadsheetId, token);
        setRemoteMeta(meta);
        if (token) {
          const isPublic = await checkSpreadsheetPublicReader(targetSpreadsheetId, token);
          setPublicReadable(isPublic);
        }
      } catch (err) {
        if (err instanceof WorkspaceAuthError) {
          setNeedsAuth(true);
          setAccessToken(null);
          setNotice({ type: 'err', text: err.message });
        } else {
          setRemoteMeta(null);
        }
      } finally {
        setIsLoadingMeta(false);
      }
    },
    [accessToken]
  );

  useEffect(() => {
    if (config?.spreadsheetId && accessToken) {
      refreshRemoteMeta(config.spreadsheetId, accessToken);
    }
  }, [config?.spreadsheetId, accessToken, refreshRemoteMeta]);

  const handleSignIn = useCallback(async () => {
    setIsLoggingIn(true);
    setNotice(null);
    try {
      const res = await signInWithGoogleWorkspace();
      setUser(res.user);
      setAccessToken(res.accessToken);
      setNeedsAuth(false);
      setNotice({
        type: 'ok',
        text: 'Googleアカウントと連携しました。専用スプレッドシートの作成・反映・共有ができます。',
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setNotice({
        type: 'err',
        text: msg.includes('popup-closed')
          ? 'ログイン画面が閉じられました。もう一度お試しください。'
          : 'Google連携がキャンセルまたはブロックされました。ポップアップを許可して再試行してください。',
      });
    } finally {
      setIsLoggingIn(false);
    }
  }, []);

  const handleSignOut = useCallback(async () => {
    await signOutGoogle();
    clearWorkspaceAccessToken();
    setUser(null);
    setAccessToken(null);
    setNeedsAuth(true);
    setNotice({ type: 'ok', text: 'Google連携を解除しました。' });
  }, []);

  const ensureValidToken = useCallback((): string | null => {
    const token = accessToken ?? getWorkspaceAccessToken();
    if (!token) {
      setNeedsAuth(true);
      setNotice({ type: 'err', text: '操作を続けるにはもう一度「Googleでログイン」してください。' });
      return null;
    }
    return token;
  }, [accessToken]);

  const persistConfigSafe = useCallback(
    async (next: Omit<HandwritingSheetConfig, 'updatedBy'>): Promise<HandwritingSheetConfig> => {
      try {
        const saved = await saveRemoteHandwritingSheetConfig(next);
        setConfig(saved);
        return saved;
      } catch (err) {
        // If signed in with non-admin account, keep local cache & inform clearly
        const fallback: HandwritingSheetConfig = { ...next };
        setConfig(fallback);
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes('permission') || msg.includes('Missing or insufficient')) {
          throw new Error(
            `スプレッドシート側の操作は完了しましたが、全学習者端末への共有設定の保存には管理者アカウント（${BOOTSTRAPPED_ADMIN_EMAIL} など）が必要です。`
          );
        }
        throw err;
      }
    },
    []
  );

  const handleCreateNewSheet = useCallback(async () => {
    const token = ensureValidToken();
    if (!token) return;
    setBusyAction('create');
    setNotice(null);
    setProgressBoth({ phase: '専用スプレッドシートを新規作成中...', current: 20, total: 100, percent: 20 });
    try {
      const created = await createHandwritingSpreadsheet(token, newSheetTitle);
      const nextCfg: Omit<HandwritingSheetConfig, 'updatedBy'> = {
        spreadsheetId: created.spreadsheetId,
        spreadsheetTitle: created.title,
        isPublicReadable: false,
        sampleCount: 0,
        prototypeCount: 0,
        strokeExemplarCount: 0,
        syncRevision: (config?.syncRevision || 0) + 1,
        lastSyncedAt: Date.now(),
      };
      await persistConfigSafe(nextCfg);
      setPublicReadable(false);
      setRemoteMeta(null);
      setNotice({
        type: 'ok',
        text: `Leap wordsとは別のスプレッドシート「${created.title}」を作成しました。次に「全データを書き起こし」を実行してください。`,
      });
    } catch (err) {
      if (err instanceof WorkspaceAuthError) {
        setNeedsAuth(true);
        setAccessToken(null);
      }
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'スプレッドシート作成に失敗しました' });
    } finally {
      setBusyAction(null);
      setProgressBoth(null);
    }
  }, [ensureValidToken, newSheetTitle, config?.syncRevision, persistConfigSafe, setProgressBoth]);

  const handleLinkExistingSheet = useCallback(async () => {
    const token = ensureValidToken();
    if (!token) return;
    const parsedId = parseSpreadsheetId(linkInput);
    if (!parsedId) {
      setNotice({ type: 'err', text: '有効なGoogle スプレッドシートのURLまたはIDを入力してください。' });
      return;
    }
    setBusyAction('link');
    setNotice(null);
    try {
      const meta = await fetchSpreadsheetMetadata(parsedId, token);
      const isPublic = await checkSpreadsheetPublicReader(parsedId, token);
      let sheetMeta: SheetRemoteMeta | null = null;
      try {
        sheetMeta = await readRemoteSheetMeta(parsedId, token);
      } catch {
        sheetMeta = null;
      }
      const nextCfg: Omit<HandwritingSheetConfig, 'updatedBy'> = {
        spreadsheetId: meta.spreadsheetId,
        spreadsheetTitle: meta.title,
        isPublicReadable: isPublic,
        sampleCount: sheetMeta?.sampleCount ?? 0,
        prototypeCount: sheetMeta?.prototypeCount ?? 0,
        strokeExemplarCount: sheetMeta?.strokeExemplarCount ?? 0,
        syncRevision: (config?.syncRevision || 0) + 1,
        lastSyncedAt: sheetMeta?.updatedAt || Date.now(),
      };
      await persistConfigSafe(nextCfg);
      setPublicReadable(isPublic);
      setRemoteMeta(sheetMeta);
      setLinkInput('');
      setNotice({ type: 'ok', text: `スプレッドシート「${meta.title}」を接続しました。` });
    } catch (err) {
      if (err instanceof WorkspaceAuthError) {
        setNeedsAuth(true);
        setAccessToken(null);
      }
      setNotice({ type: 'err', text: err instanceof Error ? err.message : '接続に失敗しました' });
    } finally {
      setBusyAction(null);
    }
  }, [ensureValidToken, linkInput, config?.syncRevision, persistConfigSafe]);

  const executePushFull = useCallback(async () => {
    setConfirmAction(null);
    if (!config?.spreadsheetId) return;
    const token = ensureValidToken();
    if (!token) return;
    if (samples.length === 0) {
      setNotice({ type: 'err', text: '先に手書き文字データを登録または学習してください。' });
      return;
    }

    setBusyAction('push');
    setNotice(null);
    try {
      const res = await writeFullDatasetToSpreadsheet({
        spreadsheetId: config.spreadsheetId,
        accessToken: token,
        samples,
        model,
        onProgress: setProgressBoth,
      });
      const isPublic = await checkSpreadsheetPublicReader(config.spreadsheetId, token);
      setPublicReadable(isPublic);

      const nextCfg: Omit<HandwritingSheetConfig, 'updatedBy'> = {
        spreadsheetId: config.spreadsheetId,
        spreadsheetTitle: res.title,
        isPublicReadable: isPublic,
        sampleCount: res.sampleCount,
        prototypeCount: res.prototypeCount,
        strokeExemplarCount: res.strokeExemplarCount,
        syncRevision: (config.syncRevision || 0) + 1,
        lastSyncedAt: res.updatedAt,
      };
      await persistConfigSafe(nextCfg);
      await refreshRemoteMeta(config.spreadsheetId, token);

      const msg = `スプレッドシートへ全${res.sampleCount.toLocaleString()}件（プロトタイプ${res.prototypeCount.toLocaleString()}個）を書き起こして反映しました`;
      setNotice({ type: 'ok', text: msg });
      await onSyncComplete({ message: msg });
    } catch (err) {
      if (err instanceof WorkspaceAuthError) {
        setNeedsAuth(true);
        setAccessToken(null);
      }
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'スプレッドシートへの書き起こしに失敗しました' });
    } finally {
      setBusyAction(null);
      setProgressBoth(null);
    }
  }, [config, ensureValidToken, samples, model, setProgressBoth, persistConfigSafe, refreshRemoteMeta, onSyncComplete]);

  const executeSharePublic = useCallback(async () => {
    setConfirmAction(null);
    if (!config?.spreadsheetId) return;
    const token = ensureValidToken();
    if (!token) return;
    setBusyAction('share');
    setNotice(null);
    try {
      await setSpreadsheetPublicReader(config.spreadsheetId, token);
      setPublicReadable(true);
      await persistConfigSafe({
        spreadsheetId: config.spreadsheetId,
        spreadsheetTitle: config.spreadsheetTitle,
        isPublicReadable: true,
        sampleCount: config.sampleCount,
        prototypeCount: config.prototypeCount,
        strokeExemplarCount: config.strokeExemplarCount,
        syncRevision: (config.syncRevision || 0) + 1,
        lastSyncedAt: config.lastSyncedAt || Date.now(),
      });
      setNotice({
        type: 'ok',
        text: '閲覧共有（リンクを知っている全員が閲覧可）を有効にしました。学習者の端末からログイン不要でデータを読み取れます。',
      });
    } catch (err) {
      if (err instanceof WorkspaceAuthError) {
        setNeedsAuth(true);
        setAccessToken(null);
      }
      setNotice({ type: 'err', text: err instanceof Error ? err.message : '共有設定に失敗しました' });
    } finally {
      setBusyAction(null);
    }
  }, [config, ensureValidToken, persistConfigSafe]);

  const executePullFull = useCallback(async () => {
    setConfirmAction(null);
    if (!config?.spreadsheetId) return;
    setBusyAction('pull');
    setNotice(null);
    try {
      const token = accessToken ?? getWorkspaceAccessToken();
      const res = await pullHandwritingDataFromSpreadsheet({
        spreadsheetId: config.spreadsheetId,
        accessToken: token,
        force: true,
        includeSamples: true,
        onProgress: setProgressBoth,
      });
      const msg = `スプレッドシートから最新データ（サンプル${res.sampleCount.toLocaleString()}件 / プロトタイプ${res.prototypeCount.toLocaleString()}個）を受信・反映しました`;
      setNotice({ type: 'ok', text: msg });
      await onSyncComplete({ pulled: true, message: msg });
    } catch (err) {
      if (err instanceof WorkspaceAuthError) {
        setNeedsAuth(true);
        setAccessToken(null);
      }
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'スプレッドシートからの受信に失敗しました' });
    } finally {
      setBusyAction(null);
      setProgressBoth(null);
    }
  }, [config?.spreadsheetId, accessToken, setProgressBoth, onSyncComplete]);

  const executeUnlink = useCallback(async () => {
    setConfirmAction(null);
    setBusyAction('unlink');
    setNotice(null);
    try {
      await clearRemoteHandwritingSheetConfig();
      setConfig(null);
      setRemoteMeta(null);
      setPublicReadable(null);
      setNotice({
        type: 'ok',
        text: 'アプリとスプレッドシートの共有接続を解除しました（Google ドライブ上のファイル自体は削除されません）。',
      });
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : '解除に失敗しました' });
    } finally {
      setBusyAction(null);
    }
  }, []);

  const handleCopyUrl = useCallback(async () => {
    if (!config?.spreadsheetId) return;
    try {
      await navigator.clipboard.writeText(buildSpreadsheetUrl(config.spreadsheetId));
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      setNotice({ type: 'err', text: 'URLのコピーに失敗しました' });
    }
  }, [config?.spreadsheetId]);

  const handleToggleAutoPull = useCallback((next: boolean) => {
    setAutoPull(next);
    setAutoPullFromSheetEnabled(next);
  }, []);

  const isBusy = isBusyExternal || busyAction !== null;
  const lastPulledAt = getLastPulledSheetTimestamp();
  const isBootstrappedAdmin = user?.email === BOOTSTRAPPED_ADMIN_EMAIL;

  const confirmModalCopy = useMemo(() => {
    if (!confirmAction) return null;
    if (confirmAction.kind === 'push_full') {
      return {
        title: 'スプレッドシートへ全データを書き起こし',
        body: `「${config?.spreadsheetTitle || DEFAULT_HANDWRITING_SHEET_TITLE}」の既存シート（Meta / ModelPrototypes / ModelStrokes / Samples）を上書きし、全 ${localCounts.sampleCount.toLocaleString()} 件のサンプルと ${localCounts.protoCount.toLocaleString()} 個の形状プロトタイプを書き起こします。実行してよろしいですか？`,
        confirmLabel: '書き起こして反映する',
        destructive: false,
      };
    }
    if (confirmAction.kind === 'share_public') {
      return {
        title: '学習者端末向けの閲覧共有を有効化',
        body: `「${config?.spreadsheetTitle || DEFAULT_HANDWRITING_SHEET_TITLE}」の共有権限を「リンクを知っている全員が閲覧可（読み取り専用）」に変更します。これにより学習者の端末がGoogleログイン不要で最新の手書きデータを読み取れるようになります。よろしいですか？`,
        confirmLabel: '閲覧共有を有効にする',
        destructive: false,
      };
    }
    if (confirmAction.kind === 'pull_full') {
      return {
        title: 'スプレッドシートから最新データを受信・反映',
        body: `「${config?.spreadsheetTitle || DEFAULT_HANDWRITING_SHEET_TITLE}」に保存されているサンプル・学習済みモデルを取得し、この端末のローカルDBへ保存して認識モデルを更新します（同一IDのサンプルは上書きされます）。実行してよろしいですか？`,
        confirmLabel: '受信して反映する',
        destructive: false,
      };
    }
    return {
      title: 'スプレッドシート共有接続を解除',
      body: 'アプリからこのスプレッドシートへの共有設定を解除します。学習者の端末はこのスプレッドシートから自動取得しなくなります（Google ドライブ上のファイル自体は削除されません）。よろしいですか？',
      confirmLabel: '接続を解除する',
      destructive: true,
    };
  }, [confirmAction, config?.spreadsheetTitle, localCounts]);

  return (
    <section className="rounded-2xl border border-purple-200/80 dark:border-purple-800/60 bg-white dark:bg-[#1E1533] p-4 space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h4 className="text-sm font-extrabold text-[#241738] dark:text-purple-50 flex items-center gap-2">
            <FileSpreadsheet className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <span>専用 Google スプレッドシート連携（Leap words とは別管理・リアルタイム共有）</span>
          </h4>
          <p className="text-xs text-[#6E5B8C] dark:text-purple-300/75 mt-0.5">
            手書きアルファベットの学習データと圧縮モデルを専用スプレッドシートに書き起こし、学習者の全端末へリアルタイム配信します。
          </p>
        </div>

        {!isCheckingAuth && !needsAuth && user && (
          <div className="flex items-center gap-2 text-[11px]">
            <div className="text-right leading-tight">
              <div className="font-bold text-[#241738] dark:text-purple-100 flex items-center justify-end gap-1">
                {isBootstrappedAdmin && (
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                )}
                <span>{user.displayName || user.email}</span>
              </div>
              {user.displayName && (
                <div className="text-[10px] text-[#6E5B8C] dark:text-purple-300/70">{user.email}</div>
              )}
            </div>
            <button
              type="button"
              onClick={handleSignOut}
              disabled={isBusy}
              className="px-2.5 py-1.5 rounded-lg border border-purple-200 dark:border-purple-700 bg-purple-50/70 dark:bg-[#271B42] hover:bg-purple-100/70 dark:hover:bg-purple-900/40 text-[#4B3A69] dark:text-purple-200 font-bold flex items-center gap-1 cursor-pointer disabled:opacity-40"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>ログアウト</span>
            </button>
          </div>
        )}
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

      {/* Auth loading */}
      {isCheckingAuth && (
        <div className="py-6 flex items-center justify-center gap-2 text-xs font-bold text-[#6E5B8C] dark:text-purple-300">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>Google連携状態を確認中...</span>
        </div>
      )}

      {/* Signed-out connect screen (no fake Workspace rows) */}
      {!isCheckingAuth && needsAuth && (
        <div className="rounded-xl border border-purple-200/80 dark:border-purple-800/60 bg-purple-50/60 dark:bg-[#251A3C] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-xs font-extrabold text-[#241738] dark:text-purple-100">
              Google スプレッドシート・Google ドライブに接続して管理
            </div>
            <p className="text-[11px] text-[#5D4B7A] dark:text-purple-200/75 leading-relaxed">
              接続すると、Leap words とは別の専用スプレッドシートの新規作成、全手書きデータの書き起こし、学習者端末向けの閲覧共有設定ができるようになります。
            </p>
            {config?.spreadsheetId && (
              <div className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300 pt-1">
                現在連携中のシート: {config.spreadsheetTitle}（{config.sampleCount.toLocaleString()}件 / 学習者端末は閲覧共有ONで自動取得中）
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={handleSignIn}
            disabled={isLoggingIn}
            className="shrink-0 inline-flex items-center justify-center gap-2.5 h-10 px-4 rounded-full bg-white hover:bg-[#F8FAFD] active:bg-[#EEF2F6] text-[#1F1F1F] border border-[#747775] text-sm font-medium shadow-xs transition cursor-pointer disabled:opacity-60"
          >
            <svg
              version="1.1"
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 48 48"
              className="w-4 h-4 shrink-0"
              aria-hidden="true"
            >
              <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
              <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
              <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
              <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
            </svg>
            <span>{isLoggingIn ? '接続中...' : 'Sign in with Google'}</span>
          </button>
        </div>
      )}

      {/* Authenticated management UI */}
      {!isCheckingAuth && !needsAuth && (
        <div className="space-y-4">
          {/* Currently linked spreadsheet info OR create/link empty state */}
          {config?.spreadsheetId ? (
            <div className="rounded-xl border border-emerald-200/80 dark:border-emerald-800/60 bg-emerald-50/40 dark:bg-emerald-950/20 p-3.5 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-extrabold text-[#241738] dark:text-purple-50 truncate">
                    {config.spreadsheetTitle}
                  </div>
                  <div className="text-[11px] font-mono text-[#6E5B8C] dark:text-purple-300/75 break-all mt-0.5">
                    ID: {config.spreadsheetId}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <a
                    href={buildSpreadsheetUrl(config.spreadsheetId)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-2.5 py-1.5 rounded-lg border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-[#1B142B] text-[11px] font-bold text-emerald-700 dark:text-emerald-300 flex items-center gap-1 hover:bg-emerald-50 dark:hover:bg-emerald-900/30"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>開く</span>
                  </a>
                  <button
                    type="button"
                    onClick={handleCopyUrl}
                    className="px-2.5 py-1.5 rounded-lg border border-purple-200 dark:border-purple-700 bg-white dark:bg-[#1B142B] text-[11px] font-bold text-[#3D2B5A] dark:text-purple-200 flex items-center gap-1 cursor-pointer hover:bg-purple-50 dark:hover:bg-purple-900/30"
                  >
                    {copiedUrl ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedUrl ? 'コピー済' : 'URLコピー'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={isBusy || isLoadingMeta}
                    onClick={() => refreshRemoteMeta(config.spreadsheetId)}
                    className="p-1.5 rounded-lg border border-purple-200 dark:border-purple-700 bg-white dark:bg-[#1B142B] text-[#3D2B5A] dark:text-purple-200 cursor-pointer disabled:opacity-40"
                    title="スプレッドシートの状態を再取得"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isLoadingMeta ? 'animate-spin' : ''}`} />
                  </button>
                </div>
              </div>

              {/* Clean tabular metrics */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                <div className="rounded-lg bg-white/90 dark:bg-[#1B142B] border border-purple-200/60 dark:border-purple-800/50 px-2.5 py-2">
                  <div className="text-[10px] font-bold text-[#6E5B8C] dark:text-purple-300/70">シート内サンプル</div>
                  <div className="text-sm font-extrabold text-[#241738] dark:text-purple-50 tabular-nums">
                    {(remoteMeta?.sampleCount ?? config.sampleCount).toLocaleString()}件
                  </div>
                </div>
                <div className="rounded-lg bg-white/90 dark:bg-[#1B142B] border border-purple-200/60 dark:border-purple-800/50 px-2.5 py-2">
                  <div className="text-[10px] font-bold text-[#6E5B8C] dark:text-purple-300/70">形状プロトタイプ</div>
                  <div className="text-sm font-extrabold text-[#241738] dark:text-purple-50 tabular-nums">
                    {(remoteMeta?.prototypeCount ?? config.prototypeCount).toLocaleString()}個
                  </div>
                </div>
                <div className="rounded-lg bg-white/90 dark:bg-[#1B142B] border border-purple-200/60 dark:border-purple-800/50 px-2.5 py-2">
                  <div className="text-[10px] font-bold text-[#6E5B8C] dark:text-purple-300/70">閲覧共有（学習者）</div>
                  <div
                    className={`text-sm font-extrabold ${
                      publicReadable
                        ? 'text-emerald-700 dark:text-emerald-300'
                        : 'text-amber-700 dark:text-amber-300'
                    }`}
                  >
                    {publicReadable === null ? '確認中' : publicReadable ? '全員閲覧可' : '未共有'}
                  </div>
                </div>
                <div className="rounded-lg bg-white/90 dark:bg-[#1B142B] border border-purple-200/60 dark:border-purple-800/50 px-2.5 py-2">
                  <div className="text-[10px] font-bold text-[#6E5B8C] dark:text-purple-300/70">最終書き起こし</div>
                  <div className="text-[11px] font-extrabold text-[#241738] dark:text-purple-50 tabular-nums mt-0.5">
                    {formatDateTime(remoteMeta?.updatedAt || config.lastSyncedAt)}
                  </div>
                </div>
              </div>

              {localDirty && (
                <div className="rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 px-3 py-2 text-[11px] font-bold text-amber-800 dark:text-amber-200 flex items-center justify-between gap-2">
                  <span>この端末に未反映の手書き変更があります。モデル再統合後、下のボタンでスプレッドシートへ反映できます。</span>
                </div>
              )}

              {/* Primary sync actions */}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={isBusy || samples.length === 0}
                  onClick={() => setConfirmAction({ kind: 'push_full' })}
                  className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs disabled:opacity-40 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>全データを書き起こし・反映（{localCounts.sampleCount.toLocaleString()}件）</span>
                </button>

                {!publicReadable && (
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => setConfirmAction({ kind: 'share_public' })}
                    className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs disabled:opacity-40 cursor-pointer"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    <span>閲覧共有を有効化（学習者端末向け）</span>
                  </button>
                )}

                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => setConfirmAction({ kind: 'pull_full' })}
                  className="px-3.5 py-2 rounded-xl border border-purple-300 dark:border-purple-700 bg-white dark:bg-[#1B142B] hover:bg-purple-50 dark:hover:bg-purple-900/30 text-[#3D2B5A] dark:text-purple-100 text-xs font-bold flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>スプレッドシートから受信</span>
                </button>

                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => setConfirmAction({ kind: 'unlink' })}
                  className="px-3 py-2 rounded-xl border border-rose-200 dark:border-rose-800/70 bg-white dark:bg-[#1B142B] hover:bg-rose-50 dark:hover:bg-rose-900/30 text-rose-600 dark:text-rose-300 text-xs font-bold flex items-center gap-1.5 disabled:opacity-40 cursor-pointer ml-auto"
                >
                  <Unlink className="w-3.5 h-3.5" />
                  <span>接続解除</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-purple-300 dark:border-purple-700 bg-purple-50/40 dark:bg-[#251A3C] p-3.5 text-xs text-[#5D4B7A] dark:text-purple-200/80">
              まだ専用スプレッドシートが接続されていません。下で「Leap words とは別の新規スプレッドシート」を作成するか、既存のURL/IDを入力して接続してください。
            </div>
          )}

          {/* Create new separate sheet / Link existing sheet */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="rounded-xl border border-purple-200/70 dark:border-purple-800/50 bg-purple-50/40 dark:bg-[#261B3E] p-3 space-y-2">
              <div className="text-[11px] font-extrabold text-[#241738] dark:text-purple-100">
                新規スプレッドシートを作成（Leap words とは別ファイル）
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={newSheetTitle}
                  onChange={e => setNewSheetTitle(e.target.value)}
                  maxLength={120}
                  placeholder={DEFAULT_HANDWRITING_SHEET_TITLE}
                  className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg border border-purple-300 dark:border-purple-700 bg-white dark:bg-[#1B142B] text-xs text-[#241738] dark:text-purple-100"
                />
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={handleCreateNewSheet}
                  className="shrink-0 px-3 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold flex items-center gap-1 cursor-pointer disabled:opacity-40"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>新規作成</span>
                </button>
              </div>
            </div>

            <div className="rounded-xl border border-purple-200/70 dark:border-purple-800/50 bg-purple-50/40 dark:bg-[#261B3E] p-3 space-y-2">
              <div className="text-[11px] font-extrabold text-[#241738] dark:text-purple-100">
                既存の専用スプレッドシートをURL / IDで接続
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={linkInput}
                  onChange={e => setLinkInput(e.target.value)}
                  placeholder="https://docs.google.com/spreadsheets/d/..."
                  className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg border border-purple-300 dark:border-purple-700 bg-white dark:bg-[#1B142B] text-xs text-[#241738] dark:text-purple-100"
                />
                <button
                  type="button"
                  disabled={isBusy || !linkInput.trim()}
                  onClick={handleLinkExistingSheet}
                  className="shrink-0 px-3 py-1.5 rounded-lg border border-purple-300 dark:border-purple-700 bg-white dark:bg-[#1B142B] hover:bg-purple-100/70 dark:hover:bg-purple-900/40 text-purple-700 dark:text-purple-200 text-xs font-bold flex items-center gap-1 cursor-pointer disabled:opacity-40"
                >
                  <Link2 className="w-3.5 h-3.5" />
                  <span>接続</span>
                </button>
              </div>
            </div>
          </div>

          {/* Learner device auto-sync setting */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-[#5D4B7A] dark:text-purple-200/80 border-t border-purple-100 dark:border-purple-800/50">
            <label className="flex items-center gap-2 cursor-pointer font-bold">
              <input
                type="checkbox"
                checked={autoPull}
                onChange={e => handleToggleAutoPull(e.target.checked)}
                className="accent-emerald-600"
              />
              <span>この端末でスプレッドシートの更新を自動受信して認識モデルへ反映</span>
            </label>
            <span className="tabular-nums opacity-80">
              端末の最終受信: {formatDateTime(lastPulledAt)}
            </span>
          </div>

          {/* Non-destructive architecture note */}
          <div className="text-[11px] text-[#6E5B8C] dark:text-purple-300/70 leading-relaxed">
            タブ構成: <code>Meta</code>（更新日時・件数） / <code>ModelPrototypes</code>（学習者端末が高速取得する圧縮形状モデル） / <code>ModelStrokes</code>（書き順・画数モデル） / <code>Samples</code>（全手書きサンプル原データ）。
            閲覧共有を有効にすると、全学習者の端末が更新を検知してスプレッドシートから自動で読み取ります。
          </div>
        </div>
      )}

      {/* Custom Explicit Confirmation Modal (never window.confirm) */}
      {confirmAction && confirmModalCopy && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="hw-sheet-confirm-title"
        >
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#1E1533] border border-purple-200 dark:border-purple-700 shadow-2xl p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <h5
                id="hw-sheet-confirm-title"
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
                  if (confirmAction.kind === 'push_full') executePushFull();
                  else if (confirmAction.kind === 'share_public') executeSharePublic();
                  else if (confirmAction.kind === 'pull_full') executePullFull();
                  else if (confirmAction.kind === 'unlink') executeUnlink();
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
